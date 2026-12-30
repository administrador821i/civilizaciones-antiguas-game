"""Habitantes y vehiculos de Gliese 163 d (mundo frio).

Ejecutar: <blender python> blender_scripts/gliese_163d/22_habitantes.py [-- <carpeta>]
Medidas en metros, glTF (x derecha, y arriba, z hacia el frente). Blender se mapea (x, y, z) -> (x, -z, y).

Genera:
  habitante_{paseante,tecnico,investigador}.glb       LOD0 con esqueleto y clips Walk e Idle (<= 3500 tris)
  habitante_{...}_lod1.glb                             LOD1 estatico (~450 tris), para la vista lejana
  barco.glb                                            barco pequeno, un material (COLOR_0)
  oruga_ligera.glb, nave_ligera.glb                    versiones de un material de oruga.glb y nave_polar.glb
  buey_lanudo_lod1.glb, zorro_artico_lod1.glb, ave_polar_lod1.glb   LOD1 estaticos de la fauna (~450 tris)

Pies: el ciclo Walk es una zancada de 0,48 m por ciclo de 1 s con la pierna de apoyo fija en el suelo.
La pelvis baja lo justo para que la pierna no se fuerce (IK de dos huesos). Velocidad del juego:
VEL_HUMANO = ZANCADA / (0,6 * T) = 0,80 m/s (el 0,6 es la fraccion de apoyo del ciclo).
COLOR_0 = color de la parte (sin textura) multiplicado por oclusion ambiental horneada.
"""
import math
import os

import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# el modulo openvdb viaja dentro de bpy, fuera de sys.path
sys.path.append(os.path.join(bpy.utils.resource_path("LOCAL"), "python", "lib", "python3.11", "site-packages"))
import openvdb  # noqa: E402

DIR_SALIDA = "/home/user/civilizaciones-antiguas-game/assets/blender/gliese_163d"
FPS = 24
N_WALK = 24                # fotogramas del ciclo Walk (1 s)
N_IDLE = 48                # fotogramas del ciclo Idle (2 s)
ZANCADA = 0.48             # m de avance del pie de apoyo por ciclo completo
FRAC_APOYO = 0.6           # fraccion del ciclo con el pie en el suelo
ALTURA_PIE = 0.08          # tobillo sobre la suela
CADERA = 0.92              # altura de la articulacion de cadera en reposo
L1, L2 = 0.44, 0.40        # muslo (cadera-rodilla) y espinilla (rodilla-tobillo)
VEL_HUMANO = ZANCADA / (FRAC_APOYO * N_WALK / FPS)  # m/s: velocidad de avance del ciclo Walk
ALZADA = 0.05              # elevacion maxima del pie en el balanceo
D0 = L1 + L2 - 0.0001

# ---------- utilidades de geometria (coordenadas glTF) ----------

def ptg(p):
    """glTF -> Blender (Z arriba)."""
    return Vector((p[0], -p[2], p[1]))


def gltf_de(v):
    return Vector((v.x, v.z, -v.y))


def cl(x, a=-1.0, b=1.0):
    return max(a, min(b, x))


def tubo(anillos, seg=12, plano="xz", a0=None, a1=None, tapa=True):
    """Malla de anillos elipticos. anillos: (cx, cy, cz, ra, rb).
    plano 'xz': anillo horizontal (ra en x, rb en z). 'xy': anillo en el plano x-y (eje z).
    a0/a1 abren un arco (sin tapas) para capuchas, visores y bandas frontales."""
    completo = a0 is None
    if completo:
        a0, a1 = 0.0, 2 * math.pi
        nv = seg
        ts = [a0 + (a1 - a0) * j / seg for j in range(seg)]
    else:
        nv = seg + 1
        ts = [a0 + (a1 - a0) * j / seg for j in range(seg + 1)]
    verts = []
    for cx, cy, cz, ra, rb in anillos:
        for t in ts:
            c, s = math.cos(t), math.sin(t)
            if plano == "xz":
                verts.append((cx + ra * c, cy, cz + rb * s))
            else:
                verts.append((cx + ra * c, cy + rb * s, cz))
    faces = []
    for i in range(len(anillos) - 1):
        for j in range(nv if completo else nv - 1):
            jn = (j + 1) % nv if completo else j + 1
            a = i * nv + j
            b = i * nv + jn
            faces.append((a, b, b + nv, a + nv))
    if completo and tapa:
        for k, idx in ((0, 0), (1, len(anillos) - 1)):
            cx, cy, cz = anillos[idx][0], anillos[idx][1], anillos[idx][2]
            verts.append((cx, cy, cz))
            ci = len(verts) - 1
            base = idx * nv
            for j in range(nv):
                jn = (j + 1) % nv
                if k == 0:
                    faces.append((ci, base + jn, base + j))
                else:
                    faces.append((ci, base + j, base + jn))
    return verts, faces


def elipsoide(c, rx, ry, rz, nlat=5, seg=12):
    """Elipsoide cerrado con anillos horizontales."""
    cx, cy, cz = c
    anillos = []
    for k in range(nlat):
        ph = math.pi * (k + 0.5) / nlat
        anillos.append((cx, cy + ry * math.cos(ph), cz, rx * math.sin(ph), rz * math.sin(ph)))
    return tubo(anillos, seg=seg)


class Malla:
    """Acumula piezas con un color (RGB) por vertice."""

    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], []

    def add(self, pieza, color):
        verts, faces = pieza
        base = len(self.v)
        self.v += verts
        self.f += [tuple(base + i for i in fc) for fc in faces]
        self.c += [color] * len(verts)
        return self


PALETAS = {
    "paseante": dict(traje=(0.80, 0.84, 0.88), canesu=(0.035, 0.10, 0.23), detalle=(0.05, 0.50, 0.62), acento=(0.86, 0.25, 0.04),
                     mochila=(0.07, 0.10, 0.15), botas=(0.035, 0.045, 0.06), guantes=(0.05, 0.06, 0.08),
                     piel=(0.60, 0.36, 0.25), pelo=(0.05, 0.03, 0.02), borde=(0.55, 0.47, 0.38)),
    "tecnico": dict(traje=(0.84, 0.30, 0.05), canesu=(0.06, 0.08, 0.11), detalle=(0.80, 0.82, 0.84), acento=(0.80, 0.82, 0.84),
                    mochila=(0.10, 0.12, 0.15), botas=(0.03, 0.035, 0.04), guantes=(0.04, 0.045, 0.05),
                    casco=(0.82, 0.85, 0.88), visor=(0.015, 0.05, 0.09)),
    "investigador": dict(traje=(0.05, 0.17, 0.30), canesu=(0.76, 0.80, 0.84), detalle=(0.76, 0.80, 0.84), acento=(0.05, 0.50, 0.62),
                         mochila=(0.55, 0.58, 0.62), botas=(0.05, 0.04, 0.035), guantes=(0.06, 0.05, 0.045),
                         piel=(0.32, 0.17, 0.10), pelo=(0.02, 0.015, 0.012), borde=(0.72, 0.68, 0.60)),
}


# ---------- cuerpo: campo de distancia -> OpenVDB -> malla continua ----------

def _seg(P, a, b, ra, rb):
    """Capsula de radio variable (ra en a, rb en b)."""
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def _eli(P, c, r):
    c, r = np.array(c, float), np.array(r, float)
    k0 = np.linalg.norm((P - c) / r, axis=-1)
    k1 = np.linalg.norm((P - c) / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def _caja(P, c, m, r):
    q = np.abs(P - np.array(c, float)) - (np.array(m, float) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - r


def _une(k, *ds):
    out = ds[0]
    for d in ds[1:]:
        h = np.maximum(k - np.abs(out - d), 0) / k
        out = np.minimum(out, d) - h * h * k / 4
    return out


def _quita(k, a, b):
    return -_une(k, -a, b)


def d_traje(P, variante):
    torso = _une(.10, _eli(P, (0, .94, -.005), (.158, .13, .122)), _eli(P, (0, 1.12, 0), (.140, .19, .108)),
                 _eli(P, (0, 1.31, .004), (.172, .17, .126)))
    torso = _une(.07, torso, _seg(P, (-.150, 1.415, -.008), (.150, 1.415, -.008), .066, .066),
                 _seg(P, (0, 1.43, -.006), (0, 1.56, .004), .108, .084))
    piernas = []
    for s in (1, -1):
        x = s * .095
        torso = _une(.045, torso, _une(.02, _seg(P, (s * .182, 1.405, -.004), (s * .247, 1.15, -.012), .066, .053),
                                       _seg(P, (s * .247, 1.15, -.012), (s * .272, .93, .012), .053, .041)))
        piernas.append(_une(.03, _seg(P, (x, .90, 0), (x, .49, .006), .094, .064),
                            _seg(P, (x, .49, .006), (x, .15, -.004), .062, .055),
                            _eli(P, (x, .36, -.018), (.058, .12, .060))))
    d = _une(.035, torso, np.minimum(*piernas))
    if variante == "investigador":  # abrigo: falda hasta medio muslo
        t = np.clip((1.02 - P[..., 1]) / .46, 0, 1)
        falda = np.hypot(P[..., 0] / (.150 + .055 * t), P[..., 2] / (.118 + .045 * t)) - 1
        falda = np.maximum(falda * .13, np.abs(P[..., 1] - .79) - .23)
        d = _une(.05, d, falda)
    if variante != "tecnico":  # capucha con la cara abierta
        cap = _eli(P, (0, 1.695, -.018), (.108, .128, .122))
        d = _une(.05, d, _quita(.015, cap, _eli(P, (0, 1.685, .125), (.070, .092, .135))))
    return d


def d_bota(P, s):
    x = s * .095
    d = _une(.05, _seg(P, (x, .20, -.004), (x, .08, -.004), .064, .056),
             _eli(P, (x + s * .004, .045, .055), (.054, .052, .112)), _eli(P, (x, .04, -.035), (.048, .048, .050)))
    return np.maximum(d, .004 - P[..., 1])


def d_guante(P, s):
    return _une(.018, _seg(P, (s * .270, .955, .010), (s * .275, .905, .012), .055, .040),
                _eli(P, (s * .279, .865, .014), (.027, .052, .042)),
                _seg(P, (s * .281, .835, .016), (s * .272, .775, .034), .026, .017),
                _seg(P, (s * .272, .880, .042), (s * .262, .828, .068), .017, .013))


def d_cara(P):
    d = _une(.04, _eli(P, (0, 1.700, 0), (.072, .095, .088)), _eli(P, (0, 1.640, .026), (.050, .050, .058)))
    d = _une(.012, d, _seg(P, (0, 1.692, .088), (0, 1.668, .102), .007, .012))
    for s in (1, -1):
        d = _quita(.02, d, _eli(P, (s * .029, 1.700, .096), (.016, .010, .016)))
    return _une(.012, d, _seg(P, (-.018, 1.634, .082), (.018, 1.634, .082), .007, .007))


def d_borde(P):
    """Ribete de piel alrededor de la abertura de la capucha."""
    e = np.hypot(P[..., 0] / .070, (P[..., 1] - 1.690) / .096)
    plano = P[..., 2] - (.076 - .35 * np.abs(P[..., 0]))
    return np.hypot((e - 1) * .078, plano) - .021


def pieza_sdf(f, lo, hi, tris, paso=.007):
    """Malla de triangulos (glTF) de la superficie f=0 dentro de la caja, reducida a `tris`."""
    lo, hi = np.array(lo, float) - .03, np.array(hi, float) + .03
    n = np.ceil((hi - lo) / paso).astype(int)
    P = np.stack(np.meshgrid(*[lo[i] + paso * np.arange(n[i]) for i in range(3)], indexing="ij"), -1)
    g = openvdb.FloatGrid(1.0)
    g.copyFromArray(f(P).astype(np.float32))
    v, t, q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    me = bpy.data.meshes.new("sdf")
    me.from_pydata([tuple(ptg(lo + paso * p)) for p in v], [], [tuple(x) for x in t] + [tuple(x) for x in q])
    ob = bpy.data.objects.new("sdf", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("reduce", "DECIMATE")
    m.ratio = tris / sum(len(p.vertices) - 2 for p in me.polygons)
    m.use_symmetry = False
    bm = bmesh.new()
    bm.from_object(ob, bpy.context.evaluated_depsgraph_get())
    bpy.data.objects.remove(ob)
    return bm


def anadir(M, bm, color, cortes=(), pinta=None):
    """Vuelca el bmesh en M. cortes: alturas donde se parte la malla para que las franjas salgan rectas."""
    for y in cortes:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, y), plane_no=(0, 0, 1), dist=1e-4)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    idx = {}
    for f in bm.faces:
        c = pinta(gltf_de(f.calc_center_median())) if pinta else None
        c = c or color
        cara = []
        for v in f.verts:
            k = (v.index, c)
            if k not in idx:
                idx[k] = len(M.v)
                M.v.append(tuple(gltf_de(v.co)))
                M.c.append(c)
                M.n.append(tuple(v.normal))
            cara.append(idx[k])
        M.f.append(tuple(cara))
    bm.free()


def humano(variante, baja=False):
    """Malla de un habitante en reposo: ropa, botas, guantes y cara como superficies continuas."""
    P = PALETAS[variante]
    k = .17 if baja else 1.0
    M = Malla()

    def franjas(c):
        x, y = abs(c.x), c.y
        brazo = x > .20 and y < 1.36
        if 1.375 < y < 1.60:
            return P["canesu"]
        if not brazo and 1.335 < y < 1.36:
            return P["acento"]
        if not brazo and .985 < y < 1.02:
            return P["canesu"]
        if brazo and 1.20 < y < 1.235:
            return P["detalle"]
        if .47 < y < .60 and c.z > .02 and variante != "investigador":
            return P["canesu"]  # rodilleras
        return None

    cortes = () if baja else (.47, .60, .985, 1.02, 1.20, 1.235, 1.335, 1.36, 1.375, 1.60)
    anadir(M, pieza_sdf(lambda p: d_traje(p, variante), (-.34, .14, -.16), (.34, 1.84, .19), int(1200 * k)), P["traje"], cortes, franjas)
    for s in (1, -1):
        x0, x1 = sorted((s * .02, s * .17))
        anadir(M, pieza_sdf(lambda p: d_bota(p, s), (x0, 0, -.10), (x1, .27, .18), int(170 * k)), P["botas"])
        x0, x1 = sorted((s * .21, s * .33))
        anadir(M, pieza_sdf(lambda p: d_guante(p, s), (x0, .74, -.05), (x1, 1.01, .10), int(180 * k), .005), P["guantes"])
    if variante == "tecnico":
        casco = lambda p: _une(.03, _eli(p, (0, 1.705, 0), (.112, .124, .128)), _seg(p, (0, 1.58, 0), (0, 1.62, 0), .088, .092))
        anadir(M, pieza_sdf(casco, (-.13, 1.48, -.14), (.13, 1.85, .14), int(420 * k)), P["casco"], () if baja else (1.645, 1.765),
               lambda c: P["visor"] if 1.645 < c.y < 1.765 and c.z > .045 else None)
    else:
        anadir(M, pieza_sdf(d_cara, (-.09, 1.56, -.10), (.09, 1.81, .13), int(420 * k), .004), P["piel"], (),
               lambda c: P["pelo"] if c.y > 1.752 or c.z < .02 else None)
        anadir(M, pieza_sdf(d_borde, (-.11, 1.56, -.0), (.11, 1.82, .12), int(260 * k), .005), P["borde"])
    mochila = lambda p: _une(.02, _caja(p, (0, 1.24, -.165), (.120, .175, .062), .035), _caja(p, (0, 1.16, -.225), (.085, .075, .035), .025),
                             _seg(p, (-.10, 1.445, -.16), (.10, 1.445, -.16), .035, .035))
    anadir(M, pieza_sdf(mochila, (-.16, 1.03, -.28), (.16, 1.50, -.08), int(230 * k)), P["mochila"], () if baja else (1.405,),
           lambda c: P["acento"] if c.y > 1.405 else None)
    return M


ESQUELETO = [  # nombre, cabeza, cola, padre (glTF)
    ("raiz", (0, CADERA, 0), (0, CADERA + .08, 0), None),
    ("columna", (0, CADERA + .08, 0), (0, 1.45, 0), "raiz"),
    ("cuello", (0, 1.45, 0), (0, 1.60, 0), "columna"),
    ("cabeza", (0, 1.60, 0), (0, 1.76, 0), "cuello"),
]
for _s, _nombre in ((1, "I"), (-1, "D")):
    ESQUELETO += [
        ("brazo_" + _nombre, (_s * .182, 1.41, 0), (_s * .247, 1.15, -.012), "columna"),
        ("antebrazo_" + _nombre, (_s * .247, 1.15, -.012), (_s * .272, 0.93, .012), "brazo_" + _nombre),
        ("muslo_" + _nombre, (_s * .095, CADERA, 0), (_s * .095, 0.48, 0), "raiz"),
        ("espinilla_" + _nombre, (_s * .095, 0.48, 0), (_s * .095, ALTURA_PIE, 0), "muslo_" + _nombre),
        ("pie_" + _nombre, (_s * .095, ALTURA_PIE, 0), (_s * .095, 0.02, 0.14), "espinilla_" + _nombre),
    ]


GROSOR = {"raiz": .13, "columna": .13, "cuello": .07, "cabeza": .10, "brazo": .06, "antebrazo": .047, "muslo": .08, "espinilla": .06, "pie": .05}


def pesos_hueso(p, sigma=0.028, maximo=3):
    """Pesos por distancia a la superficie de cada hueso (en reposo), relativa al mas cercano."""
    cand = []
    pv = Vector(p)
    for nombre, a, b, _ in ESQUELETO:
        a, b = Vector(a), Vector(b)
        ab = b - a
        t = cl((pv - a).dot(ab) / max(ab.length_squared, 1e-9), 0.0, 1.0)
        cand.append(((a + ab * t - pv).length - GROSOR[nombre.split("_")[0]], nombre))
    dmin = min(cand)[0]
    pes = sorted(((math.exp(-((d - dmin) / sigma) ** 2), n) for d, n in cand), reverse=True)[:maximo]
    tot = sum(w for w, _ in pes)
    return [(n, w / tot) for w, n in pes if w / tot > .01]


# ---------- Blender: mallas, colores y oclusion ----------

def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


def material_color(nombre, rug=0.55):
    m = bpy.data.materials.get(nombre) or bpy.data.materials.new(nombre)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    bsdf.inputs["Roughness"].default_value = rug
    bsdf.inputs["Metallic"].default_value = 0.0
    return m


def aplicar_ao(me, radio=0.35, rayos=28, semilla=3):
    """Oclusion ambiental por vertice (rayos en el hemisferio de la normal), en 0.62..1."""
    bvh = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    rng = np.random.default_rng(semilla)
    D = rng.normal(size=(rayos, 3))
    D /= np.linalg.norm(D, axis=1)[:, None]
    ao = np.ones(len(me.vertices))
    for v in me.vertices:
        n = v.normal.normalized()
        occ = 0.0
        for d in D:
            dv = Vector(d)
            if dv.dot(n) < 0:
                dv = -dv
            loc, _, _, dist = bvh.ray_cast(v.co + n * 0.004, dv, radio)
            if loc is not None:
                occ += 1.0 - dist / radio
        ao[v.index] = max(0.62, 1.0 - 0.75 * occ / rayos)
    return ao


def mallar(nombre, malla, rug=0.55, con_ao=True):
    """Objeto de Blender desde una Malla glTF: un material, COLOR_0 por vertice."""
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(ptg(v)) for v in malla.v], [], malla.f)
    me.update()
    if not malla.n:  # las piezas de tubo no traen normales
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
    for p in me.polygons:
        p.use_smooth = True
    if malla.n:
        me.normals_split_custom_set_from_vertices(malla.n)
    me.update()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material_color("traje_habitante", rug))
    ao = aplicar_ao(me) if con_ao else np.ones(len(me.vertices))
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    vals = []
    for i, c in enumerate(malla.c):
        k = ao[i]
        vals += [c[0] * k, c[1] * k, c[2] * k, 1.0]
    col.data.foreach_set("color", vals)
    return ob


def esqueleto(nombre):
    ad = bpy.data.armatures.new(nombre + "_arm")
    ao = bpy.data.objects.new(nombre + "_rig", ad)
    bpy.context.scene.collection.objects.link(ao)
    bpy.ops.object.select_all(action="DESELECT")
    ao.select_set(True)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode="EDIT")
    eb = ad.edit_bones
    for n, h, t, p in ESQUELETO:
        b = eb.new(n)
        b.head = ptg(h)
        b.tail = ptg(t)
        if p:
            b.parent = eb[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ao


def vincular(ob, arm):
    for n, _, _, _ in ESQUELETO:
        ob.vertex_groups.new(name=n)
    for v in ob.data.vertices:
        for n, w in pesos_hueso(gltf_de(v.co)):
            ob.vertex_groups[n].add([v.index], w, "REPLACE")
    ob.parent = arm
    m = ob.modifiers.new("Armadura", "ARMATURE")
    m.object = arm


def pose(arm, hueso, frame, rot=None, loc=None):
    pb = arm.pose.bones[hueso]
    pb.rotation_mode = "XYZ"
    if rot is not None:
        pb.rotation_euler = tuple(rot)
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    if loc is not None:
        pb.location = tuple(loc)
        pb.keyframe_insert(data_path="location", frame=frame)


def accion_nueva(arm, nombre):
    arm.animation_data_create()
    arm.animation_data.action = None
    act = bpy.data.actions.new(nombre)
    act.use_fake_user = True
    arm.animation_data.action = act
    return act


# ---------- ciclos de animacion ----------

def angulos_pierna(dz, elev, P):
    """IK plana de dos huesos: pie en (dz, elev) respecto a la cadera a altura P. Devuelve (th1, th2)."""
    dy = (ALTURA_PIE + elev) - P
    d = min(math.hypot(dy, dz), D0)
    gam = math.atan2(dz, -dy)
    d1 = math.acos(cl((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))
    d2 = math.acos(cl((L2 * L2 + d * d - L1 * L1) / (2 * L2 * d)))
    return gam + d1, gam - d2


def pie_en_fase(u):
    """Desplazamiento (dz) y elevacion del pie en la fase u (0..1) del ciclo."""
    if u < FRAC_APOYO:
        s = u / FRAC_APOYO
        return ZANCADA / 2 - ZANCADA * s, 0.0
    s = (u - FRAC_APOYO) / (1 - FRAC_APOYO)
    suave = (1 - math.cos(math.pi * s)) / 2
    return -ZANCADA / 2 + ZANCADA * suave, ALZADA * math.sin(math.pi * s)


def altura_cadera(u):
    """La pelvis baja cuando los pies estan en los extremos de la zancada (la pierna sigue alcanzando)."""
    return CADERA - 0.04 * (1 + math.cos(4 * math.pi * u)) / 2


SIGNO = -1   # un giro positivo en X lleva el hueso hacia atras (glTF -Z); la rotacion del muslo es -theta


def clip_walk(arm):
    accion_nueva(arm, "Walk")
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = N_WALK + 1
    for f in range(1, N_WALK + 2):
        u = ((f - 1) / N_WALK) % 1.0
        P = altura_cadera(u)
        pose(arm, "raiz", f, loc=(0.0, P - CADERA, 0.0))
        pose(arm, "columna", f, rot=(0.012 * math.sin(4 * math.pi * u), 0.0, 0.02 * math.sin(2 * math.pi * u)))
        pose(arm, "cabeza", f, rot=(0.0, 0.0, -0.02 * math.sin(2 * math.pi * u)))
        for lado, fase in (("I", 0.0), ("D", 0.5)):
            uf = (u + fase) % 1.0
            dz, elev = pie_en_fase(uf)
            t1, t2 = angulos_pierna(dz, elev, P)
            pose(arm, "muslo_" + lado, f, rot=(SIGNO * t1, 0, 0))
            pose(arm, "espinilla_" + lado, f, rot=(SIGNO * (t2 - t1), 0, 0))
            pose(arm, "pie_" + lado, f, rot=(-SIGNO * t2, 0, 0))
            brazo = 0.32 * math.cos(2 * math.pi * (u + fase + 0.5))
            pose(arm, "brazo_" + lado, f, rot=(-SIGNO * brazo, 0, 0))
            pose(arm, "antebrazo_" + lado, f, rot=(-SIGNO * (0.25 + 0.12 * max(0.0, -brazo / 0.32)), 0, 0))
    return arm.animation_data.action


def clip_idle(arm):
    accion_nueva(arm, "Idle")
    for f in range(1, N_IDLE + 2):
        u = ((f - 1) / N_IDLE) % 1.0
        r = 0.012 * math.sin(2 * math.pi * u)
        pose(arm, "raiz", f, loc=(0.0, 0.0, 0.0))
        pose(arm, "columna", f, rot=(r, 0.0, 0.0))
        pose(arm, "cabeza", f, rot=(-0.5 * r, 0.10 * math.sin(2 * math.pi * u), 0.0))
        for lado, fase in (("I", 0.0), ("D", 0.5)):
            s = 0.035 * math.sin(2 * math.pi * (u + fase))
            pose(arm, "brazo_" + lado, f, rot=(SIGNO * s, 0, 0))
            pose(arm, "antebrazo_" + lado, f, rot=(SIGNO * (-0.10 + 0.02 * math.sin(2 * math.pi * u)), 0, 0))
    return arm.animation_data.action


def comprobar_pies(arm):
    """Error de altura del tobillo de apoyo (debe ser 0) y de velocidad frente a VEL_HUMANO (debe ser 0)."""
    err_h, z_prev, f_prev = 0.0, None, None
    err_v = 0.0
    for f in range(1, N_WALK + 1):
        bpy.context.scene.frame_set(f)
        u = (f - 1) / N_WALK
        if u >= FRAC_APOYO:
            continue
        tob = arm.pose.bones["espinilla_I"].tail
        err_h = max(err_h, abs(tob.z - ALTURA_PIE))          # Blender Z = glTF Y
        z = -tob.y                                           # glTF Z (frente)
        if z_prev is not None:
            v = (z_prev - z) * FPS / 1.0
            err_v = max(err_v, abs(v - VEL_HUMANO))
        z_prev = z
    return err_h, err_v


def exportar(ruta, objetos, anim=False):
    os.makedirs(DIR_SALIDA, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objetos:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.export_scene.gltf(
        filepath=ruta, export_format="GLB", use_selection=True,
        export_yup=True, export_apply=False, export_image_format="NONE",
        export_materials="EXPORT", export_vertex_color="ACTIVE",
        export_draco_mesh_compression_enable=False, export_cameras=False, export_lights=False,
        export_animations=anim, export_animation_mode="ACTIONS", export_skins=anim,
    )


def tris_de(objetos):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objetos if o.type == "MESH")


def humano_lod0(variante):
    limpiar()
    ob = mallar("habitante_" + variante, humano(variante, baja=False), rug=0.5)
    arm = esqueleto("habitante_" + variante)
    vincular(ob, arm)
    clip_walk(arm)
    clip_idle(arm)
    arm.animation_data.action = bpy.data.actions["Walk"]
    err_h, err_v = comprobar_pies(arm)
    print("[%s] error altura tobillo apoyo (m): %.4f, error velocidad (m/s): %.4f" % (variante, err_h, err_v))
    print("[%s] LOD0 triangulos: %d" % (variante, tris_de([ob])))
    exportar(os.path.join(DIR_SALIDA, "habitante_%s.glb" % variante), [arm, ob], anim=True)


def humano_lod1(variante):
    limpiar()
    ob = mallar("habitante_%s_lod1" % variante, humano(variante, baja=True), rug=0.5, con_ao=False)
    print("[%s] LOD1 triangulos: %d" % (variante, tris_de([ob])))
    exportar(os.path.join(DIR_SALIDA, "habitante_%s_lod1.glb" % variante), [ob])


# ---------- vehiculos y fauna ligera ----------

def barco():
    limpiar()
    ring = []
    for k in range(11):
        z = -2.6 + 5.2 * k / 10
        f = 1 - (abs(z) / 2.7) ** 2.2
        ra = 0.92 * max(0.0, f) ** 0.6 + 0.03
        rb = 0.30 * max(0.0, 1 - (abs(z) / 2.7) ** 3) ** 0.5 + 0.02
        ring.append((0.0, 0.16, z, ra, rb))
    M = Malla()
    M.add(tubo(ring, seg=12, plano="xy"), (0.92, 0.93, 0.94))
    M.add(elipsoide((0, 0.52, -0.55), 0.40, 0.24, 0.80, nlat=4, seg=10), (0.25, 0.30, 0.36))
    M.add(elipsoide((0, 0.42, 0.9), 0.18, 0.10, 0.22, nlat=3, seg=8), (0.09, 0.70, 0.76))
    ob = mallar("barco", M, rug=0.35, con_ao=False)
    exportar(os.path.join(DIR_SALIDA, "barco.glb"), [ob])
    print("barco triangulos:", tris_de([ob]))


def importar(nombre):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(DIR_SALIDA, nombre))
    return [o for o in bpy.data.objects if o not in antes]


def fusionar_monocolor(nombre, objetos, objetivo, ruta):
    """Une mallas, lleva el color de cada material a COLOR_0 (CORNER) y reduce a `objetivo` triangulos."""
    # sin material = objeto ajeno a la importacion (p. ej. una icosfera por defecto): fuera
    mallas = [o for o in objetos if o.type == "MESH" and len(o.data.materials) > 0]
    for o in mallas:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == "ARMATURE":
                o.modifiers.remove(m)
        o.parent = None
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        me = o.data
        flat = []
        for p in me.polygons:
            mat = me.materials[p.material_index] if p.material_index < len(me.materials) else None
            col = (0.8, 0.8, 0.8)
            if mat and mat.use_nodes and "Principled BSDF" in mat.node_tree.nodes:
                col = tuple(mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value[:3])
            elif mat:
                col = tuple(mat.diffuse_color[:3])
            for _ in p.loop_indices:
                flat += [col[0], col[1], col[2], 1.0]
        while me.color_attributes:
            me.color_attributes.remove(me.color_attributes[0])
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        ca.data.foreach_set("color", flat)
        me.materials.clear()
        me.materials.append(material_color("vehiculo", 0.5))
    bpy.ops.object.select_all(action="DESELECT")
    for o in mallas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mallas[0]
    t = tris_de(mallas)
    if len(mallas) > 1:
        bpy.ops.object.join()
    ob = bpy.context.object
    print(nombre, "antes de reducir:", t)
    if t > objetivo:
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        dm = ob.modifiers.new("reduccion", "DECIMATE")
        dm.ratio = max(0.02, objetivo / t)
        bpy.ops.object.modifier_apply(modifier="reduccion")
    ob.name = nombre
    print(nombre, "triangulos:", tris_de([ob]))
    exportar(ruta, [ob])


def ligeros_desde_glb():
    """oruga_ligera y nave_ligera (un material) y LOD1 estaticos de la fauna."""
    limpiar()
    fusionar_monocolor("oruga_ligera", importar("oruga.glb"), 900, os.path.join(DIR_SALIDA, "oruga_ligera.glb"))
    limpiar()
    fusionar_monocolor("nave_ligera", importar("nave_polar.glb"), 1300, os.path.join(DIR_SALIDA, "nave_ligera.glb"))
    for especie, objetivo in (("buey_lanudo", 450), ("zorro_artico", 900), ("ave_polar", 450)):
        limpiar()
        fusionar_monocolor(especie + "_lod1", importar(especie + ".glb"), objetivo,
                           os.path.join(DIR_SALIDA, especie + "_lod1.glb"))


def principal():
    global DIR_SALIDA
    solo = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if solo:  # -- <carpeta>: solo personas, a esa carpeta
        DIR_SALIDA = solo[0]
    for v in ("paseante", "tecnico", "investigador"):
        humano_lod0(v)
        humano_lod1(v)
    if solo:
        return
    barco()
    ligeros_desde_glb()
    print("OK habitantes ->", DIR_SALIDA)


if __name__ == "__main__":
    principal()
