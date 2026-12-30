"""Gliese 163b - Fase 2: relieve continuo de alta resolución, materiales PBR y escaneos reales (bpy 5.0.1).

Uso: python fase2_terreno_pbr.py --in <fase1.blend> --tex <carpeta texturas> --ph <carpeta ph> --out <dir>
     --samples N [--nth 2000 --nr 1300] [--no-render] [--quick] [--tune-fill] [--only main,clay,fg,canyon]

Sustituye todos los BLK_* de fase 1 por TER_Relief: rejilla polar centrada en la cámara (azimut ±34 grados,
radio geométrico 3 a 14500 m), altura(x, y) vectorizada (base del cañón, volcanes, mesas, agujas, repisa y
meseta). Volcanes: cráter de boca estrecha con 5-8 dientes de cumbre de altura distinta, perfil cóncavo y
barrancos rotos por ruido. Las agujas siguen siendo prismas hexagonales reales (TER_Columns).

La pared del cañón es TER_Wall (wall_blocks) como fondo; delante, láminas mountainside (malla hero) con material
de detalle, con distancias medidas por rayos sobre TER_Wall_L/R. El peñasco izquierdo son tres piezas (CRAG_PIECES).
Las mesas llevan láminas mountainside de la misma caja. Remate, escombro y repisa: bloques LITE.

Escaneos y textura dark_rock: Poly Haven, licencia CC0 (https://polyhaven.com), descargados en la carpeta --ph:
boulder_01, namaqualand_boulder_02/03/04 y mountainside. Cada recurso es una malla con dos niveles de detalle
(HERO y LITE, reducidos con Decimate) y un M_SCAN_BASALT propio. La cáscara abierta de mountainside se cierra
con un faldón (_close_rim). Las instancias enlazan la malla de su nivel.

La cámara, la estrella, la luz KEY y el cauce del río salen de fase1_blockout_camara.py, que no se modifica; el
horizonte y el suelo lejano son geometría propia de esta fase.
Todos los renders se hacen desde el .blend guardado y vuelto a abrir.
"""
import argparse
import json
import math
import os
import random
import shutil
import subprocess
import sys

import numpy as np

import bpy
from mathutils import Euler, Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fase1_blockout_camara as f1  # noqa: E402  (constantes, perfil del cañón, estrella, cámara)

COLL_TER = "01_TERRAIN_BASALT"
COLL_CAM = "04_SKY_LIGHTING_CAM"
RIDGE_Y = 13500.0            # línea del horizonte (m)
PM = 30000.0                 # semi-anchura del horizonte y del suelo lejano (m)
R_MIN, R_MAX = 3.0, 14500.0  # radio de la rejilla polar (m), geométrico
AZ_MAX = 34.0                # semiángulo de la rejilla (grados)
# ganancia lineal sobre la textura dark_rock (media lineal ~0.012, 0.008, 0.006): basalto casi negro, frío
BASALT_GAIN = (2.5, 2.9, 3.4, 1.0)
ASH_HEX = "#333130"          # ceniza: gris casi neutro, algo más clara que el basalto
SULPHUR_HEX = "#D7B23E"
M_NAMES = ["M_CHARRED_BASALT", "M_ASH_COVERED_SCORIA", "M_GLASSY_OBSIDIAN", "M_SULFUR_BASALT_DEPOSIT"]
I_CHAR, I_ASH, I_OBS, I_SUL = 0, 1, 2, 3
FILL_ENERGY = 4.70           # relleno de cielo (SUN); valor de --tune-fill con el basalto actual (sombras 37.6/23.6/19.8)
FILL_HEX = "#C9B8AC"
FILL_DIR = (-0.5, -0.6, 0.8)
FILL_ANGLE_DEG = 35.0
TEX_FILES = {"diff": "dark_rock_diff_4k.jpg", "rough": "dark_rock_rough_4k.exr", "disp": "dark_rock_disp_4k.png"}
TARGET_RGB = ((30, 45), (20, 28), (16, 24))   # rangos de sombra (media RGB, 8 bit) en el render final
S3 = math.sqrt(3.0) / 2.0
EDGE_X = np.array([p[0] for p in f1.EDGE_PTS])
EDGE_Y = np.array([p[1] for p in f1.EDGE_PTS])
CRAG_AZ = np.array([p[0] for p in f1.CRAG_ELEV])
CRAG_E = np.array([p[1] for p in f1.CRAG_ELEV])
PROF = {}                    # perfil de cañón tabulado en y (se rellena en main)
DISP = None                  # mapa de desplazamiento dark_rock (se rellena en main)

# ---------------- Ruido vectorizado (numpy) ----------------
_PERM = np.concatenate([np.random.default_rng(7).permutation(256)] * 2).astype(np.int64)
_VAL = np.random.default_rng(8).random(256)


def _h3(ix, iy, iz):
    return _VAL[_PERM[(_PERM[(_PERM[ix & 255] + (iy & 255)) & 511] + (iz & 255)) & 511]]


def vnoise(P):
    """Ruido de valor 3D; P (N,3) en unidades de ruido -> (N,) en [0,1)."""
    I = np.floor(P).astype(np.int64)
    F = P - I
    U = F * F * (3.0 - 2.0 * F)
    c = {(i, j, k): _h3(I[:, 0] + i, I[:, 1] + j, I[:, 2] + k) for i in (0, 1) for j in (0, 1) for k in (0, 1)}

    def lerp(a, b, t):
        return a + (b - a) * t
    x00 = lerp(c[0, 0, 0], c[1, 0, 0], U[:, 0])
    x10 = lerp(c[0, 1, 0], c[1, 1, 0], U[:, 0])
    x01 = lerp(c[0, 0, 1], c[1, 0, 1], U[:, 0])
    x11 = lerp(c[0, 1, 1], c[1, 1, 1], U[:, 0])
    return lerp(lerp(x00, x10, U[:, 1]), lerp(x01, x11, U[:, 1]), U[:, 2])


def fbm(P, octaves=4):
    """Fractal de vnoise normalizado a [0,1] aprox. P ya escalado."""
    s = np.zeros(len(P))
    a, tot = 1.0, 0.0
    for _ in range(octaves):
        s += a * vnoise(P)
        tot += a
        a *= 0.5
        P = P * 2.03 + 17.1
    return s / tot


def _hash2(ix, iy, s):
    h = (ix * 374761393 + iy * 668265263 + s * 982451653) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF) / float(0x1000000)


def worley(x, y, cell, seed):
    """Voronoi jittered cuadrado (vecinos 3x3): F1, F2, id de celda 0..1 y semilla más cercana."""
    ix = np.floor(x / cell).astype(np.int64)
    iy = np.floor(y / cell).astype(np.int64)
    F1 = np.full(x.shape, 1e9)
    F2 = np.full(x.shape, 1e9)
    ID = np.zeros(x.shape)
    SX = np.zeros(x.shape)
    SY = np.zeros(x.shape)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            ci, cj = ix + di, iy + dj
            sx = (ci + _hash2(ci, cj, seed)) * cell
            sy = (cj + _hash2(ci, cj, seed + 1)) * cell
            d = np.hypot(x - sx, y - sy)
            m = d < F1
            F2 = np.where(m, F1, np.minimum(F2, d))
            F1 = np.where(m, d, F1)
            ID = np.where(m, _hash2(ci, cj, seed + 2), ID)
            SX = np.where(m, sx, SX)
            SY = np.where(m, sy, SY)
    return F1, F2, ID, SX, SY


def smoothstep(e0, e1, x):
    """Smoothstep con e0 > e1 permitido (rampa invertida)."""
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lin(a, a0, a1, z0, z1):
    return z0 + (z1 - z0) * np.clip((a - a0) / np.maximum(a1 - a0, 1e-6), 0.0, 1.0)


def smax(a, b, k):
    """Máximo suave polinómico: la unión de relieves se redondea en una franja de anchura k."""
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0.0, 1.0)
    return a * h + b * (1.0 - h) + k * h * (1.0 - h)


STEP_F = 0.0   # paso local de la malla / distancia a la cámara; lo fija build_relief


def _gate(wl, d):
    """Antialias: 0 si la longitud de onda wl es < 2 pasos de malla locales, 1 si es > 3.5 pasos."""
    st = np.maximum(d * STEP_F, 1e-9)
    return smoothstep(2.0 * st, 3.5 * st, wl)


def detail(P, wl, d, octaves, amp):
    """Ruido de valor centrado en 0; cada octava se atenúa si no se resuelve con la malla local."""
    s = np.zeros(len(P))
    a, tot, w = 1.0, 0.0, wl
    for _ in range(octaves):
        s += a * _gate(w, d) * (vnoise(P) - 0.5)
        tot += a
        a *= 0.5
        w /= 2.03
        P = P * 2.03 + 17.1
    return s / tot * amp


def ridged_gate(P, wl, d, octaves, fine_k=1.0):
    """Ridged centrado en 0 con antialias por octava; las octavas finas pesan fine_k veces su peso normal."""
    s = np.zeros(len(P))
    a, tot, w = 1.0, 0.0, wl
    for k in range(octaves):
        n = 1.0 - np.abs(2.0 * vnoise(P) - 1.0)
        s += a * _gate(w, d) * (n * n - 0.33)
        tot += a
        a *= 0.5 * (fine_k if k == 0 else 1.0)
        w /= 2.03
        P = P * 2.03 + 17.1
    return s / tot


# ---------------- Perfil del cañón y meseta (vectorizado) ----------------
def cx_v(y):
    fade = np.clip((5000.0 - y) / 1000.0, 0.0, 1.0)
    return -0.105 * y + f1.CANYON_MEANDER * np.sin(2.0 * np.pi * y / 1400.0) * fade


def k_v(y):
    return np.clip((7000.0 - y) / 2000.0, 0.0, 1.0)


def plat_v(x, y):
    """Meseta de fase 1 (f1.plat_z) en forma vectorizada."""
    a = np.clip((15000.0 - y) / 3000.0, 0.0, 1.0)
    return a * (2.5 * np.sin(x * 0.0009 + y * 0.0013) + 1.2 * np.sin(x * 0.0031 - y * 0.0021 + 1.7))


def build_profiles():
    """Semianchos del cañón (f1.side_profile) tabulados cada metro en y y suavizados 25 m:
    el salto de los escalones se interpola en y en vez de quedar como un escalón."""
    ys = np.arange(0.0, 15000.5, 1.0)
    for side in ("L", "R"):
        segs = f1.CANYON_SEGS[side]
        st = np.array([s[0] for s in segs])
        J = np.array([s[1] for s in segs])
        W = np.array([s[2] for s in segs])
        idx = np.clip(np.searchsorted(st, ys, side="right") - 1, 0, len(segs) - 1)
        j, w = J[idx], W[idx]
        s = np.where(ys <= 5000.0, 1.0, np.clip(1.0 - 0.65 * (ys - 5000.0) / 2000.0, 0.35, 1.0))
        hf = np.maximum(80.0, 110.0 + j)
        ht = np.maximum(hf + 20.0, 150.0 + j)
        hc = np.maximum(ht + 15.0, 165.0 + j)
        hl = hc + w
        hT = hl + 15.0
        rows = np.stack([hf * s, ht * s, hc * s, hl * s, hT * s])
        kern = np.ones(25) / 25.0
        rows = np.stack([np.convolve(np.pad(r, 12, mode="edge"), kern, mode="valid") for r in rows])
        PROF[side] = (ys, rows)


def canyon_geom(x, y):
    """Geometría del cañón en cada punto: eje, distancia al eje y semianchos del lado correspondiente."""
    cx = cx_v(y)
    u = x - cx
    left = u < 0.0
    L = [np.interp(y, PROF["L"][0], PROF["L"][1][i]) for i in range(5)]
    Rr = [np.interp(y, PROF["R"][0], PROF["R"][1][i]) for i in range(5)]
    hf, ht, hc, hl, hT = [np.where(left, l_, r_) for l_, r_ in zip(L, Rr)]
    return {"cx": cx, "k": k_v(y), "u": u, "a": np.abs(u), "hf": hf, "ht": ht, "hc": hc, "hl": hl, "hT": hT}


def canyon_z(x, y, g):
    """Suelo -170 m, talud, dos terrazas y taludes de f1 (escalonados por lin); meseta ±3.7 m más allá del borde."""
    a, k = g["a"], g["k"]
    fl = f1.FLOOR_Z * k
    p = plat_v(x, y)
    return np.select(
        [a <= g["hf"], a <= g["ht"], a <= g["hc"], a <= g["hl"], a <= g["hT"]],
        [fl + 0.0 * a,
         lin(a, g["hf"], g["ht"], fl, -130.0 * k),
         lin(a, g["ht"], g["hc"], -130.0 * k, -60.0 * k),
         lin(a, g["hc"], g["hl"], -60.0 * k, -55.0 * k),
         lin(a, g["hl"], g["hT"], -55.0 * k, 0.0)],
        default=p * np.clip((a - g["hT"]) / 300.0, 0.0, 1.0))


# ---------------- Peñasco izquierdo ----------------
def crag_top(az, d):
    """Cima del peñasco: sigue f1.crag_elev(az) a distancia d; cae en diagonal hacia la derecha (az > -13)."""
    e = np.interp(np.clip(az, -31.0, -13.0), CRAG_AZ, CRAG_E)
    return f1.CAM_Z + d * np.tan(np.radians(e)) - 65.0 * np.maximum(0.0, az + 13.0)


# ---------------- Volcanes, mesas, buttes, agujas ----------------
VOLC = []    # dicts con centro, altura, radio, parámetros y fase
SUMMIT_REF = {"BLK_Volcano_Hero": 934.1, "BLK_Volcano_Left": 810.2, "BLK_Volcano_Far": 641.9,
               "BLK_Cinder_Right": 348.9}   # cumbres reales del .blend de fase 1 (m)
N_MAIN = len(f1.VOLCANOES)   # los cuatro primeros son volcanes principales: objeto propio TER_Volcano_*
VOL_ST = 6.0                 # paso de la rejilla de los volcanes (m); fija la antialias de su detalle
MOUNDS = []  # mesas y buttes: centro, radio, altura, altura interior, semilla


def _volc_extras(V):
    """Dientes de cumbre (nt, alturas relativas 0-1) y radio exterior Rc: 1.25 R si su círculo no entra en el cañón."""
    ph = V["ph"]
    V["nt"] = 5 + int(ph / (2 * math.pi) * 4)
    ang = ph + 2 * math.pi * np.arange(V["nt"]) / V["nt"]
    a = vnoise(np.stack([np.cos(ang) * 2.5, np.sin(ang) * 2.5, np.full(V["nt"], ph)], -1))
    V["teeth"] = (a - a.min()) / max(float(a.max() - a.min()), 1e-6)
    t = np.linspace(0.0, 2 * np.pi, 72, endpoint=False)
    g = canyon_geom(V["x"] + 1.25 * V["R"] * np.cos(t), V["y"] + 1.25 * V["R"] * np.sin(t))
    free = bool(np.all(g["a"] >= g["hT"] + 20.0))
    V["Rc"] = (1.25 if free else 1.0) * V["R"]


def _volcano_core(x, y, V):
    """Estratovolcán: boca estrecha (0.6 del radio de cráter de fase 1) con 5-8 dientes de cumbre de altura
    distinta y muescas entre ellos, perfil cóncavo h = borde (1 - r/Rc)^1.6 / (1 - r_borde/Rc)^1.6 hasta Rc, y
    barrancos rotos por ruido de valor. Devuelve (altura absoluta, máscara de borde de cráter, t de ladera 0-1).
    Las cumbres quedan en el diente más bajo de la cota de fase 1 (SUMMIT_REF)."""
    X0, Y0, H, R, rim0, ph = V["x"], V["y"], V["H"], V["R"], V["rim0"], V["ph"]
    dx, dy = x - X0, y - Y0
    rho = np.hypot(dx, dy)
    phi = np.arctan2(dy, dx)
    cph, sph = np.cos(phi), np.sin(phi)
    jag = vnoise(np.stack([cph * 2.5, sph * 2.5, np.full_like(phi, ph)], -1))
    Rb = R * (1 + 0.07 * np.sin(5 * phi + ph * 1.3) + 0.03 * np.sin(9 * phi + ph))
    ur = 0.6 * rim0 * (1 + 0.18 * np.sin(3 * phi + ph) + 0.08 * np.sin(7 * phi + 0.3 * ph)
                       + 0.10 * np.sin(13 * phi + 1.7 * ph)) * (1 + 0.14 * (jag - 0.5))
    HT = V.get("Htop", H)
    nt, teeth = V["nt"], V["teeth"]
    crest = 2 * math.pi * np.arange(nt + 1) / nt       # ángulo de cada diente, interpolado sin escalones
    Hk = HT * (1.0 - 0.08 * np.interp((phi - ph) % (2 * math.pi), crest, np.append(teeth, teeth[0])))
    tooth = np.abs(np.cos(0.5 * nt * (phi - ph))) ** 0.5
    hr = Hk * (1.0 - 0.10 * (1.0 - tooth))             # muesca de 10 % entre dientes
    s = rho / Rb
    depth = 0.08 * H                                   # cráter poco profundo
    t_in = np.clip(s / ur, 0.0, 1.0)
    h_in = hr - depth * (1.0 - t_in ** 2)
    t_out = np.clip((s - ur) / np.maximum(1.0 - ur, 1e-3), 0.0, 1.0)
    Rc = V["Rc"]
    f_rim = np.maximum(1.0 - ur * Rb / Rc, 1e-3)
    h_out = hr * (np.clip(1.0 - rho / Rc, 0.0, 1.0) / f_rim) ** 1.6
    # barrancos rotos: ruido de valor en coordenadas de ladera, nacen bajo el borde
    w = fbm(np.stack([x / (0.35 * R), y / (0.35 * R), np.full_like(x, ph)], -1), 2)
    phi2 = phi + 0.45 * (w - 0.5)
    gn = vnoise(np.stack([np.cos(phi2) * V["ngul"] * 0.5, np.sin(phi2) * V["ngul"] * 0.5, t_out * 1.5 + ph], -1))
    gul = smoothstep(0.52, 0.75, gn) * smoothstep(0.10, 0.35, t_out)
    h_out = h_out - 0.16 * H * gul * (0.4 + 1.2 * jag) * np.sin(np.pi * t_out) * (1 - 0.4 * t_out)
    h = np.where(s <= ur, h_in, h_out)
    # crestas radiales en coordenadas de ladera, octavas finas atenuadas por resolución
    P = np.stack([np.cos(phi2) * V["ngul"] * 0.9, np.sin(phi2) * V["ngul"] * 0.9, t_out * 1.3 + ph], -1)
    wl0 = 2.0 * np.pi * np.maximum(rho, 1.0) / (V["ngul"] * 0.9)
    rid = ridged_gate(P, wl0, rho, 3)
    fade = smoothstep(Rc, 0.8 * Rc, rho)               # nada más allá de Rc: sin pared de borde
    h = h + rid * 0.07 * H * np.sin(np.pi * t_out) ** 0.7 * fade
    # detalle isótropo de 15-60 m, nulo en el borde y en el cráter
    amp = float(np.clip(0.02 * H, 6.0, 20.0))
    dg = VOL_ST / max(STEP_F, 1e-9)
    wd = smoothstep(0.15, 0.5, t_out) * fade
    h = h + wd * detail(np.stack([x / 60.0, y / 60.0, np.full_like(x, ph)], -1), 60.0, dg, 3, amp)
    rim = np.abs(s - ur) < 0.05
    return h, rim, t_out


def volcano_field(x, y, V):
    """Núcleo del volcán más afloramientos rocosos: ridged de 80 m sólo en ladera empinada, fuera del borde
    (se anula en el borde y la cumbre), y tres coladas de lava radiales desde el cráter.
    Devuelve (altura absoluta, máscara de borde de cráter para el azufre)."""
    h, rim, tf = _volcano_core(x, y, V)
    e = 3.0
    slope = (_volcano_core(x + e, y, V)[0] - _volcano_core(x - e, y, V)[0]) / (2.0 * e)
    steep = smoothstep(0.25, 0.50, np.abs(slope)) * smoothstep(0.15, 0.5, tf)
    dx, dy = x - V["x"], y - V["y"]
    dg = VOL_ST / max(STEP_F, 1e-9)
    h = h + 75.0 * ridged_gate(np.stack([x / 80.0, y / 80.0, np.full_like(x, V["ph"])], -1), 80.0, dg, 3) * steep
    tongue = np.zeros_like(x)
    for k in range(3):
        pk = V["ph"] + 2.1 * (k + 1)
        along = dx * np.cos(pk) + dy * np.sin(pk)
        perp = -dx * np.sin(pk) + dy * np.cos(pk)
        wd = 30.0 + 35.0 * ((V["ph"] * (k + 3.7)) % 1.0)          # anchura 30-65 m
        band = smoothstep(0.55 * V["R"], 0.70 * V["R"], along) * smoothstep(1.35 * V["R"], 1.10 * V["R"], along)
        tongue += 12.0 * np.exp(-(perp / wd) ** 2) * band
    tongue = tongue * smoothstep(V["Rc"], 0.8 * V["Rc"], np.hypot(dx, dy))   # coladas que se desvanecen en Rc
    return h + tongue, rim


def volcano_summit(V):
    """Cota máxima del volcano_field en un disco de 0.3 R (borde y cumbre)."""
    t = np.linspace(-0.3, 0.3, 41) * V["R"]
    X, Y = np.meshgrid(V["x"] + t, V["y"] + t)
    m = np.hypot(X - V["x"], Y - V["y"]) <= 0.3 * V["R"]
    h, _ = volcano_field(X[m], Y[m], V)
    return float(h.max())


def mound_profile(x, y, M):
    """Mesa o butte: contorno irregular (ruido en el radio), cima plana, pared empinada. Devuelve (z, s)."""
    dx, dy = x - M["x"], y - M["y"]
    rho = np.hypot(dx, dy)
    phi = np.arctan2(dy, dx)
    rnd = random.Random(M["seed"])
    a, b, c = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 50.0)
    noise = vnoise(np.stack([np.cos(phi) * 1.5, np.sin(phi) * 1.5, np.full_like(phi, c)], -1))
    rb = M["R"] * (1 + 0.07 * np.sin(3 * phi + a) + 0.04 * np.sin(7 * phi + b) + 0.10 * (noise - 0.5) * 2)
    s = rho / rb
    z1 = M["H"] * (1.0 - smoothstep(0.82, 1.0, s))
    if M["H2"] > 0.0:
        s2 = rho / (0.55 * rb)
        z1 = np.maximum(z1, M["H2"] * (1.0 - smoothstep(0.85, 1.0, s2)))
    z1 = z1 + (fbm(np.stack([x / 6.0, y / 6.0, np.full_like(x, c)], -1), 2) - 0.5) * 1.5
    return plat_v(x, y) + z1, s


def build_layout():
    """Posiciones de volcanes, satélites, mesas, buttes y agujas (las mismas de fase 1)."""
    VOLC.clear()
    MOUNDS.clear()
    for name, az, dist, H, R, _, _, ngul, rim0, seed in f1.VOLCANOES:
        x, y = f1.dir_from_az(az, dist)
        ph = random.Random(seed).uniform(0.0, 2 * math.pi)
        VOLC.append({"name": name, "x": x, "y": y, "H": H, "R": R, "rim0": rim0, "ngul": 8 + int(ph / (2 * math.pi) * 7), "ph": ph})
    for V in VOLC[:N_MAIN]:
        V["Htop"] = SUMMIT_REF[V["name"]]
    for i, (x, y, H, R, sd) in enumerate(positions_volcanoes_sat(), start=1):
        ph = random.Random(sd).uniform(0.0, 2 * math.pi)
        VOLC.append({"name": f"TER_Satellite_{i:02d}", "x": x, "y": y, "H": H, "R": R,
                     "rim0": 0.3, "ngul": 8 + int(ph / (2 * math.pi) * 7), "ph": ph})
    for V in VOLC:
        _volc_extras(V)
    mesa_specs = [("TER_Mesa_01", 10.0, 10500.0, 180.0, 1000.0, 51), ("TER_Mesa_02", -24.0, 11500.0, 240.0, 1300.0, 52),
                  ("TER_Mesa_03", 33.0, 8200.0, 130.0, 800.0, 53), ("TER_Mesa_04", -36.0, 12000.0, 200.0, 1100.0, 54)]
    for name, az, dist, H, R, seed in mesa_specs:
        x, y = f1.dir_from_az(az, dist)
        MOUNDS.append({"name": name, "x": x, "y": y, "R": R, "H": H, "H2": 0.0, "seed": seed})
    buttes, spires = positions_buttes_spires()
    for i, (x, y, R, h1, two) in enumerate(buttes):
        H = h1 + 20.0
        MOUNDS.append({"name": f"TER_Butte_{i:02d}", "x": x, "y": y, "R": R * 0.9, "H": H,
                       "H2": H + 15.0 if two else 0.0, "seed": 1000 + i})
    return spires


def positions_volcanoes_sat(rng_seed=f1.SEED + 9):
    rng = random.Random(rng_seed)
    obs = []
    tries = 0
    while len(obs) < 5 and tries < 3000:
        tries += 1
        y = rng.uniform(1500.0, 6000.0)
        side = rng.choice([-1.0, 1.0])
        H = rng.uniform(40.0, 150.0)
        R = min(300.0, 2.5 * H)
        sd = "R" if side > 0 else "L"
        x = f1.cx_of(y) + side * (hT_max(sd, y, R + 20.0) + R + rng.uniform(100.0, 1500.0))
        if any(math.hypot(x - f1.dir_from_az(az, dist)[0], y - f1.dir_from_az(az, dist)[1]) < Rv + R + 150.0
               for _, az, dist, _, Rv, *_ in f1.VOLCANOES):
            continue
        obs.append((x, y, H, R, f1.SEED + 100 + tries))
    return obs


def hT_max(side, y, half):
    return max(f1.side_profile(f1.CANYON_SEGS[side], y + half * t / 20.0)[4] for t in range(-20, 21))


def positions_buttes_spires():
    """Repite exactamente las llamadas al azar de fase 1 para colocar buttes y torres igual."""
    rng = random.Random(f1.SEED + 7)
    placed, buttes = [], []
    side = 1
    tries = 0
    while len(placed) < 14 and tries < 4000:
        tries += 1
        y = rng.uniform(700.0, 5000.0)
        sd = "R" if side > 0 else "L"
        R = rng.uniform(30.0, 150.0)
        x = f1.cx_of(y) + side * (hT_max(sd, y, R + 20.0) + R + rng.uniform(80.0, 400.0))
        if abs(x) > 8000.0:
            side = -side
            continue
        if any(math.hypot(x - px, y - py) < (R + pr + 40.0) for px, py, pr in placed):
            continue
        ok = all(math.hypot(x - f1.dir_from_az(az, dist)[0], y - f1.dir_from_az(az, dist)[1]) >= Rv + R + 200.0
                 for _, az, dist, _, Rv, *_ in f1.VOLCANOES)
        if not ok:
            continue
        h1 = rng.uniform(15.0, 60.0)
        two = rng.random() < 0.5
        f1.tier_pts(x, y, R, -6.0, 8, rng)
        f1.tier_pts(x, y, R * 0.85, h1, 8, rng)
        if two:
            f1.tier_pts(x, y, R * 0.6, h1 - 3.0, 7, rng)
            f1.tier_pts(x, y, R * 0.45, h1 + rng.uniform(10.0, 30.0), 6, rng)
        buttes.append((x, y, R, h1, two))
        placed.append((x, y, R))
        side = -side
    rng2 = random.Random(f1.SEED + 8)
    spires = []
    for n, y in enumerate((900.0, 1600.0, 2300.0), start=1):
        side = "R" if n % 2 else "L"
        sgn = 1.0 if side == "R" else -1.0
        H = rng2.uniform(60.0, 110.0)
        x = f1.cx_of(y) + sgn * (hT_max(side, y, 30.0) + 40.0)
        f1.tier_pts(x, y, 14.0, -6.0, 6, rng2)
        f1.tier_pts(x, y, 8.0, 0.6 * H, 6, rng2)
        spires.append((x, y, H))
    return buttes, spires


# ---------------- Repisa del primer plano ----------------
def edge_y(x):
    """Borde roto de la repisa: polilínea de f1 con ruido de ±0.3 m."""
    n = (vnoise(np.stack([x / 3.0, np.full_like(x, 0.3), np.full_like(x, 0.7)], -1)) - 0.5) * 0.6
    return np.interp(x, EDGE_X, EDGE_Y) + n


def disp_sample(x, y):
    """Desplazamiento real dark_rock_disp: 2.5 m por repetición, ±0.125 m."""
    H = DISP
    iu = (np.mod(x / 2.5, 1.0) * H.shape[1]).astype(np.int64) % H.shape[1]
    iv = (np.mod(y / 2.5, 1.0) * H.shape[0]).astype(np.int64) % H.shape[0]
    return (H[iv, iu] - 0.5) * 0.05


def ledge_top(x, y):
    """Placas de la repisa: dos escalas de Voronoi (celdas de 9 m; la mitad se subdivide en celdas de 2.2 m),
    inclinación de 3-8 grados en cada placa y hundimiento de 0.1-0.3 m en un 20 %; arista viva, contorno con
    mellas, grietas grandes y finas, y detalle de 2-3 cm."""
    P = np.stack([x, y, np.zeros_like(x)], -1)
    wx = x + 0.15 * (vnoise(P / 0.25) - 0.5) * 2.0    # contorno irregular: mellas de 10-40 cm
    wy = y + 0.15 * (vnoise(P / 0.25 + 3.0) - 0.5) * 2.0
    B1, B2, BID, BSX, BSY = worley(wx, wy, 9.0, 31)
    S1, S2, SID, SSX, SSY = worley(wx, wy, 2.2, 7)
    sub = BID < 0.5
    F1 = np.where(sub, S1, B1)
    F2 = np.where(sub, S2, B2)
    ID = np.where(sub, SID, BID)
    SX = np.where(sub, SSX, BSX)
    SY = np.where(sub, SSY, BSY)
    th = 2.0 * math.pi * ((ID * 53.9) % 1.0)
    tn = np.tan(np.radians(3.0 + 5.0 * ((ID * 71.3) % 1.0)))
    sink = np.where((ID * 29.1) % 1.0 < 0.2, 0.1 + 0.2 * ((ID * 13.7) % 1.0), 0.0)
    plate = f1.LEDGE_TOP - 0.25 * ID - sink + tn * np.cos(th) * (x - SX) + tn * np.sin(th) * (y - SY)
    hw = 0.10 + 0.15 * fbm(P / 2.5, 2)                # grieta grande: semiancho 0.10-0.25 m
    crack = 1.0 - smoothstep(hw - 0.03, hw + 0.03, 0.5 * (F2 - F1))
    depth = 0.3 + 0.7 * ((ID * 17.3) % 1.0)
    G1, G2, _, _, _ = worley(wx, wy, 0.9, 11)         # grieta fina en malla de 0.9 m
    fine = 1.0 - smoothstep(0.015, 0.035, 0.5 * (G2 - G1))
    return (plate - depth * crack - 0.04 * fine + disp_sample(x, y)
            + (fbm(P / 0.9, 2) - 0.5) * 0.03)


def ledge(x, y):
    """Peso de la repisa (1 = losa sobre el cañón) y su altura. Se corta en x = ±62..72 m."""
    e = edge_y(x)
    wS = (1.0 - smoothstep(62.0, 72.0, np.abs(x))) * smoothstep(e + 0.5, e - 0.5, y) * smoothstep(-50.0, -44.0, y)
    zL = np.zeros_like(x)
    idx = np.nonzero(wS > 0.0)[0]
    if idx.size:
        zL[idx] = ledge_top(x[idx], y[idx])
    return wS, zL


# ---------------- Macro: base, volcanes, mesas, talud, meseta ----------------
def _plates(x, y, cell, seed):
    """Voronoi deformado de celdas de 'cell' metros (placas de la meseta)."""
    P = np.stack([x, y, np.zeros_like(x)], -1)
    xw = x + 120.0 * (fbm(P / 500.0, 2) - 0.5)
    yw = y + 120.0 * (fbm(P / 500.0 + 5.0, 2) - 0.5)
    return worley(xw, yw, cell, seed)


def crack_depth(x, y):
    """Placas tectónicas: Voronoi de 220 m (cerca) a 550 m (lejos). Grietas de ancho max(6 m, 3 pasos locales),
    hasta 80 m, y 6-25 m de hondo. Cada placa tiene un escalón de -4 a +4 m y una inclinación de 0.5-2 grados.
    Devuelve (profundidad de grieta, altura de placa)."""
    d = np.hypot(x, y)
    step = d * STEP_F
    wf = smoothstep(800.0, 3000.0, d)
    dep = np.zeros_like(x)
    plate = np.zeros_like(x)
    for cell, seed, wt in ((220.0, 21, 1.0 - wf), (550.0, 23, wf)):
        F1, F2, ID, SX, SY = _plates(x, y, cell, seed)
        w = np.minimum(80.0, np.maximum(6.0, 3.0 * step)) * (0.8 + 0.4 * ID)
        crack = 1.0 - smoothstep(0.5 * w - 0.7, 0.5 * w + 0.7, 0.5 * (F2 - F1))
        dep += wt * (6.0 + 19.0 * ((ID * 31.7) % 1.0)) * crack
        th = np.radians(0.5 + 1.5 * ((ID * 5.3) % 1.0))
        ang = 2.0 * np.pi * ((ID * 7.7) % 1.0)
        tilt = np.tan(th) * ((x - SX) * np.cos(ang) + (y - SY) * np.sin(ang))
        plate += wt * (8.0 * ((ID * 9.1) % 1.0 - 0.5) + tilt)
    return dep, plate


def macro(x, y):
    """Altura macro (sin columnas ni ruido fino) y zona: 0 ninguna, 6 borde de cráter, 7 meseta.
    No incluye los volcanes principales (van en su propio objeto, ver volcano_geo)."""
    g = canyon_geom(x, y)
    z = canyon_z(x, y, g)
    zone = np.zeros(x.shape, np.int8)
    pw = smoothstep(g["hT"] + 80.0, g["hT"] + 300.0, g["a"])
    idx = np.nonzero(pw > 0.0)[0]
    if idx.size:
        xi, yi = x[idx], y[idx]
        d = np.hypot(xi, yi)
        dep, pl = crack_depth(xi, yi)
        und = detail(np.stack([xi / 110.0, yi / 110.0, np.full_like(xi, 0.7)], -1), 110.0, d, 3, 2.5)
        debris = 0.8 * ridged_gate(np.stack([xi / 9.0, yi / 9.0, np.full_like(xi, 0.9)], -1), 9.0, d, 2)
        z[idx] += pw[idx] * (pl - dep + und + debris)
    zone[pw > 0.5] = 7
    for V in VOLC[N_MAIN:]:
        idx = np.nonzero((x - V["x"]) ** 2 + (y - V["y"]) ** 2 < (1.3 * V["R"]) ** 2)[0]
        if idx.size == 0:
            continue
        hv, rim = volcano_field(x[idx], y[idx], V)
        z[idx] = smax(z[idx], hv, 25.0)
        zone[idx[rim]] = 6
    for M in MOUNDS:
        idx = np.nonzero((x - M["x"]) ** 2 + (y - M["y"]) ** 2 < (1.3 * M["R"]) ** 2)[0]
        if idx.size == 0:
            continue
        mz, _ = mound_profile(x[idx], y[idx], M)
        z[idx] = smax(z[idx], mz, 6.0)
    return z, zone


# ---------------- Columnas hexagonales reales (TER_Columns) ----------------
COL_DROP = 5.0                    # rebaje del relieve bajo las columnas (m) para que los prismas asomen
COL_BASE = 10.0                   # base de cada prisma: 10 m bajo el suelo
COL_ROT = math.radians(3.0)       # giro común del retículo (dentro de ±6 grados)
HEX_TH = np.arange(6) * (math.pi / 3.0) + COL_ROT
CL_NONE, CL_CRAG, CL_WALL, CL_MOUND, CL_SPIRE = 0, 1, 2, 3, 4


def cliff_code(x, y):
    """Zona de acantilado por punto: 1 peñasco, 2 pared de cañón (hasta 5 km), 3 borde de mesa o butte,
    4 aguja. Ahí se rebaja el relieve y se generan los prismas."""
    code = np.zeros(x.shape, np.int8)
    idx = np.nonzero((y > 140.0) & (y < 5000.0))[0]
    if idx.size:
        xs, ys = x[idx], y[idx]
        g = canyon_geom(xs, ys)
        wall = (g["a"] >= g["hf"] - 1.0) & (g["a"] <= g["hT"] + 1.0)
        code[idx[wall]] = CL_WALL
    d = np.hypot(x, y)
    az = np.degrees(np.arctan2(x, y))
    cand = np.nonzero((d > 22.0) & (d < 140.0) & (az > -33.0) & (az < -6.0) & (y > edge_y(x) + 3.0))[0]
    if cand.size:
        gz = canyon_z(x[cand], y[cand], canyon_geom(x[cand], y[cand]))
        code[cand[crag_top(az[cand], d[cand]) > gz + 2.0]] = CL_CRAG
    for M in MOUNDS:
        idx = np.nonzero((x - M["x"]) ** 2 + (y - M["y"]) ** 2 < (1.3 * M["R"]) ** 2)[0]
        if idx.size:
            _, s = mound_profile(x[idx], y[idx], M)
            code[idx[(s >= 0.80) & (s <= 0.80 + 33.0 / M["R"])]] = CL_MOUND
    for sx, sy, _ in SPIRES:
        idx = np.nonzero((x - sx) ** 2 + (y - sy) ** 2 < 6.5 ** 2)[0]
        code[idx] = CL_SPIRE
    return code


def _lattice(x0, x1, y0, y1, pitch, seed):
    """Centros de un retículo hexagonal global de paso pitch (girado COL_ROT) dentro de la caja.
    El jitter (<= 0.12 pitch) depende del índice de celda, así que cajas contiguas no dejan huecos ni solapes."""
    c, s = math.cos(COL_ROT), math.sin(COL_ROT)
    uv = np.array([(c * px + s * py, -s * px + c * py) for px, py in ((x0, y0), (x1, y0), (x0, y1), (x1, y1))])
    u0, v0 = uv.min(0)
    u1, v1 = uv.max(0)
    j0 = int(math.floor(v0 / (pitch * S3))) - 1
    j1 = int(math.ceil(v1 / (pitch * S3))) + 1
    jm = max(abs(j0), abs(j1))
    i0 = int(math.floor(u0 / pitch - 0.5 * jm)) - 1
    i1 = int(math.ceil(u1 / pitch + 0.5 * jm)) + 1
    I, J = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1), indexing="ij")
    I, J = I.ravel(), J.ravel()
    u = pitch * (I + 0.5 * J) + 0.12 * pitch * (2.0 * _hash2(I, J, seed) - 1.0)
    v = pitch * S3 * J + 0.12 * pitch * (2.0 * _hash2(I, J, seed + 1) - 1.0)
    X = c * u - s * v
    Y = s * u + c * v
    k = (X >= x0) & (X <= x1) & (Y >= y0) & (Y <= y1)
    return X[k], Y[k]


def _prism(cx, cy, R, zb, zt, nj, broken, rng):
    """Prisma hexagonal: juntas horizontales (anillo con ranura, radio +-4 %, giro leve), cima biselada
    o rota a media altura. Devuelve (vértices, cuadriláteros de paneles, triángulos de tapas), índices locales."""
    rings = [(zb, np.ones(6), np.zeros(6))]
    for f in np.sort(rng.uniform(0.12, 0.9, nj)):
        zj = zb + f * (zt - zb)
        dr = 1.0 + 0.04 * (2.0 * rng.random() - 1.0)
        tw = np.full(6, math.radians(2.0 * (2.0 * rng.random() - 1.0)))
        rings.append((zj - 0.05, np.full(6, 0.965 * dr), tw))     # ranura de junta
        rings.append((zj + 0.05, np.full(6, dr), tw))
    if broken:
        rings.append((zt, np.array([1.0, 0.55, 0.85, 0.5, 0.95, 0.7]), np.zeros(6)))
    else:
        rings.append((zt - 0.12, np.ones(6), np.zeros(6)))        # bisel de 12 cm
        rings.append((zt, np.full(6, 0.94), np.zeros(6)))
    rows = []
    for z, sc, tw in rings:
        a = HEX_TH + tw
        rows.append(np.stack([cx + R * sc * np.cos(a), cy + R * sc * np.sin(a), np.full(6, z)], -1))
    nr = len(rings)
    V = np.concatenate(rows + [np.array([[cx, cy, zb], [cx, cy, zt]])])
    cb, ct = 6 * nr, 6 * nr + 1
    k = np.arange(6)
    kn = (k + 1) % 6
    Q = np.concatenate([np.stack([6 * r + k, 6 * r + kn, 6 * (r + 1) + kn, 6 * (r + 1) + k], -1) for r in range(nr - 1)])
    Tb = np.stack([np.full(6, cb), kn, k], -1)                    # tapa inferior, normal hacia abajo
    Tt = np.stack([np.full(6, ct), 6 * (nr - 1) + k, 6 * (nr - 1) + kn], -1)   # tapa superior
    return V, Q, np.concatenate([Tb, Tt])


def _hex_cells(sgn, d, ylo, yhi):
    """Panal hexagonal de paso d (lado de hexágono d). Centros (i - j) % 3 == 0 del retículo triangular; los
    vértices son puntos del retículo compartidos por las celdas vecinas y se desplazan con un hash de su id
    global (hasta 0.22 d), así las aristas coinciden exactamente. Devuelve centros, vértices (n, 6, 2) e ids."""
    s3 = math.sqrt(3.0)
    C, IDS = [], []
    for j in range(int(math.floor(ylo / (0.5 * s3 * d))) - 2, int(math.ceil(yhi / (0.5 * s3 * d))) + 3):
        yj = 0.5 * s3 * d * j
        if not (ylo <= yj < yhi):
            continue
        xc0 = float(cx_v(np.array([yj]))[0])
        for i in range(int(math.floor((xc0 - 300.0 - 0.5 * j * d) / d)), int(math.ceil((xc0 + 300.0 - 0.5 * j * d) / d)) + 1):
            if (i - j) % 3 == 0:
                C.append((i * d + 0.5 * j * d, yj))
                IDS.append((i, j))
    C, IDS = np.array(C), np.array(IDS, np.int64)
    Vp = np.zeros((len(C), 6, 2))
    for k, (di, dj) in enumerate(((1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1))):
        vi, vj = IDS[:, 0] + di, IDS[:, 1] + dj
        p = np.stack([vi * d + 0.5 * vj * d, 0.5 * s3 * d * vj], -1)
        r, th = 0.22 * d * _hash2(vi, vj, 800), 2.0 * math.pi * _hash2(vi, vj, 801)
        Vp[:, k] = p + r[:, None] * np.stack([np.cos(th), np.sin(th)], -1)
    return C, Vp, IDS


def _vor_ids(C, seeds):
    """Índice del germen más cercano a cada punto (Voronoi con fuerza bruta por bloques; sin scipy)."""
    out = np.empty(len(C), np.int64)
    for s0 in range(0, len(C), 2000):
        P = C[s0:s0 + 2000]
        d2 = (P[:, None, 0] - seeds[None, :, 0]) ** 2 + (P[:, None, 1] - seeds[None, :, 1]) ** 2
        out[s0:s0 + 2000] = np.argmin(d2, 1)
    return out


def wall_blocks(sgn, rng):
    """Pared del cañón como panal de columnas verticales (sgn -1 izquierda, +1 derecha). Lado de hexágono 4.5 m
    (8 m desde y = 1500), celda ~9 m de punta a punta. Franja a en [hf-1, hT+40], sin celdas a < 150 m de la
    cámara ni en peñasco, mesa o aguja. Grupos por Voronoi de germenes dispersos (8-25 m). Cada prisma tiene
    7 anillos con ruido de vértice compartido, 2 juntas horizontales, bisel en cima y una esquina rota. Base
    40 m bajo el suelo. Devuelve (vértices, [(F, material, suave)])."""
    cells = [_hex_cells(sgn, 4.5, 140.0, 1500.0), _hex_cells(sgn, 8.0, 1500.0, 5000.0)]
    C = np.concatenate([c[0] for c in cells]); VP = np.concatenate([c[1] for c in cells])
    IDS = np.concatenate([c[2] for c in cells])
    xc, yc = C[:, 0], C[:, 1]
    g = canyon_geom(xc, yc)
    keep = (sgn * (xc - cx_v(yc)) > 0) & (g["a"] >= g["hf"] - 1.0) & (g["a"] <= g["hT"] + 40.0)
    keep &= np.hypot(xc, yc) >= 150.0                              # fuera de la cámara
    keep &= ~np.isin(cliff_code(xc, yc), [CL_CRAG, CL_MOUND, CL_SPIRE])
    C, VP, IDS = C[keep], VP[keep], IDS[keep]
    xc, yc = C[:, 0], C[:, 1]
    g = canyon_geom(xc, yc)
    a_c = g["a"]
    ci, cj = IDS[:, 0], IDS[:, 1]
    # grupos: Voronoi con germenes dispersos (densidad ~ 1 por 14 m)
    lo, hi = C.min(0), C.max(0)
    nseed = max(10, int((hi[0] - lo[0]) * (hi[1] - lo[1]) / 196.0))
    seeds = rng.uniform(lo, hi, (nseed, 2))
    gid = _vor_ids(C, seeds)
    # a) contrafuertes: bloques de 40-90 m en y con +-18 m; ruido +-5 m por celda
    bb = [0.0]
    while bb[-1] < 5000.0:
        bb.append(bb[-1] + rng.uniform(40.0, 90.0))
    bb = np.array(bb)
    cb = np.clip(np.searchsorted(bb, yc, side="right") - 1, 0, len(bb) - 2)
    a_p = a_c + 18.0 * (2.0 * _hash2(cb, np.zeros_like(cb), 700) - 1.0) + 5.0 * (2.0 * _hash2(ci, cj, 705) - 1.0)
    xp = cx_v(yc) + sgn * a_p
    zt = canyon_z(xp, yc, canyon_geom(xp, yc))
    # talud: a' < hc: abanico que sube hasta 35 m hacia el borde, nulo en el pie (cauce libre)
    fan = (10.0 + 25.0 * _hash2(ci, cj, 706)) * np.clip((a_c - g["hf"]) / np.maximum(g["ht"] - g["hf"], 1e-3), 0.0, 1.0)
    zt = zt + np.where(a_p < g["hc"], fan, 0.0)
    # b) escalones por grupo Voronoi en el borde de la meseta (|a - hT| <= 14) y en el de la repisa (|a' - hc| <= 14)
    zf = canyon_z(cx_v(yc) + sgn * g["hf"], yc, canyon_geom(cx_v(yc) + sgn * g["hf"], yc))
    stepT = (np.abs(a_c - g["hT"]) <= 14.0) & (_hash2(gid, np.zeros_like(gid), 710) < 0.45)
    zt = np.where(stepT, zf + (0.25 + 0.65 * _hash2(gid, np.zeros_like(gid), 711)) * (zt - zf), zt)
    stepC = (np.abs(a_p - g["hc"]) <= 14.0) & (_hash2(gid, np.zeros_like(gid), 721) < 0.45)
    zt = np.where(stepC, zf + (0.25 + 0.65 * _hash2(gid, np.zeros_like(gid), 722)) * (zt - zf), zt)
    fused = _hash2(gid, np.zeros_like(gid), 713) < 0.35                     # 35 % de grupos fundidos en bloque macizo
    zt = zt + 3.0 * (2.0 * _hash2(gid, np.zeros_like(gid), 715) - 1.0)     # cima compartida por grupo (+-3 m)
    zt = zt + np.where(fused, 0.0, 0.3 * (2.0 * _hash2(ci, cj, 716) - 1.0))  # cima por celda (+-0.3 m), no en fundidos
    zt = zt - np.where(_hash2(gid, np.zeros_like(gid), 712) < 0.05, 1.0 + 2.0 * _hash2(gid, np.zeros_like(gid), 717), 0.0)
    gap = np.where(fused, 0.0, 0.12 + 0.18 * _hash2(ci, cj, 718))           # fundidos: junta 0
    th = np.deg2rad(6.0 * _hash2(ci, cj, 719))                              # cima inclinada 0-6 grados
    ph = 2.0 * math.pi * _hash2(ci, cj, 720)
    tx, ty = np.where(fused, 0.0, np.tan(th) * np.cos(ph)), np.where(fused, 0.0, np.tan(th) * np.sin(ph))
    zb = zf - 40.0
    # c) geometría: 7 anillos por prisma; vértices con ruido radial compartido por todos los anillos
    R = 7
    n = len(C)
    rm = np.mean(np.linalg.norm(VP - C[:, None, :], axis=2), axis=1)
    sf = 1.0 - gap / np.maximum(rm, 1e-3)
    dirv = (VP - C[:, None, :]) / np.maximum(np.linalg.norm(VP - C[:, None, :], axis=2), 1e-6)[..., None]
    nz = ((0.15 + 0.25 * _hash2(ci[:, None], np.arange(6)[None, :], 730)) *
          (2.0 * _hash2(ci[:, None], np.arange(6)[None, :], 731) - 1.0))              # (n,6) en m
    nz = nz * (~fused)[:, None]                                             # fundidos: caras interiores sin ruido
    base_xy = C[:, None, :] + (VP - C[:, None, :]) * sf[:, None, None] + nz[..., None] * dirv
    fr = np.ones((n, R))                                                    # factor radial por anillo (m)
    bev = (0.2 + 0.4 * _hash2(ci, cj, 735)) * (~fused)
    fr[:, R - 1] = 1.0 - bev / np.maximum(rm, 1e-3)
    j1 = 1 + np.floor(_hash2(ci, cj, 736) * (R - 3)).astype(np.int64)     # dos juntas horizontales por prisma
    j2 = j1 + 2
    rows = np.arange(n)
    fr[rows, j1] -= (~fused) * 0.15 / np.maximum(rm, 1e-3)
    fr[rows, j2] -= (~fused) * 0.15 / np.maximum(rm, 1e-3)
    ring_t = np.linspace(0.0, 1.0, R)
    zr = zb[:, None] + (zt - zb)[:, None] * ring_t[None, :]
    zr[:, R - 1] -= 0.3                                                     # bisel de cima: baja 0.3 m
    broken = (_hash2(ci, cj, 737) < 0.3) & (~fused)                         # una esquina rota por prisma
    corner = np.zeros((n, 6))
    corner[:, 0] = np.where(broken, 0.5 + 0.5 * _hash2(ci, cj, 738), 0.0)
    XY = base_xy[:, None, :, :] - (base_xy - C[:, None, :])[:, None, :, :] * (1.0 - fr[:, :, None, None])
    XY = np.broadcast_to(XY, (n, R, 6, 2)).copy()
    Z = np.repeat(zr[:, :, None], 6, 2)
    Z[:, R - 1, :] -= corner
    Z = Z + (tx[:, None, None] * (XY[..., 0] - C[:, 0][:, None, None]) + ty[:, None, None] * (XY[..., 1] - C[:, 1][:, None, None]))
    V = np.concatenate([XY, Z[..., None]], -1).reshape(-1, 3)
    b = (np.arange(n) * (R * 6))[:, None, None]
    rr = np.arange(R - 1)[None, :, None]
    ee = np.arange(6)[None, None, :]
    q0 = b + rr * 6 + ee
    q1 = b + rr * 6 + (ee + 1) % 6
    q2 = b + (rr + 1) * 6 + (ee + 1) % 6
    q3 = b + (rr + 1) * 6 + ee
    Fq = np.stack([q0, q1, q2, q3], -1).reshape(-1, 4)
    T = (np.arange(n) * (R * 6) + (R - 1) * 6)[:, None]
    Ft = np.stack([np.stack([T[:, 0], T[:, 0] + k, T[:, 0] + k + 1], -1) for k in range(1, 5)], 1).reshape(-1, 3)
    # orientación: tapas hacia arriba, laterales hacia fuera de su celda
    P = V[Ft]
    nt = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    Ft = np.where((nt[:, 2] < 0)[:, None], Ft[:, ::-1], Ft)
    Q = V[Fq]
    nq = np.cross(Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1])
    mid = Q.mean(1)
    cen = np.repeat(C, (R - 1) * 6, 0)
    out = (mid[:, 0] - cen[:, 0]) * nq[:, 0] + (mid[:, 1] - cen[:, 1]) * nq[:, 1]
    Fq = np.where((out < 0)[:, None], Fq[:, ::-1], Fq)
    mt = np.full(len(Ft), I_ASH, np.int32)
    mq = np.full(len(Fq), I_CHAR, np.int32)
    return V, [(Ft, mt, False), (Fq, mq, False)]


def columns_geo():
    """TER_Columns: sólo las tres agujas (haces de prismas de 2.5 m, radio de base 12.5-17.5 m, cima = meseta + H
    de fase 1, 30 % rotas). El peñasco, el talud y el borde de mesas son escaneos (SC_)."""
    rng = np.random.default_rng(f1.SEED + 61)
    P = []

    def add(x, y, pitch, zb, zt, broken=None, obs_p=0.02, tag="", nj=None, Rv=None):
        x, y = np.asarray(x, float), np.asarray(y, float)
        n = len(x)
        if n == 0:
            return
        R = pitch / math.sqrt(3.0) * (1.0 - rng.uniform(0.01, 0.02, n)) if Rv is None else np.asarray(Rv, float)
        # base = mínimo del relieve final bajo la huella (centro y 6 puntos) - 10 m: ningún prisma queda en el aire
        a6 = np.arange(6) * (math.pi / 3.0)
        px = np.concatenate([x] + [x + 0.9 * R * np.cos(a) for a in a6])
        py = np.concatenate([y] + [y + 0.9 * R * np.sin(a) for a in a6])
        zb = altura(px, py)[0].reshape(7, n).min(0) - COL_BASE
        br = rng.random(n) < 0.10 if broken is None else broken
        print(f"COL_PART {tag} {n}", flush=True)
        PRISM_BASE.append((x, y, zb))
        P.append((x, y, R, zb, np.asarray(zt, float),
                  rng.integers(3, 7, n) if nj is None else np.full(n, nj), br, rng.random(n) < obs_p))
    # agujas: cada una es un haz de prismas de 2.5 m de paso con radio de base 12.5-17.5 m; la cima central
    # sigue la altura H de fase 1 y el haz se estrecha hacia el exterior; 30 % rotas
    for sx, sy, H in SPIRES:
        X, Y = _lattice(sx - 18.0, sx + 18.0, sy - 18.0, sy + 18.0, 2.5, 631)
        dd = np.hypot(X - sx, Y - sy)
        Rb = rng.uniform(12.5, 17.5)
        m = dd < Rb
        X, Y, dd = X[m], Y[m], dd[m]
        n = X.size
        plat = plat_v(X, Y)
        u = dd / Rb
        top = plat + H * (1.0 - 0.9 * u ** 1.6) + rng.uniform(-2.0, 2.0, n)
        br = rng.random(n) < 0.3
        top = np.where(br, plat + (top - plat) * rng.uniform(0.5, 0.9, n), top)
        add(X, Y, 2.5, plat - COL_BASE, top, broken=br, tag="aguja")
    cx, cy, R, zb, zt, nj, broken, obs = [np.concatenate([p[i] for p in P]) for i in range(8)]
    QC, TC, QO, TO, VV = [], [], [], [], []
    off = 0
    for i in range(len(cx)):
        V, Q, T = _prism(cx[i], cy[i], R[i], zb[i], zt[i], int(nj[i]), bool(broken[i]), rng)
        (QO if obs[i] else QC).append(Q + off)
        (TO if obs[i] else TC).append(T + off)
        VV.append(V)
        off += len(V)
    groups = [(np.concatenate(QC), I_CHAR, False), (np.concatenate(TC), I_CHAR, False)]
    if QO:
        groups += [(np.concatenate(QO), I_OBS, False), (np.concatenate(TO), I_OBS, False)]
    return np.concatenate(VV), groups, len(cx)


SPIRES = []
PRISM_BASE = []   # (x, y, base) de cada prisma, para medir si flota


def fine(x, y):
    """Ruido fino encima de todo: 0.35 m a 45 m y 0.1 m a 5 m, octavas atenuadas por resolución de malla."""
    d = np.hypot(x, y)
    P = np.stack([x / 45.0, y / 45.0, np.full_like(x, 0.5)], -1)
    P2 = np.stack([x / 5.0, y / 5.0, np.full_like(x, 0.5)], -1)
    return detail(P, 45.0, d, 3, 0.35) + detail(P2, 5.0, d, 2, 0.10)


def _main_sink(x, y, zb):
    """Peso 0-1 del rebaje de relieve bajo los volcanes principales: sólo donde el volcán sobresale más de
    3 m sobre la macro base y fuera del cañón (en el resto, ni rebaje ni objeto). zb = macro base."""
    s = np.zeros_like(x)
    for V in VOLC[:N_MAIN]:
        idx = np.nonzero((x - V["x"]) ** 2 + (y - V["y"]) ** 2 < (1.5 * V["R"]) ** 2)[0]
        if idx.size == 0:
            continue
        xi, yi = x[idx], y[idx]
        hv, _ = volcano_field(xi, yi, V)
        g = canyon_geom(xi, yi)
        w = np.clip((hv - zb[idx] - 3.0) / 5.0, 0.0, 1.0) * (g["a"] >= g["hT"] + 60.0)
        s[idx] = np.maximum(s[idx], w)
    return s


def altura(x, y):
    """Altura final (m) y zona por punto: relieve macro con erosión morfológica bajo la banda de prismas
    (mínimo de la macro en el punto y en 24 vecinos a 1.0, 2.2 y 3.2 pasos), rebaje de 5 m bajo peñascos,
    rebaje de 30 m bajo los volcanes principales, ruido fino y repisa. La banda de prismas se amplía 3.5 pasos."""
    x = np.asarray(x, float).ravel()
    y = np.asarray(y, float).ravel()
    z, zone = macro(x, y)
    cc = cliff_code(x, y)
    st = np.where(cc == CL_MOUND, 12.0, np.where(np.hypot(x, y) < 1500.0, 8.0, 14.0))   # paso local
    ring = np.arange(8) * (math.pi / 4.0)
    ext = cc != CL_NONE
    for a in ring:
        ext |= np.isin(cliff_code(x + 3.5 * st * np.cos(a), y + 3.5 * st * np.sin(a)), (CL_WALL, CL_MOUND))
    E = np.nonzero(ext & ~np.isin(cc, (CL_CRAG, CL_SPIRE)))[0]
    if E.size:
        best = z[E].copy()
        for r in (1.0, 2.2, 3.2):
            for a in ring:
                best = np.minimum(best, macro(x[E] + r * st[E] * np.cos(a), y[E] + r * st[E] * np.sin(a))[0])
        z[E] = best
    z = z - COL_DROP * (cc == CL_CRAG)                  # peñascos: rebaje de 5 m bajo los prismas
    sec = np.nonzero(cc == CL_WALL)[0]                  # pared: relieve bajo la cima de los prismas
    if sec.size:
        z[sec] = np.minimum(z[sec], canyon_z(x[sec], y[sec], canyon_geom(x[sec], y[sec])) - 26.0)
    z = z - 30.0 * _main_sink(x, y, z)                  # bajo los volcanes principales
    zone = np.where(cc > 0, cc, zone).astype(np.int8)
    z = z + fine(x, y)
    wS, zL = ledge(x, y)
    z = z * (1.0 - wS) + zL * wS
    zone = np.where(wS > 0.5, 5, zone).astype(np.int8)
    return z, zone


def _dil(M):
    """Dilatación 3x3 de una máscara booleana 2D."""
    P_ = np.pad(M, 1)
    out = np.zeros_like(M)
    for di in (0, 1, 2):
        for dj in (0, 1, 2):
            out |= P_[di:di + M.shape[0], dj:dj + M.shape[1]]
    return out


def volcano_geo(V):
    """Volcán principal como objeto propio: rejilla xy de 6 m sobre la huella 1.5 R. Sólo se conservan caras
    donde el volcán sobresale más de 1 m de la macro base y fuera del cañón; el borde abierto y dos celdas de
    solape van 10 m bajo el relieve, que queda rebajado sólo donde el objeto es interior (_main_sink)."""
    half = 1.5 * V["R"]                              # holgura: la falda cierra dentro de la rejilla
    n = int(math.ceil(2.0 * half / VOL_ST)) + 1
    t = np.linspace(-half, half, n)
    X, Y = np.meshgrid(V["x"] + t, V["y"] + t, indexing="ij")
    X, Y = X.ravel(), Y.ravel()
    base, _ = macro(X, Y)
    hv, rim = volcano_field(X, Y, V)
    g = canyon_geom(X, Y)
    rho = np.hypot(X - V["x"], Y - V["y"])
    K = (((hv - base) > 1.0) & (g["a"] >= g["hT"] + 60.0) & (rho < 1.45 * V["R"])).reshape(n, n)  # círculo cerrado
    Ki = ~_dil(~K)                                   # vértices con los 8 vecinos dentro de K
    U = _dil(_dil(K))                                # K más dos celdas de solape
    base2 = base.reshape(n, n)
    Z = np.where(Ki, smax(base, hv, 25.0).reshape(n, n), base2) - COL_BASE * (~Ki)
    Pg = np.stack([X, Y, Z.ravel()], -1).reshape(n, n, 3)
    A_, B_, C_, D_ = Pg[:-1, :-1], Pg[1:, :-1], Pg[1:, 1:], Pg[:-1, 1:]
    ctr = (A_ + C_) * 0.5
    fa = (U[:-1, :-1] & U[1:, :-1] & U[1:, 1:] & U[:-1, 1:]).ravel()
    I, J = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing="ij")
    a = (I * n + J).ravel()
    b = a + n
    F = np.stack([a, b, b + 1, a + 1], -1)[fa]
    # comprobación: altura máxima del borde abierto sobre el relieve base
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]), axis=1)
    uq, cnt = np.unique(E, axis=0, return_counts=True)
    bv = np.unique(uq[cnt == 1])
    over = float((Z.ravel() - base)[bv].max()) if bv.size else -99.0
    print(f"BORDE_VOL {V['name']} vertices_borde {bv.size} max_sobre_relieve {over:.2f} m", flush=True)
    nrm = np.cross((C_ - A_).reshape(-1, 3), (D_ - B_).reshape(-1, 3))
    nz = nrm[:, 2] / np.maximum(np.linalg.norm(nrm, axis=1), 1e-12)
    fc = ctr.reshape(-1, 3)
    sulf = fbm(np.stack([fc[:, 0] / 70.0, fc[:, 1] / 70.0, np.full(len(fc), 0.3)], -1), 2)
    rim_c = rim.reshape(n, n)[:-1, :-1].ravel()
    mat = np.where(nz > 0.9, I_ASH, I_CHAR).astype(np.int32)
    mat[rim_c & (sulf > 0.6) & (nz > 0.5)] = I_SUL
    return np.stack([X, Y, Z.ravel()], -1), F, mat[fa]


# ---------------- Mallas ----------------
def build_obj(name, V, groups, coll, mats):
    """groups: lista de (F (M,k) int, material_index (M,), smooth bool o array (M,)). Malla numpy con foreach_set."""
    me = bpy.data.meshes.new(name)
    for m in mats:
        me.materials.append(m)
    sizes, loops, mi, sm = [], [], [], []
    for F, mat, smooth in groups:
        F = np.asarray(F, np.int32)
        M, k = F.shape
        sizes.append(np.full(M, k, np.int32))
        loops.append(F.ravel())
        mi.append(np.broadcast_to(np.asarray(mat, np.int32), (M,)).copy())
        sm.append(np.broadcast_to(np.asarray(smooth, bool), (M,)).copy())
    sizes = np.concatenate(sizes)
    loops = np.concatenate(loops).astype(np.int32)
    mi = np.concatenate(mi)
    sm = np.concatenate(sm)
    starts = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32)
    V = np.asarray(V, np.float32).reshape(-1, 3)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.ravel())
    me.loops.add(len(loops))
    me.loops.foreach_set("vertex_index", loops)
    me.polygons.add(len(sizes))
    me.polygons.foreach_set("loop_start", starts)
    me.polygons.foreach_set("loop_total", sizes)
    me.polygons.foreach_set("material_index", mi)
    me.polygons.foreach_set("use_smooth", sm)
    me.update()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def build_relief(nth, nr, coll, mats):
    """Rejilla polar centrada en la cámara: azimut ±34 grados, radio geométrico 3-14500 m.
    Materiales por cara: ceniza en superficies casi horizontales; azufre en parches de ruido de baja frecuencia
    dentro del borde del cráter; el resto, basalto. La obsidiana va sólo en piedras y columnas enteras."""
    global STEP_F
    th = np.radians(np.linspace(-AZ_MAX, AZ_MAX, nth))
    r = R_MIN * (R_MAX / R_MIN) ** np.linspace(0.0, 1.0, nr)
    # paso local por metro de distancia: el mayor de radial y angular (lo usa _gate)
    STEP_F = max(math.log(R_MAX / R_MIN) / (nr - 1), 2.0 * math.radians(AZ_MAX) / (nth - 1))
    TH, RR = np.meshgrid(th, r, indexing="ij")
    X = (RR * np.sin(TH)).ravel()
    Y = (RR * np.cos(TH)).ravel()
    Z, zone = altura(X, Y)
    V = np.stack([X, Y, Z], -1)
    P = V.reshape(nth, nr, 3)
    # caras (i,j): a(i,j), b(i+1,j), c(i+1,j+1), d(i,j+1); orden CCW visto desde arriba => normal +z
    I, J = np.meshgrid(np.arange(nth - 1), np.arange(nr - 1), indexing="ij")
    I, J = I.ravel(), J.ravel()
    a = I * nr + J
    b = (I + 1) * nr + J
    c = b + 1
    d = a + 1
    F = np.stack([a, b, c, d], -1)
    A_, B_, C_, D_ = P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]
    n = np.cross((C_ - A_).reshape(-1, 3), (D_ - B_).reshape(-1, 3))
    nz = n[:, 2] / np.maximum(np.linalg.norm(n, axis=1), 1e-12)
    zf = zone.reshape(nth, nr)[:-1, :-1].ravel()
    fc = ((P[:-1, :-1] + P[1:, 1:]) * 0.5).reshape(-1, 3)
    sulf = fbm(np.stack([fc[:, 0] / 70.0, fc[:, 1] / 70.0, np.full(len(fc), 0.3)], -1), 2)   # parches de 50-100 m
    mat = np.where(nz > 0.9, I_ASH, I_CHAR).astype(np.int32)
    mat[(zf == 6) & (sulf > 0.60) & (nz > 0.5)] = I_SUL
    smooth = ~np.isin(zf, (1, 2, 3, 4))               # sombreado suave en volcanes y terreno; facetado en acantilados
    ob = build_obj("TER_Relief", V, [(F, mat, smooth)], coll, mats)
    stat = {"grid": [nth, nr], "faces": int(len(F)), "nz_min": float(nz.min()),
            "frac_nz_negative": float((nz < 0).mean()), "material_indices": sorted(int(k) for k in np.unique(mat)),
            "zone_counts": {int(k): int((zone == k).sum()) for k in np.unique(zone)}}
    return ob, stat


def icosphere(levels):
    t = (1.0 + math.sqrt(5.0)) / 2.0
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
         (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
         (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11),
         (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    V = [np.array(v, float) / np.linalg.norm(v) for v in V]
    for _ in range(levels):
        cache, NF = {}, []

        def mid(p, q):
            key = (min(p, q), max(p, q))
            if key not in cache:
                m = (V[p] + V[q]) / 2.0
                V.append(m / np.linalg.norm(m))
                cache[key] = len(V) - 1
            return cache[key]
        for p, q, r_ in F:
            pq, qr, rp = mid(p, q), mid(q, r_), mid(r_, p)
            NF += [(p, pq, rp), (q, qr, pq), (r_, rp, qr), (pq, qr, rp)]
        F = NF
    return np.array(V), np.array(F, np.int64)


def rock_meshes(n=7, levels=3, rough=0.22, seed_off=91):
    """Bloques: icosfera (levels) con ruido grueso y fino, 6-10 cortes planos grandes y aplastada en z.
    Con levels=0 quedan poliedros angulosos (bloques de repisa)."""
    rng = np.random.default_rng(f1.SEED + seed_off)
    V0, F0 = icosphere(levels)
    out = []
    for k in range(n):
        V = V0 * (1.0 + rough * (fbm(V0 * 1.8 + 7.3 * k, 2) - 0.5) * 2.0)[:, None]
        V = V * (1.0 + 0.05 * (vnoise(V0 * 7.0 + 3.1 * k) - 0.5) * 2.0)[:, None]
        for _ in range(int(rng.integers(6, 11))):
            nrm = rng.normal(size=3)
            nrm /= np.linalg.norm(nrm)
            dist = V @ nrm - rng.uniform(0.45, 0.75)
            m = dist > 0
            V[m] -= dist[m][:, None] * nrm[None, :]
        V[:, 2] *= 0.6                                   # aplastada
        zmin, zmax = V[:, 2].min(), V[:, 2].max()
        V[:, 2] = (V[:, 2] - (zmin + zmax) / 2.0) / max(zmax - zmin, 1e-6)
        V[:, :2] *= 0.6 / max(np.abs(V[:, :2]).max(), 1e-6)
        out.append((V, F0))
    return out


TER_OBJS = []   # mallas TER_ (transformación identidad): rayos sólo contra ellas, con su propio BVH


def ter_cast(origin, direction):
    """Impacto más cercano contra las mallas TER_: (punto, normal, objeto) o None. Mucho más rápido que
    scene.ray_cast, que recorre todos los objetos (decenas de miles de escaneos)."""
    best = None
    for ob in TER_OBJS:
        ok, loc, nrm, _ = ob.ray_cast(origin, direction)
        if ok:
            d = (loc - origin).length
            if best is None or d < best[0]:
                best = (d, loc, nrm, ob)
    return None if best is None else (best[1], best[2], best[3])


def _mesh_ground(pts):
    """Altura de la superficie TER_ (relieve o columnas) en cada (x, y), medida con rayos desde arriba;
    NaN si el rayo no toca el terreno."""
    z = np.full(len(pts), np.nan)
    for k, (x, y) in enumerate(pts):
        hit = ter_cast(Vector((float(x), float(y), 6000.0)), Vector((0.0, 0.0, -1.0)))
        if hit is not None:
            z[k] = hit[0][2]
    return z


def build_rocks(coll, mat):
    """Gravilla instanciada (malla compartida): repisa y pie 3-25 cm (mayoría a < 40 m), cauce lateral y mesas con
    bloques en ley de potencias. El escombro y los bloques angulosos son escaneos (SC_). Descarta las que caen en
    pendiente > 35 grados, sin apoyo medido con rayos o dentro del cauce."""
    meshes = [bpy.data.meshes.new(f"ROCK_mesh_{i}") for i in range(7)]
    for me, (V, F) in zip(meshes, rock_meshes()):
        me.from_pydata([tuple(v) for v in V], [], [tuple(int(q) for q in f) for f in F])
        me.validate()
        me.materials.append(mat)
    rng = np.random.default_rng(f1.SEED + 92)

    def in_sector(P):
        r = np.hypot(P[:, 0], P[:, 1])
        az = np.degrees(np.arctan2(P[:, 0], P[:, 1]))
        return (np.abs(az) <= AZ_MAX - 2.0) & (r >= R_MIN) & (r <= R_MAX - 500.0)

    def pool(n, sampler):
        out, got = [], 0
        while got < n:
            P = sampler(20000)
            P = P[in_sector(P)]
            out.append(P)
            got += len(P)
        return np.concatenate(out)[:n]

    def s_rep(m):                                     # repisa: sobre la losa, antes del labio
        P = np.stack([rng.uniform(-62.0, 62.0, m), rng.uniform(-40.0, 40.0, m)], -1)
        return P[P[:, 1] < edge_y(P[:, 0]) - 1.5]

    def s_pie(m):
        d = rng.uniform(34.0, 52.0, m)
        az = np.radians(rng.uniform(-31.0, -8.0, m))
        return np.stack([d * np.sin(az), d * np.cos(az)], -1)

    def s_canyon(m):
        y = rng.uniform(700.0, 5000.0, m)
        g = canyon_geom(np.zeros(m), y)
        side = rng.choice([-1.0, 1.0], m)
        a = rng.uniform(0.85, 1.25, m) * g["hT"]
        return np.stack([g["cx"] + side * a, y], -1)

    def s_mes(m):
        return np.stack([rng.uniform(-2500.0, 2500.0, m), rng.uniform(800.0, 6000.0, m)], -1)

    groups = [(pool(2400, s_rep), True), (pool(300, s_pie), True),
              (pool(500, s_canyon), False), (pool(700, s_mes), False)]
    C = np.concatenate([g for g, _ in groups])
    near = np.concatenate([np.full(len(g), nr_) for g, nr_ in groups])
    n = len(C)
    u = rng.random(n)
    s = np.where(near, 0.03 + 0.22 * u ** 2, 0.05 * 60.0 ** (u ** 3.5))   # 3-25 cm cerca; 5 cm a 3 m lejos
    s = np.where(near, np.minimum(s, 1.5), s)         # repisa y pie: máximo 1.5 m
    s = np.where(np.hypot(C[:, 0], C[:, 1]) < 15.0, np.minimum(s, 0.8), s)   # cerca de la cámara: máximo 0.8 m
    zoff = 0.28                                       # centro sobre el suelo mínimo; los bloques quedan hundidos
    r = 0.6 * s
    ang8 = np.arange(8) * (2.0 * math.pi / 8.0)
    ring = [C + r[:, None] * np.stack([np.cos(a_), np.sin(a_)], -1) for a_ in ang8]
    pts = np.concatenate([C] + ring)
    G = _mesh_ground(pts).reshape(9, n)                # altura medida en la malla real, no en altura()
    bad = np.isnan(G).any(0)                           # fuera de la malla
    G = np.nan_to_num(G, nan=0.0)
    gmin, gmax = G.min(0), G.max(0)
    ok = (~bad) & ((gmax - gmin) <= 2.0 * r * math.tan(math.radians(35.0))) & ~_in_channel(C[:, 0], C[:, 1])
    ok &= np.hypot(C[:, 0], C[:, 1]) >= 13.0          # horizontal >= 13 m implies 3-D >= 13 m from CAM_Main
    keep = np.nonzero(ok)[0][:4000]
    assert len(keep) >= 2000, f"piedras aceptadas insuficientes: {len(keep)}"
    # comprobación real: rayo hacia abajo desde cada centro contra la superficie; debe golpear a menos de 1 radio
    zc = gmin[keep] + zoff * s[keep]
    zh = _mesh_ground(C[keep])
    good = np.abs(zh - zc) < 0.5 * r[keep]
    print(f"ROCK_GROUND_CHECK piedras {len(keep)}, descartadas por suelo {int(np.sum(~good))}", flush=True)
    keep = keep[good]
    rock_objs = []
    for k_, i in enumerate(keep):
        ob = bpy.data.objects.new(f"ROCK_{k_:04d}", meshes[int(rng.integers(len(meshes)))])
        ob.location = (C[i, 0], C[i, 1], float(gmin[i]) + zoff * s[i])
        ob.scale = (s[i], s[i], s[i])
        ob.rotation_euler = (0.0, 0.0, float(rng.uniform(0, 2 * math.pi)))
        coll.objects.link(ob)
        rock_objs.append(ob)
    print(f"ROCAS: candidatas {n}, aceptadas {len(keep)}", flush=True)
    return rock_objs


# ---------------- Escaneos CC0 de Poly Haven: láminas y bloques reales ----------------
# Frente de las láminas: eje local -Y (comprobado con renders de cuatro lados); el dorso es el corte plano.
SCAN_RES = ("boulder_01", "namaqualand_boulder_02", "namaqualand_boulder_03", "namaqualand_boulder_04",
            "mountainside")
SCAN_BLOCKS = ("boulder_01", "namaqualand_boulder_02", "namaqualand_boulder_03", "namaqualand_boulder_04")
TRI_HERO, TRI_LITE = 200000, 2000   # caras por nivel de detalle (hero: sólo lo más cercano)
DET_SCALE = 10.0           # a partir de esta ampliación se añade relieve fino de dark_rock a escala de mundo
WALL_Y = (140.0, 2600.0)   # tramo de pared con láminas; más allá queda sólo wall_blocks (remate y escombro usan este tramo)
SCAN = {}                  # nombre -> lod (hero/mid/lite), dims, h, uv, img, gain
SCAN_MAT = {}              # clave -> material
SCAN_DISP = None           # dark_rock disp para el relieve fino
SCAN_DET_N = [0]


def _lum(rgb):
    return rgb @ np.array([0.2126, 0.7152, 0.0722])


def _lin_rgb(img, step):
    """RGB lineal de una imagen sRGB, submuestreada cada `step` píxeles."""
    W, H = img.size
    arr = np.empty(W * H * 4, np.float32)
    img.pixels.foreach_get(arr)
    rgb = arr.reshape(H, W, 4)[::step, ::step, :3].astype(np.float64)
    return np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)


def charred_target_lum(diff_img):
    """Luminancia media de M_CHARRED_BASALT: difuso dark_rock lineal por BASALT_GAIN."""
    return float(_lum(_lin_rgb(diff_img, 16) * np.array(BASALT_GAIN[:3])).mean())


def scan_gain(diff_img, target):
    """Ganancia neutra: el difuso desaturado al 15 % queda con la luminancia media de M_CHARRED_BASALT."""
    lin = _lin_rgb(diff_img, 8)
    lum = _lum(lin)[..., None]
    des = lum + 0.15 * (lin - lum)
    return target / float(_lum(des).mean())


def _clear_slots(me):
    """materials.clear() pone a 0 el índice de todas las caras; se conserva para las caras del faldón."""
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("material_index", mi)
    me.materials.clear()
    me.polygons.foreach_set("material_index", mi)


def _decimate(me, target, name):
    """Copia de la malla reducida con Decimate (colapso a triángulos) hasta ~target caras."""
    n = len(me.polygons)
    if n <= target:
        out = me.copy()
    else:
        tmp = bpy.data.objects.new("TMP_DEC", me)
        bpy.context.scene.collection.objects.link(tmp)
        md = tmp.modifiers.new("dec", "DECIMATE")
        md.decimate_type = "COLLAPSE"
        md.ratio = target / n
        md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        out = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
        bpy.data.objects.remove(tmp, do_unlink=True)
    out.name = name
    return out


SKIRT_K = 1.5       # faldón: 1.5 veces el fondo de la malla, en +Y local (hacia la roca)
SKIRT_RINGS = 10    # anillos del faldón; más juntos cerca del borde (s = (k/R)^1.6)
SKIRT_AMP = 0.10    # ruido en los anillos: amplitud (fracción del ancho) que crece desde 0 en el borde
SKIRT_SHRINK = 0.2  # el contorno se encoge hacia el centro (fracción) en el fondo del faldón


def _close_rim(me):
    """Cierra la cáscara abierta de un escaneo. Las aristas de borde (usadas por una sola cara, con las posiciones
    soldadas para no contar las costuras de UV) se extruyen en SKIRT_RINGS anillos hasta SKIRT_K veces el fondo de
    la malla, en +Y local. Los anillos se encogen hacia el centro y se desplazan con ruido coherente (roca rota).
    Las caras del faldón llevan la segunda ranura de material (basalto triplanar en coordenadas de mundo, índice 1),
    sin UV. Normales suaves por vértice (sólo caras del faldón). Devuelve una malla nueva; las caras originales conservan UV y normales."""
    nv, nl, npoly = len(me.vertices), len(me.loops), len(me.polygons)
    assert nl == 3 * npoly, "faldón: sólo caras triangulares"
    co = np.empty(nv * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    vi = np.empty(nl, np.int32)
    me.loops.foreach_get("vertex_index", vi)
    uv = np.empty(nl * 2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(nl, 2)
    cn = np.empty(nl * 3)
    me.corner_normals.foreach_get("vector", cn)
    cn = cn.reshape(nl, 3)
    mi = np.empty(npoly, np.int32)
    me.polygons.foreach_get("material_index", mi)
    F = vi.reshape(-1, 3)
    _, first, inv = np.unique(np.round(co, 4), axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    nu = int(inv.max()) + 1
    A = inv[F]
    ea = np.stack([A, np.roll(A, -1, axis=1)], -1).reshape(-1, 2)          # media arista por esquina
    code = np.minimum(ea[:, 0], ea[:, 1]).astype(np.int64) * nu + np.maximum(ea[:, 0], ea[:, 1])
    _, ic, cnt = np.unique(code, return_inverse=True, return_counts=True)
    h = np.nonzero((cnt[ic.reshape(-1)] == 1) & (ea[:, 0] != ea[:, 1]))[0]
    fi, k = h // 3, h % 3
    va, vb = F[fi, k], F[fi, (k + 1) % 3]
    ma, mb = inv[va], inv[vb]
    dy, dw = float(np.ptp(co[:, 1])), float(np.ptp(co[:, 0]))
    bids = np.unique(np.concatenate([ma, mb]))
    nb = len(bids)
    bpos = np.full(nu, -1, np.int64)
    bpos[bids] = np.arange(nb)
    c_xz = np.array([(co[:, 0].min() + co[:, 0].max()) / 2, (co[:, 2].min() + co[:, 2].max()) / 2])
    P0 = co[first[bids]]
    R = SKIRT_RINGS
    s = (np.arange(1, R + 1) / R) ** 1.6
    rings = np.empty((R, nb, 3))
    for r in range(R):
        p = P0.copy()
        p[:, 1] += SKIRT_K * dy * s[r]
        xz = c_xz + (P0[:, [0, 2]] - c_xz) * (1.0 - SKIRT_SHRINK * s[r])
        p[:, 0], p[:, 2] = xz[:, 0], xz[:, 1]
        Q = p / 6.0                                             # rasgos de 1.5 a 6 m (3 octavas)
        amp = SKIRT_AMP * dw * s[r]
        for c in range(3):
            p[:, c] += 2.0 * amp * (fbm(Q + 37.0 * c, 3) - 0.5)
        rings[r] = p
    allco = np.vstack([co, rings.reshape(-1, 3)])
    # sentido: la cara del faldón mira hacia el exterior de la cara original (conormal)
    fn = np.cross(co[F[fi, 1]] - co[F[fi, 0]], co[F[fi, 2]] - co[F[fi, 0]])
    cvec = np.cross(co[vb] - co[va], fn)
    flip = np.einsum("ij,ij->i", np.cross(co[va] - co[vb], [0.0, 1.0, 0.0]), cvec) < 0.0
    ia, ib = bpos[ma], bpos[mb]
    tv = []
    pA, pB = va, vb
    for r in range(R):
        cA, cB = nv + r * nb + ia, nv + r * nb + ib
        Vn = np.stack([pB, pA, cA, cB], 1)
        Vf = np.stack([pA, pB, cB, cA], 1)
        Qv = np.where(flip[:, None], Vf, Vn)
        tv.append(np.concatenate([Qv[:, [0, 1, 2]], Qv[:, [0, 2, 3]]]))
        pA, pB = cA, cB
    tv = np.concatenate(tv)
    p = allco[tv]
    tn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    tn = tn / np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-12)
    faces = np.vstack([F, tv])
    new_uv = np.vstack([uv, np.zeros((len(tv) * 3, 2))])
    vn = np.zeros((len(allco), 3))                  # normales suaves: promedio de las caras del faldón por vértice
    np.add.at(vn, tv.reshape(-1), np.repeat(tn, 3, axis=0))
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    new_cn = np.vstack([cn, vn[tv.reshape(-1)]])
    new_mi = np.concatenate([mi, np.ones(len(tv), np.int32)])
    out = bpy.data.meshes.new(me.name + "_FALDON")
    out.from_pydata(allco.tolist(), [], faces.tolist())
    out.uv_layers.new(name=me.uv_layers[0].name).data.foreach_set("uv", new_uv.reshape(-1))
    out.normals_split_custom_set(new_cn.tolist())
    out.polygons.foreach_set("material_index", new_mi)
    out.update()
    return out, {"aristas_borde_cerradas": int(len(h)), "anillos": R, "caras_faldon": int(len(tv)),
                 "sentido_invertido": int(flip.sum()) * R, "fondo_m": round(dy, 3),
                 "extrusion_m": round(float(SKIRT_K * dy), 3)}


def load_scans(ph_dir, tex_out, tex):
    """Importa cada escaneo una vez: malla en metros, origen en el centro de la base, tres niveles de detalle
    y texturas copiadas a texturas/. Los objetos importados se descartan; sólo quedan las mallas."""
    global SCAN_DISP
    SCAN_DISP = tex["disp"]
    target = charred_target_lum(tex["diff"])
    src = bpy.data.collections.new("00_SCAN_SRC")
    bpy.context.scene.collection.children.link(src)
    src.hide_render = True
    src.hide_viewport = True
    ours = []
    for nm in SCAN_RES:
        objs0, mats0 = set(bpy.data.objects), set(bpy.data.materials)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ph_dir, nm, nm + ".gltf"))
        new = [o for o in bpy.data.objects if o not in objs0]
        mobs = [o for o in new if o.type == "MESH"]
        assert len(mobs) == 1, f"{nm}: {len(mobs)} mallas"
        ob = mobs[0]
        me = ob.data
        me.transform(ob.matrix_world)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3).astype(np.float64)
        lo, hi = co.min(0), co.max(0)
        me.transform(Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))))
        assert len(me.uv_layers) > 0, f"{nm} sin UV"
        co_c = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co_c)
        co_c = co_c.reshape(-1, 3).astype(np.float64)   # sin faldón: colocación y dimensiones de la lámina original
        me_src = me
        faldon = 0
        if nm == "mountainside":
            me, info = _close_rim(me_src)
            print("FALDON", nm, info, flush=True)
            faldon = info["caras_faldon"]
        uvn = me.uv_layers[0].name
        _clear_slots(me)
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
        for m_ in set(bpy.data.materials) - mats0:
            bpy.data.materials.remove(m_)
        img = {}
        for k, suf in (("diff", "diff_2k.jpg"), ("nor", "nor_gl_2k.jpg"), ("arm", "arm_2k.jpg")):
            fn = f"{nm}_{suf}"
            shutil.copy2(os.path.join(ph_dir, nm, "textures", fn), os.path.join(tex_out, fn))
            im = bpy.data.images.load(os.path.join(tex_out, fn), check_existing=True)
            if k != "diff":
                im.colorspace_settings.name = "Non-Color"
            img[k] = im
            ours.append(im)
        lod = {"hero": _decimate(me, TRI_HERO, f"SCAN_{nm}"),
               "lite": _decimate(me, TRI_LITE, f"SCAN_{nm}_LITE")}
        for m_ in dict.fromkeys([me_src, me]):
            bpy.data.meshes.remove(m_)
        SCAN[nm] = {"lod": lod, "co": co_c, "dims": (hi - lo).tolist(), "h": float(hi[2] - lo[2]),
                    "dx": float(hi[0] - lo[0]), "maxdim": float((hi - lo).max()), "uv": uvn, "img": img,
                    "gain": scan_gain(img["diff"], target), "faldon": faldon}
        print(f"ESCANO {nm}: caras {len(lod['hero'].polygons)} / {len(lod['lite'].polygons)}, dims {[round(v, 2) for v in SCAN[nm]['dims']]}, ganancia {SCAN[nm]['gain']:.4f}",
              flush=True)
    for nm in SCAN_RES:
        for mesh in SCAN[nm]["lod"].values():
            mesh.materials.append(scan_mat(nm, False))
            if nm == "mountainside":
                mesh.materials.append(bpy.data.materials["M_CHARRED_BASALT"])   # caras del faldón (índice 1)
    for im in list(bpy.data.images):
        if im.filepath and os.path.abspath(bpy.path.abspath(im.filepath)).startswith(os.path.abspath(ph_dir)):
            bpy.data.images.remove(im)
    bpy.data.collections.remove(src)


def scan_mat(nm, det):
    """M_SCAN_BASALT por recurso: difuso al 15 % de saturación con ganancia neutra, normal y rugosidad del
    escaneo, variación de tono +-15 % por instancia (Object Info > Random) y bruma de fase 2. Con det, relieve
    fino de dark_rock a 2.5 y 12 m (sólo instancias ampliadas DET_SCALE veces o más)."""
    key = nm + ("_DET" if det else "")
    if key in SCAN_MAT:
        return SCAN_MAT[key]
    sc = SCAN[nm]
    m, nt = new_mat("M_SCAN_BASALT_" + key)
    uv = node(nt, "ShaderNodeUVMap", uv_map=sc["uv"])
    dif = node(nt, "ShaderNodeTexImage", image=sc["img"]["diff"])
    nt.links.new(uv.outputs["UV"], dif.inputs["Vector"])
    hs = node(nt, "ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = 0.15
    nt.links.new(dif.outputs["Color"], hs.inputs["Color"])
    col = mixc(nt, 1.0, hs.outputs["Color"], (sc["gain"], sc["gain"], sc["gain"], 1.0), blend="MULTIPLY")
    oi = node(nt, "ShaderNodeObjectInfo")
    vr = maprange(nt, oi.outputs["Random"], 0.0, 1.0, 0.85, 1.15)
    wc = node(nt, "ShaderNodeCombineColor")
    for k_ in range(3):
        nt.links.new(vr, wc.inputs[k_])
    col = mixc(nt, 1.0, col, wc.outputs[0], blend="MULTIPLY")
    nim = node(nt, "ShaderNodeTexImage", image=sc["img"]["nor"])
    nt.links.new(uv.outputs["UV"], nim.inputs["Vector"])
    nmap = node(nt, "ShaderNodeNormalMap", uv_map=sc["uv"])
    nt.links.new(nim.outputs["Color"], nmap.inputs["Color"])
    nrm = nmap.outputs["Normal"]
    if det:
        geo = node(nt, "ShaderNodeNewGeometry")
        wts = weights(nt, geo.outputs["Normal"])
        h1 = tri_planar(nt, geo.outputs["Position"], wts, SCAN_DISP, 1.0 / 2.5, False)
        h2 = tri_planar(nt, geo.outputs["Position"], wts, SCAN_DISP, 1.0 / 12.0, False)
        bump = node(nt, "ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.25
        bump.inputs["Distance"].default_value = 0.05
        nt.links.new(mixf(nt, 0.5, h1, h2), bump.inputs["Height"])
        nt.links.new(nrm, bump.inputs["Normal"])
        nrm = bump.outputs["Normal"]
    arm = node(nt, "ShaderNodeTexImage", image=sc["img"]["arm"])
    nt.links.new(uv.outputs["UV"], arm.inputs["Vector"])
    sep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(arm.outputs["Color"], sep.inputs[0])
    bs = node(nt, "ShaderNodeBsdfPrincipled")
    nt.links.new(col, bs.inputs["Base Color"])
    nt.links.new(sep.outputs[1], bs.inputs["Roughness"])
    nt.links.new(nrm, bs.inputs["Normal"])
    bs.inputs["Specular IOR Level"].default_value = 0.35
    haze_wrap(nt, bs.outputs["BSDF"])
    SCAN_MAT[key] = m
    return m


def _foot_ground(x, y, r):
    """Suelo medido con rayos (TER_) en el centro y en 8 puntos a radio r: (mínimo, máximo, centro)."""
    x, y, r = np.broadcast_arrays(np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float)),
                                  np.atleast_1d(np.asarray(r, float)))
    offs = [(0.0, 0.0)] + [(math.cos(a), math.sin(a)) for a in np.arange(8) * (math.pi / 4.0)]
    P = np.concatenate([np.stack([x + r * dx, y + r * dy], -1) for dx, dy in offs])
    z = _mesh_ground(P).reshape(9, -1)
    return np.nanmin(z, 0), np.nanmax(z, 0), z[0]


def scan_spec(nm, lod, loc, rz=0.0, tilt=(0.0, 0.0), s=1.0, mirror=False, tag="", det=False):
    """Especificación de una instancia (se crea al final, cuando ya se han medido todos los rayos).
    s: escala uniforme o (sx, sy, sz) en metros por unidad de malla; mirror invierte X; tag cambia el prefijo;
    det fuerza el material de detalle (si no, sólo con escala >= DET_SCALE)."""
    sc = tuple(float(v) for v in s) if isinstance(s, (tuple, list)) else (float(s),) * 3
    return {"nm": nm, "lod": lod, "loc": (float(loc[0]), float(loc[1]), float(loc[2])),
            "rot": (float(tilt[0]), float(tilt[1]), float(rz)), "sc": sc, "mirror": bool(mirror), "tag": tag,
            "det": bool(det)}


def face_rz(n_in):
    """Giro en Z que lleva el frente local (0, -1) a la dirección n_in (vector horizontal unitario)."""
    return math.atan2(n_in[0], -n_in[1])


DET_MESH = {}   # (nombre, nivel) -> malla con el material de detalle en sus datos


def _det_mesh(nm, lod):
    """Copia de la malla del nivel con M_SCAN_BASALT_..._DET en sus datos. El material por objeto (OBJECT) haría que
    Cycles duplicase la geometría en cada instancia (172 láminas hero: más de 15 GB al renderizar)."""
    key = (nm, lod)
    if key not in DET_MESH:
        src_me = SCAN[nm]["lod"][lod]
        me = src_me.copy()
        me.name = src_me.name + "_DET"
        _clear_slots(me)
        me.materials.append(scan_mat(nm, True))
        if nm == "mountainside":
            me.materials.append(bpy.data.materials["M_CHARRED_BASALT"])
        DET_MESH[key] = me
    return DET_MESH[key]


def place_all(coll, specs):
    """Crea las instancias enlazadas (misma malla por recurso y nivel). Material de detalle si sp['det'] o si la
    escala máxima es >= DET_SCALE."""
    for sp in specs:
        det = sp["det"] or max(sp["sc"]) >= DET_SCALE
        me = _det_mesh(sp["nm"], sp["lod"]) if det else SCAN[sp["nm"]]["lod"][sp["lod"]]
        ob = bpy.data.objects.new(f"SC_{sp['tag'] or sp['nm']}", me)
        ob.location = sp["loc"]
        ob.rotation_euler = sp["rot"]
        sx, sy, sz = sp["sc"]
        ob.scale = (-sx if sp["mirror"] else sx, sy, sz)
        coll.objects.link(ob)
        SCAN_DET_N[0] += int(det)
    return len(specs)


# Peñasco izquierdo (run.sh): malla, azimut (grados), distancia (m), elevación de la cima (grados sobre la cámara),
# alto (m), rz, ty y tx (grados) y estirado xy. Valores de la prueba walls3.py.
CRAG_PIECES = (
    ("mountainside", -31.0, 150.0, 4.5, 180.0, 40.0, 10.0, -15.0, 0.6),
    ("mountainside", -26.0, 140.0, -1.5, 140.0, 10.0, 25.0, -12.0, 0.35),
    ("boulder_01", -21.5, 130.0, -9.5, 90.0, 60.0, 15.0, 0.0, 0.5),
)
WALL_SEED = 5            # semilla de las láminas de pared (walls3.py)


def _placed(nm, eul, sc):
    """Coordenadas de la malla hero (sin faldón) escalada y girada como lo hace Blender: escala, luego XYZ."""
    R = np.array(eul.to_matrix())
    return (SCAN[nm]["co"] * np.array(sc)) @ R.T


def crag_specs(C):
    """Peñasco izquierdo: las piezas de CRAG_PIECES. El centro de la caja cae en (x, y) según azimut y distancia;
    la cima queda a la elevación pedida desde la cámara C. Material de detalle."""
    specs = []
    for nm, az, d, elev, size, rz, ty, tx, ex in CRAG_PIECES:
        s = size / float(np.ptp(SCAN[nm]["co"][:, 2]))
        sc = (s * ex, s * ex, s)
        eul = Euler((math.radians(tx), math.radians(ty), math.radians(rz)))
        r = _placed(nm, eul, sc)
        m = (r.min(0) + r.max(0)) / 2
        x, y = d * math.sin(math.radians(az)), d * math.cos(math.radians(az))
        top = C.z + d * math.tan(math.radians(elev))
        loc = (x - m[0], y - m[1], top - r[:, 2].max())
        specs.append(scan_spec(nm, "hero", loc, rz=eul.z, tilt=(eul.x, eul.y), s=sc, tag="CRAG_" + nm, det=True))
    return specs


PED_N, PED_W0, PED_D0 = 4, 110.0, 45.0   # zócalo: piezas, ancho y fondo de la inferior (m); cada una 12 % menor
PED_OVERLAP, PED_BURY = 30.0, 20.0       # solape vertical entre piezas (m); entierro bajo el suelo más bajo (m)


def _spec_world(sp):
    """Vértices en mundo de una especificación (misma transformación que place_all)."""
    return _placed(sp["nm"], Euler(sp["rot"]), sp["sc"]) + np.array(sp["loc"])


def _hero_pts(nm):
    """Vértices de la malla hero (con faldón) en el marco centrado de SCAN."""
    me = SCAN[nm]["lod"]["hero"]
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    return co.reshape(-1, 3)


def _spec_pts(sp, step=1):
    """Vértices de una especificación en mundo (escala, luego XYZ, como place_all)."""
    R = np.array(Euler(sp["rot"]).to_matrix())
    return (_hero_pts(sp["nm"])[::step] * np.array(sp["sc"])) @ R.T + np.array(sp["loc"])


def _in_silhouette(cam, crags, peds, step=7):
    """True si ningún vértice del zócalo queda fuera del rango horizontal del peñasco en sus filas ni delante de él."""
    scene = bpy.context.scene
    Pc = np.array([tuple(world_to_camera_view(scene, cam, Vector(p))) for sp in crags for p in _spec_pts(sp, step)])
    Pp = np.array([tuple(world_to_camera_view(scene, cam, Vector(p))) for sp in peds for p in _spec_pts(sp, step)])
    x0, x1, y0, y1 = Pc[:, 0].min(), Pc[:, 0].max(), Pc[:, 1].min(), Pc[:, 1].max()
    rows = (Pp[:, 1] >= y0) & (Pp[:, 1] <= y1)
    bad_x = np.sum(rows & ((Pp[:, 0] < x0) | (Pp[:, 0] > x1)))
    bad_front = np.sum(rows & (Pp[:, 0] >= x0) & (Pp[:, 0] <= x1) & (Pp[:, 2] < Pc[:, 2].min()))
    return int(bad_x + bad_front) == 0


def pedestal_specs(crags, cam):
    """Zócalo bajo el peñasco: PED_N láminas mountainside (malla hero, material de detalle) apiladas con PED_OVERLAP m
    de solape, más anchas en la base, enterradas PED_BURY m bajo el suelo más bajo medido con rayos bajo la huella,
    con la pieza superior solapada PED_OVERLAP m con la base del peñasco, y sin salir de la silueta del peñasco en
    CAM_Main. Se prueban anchuras y desplazamientos en x (el peñasco no se mueve) hasta que todo cabe."""
    P = np.vstack([_spec_pts(sp, 7) for sp in crags])
    zmin_c, zmax_c = float(P[:, 2].min()), float(P[:, 2].max())
    cx0 = float((P[:, 0].min() + P[:, 0].max()) / 2)
    cy = float((P[:, 1].min() + P[:, 1].max()) / 2)
    dim = np.ptp(SCAN["mountainside"]["co"], axis=0)

    def build(W0, cx):
        gz = [_ground_under(cx + u, cy + v, zmax_c + 100.0)
              for u in np.linspace(-W0 / 2, W0 / 2, 5) for v in np.linspace(-PED_D0 / 2, PED_D0 / 2, 3)]
        if any(g is None for g in gz):
            return None
        zb0 = min(gz) - PED_BURY
        h = (zmin_c + PED_OVERLAP - zb0 + PED_OVERLAP * (PED_N - 1)) / PED_N
        out = []
        for k in range(PED_N):
            sc = ((W0 * (1 - 0.12 * k)) / dim[0], (PED_D0 * (1 - 0.12 * k)) / dim[1], h / dim[2])
            rz = math.radians(40.0 + 70.0 * k)
            r = _placed("mountainside", Euler((0.0, 0.0, rz)), sc)
            m = (r.min(0) + r.max(0)) / 2
            zb = zb0 + k * (h - PED_OVERLAP)
            loc = (cx - m[0], cy - m[1], zb - r[:, 2].min())
            out.append(scan_spec("mountainside", "hero", loc, rz=rz, s=sc, tag=f"PED_{k}", det=True))
        return out

    for W0 in (PED_W0, 90.0, 70.0, 50.0, 40.0):
        for dx in (0.0, 5.0, 10.0, 15.0, 20.0, 25.0, 30.0):
            specs = build(W0, cx0 + dx)
            if specs is not None and _in_silhouette(cam, crags, specs):
                print("ZOCALO ancho base", W0, "m, desplazamiento x", dx, flush=True)
                return specs
    raise AssertionError("zócalo: ninguna anchura ni desplazamiento queda sobre suelo medido dentro de la silueta")


def _wall_dist(TW, sg, y, hf, hT):
    """Distancia al eje (m) de la cara real de la pared a la altura de la lámina: mediana de rayos horizontales
    desde el eje del cañón a z = -140 y -20 m, en y +-60 m, contra TER_Wall. Sin impacto: hf + 30 (abajo), hT - 5 (arriba)."""
    r = []
    for z in (-140.0, -20.0):
        q = []
        for yy in np.linspace(y - 60.0, y + 60.0, 9):
            cx = float(cx_v(np.array(yy)))
            ok, h, *_ = TW[sg].ray_cast(Vector((cx, float(yy), z)), Vector((sg, 0.0, 0.0)))
            if ok:
                q.append(abs(h.x - cx))
        r.append(float(np.median(q)) if q else (hf + 30.0 if z < -100.0 else hT - 5.0))
    return r[0] - 8.0, max(r[1] - 6.0, r[0] + 10.0)


def wall_specs(TW):
    """Láminas mountainside (malla hero, material de detalle) sobre las caras del cañón: lado izquierdo desde y = 330 m,
    derecho desde y = 300 m, hasta y = 2600 m. Cada lámina: 178 m de alto (inclinada según la distancia medida),
    130-200 m de ancho y 45-65 m de fondo; avanza 62-80 % de su ancho (+70 m con probabilidad 15 %)."""
    rng = np.random.default_rng(WALL_SEED)
    dim = np.ptp(SCAN["mountainside"]["co"], axis=0)
    specs = []
    for sg in (-1.0, 1.0):
        y = 330.0 if sg < 0 else 300.0
        while y < 2600.0:
            g = canyon_geom(np.array([cx_v(np.array(y)) + sg]), np.array([y]))
            hf, hT = float(g["hf"][0]), float(g["hT"][0])
            a0, a1 = _wall_dist(TW, sg, y, hf, hT)
            H = 178.0
            L = math.hypot(H, a1 - a0) * 1.04
            th = math.atan2(a1 - a0, H)
            dx = float(cx_v(np.array(y + 5.0)) - cx_v(np.array(y - 5.0)))
            T = np.array([dx, 10.0]) / math.hypot(dx, 10.0)
            nin = -sg * np.array([T[1], -T[0]])
            sz = L / dim[2]
            W = rng.uniform(130.0, 200.0)
            sx = W / dim[0] * (-1 if rng.random() < 0.5 else 1)
            sy = rng.uniform(45.0, 65.0) / dim[1]
            rz = face_rz(nin) + math.radians(rng.uniform(-10.0, 10.0))
            ry = math.radians(rng.uniform(-6.0, 6.0))
            eul = Euler((-th, ry, rz))
            r = _placed("mountainside", eul, (sx, sy, sz))
            m = (r.min(0) + r.max(0)) / 2
            cx = float(cx_v(np.array(y))) + sg * (a0 + a1) / 2
            loc = (cx - m[0], y - m[1], -83.0 - m[2] + rng.uniform(-6.0, 4.0))
            specs.append(scan_spec("mountainside", "hero", loc, rz=rz, tilt=(-th, ry), s=(sx, sy, sz), det=True))
            y += W * rng.uniform(0.62, 0.8) + (70.0 if rng.random() < 0.15 else 0.0)
    return specs


def _mound_edge(M, a, zc):
    """Radio (m) del borde real de la mesa en el ángulo a: último punto de mound_profile por encima de zc."""
    rs = np.arange(0.4 * M["R"], 1.6 * M["R"], 2.0)
    z, _ = mound_profile(M["x"] + rs * math.cos(a), M["y"] + rs * math.sin(a), M)
    idx = np.nonzero(z > zc)[0]
    return float(rs[idx[-1]]) if idx.size else M["R"]


def mound_specs(rng):
    """Contorno de mesas y buttes: 6-10 láminas por mesa en el sector visible (+-40 grados), una por altura. Todas
    mountainside (malla hero, material de detalle) con la caja de la lámina: alto 1.1 veces M['H'], ancho y fondo
    según la proporción de mountainside, frente hacia fuera, sobresale 8-15 m del borde, fondo 25-40 m, base 10 % enterrada."""
    specs = []
    h = SCAN["mountainside"]["h"]
    dy = SCAN["mountainside"]["dims"][1]
    for M in MOUNDS:
        if M["H"] < 8.0:
            continue
        ring = np.linspace(0.0, 2 * np.pi, 720, endpoint=False)
        X = M["x"] + M["R"] * np.cos(ring)
        Y = M["y"] + M["R"] * np.sin(ring)
        vis = (np.abs(np.arctan2(X, Y)) < math.radians(40.0)) & (np.hypot(X, Y) >= 60.0)
        cand = ring[vis]
        if cand.size == 0:
            continue
        n = int(rng.integers(6, 11))
        pick = cand[np.round(np.linspace(0, cand.size - 1, min(n, cand.size))).astype(int)]
        Hp = 1.1 * M["H"]
        sz = Hp / h
        sx = sz * rng.uniform(0.8, 1.3)
        depth = rng.uniform(25.0, 40.0)
        P = rng.uniform(8.0, 15.0)
        base_z = float(plat_v(np.array([M["x"]]), np.array([M["y"]]))[0]) - 0.10 * Hp
        for a in pick:
            n_out = np.array([math.cos(a), math.sin(a)])
            rc = _mound_edge(M, a, base_z + 0.5 * Hp) + P - 0.5 * depth
            specs.append(scan_spec("mountainside", "hero", (M["x"] + rc * n_out[0], M["y"] + rc * n_out[1], base_z),
                                   rz=face_rz(n_out) + math.radians(rng.uniform(-8, 8)),
                                   tilt=(math.radians(rng.uniform(-5, 5)), 0.0), s=(sx, depth / dy, sz),
                                   mirror=bool(rng.random() < 0.5), det=True))
    return specs


def rim_specs(rng, n):
    """Remate del borde superior: bloques sueltos de 3-8 m, apoyados en el borde de la meseta."""
    specs = []
    if n <= 0:
        return specs
    sg = rng.choice([-1.0, 1.0], n)
    y = rng.uniform(WALL_Y[0], WALL_Y[1], n)
    g = canyon_geom(cx_v(y) + sg, y)
    a = g["hT"] - 2.0 + rng.uniform(0.0, 8.0, n)
    x = cx_v(y) + sg * a
    sz = rng.uniform(3.0, 8.0, n)
    gmin, _, _ = _foot_ground(x, y, 0.5 * sz)
    for k in range(n):
        if np.isfinite(gmin[k]):
            nm = SCAN_BLOCKS[int(rng.integers(len(SCAN_BLOCKS)))]
            specs.append(scan_spec(nm, "lite", (x[k], y[k], gmin[k] - 0.2 * sz[k]), rz=rng.uniform(0, 6.28),
                                   s=sz[k] / SCAN[nm]["maxdim"], mirror=bool(rng.random() < 0.5)))
    return specs


def scree_specs(rng, n):
    """Escombro: 2-14 m (mediana 4 m) al pie de las paredes sobre el talud; densidad máxima contra la pared,
    nunca dentro del cauce (a >= hf + 5) ni a menos de 40 m de la cámara. Siempre LITE."""
    specs = []
    sg = rng.choice([-1.0, 1.0], n)
    y = rng.uniform(WALL_Y[0], 4800.0, n)
    g = canyon_geom(cx_v(y) + sg, y)
    span = np.maximum(g["ht"] - g["hf"] - 6.0, 1.0)
    a = g["hf"] + 5.0 + span * (1.0 - rng.random(n) ** 2.2)
    x = cx_v(y) + sg * a
    far = np.hypot(x, y) >= 40.0
    sz = np.clip(np.exp(np.log(4.0) + 0.55 * rng.standard_normal(n)), 2.0, 14.0)
    gmin, gmax, _ = _foot_ground(x, y, 0.5 * sz)
    nm_i = rng.integers(len(SCAN_BLOCKS), size=n)
    for k in range(n):
        if not (far[k] and np.isfinite(gmin[k])):
            continue
        nm = SCAN_BLOCKS[nm_i[k]]
        specs.append(scan_spec(nm, "lite", (x[k], y[k], gmin[k] - 0.15 * sz[k]), rz=rng.uniform(0, 6.28),
                               tilt=(math.radians(rng.uniform(-4, 4)), math.radians(rng.uniform(-4, 4))),
                               s=sz[k] / SCAN[nm]["maxdim"], mirror=bool(rng.random() < 0.5)))
    return specs


def ledge_specs(rng, n):
    """Repisa del primer plano: bloques escaneados de 1-3 m sobre la losa, a 12 m o más de la cámara."""
    specs = []
    if n <= 0:
        return specs
    x = rng.uniform(-62.0, 62.0, n)
    y = rng.uniform(0.0, 40.0, n)
    _, zone = altura(x, y)
    ok = (zone == 5) & (np.hypot(x, y) >= 12.0)
    x, y = x[ok], y[ok]
    sz = rng.uniform(1.0, 3.0, len(x))
    gmin, _, _ = _foot_ground(x, y, 0.5 * sz)
    for k in range(len(x)):
        if np.isfinite(gmin[k]):
            nm = SCAN_BLOCKS[int(rng.integers(len(SCAN_BLOCKS)))]
            specs.append(scan_spec(nm, "lite", (x[k], y[k], gmin[k] - 0.15 * sz[k]), rz=rng.uniform(0, 6.28),
                                   s=sz[k] / SCAN[nm]["maxdim"], mirror=bool(rng.random() < 0.5)))
    return specs


def _in_channel(x, y):
    """Dentro del cauce: entre el eje y hf (tramo 140-5000 m)."""
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    g = canyon_geom(x, y)
    return (y >= 140.0) & (y <= 5000.0) & (g["a"] < g["hf"])


def _ground_under(x, y, zstart):
    """Primera superficie TER_ bajo (x, y) desde zstart; ignora escaneos y rocas."""
    hit = ter_cast(Vector((float(x), float(y), float(zstart))), Vector((0.0, 0.0, -1.0)))
    return None if hit is None else float(hit[0][2])


def _river_pieces(objs, y0=200.0, y1=5000.0):
    """Piezas cuyo volumen (vértices en mundo) entra en la franja del río (semiancho del río + 1 m) a cualquier
    altura, entre y0 e y1. Mismo semiancho que self_checks: min(RIVER_HW, 0.8 * min(hf L, hf R))."""
    Y = np.arange(0.0, 6000.5, 0.5)
    cx = np.array([f1.cx_of(y) for y in Y])
    hw = np.array([min(f1.RIVER_HW, 0.8 * min(f1.side_profile(f1.CANYON_SEGS["L"], y)[0],
                                              f1.side_profile(f1.CANYON_SEGS["R"], y)[0])) for y in Y]) + 1.0
    n = 0
    for o in objs:
        me = o.data
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get("co", co)
        M = np.array(o.matrix_world)
        W = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        sel = (W[:, 1] >= y0) & (W[:, 1] <= y1)
        if not sel.any():
            continue
        Ws = W[sel]
        if np.any(np.abs(Ws[:, 0] - np.interp(Ws[:, 1], Y, cx)) < np.interp(Ws[:, 1], Y, hw)):
            n += 1
    return n


def scan_checks(scene, cam, n_sample=150):
    """Escaneos y rocas: distancia mínima a CAM_Main, cauce libre, apoyo en una muestra, conteos y triángulos."""
    sc = [o for o in bpy.data.objects if o.name.startswith(("SC_", "ROCK_"))]
    locs = np.array([tuple(o.location) for o in sc])
    cl = np.array(tuple(cam.location))
    dmin = float(np.min(np.linalg.norm(locs - cl, axis=1)))
    assert dmin >= 12.0, f"instancia a {dmin:.2f} m de CAM_Main"
    in_riv = _river_pieces(sc)
    assert in_riv == 0, f"piezas con volumen en la franja del río: {in_riv}"
    lite = [o for o in sc if o.name.startswith("SC_") and o.data.name.endswith("_LITE")
            and 140.0 <= o.location.y <= 5000.0]
    in_ch = 0
    if lite:
        g = canyon_geom(np.array([o.location.x for o in lite]), np.array([o.location.y for o in lite]))
        in_ch = int(np.sum(g["a"] < g["hf"]))
    assert in_ch == 0, f"escombros LITE dentro del suelo del cauce: {in_ch}"
    rng = np.random.default_rng(f1.SEED + 5)
    pick = rng.choice(len(sc), min(n_sample, len(sc)), replace=False)
    floating, nohit, flo_res = 0, 0, {}
    for i in pick:
        o = sc[i]
        if not o.name.startswith("SC_"):
            continue
        # apoyo: el terreno bajo alguna esquina inferior o el centro llega al fondo del objeto (-1 m).
        # Un bloque de pared cuelga de la cara; su origen queda en el aire, por eso no sirve sólo el origen.
        W = [o.matrix_world @ Vector(c) for c in o.bound_box]
        zmin = min(p.z for p in W)
        foot = sorted(W, key=lambda p: p.z)[:4] + [Vector(tuple(o.location))]
        gzs = [_ground_under(p.x, p.y, p.z + 800.0) for p in foot]
        gzs = [g for g in gzs if g is not None]
        if not gzs:
            nohit += 1
        elif max(gzs) < zmin - 1.0:
            floating += 1
            flo_res[o.data.name] = flo_res.get(o.data.name, 0) + 1
    by_lod, by_res = {"hero": 0, "lite": 0}, {}
    for o in sc:
        if o.name.startswith("SC_"):
            nm = o.data.name
            key = "lite" if "_LITE" in nm else "hero"
            by_lod[key] += 1
            res = o.name[3:]
            by_res[res] = by_res.get(res, 0) + 1
    uniq = {}
    for o in sc:
        uniq[o.data.name] = o.data
    tri_u = int(sum(len(m.loops) - 2 * len(m.polygons) for m in uniq.values()))
    tri_i = int(tri_count(sc))
    out = {"instancias_SC": sum(by_lod.values()), "instancias_ROCK": len(sc) - sum(by_lod.values()),
           "por_nivel_SC": by_lod, "por_recurso_SC": by_res, "distancia_min_CAM_m": round(dmin, 2),
           "piezas_en_franja_rio": in_riv, "escombros_LITE_en_suelo_cauce": in_ch, "apoyo_muestra": len(pick), "sin_apoyo_terreno_muestra": floating,
           "sin_suelo_bajo_muestra": nohit, "triangulos_mallas_unicas": tri_u,
           "triangulos_instanciados_SC_mas_ROCK": tri_i, "ampliadas_10x_material_detalle": SCAN_DET_N[0],
           "mallas_unicas": len(uniq)}
    # diagnóstico, no aserción: una pieza de pila apoya en la pieza inferior, no en el terreno
    print("APOYO_TERRENO_MUESTRA sin_superficie_bajo_base", floating, flo_res, "sin_rayo", nohit, flush=True)
    return out


# ---------------- Cañón, horizonte y suelo lejano ----------------
def horizon_geo():
    """Crestas bajas e irregulares sobre el horizonte (≤0.4 grados; ~0.12 dentro de la banda de la estrella).
    Geometría propia; sólo toma de fase 1 la cámara y el azimut de la estrella."""
    xs = np.linspace(-PM, PM, 480)
    d = np.hypot(xs, RIDGE_Y)
    az = np.degrees(np.arctan2(xs, RIDGE_Y))
    band = (az > f1.STAR_AZ_DEG - 14.0) & (az < f1.STAR_AZ_DEG + 14.0)
    el = -0.45 + 0.55 * fbm(np.stack([xs / 600.0, np.zeros_like(xs), np.zeros_like(xs) + 4.0], -1), 4) \
        + 0.20 * fbm(np.stack([xs / 140.0, np.zeros_like(xs), np.zeros_like(xs) + 9.0], -1), 3)
    el = np.clip(el, -0.8, 0.38)
    el = np.where(band, np.minimum(el, 0.12), el)
    zc = f1.CAM_Z + d * np.tan(np.radians(el))
    zc = np.maximum(zc, 2.0)
    Vf = np.stack([xs, np.full_like(xs, RIDGE_Y), np.zeros_like(xs)], -1)
    Vc = np.stack([xs, np.full_like(xs, RIDGE_Y), zc], -1)
    Vb = np.stack([xs, np.full_like(xs, RIDGE_Y + 1500.0), zc * 0.3], -1)
    V = np.concatenate([Vf, Vc, Vb])
    n = len(xs)
    a = np.arange(n - 1)
    F1 = np.stack([a, a + 1, a + n + 1, a + n], -1)
    F2 = np.stack([a + n, a + n + 1, a + 2 * n + 1, a + 2 * n], -1)
    F = np.vstack([F1, F2])
    flat = np.full(len(F), I_ASH, np.int32)
    return V, [(F, flat, False)]


def far_ground_geo():
    xs = np.linspace(-PM, PM, 60)
    ys = np.linspace(15000.0, 60000.0, 40)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    Z = 2.0 * (vnoise(np.stack([X.ravel() / 900.0, Y.ravel() / 900.0, np.zeros(X.size)], -1)) - 0.5)
    V = np.stack([X.ravel(), Y.ravel(), Z], -1)
    I, J = np.meshgrid(np.arange(len(xs) - 1), np.arange(len(ys) - 1), indexing="ij")
    I, J = I.ravel(), J.ravel()
    a = I * len(ys) + J
    b = (I + 1) * len(ys) + J
    F = np.stack([a, a + 1, b + 1, b], -1)
    return V, [(F, np.full(len(F), I_ASH, np.int32), False)]


# ---------------- Materiales (nodos, triplanar en metros) ----------------
def link_or_set(nt, src, dst):
    if isinstance(src, bpy.types.NodeSocket):
        nt.links.new(src, dst)
    else:
        dst.default_value = src


def node(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        setattr(n, k, v)
    return n


def mth(nt, op, a, b=None):
    n = node(nt, "ShaderNodeMath", operation=op)
    link_or_set(nt, a, n.inputs[0])
    if b is not None:
        link_or_set(nt, b, n.inputs[1])
    return n.outputs[0]


def mixc(nt, fac, a, b, blend="MIX"):
    n = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type=blend)
    link_or_set(nt, fac, n.inputs[0])
    link_or_set(nt, a, n.inputs[6])
    link_or_set(nt, b, n.inputs[7])
    return n.outputs[2]


def mixf(nt, fac, a, b):
    n = node(nt, "ShaderNodeMix", data_type="FLOAT")
    link_or_set(nt, fac, n.inputs[0])
    link_or_set(nt, a, n.inputs[2])
    link_or_set(nt, b, n.inputs[3])
    return n.outputs[0]


def maprange(nt, val, lo, hi, tlo, thi):
    n = node(nt, "ShaderNodeMapRange", clamp=True)
    link_or_set(nt, val, n.inputs[0])
    n.inputs[1].default_value = lo
    n.inputs[2].default_value = hi
    n.inputs[3].default_value = tlo
    n.inputs[4].default_value = thi
    return n.outputs[0]


def weights(nt, nrm):
    """Pesos triplanares normalizados (wx, wy, wz) a partir de la normal de la malla."""
    ab = node(nt, "ShaderNodeVectorMath", operation="ABSOLUTE")
    nt.links.new(nrm, ab.inputs[0])
    pw = node(nt, "ShaderNodeVectorMath", operation="POWER")
    nt.links.new(ab.outputs[0], pw.inputs[0])
    pw.inputs[1].default_value = (4.0, 4.0, 4.0)
    sp = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(pw.outputs[0], sp.inputs[0])
    wx, wy, wz = sp.outputs[0], sp.outputs[1], sp.outputs[2]
    s = mth(nt, "ADD", mth(nt, "ADD", wx, wy), wz)
    return mth(nt, "DIVIDE", wx, s), mth(nt, "DIVIDE", wy, s), mth(nt, "DIVIDE", wz, s)


def tri_planar(nt, pos, wts, img, scale, want_color=True):
    """Muestra una textura en los tres planos (XY, XZ, YZ) a escala 1/tile metros y las mezcla."""
    mp = node(nt, "ShaderNodeMapping", vector_type="POINT")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(pos, mp.inputs["Vector"])
    sp = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(mp.outputs["Vector"], sp.inputs[0])
    outs = []
    for a_i, b_i in ((0, 1), (0, 2), (1, 2)):
        cb = node(nt, "ShaderNodeCombineXYZ")
        nt.links.new(sp.outputs[a_i], cb.inputs[0])
        nt.links.new(sp.outputs[b_i], cb.inputs[1])
        im = node(nt, "ShaderNodeTexImage", image=img, interpolation="Linear", extension="REPEAT")
        nt.links.new(cb.outputs[0], im.inputs[0])
        outs.append(im.outputs[0])
    wx, wy, wz = wts
    frac = mth(nt, "DIVIDE", wy, mth(nt, "ADD", wy, wz))
    m1 = mixc(nt, frac, outs[0], outs[1])
    out = mixc(nt, wx, m1, outs[2])
    if want_color:
        return out
    return _red(nt, out)


def _red(nt, col):
    sc = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(col, sc.inputs[0])
    return sc.outputs[0]


def haze_wrap(nt, bsdf_out):
    """Neblina propia de esta fase: misma rampa de distancia que la de fase 1 (0 a 100 m, 0.10 a 1 km,
    0.22 a 3 km, 0.42 a 12 km), con su propio material; no reutiliza el de fase 1."""
    cam = node(nt, "ShaderNodeCameraData")
    ramp = node(nt, "ShaderNodeValToRGB")
    stops = [(0.0, 0.0), (100.0, 0.0), (1000.0, 0.10), (3000.0, 0.22), (12000.0, 0.42)]
    els = ramp.color_ramp.elements
    els[0].position = stops[0][0] / 12000.0
    els[0].color = (0.0, 0.0, 0.0, stops[0][1])
    els[1].position = stops[-1][0] / 12000.0
    els[1].color = (stops[-1][1],) * 4
    for d_, v in stops[1:-1]:
        e = els.new(d_ / 12000.0)
        e.color = (v, v, v, v)
    nt.links.new(mth(nt, "DIVIDE", cam.outputs["View Distance"], 12000.0), ramp.inputs["Fac"])
    em = node(nt, "ShaderNodeEmission")
    em.inputs["Color"].default_value = f1.hex_lin(f1.HAZE_HEX)
    em.inputs["Strength"].default_value = 1.0
    mix = node(nt, "ShaderNodeMixShader")
    nt.links.new(ramp.outputs["Alpha"], mix.inputs[0])
    nt.links.new(bsdf_out, mix.inputs[1])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    out = node(nt, "ShaderNodeOutputMaterial")
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    return m, nt


def basalt_core(nt, tex, sulphur=False):
    """Basalto carbonizado: difuso + rugosidad + relieve (bump) con 3 escalas (2.5, 25, 180 m) por distancia."""
    geo = node(nt, "ShaderNodeNewGeometry")
    pos, nrm = geo.outputs["Position"], geo.outputs["Normal"]
    wts = weights(nt, nrm)
    cam = node(nt, "ShaderNodeCameraData")
    d = cam.outputs["View Distance"]
    scales = (1.0 / 2.5, 1.0 / 25.0, 1.0 / 180.0)
    dif = [tri_planar(nt, pos, wts, tex["diff"], s, True) for s in scales]
    rgh = [tri_planar(nt, pos, wts, tex["rough"], s, False) for s in scales]
    dsp = [tri_planar(nt, pos, wts, tex["disp"], s, False) for s in scales]
    f_mid = maprange(nt, d, 25.0, 90.0, 0.0, 1.0)
    f_far = maprange(nt, d, 300.0, 900.0, 0.0, 1.0)
    col = mixc(nt, f_far, mixc(nt, f_mid, dif[0], dif[1]), dif[2])
    col = mixc(nt, 1.0, col, BASALT_GAIN, blend="MULTIPLY")
    rough_raw = mixf(nt, f_far, mixf(nt, f_mid, rgh[0], rgh[1]), rgh[2])
    rough = maprange(nt, rough_raw, 0.0, 1.0, 0.38, 0.70)
    height = mixf(nt, f_far, mixf(nt, f_mid, dsp[0], dsp[1]), dsp[2])
    # desgaste de paredes: juntas horizontales (bandas por z, sólo en caras empinadas) y valor por columna +-15 %
    sn = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(nrm, sn.inputs[0])
    steep = maprange(nt, sn.outputs[2], 0.45, 0.85, 1.0, 0.0)
    pz = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(pos, pz.inputs[0])
    nzj = node(nt, "ShaderNodeTexNoise", noise_dimensions="3D")
    nzj.inputs["Scale"].default_value = 0.25
    nzj.inputs["Detail"].default_value = 2.0
    nt.links.new(pos, nzj.inputs["Vector"])
    rowp = mth(nt, "ADD", mth(nt, "MULTIPLY", pz.outputs[2], 0.4), mth(nt, "MULTIPLY", nzj.outputs["Fac"], 0.8))
    joint = maprange(nt, mth(nt, "FLOORED_MODULO", rowp, 1.0), 0.0, 0.07, 0.55, 1.0)
    joint = mixf(nt, steep, 1.0, joint)
    vor = node(nt, "ShaderNodeTexVoronoi", feature="F1")
    vor.inputs["Scale"].default_value = 1.0 / 11.0
    nt.links.new(pos, vor.inputs["Vector"])
    cellv = maprange(nt, _red(nt, vor.outputs["Color"]), 0.0, 1.0, 0.85, 1.15)
    wear = mth(nt, "MULTIPLY", joint, cellv)
    wc = node(nt, "ShaderNodeCombineColor")
    for k_ in range(3):
        nt.links.new(wear, wc.inputs[k_])
    col = mixc(nt, 1.0, col, wc.outputs[0], blend="MULTIPLY")
    if sulphur:
        vor = node(nt, "ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        vor.inputs["Scale"].default_value = 0.25
        nt.links.new(pos, vor.inputs["Vector"])
        vein = maprange(nt, vor.outputs["Distance"], 0.0, 0.03, 1.0, 0.0)
        col = mixc(nt, mth(nt, "MULTIPLY", vein, 0.25), col, f1.hex_lin(SULPHUR_HEX))
    bump = node(nt, "ShaderNodeBump")
    bstr = mixf(nt, f_far, mixf(nt, f_mid, 1.4, 0.7), 0.3)
    # relieve más fuerte en caras empinadas (x1.0 en plano, x2.2 en pared): aristas con brillo
    nt.links.new(mth(nt, "MULTIPLY", bstr, mth(nt, "ADD", 1.0, mth(nt, "MULTIPLY", steep, 1.2))), bump.inputs["Strength"])
    nt.links.new(mixf(nt, f_far, mixf(nt, f_mid, 0.05, 0.5), 4.0), bump.inputs["Distance"])
    nt.links.new(height, bump.inputs["Height"])
    bs = node(nt, "ShaderNodeBsdfPrincipled")
    nt.links.new(col, bs.inputs["Base Color"])
    flat = maprange(nt, sn.outputs[2], 0.8, 0.95, 0.0, 1.0)     # 1 en caras llanas (normal z > 0.95)
    nt.links.new(mixf(nt, flat, rough, 0.9), bs.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    nt.links.new(mixf(nt, flat, 0.5, 0.15), bs.inputs["Specular IOR Level"])
    return bs.outputs["BSDF"], pos, nrm, height


def make_materials(tex):
    mats = {}
    m, nt = new_mat("M_CHARRED_BASALT")
    bsdf, _, _, _ = basalt_core(nt, tex)
    haze_wrap(nt, bsdf)
    mats["M_CHARRED_BASALT"] = m
    # M_ASH_COVERED_SCORIA: ceniza en superficies casi horizontales, sólo en huecos y con parches de ruido
    m, nt = new_mat("M_ASH_COVERED_SCORIA")
    bsdf, pos, nrm, hgt = basalt_core(nt, tex)
    ash = node(nt, "ShaderNodeBsdfPrincipled")
    ash.inputs["Base Color"].default_value = f1.hex_lin(ASH_HEX)
    ash.inputs["Roughness"].default_value = 0.90
    ash.inputs["Specular IOR Level"].default_value = 0.15
    ab = node(nt, "ShaderNodeBump")
    ab.inputs["Strength"].default_value = 1.2
    ab.inputs["Distance"].default_value = 0.05
    nt.links.new(hgt, ab.inputs["Height"])
    nt.links.new(ab.outputs["Normal"], ash.inputs["Normal"])
    nz = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(nrm, nz.inputs[0])
    slope = maprange(nt, nz.outputs[2], 0.70, 0.80, 0.0, 1.0)
    hollow = maprange(nt, hgt, 0.42, 0.56, 1.0, 0.0)
    nzn = node(nt, "ShaderNodeTexNoise", noise_dimensions="3D")
    nzn.inputs["Scale"].default_value = 0.35
    nzn.inputs["Detail"].default_value = 5.0
    nt.links.new(pos, nzn.inputs["Vector"])
    patch = maprange(nt, nzn.outputs["Fac"], 0.42, 0.60, 0.0, 1.0)
    mask = mth(nt, "MULTIPLY", slope, mth(nt, "MULTIPLY", patch, mth(nt, "ADD", 0.35, mth(nt, "MULTIPLY", hollow, 0.65))))
    mx = node(nt, "ShaderNodeMixShader")
    nt.links.new(mask, mx.inputs[0])
    nt.links.new(bsdf, mx.inputs[1])
    nt.links.new(ash.outputs["BSDF"], mx.inputs[2])
    haze_wrap(nt, mx.outputs[0])
    mats["M_ASH_COVERED_SCORIA"] = m
    # M_GLASSY_OBSIDIAN: negro, rugosidad 0.30, especular 0.5 y microrrelieve
    m, nt = new_mat("M_GLASSY_OBSIDIAN")
    geo = node(nt, "ShaderNodeNewGeometry")
    nzo = node(nt, "ShaderNodeTexNoise", noise_dimensions="3D")
    nzo.inputs["Scale"].default_value = 0.4
    nzo.inputs["Detail"].default_value = 3.0
    nt.links.new(geo.outputs["Position"], nzo.inputs["Vector"])
    nzf = node(nt, "ShaderNodeTexNoise", noise_dimensions="3D")
    nzf.inputs["Scale"].default_value = 9.0
    nzf.inputs["Detail"].default_value = 5.0
    nt.links.new(geo.outputs["Position"], nzf.inputs["Vector"])
    bs = node(nt, "ShaderNodeBsdfPrincipled")
    bs.inputs["Base Color"].default_value = f1.hex_lin("#0B0A09")
    nt.links.new(maprange(nt, nzo.outputs["Fac"], 0.3, 0.7, 0.30, 0.32), bs.inputs["Roughness"])
    bs.inputs["Specular IOR Level"].default_value = 0.5
    ob_ = node(nt, "ShaderNodeBump")
    ob_.inputs["Strength"].default_value = 0.25
    ob_.inputs["Distance"].default_value = 0.01
    nt.links.new(nzf.outputs["Fac"], ob_.inputs["Height"])
    nt.links.new(ob_.outputs["Normal"], bs.inputs["Normal"])
    haze_wrap(nt, bs.outputs["BSDF"])
    mats["M_GLASSY_OBSIDIAN"] = m
    # M_SULFUR_BASALT_DEPOSIT: basalto con vetas amarillas, sólo en bordes de cráter
    m, nt = new_mat("M_SULFUR_BASALT_DEPOSIT")
    bsdf, _, _, _ = basalt_core(nt, tex, sulphur=True)
    haze_wrap(nt, bsdf)
    mats["M_SULFUR_BASALT_DEPOSIT"] = m
    return mats


# ---------------- Escena ----------------
def remove_blk():
    for ob in list(bpy.data.objects):
        if ob.name.startswith(("BLK_", "TER_", "ROCK_")):
            me = ob.data if ob.type == "MESH" else None
            bpy.data.objects.remove(ob, do_unlink=True)
            if me is not None and me.users == 0:
                bpy.data.meshes.remove(me)
    for name in ("M_BLOCKOUT_Basalt", "M_BLOCKOUT_Foreground"):
        m = bpy.data.materials.get(name)
        if m is not None and m.users == 0:
            bpy.data.materials.remove(m)


def fg_disp_sampler(path):
    """Mapa de desplazamiento (dark_rock disp) como matriz 2D en [0,1]."""
    img = bpy.data.images.load(path, check_existing=True)
    arr = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape(img.size[1], img.size[0], 4)[:, :, 0].copy()


def setup_render(scene, samples):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.render.resolution_x, scene.render.resolution_y = f1.RES
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False


def render_to(scene, path, samples):
    scene.cycles.samples = samples
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDER OK:", path, flush=True)


def tri_count(objs):
    """Triángulos: cada polígono de k lados aporta k-2 (suma = bucles - 2 * polígonos)."""
    t = 0
    for ob in objs:
        me = ob.data
        t += len(me.loops) - 2 * len(me.polygons)
    return t


def load_pixels(path):
    """RGB en [0,1] tal como están en el PNG (sRGB), fila 0 arriba."""
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    arr = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(arr)
    bpy.data.images.remove(im)
    return arr.reshape(h, w, 4)[::-1, :, :3]


def block_mean(img, by, bx):
    h, w = img.shape[0] // by * by, img.shape[1] // bx * bx
    return img[:h, :w].reshape(h // by, by, w // bx, bx, -1).mean((1, 3))


def ray_hit_grid(scene, cam, nx=160, ny=90):
    """Máscara (ny, nx) de rayos de cámara que golpean TER_ o ROCK_ (cielo = False)."""
    dg = bpy.context.evaluated_depsgraph_get()
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    out = np.zeros((ny, nx), bool)
    for j in range(ny):
        for i in range(nx):
            lx = x0 + (x1 - x0) * (i + 0.5) / nx
            ly = y1 - (y1 - y0) * (j + 0.5) / ny
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = scene.ray_cast(dg, cam.location, d)
            out[j, i] = bool(hit[0] and hit[4] is not None and hit[4].name.startswith(("TER_", "ROCK_")))
    return out


def tune_fill(scene, cam, key, fill, out, samples, start_energy):
    """Ajusta sólo la energía de FILL_Sky hasta que las sombras de cañón y peñasco caigan en los rangos
    RGB pedidos. Sombra = píxel sin luz de KEY (diferencia con KEY apagado) y dentro de terreno."""
    res = (640, 360)
    old = (f1.RES[0], f1.RES[1])
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    hit = ray_hit_grid(scene, cam)
    fill.data.energy = start_energy
    k_en = key.data.energy
    p_a = os.path.join(out, "tune_all.png")
    p_b = os.path.join(out, "tune_keyoff.png")
    render_to(scene, p_a, samples)
    key.data.energy = 0.0
    render_to(scene, p_b, samples)
    key.data.energy = k_en
    A = block_mean(load_pixels(p_a), 4, 4)
    B = block_mean(load_pixels(p_b), 4, 4)
    lit = (A.mean(-1) - B.mean(-1)) > 0.02
    shadow = (~lit) & hit
    ny, nx = shadow.shape
    crag = np.zeros_like(shadow)
    crag[int(0.30 * ny):int(0.95 * ny), :int(0.30 * nx)] = True
    canyon = np.zeros_like(shadow)
    canyon[int(0.55 * ny):int(0.93 * ny), int(0.30 * nx):int(0.70 * nx)] = True
    mask = shadow & (crag | canyon)
    history = []
    E = start_energy
    for it in range(4):
        fill.data.energy = E
        p = os.path.join(out, f"tune_{it}.png")
        render_to(scene, p, samples)
        A = block_mean(load_pixels(p), 4, 4)
        mean = np.array([A[mask][:, c].mean() * 255.0 for c in range(3)])
        history.append({"energy": E, "rgb_mean": [round(float(v), 2) for v in mean], "pixels": int(mask.sum())})
        print("TUNE", history[-1], flush=True)
        if all(lo <= v <= hi for v, (lo, hi) in zip(mean, TARGET_RGB)):
            break
        lin_meas = float(np.mean((mean / 255.0) ** 2.2))
        lin_tgt = float(np.mean([(lo + hi) / 2 for lo, hi in TARGET_RGB]) / 255.0) ** 2.2
        E = E * lin_tgt / max(lin_meas, 1e-6)
    scene.render.resolution_x, scene.render.resolution_y = old
    fill.data.energy = history[-1]["energy"] if history else start_energy
    return history


def material_indices(obj):
    """Índice de material de cada cara de una malla (numpy, sin bucle en Python)."""
    me = obj.data
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("material_index", mi)
    return mi


def check_blend(path):
    """Comprobación en proceso nuevo: abre el .blend, exige rutas de textura relativas que carguen,
    varios materiales en TER_Relief y la presencia de TER_Columns."""
    bpy.ops.wm.open_mainfile(filepath=path)
    imgs = {im.name: list(im.size) for im in bpy.data.images if im.type != "RENDER_RESULT"}
    files = {im.name: im.filepath for im in bpy.data.images if im.type != "RENDER_RESULT" and im.source == "FILE"}
    assert files and all(p.startswith("//") for p in files.values()), f"rutas de textura no relativas: {files}"
    assert all(v[0] > 0 and v[1] > 0 for v in imgs.values()), f"imágenes que no cargan: {imgs}"
    ter = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    idx = sorted({int(k) for k in material_indices(bpy.data.objects["TER_Relief"])})
    assert len(idx) > 1, f"TER_Relief usa un solo material: {idx}"
    assert "TER_Columns" in bpy.data.objects, "falta TER_Columns"
    out = {"images": imgs, "image_paths": files, "image_size_ok": True, "ter_objects": len(ter),
           "triangles": tri_count(ter), "relief_material_indices": idx,
           "materials": sorted(m.name for m in bpy.data.materials),
           "blk_leftover": [o.name for o in bpy.data.objects if o.name.startswith("BLK_")],
           "human_hidden_in_render": bpy.data.objects["GUIDE_Human_1m80"].hide_render}
    print("CHECK_JSON " + json.dumps(out, ensure_ascii=False, indent=1), flush=True)
    return out


def backface_check(scene, cam):
    """Caras invertidas visibles: el primer impacto de cada rayo de cámara tiene normal que mira a la cámara.
    TER_ a 160 x 90 (rápido); escaneos y rocas con la escena completa a 64 x 36 (el coste crece con los objetos)."""
    dg = bpy.context.evaluated_depsgraph_get()
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    out = {"TER": 0, "SC_ROCK": 0, "by_object": {}}
    for nx, ny, scene_rays in ((160, 90, False), (64, 36, True)):
        for j in range(ny):
            for i in range(nx):
                lx = x0 + (x1 - x0) * (i + 0.5) / nx
                ly = y1 - (y1 - y0) * (j + 0.5) / ny
                d = (M @ Vector((lx, ly, -1.0))).normalized()
                if not scene_rays:
                    hit = ter_cast(cam.location, d)
                    if hit is not None and hit[1].dot(d) > 0.0:
                        out["TER"] += 1
                        out["by_object"][hit[2].name] = out["by_object"].get(hit[2].name, 0) + 1
                else:
                    hit = scene.ray_cast(dg, cam.location, d)
                    if hit[0] and hit[4] is not None and hit[4].name.startswith(("SC_", "ROCK_")) and hit[2].dot(d) > 0.0:
                        out["SC_ROCK"] += 1
                        out["by_object"][hit[4].name] = out["by_object"].get(hit[4].name, 0) + 1
    return out


def self_checks(scene, cam, before, after, ter, rstat, nprisms):
    """Autocomprobaciones: cámara/estrella/KEY iguales a fase 1, rayos traseros, río libre, cumbres, materiales."""
    res = {}
    # el .blend se ha vuelto a abrir y la malla hero (sin instancias) ya no existe: se comprueba la copia DET usada
    mh = SCAN["mountainside"]
    me_h = bpy.data.meshes["SCAN_mountainside_DET"]
    mi = np.empty(len(me_h.polygons), np.int32)
    me_h.polygons.foreach_get("material_index", mi)
    assert int((mi == 1).sum()) == mh["faldon"], f"caras del faldón con índice 1: {int((mi == 1).sum())} != {mh['faldon']}"
    assert me_h.materials[1].name == "M_CHARRED_BASALT", f"ranura 1 del faldón: {me_h.materials[1].name}"
    res["faldon_caras_slot1"] = mh["faldon"]
    for k in before:
        a, b = before[k], after[k]
        if isinstance(a, list):
            assert all(abs(x - y) < 1e-5 for x, y in zip(a, b)), f"{k} cambió: {a} -> {b}"
        else:
            assert abs(a - b) < 1e-6, f"{k} cambió: {a} -> {b}"
    res["cam_star_key_equal_phase1"] = True
    assert not [o.name for o in bpy.data.objects if o.name.startswith("BLK_")], "quedan BLK_"
    res["blk_leftovers"] = 0
    bf = backface_check(scene, cam)
    res["camera_rays_backface_TER_of_14400"] = bf["TER"]
    res["camera_rays_backface_by_object"] = bf["by_object"]
    res["camera_rays_backface_SC_ROCK_of_2304"] = bf["SC_ROCK"]
    assert bf["TER"] == 0, f"caras invertidas visibles en terreno: {bf}"
    print("BACKFACE_SC_ROCK_DIAG", bf["SC_ROCK"], "de 2304 rayos; objetos:", len(bf["by_object"]), flush=True)
    # río: ningún vértice del relieve dentro de la huella del río sube más de 1.6 m por encima del fondo
    me = bpy.data.objects["TER_Relief"].data
    vv = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", vv)
    vv = vv.reshape(-1, 3)
    inside = 0
    for x, y, z in vv:
        if 200.0 <= y <= 5000.0:
            cxy = f1.cx_of(y)
            hw = min(f1.RIVER_HW, 0.8 * min(f1.side_profile(f1.CANYON_SEGS["L"], y)[0],
                                              f1.side_profile(f1.CANYON_SEGS["R"], y)[0]))
            if abs(x - cxy) < hw and z > f1.FLOOR_Z * f1.k_of(y) + 1.6:
                inside += 1
    res["vertices_above_river_floor_in_footprint"] = inside
    assert inside == 0, f"vértices del relieve dentro de la huella del río: {inside}"
    idx_rel = sorted({int(k) for k in material_indices(bpy.data.objects["TER_Relief"])})
    assert len(idx_rel) > 1, f"TER_Relief: un solo índice de material: {idx_rel}"
    res["relief_material_indices"] = idx_rel
    used = set()
    for o in ter:
        for sl in o.material_slots:
            if sl.material:
                used.add(sl.material.name)
    res["materials_used"] = sorted(n for n in M_NAMES if n in used)
    assert set(M_NAMES) <= used, f"materiales sin usar: {set(M_NAMES) - used}"
    summits = {}
    for V in VOLC[:4]:
        co = world_to_camera_view(scene, cam, Vector((V["x"], V["y"], V["H"])))
        summits[V["name"].replace("BLK_", "TER_")] = [round(co.x, 3), round(co.y, 3), round(co.z, 1)]
    res["volcano_summits_ndc_x_y_depth"] = summits
    res["relief"] = rstat
    res["prisms_TER_Columns"] = nprisms
    res["triangles_TER"] = tri_count(ter)
    assert res["triangles_TER"] <= 10_000_000, f"presupuesto de triángulos superado: {res['triangles_TER']}"
    return res


def min_hit_dist(scene, cam, nx=160, ny=90):
    """Distancia mínima (m) desde la cámara a cualquier impacto de TER_ en el encuadre (rayos de 160 x 90)."""
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    best = 1e9
    for j in range(ny):
        for i in range(nx):
            lx = x0 + (x1 - x0) * (i + 0.5) / nx
            ly = y1 - (y1 - y0) * (j + 0.5) / ny
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = ter_cast(cam.location, d)
            if hit is not None:
                best = min(best, (hit[0] - cam.location).length)
    return best


def wall_hit_pct(scene, cam, tag):
    """Rayos que caen en la sección de pared (CL_WALL): % que golpean la lámina TER_Wall y % que golpean relieve."""
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    names, pts = [], []
    for j in range(90):
        for i in range(160):
            lx = x0 + (x1 - x0) * (i + 0.5) / 160
            ly = y1 - (y1 - y0) * (j + 0.5) / 90
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = ter_cast(cam.location, d)
            if hit is not None and hit[2].name.startswith(("TER_Relief", "TER_Wall", "TER_Columns")):
                names.append(hit[2].name)
                pts.append((hit[0].x, hit[0].y))
    if not pts:
        print(f"PARED_LISA {tag}: sin impactos", flush=True)
        return None
    xs, ys = np.array(pts).T
    band = np.isin(cliff_code(xs, ys), (CL_WALL, CL_MOUND))
    nm = np.array(names)
    tot = max(int(band.sum()), 1)
    wall = int((band & np.char.startswith(nm, "TER_Wall")).sum())
    rel = int((band & (nm == "TER_Relief")).sum())
    print(f"PARED_LISA {tag}: relieve liso {100.0 * rel / tot:.1f} %, lámina {100.0 * wall / tot:.1f} % de {tot} rayos de pared", flush=True)
    return 100.0 * wall / tot


def _world_verts(o, step=1):
    co = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("co", co)
    W = co.reshape(-1, 3)[::step]
    return W @ np.array(o.matrix_world)[:3, :3].T + np.array(o.matrix_world)[:3, 3]


def crag_group_checks(scene, cam):
    """Peñasco con zócalo, en CAM_Main: (1) ningún vértice del zócalo en las filas del peñasco sale de su rango
    horizontal ni queda delante de él; (2) la pieza inferior del zócalo está enterrada >= 15 m bajo el suelo medido
    bajo su huella; (3) cada pieza corta en altura con otra o con el terreno. Devuelve los números."""
    crag = [o for o in bpy.data.objects if o.name.startswith("SC_CRAG_")]
    ped = sorted([o for o in bpy.data.objects if o.name.startswith("SC_PED_")], key=lambda o: o.location.z)
    assert crag and ped, "peñasco o zócalo ausentes"
    def proj(W):
        return np.array([tuple(world_to_camera_view(scene, cam, Vector(p))) for p in W])
    Pc = np.vstack([proj(_world_verts(o, 9)) for o in crag])
    Pp = np.vstack([proj(_world_verts(o, 9)) for o in ped])
    cx0, cx1 = Pc[:, 0].min(), Pc[:, 0].max()
    cy0, cy1 = Pc[:, 1].min(), Pc[:, 1].max()
    cdep = Pc[:, 2].min()
    rows = (Pp[:, 1] >= cy0) & (Pp[:, 1] <= cy1)
    out_x = int(np.sum(rows & ((Pp[:, 0] < cx0) | (Pp[:, 0] > cx1))))
    inside = (Pp[:, 0] >= cx0) & (Pp[:, 0] <= cx1) & rows
    in_front = int(np.sum(inside & (Pp[:, 2] < cdep)))
    assert out_x == 0, f"zócalo fuera de la silueta del peñasco en CAM_Main: {out_x} vértices"
    assert in_front == 0, f"zócalo delante del peñasco en CAM_Main: {in_front} vértices"
    boxes = []
    for o in crag + ped:
        W = _world_verts(o, 1)
        boxes.append((o.name, W[:, 2].min(), W[:, 2].max(), W[:, 0].mean(), W[:, 1].mean()))
    gb = [g for g in _ped_ground(ped)]
    assert boxes[len(crag)][1] <= min(gb) - PED_BURY_CHECK, "zócalo no enterrado 15 m bajo el suelo medido"
    untouched = []
    for i, (n, a, b, x, y) in enumerate(boxes):
        meet = any(min(b, bj) - max(a, aj) > 0.0 for j, (_, aj, bj, _, _) in enumerate(boxes) if j != i)
        g = _ground_under(x, y, 1e4)
        if not meet and (g is None or a >= g):
            untouched.append(n)
    assert not untouched, f"piezas sin contacto en altura: {untouched}"
    return {"zocalo_vertices_fuera_silueta": out_x, "zocalo_vertices_delante": in_front,
            "zocalo_piezas": len(ped), "zocalo_enterrado_min_m": round(min(gb) - boxes[len(crag)][1], 2)}


PED_BURY_CHECK = 15.0


def _ped_ground(ped):
    """Suelo medido bajo la huella de cada pieza del zócalo (rejilla), para la comprobación de enterramiento."""
    out = []
    for o in ped:
        W = _world_verts(o, 97)
        x0, x1, y0, y1 = W[:, 0].min(), W[:, 0].max(), W[:, 1].min(), W[:, 1].max()
        for u in np.linspace(x0, x1, 5):
            for v in np.linspace(y0, y1, 3):
                g = _ground_under(u, v, W[:, 2].max() + 100.0)
                if g is not None:
                    out.append(g)
    return out


def crag_side_render(scene, cam, path, samples):
    """Render lateral del peñasco desde una cámara temporal, a 260 m perpendicular a la visual de CAM_Main."""
    crag = [o for o in bpy.data.objects if o.name.startswith("SC_CRAG_") or o.name.startswith("SC_PED_")]
    P = np.vstack([_world_verts(o, 9) for o in crag])
    C0 = Vector(((P[:, 0].min() + P[:, 0].max()) / 2, (P[:, 1].min() + P[:, 1].max()) / 2,
                 (P[:, 2].min() + P[:, 2].max()) / 2))
    v = Vector((C0.x - cam.location.x, C0.y - cam.location.y, 0.0)).normalized()
    loc = C0 + Vector((-v.y, v.x, 0.0)) * 260.0
    cd = bpy.data.cameras.new("TMP_Side_Cam")
    cd.lens, cd.sensor_width, cd.clip_end = 35.0, 36.0, 60000.0
    ob = bpy.data.objects.new("TMP_Side_Cam", cd)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (C0 - loc).to_track_quat("-Z", "Y").to_euler()
    scene.camera = ob
    render_to(scene, path, samples)
    scene.camera = cam
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.cameras.remove(cd)


def crag_frame_check(scene, cam, nx=160, ny=90):
    """Comprobación por rayos desde CAM_Main (diagnóstico): extensión del peñasco SC_CRAG_ en el encuadre."""
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    dg = bpy.context.evaluated_depsgraph_get()
    hits = np.zeros((ny, nx), bool)
    for j in range(ny):
        for i in range(nx):
            lx = x0 + (x1 - x0) * (i + 0.5) / nx
            ly = y1 - (y1 - y0) * (j + 0.5) / ny
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = scene.ray_cast(dg, cam.location, d)
            if hit[0] and hit[4] is not None and hit[4].name.startswith("SC_CRAG_"):
                hits[j, i] = True
    if not hits.any():
        out = {"peñasco_visible": False}
    else:
        cols, rows = np.where(hits.any(0))[0], np.where(hits.any(1))[0]
        out = {"peñasco_visible": True, "borde_izq_frac": round(float(cols.min()) / nx, 3),
               "borde_der_frac": round((float(cols.max()) + 1.0) / nx, 3),
               "cima_desde_arriba_frac": round((float(rows.min()) + 0.5) / ny, 3),
               "pixeles_peñasco_de_%d" % (nx * ny): int(hits.sum())}
    print("PENASCO_FRAME", out, flush=True)
    return out


def main():
    global TER_OBJS
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", default="")
    ap.add_argument("--tex", default="")
    ap.add_argument("--ph", default="", help="carpeta ph/ con los escaneos CC0 de Poly Haven")
    ap.add_argument("--out", default="")
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--check", default="")
    ap.add_argument("--nth", type=int, default=2000)
    ap.add_argument("--nr", type=int, default=1300)
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--quick", action="store_true", help="sólo render principal")
    ap.add_argument("--tune-fill", action="store_true", help="ajusta FILL_Sky a los rangos de sombra")
    ap.add_argument("--fill-energy", type=float, default=FILL_ENERGY)
    ap.add_argument("--only", default="", help="renders separados por coma: main,clay,fg,canyon")
    ap.add_argument("--crag-side", default="", help="PNG del render lateral del peñasco con zócalo (cámara temporal)")
    args, _ = ap.parse_known_args(sys.argv[1:])
    if args.check:
        check_blend(args.check)
        return
    global DISP
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)
    tex_out = os.path.join(out, "texturas")
    os.makedirs(tex_out, exist_ok=True)
    for fn in TEX_FILES.values():
        shutil.copy2(os.path.join(args.tex, fn), os.path.join(tex_out, fn))

    f1.CANYON_SEGS["L"] = f1.make_side_segments(random.Random(f1.SEED + 10))
    f1.CANYON_SEGS["R"] = f1.make_side_segments(random.Random(f1.SEED + 11))
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(args.inp))
    scene = bpy.context.scene
    cam = bpy.data.objects["CAM_Main"]
    key = bpy.data.objects["KEY_Gliese163"]
    star = bpy.data.objects["STAR_Gliese163"]
    before = {
        "cam_loc": [round(v, 6) for v in cam.location], "cam_rot": [round(v, 6) for v in cam.rotation_euler],
        "cam_lens": bpy.data.cameras["CAM_Main"].lens,
        "star_loc": [round(v, 6) for v in star.location],
        "key_rot": [round(v, 6) for v in key.rotation_euler], "key_energy": key.data.energy,
        "key_color": [round(v, 6) for v in key.data.color], "key_angle": key.data.angle,
    }
    coll_t = bpy.data.collections[COLL_TER]
    remove_blk()

    tex = {}
    for k, fn in TEX_FILES.items():
        im = bpy.data.images.load(os.path.join(tex_out, fn), check_existing=True)
        if k != "diff":
            im.colorspace_settings.name = "Non-Color"
        tex[k] = im
    DISP = fg_disp_sampler(os.path.join(tex_out, TEX_FILES["disp"]))
    mats_d = make_materials(tex)
    MATS = [mats_d[n] for n in M_NAMES]
    print("MATERIALES OK", flush=True)
    ph_dir = os.path.abspath(args.ph)
    assert os.path.isdir(ph_dir), f"falta la carpeta de escaneos: {ph_dir}"
    load_scans(ph_dir, tex_out, tex)
    print("ESCANOS CARGADOS", len(SCAN), flush=True)

    build_profiles()
    global SPIRES
    SPIRES = build_layout()
    print("LAYOUT OK", len(VOLC), "volcanes", len(MOUNDS), "mesas/buttes", len(SPIRES), "agujas", flush=True)

    ter_ob, rstat = build_relief(args.nth, args.nr, coll_t, MATS)
    print("RELIEVE OK", rstat["grid"], flush=True)
    for V in VOLC[:N_MAIN]:
        s = volcano_summit(V)
        assert abs(s - V["Htop"]) <= 10.0, f"cumbre de {V['name']}: {s:.1f} m frente a {V['Htop']:.1f} m (fase 1)"
        print(f"CUMBRE {V['name']} {s:.1f} m (fase 1 {V['Htop']:.1f} m)", flush=True)
        Vv, F, mat = volcano_geo(V)
        build_obj(V["name"].replace("BLK_", "TER_"), Vv, [(F, mat, True)], coll_t, MATS)
    print("VOLCANES OK", N_MAIN, flush=True)
    V, groups, nprisms = columns_geo()
    build_obj("TER_Columns", V, groups, coll_t, MATS)
    print("COLUMNAS OK", nprisms, "prismas", flush=True)
    TER_OBJS[:] = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    pcx = np.concatenate([np.asarray(p[0], float) for p in PRISM_BASE])
    pcy = np.concatenate([np.asarray(p[1], float) for p in PRISM_BASE])
    pzb = np.concatenate([np.asarray(p[2], float) for p in PRISM_BASE])
    sub = slice(None, None, 3)
    G = _mesh_ground(np.stack([pcx[sub], pcy[sub]], -1))
    print(f"PRISMAS_FLOTANTES {int(np.sum(pzb[sub] > G))} de {len(G)} muestreados", flush=True)
    rng_w = np.random.default_rng(f1.SEED + 71)
    for nm, sgn in (("L", -1.0), ("R", 1.0)):
        Vs, grp = wall_blocks(sgn, rng_w)
        build_obj(f"TER_Wall_{nm}", Vs, grp, coll_t, MATS)
    print("PARED_OK", flush=True)
    V, gs = horizon_geo()
    build_obj("TER_Horizon_Ridge", V, gs, coll_t, MATS)
    V, gs = far_ground_geo()
    build_obj("TER_Far_Ground", V, gs, coll_t, MATS)
    TER_OBJS[:] = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    rng_s = np.random.default_rng(f1.SEED + 101)
    walls = wall_specs({-1.0: bpy.data.objects["TER_Wall_L"], 1.0: bpy.data.objects["TER_Wall_R"]})
    crags = crag_specs(cam.matrix_world.translation)
    groups = {"peñasco": crags + pedestal_specs(crags, cam), "pared": walls, "mesa": mound_specs(rng_s),
              "remate": rim_specs(rng_s, 1000), "escombro": scree_specs(rng_s, 3400), "repisa": ledge_specs(rng_s, 600)}
    print("PIEZAS", {k: len(v) for k, v in groups.items()}, flush=True)
    specs = [sp for g in groups.values() for sp in g]
    cam_xyz = np.array(tuple(bpy.data.objects["CAM_Main"].location))
    near = [sp for sp in specs if np.linalg.norm(np.array(sp["loc"]) - cam_xyz) < 13.0]
    specs = [sp for sp in specs if np.linalg.norm(np.array(sp["loc"]) - cam_xyz) >= 13.0]
    print("ESCANOS PLANEADOS", len(specs), "descartados < 13 m de CAM_Main:", len(near), flush=True)
    rocks = build_rocks(coll_t, MATS[I_CHAR])
    print("ROCKS OK", len(rocks), flush=True)
    n_sc = place_all(coll_t, specs)
    print("ESCANOS OK", n_sc, "instancias; ampliadas >= 10x:", SCAN_DET_N[0], flush=True)

    human = bpy.data.objects["GUIDE_Human_1m80"]
    hz = float(altura(np.array([6.0]), np.array([22.0]))[0][0])
    human.location = (6.0, 22.0, hz)
    human.hide_render = True
    bpy.context.view_layer.update()

    fill = bpy.data.objects["FILL_Sky"]
    fill.data.color = f1.hex_lin(FILL_HEX)[:3]
    fill.data.angle = math.radians(FILL_ANGLE_DEG)
    fill.data.use_shadow = True
    f1.point_rot(fill, Vector(FILL_DIR))
    fill.data.energy = args.fill_energy
    setup_render(scene, args.samples)
    result = {"prisms_TER_Columns": nprisms, "rocks": {"count": len(rocks)}}
    if args.tune_fill and not args.no_render:
        result["fill_tuning"] = tune_fill(scene, cam, key, fill, out, max(16, args.samples // 4), args.fill_energy)
    fill_energy = fill.data.energy

    # texturas relativas al .blend; se guarda y se vuelve a abrir: todos los renders salen de ese archivo
    for im in bpy.data.images:
        if im.source == "FILE":
            im.filepath = "//texturas/" + os.path.basename(im.filepath)
    blend_path = os.path.join(out, "gliese_163b_fase2_v002.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, relative_remap=False)
    print("BLEND GUARDADO:", blend_path, flush=True)
    result["blend_MB"] = round(os.path.getsize(blend_path) / 1e6, 1)
    assert result["blend_MB"] <= 250.0, f"blend de {result['blend_MB']} MB"
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    scene = bpy.context.scene
    cam = bpy.data.objects["CAM_Main"]
    key = bpy.data.objects["KEY_Gliese163"]
    human = bpy.data.objects["GUIDE_Human_1m80"]
    TER_OBJS[:] = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    fill = bpy.data.objects["FILL_Sky"]
    coll_cam = bpy.data.collections[COLL_CAM]
    setup_render(scene, args.samples)
    ter = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    after = {
        "cam_loc": [round(v, 6) for v in cam.location], "cam_rot": [round(v, 6) for v in cam.rotation_euler],
        "cam_lens": bpy.data.cameras["CAM_Main"].lens,
        "star_loc": [round(v, 6) for v in bpy.data.objects["STAR_Gliese163"].location],
        "key_rot": [round(v, 6) for v in key.rotation_euler], "key_energy": key.data.energy,
        "key_color": [round(v, 6) for v in key.data.color], "key_angle": key.data.angle,
    }
    want = lambda k: not args.only or k in args.only.split(",")
    result["wall_rays_main_pct"] = wall_hit_pct(scene, cam, "main")
    if not args.no_render and want("main"):
        render_to(scene, os.path.join(out, "f2_main.png"), args.samples)
    if not args.no_render and not args.quick and want("clay"):
        # arcilla por material_override de la vista: no toca los materiales de los objetos
        vl = bpy.context.view_layer
        clay = bpy.data.materials.new("TMP_Clay")
        clay.use_nodes = True
        clay.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.2, 0.2, 1.0)
        saved_rot = tuple(key.rotation_euler)
        saved_col = tuple(key.data.color)
        saved_en = key.data.energy
        saved_world = scene.world
        scene.world = f1.make_world_clay()
        f1.point_rot(key, Vector((-0.6, -0.8, 0.8)))
        key.data.color = (1.0, 1.0, 1.0)
        key.data.energy = 10.0
        human.hide_render = False
        vl.material_override = clay
        render_to(scene, os.path.join(out, "f2_clay.png"), max(16, args.samples // 2))
        vl.material_override = None
        human.hide_render = True
        key.rotation_euler = saved_rot
        key.data.color = saved_col
        key.data.energy = saved_en
        scene.world = saved_world
        bpy.data.materials.remove(clay)
    tmp_cam_data = bpy.data.cameras.new("TMP_Detail_Cam")
    tmp_cam_data.lens = 35.0
    tmp_cam_data.sensor_width = 36.0
    tmp_cam_data.clip_end = 60000.0
    tmp = bpy.data.objects.new("TMP_Detail_Cam", tmp_cam_data)
    coll_cam.objects.link(tmp)
    scene.camera = tmp
    detail_samples = max(16, args.samples // 2)
    # sobre la repisa, en x=0, 4 m delante del origen (dentro del sector mallado), 30 mm, 17 grados hacia abajo
    tgt = Vector((0.0, 300.0, 217.0 - 296.0 * math.tan(math.radians(17.0))))
    tmp.location = (0.0, 4.0, 217.0)
    tmp_cam_data.lens = 30.0
    tmp.rotation_euler = (tgt - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
    if not args.no_render and not args.quick and want("fg"):
        render_to(scene, os.path.join(out, "f2_detail_fg.png"), detail_samples)
    cx9 = f1.cx_of(900.0)
    tmp_cam_data.lens = 35.0
    tmp.location = (float(f1.cx_of(560.0)) - 15.0, 560.0, -40.0)     # dentro del cañón, 15 m del eje
    tgt2 = Vector((cx9, 1400.0, -90.0))
    tmp.rotation_euler = (tgt2 - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
    print("CAM_DETALLE_MIN_HIT_M", round(min_hit_dist(scene, tmp), 1), flush=True)
    result["wall_rays_canyon_pct"] = wall_hit_pct(scene, tmp, "canyon")
    if not args.no_render and not args.quick and want("canyon"):
        render_to(scene, os.path.join(out, "f2_detail_canyon.png"), detail_samples)
    scene.camera = cam
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.cameras.remove(tmp_cam_data)

    result["fill_energy_final"] = fill_energy
    result['crag_group'] = crag_group_checks(scene, cam)
    if args.crag_side and not args.no_render:
        crag_side_render(scene, cam, args.crag_side, max(16, args.samples // 2))
    result['scan'] = scan_checks(scene, cam)
    result['crag_frame'] = crag_frame_check(scene, cam)
    result.update(self_checks(scene, cam, before, after, ter, rstat, nprisms))
    chk = subprocess.run([sys.executable, os.path.abspath(__file__), "--check", blend_path],
                         capture_output=True, text=True)
    print(chk.stdout[-4000:], chk.stderr[-2000:], flush=True)
    print("CHECK_RETURNCODE", chk.returncode, flush=True)
    print("SELF_CHECK_JSON " + json.dumps(result, ensure_ascii=False, indent=1, default=str), flush=True)


if __name__ == "__main__":
    main()
