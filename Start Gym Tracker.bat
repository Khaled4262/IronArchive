@echo off
title Gym Tracker
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node is not installed. Get it from https://nodejs.org and start this again.
  pause
  exit /b 1
)
node serve.mjs --open
pause
