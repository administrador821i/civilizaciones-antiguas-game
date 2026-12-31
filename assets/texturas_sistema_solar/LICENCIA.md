# Texturas del Sistema Solar

Archivos: `2k_jupiter.jpg`, `2k_saturn.jpg`, `2k_sun.jpg` (2048×1024), `1k_mars.jpg`, `1k_mercury.jpg`, `1k_venus_atmosphere.jpg`, `1k_uranus.jpg`, `1k_neptune.jpg` (1024×512), `2k_saturn_ring_alpha.png` (2048×125, alfa de los anillos).

Origen: Solar System Scope, Texture Library (https://www.solarsystemscope.com/textures/). Basadas en datos y mapas de la NASA y del USGS (Cassini para Júpiter y Saturno, mapas de la NASA/USGS para Marte, Mercurio y Venus).

Licencia: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/. Crédito obligatorio: **Solar System Scope**.

Cambios: redimensionadas (las de 1024 px son reducciones de la versión 2k) y convertidas a JPG. Los anillos de Saturno se usan para su alfa y su color.

Uso: `js/universo.js` (`getRealSolarTexture`, `REAL_SOLAR_FILES`). Se cargan al crear cada cuerpo del sistema solar; con `file://` se conserva el material procedural.

Si una textura no carga, el cuerpo vuelve al material procedural (captura en docs/capturas/sistema-solar/fallback_textura_no_carga.png).

Crédito visible: línea «Texturas: Solar System Scope, CC BY 4.0» en la vista del universo (`.uni-credit` en `js/universo.js`). La partida no tiene pantalla de créditos.
