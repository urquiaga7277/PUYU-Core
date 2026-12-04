@echo off
cd /d "%~dp0"
python -B iniciar.py
if errorlevel 1 pause
