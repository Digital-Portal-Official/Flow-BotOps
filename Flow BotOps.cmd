@echo off
powershell.exe -NoProfile -STA -File "%~dp0Presenter.ps1"
if errorlevel 1 pause
