@echo off
rem Nyalakan program printer label sekarang, dan otomatis setiap Windows menyala.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-startup.ps1"
pause
