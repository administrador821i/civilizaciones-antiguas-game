# DIRECTRICES DE IMPLEMENTACIÓN PARA AGENTE DE DESARROLLO
Proyecto: `administrador821i/civilizaciones-antiguas-game`
Plataforma Objetivo: Web de Escritorio (WebGL 2 / Three.js ES Modules / Web Audio API)

## 1. VISIÓN Y ARQUITECTURA GENERAL
Este paquete contiene todos los módulos, scripts de Blender, shaders GLSL, hojas de estilo y plantillas de integración necesarios para evolucionar `civilizaciones-antiguas-game` hacia una experiencia unificada de estrategia arqueoastronómica y exploración 3D sin recargas de página (SPA).

El bucle central conecta dos escalas:
1. **Escala Orbital (`assets/planetas_draco/*.glb`):** Un Reloj Cósmico interactivo controla las órbitas planetarias. Al alinear astros (conjunciones/oposiciones geocéntricas y elevaciones sobre el horizonte local), se desbloquean eras históricas y tecnologías.
2. **Escala Terrestre y Éxodo (`tierra.glb`, `gmaps3d.js`):** La superficie terrestre inicia cubierta por una niebla cartográfica tipo pergamino (*Terra Incognita*). El jugador envía expediciones geodésicas, gestiona recursos (`sustento`, `piedra`, `astronomia`, `estabilidad`), resuelve crisis paleoclimáticas y finalmente lanza naves arca hacia `marte.glb`, `venus.glb` o `luna.glb`.

---

## 2. ESTRUCTURA DE ARCHIVOS ENTREGADOS
```text
civilizaciones-antiguas-game/
├── AGENTS.md                              # Este documento de directrices técnicas
├── blender/
│   ├── generar_monumentos_glb.py          # Generador procedural bmesh de monumentos modulares (GLB + Draco)
│   ├── comprimir_planetas_draco.py        # Optimizador por lotes para los 11 GLB de assets/planetas/
│   ├── ejecutar_pipeline.sh               # Script de ejecución headless para Linux/macOS
│   └── ejecutar_pipeline.bat              # Script de ejecución headless para Windows
├── js/
│   ├── config_extension.js                # Datos maestros de asentamientos, radios y configuración óptica
│   ├── motor_civilizaciones.js            # GLTFLoader+DRACOLoader, InstancedMesh, atmósfera Fresnel y cámara fly-to
│   ├── arqueoastronomia.js                # Reloj cósmico, cálculo de elongación/elevación y haz de resonancia
│   ├── shader_tierra_eras.js              # Inyección GLSL onBeforeCompile para luces nocturnas y relieve/agua
│   ├── niebla_exploracion.js              # Niebla cartográfica dinámica 1024x512, expediciones y puente gmaps3d.js
│   ├── historia_estrategia.js             # Simulación de recursos, árbol tecnológico y crisis paleoclimáticas
│   ├── exodo_espacial.js                  # Trayectorias Bézier interplanetarias y cúpulas Fresnel en otros mundos
│   ├── audio_espacial.js                  # Síntesis procedural Web Audio API (drone, viento, escalas antiguas)
│   ├── interiores/                        # Interiores en primera persona: motor.js (raíl, cantería, luces) y un archivo por estructura
│   ├── sistema_solar.js                   # Sol, Luna y planetas alrededor del globo fijo de la Tierra
│   ├── three_global.js                    # Reexporta como módulo el THREE global de la página
│   ├── atajos_teclado.js                  # Atajos de teclado de la partida
│   ├── ui_codice.js                       # Controlador del HUD diegético, telemetría y códice interactivo
│   ├── gestor_partidas.js                 # Guardado/carga JSON validado y autoguardado en localStorage
│   ├── pantalla_inicio.js                 # Selector de civilización fundadora con vista orbital en vivo
│   └── main_juego.js                      # Orquestador maestro que integra todos los subsistemas
├── ui/
│   └── hud_civilizaciones.css             # Estilos glassmórficos del HUD, alertas de crisis y barras de progreso
├── pruebas/partida.test.mjs               # node --test: guardado y éxodo
├── Tierra-Civilizaciones-Antiguas-3D.html # Con ?partida, la página del juego; sin él, el globo de siempre
└── Edicion-Unificada.html                 # Redirección a la página del juego
```

### Diferencias con el kit original
- `js/historia.js` es la campaña narrativa de la Tierra histórica; el módulo del kit con ese nombre es `js/historia_estrategia.js`.
- `blender/generar_monumentos_glb.py` es la versión realista del repositorio, no la del kit. Exporta **sin Draco** porque `three.min.js` no trae `DRACOLoader`.
- **La partida se juega sobre el globo que ya existía** (texturas, nubes, atmósfera, estrellas, pines, ficha y recorridos a pie de `Tierra-Civilizaciones-Antiguas-3D.html`), no sobre `tierra.glb`. No añadir otra Tierra ni monumentos encima del globo.
- El globo está fijo en el origen. `cuerpos.tierra` es un ancla que orbita y rota; `sistema_solar.js` mueve el resto del sistema con la matriz inversa.
- Las ciudades son las 11 de `CIVILIZATIONS` y usan sus id. Cuatro son fundadoras (`babylon`, `egypt`, `inca`, `chichen`) y siete se descubren con expediciones; sustituyen a Ur, Stonehenge y las reliquias del kit, que no están recreadas.
- El vuelo de cámara es el del globo (`GameAPI.globo.volar`) y lleva el Sol a la ciudad de destino. El giro de la Tierra no depende del Reloj Cósmico.
- Las órbitas se alejan ×3 (`ESCALA_ORBITAS`) para que Venus y Marte no atraviesen la Tierra. Los ángulos no cambian.
- La compresión de los planetas llega al 80-93 %, por encima del 70-85 % previsto, porque las texturas pasan a WebP.

---

## 3. PROTOCOLO DE EJECUCIÓN PASO A PASO PARA EL AGENTE

### Fase 1: Pipeline de Activos 3D en Blender (Headless)
1. Verificar que Blender (v3.6+ o v4.x) esté accesible en el `PATH` del sistema.
2. Ejecutar desde la raíz del repositorio:
   - `blender --background --python blender/generar_monumentos_glb.py`
   - `blender --background --python blender/comprimir_planetas_draco.py`
3. **Criterio de validación Fase 1:**
   - Debe existir `assets/monumentos/civilizaciones_modulares.glb` con las mallas `Era1_Monolito`, `Era2_Zigurat` y `Era4_Observatorio`, todas con pivote en `(0, 0, 0)` y eje `+Y` arriba.
   - Debe existir `assets/planetas_draco/manifiesto_planetas.json` y los 11 `.glb` comprimidos con una reducción de peso de entre 70% y 85%.

### Vista previa rápida de renders
Mientras se ajusta una escena de Blender, lanzar el script con `python blender_scripts/borrador.py <script.py> [argumentos]`: la misma imagen calculada a la mitad de resolución y con menos muestras, sin tocar el script. El render completo se hace una sola vez, al final, y es el que se compara con la lámina y se entrega.

### Fase 2: Integración de Módulos JS y Estilos
1. Copiar las carpetas `js/` y `ui/` dentro del proyecto respetando las rutas relativas (`../three.min.js`).
2. En `index.html` y `Tierra-Civilizaciones-Antiguas-3D.html`, incorporar el `<script type="importmap">` definido en `plantillas/integracion_index.html` para resolver `three` y `three/addons/`.
3. Fusionar las constantes de `js/config_extension.js` dentro de `js/config.js` (o importarlas directamente).

### Fase 3: Reglas Matemáticas y Convenciones 3D (No Modificar sin Verificar)
- **Sistema de Coordenadas Esféricas:** Todas las funciones `latLonAMatriz` y `latLonAUV` asumen `tierra.glb` centrado en el origen local de su grupo con radio nominal `10` unidades, eje polar en `+Y`, meridiano `0°` alineado con el mapeo UV equirectangular estándar (`u = (lon + 180) / 360`, `v = (lat + 90) / 180`).
- **Alineación Superficial:** Los monumentos en `civilizaciones_modulares.glb` tienen su base en `Y = 0`. Al instanciar sobre cualquier esfera, usar `Quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalSuperficie)`.
- **Vuelo de Cámara (`fly-to`):** Nunca interpolar linealmente entre dos puntos de la superficie terrestre (atravesaría el interior de la esfera). Usar siempre la curva cuadrática de Bézier con punto de control elevado a `radioTierra * 1.85` implementada en `MotorPlanetaYCivilizaciones.volarACivilizacion()`.

### Fase 4: Calibración Visual, Encuadre y Autocomprobación (Checklist QA)
Antes de dar por finalizada la integración, el agente debe comprobar en navegador (WebGL 2 activo) los siguientes criterios visuales y técnicos:
1. **Encuadre a nivel de suelo y órbita baja:** Al volar a una civilización (`altitudFinal` entre `0.65` y `1.05`), el monumento debe apoyarse exactamente sobre la superficie sin flotar ni hundirse, con el horizonte curvo y el halo atmosférico Fresnel visibles en el tercio superior del encuadre.
2. **Contraste costa/océano, relieve y reflejos:** Verificar en `shader_tierra_eras.js` que el `normalScale` resalte las cordilleras continentales mientras los océanos mantienen especularidad limpia frente al Sol, sin que el bloom (`threshold: 0.82`) sature las zonas iluminadas de día.
3. **Ciclo Día/Noche y Emisión Nocturna:** Girar la posición del Sol o avanzar el Reloj Cósmico y confirmar que las redes de luces urbanas cálidas solo aparecen en el hemisferio en sombra (`mascaraNoche`) y crecen conforme sube la `era` (1 a 4).
4. **Niebla Cartográfica y Flujo de Expediciones:** Confirmar que las expediciones trazan arcos geodésicos sobre la esfera (`radioTierra * 1.018`), disuelven suavemente el pergamino *Terra Incognita* sin artefactos en el antimeridiano `±180°` y desbloquean el botón **Terreno 3D** (`gmaps3d.js`).
5. **Bucle Jugable Completo:** Verificar que investigar `arquitectura_arcas` tras superar una crisis climática habilita el lanzamiento del arca espacial y crea la colonia con cúpula Fresnel en el planeta destino, persistiendo al exportar e importar el archivo `.json`.
