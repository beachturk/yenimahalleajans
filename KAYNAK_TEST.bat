@echo off
chcp 65001 >nul
cd /d "%~dp0"
node _motor\kaynak-test.js yenimahalleajans.com
pause
