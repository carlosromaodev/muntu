@echo off
rem Abre o MUNTU Treinos no navegador (http://localhost:8083).
rem Usa as dependências já instaladas na pasta do MUNTU (..\node_modules).
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
title MUNTU Treinos - web
cd /d "%~dp0"
call ..\node_modules\.bin\expo start --web --port 8083
pause
