# Universo 3D y Civilizaciones Antiguas

Explorador interactivo en 3D construido con Three.js que conecta múltiples escalas —desde el Grupo Local de galaxias, sistemas estelares cercanos y exoplanetas habitables hasta la Tierra con **11 civilizaciones antiguas recreadas en su apogeo**— listo para abrirse directamente en el navegador sin dependencias externas ni pasos de compilación.

## Cómo abrirlo

1. Abre `index.html` en un navegador moderno (o sirve la carpeta con cualquier servidor HTTP local, por ejemplo `python3 -m http.server 8000`).
2. También puedes abrir cualquiera de los módulos directamente de forma independiente.

## Estructura del proyecto

| Archivo / Carpeta | Descripción |
|---|---|
| `index.html` | **Hub principal del Universo 3D:** sistemas estelares cercanos (Zeta Reticuli, Próxima, Barnard, Epsilon Eridani, Tau Ceti), Vía Láctea 3D, Andrómeda (M31) con nave pilotable, Grupo Local, Nube de Oort y espacio interestelar, agujeros negros confirmados, Esfera de Dyson e integración con buscador único hacia los otros dos módulos. |
| `Mundos-Habitables.html` | Catálogo 3D de **45 exoplanetas rocosos en zona habitable** (datos NASA Exoplanet Archive / HWC) y sus planetas compañeros, con vuelo orbital y aterrizaje en superficie 3D. |
| `Tierra-Civilizaciones-Antiguas-3D.html` | Globo terrestre estilo Google Earth y explorador 3D en primera persona de **11 civilizaciones antiguas** con iluminación dinámica (hora del día), materiales PBR y minimapa radar. |
| `three.min.js` | Bundle local de Three.js compartido por los tres módulos HTML (funciona offline). |
| `js/graficos.js` | Motor visual con presets de calidad (*Bajo / Medio / Alto / Ultra*), post-procesado y bloom, partículas atmosféricas por bioma, vegetación instanciada, aves y ciudadanos animados. |
| `js/historia.js` | Campaña interactiva *"Crónicas del Primer Horizonte"* (3 actos en Atlántida, Egipto y Machu Picchu) con diálogos, acertijos, reliquias, diario/códice y guardado local. |
| `js/config.js` | Panel de ajustes, idioma ES/EN, motor de audio procedural (Web Audio API), pantalla de carga, pausa, remapeo de teclas y soporte para gamepad. |
| `js/gmaps3d.js` | Visor satelital HD nativo 2D/3D (Esri World Imagery) y modo opcional Google Maps 3D para comparar cada civilización con su ubicación actual. |

## Las 11 civilizaciones antiguas incluidas

1. **La Atlántida** *(c. 9600 a. C.)* — Templo de Poseidón, anillos concéntricos, puertas de oricalco y puerto circular.
2. **Guiza · Antiguo Egipto** *(2560 a. C.)* — Gran Pirámide de Keops en caliza blanca y oro, Gran Esfinge policromada, Templo del Valle y Puerto Real del Nilo.
3. **Machu Picchu · Imperio Inca** *(1470 d. C.)* — Templo del Sol, Intihuatana, andenes agrícolas y ciudadela con techos de ichu.
4. **Babilonia Imperial** *(580 a. C.)* — Puerta de Ishtar, Gran Zigurat Etemenanki, Jardines Colgantes y ribera del Éufrates.
5. **Roma Imperial** *(117 d. C.)* — Coliseo intacto con Velarium, Arco de Tito policromado y Templo de Júpiter.
6. **Atenas · La Acrópolis Clásica** *(432 a. C.)* — Partenón policromado con Atenea Pártenos, Atenea Prómacos y Erecteión.
7. **Tenochtitlán · Capital Mexica** *(1518 d. C.)* — Templo Mayor (Tláloc y Huitzilopochtli), Templo de Ehécatl, chinampas y Lago de Texcoco.
8. **Chichén Itzá · Esplendor Maya** *(850 d. C.)* — Templo de Kukulkán, Templo de los Guerreros, Observatorio El Caracol y Cenote Sagrado.
9. **Angkor Wat · Imperio Jemer** *(1150 d. C.)* — Cinco torres de loto, Calzada de las Serpientes Naga, gran foso y galerías pintadas.
10. **Chang'an · Palacio Daming (China Tang)** *(712 d. C.)* — Gran Salón Hanyuan, puentes de mármol, pabellones imperiales y torres de la campana y el tambor.
11. **Petra Real · Nabateos** *(50 d. C.)* — Al-Khazneh (El Tesoro) intacto, Oasis Paradeisos, Calle de las Columnas y Cámara Real.

## Controles principales (modo exploración 3D)

* **Moverse:** `W` `A` `S` `D` (o joystick virtual en pantalla / gamepad)
* **Correr:** `Shift`
* **Saltar / Subir en vuelo:** `Espacio` · **Bajar en vuelo:** `Q`
* **Mirar alrededor:** Arrastrar con ratón/táctil o activar *Mirar Libre*
* **Interactuar / Inspeccionar monumento:** `E`
* **Alternar caminar / volar:** `V`
* **Comparar con satélite actual:** `M`
* **Diario / Códice de campaña:** `J`
* **Pausa y ajustes:** `Esc`
