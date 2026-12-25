"""Gliese 163 b - fase 4: humo de los cráteres, vapor de la lava, brasas y ceniza (bpy 5.0).

Parte del .blend de la fase 3 con la capa de nubes y rayos ya aplicada, sin su humo:
  python cinematico.py --blend fase3.blend --pasos nubes,rayos --guardar base.blend
  python fase4_atmosfera.py --in base.blend --out carpeta [--samples 64] [--save --tex texturas] [--ref lamina_7.jpg]
No modifica terreno, lava, cámara ni luces. El humo de los cráteres se suma al volumen VOL_Aire: cajas grandes
superpuestas dejaban rectángulos oscuros en el cielo. El vapor, mucho más fino, va en cajas pequeñas y ceñidas.
"""
import argparse
import json
import math
import os
import random
import shutil
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fase1_blockout_camara as f1
import fase2_terreno_pbr as t
import fase3_lava as l

COLL = "03_ATMOSFERA_FASE4"
VIENTO = 0.42                          # desplazamiento lateral de una columna, en fracciones de su altura
CERCA = ((-18, 14, 212), (18, 32, 224))         # caja del vapor de la repisa, ceñida: cuanto más vacío, más lento


# ---------------------------------------------------------------- nodos de volumen
class Vol:
    """Escribe densidades como fórmulas de nodos dentro de un material de volumen."""

    def __init__(self, mat):
        self.nt = mat.node_tree
        self.k = 0
        co = self.nt.nodes.new("ShaderNodeTexCoord")
        se = self.nt.nodes.new("ShaderNodeSeparateXYZ")
        self.nt.links.new(co.outputs["Object"], se.inputs[0])
        self.X, self.Y, self.Z = se.outputs

    def m(self, op, a, b=None):
        return t.mth(self.nt, op, a, b)

    def paso(self, v, a, b, y0=0.0, y1=1.0):
        n = self.nt.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        self.nt.links.new(v, n.inputs[0])
        for i, x in zip((1, 2, 3, 4), (a, b, y0, y1)):
            n.inputs[i].default_value = x
        return n.outputs[0]

    def ruido(self, x, y, z, detail, rough, dist):
        """Ruido 4D: la fase 6 anima W (nodos HUMO_W_NN)."""
        self.k += 1
        c = self.nt.nodes.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            self.nt.links.new(v, c.inputs[i])
        n = self.nt.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "4D"
        n.name = f"HUMO_W_{self.k:02d}"
        self.nt.links.new(c.outputs[0], n.inputs["Vector"])
        for s, v in (("Scale", 1.0), ("Detail", detail), ("Roughness", rough), ("Distortion", dist), ("W", 1.7 * self.k)):
            n.inputs[s].default_value = v
        return n.outputs["Fac"]

    def suma(self, vs):
        r = vs[0]
        for v in vs[1:]:
            r = self.m("ADD", r, v)
        return r

    def columna(self, base, r0, h, abre, grano, borde=(0.0, 0.32), viento=VIENTO):
        """Columna que nace en 'base' con radio r0, se abre 'abre' m por metro y el viento la tumba hacia +X.
        Devuelve (densidad 0-1, altura sobre la base, máscara binaria de su zona, ruido)."""
        z = self.m("SUBTRACT", self.Z, base[2])
        zp = self.m("MAXIMUM", z, 0.0)
        dx = self.m("MULTIPLY", self.m("POWER", self.m("DIVIDE", zp, h), 1.4), viento * h)
        x = self.m("SUBTRACT", self.m("SUBTRACT", self.X, base[0]), dx)
        y = self.m("SUBTRACT", self.Y, base[1])
        r = self.m("SQRT", self.m("ADD", self.m("MULTIPLY", x, x), self.m("MULTIPLY", y, y)))
        rel = self.m("DIVIDE", r, self.m("ADD", self.m("MULTIPLY", zp, abre), r0))
        n = self.ruido(self.m("DIVIDE", x, grano), self.m("DIVIDE", y, grano), self.m("DIVIDE", z, grano * 1.25), 6.0,
                       0.56, 0.35)
        f = self.m("ADD", self.m("SUBTRACT", 0.85, rel), self.m("MULTIPLY", self.m("SUBTRACT", n, 0.5), 2.7))
        d = self.m("MULTIPLY", self.paso(f, *borde), self.paso(rel, 1.5, 1.9, 1.0, 0.0))
        zona = self.m("MULTIPLY", self.m("LESS_THAN", rel, 1.9),
                      self.m("MULTIPLY", self.m("GREATER_THAN", z, -0.05 * r0), self.m("LESS_THAN", z, h)))
        return self.m("MULTIPLY", self.m("MULTIPLY", d, self.paso(z, -0.05 * r0, 0.25 * r0)),
                      self.paso(z, 0.5 * h, h, 1.0, 0.0)), z, zona, n

    def medio(self, dens, color, emis, ecol, aniso=0.35):
        n = self.nt.nodes.new("ShaderNodeVolumePrincipled")
        n.inputs["Color"].default_value = (*color, 1)
        n.inputs["Anisotropy"].default_value = aniso
        n.inputs["Emission Color"].default_value = (*ecol, 1)
        self.nt.links.new(dens, n.inputs["Density"])
        self.nt.links.new(emis, n.inputs["Emission Strength"])
        return n.outputs[0]

    def conectar(self, medios):
        out = next(n for n in self.nt.nodes if n.type == "OUTPUT_MATERIAL")
        if out.inputs["Volume"].is_linked:
            medios = [out.inputs["Volume"].links[0].from_socket] + medios
        s = medios[0]
        for m_ in medios[1:]:
            a = self.nt.nodes.new("ShaderNodeAddShader")
            self.nt.links.new(s, a.inputs[0])
            self.nt.links.new(m_, a.inputs[1])
            s = a.outputs[0]
        self.nt.links.new(s, out.inputs["Volume"])


def humo(v, cols, dens, luz_h, luz, color=(0.55, 0.42, 0.37), amb=0.06, amb_col=(1.0, 0.46, 0.33)):
    """Por columna, dos medios: el humo, con un poco de luz ambiente, y el resplandor de la lava en la parte baja.
    El Mix con máscara 0/1 hace que Cycles se salte el ruido fuera de cada columna; así el render tarda alrededor de un tercio menos."""
    res = []
    for d, z, zona, n in cols:
        D = v.m("MULTIPLY", d, dens)
        G = v.m("MULTIPLY", D, v.m("POWER", v.paso(z, 0.0, luz_h, 1.0, 0.0), 2.0))
        a = v.nt.nodes.new("ShaderNodeAddShader")
        v.nt.links.new(v.medio(D, color, v.m("MULTIPLY", v.m("MULTIPLY", D, amb), v.paso(n, 0.36, 0.64, 0.15, 1.9)), amb_col), a.inputs[0])
        e = v.nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (1.0, 0.17, 0.025, 1)
        v.nt.links.new(v.m("MULTIPLY", G, luz), e.inputs["Strength"])
        v.nt.links.new(e.outputs[0], a.inputs[1])
        mx = v.nt.nodes.new("ShaderNodeMixShader")
        v.nt.links.new(zona, mx.inputs[0])
        v.nt.links.new(a.outputs[0], mx.inputs[2])
        res.append(mx.outputs[0])
    return res


def centro(ob):
    V = l.mesh_world(ob)
    return V.mean(0), V


def caja_vapor(scene, coll, nombre, lo, hi):
    """Caja de volumen vacía con las mismas reglas de luz que VOL_Aire: solo recibe KEY_Nubes y no da sombra al terreno."""
    vs = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(vs, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    mat = bpy.data.materials.new("M_" + nombre)
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
    me.materials.append(mat)
    ob = bpy.data.objects.new(nombre, me)
    coll.objects.link(ob)
    ob.visible_diffuse = ob.visible_glossy = False
    kn = bpy.data.objects["KEY_Nubes"]
    kn.light_linking.receiver_collection.objects.link(ob)
    for lz in [o for o in scene.objects if o.type == "LIGHT" and o is not kn]:
        bc = lz.light_linking.blocker_collection
        bc.objects.link(ob)
        for e in bc.collection_objects:
            e.light_linking.link_state = "EXCLUDE"
    return Vol(mat)


def volumenes(scene, coll, log):
    aire = bpy.data.objects["VOL_Aire"]
    v = Vol(aire.data.materials[0])
    cols = []
    for vi, V in enumerate(t.VOLC[:t.N_MAIN]):
        cr = V["rim0"] * V["R"]
        _c, P = centro(bpy.data.objects[f"LAVA_Crater_{vi + 1:02d}"])
        z0 = float(np.percentile(P[:, 2], 60))
        h = (1500.0, 1300.0, 1100.0, 620.0)[vi]
        cols.append(v.columna((V["x"], V["y"], z0), 0.42 * cr, h, 0.30, 0.62 * cr))
    medios = humo(v, cols, 0.035, 170.0, 1.6)
    # vapor al pie de las cascadas, en la charca y en fumarolas de la meseta
    pies = [centro(bpy.data.objects[n])[0] for n in ("LAVA_Fan_R1", "LAVA_Fan_R2", "LAVA_Fan_L1", "LAVA_Pool_R3")]
    focos = [(p[0], p[1], p[2], 16.0, 190.0) for p in pies]
    for x, y, r0, h in ((-820, 3050, 17, 260), (300, 2600, 13, 210), (700, 2050, 12, 190), (520, 1420, 8, 120),
                        (-330, 1750, 10, 170), (640, 3300, 16, 260)):
        focos.append((x, y, l.ground(x, y, 1000.0), r0, h))
    v.conectar(medios)
    # Cada vapor va en su propia caja ceñida: dentro de VOL_Aire son más finos que las celdas con que Cycles
    # acelera el volumen y salían cortados en bandas horizontales.
    for k, (x, y, z, r0, h) in enumerate(focos):
        abre, viento = (0.34, 0.24, 0.40, 0.28)[k % 4], (0.22, 0.48, 0.32)[k % 3]   # que no salgan todos iguales
        R = 1.9 * (r0 + abre * h)
        vv = caja_vapor(scene, coll, f"VOL_Vapor_{k + 1:02d}", (x - R, y - R, z - r0), (x + viento * h + R, y + R, z + h))
        c = vv.columna((x, y, z), r0, h, abre, 1.9 * r0, borde=(0.0, 0.5), viento=viento)
        vv.conectar(humo(vv, [c], 0.022, 60.0, 0.9, color=(0.85, 0.78, 0.74), amb=0.13, amb_col=(1.0, 0.60, 0.48)))

    # caja cercana: bocas de lava y fisuras de la repisa
    v = caja_vapor(scene, coll, "VOL_Cerca", *CERCA)
    cerca = []
    for n, r0, h, abre, viento in (("LAVA_Vent_01", 0.55, 5.5, 0.34, 0.25), ("LAVA_Vent_02", 0.45, 2.8, 0.42, 0.55),
                                   ("LAVA_Crack_04", 0.35, 3.2, 0.38, 0.32)):
        c = centro(bpy.data.objects[n])[0]
        cerca.append(v.columna(tuple(c), r0, h, abre, 1.7 * r0, borde=(0.0, 0.55), viento=viento))
    v.conectar(humo(v, cerca, 0.42, 1.8, 0.8, color=(0.88, 0.82, 0.78), amb=0.13, amb_col=(1.0, 0.68, 0.57)))
    log["columnas"] = {"crateres": len(cols), "vapor": len(focos), "primer_plano": len(cerca)}


# ---------------------------------------------------------------- brasas y ceniza
def mat_brasa():
    m, nt = t.new_mat("M_BRASAS")
    at = t.node(nt, "ShaderNodeAttribute", attribute_type="INSTANCER", attribute_name="calor")
    rp = t.node(nt, "ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    e[0].color = (0.45, 0.012, 0.001, 1)
    e[1].color = (1.0, 0.42, 0.08, 1)
    nt.links.new(at.outputs["Fac"], rp.inputs[0])
    em = t.node(nt, "ShaderNodeEmission")
    nt.links.new(rp.outputs[0], em.inputs["Color"])
    nt.links.new(t.mth(nt, "ADD", t.mth(nt, "MULTIPLY", at.outputs["Fac"], 7.0), 1.5), em.inputs["Strength"])
    nt.links.new(em.outputs[0], t.node(nt, "ShaderNodeOutputMaterial").inputs["Surface"])
    return m


def mat_ceniza():
    m, nt = t.new_mat("M_CENIZA")
    b = t.node(nt, "ShaderNodeBsdfDiffuse")
    b.inputs["Color"].default_value = (0.10, 0.085, 0.08, 1)
    nt.links.new(b.outputs[0], t.node(nt, "ShaderNodeOutputMaterial").inputs["Surface"])
    return m


def grupo_particulas(nombre, mat, alarga):
    """Geometry Nodes: cada punto guarda origen, velocidad, gravedad, vida y desfase; la edad es
    Modulo(Ciclo + desfase, 1) * vida, así que con Ciclo de 0 a 1 el movimiento se cierra solo (fase 6)."""
    g = bpy.data.node_groups.new(nombre, "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    c = g.interface.new_socket("Ciclo", in_out="INPUT", socket_type="NodeSocketFloat")
    c.default_value = 0.0
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N = lambda k, **a: t.node(g, k, **a)  # noqa: E731
    L = g.links.new
    gi, go = N("NodeGroupInput"), N("NodeGroupOutput")

    def attr(n, tipo):
        a = N("GeometryNodeInputNamedAttribute", data_type=tipo)
        a.inputs["Name"].default_value = n
        return a.outputs["Attribute"]

    def vm(op, a, b, escala=None):
        n = N("ShaderNodeVectorMath", operation=op)
        L(a, n.inputs[0])
        if escala is not None:
            L(escala, n.inputs["Scale"])
        else:
            L(b, n.inputs[1])
        return n.outputs[0]

    fase = t.mth(g, "MODULO", t.mth(g, "ADD", gi.outputs["Ciclo"], attr("desfase", "FLOAT")), 1.0)
    edad = t.mth(g, "MULTIPLY", fase, attr("vida", "FLOAT"))
    mov = vm("SCALE", attr("vel", "FLOAT_VECTOR"), None, edad)
    cz = N("ShaderNodeCombineXYZ")
    L(t.mth(g, "MULTIPLY", t.mth(g, "MULTIPLY", edad, edad), t.mth(g, "MULTIPLY", attr("grav", "FLOAT"), 0.5)),
      cz.inputs["Z"])
    mov = vm("ADD", mov, cz.outputs[0])
    # turbulencia: ruido vectorial de la posición, que crece con la edad
    n = N("ShaderNodeTexNoise", noise_dimensions="3D")
    n.inputs["Scale"].default_value = 0.35
    L(vm("ADD", attr("vel", "FLOAT_VECTOR"), mov), n.inputs["Vector"])
    r = N("ShaderNodeVectorMath", operation="SUBTRACT")
    L(n.outputs["Color"], r.inputs[0])
    r.inputs[1].default_value = (0.5, 0.5, 0.5)
    mov = vm("ADD", mov, vm("SCALE", r.outputs[0], None, t.mth(g, "MULTIPLY", edad, attr("turb", "FLOAT"))))
    sp = N("GeometryNodeSetPosition")
    L(gi.outputs["Geometry"], sp.inputs["Geometry"])
    L(mov, sp.inputs["Offset"])
    ico = N("GeometryNodeMeshIcoSphere")
    ico.inputs["Subdivisions"].default_value = 1
    ico.inputs["Radius"].default_value = 1.0
    sm = N("GeometryNodeSetMaterial")
    sm.inputs["Material"].default_value = mat
    L(ico.outputs["Mesh"], sm.inputs["Geometry"])
    ip = N("GeometryNodeInstanceOnPoints")
    L(sp.outputs[0], ip.inputs["Points"])
    L(sm.outputs[0], ip.inputs["Instance"])
    L(attr("giro", "FLOAT_VECTOR"), ip.inputs["Rotation"])
    # nace y muere con tamaño 0: el salto del Modulo no se ve
    env = t.mth(g, "SINE", t.mth(g, "MULTIPLY", fase, math.pi))
    tam = t.mth(g, "MULTIPLY", attr("tam", "FLOAT"), t.mth(g, "POWER", t.mth(g, "MAXIMUM", env, 0.0), 0.5))
    cs = N("ShaderNodeCombineXYZ")
    for i, k in enumerate(alarga):
        L(t.mth(g, "MULTIPLY", tam, k), cs.inputs[i])
    L(cs.outputs[0], ip.inputs["Scale"])
    L(ip.outputs[0], go.inputs["Geometry"])
    return g


def nube_puntos(nombre, coll, grupo, D):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(D.pop("pos").tolist(), [], [])
    for k, a in D.items():
        vec = a.ndim == 2
        at = me.attributes.new(k, "FLOAT_VECTOR" if vec else "FLOAT", "POINT")
        at.data.foreach_set("vector" if vec else "value", a.astype(np.float32).ravel())
    ob = bpy.data.objects.new(nombre, me)
    coll.objects.link(ob)
    md = ob.modifiers.new("GN_" + nombre, "NODES")
    md.node_group = grupo
    return ob


def particulas(coll, rng, log):
    gb = grupo_particulas("GN_Brasas", mat_brasa(), (1.0, 1.0, 1.0))
    gc = grupo_particulas("GN_Ceniza", mat_ceniza(), (1.0, 0.75, 0.18))
    total = {}

    def emite(nombre, grupo, pos, vel, grav, vida, tam, turb, calor=None):
        n = len(pos)
        D = {"pos": pos, "vel": vel, "grav": np.full(n, float(grav)), "vida": vida, "tam": tam,
             "turb": np.full(n, float(turb)), "desfase": rng.uniform(0, 1, n), "giro": rng.uniform(0, 6.28, (n, 3)),
             "calor": rng.uniform(0, 1, n) ** 1.5 if calor is None else calor}
        nube_puntos(nombre, coll, grupo, D)
        total[nombre] = n

    # chorros balísticos en los cráteres (gravedad del planeta: -19.6 m/s2)
    for vi, V in enumerate(t.VOLC[:t.N_MAIN]):
        cr = V["rim0"] * V["R"]
        _c, P = centro(bpy.data.objects[f"LAVA_Crater_{vi + 1:02d}"])
        n = 420
        a, r = rng.uniform(0, 6.28, n), 0.3 * cr * np.sqrt(rng.uniform(0, 1, n))
        pos = np.stack([V["x"] + r * np.cos(a), V["y"] + r * np.sin(a), np.full(n, np.percentile(P[:, 2], 60))], 1)
        H = cr * rng.uniform(0.4, 1.7, n)
        vz = np.sqrt(2 * 19.6 * H)
        vh = rng.normal(0, 0.16, (n, 2)) * vz[:, None]
        d = math.hypot(V["x"], V["y"])
        emite(f"BRASAS_Crater_{vi + 1:02d}", gb, pos, np.c_[vh[:, 0] + 0.08 * vz, vh[:, 1], vz], -19.6,
              2 * vz / 19.6, d / 1244 * rng.uniform(0.25, 0.75, n), 1.0)
    # chispas de las cascadas y del río, que suben con el aire caliente
    for k, nom in enumerate(("LAVA_Cascade_R1", "LAVA_Cascade_R2", "LAVA_Cascade_L1", "LAVA_River")):
        _c, P = centro(bpy.data.objects[nom])
        P = P[P[:, 1] < 3000]
        n = 160 if k < 3 else 420
        pos = P[rng.integers(0, len(P), n)]
        vel = np.c_[rng.normal(3.0, 2.5, n), rng.normal(0, 2, n), rng.uniform(4, 13, n)]
        emite("BRASAS_" + nom[5:], gb, pos, vel, -0.4, rng.uniform(5, 10, n),
              np.hypot(pos[:, 0], pos[:, 1]) / 1244 * rng.uniform(0.2, 0.6, n), 2.5)
    # brasas sueltas en primer plano: bocas de la repisa y aire delante de la cámara
    for nom, n in (("LAVA_Vent_01", 90), ("LAVA_Vent_02", 60)):
        _c, P = centro(bpy.data.objects[nom])
        pos = P[rng.integers(0, len(P), n)]
        vel = np.c_[rng.normal(0.5, 0.35, n), rng.normal(0, 0.3, n), rng.uniform(0.6, 2.2, n)]
        emite("BRASAS_" + nom[5:], gb, pos, vel, -0.1, rng.uniform(2, 5, n), rng.uniform(0.008, 0.022, n), 0.5)

    def aire(n, d0, d1):
        """Puntos repartidos por el encuadre de CAM_Main entre d0 y d1 metros."""
        y = np.exp(rng.uniform(math.log(d0), math.log(d1), n))
        return np.stack([y * rng.uniform(-0.55, 0.55, n), y, 220 + y * rng.uniform(-0.34, 0.26, n)], 1), y

    pos, y = aire(330, 9, 260)
    n = len(pos)
    emite("BRASAS_Aire", gb, pos, np.c_[rng.normal(1.2, 0.6, n), rng.normal(0, 0.5, n), rng.normal(0.5, 0.5, n)], 0.0,
          rng.uniform(4, 9, n), y / 1244 * rng.uniform(0.35, 1.15, n), 0.8)
    pos, y = aire(900, 7, 200)
    n = len(pos)
    emite("CENIZA_Aire", gc, pos, np.c_[rng.normal(1.0, 0.4, n), rng.normal(0, 0.3, n), rng.normal(-0.7, 0.25, n)], 0.0,
          rng.uniform(5, 10, n), y / 1244 * rng.uniform(0.9, 2.8, n), 0.7)
    log["particulas"] = total


def firma():
    """Mallas y transformaciones de todo lo que no es de esta fase."""
    r = {}
    for o in bpy.data.objects:
        if o.type == "MESH" and not o.name.startswith(("VOL_", "BRASAS_", "CENIZA_")):
            r[o.name] = (len(o.data.vertices), tuple(round(x, 4) for row in o.matrix_world for x in row))
        elif o.type in ("LIGHT", "CAMERA"):
            r[o.name] = (tuple(round(x, 4) for row in o.matrix_world for x in row),
                         o.data.energy if o.type == "LIGHT" else o.data.lens)
    return r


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
    assert "VOL_Aire" in bpy.data.objects, "falta la capa de cinematico.py (--pasos nubes,rayos)"
    assert COLL not in bpy.data.collections, "la fase 4 ya está aplicada"
    antes = firma()
    coll = bpy.data.collections.new(COLL)
    sc.collection.children.link(coll)
    bpy.context.view_layer.update()
    l.SCN["scene"], l.SCN["dg"] = sc, bpy.context.evaluated_depsgraph_get()
    for k, lado in enumerate("LR"):
        f1.CANYON_SEGS[lado] = f1.make_side_segments(random.Random(f1.SEED + 10 + k))
    t.build_profiles()
    t.build_layout()
    log = {}
    volumenes(sc, coll, log)
    particulas(coll, np.random.default_rng(163), log)
    bpy.context.view_layer.update()
    log["resto_sin_cambios"] = firma() == antes
    assert log["resto_sin_cambios"], "ha cambiado algo que no es de la fase 4"
    t.setup_render(sc, a.samples)
    sc.cycles.volume_bounces = 2
    sc.cycles.transparent_max_bounces = 32
    if a.save:
        for im in bpy.data.images:
            if im.source == "FILE":
                im.filepath = "//texturas/" + os.path.basename(im.filepath)
        shutil.copytree(a.tex, os.path.join(out, "texturas"), dirs_exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "gliese_163b_fase4_v001.blend"), relative_remap=False)
    sc.render.resolution_percentage = a.escala
    png = os.path.join(out, "f4_main.png")
    t.render_to(sc, png, a.samples)
    if a.ref:
        l.compose(os.path.join(out, "cmp_lamina7.png"), a.ref, png)
    with open(os.path.join(out, "fase4_checks.json"), "w", encoding="utf-8") as fh:
        json.dump(log, fh, ensure_ascii=False, indent=1)
    print("FASE4", json.dumps(log, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
