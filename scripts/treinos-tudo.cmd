@echo off
setlocal EnableExtensions
title MUNTU Treinos - tudo
rem Arranca a API do Treinos numa janela e o Expo Go nesta.
rem Argumentos passam para o treinos-expo-go.cmd (por exemplo: limpo).
cd /d "%~dp0"
if not exist "%~dp0..\treino\node_modules\expo-notifications\build\index.js" call "%~dp0treinos-dependencias.cmd"
if not exist "%~dp0..\treino\node_modules\@react-native-async-storage\async-storage\lib\commonjs\index.js" call "%~dp0treinos-dependencias.cmd"
if not exist "%~dp0..\treino\node_modules\react-native-webview\package.json" call "%~dp0treinos-dependencias.cmd"
if not exist "%~dp0..\treino\node_modules\expo-camera\package.json" call "%~dp0treinos-dependencias.cmd"
start "MUNTU Treinos - API" cmd /c "%~dp0..\treino\backend-arrancar.cmd"
echo  A API esta a arrancar noutra janela (http://localhost:3100/v1).
timeout /t 6 >nul
call "%~dp0treinos-expo-go.cmd" %*
