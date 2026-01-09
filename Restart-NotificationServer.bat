@echo off
title Restarting Notification Server...

:: Kill any existing notification server processes
taskkill /F /FI "WINDOWTITLE eq YouTube Autoplay Blocker*" >nul 2>&1

:: Wait a moment
timeout /t 1 /nobreak >nul

:: Start fresh server
start "" "%~dp0Start-NotificationServer.bat"

exit
