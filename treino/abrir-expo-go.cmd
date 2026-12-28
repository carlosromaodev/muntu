@echo off
rem Servidor para a app Expo Go (telemóvel na mesma rede Wi-Fi; leia o QR).
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
title MUNTU Treinos - Expo Go
cd /d "%~dp0"
call ..\node_modules\.bin\expo start --port 8084
pause
