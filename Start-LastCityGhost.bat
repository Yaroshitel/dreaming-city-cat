@echo off
if exist "%~dp0package.json" (
  cd /d "%~dp0"
) else (
  cd /d "%USERPROFILE%\.gemini\antigravity\scratch\dreaming-city-cat"
)

if not exist ".\node_modules\electron\dist\electron.exe" (
  echo Installing dependencies for Last City Ghost...
  call npm install
)

start "" ".\node_modules\electron\dist\electron.exe" ghost/main.js
