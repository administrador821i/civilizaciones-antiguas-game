"""Gliese 163 b - fase 5: luz carmesí, rebote de la lava, estrella y compositor (bpy 5.0).

  python fase5_luz.py --in fase4.blend --out carpeta [--samples 64] [--save --tex texturas] [--ref lamina_7.jpg]
No modifica terreno, lava, humo ni cámara. Colores e intensidad de KEY según la lámina 11.
"""
import argparse
import json
import math
import os
import shutil
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fase1_blockout_camara as f1
import fase2_terreno_pbr as t
import fase3_lava as l
from fase4_atmosfera import centro

COLL = "04_REBOTE_LAVA_FASE5"
LAVA_HEX = "#FF4500"
NUBES = 1.5                 # KEY_Nubes: con 4,2 el cielo salía naranja claro
LLAMARADA = (-0.25, 0.72)   # posición en el disco, en radios desde el centro
RELLENO = 2.4               # FILL_Sky: 4,7 aplanaba las sombras


def luz(coll, nombre, pos, potencia, radio):
    """Luz puntual de color lava; ni ilumina el aire ni la tapan los volúmenes."""
    d = bpy.data.lights.new(nombre, "POINT")
    d.color, d.energy, d.shadow_soft_size = f1.hex_lin(LAVA_HEX)[:3], potencia, radio
    ob = bpy.data.objects.new(nombre, d)
    ob.location = pos
    ob.visible_camera = ob.visible_glossy = ob.visible_volume_scatter = False
    ob.light_linking.blocker_collection = bpy.data.objects["FILL_Sky"].light_linking.blocker_collection
    coll.objects.link(ob)


def rebote(coll):
    """Luces a ras de la lava. Potencia proporcional al cuadrado de la distancia que deben cubrir."""
    for o in [o for o in bpy.data.objects if o.name.startswith("GUIDE_Bounce")]:
        bpy.data.objects.remove(o)

    def pon(nombre, pos, alcance, sube, k=1.0):
        luz(coll, "BOUNCE_" + nombre, (pos[0], pos[1], pos[2] + sube), k * 160.0 * alcance ** 2, 0.15 * alcance)

    P = l.mesh_world(bpy.data.objects["LAVA_River"])
    for k, y in enumerate((700, 1000, 1350, 1750, 2250, 2900, 3700)):
        Q = P[np.abs(P[:, 1] - y) < 60]
        if len(Q):
            pon(f"River_{k + 1:02d}", Q.mean(0), 0.09 * y + 60, 25)
    for n in ("LAVA_Fan_R1", "LAVA_Fan_R2", "LAVA_Fan_L1", "LAVA_Pool_R3"):
        pon(n[5:], centro(bpy.data.objects[n])[0], 110, 20)
    for vi in range(4):
        c, Q = centro(bpy.data.objects[f"LAVA_Crater_{vi + 1:02d}"])
        pon(f"Crater_{vi + 1:02d}", (c[0], c[1], Q[:, 2].max()), 0.05 * math.hypot(c[0], c[1]), 45)
    for n in ("LAVA_Vent_01", "LAVA_Vent_02", "LAVA_Crack_04"):
        pon(n[5:], centro(bpy.data.objects[n])[0], 2.2, 0.45, 0.45)


def estrella():
    """Granulación más fina, con zonas por encima de 1 para el halo, y una llamarada que da el destello anamórfico."""
    nt = bpy.data.materials["M_STAR_Gliese163"].node_tree
    ruido = nt.nodes["Noise Texture"]
    ruido.noise_dimensions = "4D"          # W queda libre para la pulsación de la fase 6
    ruido.name = ruido.label = "ESTRELLA_W"
    ruido.inputs["Scale"].default_value = 11.0
    ruido.inputs["Detail"].default_value = 9.0
    ruido.inputs["Roughness"].default_value = 0.68
    mr = nt.nodes["Map Range"]
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.38, 0.66
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.55, 1.9
    # llamarada pequeña y muy intensa (25, como la lámina 11): es lo único que supera el umbral de Streaks
    R = max(bpy.data.objects["STAR_Gliese163"].dimensions) / 2
    dist = nt.nodes.new("ShaderNodeVectorMath")
    dist.operation = "DISTANCE"
    nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], dist.inputs[0])
    x, z = LLAMARADA
    dist.inputs[1].default_value = (x * R, -math.sqrt(1 - x * x - z * z) * R, z * R)
    foco = nt.nodes.new("ShaderNodeMapRange")
    foco.interpolation_type = "SMOOTHERSTEP"
    foco.name = foco.label = "LLAMARADA"
    nt.links.new(dist.outputs["Value"], foco.inputs["Value"])
    for k, v in (("From Min", 0.0), ("From Max", 0.16 * R), ("To Min", 1.0), ("To Max", 0.0)):
        foco.inputs[k].default_value = v
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1.0, 0.42, 0.16, 1)
    # núcleo de pocos píxeles más un resplandor ancho y suave, para que no parezca un óvalo pegado
    f = foco.outputs["Result"]
    nt.links.new(t.mth(nt, "ADD", t.mth(nt, "MULTIPLY", t.mth(nt, "POWER", f, 90.0), 25.0),
                       t.mth(nt, "MULTIPLY", t.mth(nt, "POWER", f, 3.0), 0.9)), em.inputs["Strength"])
    suma, sal = nt.nodes.new("ShaderNodeAddShader"), nt.nodes["Material Output"].inputs["Surface"]
    nt.links.new(sal.links[0].from_socket, suma.inputs[0])
    nt.links.new(em.outputs[0], suma.inputs[1])
    nt.links.new(suma.outputs[0], sal)


def compositor(sc):
    g = bpy.data.node_groups.new("COMP_Gliese163b", "CompositorNodeTree")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = g.nodes.new("CompositorNodeRLayers")
    rl.scene = sc

    def glare(nombre, tipo, entrada, **v):
        n = g.nodes.new("CompositorNodeGlare")
        n.name = n.label = nombre
        n.inputs["Type"].default_value = tipo
        n.inputs["Quality"].default_value = "High"
        for k, x in v.items():
            n.inputs[k.replace("_", " ")].default_value = x
        g.links.new(entrada, n.inputs["Image"])
        return n.outputs["Image"]

    s = glare("GLARE_FogGlow", "Fog Glow", rl.outputs["Image"], Threshold=0.75, Strength=0.8, Size=0.8)
    s = glare("GLARE_Streaks", "Streaks", s, Threshold=10.0, Strength=0.7, Streaks=2,
              Streaks_Angle=0.0, Iterations=5, Fade=0.985, Color_Modulation=0.0, Tint=(1.0, 0.45, 0.3, 1.0))
    g.links.new(s, g.nodes.new("NodeGroupOutput").inputs[0])
    sc.compositing_node_group = g
    sc.render.use_compositing = True


def firma():
    """Mallas, cámara y transformaciones: lo que esta fase no debe tocar."""
    return {o.name: (len(o.data.vertices) if o.type == "MESH" else o.data.lens,
                     tuple(round(x, 4) for f in o.matrix_world for x in f))
            for o in bpy.data.objects if o.type in ("MESH", "CAMERA")}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--escala", type=int, default=100, help="porcentaje de 1280x720 (pruebas)")
    ap.add_argument("--tex", default="", help="carpeta de texturas que se copia junto al .blend con --save")
    ap.add_argument("--save", action="store_true")
    ap.add_argument("--ref", default="")
    a = ap.parse_args()
    if a.save and not a.tex:
        ap.error("--save necesita --tex: el .blend guardado busca las imágenes en //texturas/")
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a.inp))
    sc = bpy.context.scene
    assert "03_ATMOSFERA_FASE4" in bpy.data.collections, "falta la fase 4"
    assert COLL not in bpy.data.collections, "la fase 5 ya está aplicada"
    antes = firma()
    coll = bpy.data.collections.new(COLL)
    sc.collection.children.link(coll)
    rebote(coll)
    bpy.data.objects["FILL_Sky"].data.energy = RELLENO
    kn = bpy.data.objects["KEY_Nubes"].data
    kn.energy, kn.color = NUBES, (1.0, 0.36, 0.22)
    estrella()
    compositor(sc)
    bpy.context.view_layer.update()
    assert firma() == antes, "ha cambiado algo que no es de la fase 5"
    t.setup_render(sc, a.samples)
    if a.save:
        shutil.copytree(a.tex, os.path.join(out, "texturas"), dirs_exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "gliese_163b_fase5_v002.blend"), relative_remap=False)
    sc.render.resolution_percentage = a.escala
    png = os.path.join(out, "f5_main.png")
    t.render_to(sc, png, a.samples)
    if a.ref:
        l.compose(os.path.join(out, "cmp_lamina7.png"), a.ref, png)
    log = {"rebote": {o.name: round(o.data.energy, 1) for o in coll.objects}}
    with open(os.path.join(out, "fase5_checks.json"), "w", encoding="utf-8") as fh:
        json.dump(log, fh, ensure_ascii=False, indent=1)
    print("FASE5", json.dumps(log, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
