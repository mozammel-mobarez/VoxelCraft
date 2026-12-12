@echo off
setlocal
cd /d "%~dp0"
set "TURSO_AUTH_TOKEN="
set "TURSO_DATABASE_URL="
set "NODE_OPTIONS="
set "RUNTIME=node"
if exist "%~dp0runtime\node.exe" set "RUNTIME=%~dp0runtime\node.exe"
"%RUNTIME%" --version >nul 2>&1
if errorlevel 1 (
 echo Node.js was not found. Use the portable Windows ZIP or install Node.js 24.
 pause
 exit /b 1
)
"%RUNTIME%" start-local.js
if errorlevel 1 pause
endlocal
