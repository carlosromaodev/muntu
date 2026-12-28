@echo off
setlocal EnableExtensions
title MUNTU Treinos - web
rem Abre o MUNTU Treinos no navegador em http://localhost:8083
cd /d "%~dp0..\treino"
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
if not exist "..\node_modules\.bin\expo.cmd" (
  echo  Falta instalar o MUNTU. Corra primeiro scripts\instalar.cmd
  pause
  exit /b 1
)
call ..\node_modules\.bin\expo start --web --port 8083
pause
