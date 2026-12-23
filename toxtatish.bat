@echo off
rem Bog'cha: backend, bot va saytni to'xtatadi.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\toxtatish.ps1"
timeout /t 3 >nul
