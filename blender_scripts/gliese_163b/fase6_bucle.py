"""Gliese 163 b - fase 6: bucle perfecto de 240 fotogramas (24 fps, 10 s) sobre la fase 5 v002 (bpy 5.0).

  python fase6_bucle.py --in fase5_v002.blend --out carpeta [--samples 16] [--frames 1,120,240] [--save --tex texturas]

Flujo con cruce de dos fases (flow map): cada nodo de ruido que se desplaza se duplica. Las dos copias
reciben un desplazamiento p*A en su coordenada de flujo, con p0 = s y p1 = (s + 1/2) mod 1, s = (f-1)/240.
Se mezclan con pesos triangulares w1 = 1 - |2*p1 - 1| (w0 + w1 = 1). Donde una copia se reinicia, su peso es 0,
así que el reinicio no se ve. Para f = 241 se usan los valores de f = 1, y así el bucle cierra.
Lava: avanza en +Y (aguas abajo). Humo: sube en +Z. Nubes: viento en -X.
Brasas y ceniza usan el "Ciclo" de sus modificadores; la estrella pulsa con W; la cámara vuelve a su sitio.
"""
import argparse
import json
import os
import shutil
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fase2_terreno_pbr as t

FRAMES = 240
A_LAVA = 0.5                    # unidades de ruido por ciclo (una unidad ~ un rasgo de ruido)
A_HUMO = 0.8
A_NUBE = 1.0
ESTRELLA_W = 0.4                # pulsación de la granulación solar (driver, bucle cerrado)
CAM_X, CAM_Z = 0.15, 0.08       # m: vaivén de cámara
MATS_FLUJO = {"M_LAVA": ((0, -1, 0), A_LAVA, ["LAVA_W_"]),
              "M_VOL_Aire": ((0, 0, 1), A_HUMO, ["HUMO_W_"]),
              "M_VOL_Cerca": ((0, 0, 1), A_HUMO, ["HUMO_W_"]),
              **{f"M_VOL_Vapor_{i:02d}": ((0, 0, 1), A_HUMO, ["HUMO_W_"]) for i in range(1, 11)}}
drivers_creados = []
claves = []  # (árbol, ruta, None) de cada valor con clave, para la comprobación de bucle


def drv(owner, path, expr, index=-1):
    """Driver escalar sobre una propiedad; la variable f es el fotograma actual de la escena."""
    fc = owner.driver_add(path, index)
    for c in (fc if isinstance(fc, list) else [fc]):
        d = c.driver
        d.type = "SCRIPTED"
        d.expression = expr
        v = d.variables.new()
        v.name = "f"
        v.type = "SINGLE_PROP"
        v.targets[0].id_type = "SCENE"
        v.targets[0].id = bpy.context.scene
        v.targets[0].data_path = "frame_current"
    drivers_creados.append((owner, path, index))


def quitar_drivers(tree):
    ad = tree.animation_data
    if ad:
        for fc in list(ad.drivers):
            ad.drivers.remove(fc)


def fases(f):
    """Pesos y fases de las dos copias en el fotograma f (241 = 1)."""
    s = 0.0 if f >= FRAMES + 1 else (f - 1) / FRAMES
    p0 = s
    p1 = (s + 0.5) % 1.0
    return p0, p1, 1.0 - abs(2.0 * p1 - 1.0)


def sock(node, nombre, tipo, salida=False):
    lista = node.outputs if salida else node.inputs
    return next(s for s in lista if s.name == nombre and s.type == tipo)


def par_flujo(nt, n, direccion, amp, w1_node, origen_ok):
    """Duplica el ruido n con su propio desplazamiento y mezcla las salidas consumidas."""
    enlace = next(l for l in nt.links if l.to_node == n and l.to_socket.name == "Vector")
    fuente = enlace.from_socket
    nt.links.remove(enlace)
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.noise_dimensions = n.noise_dimensions
    n1.normalize = n.normalize
    for s in n.inputs:
        if s.name != "Vector" and not s.is_linked and hasattr(s, "default_value") and s.name in n1.inputs:
            n1.inputs[s.name].default_value = s.default_value
    adds = []
    for nodo, pf in ((n, 0), (n1, 1)):
        add = nt.nodes.new("ShaderNodeVectorMath")
        add.operation = "ADD"
        nt.links.new(fuente, add.inputs[0])
        nt.links.new(add.outputs[0], nodo.inputs["Vector"])
        adds.append((add, pf))
    for f in range(1, FRAMES + 2):
        p0, p1, _ = fases(f)
        for add, pf in adds:
            p = p0 if pf == 0 else p1
            add.inputs[1].default_value = (direccion[0] * amp * p, direccion[1] * amp * p, direccion[2] * amp * p)
            add.inputs[1].keyframe_insert("default_value", frame=f)
    for add, _ in adds:
        claves.append((nt, f'nodes["{add.name}"].inputs[1].default_value', None))
    for salida in list(n.outputs):
        consumidores = [l for l in nt.links if l.from_node == n and l.from_socket == salida]
        if not consumidores:
            continue
        tipo = salida.type
        mez = nt.nodes.new("ShaderNodeMix")
        mez.data_type = "RGBA" if tipo == "RGBA" else "FLOAT"
        nt.links.new(w1_node.outputs[0], mez.inputs["Factor"])
        nt.links.new(sock(n, salida.name, tipo, True), sock(mez, "A", tipo))
        nt.links.new(sock(n1, salida.name, tipo, True), sock(mez, "B", tipo))
        destinos = [l.to_socket for l in consumidores]
        for l in consumidores:
            nt.links.remove(l)
        for dst in destinos:
            nt.links.new(sock(mez, "Result", tipo, True), dst)


def bucle_flujos():
    """Lava, humo y nubes: cada nodo de ruido se duplica con su desplazamiento y se mezcla."""
    total = 0
    for nombre, (direc, amp, prefijos) in MATS_FLUJO.items():
        m = bpy.data.materials.get(nombre)
        if not m or not m.node_tree:
            continue
        nt = m.node_tree
        quitar_drivers(nt)
        w1 = nt.nodes.new("ShaderNodeValue")
        w1.name = "FB_W1"
        for f in range(1, FRAMES + 2):
            w1.outputs[0].default_value = fases(f)[2]
            w1.outputs[0].keyframe_insert("default_value", frame=f)
        claves.append((nt, 'nodes["FB_W1"].outputs[0].default_value', None))
        for n in [x for x in nt.nodes if x.type == "TEX_NOISE" and any(x.name.startswith(p) for p in prefijos)]:
            par_flujo(nt, n, direc, amp, w1, True)
            total += 1
    # nubes bajas: viento lateral en -X, en las dos nubes de M_VOL_Aire
    m = bpy.data.materials["M_VOL_Aire"].node_tree
    w1 = m.nodes["FB_W1"]
    for nombre in ("Noise Texture", "Noise Texture.001"):
        par_flujo(m, m.nodes[nombre], (-1, 0, 0), A_NUBE, w1, True)
        total += 1
    return total


def bucle_estrella():
    nt = bpy.data.materials["M_STAR_Gliese163"].node_tree
    n = nt.nodes["ESTRELLA_W"]
    drv(nt, f'nodes["{n.name}"].inputs["W"].default_value', f"{ESTRELLA_W}*sin(2*pi*(f-1)/240)")


def bucle_particulas():
    """Ciclo de los doce modificadores de brasas y ceniza: (f-1)/240 cierra el emisor en bucle."""
    n = 0
    for o in bpy.data.objects:
        for md in o.modifiers:
            if md.type != "NODES" or not md.name.startswith("GN_") or not md.node_group:
                continue
            ident = next((it.identifier for it in md.node_group.interface.items_tree
                          if getattr(it, "item_type", "") == "SOCKET" and it.name == "Ciclo"), None)
            assert ident, f"{md.name}: falta la entrada Ciclo"
            drv(o, f'modifiers["{md.name}"]["{ident}"]', "(f-1)/240")
            n += 1
    assert n == 12, f"se esperaban 12 modificadores de partículas y hay {n}"


def bucle_camara():
    cam = bpy.data.objects["CAM_Main"]
    drv(cam, "delta_location", f"{CAM_X}*sin(2*pi*(f-1)/240)", 0)
    drv(cam, "delta_location", f"{CAM_Z}*sin(4*pi*(f-1)/240)", 2)


def comprobar(sc):
    """Lo que cambia en el bucle, en el fotograma 1, 120 y 241."""
    def leer(f):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        vals = []
        for tree, path, _ in claves:
            v = eval("tree." + path)
            vals.extend(list(v) if hasattr(v, "__len__") else [v])
        return vals
    a, b, c = leer(1), leer(241), leer(120)
    sc.frame_set(1)
    diff = max(abs(x - y) for x, y in zip(a, b)) if a else 0.0
    cambian = sum(1 for x, y in zip(a, c) if abs(x - y) > 1e-6)
    return {"valores_con_clave": len(claves), "max_dif_1_241": diff, "valores_que_cambian_1_120": cambian}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--escala", type=int, default=100)
    ap.add_argument("--frames", default="1,120,240")
    ap.add_argument("--save", action="store_true")
    ap.add_argument("--tex", default="")
    ap.add_argument("--eevee", action="store_true", help="motor EEVEE: minutos en vez de horas, aspecto distinto a Cycles")
    ap.add_argument("--anim", action="store_true", help="renderiza el rango 1-240 de una vez (PNG f6_NNNN.png)")
    a = ap.parse_args()
    if a.save and not a.tex:
        ap.error("--save necesita --tex: el .blend guardado busca las imágenes en //texturas/")
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a.inp))
    sc = bpy.context.scene
    assert "04_REBOTE_LAVA_FASE5" in bpy.data.collections, "falta la fase 5"
    sc.frame_start, sc.frame_end, sc.render.fps = 1, FRAMES, 24
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    nodos = bucle_flujos()
    bucle_estrella()
    bucle_particulas()
    bucle_camara()
    bpy.context.view_layer.update()
    checks = {"nodos_con_flujo": nodos, **comprobar(sc)}
    print("CHECK", json.dumps(checks), flush=True)
    assert checks["max_dif_1_241"] < 1e-6, "el fotograma 241 no coincide con el 1"
    t.setup_render(sc, a.samples)
    sc.render.resolution_percentage = a.escala
    if a.eevee:
        sc.render.engine = "BLENDER_EEVEE"
        sc.eevee.taa_render_samples = a.samples
    sc.render.use_persistent_data = True  # sin esto cada fotograma vuelve a sincronizar la escena (~55 s)
    if a.save:
        shutil.copytree(a.tex, os.path.join(out, "texturas"), dirs_exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "gliese_163b_fase6_v001.blend"), relative_remap=False)
    if a.anim:
        sc.render.filepath = os.path.join(out, "f6_")
        bpy.ops.render.render(animation=True)
    for f in ([] if a.anim else [int(x) for x in a.frames.split(",") if x]):
        sc.frame_set(f)
        t.render_to(sc, os.path.join(out, f"f6_{f:03d}.png"), a.samples)
    with open(os.path.join(out, "fase6_checks.json"), "w", encoding="utf-8") as fh:
        json.dump(checks, fh, ensure_ascii=False, indent=1)
    print("FASE6", json.dumps(checks), flush=True)


if __name__ == "__main__":
    main()
