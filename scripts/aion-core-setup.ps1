param(
  [string]$AgentsPath = "",
  [int]$Port = 0,
  [string]$AionCoreConfig = "",
  [switch]$Start
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Resolve-Path (Join-Path $scriptDir "..")
Set-Location $rootDir

if (!(Test-Path "package.json") -or !(Test-Path "scripts/setup.mjs")) {
  throw "Run this script from the AION repository."
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22+ is required. Install from https://nodejs.org/"
}

$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 22) {
  throw "Node.js 22+ is required. Current: $(node -v)"
}

if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) {
  throw "corepack is required (bundled with Node.js)."
}

corepack enable | Out-Null
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  corepack prepare pnpm@latest --activate | Out-Null
}

Write-Host "[AION] Installing dependencies..."
pnpm install

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "[AION] Created .env from .env.example"
}

$resolvedAionCore = ""
if ([string]::IsNullOrWhiteSpace($AionCoreConfig)) {
  $defaultAionCore = Join-Path $HOME ".aion-core/aion-core.json"
  if (Test-Path $defaultAionCore) {
    $resolvedAionCore = (Resolve-Path $defaultAionCore).Path
  }
} else {
  $candidate = $AionCoreConfig
  if ($candidate.StartsWith("~")) {
    $candidate = $candidate.Replace("~", $HOME)
  }
  if (Test-Path $candidate) {
    $resolvedAionCore = (Resolve-Path $candidate).Path
  } else {
    Write-Warning "[AION] AION_CORE config not found at $candidate. Keeping path for later."
    $resolvedAionCore = $candidate
  }
}

if ($Port -gt 0) {
  $env:AION_SETUP_PORT = $Port.ToString()
} else {
  Remove-Item Env:AION_SETUP_PORT -ErrorAction SilentlyContinue
}

if ($resolvedAionCore) {
  $env:AION_SETUP_AION_CORE = $resolvedAionCore.Replace("\", "/")
} else {
  Remove-Item Env:AION_SETUP_AION_CORE -ErrorAction SilentlyContinue
}

$envPatchScript = @'
const fs = require("node:fs");
const crypto = require("node:crypto");

const envPath = ".env";
let content = fs.readFileSync(envPath, "utf8");

function upsert(key, value) {
  const line = `${key}=${value}`;
  const active = new RegExp(`^${key}\\s*=.*$`, "m");
  const commented = new RegExp(`^#\\s*${key}\\s*=.*$`, "m");
  if (active.test(content)) {
    content = content.replace(active, line);
    return;
  }
  if (commented.test(content)) {
    content = content.replace(commented, line);
    return;
  }
  if (!content.endsWith("\n")) content += "\n";
  content += `${line}\n`;
}

function read(key) {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*(.*)$`, "m"));
  if (!match) return "";
  return match[1].trim().replace(/^['"]|['"]$/g, "");
}

const currentSecret = read("OAUTH_ENCRYPTION_SECRET");
if (!currentSecret || currentSecret === "__CHANGE_ME__") {
  const generated = crypto.randomBytes(32).toString("hex");
  upsert("OAUTH_ENCRYPTION_SECRET", `"${generated}"`);
  console.log("[AION] Generated OAUTH_ENCRYPTION_SECRET");
}

const currentInboxSecret = read("INBOX_WEBHOOK_SECRET");
if (!currentInboxSecret || currentInboxSecret === "__CHANGE_ME__") {
  const generatedInbox = crypto.randomBytes(32).toString("hex");
  upsert("INBOX_WEBHOOK_SECRET", `"${generatedInbox}"`);
  console.log("[AION] Generated INBOX_WEBHOOK_SECRET");
}

const port = process.env.AION_SETUP_PORT?.trim();
if (port) {
  upsert("PORT", port);
  console.log(`[AION] Set PORT=${port}`);
}

const aionCore = process.env.AION_SETUP_AION_CORE?.trim();
if (aionCore) {
  const normalized = aionCore.replace(/\\/g, "/");
  upsert("AION_CORE_CONFIG", `"${normalized}"`);
  console.log(`[AION] Set AION_CORE_CONFIG=${normalized}`);
}

fs.writeFileSync(envPath, content, "utf8");
'@
node -e $envPatchScript

Remove-Item Env:AION_SETUP_PORT -ErrorAction SilentlyContinue
Remove-Item Env:AION_SETUP_AION_CORE -ErrorAction SilentlyContinue

$portToUse = $Port
if ($portToUse -le 0) {
  $portLine = Select-String -Path ".env" -Pattern "^\s*PORT\s*=" | Select-Object -First 1
  if ($portLine) {
    $rawPort = ($portLine.Line -split "=")[1].Trim().Trim('"').Trim("'")
    if ($rawPort -match "^\d+$") {
      $portToUse = [int]$rawPort
    }
  }
}
if ($portToUse -le 0) {
  $portToUse = 8790
}

$setupArgs = @("setup", "--", "--port", $portToUse.ToString())
if ($AgentsPath) {
  $setupArgs += @("--agents-path", $AgentsPath)
}

Write-Host "[AION] Installing AGENTS.md orchestration rules..."
& pnpm @setupArgs

Write-Host ""
Write-Host "[AION] Setup complete."
Write-Host "Frontend: http://127.0.0.1:8800"
Write-Host "API:      http://127.0.0.1:$portToUse/healthz"

if ($Start) {
  Write-Host "[AION] Starting development server..."
  pnpm dev:local
  exit $LASTEXITCODE
}

Write-Host "Run 'pnpm dev:local' to start."
