# Atenas y Babilonia, acabado cinematográfico

Aplica los 9 pasos de `render-planeta-cinematico` a los modelos que ya usa el juego (`assets/blender/athens`, `assets/blender/babylon`), en las posiciones de `js/civ_modulos`. Los modelos base no se tocan: quedan en la colección `0_base` y cada paso va en la suya.

```
uv venv -p 3.11 .venv && uv pip install --python .venv/bin/python bpy numpy pillow scikit-image scipy
.venv/bin/python ../gliese_trozo/00_descargar_polyhaven.py t:marble_cliff_01 t:marble_cliff_04 t:sandstone_cracks t:sandstone_blocks_04 t:white_sandstone_bricks t:dry_ground_rocks t:clay_floor_001 t:clay_block_wall t:dense_sand m:jacaranda_tree m:shrub_02 m:shrub_04 m:periwinkle_plant m:fern_02 m:boulder_01 m:grass_bermuda_01 m:ceramic_vase_02 m:island_tree_02   # deja los assets en ph/
PH=ph .venv/bin/python atenas.py    SALIDA --pasos 0,1,9 --camaras A,B,C --ancho 1920 --muestras 28 --blend atenas.blend
PH=ph .venv/bin/python babilonia.py SALIDA --pasos 0,1,9 --camaras A,B,C --ancho 1920 --muestras 28 --blend babilonia.blend
.venv/bin/python ../gliese_163b/acabado.py SALIDA/babilonia_A_paso9.png SALIDA/babilonia_A_final.png   # halo, viñeta y grano
```

Assets CC0 de Poly Haven: texturas marble_cliff_01, marble_cliff_04, sandstone_cracks, sandstone_blocks_04, white_sandstone_bricks, dry_ground_rocks, clay_floor_001, clay_block_wall, dense_sand; modelos jacaranda_tree, shrub_02, shrub_04, periwinkle_plant, fern_02, boulder_01, grass_bermuda_01, ceramic_vase_02.
