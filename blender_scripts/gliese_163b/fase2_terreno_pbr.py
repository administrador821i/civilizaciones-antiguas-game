"""Gliese 163b - Fase 2: relieve continuo de alta resolución y materiales PBR (bpy 5.0.1, sin bmesh).

Uso: python fase2_terreno_pbr.py --in <fase1.blend> --tex <carpeta texturas> --out <dir> --samples N
     [--nth 2000 --nr 1300] [--no-render] [--quick] [--tune-fill] [--only main,clay,fg,canyon]

Sustituye todos los BLK_* de fase 1 por TER_Relief: rejilla polar centrada en la cámara (azimut ±34 grados,
radio geométrico 3 a 14500 m), altura(x, y) vectorizada (base del cañón, volcanes, mesas, agujas, peñasco,
repisa y meseta). Los acantilados llevan TER_Columns: prismas hexagonales reales sobre retículos de paso fijo,
con el relieve rebajado bajo ellos. Piedras instanciadas (TER_ no; ROCK_). La cámara, la estrella, la luz KEY
y el cauce del río salen de fase1_blockout_camara.py, que no se modifica; el horizonte y el suelo lejano son
geometría propia de esta fase.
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
from mathutils import Vector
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


def _volcano_core(x, y, V):
    """Estratovolcán: perfil cóncavo, cráter ancho abierto hacia la cámara, barrancos ramificados que nacen
    bajo el borde y ruido ridged. Devuelve (altura absoluta, máscara de borde de cráter, t de ladera 0-1).
    El borde queda en H +-0.9 %; el detalle isótropo (15-60 m) se anula en borde y cráter."""
    X0, Y0, H, R, p, rim0, ngul, ph = V["x"], V["y"], V["H"], V["R"], V["p"], V["rim0"], V["ngul"], V["ph"]
    dx, dy = x - X0, y - Y0
    rho = np.hypot(dx, dy)
    phi = np.arctan2(dy, dx)
    cph, sph = np.cos(phi), np.sin(phi)
    jag = vnoise(np.stack([cph * 2.5, sph * 2.5, np.full_like(phi, ph)], -1))
    Rb = R * (1 + 0.07 * np.sin(5 * phi + ph * 1.3) + 0.03 * np.sin(9 * phi + ph))
    ur = rim0 * (1 + 0.18 * np.sin(3 * phi + ph) + 0.08 * np.sin(7 * phi + 0.3 * ph)) * (1 + 0.14 * (jag - 0.5))
    HT = V.get("Htop", H)                             # cota de borde = cumbre real de fase 1
    hr = HT * (1 + 0.006 * np.cos(2 * phi + 0.7 * ph) + 0.003 * np.sin(5 * phi + 1.9 * ph) - 0.0045)
    lowc = np.clip(np.cos(phi - math.atan2(-Y0, -X0)), 0.0, 1.0) ** 2   # abertura hacia la cámara, más ancha
    ur = ur * (1 - 0.3 * lowc)
    s = rho / Rb
    depth = 0.08 * H                                  # cráter poco profundo
    t_in = np.clip(s / ur, 0.0, 1.0)
    h_in = hr - depth * (1.0 - t_in ** 2)
    t_out = np.clip((s - ur) / np.maximum(1.0 - ur, 1e-3), 0.0, 1.0)
    # ladera: ángulo deformado por ruido de baja frecuencia; crestas y barrancos siguen ese ángulo
    w = fbm(np.stack([x / (0.35 * R), y / (0.35 * R), np.full_like(x, ph)], -1), 2)
    phi2 = phi + 0.25 * (w - 0.5)
    gul = np.maximum(0.0, np.cos(ngul * phi2 + ph + 0.8 * (jag - 0.5))) ** 2
    gul = np.maximum(gul, 0.5 * np.maximum(0.0, np.cos(2 * ngul * phi2 + 2 * ph)) ** 2)   # ramificación
    gul = gul * smoothstep(0.12, 0.40, t_out)
    h_out = hr * (1.0 - t_out) ** p - 25.0 * t_out ** 8 - 0.16 * H * gul * np.sin(np.pi * t_out) * (1 - 0.4 * t_out)
    h = np.where(s <= ur, h_in, h_out)
    # crestas radiales: ridged en coordenadas de ladera, octavas finas atenuadas por resolución
    P = np.stack([np.cos(phi2) * ngul * 0.9, np.sin(phi2) * ngul * 0.9, t_out * 1.3 + ph], -1)
    wl0 = 2.0 * np.pi * np.maximum(rho, 1.0) / (ngul * 0.9)
    rid = ridged_gate(P, wl0, rho, 3)
    h = h + rid * 0.07 * H * np.sin(np.pi * t_out) ** 0.7
    # detalle isótropo de 15-60 m, pico a pico 6-20 m (3-10 m); nulo en el borde y en el cráter
    amp = float(np.clip(0.02 * H, 6.0, 20.0))
    dg = VOL_ST / max(STEP_F, 1e-9)                   # antialias con el paso de la rejilla propia
    wd = smoothstep(0.15, 0.5, t_out)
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
    steep = smoothstep(0.35, 0.60, np.abs(slope)) * smoothstep(0.15, 0.5, tf)
    dx, dy = x - V["x"], y - V["y"]
    dg = VOL_ST / max(STEP_F, 1e-9)
    h = h + 60.0 * ridged_gate(np.stack([x / 80.0, y / 80.0, np.full_like(x, V["ph"])], -1), 80.0, dg, 3) * steep
    tongue = np.zeros_like(x)
    for k in range(3):
        pk = V["ph"] + 2.1 * (k + 1)
        along = dx * np.cos(pk) + dy * np.sin(pk)
        perp = -dx * np.sin(pk) + dy * np.cos(pk)
        wd = 30.0 + 35.0 * ((V["ph"] * (k + 3.7)) % 1.0)          # anchura 30-65 m
        band = smoothstep(0.55 * V["R"], 0.70 * V["R"], along) * smoothstep(1.35 * V["R"], 1.10 * V["R"], along)
        tongue += 9.0 * np.exp(-(perp / wd) ** 2) * band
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
    for name, az, dist, H, R, p, _, ngul, rim0, seed in f1.VOLCANOES:
        x, y = f1.dir_from_az(az, dist)
        ph = random.Random(seed).uniform(0.0, 2 * math.pi)
        VOLC.append({"name": name, "x": x, "y": y, "H": H, "R": R, "p": p, "rim0": rim0, "ngul": 8 + int(ph / (2 * math.pi) * 7), "ph": ph})
    for V in VOLC[:N_MAIN]:
        V["Htop"] = SUMMIT_REF[V["name"]]
    for i, (x, y, H, R, sd) in enumerate(positions_volcanoes_sat(), start=1):
        ph = random.Random(sd).uniform(0.0, 2 * math.pi)
        VOLC.append({"name": f"TER_Satellite_{i:02d}", "x": x, "y": y, "H": H, "R": R, "p": 1.9,
                     "rim0": 0.3, "ngul": 8 + int(ph / (2 * math.pi) * 7), "ph": ph})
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
        sl = (canyon_z(xs + 1.0, ys, canyon_geom(xs + 1.0, ys)) - canyon_z(xs - 1.0, ys, canyon_geom(xs - 1.0, ys))) / 2.0
        wall = (np.abs(sl) >= 1.2) & (g["a"] >= g["hf"] - 1.0) & (g["a"] <= g["hT"] + 1.0)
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


def columns_geo():
    """TER_Columns: prismas de la pared del cañón (pasos 8 m hasta 1.5 km y 14 m hasta 5 km; cimas en grupos de
    35 m con tres niveles de repisa, escalón por columna y ruido de 25-40 m; 10 % rotas), talud de bloques rotos
    en el pie (paso 2 m), peñasco de 1.25 m con roturas por grupos, filas escalonadas y 15 % a media altura,
    bordes de mesas y buttes (12 m), y tres agujas de 25-35 m de diámetro en la base, cima = meseta + H de fase 1."""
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
        P.append((x, y, R, zb, np.asarray(zt, float),
                  rng.integers(3, 7, n) if nj is None else np.full(n, nj), br, rng.random(n) < obs_p))
    # muro del cañón: pasos 8 m (hasta 1.5 km) y 14 m (hasta 5 km)
    for y0 in np.arange(140.0, 5000.0, 500.0):
        y1 = min(y0 + 500.0, 5000.0)
        for pitch, seed, dlo, dhi in ((8.0, 601, 0.0, 1500.0), (14.0, 602, 1500.0, 5000.0)):
            X, Y = _lattice(-900.0, 500.0, y0, y1, pitch, seed)
            m = (np.hypot(X, Y) >= dlo) & (np.hypot(X, Y) < dhi)
            X, Y = X[m], Y[m]
            w = cliff_code(X, Y) == CL_WALL
            X, Y = X[w], Y[w]
            if X.size == 0:
                continue
            g = canyon_geom(X, Y)
            gz = canyon_z(X, Y, g)
            frac = np.clip((g["a"] - g["hf"]) / np.maximum(g["hT"] - g["hf"], 1.0), 0.0, 1.0)
            gi = np.floor(X / 42.0).astype(np.int64)            # grupo contiguo de ~42 m: misma cima
            gj = np.floor(Y / 42.0).astype(np.int64)
            lvl = np.floor(3.0 * _hash2(gi, gj, 641)) * 4.0     # 3 niveles de repisa por grupo
            top = gz + frac * (lvl + rng.uniform(0.0, 1.5, X.size))
            add(X, Y, pitch, f1.FLOOR_Z * g["k"] - COL_BASE, top, broken=rng.random(X.size) < 0.05, tag=f"muro{pitch:.0f}")
    # talud de bloques rotos en el pie del cañón (paso 2 m, banda de 7 m; triple de densidad)
    for y0 in np.arange(140.0, 5000.0, 500.0):
        y1 = min(y0 + 500.0, 5000.0)
        X, Y = _lattice(-900.0, 500.0, y0, y1, 2.0, 603)
        g = canyon_geom(X, Y)
        w = (g["a"] >= g["hf"] - 8.0) & (g["a"] < g["hf"] - 1.0) & (np.hypot(X, Y) < 5000.0) & (cliff_code(X, Y) == 0)
        X, Y = X[w], Y[w]
        gz = canyon_z(X, Y, canyon_geom(X, Y))
        add(X, Y, 2.0, gz - 1.0, gz + rng.uniform(0.3, 1.6, X.size), broken=np.ones(X.size, bool), tag="talud", nj=1)
    # peñasco: prismas de 1.25 m; cima = crag_top + 0-2 m - escalón de fila + inclinación de grupo (4-8 grados)
    X, Y = _lattice(-150.0, 0.0, 0.0, 150.0, 1.25, 611)
    w = cliff_code(X, Y) == CL_CRAG
    X, Y = X[w], Y[w]
    n = X.size
    az = np.degrees(np.arctan2(X, Y))
    d = np.hypot(X, Y)
    gz = canyon_z(X, Y, canyon_geom(X, Y))
    zb = gz - COL_BASE
    rowi = np.floor(Y / (1.25 * S3)).astype(np.int64)
    setb = 1.2 * ((rowi * 0.618) % 1.0)
    gx = np.floor(X / 5.5).astype(np.int64)
    gy = np.floor(Y / 5.5).astype(np.int64)
    lvl = 2.5 * _hash2(gx, gy, 645)                    # cima común a cada grupo de 4-7 m
    top = crag_top(az, d) + lvl - setb + rng.uniform(0.0, 0.5, n)
    mid = rng.random(n) < 0.15                       # 15 % rotas a media altura
    top = np.where(mid, zb + 0.5 * (top - zb), top)
    gbr = _hash2(gx, gy, 647) < 0.35                 # roturas de cima por grupos
    Rv = 0.4 + 0.4 * _hash2(gx, gy, 648)             # ancho 0.8-1.6 m por grupo
    add(X, Y, 1.25, zb, top, broken=gbr | mid, tag="peñasco", Rv=Rv)
    X, Y = _lattice(-30.0, 0.0, 0.0, 30.0, 0.9, 612)
    d = np.hypot(X, Y)
    az = np.degrees(np.arctan2(X, Y))
    w = (d > 19.5) & (d < 22.0) & (az > -33.0) & (az < -6.0)
    X, Y = X[w], Y[w]
    gz = canyon_z(X, Y, canyon_geom(X, Y))
    add(X, Y, 0.9, gz - 0.5, gz + rng.uniform(0.4, 1.5, X.size), broken=np.ones(X.size, bool), tag="talud_peñasco", nj=1)
    # mesas y buttes: anillo del borde (s 0.80 a 0.80 + 33/R), 12 m, cima de la macro + 0-3 m
    for M in MOUNDS:
        r = 1.3 * M["R"]
        X, Y = _lattice(M["x"] - r, M["x"] + r, M["y"] - r, M["y"] + r, 12.0, 620 + M["seed"] % 40)
        w = cliff_code(X, Y) == CL_MOUND
        X, Y = X[w], Y[w]
        mz, _ = mound_profile(X, Y, M)
        add(X, Y, 12.0, plat_v(X, Y) - COL_BASE, mz + rng.uniform(0.0, 3.0, X.size), tag="mesa", nj=3)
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


def _mesh_ground(pts):
    """Altura de la superficie TER_ (relieve o columnas) en cada (x, y), medida con rayos desde arriba;
    NaN si el rayo no toca el terreno."""
    bpy.context.view_layer.update()
    scene = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    z = np.full(len(pts), np.nan)
    for k, (x, y) in enumerate(pts):
        hit = scene.ray_cast(dg, Vector((float(x), float(y), 6000.0)), Vector((0.0, 0.0, -1.0)))
        if hit[0] and hit[4] is not None and hit[4].name.startswith("TER_"):
            z[k] = hit[1][2]
    return z


def build_rocks(coll, mat, mat_obs):
    """Piedras instanciadas (malla compartida) dentro del sector mallado (|az| <= 32 grados, r en 3-14000 m).
    Repisa y pie: grava de 3-25 cm (mayoría a < 40 m); lejos, bloques en ley de potencias; ~3 % de obsidiana
    entera; un grupo de 15-25 bloques angulosos de 0.8-1.6 m, separado de la cámara. Descarta las que caen en
    pendiente > 35 grados o no tocan el suelo medido en su huella (rayos contra TER_Relief o TER_Columns)."""
    meshes = [bpy.data.meshes.new(f"ROCK_mesh_{i}") for i in range(7)]
    ang = [bpy.data.meshes.new(f"ROCK_angular_{i}") for i in range(3)]
    obs = [bpy.data.meshes.new(f"ROCK_obsidian_{i}") for i in range(2)]
    for lst, src, m_ in ((meshes, rock_meshes(), mat), (ang, rock_meshes(3, levels=4, rough=0.22, seed_off=95), mat),
                         (obs, rock_meshes(2), mat_obs)):
        for me, (V, F) in zip(lst, src):
            me.from_pydata([tuple(v) for v in V], [], [tuple(int(q) for q in f) for f in F])
            me.validate()
            me.materials.append(m_)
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

    def s_ang(m):                                     # grupo angular: centro en la repisa, a > 17 m de la cámara
        c = np.stack([rng.uniform(-8.0, 8.0, m), rng.uniform(18.0, 28.0, m)], -1)
        P = c + rng.uniform(-4.0, 4.0, (m, 2))
        return P[P[:, 1] < edge_y(P[:, 0]) - 1.5]

    # (candidatas, cerca de la cámara/repisa, angular, obsidiana)
    groups = [(pool(2400, s_rep), True, False), (pool(300, s_pie), True, False), (pool(500, s_canyon), False, False),
              (pool(700, s_mes), False, False), (pool(60, s_ang), True, True)]
    C = np.concatenate([g for g, _, _ in groups])
    near = np.concatenate([np.full(len(g), nr_) for g, nr_, _ in groups])
    isang = np.concatenate([np.full(len(g), a_) for g, _, a_ in groups])
    n = len(C)
    u = rng.random(n)
    s = np.where(near, 0.03 + 0.22 * u ** 2, 0.05 * 60.0 ** (u ** 3.5))   # 3-25 cm cerca; 5 cm a 3 m lejos
    s = np.where(near, np.minimum(s, 1.5), s)         # repisa y pie: máximo 1.5 m
    s = np.where(np.hypot(C[:, 0], C[:, 1]) < 15.0, np.minimum(s, 0.8), s)   # cerca de la cámara: máximo 0.8 m
    s = np.where(isang, 0.7 + 0.6 * u, s)             # bloques angulosos: 0.8-1.6 m de lado
    zoff = np.where(isang, 0.02, 0.28)                # centro sobre el suelo mínimo; los bloques grandes quedan hundidos
    r = 0.6 * s
    ang8 = np.arange(8) * (2.0 * math.pi / 8.0)
    ring = [C + r[:, None] * np.stack([np.cos(a_), np.sin(a_)], -1) for a_ in ang8]
    pts = np.concatenate([C] + ring)
    G = _mesh_ground(pts).reshape(9, n)                # altura medida en la malla real, no en altura()
    bad = np.isnan(G).any(0)                           # fuera de la malla
    G = np.nan_to_num(G, nan=0.0)
    gmin, gmax = G.min(0), G.max(0)
    ok = (~bad) & ((gmax - gmin) <= 2.0 * r * math.tan(math.radians(35.0)))   # pendiente < 35 grados en la huella
    keep = np.concatenate([np.nonzero(ok & isang)[0][:20], np.nonzero(ok & ~isang)[0][:4000]])
    assert int(np.sum(ok & isang)) >= 15, "bloques angulosos insuficientes"
    assert int(np.sum(ok & ~isang)) >= 2000, f"piedras aceptadas insuficientes: {int(np.sum(ok & ~isang))}"
    # comprobación real: rayo hacia abajo desde cada centro contra la superficie; debe golpear a menos de 1 radio
    zc = gmin[keep] + zoff[keep] * s[keep]
    zh = _mesh_ground(C[keep])
    good = np.abs(zh - zc) < 0.5 * r[keep]           # apoyada: sin hueco mayor de media piedra respecto al suelo medido
    print(f"ROCK_GROUND_CHECK rocas {len(keep)}, descartadas por suelo {int(np.sum(~good))}", flush=True)
    keep = keep[good]
    assert len(keep) >= 2000, f"piedras tras la comprobación de suelo: {len(keep)}"
    rock_objs = []
    for k_, i in enumerate(keep):
        if isang[i]:
            me = ang[int(rng.integers(len(ang)))]
        elif rng.random() < 0.03:
            me = obs[int(rng.integers(len(obs)))]
        else:
            me = meshes[int(rng.integers(len(meshes)))]
        ob = bpy.data.objects.new(f"ROCK_{k_:04d}", me)
        ob.location = (C[i, 0], C[i, 1], float(gmin[i]) + zoff[i] * s[i])
        ob.scale = (1.5 * s[i], s[i], s[i]) if isang[i] else (s[i], s[i], s[i])   # bloques grandes alargados
        ob.rotation_euler = (0.0, 0.0, float(rng.uniform(0, 2 * math.pi)))
        coll.objects.link(ob)
        rock_objs.append(ob)
    n_obs = sum(1 for o in rock_objs if o.data.materials[0].name == mat_obs.name)
    print(f"ROCAS: candidatas {n}, aceptadas {len(keep)} (angulosas {int(np.sum(ok & isang))}, obsidiana {n_obs})",
          flush=True)
    return rock_objs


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


def self_checks(scene, cam, before, after, ter, rstat, nprisms):
    """Autocomprobaciones: cámara/estrella/KEY iguales a fase 1, rayos traseros, río libre, cumbres, materiales."""
    res = {}
    for k in before:
        a, b = before[k], after[k]
        if isinstance(a, list):
            assert all(abs(x - y) < 1e-5 for x, y in zip(a, b)), f"{k} cambió: {a} -> {b}"
        else:
            assert abs(a - b) < 1e-6, f"{k} cambió: {a} -> {b}"
    res["cam_star_key_equal_phase1"] = True
    assert not [o.name for o in bpy.data.objects if o.name.startswith("BLK_")], "quedan BLK_"
    res["blk_leftovers"] = 0
    dg = bpy.context.evaluated_depsgraph_get()
    fr = cam.data.view_frame(scene=scene)
    x0, x1 = min(v.x for v in fr), max(v.x for v in fr)
    y0, y1 = min(v.y for v in fr), max(v.y for v in fr)
    M = cam.matrix_world.to_3x3()
    back = 0
    by_obj = {}
    for j in range(90):
        for i in range(160):
            lx = x0 + (x1 - x0) * (i + 0.5) / 160
            ly = y1 - (y1 - y0) * (j + 0.5) / 90
            d = (M @ Vector((lx, ly, -1.0))).normalized()
            hit = scene.ray_cast(dg, cam.location, d)
            if hit[0] and hit[4] is not None and hit[4].name.startswith("TER_") and hit[2].dot(d) > 0.0:
                back += 1
                by_obj[hit[4].name] = by_obj.get(hit[4].name, 0) + 1
    res["camera_rays_backface_TER_of_14400"] = back
    res["camera_rays_backface_by_object"] = by_obj
    assert back == 0, f"caras invertidas visibles: {back}"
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


def wall_hit_pct(scene, cam, tag):
    """Rayos de la cámara que golpean una banda de pared (cañón o mesa) y caen en TER_Columns, en %."""
    dg = bpy.context.evaluated_depsgraph_get()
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
            hit = scene.ray_cast(dg, cam.location, d)
            if hit[0] and hit[4] is not None and hit[4].name in ("TER_Relief", "TER_Columns"):
                names.append(hit[4].name)
                pts.append((hit[1].x, hit[1].y))
    if not pts:
        print(f"WALL_RAYS {tag}: sin impactos", flush=True)
        return None
    xs, ys = np.array(pts).T
    band = np.isin(cliff_code(xs, ys), (CL_WALL, CL_MOUND))
    cols = sum(1 for n, b in zip(names, band) if b and n == "TER_Columns")
    tot = int(band.sum())
    pct = 100.0 * cols / max(tot, 1)
    print(f"WALL_RAYS {tag}: {pct:.1f} % TER_Columns de {tot} rayos en banda de pared", flush=True)
    return pct


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", default="")
    ap.add_argument("--tex", default="")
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
    V, gs = horizon_geo()
    build_obj("TER_Horizon_Ridge", V, gs, coll_t, MATS)
    V, gs = far_ground_geo()
    build_obj("TER_Far_Ground", V, gs, coll_t, MATS)
    rocks = build_rocks(coll_t, MATS[I_CHAR], MATS[I_OBS])
    print("ROCKS OK", len(rocks), flush=True)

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
    for k, im in tex.items():
        im.filepath = "//texturas/" + TEX_FILES[k]
    blend_path = os.path.join(out, "gliese_163b_fase2_v001.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, relative_remap=False)
    print("BLEND GUARDADO:", blend_path, flush=True)
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    scene = bpy.context.scene
    cam = bpy.data.objects["CAM_Main"]
    key = bpy.data.objects["KEY_Gliese163"]
    human = bpy.data.objects["GUIDE_Human_1m80"]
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
    tmp.location = (cx9 + 40.0, 560.0, -40.0)
    tgt2 = Vector((cx9, 1400.0, -90.0))
    tmp.rotation_euler = (tgt2 - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
    result["wall_rays_canyon_pct"] = wall_hit_pct(scene, tmp, "canyon")
    if not args.no_render and not args.quick and want("canyon"):
        render_to(scene, os.path.join(out, "f2_detail_canyon.png"), detail_samples)
    scene.camera = cam
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.cameras.remove(tmp_cam_data)

    result["fill_energy_final"] = fill_energy
    result.update(self_checks(scene, cam, before, after, ter, rstat, nprisms))
    chk = subprocess.run([sys.executable, os.path.abspath(__file__), "--check", blend_path],
                         capture_output=True, text=True)
    print(chk.stdout[-4000:], chk.stderr[-2000:], flush=True)
    print("CHECK_RETURNCODE", chk.returncode, flush=True)
    print("SELF_CHECK_JSON " + json.dumps(result, ensure_ascii=False, indent=1, default=str), flush=True)


if __name__ == "__main__":
    main()
