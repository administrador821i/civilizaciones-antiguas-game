# Fase 3b: fuentes y licencias

- Cuerpo humanoide: Human Base Meshes Bundle v1.1.0 (Blender Studio y colaboradores), CC0. Descarga usada: https://mirror.freedif.org/blender/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.1.0.zip (archivo human_base_meshes_bundle.blend, objeto GEO-body_male_realistic). El blender.org devolvió 403 desde el contenedor.
- Leviatán: whale_0.blend (OpenGameArt, licencia CC0), https://opengameart.org/node/43968 . Malla de 72 vértices, con rig existente.
- Ambos archivos base se descargan y no se suben al repositorio por su tamaño. Los scripts 01 y 03 leen la ruta de descarga local.

Estado: habitante v2 con rig (19 huesos, pesos automáticos). Leviatán v1 NO aprobado: la orientación del modelo base todavía no está resuelta y los respiraderos y aletas no coinciden con la lámina 08.

## Versión de Blender

Los scripts de fase 3b usan la API de Blender 4.x y 5.x (nombres de sockets del Principled BSDF como `Emission Color`). Probado con Blender 5.0.1. Con 3.6 no funcionan.
