# Oceanus: maqueta de la superficie sobre el agua

Guía para que un agente monte o revise la superficie de Oceanus (Sagitario A) sobre el agua, sin reinventar el encuadre, la escala ni la paleta.

## 1. Alcance
Entra: mar en calma con oleaje del modificador Ocean, dos islas pequeñas de roca, el habitat modular (anillo, torre central con cúpula, 6 cúpulas de anillo, 4 tubos de tránsito con fuelles) y 2 torres mareomotrices con rotor.
No entra (se hace aparte): montañas flotantes, cables de tensión y fauna bajo el agua (ver `oceanus/blender/fase3b/`), volúmenes de niebla o nubes dentro del encuadre.

## 2. Escala y unidades
- Métrico, 1 unidad = 1 m, gravedad -8.33 m/s² en Z, 24 fps.
- Nivel del mar: z = 0.
- Habitat: anillo de 55 m de diámetro exterior, torre central de 30 m con cúpula de radio 6 m, cúpulas de anillo de radio 3 m.
- Tubos de tránsito: del anillo (r 17.5 m) hasta r 30 m, a nivel del mar, con 2 fuelles por tubo.
- Torres mareomotrices: fuste de 38 m centrado en z = -2, a 60 m del habitat. Rotor de 16.5 m de radio en z = 14, girado 90° en Y (como fase 2).
- Islas: roca de unos 40 m de eslora (Isla_Roca_Principal, en -70, 40) y una secundaria de unos 22 m (semiejes 11, 9, 3; en 55, -60).

## 3. Reglas de composición
- Islas pequeñas en vez de 0 % de tierra: la regla de fase 2. Las láminas de la guía que dicen «0 % continentes» no aplican a la superficie.
- Un volumen dentro del encuadre oscurece toda la escena (lección de la fase de cine). Si hay niebla o humo, ponerlo fuera del campo de la cámara.
- Cámara de referencia: (0, -260, 110), inclinación 67°, 50 mm. Encuadra las dos islas, el habitat y las dos torres a la vez.
- El borde del mar no debe verse dentro del encuadre. El tamaño del mar lo fija `spatial_size` del modificador Ocean (600 m, unos ±300 m); el plano de entrada no cuenta porque con `geometry_mode='GENERATE'` el modificador sustituye su malla. El horizonte no entra en este encuadre.

## 4. Paleta
- Agua: azul verdoso oscuro (0.02, 0.12, 0.16), rugosidad 0.05.
- Roca de isla: ocre gris (0.42, 0.36, 0.30), rugosidad 0.9.
- Titanio del habitat, tubos y torres: blanco metálico (0.85, 0.87, 0.9), metálico 0.6.
- Cúpulas: policristal azul (0.2, 0.55, 0.6), rugosidad 0.05.
- Fuelles: negro mate (0.1, 0.12, 0.13), rugosidad 0.8.
- Rotores: metal claro (0.7, 0.72, 0.75), metálico 0.7.
- Luz: sol ámbar K2V (1.0, 0.72, 0.42), energía 4, inclinación 55°.
- Cielo: ocre cálido (0.55, 0.38, 0.25), fuerza 0.8.

## 5. Cómo reproducirlo
```
cd oceanus/maqueta_superficie
<venv>/bin/python maqueta_superficie.py
```
Venv con `uv venv -p 3.11` y `uv pip install bpy==5.0.1`. El script crea `maqueta_superficie_check.png` (960x540, Cycles CPU, 32 muestras, unos 9 s) y `maqueta_superficie_v001.blend` (no se versiona).

## 6. Criterios de aceptación
1. El render de comprobación muestra las dos islas, el habitat con cúpulas, y las dos torres con rotor, sin objetos cortados por el encuadre. Los tubos y fuelles quedan mayormente tapados por el anillo desde esta cámara: se comprueban en el .blend, no en el render.
2. No se ve el borde del mar dentro del encuadre.
3. No hay volúmenes oscureciendo la escena.
4. Las colecciones son `01_SUPERFICIE_MAR`, `02_ISLAS`, `03_HABITAT`, `04_TORRES_MAREOMOTRICES`, `05_LUZ_Y_CAMARA`.

## 7. Límites conocidos (provisional)
- Geometría simplificada: sin pasarelas, muelle ni quillas (fase 2 sí los tenía; se omiten aquí).
- Con esta cámara, los fuelles no se ven y de los tubos solo asoman unos muñones.
- Las torres y los rotores siguen la geometría de fase 2 tal cual; el rotor se lee como aro liso, sin palas.
- Islas con relieve procedural, no roca escaneada. Si se quiere acabado real, sustituir por una roca CC0 de la carpeta de fuentes del proyecto (no está en el repo).
- Oleaje con `spatial_size` 600 m: más suave que el de fase 1 (200 m). Elegido para no ver el borde del mar. Si se quiere más oleaje, subir choppiness antes que bajar el tamaño.
- Sin ciclo de sol ni niebla. Pendiente de Brando.
