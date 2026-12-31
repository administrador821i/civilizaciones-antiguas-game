# Texturas de la Tierra y la Luna

Archivos: `earth_atmos_2048.jpg`, `earth_normal_2048.jpg`, `earth_clouds_1024.png`, `moon_1024.jpg`.

Origen: carpeta `examples/textures/planets` de three.js (https://github.com/mrdoob/three.js), que los distribuye con el proyecto. Las imágenes derivan de material de la NASA (Blue Marble y mapas lunares), de dominio público según la política de medios de la NASA. three.js se publica con licencia MIT.

Uso: `js/universo.js` (`getRealEarthMoonTextures`). Tamaño total: ~1,5 MB.

Añadidos después (misma fuente, three.js examples/textures/planets):
- `earth_lights_2048.png`: luces urbanas nocturnas (emisivo), derivado de material NASA.
- `earth_specular_2048.jpg`: mapa especular (océano); se invierte en el código para usarlo como rugosidad.
