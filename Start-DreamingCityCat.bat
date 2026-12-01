@echo off
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  cd /d "%~dp0"
) else (
  cd /d "%USERPROFILE%\.gemini\antigravity\scratch\dreaming-city-cat"
)
start "" ".\node_modules\electron\dist\electron.exe" .
