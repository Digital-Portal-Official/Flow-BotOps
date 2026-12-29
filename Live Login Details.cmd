@echo off
powershell.exe -NoProfile -STA -File "%~dp0Presenter.ps1" -Details
if errorlevel 1 pause
