@echo off
title Servidor HD Local - Civilizaciones Antiguas y Universo 3D
set "SCRIPT_DIR=%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
  python "%SCRIPT_DIR%servidor_hd.py"
  goto :end
)
where py >nul 2>nul
if %errorlevel%==0 (
  py "%SCRIPT_DIR%servidor_hd.py"
  goto :end
)
where node >nul 2>nul
if %errorlevel%==0 (
  node "%SCRIPT_DIR%server.js" --open
  goto :end
)
where npx >nul 2>nul
if %errorlevel%==0 (
  echo Iniciando servidor Node en "%SCRIPT_DIR%" puerto 8777...
  npx -y http-server "%SCRIPT_DIR%" -p 8777 --cors -c-1 -o "/index.html"
  goto :end
)
echo ERROR: No se encontro Python ni Node.js para iniciar el servidor local.
:end
pause
