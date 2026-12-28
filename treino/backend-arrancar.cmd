@echo off
setlocal EnableExtensions
title MUNTU Treinos - API
rem Arranca a API do Treinos em http://localhost:3100/v1 com o PostgreSQL
rem embutido (dados em backend\.data). Para PostgreSQL real, defina DATABASE_URL.
rem Chaves (SMS da Ombala, Ginasio): ficheiro backend\.env (ver backend\.env.example).
cd /d "%~dp0backend"
if exist "%LOCALAPPDATA%\muntu-node\node.exe" set "PATH=%LOCALAPPDATA%\muntu-node;%PATH%"
rem Primeira vez: as dependencias ja vem prontas em backend-modulos.tgz (nao precisa de internet).
if not exist node_modules\fastify\package.json if exist backend-modulos.tgz (
  echo  A preparar o backend pela primeira vez...
  tar -xzf backend-modulos.tgz
)
if not exist node_modules\fastify\package.json (
  echo  Faltam as dependencias do backend. Corra treino\backend-instalar.cmd
  pause
  exit /b 1
)
rem Com o TypeScript instalado (backend-instalar.cmd) compila o codigo; sem ele usa o dist ja compilado.
if exist node_modules\typescript\package.json (
  call npm run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
rem Dados de exemplo: so cria na primeira vez (depois detecta e salta).
node dist/src/db/seed.js
echo.
echo  API: http://localhost:3100/v1/saude
echo  O telemovel chega a API pelo proprio Expo (mesmo endereco do QR), nao precisa de outra porta.
if not exist .env echo  SMS: sem OMBALA_TOKEN em backend\.env o codigo aparece no ecra da app.
echo  Contas de exemplo: 923 100 001 a 923 100 012 (o codigo aparece sempre no ecra).
echo  Fechar esta janela para parar.
echo.
node dist/src/main.js
pause
