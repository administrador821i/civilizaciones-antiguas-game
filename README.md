# Civilizaciones Antiguas y Universo 3D

Experiencia 3D unificada en el navegador (Three.js / WebGL + activos Blender GLB+LOD y compresión Draco): explora la Tierra con **11 civilizaciones antiguas en su apogeo**, juega la **Edición Unificada (Reloj Cósmico, expediciones y éxodo espacial)**, viaja por el **Grupo Local (6 galaxias)**, el **Sistema Solar 3D** y **45 mundos habitables** con entrada atmosférica en vivo y aterrizaje libre.

## Cómo jugar

- **Opción rápida**: abre `http://localhost:8080/index.html` ejecutando `INICIAR_JUEGO_HD.bat`, `python servidor_hd.py` o `node server.js`. Es necesario servirlo por HTTP local para cargar los modelos `.glb` y los módulos ES.
- **Pantallas del Portal Unificado (`index.html`)**:
  - `Tierra-Civilizaciones-Antiguas-3D.html`: globo terrestre interactivo y las 11 civilizaciones antiguas en 3D con menú universal `☰ Mundos`.
  - `Edicion-Unificada.html`: modo jugable de estrategia arqueoastronómica con **Reloj Cósmico**, niebla cartográfica *Terra Incognita*, expediciones geodésicas, crisis paleoclimáticas, audio procedural y **éxodo espacial** hacia Marte, Venus y la Luna.
  - `Mundos-Habitables.html`: vuelo orbital y caminata en superficie en 45 exoplanetas habitables (incluyendo **Gliese 667 C c** optimizado con LOD y visualización de las colonias fundadas en `Edicion-Unificada.html`).
  - `Zeta-Reticuli-3D.html`: explorador 3D del sistema binario Zeta Reticuli y sistemas estelares cercanos.
- **Controles principales**:
  - `☰ Mundos`: menú desplegable para viajar entre galaxias, sistemas, planetas y la Edición Unificada.
  - `WASD` / Flechas / `Scroll`: volar o caminar.
  - `V`: alternar entre **vuelo libre** y **caminata a pie** en cualquier planeta sólido.
  - `Espacio`: subir en vuelo / saltar a pie. `Q` / `C`: descender y **aterrizar donde quieras**.
  - `E`: interactuar, escanear anomalías o despegar junto a la nave `Horizonte-I`.

## Contenido unificado

### 11 Civilizaciones Antiguas (Blender GLB + LOD)
Atlántida, Antiguo Egipto (Guiza completa: 3 pirámides, Esfinge pintada `esfinge_perfecta`, pilono, colosos, obeliscos, calzada y palmeras), Machu Picchu (Inca), Babilonia, Atenas, Roma, Tenochtitlán, Chichén Itzá, Angkor Wat, Chang'an y Petra.

### Edición Unificada: Reloj Cósmico y Éxodo (`Edicion-Unificada.html`)
- **Planetas Draco (`assets/planetas_draco/*.glb`)**: los 11 cuerpos del Sistema Solar comprimidos con Draco + texturas WebP (80–93 % menos peso), más mapas reales de la Tierra en `assets/texturas/`.
- **Módulos ES (`js/`) y HUD (`ui/hud_civilizaciones.css`)**: `main_juego.js`, `motor_civilizaciones.js`, `arqueoastronomia.js`, `shader_tierra_eras.js`, `niebla_exploracion.js`, `historia_estrategia.js`, `exodo_espacial.js`, `audio_espacial.js`, `postproceso_web.js`, `ui_codice.js`, `gestor_partidas.js`, `pantalla_inicio.js`, `colonias_exodo.js`.
- **Directrices técnicas**: consulta `AGENTS.md` y `docs/DESIGN-HANDOFF.md`.

### Mundos Planetarios y Universo 3D
- **6 Galaxias** y **sistemas multi-estelares reales** sobre espacio profundo (`#000103`), con **ruido 3D isotrópico sin costuras** y **nubes ciclónicas animadas en vivo** (GLSL).
- **Próxima Centauri b**: entrada atmosférica con cúpula ciclónica 3D, cañón volcánico, río oscuro reflectante, rocas de basalto y vuelo/aterrizaje libre.
- **Sgr A\* Arenis** (`calido_arido/` — 44 GLB+LOD + nave platinada), **Gliese 667 C c** (`gliese_667/` — 28 GLB+LOD + trozo de prueba optimizado a ~30 FPS) y **Kepler-442 b** (`kepler_442b/` — 30 GLB+LOD) con hemisferios 360° completos.
- **Sistema Solar y Monumentos en Blender**: `assets/planetas/*.glb`, `assets/monumentos/civilizaciones_modulares.glb`, `blender/sistema_solar.py`, `blender/generar_monumentos_glb.py`, `blender/comprimir_planetas_draco.py`, `blender/texturas_tierra.py` y `blender/ejecutar_pipeline.{sh,bat}`.

## Verificación y pruebas

```bash
node --test pruebas/partida.test.mjs
node verify_all.js
```

