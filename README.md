# Civilizaciones Antiguas y Universo 3D

Experiencia 3D unificada en el navegador (Three.js / WebGL + activos Blender 5.3 GLB+LOD): explora la Tierra con **11 civilizaciones antiguas en su apogeo**, el **Grupo Local (6 galaxias)**, el **Sistema Solar 3D** y mundos habitables reales con entrada atmosférica en vivo y aterrizaje libre.

## Galería de capturas

| Globo 3D Interactivo (Planeta Tierra) | Antiguo Egipto — Guiza (2560 a.C.) |
| :---: | :---: |
| ![Globo 3D de la Tierra](docs/capturas/civilizaciones/01_globo_3d.png) | ![Pirámides de Guiza y Gran Esfinge](docs/capturas/civilizaciones/02_egipto_piramides.png) |

| Templo del Valle (Antiguo Egipto) | La Atlántida — Metrópolis de Poseidón |
| :---: | :---: |
| ![Interior del Templo del Valle](docs/capturas/civilizaciones/03_egipto_templo_valle.png) | ![La Atlántida y el Gran Templo de Poseidón](docs/capturas/civilizaciones/04_atlantida_metropolis.png) |

**Machu Picchu — Imperio Inca (1470 d.C.)**

![Vista aérea de Machu Picchu y Huayna Picchu](docs/capturas/civilizaciones/05_machu_picchu_aereo.png)

## Cómo jugar

- **Opción rápida**: abre `http://localhost:8080/index.html` ejecutando `INICIAR_JUEGO_HD.bat` (o `python servidor_hd.py`). Es necesario servirlo por HTTP local para cargar los modelos `.glb`.
- **Controles principales**:
  - `☰ Mundos`: único menú desplegable para viajar entre galaxias, sistemas y planetas.
  - `WASD` / Flechas / `Scroll`: volar o caminar.
  - `V`: alternar entre **vuelo libre** y **caminata a pie** en cualquier planeta sólido.
  - `Espacio`: subir en vuelo / saltar a pie. `Q` / `C`: descender y **aterrizar donde quieras**.
  - `E`: interactuar, escanear anomalías o despegar junto a la nave `Horizonte-I`.

## Contenido unificado

### Partida: Reloj Cósmico y Éxodo
`Tierra-Civilizaciones-Antiguas-3D.html?partida` convierte el globo en una partida de estrategia. Fundas Babilonia, Guiza, Machu Picchu o Chichén Itzá, mandas expediciones que disuelven la niebla y descubren las otras siete ciudades, entras a pie en cualquiera de ellas, esperas las alineaciones de los astros para subir de era, superas crisis climáticas y lanzas un arca a Marte, Venus o la Luna.

- Necesita servidor local e internet.
- Teclas en el globo: Espacio pausa el reloj, 1-9 vuela a cada ciudad, H oculta los paneles, S silencia.
- La partida se guarda sola en el navegador; «Guardar JSON» y «Cargar JSON» la llevan a otro equipo.
- Pruebas: `node --test pruebas/partida.test.mjs`. Reglas técnicas: `AGENTS.md`.

### 11 Civilizaciones Antiguas (Blender 5.3 GLB + LOD)
Atlántida, Antiguo Egipto (Guiza completa: 3 pirámides, Esfinge pintada `esfinge_perfecta`, pilono, colosos, obeliscos, calzada y palmeras), Machu Picchu (Inca), Babilonia, Atenas, Roma, Tenochtitlán, Chichén Itzá, Angkor Wat, Chang'an y Petra.

### Mundos Planetarios y Universo 3D
- **6 Galaxias** y **sistemas multi-estelares reales** sobre espacio profundo (`#000103`), con **ruido 3D isotrópico sin costuras** y **nubes ciclónicas animadas en vivo** (GLSL).
- **Próxima Centauri b**: entrada atmosférica con cúpula ciclónica 3D, cañón volcánico, río oscuro reflectante, rocas de basalto y vuelo/aterrizaje libre (sin vista interior `Corte 3D`).
- **Sgr A\* Arenis** (`calido_arido/` — 44 GLB+LOD + nave platinada), **Gliese 667 C c** (`gliese_667/` — 28 GLB+LOD) y **Kepler-442 b** (`kepler_442b/` — 30 GLB+LOD) con hemisferios 360° completos.
- **Planetas del Sistema Solar en 3D (PR #3)**: `assets/planetas/*.glb` y `blender/sistema_solar.py` / `sistema_solar.blend` (Sol, 8 planetas, Luna, Plutón, anillos de Saturno y Urano).
