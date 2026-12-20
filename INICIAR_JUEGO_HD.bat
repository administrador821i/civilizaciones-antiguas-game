@echo off
title Servidor HD Local - Civilizaciones 3D (Atlantida / Egipto / Utopia)
set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "ROOT_DIR=%%~fI"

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
where npx >nul 2>nul
if %errorlevel%==0 (
  echo Iniciando servidor Node en "%ROOT_DIR%" puerto 8777...
  npx -y http-server "%ROOT_DIR%" -p 8777 --cors -c-1 -o "/planeta/Tierra%%20Civilizaciones%%20Antiguas%%203D.html"
  goto :end
)
echo ERROR: No se encontro Python ni Node.js para iniciar el servidor local.
:end
pause
