@echo off
echo === [1/2] Generando monumentos modulares GLB (Draco) ===
blender --background --python blender/generar_monumentos_glb.py
if %errorlevel% neq 0 exit /b %errorlevel%

echo === [2/2] Comprimiendo planetas con Draco y generando manifiesto ===
blender --background --python blender/comprimir_planetas_draco.py
if %errorlevel% neq 0 exit /b %errorlevel%

echo === Pipeline 3D completado con exito ===
