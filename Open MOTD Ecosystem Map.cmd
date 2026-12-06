@echo off
rem Opens MOTD Ecosystem Map in your default web browser.
rem Keep this file in the same folder as index.html.
if not exist "%~dp0index.html" (
  echo index.html was not found next to this file.
  pause
  exit /b 1
)
start "" "%~dp0index.html"
