@echo off
setlocal EnableExtensions
title MUNTU Treinos - dependencias da app
rem Instala em treino\node_modules os pacotes da app que o MUNTU nao tem
rem (GPS, notificacoes, mapa, sessao guardada, sons, convites). Precisa de internet.
cd /d "%~dp0..\treino"
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
node tools\instalar-dependencias.mjs
if errorlevel 1 (
  echo.
  echo  Falhou. Confirme a ligacao a internet e tente de novo.
  pause
  exit /b 1
)
echo.
echo  Agora arranque com: scripts\treinos-tudo.cmd limpo
timeout /t 8 >nul
