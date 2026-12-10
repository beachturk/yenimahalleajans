@echo off
chcp 65001 >nul
cd /d "%~dp0"
set /p ANTHROPIC_API_KEY=Claude API anahtari (bos birakirsan sadece bulten + kuyruk calisir): 
node _motor\gunluk-yayin.js yenimahalleajans.com
pause
