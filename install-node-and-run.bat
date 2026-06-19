@echo off
echo Crosswalk Setup - Installing Node.js
echo =====================================
echo.

:: Check if Node is already installed
where node >nul 2>&1
if not errorlevel 1 (
  echo Node.js already found, skipping install.
  goto :run
)

echo Node.js not found. Installing via winget...
winget install --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 (
  echo.
  echo winget install failed. Please install Node.js manually:
  echo   1. Go to https://nodejs.org
  echo   2. Download and install the LTS version
  echo   3. Re-run dev-start.bat
  pause
  exit /b 1
)

echo.
echo Node.js installed. Refreshing PATH...
:: Refresh PATH from registry
for /f "tokens=2*" %%a in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v PATH') do set "SYSPATH=%%b"
for /f "tokens=2*" %%a in ('reg query "HKCU\Environment" /v PATH 2^>nul') do set "USERPATH=%%b"
set "PATH=%SYSPATH%;%USERPATH%"

:run
echo.
echo Node version:
node --version
echo npm version:
npm --version
echo.
cd /d "%~dp0"
echo Installing project dependencies...
call npm install
if errorlevel 1 (
  echo npm install failed.
  pause
  exit /b 1
)
echo.
echo Starting Crosswalk dev server...
echo Open http://localhost:3000 in your browser.
echo.
call npm run dev
pause
