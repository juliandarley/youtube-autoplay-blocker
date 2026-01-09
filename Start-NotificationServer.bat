@echo off
title YouTube Autoplay Blocker - Notification Server
powershell -ExecutionPolicy Bypass -File "%~dp0notification-server.ps1"
pause
