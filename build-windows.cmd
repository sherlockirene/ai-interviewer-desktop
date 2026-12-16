@echo off
rem Pull current branch and build a local candidate. Never install or launch.
cd /d "%~dp0"
call pnpm.cmd windows:build:latest %*
set "buildResult=%errorlevel%"
echo.
if not "%buildResult%"=="0" echo Build failed. Existing files and packages were kept.
pause
exit /b %buildResult%
