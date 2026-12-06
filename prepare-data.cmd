@echo off
setlocal
cd /d "%~dp0"
node scripts\prepare-data.mjs
if errorlevel 1 (
  echo.
  echo Data preparation failed.
  pause
  exit /b %errorlevel%
)
echo.
echo Data preparation completed.
