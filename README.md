# Civilizaciones Antiguas y Universo 3D

Experiencia 3D unificada en el navegador (Three.js / WebGL + activos Blender 5.3 GLB+LOD): explora la Tierra con **11 civilizaciones antiguas en su apogeo**, el **Grupo Local (6 galaxias)**, el **Sistema Solar 3D** y mundos habitables reales con entrada atmosférica en vivo y aterrizaje libre.

## Cómo jugar

- **Opción rápida**: abre `http://localhost:8080/index.html` ejecutando `INICIAR_JUEGO_HD.bat` (o `python servidor_hd.py`). Es necesario servirlo por HTTP local para cargar los modelos `.glb`.
- **Controles principales**:
  - `☰ Mundos`: único menú desplegable para viajar entre galaxias, sistemas y planetas.
  - `WASD` / Flechas / `Scroll`: volar o caminar.
  - `V`: alternar entre **vuelo libre** y **caminata a pie** en cualquier planeta sólido.
  - `Espacio`: subir en vuelo / saltar a pie. `Q` / `C`: descender y **aterrizar donde quieras**.
  - `E`: interactuar, escanear anomalías o despegar junto a la nave `Horizonte-I`.

## Contenido unificado

### 11 Civilizaciones Antiguas (Blender 5.3 GLB + LOD)
Atlántida, Antiguo Egipto (Guiza completa: 3 pirámides, Esfinge pintada `esfinge_perfecta`, pilono, colosos, obeliscos, calzada y palmeras), Machu Picchu (Inca), Babilonia, Atenas, Roma, Tenochtitlán, Chichén Itzá, Angkor Wat, Chang'an y Petra.

### Mundos Planetarios y Universo 3D
- **6 Galaxias** y **sistemas multi-estelares reales** sobre espacio profundo (`#000103`), con **ruido 3D isotrópico sin costuras** y **nubes ciclónicas animadas en vivo** (GLSL).
- **Próxima Centauri b**: entrada atmosférica con cúpula ciclónica 3D, cañón volcánico, río oscuro reflectante, rocas de basalto y vuelo/aterrizaje libre (sin vista interior `Corte 3D`).
- **Sgr A\* Arenis** (`calido_arido/` — 44 GLB+LOD + nave platinada), **Gliese 667 C c** (`gliese_667/` — 28 GLB+LOD) y **Kepler-442 b** (`kepler_442b/` — 30 GLB+LOD) con hemisferios 360° completos.
- **Planetas del Sistema Solar en 3D (PR #3)**: `assets/planetas/*.glb` y `blender/sistema_solar.py` / `sistema_solar.blend` (Sol, 8 planetas, Luna, Plutón, anillos de Saturno y Urano).

## Monumentos en 3D (Blender)

`blender/generar_monumentos_glb.py` genera `assets/monumentos/civilizaciones_modulares.glb`: crómlech (era 1), zigurat (era 2), templo clásico (era 3) y observatorio (era 4), con la piedra horneada en un atlas compartido de color, normal y rugosidad.

- Regenerar: `blender --background --python blender/generar_monumentos_glb.py` (o `python` con el módulo `bpy`). El horneado tarda unos 6 minutos con 4 núcleos.
- `js/graficos.js` los coloca en el globo de `Tierra-Civilizaciones-Antiguas-3D.html`; para añadir un sitio, agrega una línea a `ASENTAMIENTOS`.
- Hace falta abrir el juego desde un servidor (`python -m http.server`): con `file://` el navegador bloquea la carga del GLB.
