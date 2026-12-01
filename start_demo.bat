@echo off
cd /d "%~dp0"

echo ========================================
echo       PARKEASE SMART PARKING SYSTEM
echo ========================================
echo.
echo Starting ParkEase server...
echo.

start "ParkEase Server" cmd /k ".\venv\Scripts\python.exe app.py"

timeout /t 4 /nobreak >nul

start http://127.0.0.1:5000/

echo.
echo ParkEase is ready!