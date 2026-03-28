@echo off
setlocal EnableExtensions
title AION Launcher

cd /d "%~dp0.."
set "REPO_DIR=%cd%"

echo [AION] Preparing startup from %REPO_DIR%
echo [AION] Cleaning previous AION dev processes...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kill-aion-dev.ps1" -RepoDir "%REPO_DIR%"

echo [AION] Starting v2.0.2...
corepack pnpm dev:local
echo.
echo [AION] Exited with code %ERRORLEVEL%
pause
