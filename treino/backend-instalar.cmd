@echo off
setlocal EnableExtensions
title MUNTU Treinos - instalar backend
rem ---------------------------------------------------------------------------
rem  Instala as dependencias do backend do Treinos (treino\backend), compila e
rem  corre os testes. Usa PostgreSQL embutido (PGlite): nao precisa de instalar
rem  o PostgreSQL. Registo em treino\backend.log
rem ---------------------------------------------------------------------------
cd /d "%~dp0"
set "LOG=%CD%\backend.log"
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
echo MUNTU Treinos backend - %date% %time% > "%LOG%"
node -v >> "%LOG%" 2>&1
cd backend
echo.
echo  1/4  npm install (pode demorar um ou dois minutos)
echo [npm install] >> "%LOG%"
call npm install --no-audit --no-fund >> "%LOG%" 2>&1
if errorlevel 1 goto falhou
echo  2/4  compilar
echo [build] >> "%LOG%"
call npm run build >> "%LOG%" 2>&1
if errorlevel 1 goto falhou
echo  3/4  testes
echo [test] >> "%LOG%"
call npm test >> "%LOG%" 2>&1
if errorlevel 1 goto falhou
echo  4/4  dados de exemplo de Luanda (atletas, corridas, territorio)
echo [seed] >> "%LOG%"
call node dist/src/db/seed.js >> "%LOG%" 2>&1
if errorlevel 1 goto falhou
echo [OK] >> "%LOG%"
echo.
echo  Backend do Treinos instalado e testes a passar. Registo: treino\backend.log
echo  Para arrancar a API: treino\backend-arrancar.cmd
timeout /t 8 >nul
exit /b 0
:falhou
echo [FALHOU] >> "%LOG%"
echo.
echo  Algo falhou. Veja treino\backend.log
timeout /t 8 >nul
exit /b 1
