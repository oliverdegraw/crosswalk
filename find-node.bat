@echo off
echo Diagnosing Node.js location... > "%~dp0node-diag.txt"
echo. >> "%~dp0node-diag.txt"
echo PATH: >> "%~dp0node-diag.txt"
echo %PATH% >> "%~dp0node-diag.txt"
echo. >> "%~dp0node-diag.txt"
echo WHERE node: >> "%~dp0node-diag.txt"
where node >> "%~dp0node-diag.txt" 2>&1
echo. >> "%~dp0node-diag.txt"
echo WHERE npm: >> "%~dp0node-diag.txt"
where npm >> "%~dp0node-diag.txt" 2>&1
echo. >> "%~dp0node-diag.txt"
echo Checking common locations: >> "%~dp0node-diag.txt"
if exist "C:\Program Files\nodejs\node.exe" echo Found: C:\Program Files\nodejs >> "%~dp0node-diag.txt"
if exist "C:\Program Files (x86)\nodejs\node.exe" echo Found: C:\Program Files (x86)\nodejs >> "%~dp0node-diag.txt"
dir "%APPDATA%\nvm" >> "%~dp0node-diag.txt" 2>&1
dir "%LOCALAPPDATA%\nvm" >> "%~dp0node-diag.txt" 2>&1
dir "C:\nvm" >> "%~dp0node-diag.txt" 2>&1
echo Done. >> "%~dp0node-diag.txt"
echo Wrote node-diag.txt
