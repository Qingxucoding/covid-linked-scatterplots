@echo off
setlocal
cd /d "%~dp0"
echo Starting the COVID-19 scatterplot server...
echo Open http://127.0.0.1:8000 in your browser.
echo Press Ctrl+C to stop the server.
echo.
node scripts\serve.mjs
if errorlevel 1 pause
