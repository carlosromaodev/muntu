@echo off
setlocal EnableExtensions
title MUNTU Treinos - Expo Go
rem ---------------------------------------------------------------------------
rem  Arranca o MUNTU Treinos (pasta treino\) para a app Expo Go.
rem  Leia o QR com o telemovel ligado a mesma rede Wi-Fi que este PC.
rem  Usa as dependencias ja instaladas em node_modules (scripts\instalar.cmd).
rem  Porta 8082, para poder correr ao mesmo tempo que o MUNTU Ginasio (8081).
rem  Opcoes:  treinos-expo-go.cmd tunel   ^(outra rede, via tunel^)
rem           treinos-expo-go.cmd limpo   ^(limpa a cache do Metro^)
rem ---------------------------------------------------------------------------
cd /d "%~dp0..\treino"
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
if not exist "..\node_modules\.bin\expo.cmd" (
  echo.
  echo  Falta instalar o MUNTU. Corra primeiro scripts\instalar.cmd
  pause
  exit /b 1
)
set "EXTRA="
if /i "%~1"=="tunel" set "EXTRA=--tunnel"
if /i "%~1"=="limpo" set "EXTRA=--clear"
echo.
echo  MUNTU Treinos no Expo Go - leia o QR com a camara ^(iPhone^) ou com o Expo Go ^(Android^).
echo  Fechar esta janela para parar.
echo.
call ..\node_modules\.bin\expo start --go --port 8082 %EXTRA%
pause
