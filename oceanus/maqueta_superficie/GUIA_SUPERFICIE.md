# Oceanus: maqueta de la superficie sobre el agua

Guía para que un agente monte o revise la superficie de Oceanus (Sagitario A) sobre el agua, sin reinventar el encuadre, la escala ni la paleta.

## 1. Alcance
Entra: mar en calma con oleaje del modificador Ocean, islas pequeñas de roca, el habitat modular (anillo, torre central, 6 cúpulas, 4 tubos con fuelles) y 2 torres mareomotrices con rotor vertical.
No entra (se hace aparte): montañas flotantes, cables de tensión y fauna bajo el agua (ver `oceanus/blender/fase3b/`), volúmenes de niebla o nubes dentro del encuadre.

## 2. Escala y unidades
- Métrico, 1 unidad = 1 m, gravedad -8.33 m/s² en Z, 24 fps.
- Nivel del mar: z = 0.
- Habitat: anillo de 55 m de diámetro exterior, torre central de 30 m, cúpulas de radio 3 m.
- Torres mareomotrices: fuste de 38 m de alto, rotor de 16.5 m de radio, a 60 m del habitat.
- Islas: roca de unos 40 m de eslora (Isla_Roca_Principal) y una secundaria menor.

## 3. Reglas de composición
- Islas pequeñas en vez de 0 % de tierra: la regla de fase 2. Las láminas de la guía que dicen «0 % continentes» no aplican a la superficie.
- Un volumen dentro del encuadre oscurece toda la escena (lección de la fase de cine). Si hay niebla o humo, ponerlo fuera del campo de la cámara.
- Cámara de referencia: (0, -260, 110), inclinación 67°, 50 mm. Encuadra islas, habitat y ambas torres a la vez.
- El mar debe llegar al horizonte: plano de 1400 m y modificador Ocean con tamaño espacial de 600 m evitan el borde visible.

## 4. Paleta
- Agua: azul verdoso oscuro (0.02, 0.12, 0.16), rugosidad 0.05.
- Roca de isla: ocre gris (0.42, 0.36, 0.30), rugosidad 0.9.
- Titanio del habitat y torres: blanco metálico (0.85, 0.87, 0.9), metálico 0.6.
- Cúpulas: policristal azul (0.2, 0.55, 0.6), rugosidad 0.05.
- Luz: sol ámbar K2V (1.0, 0.72, 0.42), energía 4, inclinación 55°.
- Cielo: ocre cálido (0.55, 0.38, 0.25), fuerza 0.8.

## 5. Cómo reproducirlo
```
cd oceanus/maqueta_superficie
<venv>/bin/python maqueta_superficie.py
```
Venv con `uv venv -p 3.11` y `uv pip install bpy==5.0.1`. El script crea `maqueta_superficie_check.png` (960x540, Cycles CPU, 32 muestras, unos 9 s) y `maqueta_superficie_v001.blend`.

## 6. Criterios de aceptación
1. El render de comprobación muestra islas, habitat con cúpulas y ambas torres con rotor, sin objetos cortados por el encuadre.
2. No hay borde del plano visible en el horizonte ni en los laterales.
3. No hay volúmenes oscureciendo la escena.
4. Las colecciones son `01_SUPERFICIE_MAR`, `02_ISLAS`, `03_HABITAT`, `04_TORRES_MAREOMOTRICES`, `05_LUZ_Y_CAMARA`.

## 7. Límites conocidos (provisional)
- Geometría simplificada: sin detalle fino en el habitat, sin pasarelas, sin muelle ni quillas (fase 2 sí los tenía; se omiten aquí).
- Los tubos de unión quedan dentro del anillo en el render: su función es de conexión, no de silueta.
- Islas con ruido de desplazamiento procedural, no roca escaneada. Sustituir por la roca CC0 de `oceanus/fuentes/` si se quiere acabado real.
- Ocean con spatial_size 600 m: oleaje más suave que el de fase 1 (200 m). Elegido para quitar el borde del plano; si se quiere más oleaje, subir choppiness antes que bajar el tamaño.
- Sin ciclo de sol ni niebla. Pendiente de Brando.
