@echo off
rem Bog'cha: backend, bot va saytni yashirin ishga tushiradi (oynasiz).
rem To'xtatish: toxtatish.bat. Loglar: logs papkasi.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\toxtatish.ps1" >nul
wscript "%~dp0scripts\yashirin.vbs"
timeout /t 8 /nobreak >nul
start "" http://localhost:3000
