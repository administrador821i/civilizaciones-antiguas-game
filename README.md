# Civilizaciones Antiguas

Un planeta Tierra estilo Google Earth donde las civilizaciones antiguas están recreadas en su esplendor, tal como eran antes de desaparecer, y se pueden explorar por dentro como en un juego.

## Cómo jugar

Abre `index.html` en el navegador. No necesita servidor ni instalación.

- Gira y acerca el planeta, busca una civilización o usa la línea de tiempo por eras.
- Entra a cada civilización y explora su interior: camina (WASD o el control en pantalla), vista aérea, tour automático o salta directo a los puntos de interés.

## Edición Unificada: Reloj Cósmico y Éxodo

`Edicion-Unificada.html` es una partida de estrategia sobre la Tierra y el sistema solar. Eliges una civilización fundadora, mandas expediciones que disuelven la niebla del mapa, esperas las alineaciones de los astros para subir de era, investigas, superas crisis climáticas y lanzas un arca que funda una colonia en Marte, Venus o la Luna. Las colonias aparecen también en `Mundos-Habitables.html`.

- Necesita servidor local e internet: `python -m http.server 3000` y abre `http://localhost:3000/Edicion-Unificada.html`.
- Teclas: Espacio pausa el reloj, 1-9 vuela a cada ciudad, H oculta los paneles, S silencia.
- La partida se guarda sola en el navegador; «Guardar JSON» y «Cargar JSON» la llevan a otro equipo.
- Pruebas: `node --test pruebas/partida.test.mjs`. Reglas técnicas: `AGENTS.md`.
- Mapas de la Tierra: NASA (Blue Marble, topografía y agua), tomados del paquete `three-globe` (MIT).

## Civilizaciones incluidas

- **Atlántida** — isla de anillos con el Templo de Poseidón.
- **Antiguo Egipto** — Giza: pirámides de caliza blanca con piramidión dorado, la Gran Esfinge completa, la calzada procesional, el templo del valle y el Nilo con felucas.
- **Machu Picchu** — ciudadela inca con techos de ichu y terrazas de cultivo.

## Próximas

Babilonia, Atenas, Roma, Chichén Itzá y China.

## Planetas en 3D (Blender)

`blender/sistema_solar.py` genera `blender/sistema_solar.blend`: el Sol, los 8 planetas, la Luna, Plutón, los anillos de Saturno y Urano y el cinturón de asteroides, con texturas propias (Gran Mancha Roja, casquetes de Marte, nubes y atmósfera de la Tierra, corazón de Plutón), rotación de cada planeta con su inclinación real y órbitas animadas en un bucle de 240 fotogramas.

- Abrir: `blender/sistema_solar.blend` (las texturas van dentro del archivo).
- Regenerar: `python blender/sistema_solar.py salida --render --anim --retratos` con el módulo `bpy` (`pip install bpy`, Python 3.11).
- Para el juego: `assets/planetas/*.glb`, un archivo por cuerpo con su textura y su giro, listo para `GLTFLoader` de three.js.

## Monumentos en 3D (Blender)

`blender/generar_monumentos_glb.py` genera `assets/monumentos/civilizaciones_modulares.glb`: crómlech (era 1), zigurat (era 2), templo clásico (era 3) y observatorio (era 4), con la piedra horneada en un atlas compartido de color, normal y rugosidad.

- Regenerar: `blender --background --python blender/generar_monumentos_glb.py` (o `python` con el módulo `bpy`). El horneado tarda unos 6 minutos con 4 núcleos.
- `js/graficos.js` los coloca en el globo de `Tierra-Civilizaciones-Antiguas-3D.html`; para añadir un sitio, agrega una línea a `ASENTAMIENTOS`.
- Hace falta abrir el juego desde un servidor (`python -m http.server`): con `file://` el navegador bloquea la carga del GLB.
