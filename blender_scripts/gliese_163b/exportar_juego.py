"""Gliese 163 b: exporta el terreno y la lava de la escena de Blender al juego.

Ejes del juego: X = x de Blender, Z = -y de Blender, Y = z de Blender (altura). Una unidad = 1 m.
Salida (assets/blender/gliese_163b/):
  altura.f32   rejilla de alturas en float32 little-endian, filas de Z menor a mayor (nz x nx)
  altura.json  límites, tamaño de celda y ejes
  lava.glb     mallas de lava (sin Draco), con los mismos ejes del juego
Uso: venv/bin/python -I exportar_juego.py --blend IN.blend --salida assets/blender/gliese_163b
Sólo lee la escena: no guarda el .blend.
"""
import argparse, json, os, sys
import bpy, numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True); ap.add_argument("--salida", required=True); ap.add_argument("--ratio_lava", type=float, default=0.15)
A = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

TERRENO = ["TER_Relief", "TER_Wall_L", "TER_Wall_R", "TER_Columns", "TER_Cinder_Right",
           "TER_Volcano_Hero", "TER_Volcano_Left", "TER_Volcano_Far"]
X0, X1, Y0, Y1, CELDA = -1024.0, 1024.0, 0.0, 4096.0, 8.0   # región en Blender (x, y)
nx, ny = int((X1 - X0) / CELDA), int((Y1 - Y0) / CELDA)

bpy.ops.wm.open_mainfile(filepath=os.path.abspath(A.blend))

# altura máxima por celda: el terreno es una superficie, así que basta con el vértice más alto de cada celda
H = np.full((ny, nx), -np.inf)
for nombre in TERRENO:
    o = bpy.data.objects[nombre]; m = o.data
    co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get("co", co)
    W = np.array(o.matrix_world, np.float64)
    v = co.reshape(-1, 3).astype(np.float64) @ W[:3, :3].T + W[:3, 3]
    v = v[(v[:, 0] >= X0) & (v[:, 0] < X1) & (v[:, 1] >= Y0) & (v[:, 1] < Y1)]
    i = ((v[:, 0] - X0) // CELDA).astype(int); j = ((v[:, 1] - Y0) // CELDA).astype(int)
    np.maximum.at(H, (j, i), v[:, 2])

# celdas sin vértices: media de los vecinos ya rellenos, hasta cubrir todo
vacias = ~np.isfinite(H)
H[vacias] = np.nan
for _ in range(400):
    if not np.isnan(H).any(): break
    pad = np.pad(H, 1, constant_values=np.nan)
    vec = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
    with np.errstate(all="ignore"): media = np.nanmean(vec, axis=0)
    H = np.where(np.isnan(H), media, H)
assert not np.isnan(H).any(), "quedan celdas sin altura"

# filas por Z del juego (= -y de Blender), de menor a mayor
Hj = H[::-1, :].astype("<f4")
os.makedirs(A.salida, exist_ok=True)
Hj.tofile(os.path.join(A.salida, "altura.f32"))
meta = {"nx": nx, "nz": ny, "celda": CELDA, "xmin": X0, "xmax": X1, "zmin": -Y1, "zmax": -Y0,
        "ymin": float(Hj.min()), "ymax": float(Hj.max()),
        "ejes": "X = x Blender; Z = -y Blender; Y = z Blender (altura)", "fuente": os.path.basename(A.blend)}
with open(os.path.join(A.salida, "altura.json"), "w") as f: json.dump(meta, f, indent=1)

# lava: sólo las mallas que caen en la región
LAVA = [o for o in bpy.data.objects if o.name.startswith("LAVA_") and o.type == "MESH" and o.data.vertices]
def en_region(o):
    p = np.array([o.matrix_world @ Vector(c) for c in o.bound_box])
    return not (p[:, 0].max() < X0 or p[:, 0].min() > X1 or p[:, 1].max() < Y0 or p[:, 1].min() > Y1)
sel = [o for o in LAVA if en_region(o)]
# lava plana: reducir polígonos antes de exportar (13 MB sin decimar)
for o in sel:
    m = o.modifiers.new("Decimado", "DECIMATE"); m.ratio = A.ratio_lava
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.select_all(action="DESELECT")
for o in sel: o.select_set(True)
bpy.context.view_layer.objects.active = sel[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(A.salida, "lava.glb"), export_format="GLB",
                          use_selection=True, export_yup=True, export_apply=True,
                          export_materials="NONE", export_draco_mesh_compression_enable=False)
print("OK", nx, ny, "lava:", len(sel), "de", len(LAVA), "altura", round(meta["ymin"], 1), round(meta["ymax"], 1))
