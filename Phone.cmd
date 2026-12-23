@echo off
cd /d "%~dp0"
node desktop/launch.mjs --https --mdns
pause
