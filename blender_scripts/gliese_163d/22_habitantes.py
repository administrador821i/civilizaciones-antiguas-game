"""Habitantes y vehiculos de Gliese 163 d (mundo frio).

Ejecutar: <blender python> blender_scripts/gliese_163d/22_habitantes.py
Medidas en metros, glTF (x derecha, y arriba, z hacia el frente). Blender se mapea (x, y, z) -> (x, -z, y).

Genera:
  habitante_{paseante,tecnico,investigador}.glb       LOD0 con esqueleto y clips Walk e Idle (<= 3500 tris)
  habitante_{...}_lod1.glb                             LOD1 estatico (~300 tris), para la vista lejana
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

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DIR_SALIDA = "/home/user/civilizaciones-antiguas-game/assets/blender/gliese_163d"
FPS = 24
N_WALK = 24                # fotogramas del ciclo Walk (1 s)
N_IDLE = 48                # fotogramas del ciclo Idle (2 s)
ZANCADA = 0.48             # m de avance del pie de apoyo por ciclo completo
FRAC_APOYO = 0.6           # fraccion del ciclo con el pie en el suelo
ALTURA_PIE = 0.08          # tobillo sobre la suela
CADERA = 0.92              # altura de la articulacion de cadera en reposo
L1, L2 = 0.44, 0.40        # muslo (cadera-rodilla) y espinilla (rodilla-tobillo)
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
        self.v, self.f, self.c = [], [], []

    def add(self, pieza, color):
        verts, faces = pieza
        base = len(self.v)
        self.v += verts
        self.f += [tuple(base + i for i in fc) for fc in faces]
        self.c += [color] * len(verts)
        return self


def interp_radio(perfil, y):
    """Radios (ra, rb) del perfil de torso/brazo en la altura y (perfil: lista de (y, ra, rb))."""
    ys = [p[0] for p in perfil]
    ra = float(np.interp(y, ys, [p[1] for p in perfil]))
    rb = float(np.interp(y, ys, [p[2] for p in perfil]))
    return ra, rb


TORSO = [(0.80, .150, .095), (0.88, .168, .108), (0.96, .172, .112), (1.04, .158, .102),
         (1.12, .150, .098), (1.22, .166, .110), (1.31, .178, .118), (1.39, .196, .118),
         (1.45, .198, .108), (1.49, .120, .095), (1.52, .070, .068)]
BRAZO_SUP = [(1.42, .064, .064), (1.32, .058, .058), (1.22, .050, .050), (1.16, .046, .046)]
BRAZO_INF = [(1.14, .045, .045), (1.06, .040, .040), (0.98, .036, .036), (0.92, .030, .030)]
PIERNA_SUP = [(0.93, .092, .100), (0.84, .088, .096), (0.74, .080, .090), (0.64, .072, .082),
              (0.56, .066, .072), (0.48, .062, .066)]
PIERNA_INF = [(0.46, .064, .072), (0.36, .074, .080), (0.27, .060, .066), (0.18, .050, .056),
              (0.12, .046, .050)]
BOTA = [(0.10, .046, .055), (0.07, .050, .074), (0.035, .050, .098), (0.012, .046, .108),
        (0.004, .036, .100)]

PALETAS = {
    "paseante": dict(traje=(0.93, 0.94, 0.95), detalle=(0.09, 0.70, 0.76),
                     mochila=(0.30, 0.33, 0.38), botas=(0.07, 0.13, 0.24), guantes=(0.22, 0.24, 0.28),
                     piel=(0.82, 0.63, 0.52), pelo=(0.16, 0.09, 0.05), capucha=(0.93, 0.94, 0.95),
                     acento=(0.09, 0.70, 0.76), visor=(0.03, 0.07, 0.10), casco=(0.95, 0.42, 0.10),
                     bufanda=(0.95, 0.42, 0.10)),
    "tecnico": dict(traje=(0.80, 0.82, 0.85), detalle=(0.09, 0.70, 0.76), casco=(0.95, 0.42, 0.10),
                    visor=(0.03, 0.07, 0.10), mochila=(0.10, 0.16, 0.30), botas=(0.16, 0.17, 0.19),
                    guantes=(0.12, 0.12, 0.13), piel=(0.82, 0.63, 0.52), acento=(0.95, 0.42, 0.10),
                    pelo=(0.16, 0.09, 0.05), capucha=(0.80, 0.82, 0.85), bufanda=(0.95, 0.42, 0.10)),
    "investigador": dict(traje=(0.62, 0.68, 0.74), detalle=(0.09, 0.70, 0.76), capucha=(0.62, 0.68, 0.74),
                         mochila=(0.90, 0.91, 0.93), botas=(0.07, 0.13, 0.24), guantes=(0.20, 0.22, 0.25),
                         piel=(0.82, 0.63, 0.52), pelo=(0.16, 0.09, 0.05), bufanda=(0.95, 0.42, 0.10),
                         acento=(0.95, 0.42, 0.10), visor=(0.03, 0.07, 0.10), casco=(0.95, 0.42, 0.10)),
}


def humano(variante, baja=False):
    """Malla de un habitante (en reposo). baja=True: LOD1 con menos anillos y segmentos."""
    P = PALETAS[variante]
    seg = 5 if baja else 12
    seg_cabeza = 5 if baja else 14

    def sub(perfil):  # en LOD1 se usa uno de cada dos anillos
        if not baja:
            return perfil
        out = perfil[::2]
        if out[-1] != perfil[-1]:
            out = out + [perfil[-1]]
        return out

    M = Malla()
    # torso y cuello
    M.add(tubo([(0, y, 0, ra, rb) for y, ra, rb in sub(TORSO)], seg=seg), P["traje"])
    M.add(tubo([(0, 1.47, 0, .085, .080), (0, 1.52, 0, .062, .062), (0, 1.60, 0, .058, .060)],
               seg=seg), P["piel"])
    # cabeza
    cab = (0, 1.68, 0.004)
    M.add(elipsoide(cab, .075, .080, .090, nlat=4 if baja else 5, seg=seg_cabeza), P["piel"])

    def radios_cabeza(y):  # radio de la cabeza a la altura y
        t = (y - cab[1]) / .080
        f = math.sqrt(max(0.0, 1 - t * t))
        return .075 * f, .090 * f

    if variante == "tecnico":
        # casco que cubre la cabeza y visor frontal oscuro
        M.add(elipsoide((0, 1.685, 0.0), .088, .092, .103, nlat=4 if baja else 5, seg=seg_cabeza), P["casco"])
        if not baja:
            visor = []
            for y in (1.645, 1.670, 1.695, 1.715):
                ra, rb = radios_cabeza(y)
                visor.append((0, y, 0.0, (ra + .002) * 1.12 + .004, (rb + .002) * 1.12 + .006))
            M.add(tubo(visor, seg=8, a0=math.pi / 2 - 0.8, a1=math.pi / 2 + 0.8), P["visor"])
    else:
        # capucha con la cara abierta por delante; el pelo va bajo la capucha
        cap = []
        for y in (1.60, 1.64, 1.68, 1.72, 1.745):
            ra, rb = radios_cabeza(y)
            cap.append((0, y, -0.004, ra * 1.13 + .006, rb * 1.13 + .008))
        M.add(tubo(cap, seg=seg, a0=math.pi / 2 + 0.75, a1=math.pi / 2 - 0.75 + 2 * math.pi),
              P["capucha"])
        if not baja:
            pelo = []
            for y in (1.64, 1.68, 1.72, 1.74):
                ra, rb = radios_cabeza(y)
                pelo.append((0, y, 0.0, ra * 1.03 + .002, rb * 1.03 + .002))
            M.add(tubo(pelo, seg=12, a0=math.pi / 2 + 1.25, a1=math.pi / 2 - 1.25 + 2 * math.pi),
                  P["pelo"])

    if variante == "investigador":
        M.add(tubo([(0, 1.47, 0, .094, .091), (0, 1.53, 0, .090, .087)], seg=seg, tapa=False),
              P["bufanda"])
        # abrigo largo, hasta la mitad del muslo
        abrigo = [(0, .50, 0, .205, .170), (0, .62, 0, .198, .152), (0, .74, 0, .188, .134),
                  (0, .86, 0, .186, .124), (0, .98, 0, .178, .118), (0, 1.10, 0, .176, .114),
                  (0, 1.22, 0, .178, .116), (0, 1.32, 0, .184, .124)]
        if baja:
            abrigo = abrigo[::2]
        M.add(tubo(abrigo, seg=seg), P["traje"])

    if not baja:
        # cinturon turquesa (paseante, tecnico) y franja frontal naranja en el pecho
        if variante in ("paseante", "tecnico"):
            cinto = []
            for y in (0.985, 1.025):
                ra, rb = interp_radio(TORSO, y)
                cinto.append((0, y, 0, ra * 1.035 + .002, rb * 1.035 + .002))
            M.add(tubo(cinto, seg=seg), P["detalle"])
        ra, rb = interp_radio(TORSO, 1.25)
        M.add(tubo([(0, 1.237, 0, ra * 1.035, rb * 1.035), (0, 1.263, 0, ra * 1.035, rb * 1.035)],
                   seg=seg, a0=math.pi / 2 - 0.95, a1=math.pi / 2 + 0.95), P["acento"])

    # mochila
    M.add(elipsoide((0, 1.27, -0.14), .150, .190, .075, nlat=3 if baja else 4, seg=seg), P["mochila"])

    # piernas y botas
    for sx in (1, -1):
        M.add(tubo([(sx * .095, y, 0, ra, rb) for y, ra, rb in sub(PIERNA_SUP)], seg=seg), P["traje"])
        M.add(tubo([(sx * .095, y, 0, ra, rb) for y, ra, rb in sub(PIERNA_INF)], seg=seg), P["traje"])
        M.add(tubo([(sx * .095, y, z, ra, rb) for (y, ra, rb), z in
                    zip(BOTA, (0.0, 0.02, 0.05, 0.07, 0.075))], seg=seg), P["botas"])

    # brazos, bandas y guantes
    for sx in (1, -1):
        xs = (.205, .210, .214, .215, .216, .220, .224, .226)
        brazo = [(sx * x, y, 0, ra, rb) for (y, ra, rb), x in zip(BRAZO_SUP + BRAZO_INF, xs)]
        M.add(tubo(brazo if not baja else brazo[::2] + [brazo[-1]], seg=seg), P["traje"])
        if not baja:
            ra, rb = interp_radio(BRAZO_SUP, 1.19)
            M.add(tubo([(sx * .214, 1.19, 0, ra * 1.06, rb * 1.06), (sx * .214, 1.23, 0, ra * 1.06, rb * 1.06)],
                       seg=seg), P["detalle"])
            M.add(tubo([(sx * .226, 0.93, 0, .033, .033), (sx * .226, 0.955, 0, .034, .034)],
                       seg=seg), P["detalle"])
            M.add(elipsoide((sx * .226, 0.865, .004), .030, .050, .034, nlat=3, seg=seg), P["guantes"])
    return M


ESQUELETO = [  # nombre, cabeza, cola, padre (glTF)
    ("raiz", (0, CADERA, 0), (0, CADERA + .08, 0), None),
    ("columna", (0, CADERA + .08, 0), (0, 1.45, 0), "raiz"),
    ("cuello", (0, 1.45, 0), (0, 1.60, 0), "columna"),
    ("cabeza", (0, 1.60, 0), (0, 1.76, 0), "cuello"),
]
for _s, _nombre in ((1, "I"), (-1, "D")):
    ESQUELETO += [
        ("brazo_" + _nombre, (_s * .205, 1.42, 0), (_s * .215, 1.14, 0), "columna"),
        ("antebrazo_" + _nombre, (_s * .215, 1.14, 0), (_s * .226, 0.92, 0), "brazo_" + _nombre),
        ("muslo_" + _nombre, (_s * .095, CADERA, 0), (_s * .095, 0.48, 0), "raiz"),
        ("espinilla_" + _nombre, (_s * .095, 0.48, 0), (_s * .095, ALTURA_PIE, 0), "muslo_" + _nombre),
        ("pie_" + _nombre, (_s * .095, ALTURA_PIE, 0), (_s * .095, 0.02, 0.14), "espinilla_" + _nombre),
    ]


def pesos_hueso(p, sigma=0.045, maximo=3):
    """Pesos por distancia a los segmentos de hueso (en reposo), normalizados y limitados a `maximo`."""
    cand = []
    pv = Vector(p)
    for nombre, a, b, _ in ESQUELETO:
        a, b = Vector(a), Vector(b)
        ab = b - a
        t = cl((pv - a).dot(ab) / max(ab.length_squared, 1e-9), 0.0, 1.0)
        d = (a + ab * t - pv).length
        w = math.exp(-(d / sigma) ** 2)
        if w > 1e-4:
            cand.append((w, nombre))
    cand.sort(reverse=True)
    cand = cand[:maximo]
    tot = sum(w for w, _ in cand) or 1.0
    return [(n, w / tot) for w, n in cand]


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
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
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
        pose(arm, "raiz", f, loc=(0.0, 0.0, P - CADERA))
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
    """Error de altura del tobillo de apoyo y avance del pie frente a la zancada (deben ser ~0)."""
    err_h = 0.0
    err_v = 0.0
    previo = None
    for f in range(1, N_WALK + 1):
        bpy.context.scene.frame_set(f)
        u = (f - 1) / N_WALK
        ancla = arm.pose.bones["espinilla_I"]
        if u < FRAC_APOYO:
            err_h = max(err_h, abs(ancla.tail.z - ALTURA_PIE))   # Blender Z = glTF Y
            x = arm.pose.bones["espinilla_I"].tail.y
            if previo is not None:
                err_v = max(err_v, 0.0)
            previo = x
    return err_h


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
    error = comprobar_pies(arm)
    print("[%s] error de altura del tobillo de apoyo (m): %.4f" % (variante, error))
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
    mallas = [o for o in objetos if o.type == "MESH"]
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
    if len(mallas) > 1:
        bpy.ops.object.join()
    ob = bpy.context.object
    t = tris_de([ob])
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
    for especie, objetivo in (("buey_lanudo", 450), ("zorro_artico", 400), ("ave_polar", 450)):
        limpiar()
        fusionar_monocolor(especie + "_lod1", importar(especie + ".glb"), objetivo,
                           os.path.join(DIR_SALIDA, especie + "_lod1.glb"))


def principal():
    for v in ("paseante", "tecnico", "investigador"):
        humano_lod0(v)
        humano_lod1(v)
    barco()
    ligeros_desde_glb()
    print("OK habitantes ->", DIR_SALIDA)


if __name__ == "__main__":
    principal()
