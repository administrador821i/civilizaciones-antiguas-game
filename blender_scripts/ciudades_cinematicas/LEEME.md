# Atenas y Babilonia, acabado cinematográfico

Aplica los 9 pasos de `render-planeta-cinematico` a los modelos que ya usa el juego (`assets/blender/athens`, `assets/blender/babylon`), en las posiciones de `js/civ_modulos`. Los modelos base no se tocan: quedan en la colección `0_base` y cada paso va en la suya.

```
uv venv -p 3.11 && uv pip install bpy numpy pillow scikit-image scipy
python blender_scripts/gliese_trozo/00_descargar_polyhaven.py   # deja los assets en ph/
PH=ph python blender_scripts/ciudades_cinematicas/atenas.py    SALIDA --pasos 0,1,9 --camaras A,B,C --ancho 1920 --muestras 28 --blend atenas.blend
PH=ph python blender_scripts/ciudades_cinematicas/babilonia.py SALIDA
python blender_scripts/gliese_163b/acabado.py paso9.png final.png   # halo, viñeta y grano
```

Assets CC0 de Poly Haven. Texturas: marble_cliff_01, marble_cliff_04, sandstone_cracks, sandstone_blocks_04, white_sandstone_bricks, dry_ground_rocks, clay_floor_001, clay_block_wall, dense_sand. Modelos: jacaranda_tree, shrub_02, shrub_04, periwinkle_plant, fern_02, boulder_01, ceramic_vase_02.
