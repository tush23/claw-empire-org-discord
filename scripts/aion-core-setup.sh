#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
AION one-click setup (macOS/Linux)

Usage:
  bash scripts/aion-core-setup.sh [--agents-path PATH] [--port PORT] [--aion-core-config PATH] [--start]

Options:
  --agents-path PATH       Custom AGENTS.md path for pnpm setup
  --port PORT              Override PORT in .env and AGENTS template injection
  --aion-core-config PATH   Path to aion-core.json (default: ~/.aion-core/aion-core.json when present)
  --start                  Start pnpm dev:local after setup
EOF
}

expand_path() {
  local input="$1"
  case "$input" in
    "~") printf '%s\n' "${HOME}" ;;
    "~/"*) printf '%s\n' "${HOME}/${input#~/}" ;;
    *) printf '%s\n' "$input" ;;
  esac
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

AGENTS_PATH=""
PORT=""
AION_CORE_CONFIG=""
START_AFTER_SETUP="0"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --agents-path)
      [[ $# -ge 2 ]] || { echo "Missing value for --agents-path" >&2; exit 1; }
      AGENTS_PATH="$2"
      shift 2
      ;;
    --port)
      [[ $# -ge 2 ]] || { echo "Missing value for --port" >&2; exit 1; }
      PORT="$2"
      shift 2
      ;;
    --aion-core-config)
      [[ $# -ge 2 ]] || { echo "Missing value for --aion-core-config" >&2; exit 1; }
      AION_CORE_CONFIG="$2"
      shift 2
      ;;
    --start)
      START_AFTER_SETUP="1"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ ! -f package.json || ! -f scripts/setup.mjs ]]; then
  echo "Run this script from the AION repository." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22+ is required. Install from https://nodejs.org/" >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [[ "${NODE_MAJOR}" -lt 22 ]]; then
  echo "Node.js 22+ is required. Current: $(node -v)" >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  if ! command -v corepack >/dev/null 2>&1; then
    echo "pnpm is required. Install via: npm install -g pnpm" >&2
    exit 1
  fi
  corepack enable >/dev/null 2>&1 || true
  corepack prepare pnpm@latest --activate >/dev/null 2>&1
fi

echo "[AION] Installing dependencies..."
pnpm install

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "[AION] Created .env from .env.example"
fi

if [[ -z "${AION_CORE_CONFIG}" ]]; then
  DEFAULT_AION_CORE_CONFIG="$(expand_path "~/.aion-core/aion-core.json")"
  if [[ -f "${DEFAULT_AION_CORE_CONFIG}" ]]; then
    AION_CORE_CONFIG="${DEFAULT_AION_CORE_CONFIG}"
  fi
else
  AION_CORE_CONFIG="$(expand_path "${AION_CORE_CONFIG}")"
  if [[ ! -f "${AION_CORE_CONFIG}" ]]; then
    echo "[AION] Warning: AION_CORE config not found at ${AION_CORE_CONFIG}. Keeping path for later."
  fi
fi

if [[ -n "${PORT}" ]]; then
  export AION_SETUP_PORT="${PORT}"
else
  unset AION_SETUP_PORT || true
fi

if [[ -n "${AION_CORE_CONFIG}" ]]; then
  export AION_SETUP_AION_CORE="${AION_CORE_CONFIG}"
else
  unset AION_SETUP_AION_CORE || true
fi

node <<'NODE'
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
NODE

unset AION_SETUP_PORT || true
unset AION_SETUP_AION_CORE || true

PORT_TO_USE="${PORT}"
if [[ -z "${PORT_TO_USE}" ]]; then
  PORT_TO_USE="$(awk -F= '/^[[:space:]]*PORT[[:space:]]*=/{gsub(/["'"'"'[:space:]]/, "", $2); print $2; exit}' .env || true)"
fi
if [[ -z "${PORT_TO_USE}" ]]; then
  PORT_TO_USE="8790"
fi

SETUP_ARGS=(--port "${PORT_TO_USE}")
if [[ -n "${AGENTS_PATH}" ]]; then
  SETUP_ARGS+=(--agents-path "${AGENTS_PATH}")
fi

echo "[AION] Installing AGENTS.md orchestration rules..."
pnpm setup -- "${SETUP_ARGS[@]}"

echo
echo "[AION] Setup complete."
echo "Frontend: http://127.0.0.1:8800"
echo "API:      http://127.0.0.1:${PORT_TO_USE}/healthz"

if [[ "${START_AFTER_SETUP}" == "1" ]]; then
  echo "[AION] Starting development server..."
  exec pnpm dev:local
fi

echo "Run 'pnpm dev:local' to start."
