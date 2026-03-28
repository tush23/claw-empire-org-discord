param(
  [string]$AgentsPath = "",
  [int]$Port = 0,
  [string]$AION CoreConfig = "",
  [switch]$Start
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = Join-Path $scriptDir "scripts/aion-core-setup.ps1"

$forward = @()
if ($AgentsPath) { $forward += @("-AgentsPath", $AgentsPath) }
if ($Port -gt 0) { $forward += @("-Port", $Port) }
if ($AION CoreConfig) { $forward += @("-AION CoreConfig", $AION CoreConfig) }
if ($Start) { $forward += "-Start" }

& $target @forward
exit $LASTEXITCODE
