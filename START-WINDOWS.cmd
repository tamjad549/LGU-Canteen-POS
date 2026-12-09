@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS, reopen this window, and try again.
  pause
  exit /b 1
)
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env. Enter your MySQL credentials and save the file.
  notepad ".env"
  echo After saving .env, run this file again.
  pause
  exit /b 0
)
if not exist "node_modules" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run setup
if errorlevel 1 goto failed
call npm.cmd run dev
if errorlevel 1 goto failed
exit /b 0
:failed
echo Startup stopped. Read the error above and WINDOWS-SETUP.md.
pause
exit /b 1
