@echo off
if exist "%~dp0package.json" (
  cd /d "%~dp0"
) else (
  cd /d "%USERPROFILE%\.gemini\antigravity\scratch\dreaming-city-cat"
)

if exist "C:\Program Files\nodejs\npm.cmd" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

if not exist ".\node_modules\electron\dist\electron.exe" (
  where npm >nul 2>&1
  if errorlevel 1 (
    echo Node.js is not installed. Please install it from https://nodejs.org/ and try again.
    pause
    exit /b 1
  )
  echo Installing dependencies for Last City Ghost...
  call npm install
  if not exist ".\node_modules\electron\dist\electron.exe" (
    if exist ".\node_modules\electron\install.js" (
      echo Downloading Electron runtime...
      node ".\node_modules\electron\install.js"
    )
  )
)

start "" ".\node_modules\electron\dist\electron.exe" ghost/main.js
