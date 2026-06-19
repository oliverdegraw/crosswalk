@echo off
echo Crosswalk - Dev Setup
echo =====================
cd /d "%~dp0"

:: Add common Node.js install locations to PATH
set "PATH=%PATH%;C:\Program Files\nodejs;C:\Program Files (x86)\nodejs"
for /d %%i in ("%APPDATA%\nvm\v*") do se