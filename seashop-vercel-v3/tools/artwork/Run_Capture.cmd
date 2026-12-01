@echo off
cd /d "%~dp0"
py -3 -c "import PIL" >nul 2>&1
if errorlevel 1 py -3 -m pip install Pillow
py -3 Seashop_Capture.py
if errorlevel 1 pause
