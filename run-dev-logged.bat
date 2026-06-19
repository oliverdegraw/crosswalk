@echo off
set "LOG=%~dp0dev-run.log"
echo === Dev Run Log === > "%LOG%"
echo %DATE% %TIME% >> "%LOG%"
echo. >> "%LOG%"

echo PATH: >> "%LOG%"
echo %PATH% >> "%LOG%"
echo. >> "%LOG%"

cd /d "%~dp0"
echo CWD: >> "%LOG%"
cd >> "%LOG%"
echo. >> "%LOG%"

where node >> "%LOG%" 2>&1
where npm >> "%LOG%" 2>&1
echo. >> "%LOG%"

echo Running npm install... >> "%LOG%"
call npm install >> "%LOG%" 2>&1
echo npm install exit code: %ERRORLEVEL% >> "%LOG%"
echo. >> "%LOG%"

echo Running npm run dev... >> "%LOG%"
start "Crosswalk Dev Server" cmd /k "cd /d %~dp0 && npm run dev"
echo Started. >> "%LOG%"
