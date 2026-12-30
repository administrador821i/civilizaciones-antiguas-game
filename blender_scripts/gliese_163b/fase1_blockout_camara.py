"""Gliese 163b - Fase 1 (v2): blockout del cañón, volcanes, estrella, luces y cámara (bpy 5.0.1).

Uso: python fase1_blockout_camara.py --out <dir> [--samples 16|64]
Solo blockout: formas facetadas y barro plano. Sin PBR, sin volúmenes, sin compositor, sin animación.
"""
import argparse
import json
import math
import os
import random

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

# ---------------- Constantes ----------------
SEED = 163
CAM_Z = 220.0
CAM_POS = (0.0, 0.0, CAM_Z)
CAM_PITCH_DEG = -2.5
CAM_LENS = 35.0
CAM_SENSOR_W = 36.0
CAM_CLIP_END = 60000.0
RES = (1280, 720)
LEDGE_TOP = CAM_Z - 6.0      # repisa 6 m bajo la cámara
FLOOR_Z = -170.0             # fondo del cañón
BASE_Z = -175.0

STAR_D = 20000.0
STAR_AZ_DEG = -6.0
STAR_DIAM_DEG = 24.0
STAR_R = STAR_D * math.sin(math.radians(STAR_DIAM_DEG / 2.0))
STAR_SEGMENTS = 128
STAR_CENTRE_HEX = "#E64A19"
STAR_LIMB_HEX = "#A81919"

SUN_COL_HEX = "#B82215"
SUN_ENERGY = 12.0
SUN_ANGLE_DEG = 12.0
SUN_EL_DEG = 12.0
FILL_COL_HEX = "#8A6A5C"
FILL_ENERGY = 2.0
BOUNCE_COL_HEX = "#FF4500"
BOUNCE_ENERGY = 3e5
BOUNCE_SIZE = 140.0
BOUNCE_Y = (900.0, 2000.0, 3200.0, 4400.0)

WORLD_HORIZON_HEX = "#5A1C1A"
WORLD_ZENITH_HEX = "#140505"
WORLD_FADE_DEG = 35.0
BASALT_HEX = "#2E2926"
HAZE_HEX = "#6B2A20"
FG_HEX = "#171412"
LAVA_HEX = "#FF4500"

RIVER_HW = 45.0              # río de 90 m
CANYON_MEANDER = 90.0
PLATEAU_MAX_X = 9000.0

# nombre, az, dist, H, R, p, nseg, ngul, rim0, seed
VOLCANOES = [
    ("BLK_Volcano_Hero", 18.0, 4200.0, 900.0, 1150.0, 1.9, 56, 9, 0.14, 11),
    ("BLK_Volcano_Left", -20.5, 6000.0, 780.0, 950.0, 1.65, 48, 7, 0.18, 23),
    ("BLK_Volcano_Far", 6.0, 8500.0, 620.0, 950.0, 2.1, 64, 11, 0.12, 37),
    ("BLK_Cinder_Right", 23.0, 2500.0, 340.0, 520.0, 1.5, 52, 5, 0.22, 41),
]

CANYON_SEGS = {}
SAMPLES = 16


# ---------------- Utilidades ----------------
def hex_lin(h):
    """Hex sRGB -> RGBA lineal."""
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (lin[0], lin[1], lin[2], 1.0)


def clamp(x, a, b):
    return max(a, min(b, x))


def new_coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def mesh_obj(name, verts, faces, coll, mat=None, smooth=False):
    """Malla desde listas (no hay bmesh en este build de bpy). Flat por defecto."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if mat is not None:
        me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def hull_faces(pts, eps=1e-3):
    """Casco convexo por fuerza bruta (pocos puntos). Devuelve (pts, caras n-gono)."""
    n = len(pts)
    planes = {}
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                a, b, c = pts[i], pts[j], pts[k]
                nrm = (b - a).cross(c - a)
                if nrm.length < 1e-9:
                    continue
                nrm.normalize()
                d = nrm.dot(a)
                dots = [nrm.dot(p) - d for p in pts]
                if max(dots) <= eps:
                    pass
                elif min(dots) >= -eps:
                    nrm, d = -nrm, -d
                else:
                    continue
                key = (round(nrm.x, 3), round(nrm.y, 3), round(nrm.z, 3), round(d, 2))
                planes[key] = (nrm, d)
    faces = []
    for nrm, d in planes.values():
        on = [idx for idx, p in enumerate(pts) if abs(nrm.dot(p) - d) < eps * 10]
        if len(on) < 3:
            continue
        cen = sum((pts[idx] for idx in on), Vector((0.0, 0.0, 0.0))) / len(on)
        u = (pts[on[0]] - cen).normalized()
        v = nrm.cross(u)
        on.sort(key=lambda idx: math.atan2((pts[idx] - cen).dot(v), (pts[idx] - cen).dot(u)))
        if (pts[on[1]] - pts[on[0]]).cross(pts[on[2]] - pts[on[0]]).dot(nrm) < 0:
            on.reverse()
        faces.append(tuple(on))
    return pts, faces


def hull_geo(pts):
    vs, fs = hull_faces([Vector(p) for p in pts])
    return [tuple(v) for v in vs], fs


def join_geo(parts):
    verts, faces = [], []
    for v, f in parts:
        off = len(verts)
        verts += list(v)
        faces += [tuple(i + off for i in fc) for fc in f]
    return verts, faces


def uv_sphere_geo(cx, cy, cz, r, nu, nv):
    verts, faces = [], []
    for i in range(nv + 1):
        phi = math.pi * i / nv
        for j in range(nu):
            th = 2.0 * math.pi * j / nu
            verts.append((cx + r * math.sin(phi) * math.cos(th),
                          cy + r * math.sin(phi) * math.sin(th),
                          cz + r * math.cos(phi)))
    for i in range(nv):
        for j in range(nu):
            a = i * nu + j
            b = i * nu + (j + 1) % nu
            faces.append((a, b, b + nu, a + nu))
    return verts, faces


def dir_from_az(az_deg, dist):
    a = math.radians(az_deg)
    return dist * math.sin(a), dist * math.cos(a)


def point_rot(ob, vec):
    """Orienta una luz: -Z local apunta desde vec hacia la escena."""
    ob.rotation_euler = Vector(vec).normalized().to_track_quat("Z", "Y").to_euler()


# ---------------- Materiales ----------------
def make_clay_basalt():
    m = bpy.data.materials.new("M_BLOCKOUT_Basalt")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_lin(BASALT_HEX)
    bsdf.inputs["Roughness"].default_value = 0.9
    haze = nt.nodes.new("ShaderNodeEmission")
    haze.inputs["Color"].default_value = hex_lin(HAZE_HEX)
    haze.inputs["Strength"].default_value = 1.0
    cam = nt.nodes.new("ShaderNodeCameraData")
    # niebla: 0 a 60 m, 0.12 a 700 m, 0.24 a 2500 m, 0.5 a 12000 m (rampa lineal en distancia/12000)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    stops = [(60.0, 0.0), (700.0, 0.12), (2500.0, 0.24), (12000.0, 0.5)]
    els = ramp.color_ramp.elements
    els[0].position = stops[0][0] / 12000.0
    els[0].color = (0.0, 0.0, 0.0, 0.0)
    els[1].position = stops[-1][0] / 12000.0
    els[1].color = (0.5, 0.5, 0.5, 0.5)
    for d, v in stops[1:-1]:
        e = els.new(d / 12000.0)
        e.color = (v, v, v, v)
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(cam.outputs["View Distance"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Alpha"], mix.inputs[0])
    nt.links.new(bsdf.outputs["BSDF"], mix.inputs[1])
    nt.links.new(haze.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def make_flat_mat(name, hex_col, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_lin(hex_col)
    bsdf.inputs["Roughness"].default_value = rough
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_emit_mat(name, hex_col, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_lin(hex_col)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m


def make_star_mat():
    """Layer Weight Facing: 0 frente a cámara, 1 en el limbo.
    Rampa: 0.0 -> #E64A19 (centro), 1.0 -> #A81919 (limbo). Ruido Fac -> Map Range 0.35..0.65 -> 0.45..1.0 como multiplicador."""
    m = bpy.data.materials.new("M_STAR_Gliese163")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_lin(STAR_CENTRE_HEX)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = hex_lin(STAR_LIMB_HEX)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 5.0
    noise.inputs["Detail"].default_value = 4.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value = 0.35
    mr.inputs[2].default_value = 0.65
    mr.inputs[3].default_value = 0.45
    mr.inputs[4].default_value = 1.0
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], mr.inputs[0])
    nt.links.new(ramp.outputs["Color"], mix.inputs[6])   # A color
    nt.links.new(mr.outputs[0], mix.inputs[7])           # B color (float -> gris)
    nt.links.new(mix.outputs[2], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m


def make_world_gliese():
    """Gradiente vertical: cambia entre 0 y 35 grados de elevación; más brillante en horizonte."""
    w = bpy.data.worlds.new("WORLD_Gliese163b")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value = 0.0
    mr.inputs[2].default_value = math.sin(math.radians(WORLD_FADE_DEG))
    mr.inputs[3].default_value = 0.0
    mr.inputs[4].default_value = 1.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_lin(WORLD_HORIZON_HEX)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = hex_lin(WORLD_ZENITH_HEX)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs[0])
    nt.links.new(mr.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def make_world_clay():
    w = bpy.data.worlds.new("WORLD_CLAY_TMP")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.22, 0.22, 0.22, 1.0)
    bg.inputs["Strength"].default_value = 1.0
    return w


# ---------------- Cañón (loft) ----------------
def cx_of(y):
    fade = clamp((5000.0 - y) / 1000.0, 0.0, 1.0)
    return -0.105 * y + CANYON_MEANDER * math.sin(2.0 * math.pi * y / 1400.0) * fade


def s_of(y):
    if y <= 5000.0:
        return 1.0
    return clamp(1.0 - 0.65 * (y - 5000.0) / 2000.0, 0.35, 1.0)


def k_of(y):
    return clamp((7000.0 - y) / 2000.0, 0.0, 1.0)


def plat_z(x, y):
    a = clamp((15000.0 - y) / 3000.0, 0.0, 1.0)
    return a * (2.5 * math.sin(x * 0.0009 + y * 0.0013) + 1.2 * math.sin(x * 0.0031 - y * 0.0021 + 1.7))


def make_side_segments(rng, y0=150.0, y1=15000.0):
    """Escalones: salto J 25-90 m; tramos 90-260 m (cerca) y 300-600 m (lejos); repisa W 20-110 m."""
    segs = []
    y = y0
    while y < y1:
        segs.append((y, rng.choice([-1.0, 1.0]) * rng.uniform(25.0, 90.0), rng.uniform(20.0, 110.0)))
        y += rng.uniform(90.0, 260.0) if y < 3000.0 else rng.uniform(300.0, 600.0)
    return segs


def seg_at(segs, y):
    cur = segs[0]
    for s in segs:
        if s[0] <= y:
            cur = s
        else:
            break
    return cur


def side_profile(segs, y):
    """Semianchos (hf suelo, ht pie talud, hc pie acantilado, hl borde repisa, hT borde meseta)."""
    _, j, w = seg_at(segs, y)
    s = s_of(y)
    hf = max(80.0, 110.0 + j)
    ht = max(hf + 20.0, 150.0 + j)
    hc = max(ht + 15.0, 165.0 + j)
    hl = hc + w
    hT = hl + 15.0
    return hf * s, ht * s, hc * s, hl * s, hT * s


def hT_side(side, y):
    segs = CANYON_SEGS[side]
    return side_profile(segs, y)[4]


def hT_max_range(side, y, half):
    """Máximo del borde de meseta en [y-half, y+half] (los escalones cambian de golpe)."""
    return max(hT_side(side, y + half * t / 20.0) for t in range(-20, 21))


def canyon_ring(y):
    cx = cx_of(y)
    k = k_of(y)
    hfL, htL, hcL, hlL, hTL = side_profile(CANYON_SEGS["L"], y)
    hfR, htR, hcR, hlR, hTR = side_profile(CANYON_SEGS["R"], y)
    p = plat_z
    left = [
        (-PLATEAU_MAX_X, p(-PLATEAU_MAX_X, y)),
        (cx - (hTL + 3500.0), p(cx - (hTL + 3500.0), y)),
        (cx - (hTL + 1200.0), p(cx - (hTL + 1200.0), y)),
        (cx - (hTL + 300.0), p(cx - (hTL + 300.0), y)),
        (cx - hTL, 0.0),
        (cx - hlL, -55.0 * k),
        (cx - hcL, -60.0 * k),
        (cx - htL, -130.0 * k),
        (cx - hfL, FLOOR_Z * k),
    ]
    centre = [(cx, FLOOR_Z * k)]
    right = [
        (cx + hfR, FLOOR_Z * k),
        (cx + htR, -130.0 * k),
        (cx + hcR, -60.0 * k),
        (cx + hlR, -55.0 * k),
        (cx + hTR, 0.0),
        (cx + hTR + 300.0, p(cx + hTR + 300.0, y)),
        (cx + hTR + 1200.0, p(cx + hTR + 1200.0, y)),
        (cx + hTR + 3500.0, p(cx + hTR + 3500.0, y)),
        (PLATEAU_MAX_X, p(PLATEAU_MAX_X, y)),
    ]
    return [(x, y, z) for (x, z) in left + centre + right]


def stations():
    ys = []
    y = 150.0
    while y < 3000.0:
        ys.append(y)
        y += 25.0
    while y < 5000.0:
        ys.append(y)
        y += 50.0
    while y < 15000.0:
        ys.append(y)
        y += 200.0
    ys.append(15000.0)
    return ys


def build_canyon(coll, mat):
    CANYON_SEGS["L"] = make_side_segments(random.Random(SEED + 10))
    CANYON_SEGS["R"] = make_side_segments(random.Random(SEED + 11))
    verts, faces = [], []
    ys = stations()
    n_ring = None
    for y in ys:
        ring = canyon_ring(y)
        n_ring = len(ring)
        verts.extend(ring)
    for i in range(len(ys) - 1):
        for j in range(n_ring - 1):
            a = i * n_ring + j
            b = (i + 1) * n_ring + j
            faces.append((a, a + 1, b + 1, b))
    return mesh_obj("BLK_Canyon", verts, faces, coll, mat)


def build_lava_path(coll, mat):
    """Río de 90 m siguiendo el eje del cañón hasta y=6800; se estrecha con el suelo, 1 m sobre él."""
    verts, faces = [], []
    ys = [150.0 + 20.0 * i for i in range(int((6800.0 - 150.0) / 20.0) + 1)] + [6800.0]
    for y in ys:
        c = cx_of(y)
        z = FLOOR_Z * k_of(y) + 1.0
        floor_hw = min(side_profile(CANYON_SEGS["L"], y)[0], side_profile(CANYON_SEGS["R"], y)[0])
        hw = min(RIVER_HW, 0.8 * floor_hw)
        verts.append((c - hw, y, z))
        verts.append((c + hw, y, z))
    for i in range(len(ys) - 1):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
    return mesh_obj("GUIDE_LavaPath", verts, faces, coll, mat)


# ---------------- Primer plano: repisa fracturada, bloques, cresta ----------------
EDGE_PTS = [(-90.0, 21.0), (-70.0, 16.0), (-55.0, 25.0), (-40.0, 13.0), (-28.0, 22.0),
            (-18.0, 18.0), (-12.0, 26.0), (-6.0, 34.0), (-2.0, 30.0), (2.0, 34.0),
            (8.0, 25.0), (14.0, 15.0), (22.0, 26.0), (30.0, 19.0), (40.0, 30.0),
            (50.0, 17.0), (60.0, 23.0), (90.0, 21.0)]
LEDGE_Z_BOT = -20.0


def yf_edge(x):
    """Borde frontal: polilínea irregular 12-34 m con muesca en V en x=-6..2."""
    pts = EDGE_PTS
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def ledge_seeds():
    """~70 semillas Voronoi con altura constante (0..-0.9 m) e inclinación ±4 deg."""
    rng = random.Random(SEED + 3)
    seeds = []
    for _ in range(70):
        sx = rng.uniform(-60.0, 60.0)
        sy = rng.uniform(-40.0, 34.0)
        off = -round(rng.uniform(0.0, 0.9), 2)
        gx = math.tan(math.radians(rng.uniform(-4.0, 4.0)))
        gy = math.tan(math.radians(rng.uniform(-4.0, 4.0)))
        seeds.append((sx, sy, off, gx, gy))
    return seeds


LEDGE_SEEDS = ledge_seeds()


def ledge_seed_for(x, y):
    return min(LEDGE_SEEDS, key=lambda s: (s[0] - x) ** 2 + (s[1] - y) ** 2)


def ledge_z(x, y):
    sx, sy, off, gx, gy = ledge_seed_for(x, y)
    return LEDGE_TOP + off + gx * (x - sx) + gy * (y - sy)


def clip_poly(poly, f):
    """Sutherland-Hodgman: conserva el lado f(p) >= 0 (f lineal)."""
    out = []
    n = len(poly)
    for i in range(n):
        p, q = poly[i], poly[(i + 1) % n]
        fp, fq = f(p), f(q)
        if fp >= 0.0:
            out.append(p)
        if (fp >= 0.0) != (fq >= 0.0):
            t = fp / (fp - fq)
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out


def area2(poly):
    return sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
               for i in range(len(poly)))


def ledge_pieces():
    """Franjas convexas bajo el borde frontal: cada una va entre dos costuras rectas inclinadas (no ejes)."""
    rng = random.Random(SEED + 4)
    V = [(-60.0, yf_edge(-60.0))] + [p for p in EDGE_PTS if -60.0 < p[0] < 60.0] + [(60.0, yf_edge(60.0))]
    def piece_tris(bl, vk, vk1, br):
        """Cuadrilátero [bl, vk, vk1, br] partido en 2 triángulos convexos; None si no es válido."""
        poly = [bl, vk, vk1, br]
        if area2(poly) < 0:
            poly.reverse()
        t1, t2 = [poly[0], poly[1], poly[2]], [poly[0], poly[2], poly[3]]
        if area2(t1) <= 1e-6 or area2(t2) <= 1e-6:
            return None
        return [t1, t2]

    # costuras rectas inclinadas (±25 m en y=-40) elegidas en orden; cada franja debe ser válida
    B = [(-60.0, -40.0)]
    for k in range(1, len(V) - 1):
        for _ in range(400):
            cand = (V[k][0] + rng.uniform(-25.0, 25.0), -40.0)
            if piece_tris(B[k - 1], V[k - 1], V[k], cand) is not None:
                B.append(cand)
                break
        else:
            raise AssertionError(f"sin costura válida en x={V[k][0]}")
    B.append((60.0, -40.0))
    tris = []
    for k in range(len(V) - 1):
        t = piece_tris(B[k], V[k], V[k + 1], B[k + 1])
        assert t is not None, f"franja {k} inválida"
        tris += t
    return tris


def voronoi_cell(i):
    sx, sy = LEDGE_SEEDS[i][0], LEDGE_SEEDS[i][1]
    poly = [(-100.0, -100.0), (100.0, -100.0), (100.0, 100.0), (-100.0, 100.0)]
    for j, s in enumerate(LEDGE_SEEDS):
        if j == i:
            continue
        ox, oy = s[0], s[1]
        a, b = -2.0 * (ox - sx), -2.0 * (oy - sy)
        c = (ox * ox + oy * oy) - (sx * sx + sy * sy)
        poly = clip_poly(poly, lambda p, a=a, b=b, c=c: a * p[0] + b * p[1] + c)
        if len(poly) < 3:
            break
    return poly


def build_ledge(coll, mat):
    """Losas Voronoi: celda de semilla x franja convexa; aristas rectas, altura plana por celda."""
    verts, faces = [], []
    pieces = ledge_pieces()
    cells = [voronoi_cell(i) for i in range(len(LEDGE_SEEDS))]
    n_slabs = 0
    for i, cell in enumerate(cells):
        sx, sy, off, gx, gy = LEDGE_SEEDS[i]
        for piece in pieces:
            poly = cell
            for a_, b_ in zip(piece, piece[1:] + piece[:1]):
                ex, ey = b_[0] - a_[0], b_[1] - a_[1]
                poly = clip_poly(poly, lambda p, a_=a_, ex=ex, ey=ey: ex * (p[1] - a_[1]) - ey * (p[0] - a_[0]))
                if len(poly) < 3:
                    break
            if len(poly) < 3 or abs(area2(poly)) < 0.02:
                continue
            n = len(poly)
            base = len(verts)
            for (x, y) in poly:
                verts.append((x, y, LEDGE_TOP + off + gx * (x - sx) + gy * (y - sy)))
            for (x, y) in poly:
                verts.append((x, y, LEDGE_Z_BOT))
            faces.append(tuple(base + j for j in range(n)))                       # tapa superior (arriba)
            faces.append(tuple(base + n + j for j in reversed(range(n))))          # base (abajo)
            for j in range(n):
                k = (j + 1) % n
                faces.append((base + j, base + n + j, base + n + k, base + k))    # pared exterior
            n_slabs += 1
    print("LEDGE slabs:", n_slabs, "pieces:", len(pieces))
    return mesh_obj("BLK_Foreground_Ledge", verts, faces, coll, mat)


BOULDER_STATS = {}
ICOSA_V = None


def icosa_geo():
    """Icosaedro: 12 vértices, 20 caras, cerrado; caras hacia fuera."""
    t = (1.0 + 5 ** 0.5) / 2.0
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
         (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    V = [Vector(v).normalized() for v in V]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
         (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
         (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    out = []
    for a, b, c in F:
        cen = (V[a] + V[b] + V[c]) / 3.0
        n = (V[b] - V[a]).cross(V[c] - V[a])
        out.append((a, b, c) if n.dot(cen) > 0 else (a, c, b))
    return V, out


def rock_geo(rng, skew_size):
    """Roca: icosaedro con jitter radial por vértice, rotación aleatoria y escala no uniforme.
    Lado máximo = skew_size (<= 1.6 m). Devuelve vértices locales (centro en el origen) y caras."""
    V, F = icosa_geo()
    V = [v * rng.uniform(0.65, 1.25) for v in V]
    S = Vector((rng.uniform(0.7, 1.2), rng.uniform(0.7, 1.2), rng.uniform(0.45, 0.75)))
    Rm = Euler((rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi))).to_matrix()
    V = [Rm @ Vector((v.x * S.x, v.y * S.y, v.z * S.z)) for v in V]
    ext = max(max(v[a] for v in V) - min(v[a] for v in V) for a in range(3))
    V = [v * (skew_size / ext) for v in V]
    cz = (max(v.z for v in V) + min(v.z for v in V)) / 2.0
    V = [Vector((v.x, v.y, v.z - cz)) for v in V]
    return V, F


def surf_z(ledge, x, y):
    """Altura de la losa en (x, y) por rayo vertical; None si no hay superficie."""
    ok, loc, _, _ = ledge.ray_cast(Vector((x, y, LEDGE_TOP + 5.0)), Vector((0.0, 0.0, -1.0)))
    return loc.z if ok else None


def build_boulders(coll, mat, scene, cam, ledge):
    """14 rocas hundidas 25-35% bajo la losa, separadas >= 1.5 (ri+rj), lado 0.4-1.6 m, sin cortar el borde."""
    rng = random.Random(SEED + 5)
    placed, parts, dims, margins, below_counts, spacing_min = [], [], [], [], [], []
    tries = 0
    while len(parts) < 14 and tries < 4000:
        tries += 1
        x = rng.uniform(-45.0, 45.0)
        y = rng.uniform(19.0, 28.0)
        if y > yf_edge(x) - 1.5:
            continue
        if math.hypot(x - 6.0, y - 22.0) < 3.5:
            continue
        if abs(x - cx_of(y)) < 6.0:          # no se agrupan frente al río
            continue
        size = 0.4 + 1.2 * rng.random() ** 2  # sesgado a pequeño
        V, F = rock_geo(rng, size)
        r_eff = max(math.hypot(v.x, v.y) for v in V)
        if any(math.hypot(x - px, y - py) < 1.5 * (r_eff + pr) for px, py, pr in placed):
            continue
        H = max(v.z for v in V) - min(v.z for v in V)
        # superficie bajo el centro y la huella (mínimo)
        s_c = surf_z(ledge, x, y)
        if s_c is None:
            continue
        samples = [surf_z(ledge, x + 0.7 * r_eff * math.cos(a), y + 0.7 * r_eff * math.sin(a))
                   for a in [2 * math.pi * k / 8 for k in range(8)]]
        samples = [s for s in samples if s is not None] + [s_c]
        s_low = min(samples)
        f = rng.uniform(0.25, 0.35)
        zb = s_low - f * H
        W = [Vector((x + v.x, y + v.y, zb + (v.z - min(u.z for u in V)))) for v in V]
        proj = [world_to_camera_view(scene, cam, w) for w in W]
        ys_px = [q.y * RES[1] for q in proj]
        if not all(p < 0 for p in ys_px):
            if min(ys_px) < 8.0:
                continue
            margins.append(min(ys_px))
        nb = 0
        for w in W:
            sz = surf_z(ledge, w.x, w.y)
            if sz is not None and w.z < sz:
                nb += 1
        below_counts.append(nb)
        dims.append(max(max(w[a] for w in W) - min(w[a] for w in W) for a in range(3)))
        for px, py, pr in placed:
            spacing_min.append(math.hypot(x - px, y - py) / (r_eff + pr))
        placed.append((x, y, r_eff))
        parts.append((W, F))
    v, f = join_geo(parts)
    BOULDER_STATS.update(count=len(parts), max_dim_m=round(max(dims), 3),
                         min_bottom_margin_px=round(min(margins), 1) if margins else None,
                         min_verts_below_surface=min(below_counts),
                         min_spacing_ratio=round(min(spacing_min), 3) if spacing_min else None)
    assert len(parts) == 14, f"solo {len(parts)} rocas"
    assert max(dims) <= 1.6 + 1e-6, f"roca de {max(dims):.2f} m"
    assert min(below_counts) >= 1, "roca sin vértices bajo la losa"
    assert min(spacing_min) >= 1.5 - 1e-6, "rocas demasiado juntas"
    return mesh_obj("BLK_Ledge_Boulders", v, f, coll, mat)


CRAG_ELEV = [(-31.0, 6.5), (-28.0, 5.2), (-26.0, 3.0), (-24.0, 0.5), (-22.0, -2.0),
             (-20.0, -4.5), (-18.0, -7.0), (-16.0, -10.0), (-13.0, -12.0)]


def crag_elev(az):
    for (a0, e0), (a1, e1) in zip(CRAG_ELEV, CRAG_ELEV[1:]):
        if a0 <= az <= a1:
            return e0 + (e1 - e0) * (az - a0) / (a1 - a0)
    return CRAG_ELEV[-1][1]


def prism_geo(x, y, z0, z1, rng, rmin, rmax):
    """Prisma ahusado: base 5-7-gon, cima 0.35-0.75 de la base, inclinación 3-12 deg, cara superior 10-30 deg."""
    n = rng.choice([5, 6, 7])
    rb = rng.uniform(rmin, rmax)
    rot = rng.uniform(0.0, 2.0 * math.pi)
    rt = rb * rng.uniform(0.35, 0.75)
    lean = math.tan(math.radians(rng.uniform(3.0, 12.0)))
    ld = rng.uniform(0.0, 2.0 * math.pi)
    tilt = math.tan(math.radians(rng.uniform(10.0, 30.0)))
    td = rng.uniform(0.0, 2.0 * math.pi)
    tx = x + (z1 - z0) * lean * math.cos(ld)
    ty = y + (z1 - z0) * lean * math.sin(ld)
    verts = []
    for j in range(n):
        a = rot + 2.0 * math.pi * j / n
        verts.append((x + rb * math.cos(a), y + rb * math.sin(a), z0))
    for j in range(n):
        a = rot + 2.0 * math.pi * j / n
        verts.append((tx + rt * math.cos(a), ty + rt * math.sin(a),
                      z1 + rt * tilt * math.cos(a - td)))
    # pie ensanchado (x1.3) desde BASE_Z hasta la base del prisma: el prisma no flota
    for j in range(n):
        a = rot + 2.0 * math.pi * j / n
        verts.append((x + 1.3 * rb * math.cos(a), y + 1.3 * rb * math.sin(a), BASE_Z))
    faces = [tuple(range(n, 2 * n))]                                    # cara superior
    faces += [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]  # laterales
    faces += [(2 * n + j, 2 * n + (j + 1) % n, (j + 1) % n, j) for j in range(n)]  # pared del pie
    faces.append(tuple(reversed(range(2 * n, 3 * n))))                  # base del pie (abajo)
    return verts, faces


def build_crag(coll, mat):
    """16 prismas en 2 filas (d 55-65 y 70-85 m) + hombros; silueta dentada desde -20 deg."""
    rng = random.Random(SEED + 2)
    parts = []
    for row in ((55.0, 65.0), (70.0, 85.0)):
        for _ in range(8):
            az = rng.uniform(-30.0, -16.0)
            d = rng.uniform(*row)
            e = crag_elev(az) + rng.uniform(-1.5, 1.5)
            x, y = dir_from_az(az, d)
            z0 = CAM_Z - d * math.tan(math.radians(20.0))
            z1 = CAM_Z + d * math.tan(math.radians(e))
            parts.append(prism_geo(x, y, z0, z1, rng, 3.0, 4.5))
            for _ in range(rng.choice([1, 2])):
                f = rng.uniform(0.4, 0.8)
                sx, sy = x + rng.uniform(-6.0, 6.0), y + rng.uniform(-3.0, 3.0)
                parts.append(prism_geo(sx, sy, z0, z0 + f * (z1 - z0), rng, 2.0, 3.0))
    v, f = join_geo(parts)
    return mesh_obj("BLK_Foreground_Crag", v, f, coll, mat)


# ---------------- Volcanes, satélites, mesetas, torres ----------------
def build_volcano(name, x, y, H, R, p, nseg, ngul, rim0, seed, coll, mat):
    """Estratovolcán: perfil cóncavo, cráter truncado, borde roto, barrancos suaves."""
    rng = random.Random(seed)
    ph = rng.uniform(0.0, 2.0 * math.pi)
    tr, hr, rb = [], [], []
    for j in range(nseg):
        th = 2.0 * math.pi * j / nseg
        tr.append(rim0 * (1.0 + 0.18 * math.sin(3 * th + ph) + 0.08 * math.sin(7 * th + ph * 0.3)))
        hr.append(H * (1.0 + 0.03 * math.cos(2 * th + ph * 0.7) + 0.015 * math.sin(5 * th + ph * 1.9)))
        rb.append(R * (1.0 + 0.07 * math.sin(5 * th + ph * 1.3) + 0.03 * math.sin(9 * th + ph)))
    for _ in range(3):
        c = rng.randrange(nseg)
        w = rng.randint(2, 4)
        for kk in range(-w, w + 1):
            hr[(c + kk) % nseg] *= 0.91
    depth = 0.16 * H
    rings = [("c", 0.35), ("c", 0.7), ("c", 1.0)] + [
        ("o", u) for u in (0.08, 0.18, 0.3, 0.44, 0.6, 0.76, 0.9, 1.0)]

    def gul(j):
        th = 2.0 * math.pi * j / nseg
        return max(0.0, math.cos(ngul * th + ph)) ** 2

    verts = [(0.0, 0.0, sum(hr) / nseg - depth)]
    for kind, v in rings:
        for j in range(nseg):
            th = 2.0 * math.pi * j / nseg
            if kind == "c":
                r = tr[j] * rb[j] * v
                h = hr[j] - depth * (1.0 - v * v)
            else:
                r = (tr[j] + (1.0 - tr[j]) * v) * rb[j]
                h = hr[j] * (1.0 - v) ** p * (1.0 - 0.08 * gul(j) * v)
            verts.append((r * math.cos(th), r * math.sin(th), h))

    def vid(k, j):
        return 1 + k * nseg + (j % nseg)

    faces = [(0, vid(0, j), vid(0, j + 1)) for j in range(nseg)]
    for k in range(len(rings) - 1):
        for j in range(nseg):
            # orden invertido respecto al original: normal hacia fuera (antes apuntaba dentro)
            faces.append((vid(k, j), vid(k + 1, j), vid(k + 1, j + 1), vid(k, j + 1)))
    # tapa inferior cerrada (centro en z=0, anillo base); normal hacia abajo
    cidx = len(verts)
    verts.append((0.0, 0.0, 0.0))
    last = len(rings) - 1
    faces += [(vid(last, j), cidx, vid(last, j + 1)) for j in range(nseg)]
    ob = mesh_obj(name, verts, faces, coll, mat)
    ob.location = (x, y, -4.0)
    return ob


def build_mesa(name, az, dist, H, R, seed, coll, mat):
    """Mesa = tronco de cono con anillos base/cima y tapas: malla cerrada y manifold."""
    rng = random.Random(seed)
    x, y = dir_from_az(az, dist)
    n = 9
    bot, top = [], []
    for j in range(n):
        th = 2.0 * math.pi * j / n
        rr = R * rng.uniform(0.9, 1.1)
        bot.append((x + rr * math.cos(th), y + rr * math.sin(th), -4.0 + rng.uniform(-2, 0)))
        rt = R * 0.82 * rng.uniform(0.95, 1.05)
        top.append((x + rt * math.cos(th), y + rt * math.sin(th), H + rng.uniform(-3, 0)))
    cb = (x, y, -4.0)
    ct = (x, y, H)
    verts = bot + top + [cb, ct]
    faces = []
    for j in range(n):
        k = (j + 1) % n
        faces.append((j, k, n + k, n + j))                 # pared (normal hacia fuera)
        faces.append((j, 2 * n, k))                        # tapa inferior (abajo)
        faces.append((n + j, n + k, 2 * n + 1))            # tapa superior (arriba)
    return mesh_obj(name, verts, faces, coll, mat)


def tier_pts(x, y, r, z, n, rng):
    return [(x + r * rng.uniform(0.9, 1.1) * math.cos(2 * math.pi * j / n),
             y + r * rng.uniform(0.9, 1.1) * math.sin(2 * math.pi * j / n), z) for j in range(n)]


def build_buttes(coll_, mat):
    """14 buttes escalonados (1-2 niveles) a ambos lados del cañón, entre y=700 y 5000."""
    rng = random.Random(SEED + 7)
    parts_a, parts_b = [], []
    placed = []
    side = 1
    tries = 0
    while len(placed) < 14 and tries < 4000:
        tries += 1
        y = rng.uniform(700.0, 5000.0)
        sd = "R" if side > 0 else "L"
        R = rng.uniform(30.0, 150.0)
        x = cx_of(y) + side * (hT_max_range(sd, y, R + 20.0) + R + rng.uniform(80.0, 400.0))
        if abs(x) > 8000.0:
            side = -side
            continue
        if any(math.hypot(x - px, y - py) < (R + pr + 40.0) for px, py, pr in placed):
            continue
        ok = True
        for vname, az, dist, H, Rv, *_ in VOLCANOES:
            vx, vy = dir_from_az(az, dist)
            if math.hypot(x - vx, y - vy) < Rv + R + 200.0:
                ok = False
        if not ok:
            continue
        h1 = rng.uniform(15.0, 60.0)
        two = rng.random() < 0.5
        pts = tier_pts(x, y, R, -6.0, 8, rng) + tier_pts(x, y, R * 0.85, h1, 8, rng)
        g = hull_geo(pts)
        if two:
            pts2 = tier_pts(x, y, R * 0.6, h1 - 3.0, 7, rng) + tier_pts(x, y, R * 0.45, h1 + rng.uniform(10.0, 30.0), 6, rng)
            g = join_geo([g, hull_geo(pts2)])
        (parts_a if len(placed) % 2 == 0 else parts_b).append(g)
        placed.append((x, y, R))
        side = -side
    va, fa = join_geo(parts_a)
    vb, fb = join_geo(parts_b)
    mesh_obj("BLK_Buttes_A", va, fa, coll_, mat)
    mesh_obj("BLK_Buttes_B", vb, fb, coll_, mat)
    return len(placed)


def build_spires(coll, mat):
    rng = random.Random(SEED + 8)
    obs = []
    for n, y in enumerate((900.0, 1600.0, 2300.0), start=1):
        side = "R" if n % 2 else "L"
        sgn = 1.0 if side == "R" else -1.0
        H = rng.uniform(60.0, 110.0)
        x = cx_of(y) + sgn * (hT_max_range(side, y, 30.0) + 40.0)
        pts = tier_pts(x, y, 14.0, -6.0, 6, rng) + tier_pts(x, y, 8.0, 0.6 * H, 6, rng) + [(x, y, H)]
        v, f = hull_geo(pts)
        obs.append(mesh_obj(f"BLK_Spire_{n:02d}", v, f, coll, mat))
    return obs


def build_satellites(coll, mat):
    rng = random.Random(SEED + 9)
    obs = []
    tries = 0
    while len(obs) < 5 and tries < 3000:
        tries += 1
        y = rng.uniform(1500.0, 6000.0)
        side = rng.choice([-1.0, 1.0])
        H = rng.uniform(40.0, 150.0)
        R = min(300.0, 2.5 * H)
        sd = "R" if side > 0 else "L"
        x = cx_of(y) + side * (hT_max_range(sd, y, R + 20.0) + R + rng.uniform(100.0, 1500.0))
        if any(math.hypot(x - dir_from_az(az, dist)[0], y - dir_from_az(az, dist)[1]) < Rv + R + 150.0
               for _, az, dist, _, Rv, *_ in VOLCANOES):
            continue
        obs.append(build_volcano(f"BLK_Satellite_{len(obs) + 1:02d}", x, y, H, R, 1.9, 28, 3, 0.3,
                                 SEED + 100 + tries, coll, mat))
    return obs


# ---------------- Estrella, luces, cámara ----------------
def build_star(coll, mat):
    verts, faces = uv_sphere_geo(0.0, 0.0, 0.0, STAR_R, STAR_SEGMENTS, STAR_SEGMENTS // 2)
    ob = mesh_obj("STAR_Gliese163", verts, faces, coll, mat, smooth=True)
    sx, sy = dir_from_az(STAR_AZ_DEG, STAR_D)
    ob.location = (sx, sy, CAM_Z)   # misma altura que la cámara (elevación 0)
    ob.visible_shadow = False
    ob.visible_diffuse = False
    return ob


def sun_dir_from_star():
    a = math.radians(STAR_AZ_DEG)
    e = math.radians(SUN_EL_DEG)
    return Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


# ---------------- Render ----------------
def setup_render(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.render.resolution_x, scene.render.resolution_y = RES
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False


def render_to(scene, path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDER OK:", path)


# ---------------- Autocomprobación ----------------
def edge_stats(ob):
    """(aristas abiertas, aristas no-manifold) de la malla."""
    cnt = {}
    for p in ob.data.polygons:
        for e in p.edge_keys:
            cnt[e] = cnt.get(e, 0) + 1
    return sum(1 for c in cnt.values() if c == 1), sum(1 for c in cnt.values() if c > 2)


def backface_counts(scene, cam, nx=160, ny=90):
    """Rayos de cámara (malla 160x90) que golpean la cara trasera de un BLK_*."""
    dg = bpy.context.evaluated_depsgraph_get()
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    counts = {}
    for j in range(ny):
        for i in range(nx):
            lx = x0 + (x1 - x0) * (i + 0.5) / nx
            ly = y1 - (y1 - y0) * (j + 0.5) / ny
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = scene.ray_cast(dg, cam.location, d)
            if hit[0] and hit[4] is not None and hit[4].name.startswith("BLK_"):
                if hit[2].dot(d) > 0.0:
                    counts[hit[4].name] = counts.get(hit[4].name, 0) + 1
    return counts


def self_check(scene, cam, star, star_mat, volcanoes, human, cams, terr, main_png, lava):
    assert cams is not None and terr is not None, "faltan colecciones"
    need4 = {"CAM_Main", "STAR_Gliese163", "KEY_Gliese163", "FILL_Sky",
             "GUIDE_Bounce_01", "GUIDE_Bounce_02", "GUIDE_Bounce_03", "GUIDE_Bounce_04"}
    names4 = {o.name for o in cams.objects}
    assert need4 <= names4, f"04 incompleta: {need4 - names4}"
    need1 = {"BLK_Canyon", "GUIDE_LavaPath", "BLK_Foreground_Ledge", "BLK_Ledge_Boulders",
             "BLK_Foreground_Crag", "BLK_Volcano_Hero", "BLK_Volcano_Left", "BLK_Volcano_Far",
             "BLK_Cinder_Right", "BLK_Buttes_A", "BLK_Buttes_B", "BLK_Spire_01", "BLK_Spire_02",
             "BLK_Spire_03", "BLK_Mesa_01", "BLK_Mesa_02", "BLK_Mesa_03", "BLK_Mesa_04",
             "BLK_Ground_Far", "GUIDE_Human_1m80"}
    names1 = {o.name for o in terr.objects}
    assert need1 <= names1, f"01 incompleta: {need1 - names1}"
    assert abs(cam.data.lens - CAM_LENS) < 1e-6, "lente != 35"
    assert scene.camera == cam, "cámara no activa"
    assert abs(cam.location.z - CAM_Z) < 1e-6 and abs(star.location.z - CAM_Z) < 1e-6

    dist = (star.location - cam.location).length
    r_mesh = max(star.dimensions) / 2.0
    diam_deg = 2.0 * math.degrees(math.asin(r_mesh / dist))
    assert abs(diam_deg - 24.0) <= 0.1, f"diámetro {diam_deg}"

    ctr = world_to_camera_view(scene, cam, star.location)
    assert 0.0 < ctr.x < 1.0 and 0.0 < ctr.y < 1.0 and ctr.z > 0, "centro de la estrella fuera"
    up = cam.matrix_world.to_3x3() @ Vector((0.0, 1.0, 0.0))
    s_top = world_to_camera_view(scene, cam, star.location + up * r_mesh)
    assert s_top.y < 1.0, "borde superior de la estrella fuera del encuadre"

    # colores de la estrella: rampa en el nodo y píxeles renderizados (parche arriba del centro)
    ramp = [n for n in star_mat.node_tree.nodes if n.bl_idname == "ShaderNodeValToRGB"][0]
    pos = {round(e.position, 2): tuple(round(c, 3) for c in e.color[:3]) for e in ramp.color_ramp.elements}
    assert pos[0.0] == tuple(round(c, 3) for c in hex_lin(STAR_CENTRE_HEX)[:3]), "pos 0 != E64A19"
    assert pos[1.0] == tuple(round(c, 3) for c in hex_lin(STAR_LIMB_HEX)[:3]), "pos 1 != A81919"
    up = cam.matrix_world.to_3x3() @ Vector((0.0, 1.0, 0.0))
    img = bpy.data.images.load(main_png, check_existing=False)
    W, H = img.size
    px = img.pixels[:]

    def patch_srgb(p3, rad=3):
        pr = world_to_camera_view(scene, cam, p3)
        ix, iy = int(pr.x * W), int(pr.y * H)
        acc = [0.0, 0.0, 0.0]
        n = 0
        for dy in range(-rad, rad + 1):
            for dx in range(-rad, rad + 1):
                i = ((iy + dy) * W + (ix + dx)) * 4
                for c in range(3):
                    acc[c] += px[i + c]
                n += 1
        return [round(255.0 * a / n, 1) for a in acc]

    c_srgb = patch_srgb(star.location + up * 0.45 * r_mesh)
    l_srgb = patch_srgb(star.location + up * 0.93 * r_mesh)
    bpy.data.images.remove(img)
    print("STAR sRGB patch 0.45R:", c_srgb, " patch 0.93R:", l_srgb)
    assert sum(c_srgb) / 3 > sum(l_srgb) / 3, f"centro {c_srgb} no más brillante que limbo {l_srgb}"
    c_rgb, l_rgb = c_srgb, l_srgb

    dg = bpy.context.evaluated_depsgraph_get()
    vol_report = {}
    for ob in volcanoes:
        wv = [ob.matrix_world @ v.co for v in ob.data.vertices]
        zmax = max(p.z for p in wv)
        cands = [p for p in wv if p.z >= 0.95 * zmax]
        vis = []
        for p in cands:
            pr = world_to_camera_view(scene, cam, p)
            if not (0.0 < pr.x < 1.0 and 0.0 < pr.y < 1.0 and pr.z > 0):
                continue
            d = p - cam.location
            if not scene.ray_cast(dg, cam.location, d.normalized(), distance=d.length - 1.0)[0]:
                vis.append(p)
        assert vis, f"{ob.name}: ningún punto de la cima visible en el encuadre"
        vol_report[ob.name] = {"summit_z": round(zmax, 1), "rim_pts": len(cands), "rim_visible": len(vis)}

    # río visible desde la cámara entre y=1500 y 4500
    vis_n, tot = 0, 0
    for y in range(1500, 4501, 100):
        p = Vector((cx_of(y), float(y), FLOOR_Z * k_of(y) + 1.0))
        tot += 1
        d = p - cam.location
        hit = scene.ray_cast(dg, cam.location, d.normalized(), distance=d.length - 2.0)
        if not hit[0]:
            vis_n += 1


    # footprints de buttes/torres/satélites fuera del borde del cañón
    checked = 0
    for ob in terr.objects:
        if not (ob.name.startswith("BLK_Buttes") or ob.name.startswith("BLK_Spire")
                or ob.name.startswith("BLK_Satellite")):
            continue
        for v in ob.data.vertices:
            w = ob.matrix_world @ v.co
            if 150.0 <= w.y <= 5000.0:
                dx = w.x - cx_of(w.y)
                lim = hT_side("R" if dx > 0 else "L", w.y)
                assert abs(dx) > lim - 1e-3, f"{ob.name} dentro del borde del cañón en y={w.y:.0f} dx={dx:.1f} lim={lim:.1f}"
                checked += 1

    # A: base de volcanes/satélites fuera del borde del cañón
    base_report = {}
    for ob in terr.objects:
        if not (ob.name.startswith("BLK_Volcano") or ob.name.startswith("BLK_Satellite")):
            continue
        ring = [ob.matrix_world @ v.co for v in ob.data.vertices]
        zb = min(p.z for p in ring)
        base = [p for p in ring if abs(p.z - zb) < 1e-3]
        worst = None
        for w in base:
            if 150.0 <= w.y <= 15000.0:
                dx = w.x - cx_of(w.y)
                lim = hT_side("R" if dx > 0 else "L", w.y)
                assert abs(dx) > lim, f"{ob.name} base dentro del cañón en y={w.y:.0f} dx={dx:.1f} lim={lim:.1f}"
                worst = min(abs(dx) - lim, worst) if worst is not None else abs(dx) - lim
        base_report[ob.name] = {"base_pts": len(base), "min_clear_m": round(worst, 1) if worst is not None else None}
    # B: crag apoyado en el suelo del cañón
    crag_zmin = min((terr.objects["BLK_Foreground_Crag"].matrix_world @ v.co).z
                    for v in terr.objects["BLK_Foreground_Crag"].data.vertices)
    assert crag_zmin <= BASE_Z + 1e-3, f"crag z min {crag_zmin:.1f}"
    # C: caras traseras en BLK_* (rayos 160x90)
    back = backface_counts(scene, cam)
    assert sum(back.values()) == 0, f"caras traseras: {back}"
    # F: bloques watertight y sin cortar el borde inferior
    bo = terr.objects["BLK_Ledge_Boulders"]
    b_open, b_nm = edge_stats(bo)
    assert b_open == 0 and b_nm == 0, f"bloques abiertos={b_open} nm={b_nm}"
    # G: mesas cerradas y lava hasta y~6800
    mesa_stats = {}
    for ob in terr.objects:
        if ob.name.startswith("BLK_Mesa"):
            o, nm = edge_stats(ob)
            mesa_stats[ob.name] = {"open": o, "nonmanifold": nm}
            assert o == 0 and nm == 0, f"{ob.name} abierta={o} nm={nm}"
    lava_ymax = max((lava.matrix_world @ v.co).y for v in lava.data.vertices)
    assert lava_ymax >= 6799.0, f"lava termina en y={lava_ymax:.0f}"
    assert abs(human.dimensions.z - 1.8) < 1e-3, f"humano z={human.dimensions.z}"
    assert abs(human.location.z - LEDGE_TOP) < 1.0, "humano no sobre la repisa"
    return {
        "volcano_base_clear": base_report,
        "crag_z_min": round(crag_zmin, 1),
        "backfaces_160x90": back,
        "boulders": dict(BOULDER_STATS, open_edges=b_open, nonmanifold=b_nm),
        "mesas": mesa_stats,
        "lava_y_max": round(lava_ymax, 1),
        "collections": {"04_SKY_LIGHTING_CAM": sorted(names4), "01_TERRAIN_BASALT": sorted(names1)},
        "lens_mm": cam.data.lens,
        "cam_z": cam.location.z,
        "star": {"distance_m": round(dist, 1), "apparent_diam_deg": round(diam_deg, 3),
                 "centre_proj": [round(ctr.x, 3), round(ctr.y, 3)],
                 "top_edge_proj_y": round(s_top.y, 3),
                 "centre_px_rgb": c_rgb, "limb_px_rgb": l_rgb,
                 "shadow_off": not star.visible_shadow, "diffuse_off": not star.visible_diffuse},
        "volcanoes": vol_report,
        "river_visible_1500_4500": f"{vis_n}/{tot}",
        "butte_spire_satellite_rim_pts_checked": checked,
        "human": {"dims": [round(v, 3) for v in human.dimensions], "z": round(human.location.z, 2),
                  "hide_render": human.hide_render},
    }


# ---------------- Main ----------------
def main():
    global SAMPLES
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--samples", type=int, default=16)
    args, _ = ap.parse_known_args()
    SAMPLES = args.samples
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)
    random.seed(SEED)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_render(scene)

    coll_cam = new_coll("04_SKY_LIGHTING_CAM")
    coll_ter = new_coll("01_TERRAIN_BASALT")

    cam_data = bpy.data.cameras.new("CAM_Main")
    cam_data.lens = CAM_LENS
    cam_data.sensor_width = CAM_SENSOR_W
    cam_data.clip_end = CAM_CLIP_END
    cam = bpy.data.objects.new("CAM_Main", cam_data)
    cam.location = CAM_POS
    cam.rotation_euler = (math.radians(90.0 + CAM_PITCH_DEG), 0.0, 0.0)
    coll_cam.objects.link(cam)
    scene.camera = cam

    star_mat = make_star_mat()
    star = build_star(coll_cam, star_mat)

    sun_data = bpy.data.lights.new("KEY_Gliese163", "SUN")
    sun_data.color = hex_lin(SUN_COL_HEX)[:3]
    sun_data.energy = SUN_ENERGY
    sun_data.angle = math.radians(SUN_ANGLE_DEG)
    sun = bpy.data.objects.new("KEY_Gliese163", sun_data)
    coll_cam.objects.link(sun)
    point_rot(sun, sun_dir_from_star())

    fill_data = bpy.data.lights.new("FILL_Sky", "SUN")
    fill_data.color = hex_lin(FILL_COL_HEX)[:3]
    fill_data.energy = FILL_ENERGY
    fill_data.angle = math.radians(20.0)
    fill_data.use_shadow = False
    fill = bpy.data.objects.new("FILL_Sky", fill_data)
    coll_cam.objects.link(fill)
    point_rot(fill, Vector((0.0, -0.45, 0.9)))  # desde detrás-arriba de la cámara

    for n, y in enumerate(BOUNCE_Y, start=1):
        bd = bpy.data.lights.new(f"GUIDE_Bounce_{n:02d}", "AREA")
        bd.color = hex_lin(BOUNCE_COL_HEX)[:3]
        bd.energy = BOUNCE_ENERGY
        bd.shape = "SQUARE"
        bd.size = BOUNCE_SIZE
        bo = bpy.data.objects.new(bd.name, bd)
        bo.location = (cx_of(y), y, -100.0)   # sobre el río, apunta abajo y a las paredes
        coll_cam.objects.link(bo)

    scene.world = make_world_gliese()

    clay = make_clay_basalt()
    lava_mat = make_emit_mat("M_GUIDE_Lava", LAVA_HEX, 1.5)
    human_mat = make_flat_mat("M_GUIDE_Human", "#B8B8B8", 0.7)

    fg = make_flat_mat("M_BLOCKOUT_Foreground", FG_HEX, 0.9)   # primer plano oscuro, sin niebla

    build_canyon(coll_ter, clay)
    build_lava_path(coll_ter, lava_mat)
    ledge_ob = build_ledge(coll_ter, fg)
    build_boulders(coll_ter, fg, scene, cam, ledge_ob)
    build_crag(coll_ter, fg)

    volcanoes = []
    for name, az, dist, H, R, p, nseg, ngul, rim0, seed in VOLCANOES:
        x, y = dir_from_az(az, dist)
        volcanoes.append(build_volcano(name, x, y, H, R, p, nseg, ngul, rim0, seed, coll_ter, clay))

    build_mesa("BLK_Mesa_01", 10.0, 10500.0, 180.0, 1000.0, 51, coll_ter, clay)
    build_mesa("BLK_Mesa_02", -24.0, 11500.0, 240.0, 1300.0, 52, coll_ter, clay)
    build_mesa("BLK_Mesa_03", 33.0, 8200.0, 130.0, 800.0, 53, coll_ter, clay)
    build_mesa("BLK_Mesa_04", -36.0, 12000.0, 200.0, 1100.0, 54, coll_ter, clay)
    build_buttes(coll_ter, clay)
    build_spires(coll_ter, clay)
    build_satellites(coll_ter, clay)
    v = [(-60000.0, 15000.0, 0.0), (60000.0, 15000.0, 0.0), (60000.0, 40000.0, 0.0), (-60000.0, 40000.0, 0.0)]
    mesh_obj("BLK_Ground_Far", v, [(0, 1, 2, 3)], coll_ter, clay)

    human = mesh_obj("GUIDE_Human_1m80", [], [], coll_ter, human_mat)
    n = 12
    human_geo_v = [(0.2 * math.cos(2 * math.pi * j / n), 0.2 * math.sin(2 * math.pi * j / n), 0.0) for j in range(n)]
    human_geo_v += [(0.2 * math.cos(2 * math.pi * j / n), 0.2 * math.sin(2 * math.pi * j / n), 1.6) for j in range(n)]
    human_geo_f = [tuple(range(n)), tuple(range(n, 2 * n))]
    human_geo_f += [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
    sv, sf = uv_sphere_geo(0.0, 0.0, 1.68, 0.12, 12, 8)
    off = len(human_geo_v)
    human_geo_v += sv
    human_geo_f += [tuple(q + off for q in f) for f in sf]
    human.data.clear_geometry()
    human.data.from_pydata(human_geo_v, [], human_geo_f)
    human.data.validate()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    hit, loc, *_ = scene.ray_cast(dg, Vector((6.0, 22.0, 300.0)), Vector((0.0, 0.0, -1.0)))
    human.location = (6.0, 22.0, loc.z if hit else LEDGE_TOP)
    human.hide_render = True

    lava_obj = bpy.data.objects["GUIDE_LavaPath"]

    # --- Render principal
    main_png = os.path.join(out, "f1_main.png")
    print("RENDER principal ...")
    render_to(scene, main_png)

    # --- Render de forma: luz blanca desde atrás-izquierda, mundo gris, humano visible
    saved = dict(rot=tuple(sun.rotation_euler), col=tuple(sun_data.color), en=sun_data.energy,
                 world=scene.world)
    world_clay = make_world_clay()
    sun_data.color = (1.0, 1.0, 1.0)
    sun_data.energy = 10.0
    point_rot(sun, Vector((-0.6, -0.8, 0.8)))
    scene.world = world_clay
    human.hide_render = False
    print("RENDER clay ...")
    render_to(scene, os.path.join(out, "f1_clay.png"))
    sun.rotation_euler = saved["rot"]
    sun_data.color = saved["col"]
    sun_data.energy = saved["en"]
    scene.world = saved["world"]
    human.hide_render = True

    # --- Vista 3/4 aérea en perspectiva desde detrás de la cámara (y -500..9500)
    tmp_cam_data = bpy.data.cameras.new("TMP_Aerial_Cam")
    tmp_cam_data.lens = 24.0
    tmp_cam_data.clip_end = CAM_CLIP_END
    tmp_cam = bpy.data.objects.new("TMP_Aerial_Cam", tmp_cam_data)
    tmp_cam.location = (0.0, -2500.0, 6000.0)
    aim = Vector((0.0, 3500.0, 0.0))
    tmp_cam.rotation_euler = (aim - tmp_cam.location).normalized().to_track_quat("-Z", "Y").to_euler()
    coll_cam.objects.link(tmp_cam)
    mk_verts, mk_faces = uv_sphere_geo(0.0, 0.0, 0.0, 120.0, 16, 8)
    marker = mesh_obj("TMP_CamMarker", mk_verts, mk_faces, coll_cam,
                      make_emit_mat("TMP_MarkerMat", "#FFFFFF", 3.0))
    marker.location = CAM_POS
    scene.camera = tmp_cam
    scene.world = world_clay
    sun_data.color = (1.0, 1.0, 1.0)
    sun_data.energy = 10.0
    point_rot(sun, Vector((-0.6, -0.8, 0.8)))
    print("RENDER aerial ...")
    render_to(scene, os.path.join(out, "f1_top.png"))
    mk_me = marker.data
    mk_mat = mk_me.materials[0]
    bpy.data.objects.remove(marker, do_unlink=True)
    bpy.data.meshes.remove(mk_me)
    bpy.data.materials.remove(mk_mat)
    bpy.data.objects.remove(tmp_cam, do_unlink=True)
    bpy.data.cameras.remove(tmp_cam_data)
    bpy.data.worlds.remove(world_clay)
    scene.camera = cam
    scene.world = saved["world"]
    sun.rotation_euler = saved["rot"]
    sun_data.color = saved["col"]
    sun_data.energy = saved["en"]
    human.hide_render = True

    bpy.context.preferences.filepaths.save_version = 0
    blend_path = os.path.join(out, "gliese_163b_fase1_v001.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("BLEND:", blend_path)

    report = self_check(scene, cam, star, star_mat, volcanoes, human,
                        bpy.data.collections.get("04_SKY_LIGHTING_CAM"),
                        bpy.data.collections.get("01_TERRAIN_BASALT"), main_png, lava_obj)
    print("SELF_CHECK_JSON " + json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
