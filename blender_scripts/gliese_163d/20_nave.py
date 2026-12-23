"""Nave exploradora polar (nave_polar.glb) para Gliese 163 d, segun la lamina ROCAS + NAVE - FRIO.

Ejecutar: <blender python> blender_scripts/gliese_163d/20_nave.py
Convenciones: metros, origen centrado en x y z, y = 0 en los patines, morro +Z, Y arriba, sin Draco.
Diseno en coordenadas (x, y, z): z = eje largo (morro +z), y = arriba. En Blender: (x, y, z) -> (x, -z, y).
Medidas de la lamina: largo 18.5 m, envergadura 22 m. La plataforma (r 9 m) no admite 22 m: se escala
uniformemente (escalar_y_centrar) hasta que el radio horizontal quede en RADIO_MAX; el factor se imprime.
Materiales por nombre: panel (con textura propia), azul, gris, metal, metal_osc, vidrio, luz, luz_azul,
luz_roja, luz_verde. Nodos: nave_<material>.
Modelado: casco en superelipse con juntas de paneles, cabina enrasada, ala delta con borde de ataque azul,
quilla baja, dos motores octogonales gemelos sobre el lomo trasero y tren de 3 patas con patines.
COLOR_0: R = oclusion ambiental por rayos (BVH), G = 0, B = nieve ligera en el lomo.
"""
import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

DIR_SALIDA = "/home/user/civilizaciones-antiguas-game/assets/blender/gliese_163d"
SALIDA = os.path.join(DIR_SALIDA, "nave_polar.glb")

ENVERGADURA_MAX = 15.3     # m: envergadura de la version anterior (15.3 m); la lamina pide 22 m
RADIO_MAX = 9.0            # m: radio horizontal maximo para que la nave quepa en la plataforma (r 9)
NT, NB = 3.4, 4.0          # superelipse: lomo algo angular, vientre mas plano
INSET = 0.012              # profundidad de las juntas de paneles (1.2 cm)
EZ, ET = 0.00067, 0.0006   # media anchura de la junta (en z y en angulo)
NC = 14                    # muestras por cuerda de perfil del ala
F_ALA = [0.0, 0.08, 0.18, 0.3, 0.42, 0.55, 0.68, 0.8, 0.9, 0.96, 1.0]
RES_TEX = 1024             # textura del panel: 1024 px cubren 5 m

# Claves del casco: (z, semiancho, y_techo, y_panza). Cola en z=-8.0, morro en z=9.9 (18 m de largo).
CLAVES = [(-8.0, 1.00, 2.70, 0.95), (-6.6, 1.60, 2.95, 0.88), (-4.5, 2.30, 3.10, 0.80),
          (-2.0, 2.90, 3.20, 0.75), (0.0, 3.00, 3.25, 0.75), (2.2, 2.95, 3.30, 0.78),
          (4.0, 2.55, 3.30, 0.85), (5.6, 2.05, 2.95, 0.95), (7.4, 1.25, 2.45, 1.00),
          (8.7, 0.60, 1.95, 1.07), (9.6, 0.22, 1.75, 1.12), (9.9, 0.06, 1.65, 1.14)]
# Morro en cuna: el perfil se cierra antes de z 9.9 (cuña de 4 caras, no una bala redonda)
Z_BASE = list(np.linspace(-8.0, 9.9, 40))
Z_SEAM = [-3.0, 2.2, 5.0]
T_SEAM = [1.2, math.pi - 1.2, -math.pi / 2]
TH_BASE = [2 * math.pi * (k + 0.5) / 40 for k in range(40)]   # 40 caras: facetado visible sin pasar de 9000 tris
KEEL_H = 0.035

# Cabina: ventana sobre el casco; |cos t|^(2/n) <= 0.55 deja el cristal en el lomo, z 2.3..6.4
CAB_Z0, CAB_Z1 = 2.3, 6.4
CAB_T0 = math.acos(0.36)
CAB_T1 = math.pi - CAB_T0

# Motores: centro x = +-0.95, y = 1.75, de z = -0.5 (toma) a z = -8.6 (tobera)
MOTOR_X, MOTOR_Y = 1.05, 2.35
MOTOR_Z0, MOTOR_Z1 = -0.5, -8.6

MATERIALES = {  # nombre: (color base, rugosidad, metal, emision color, fuerza emision)
    "panel": ((0.918, 0.957, 0.980), 0.40, 0.0, None, 0.0),     # #EAF4FA, con textura
    "gris": ((0.659, 0.706, 0.729), 0.45, 0.25, None, 0.0),     # #A9B4BA
    "azul": ((0.118, 0.290, 0.541), 0.35, 0.15, None, 0.0),     # #1E4A8A
    "metal": ((0.66, 0.70, 0.74), 0.36, 0.85, None, 0.0),
    "metal_osc": ((0.09, 0.14, 0.22), 0.35, 0.6, None, 0.0),
    "vidrio": ((0.03, 0.08, 0.18), 0.06, 0.3, None, 0.0),       # cristal azul oscuro
    "luz": ((1.0, 0.85, 0.6), 0.3, 0.0, (1.0, 0.85, 0.6), 10.0),
    "luz_azul": ((0.45, 0.78, 1.0), 0.3, 0.0, (0.45, 0.78, 1.0), 0.9),    # anillo de tobera azul y bajo: con 2.0 el bloom lo vuelve un disco blanco
    "luz_roja": ((1.0, 0.1, 0.08), 0.3, 0.0, (1.0, 0.1, 0.08), 10.0),
    "luz_verde": ((0.2, 1.0, 0.3), 0.3, 0.0, (0.2, 1.0, 0.3), 10.0),
}
ESCALA_UV = {"panel": 0.20, "gris": 0.5, "azul": 0.5, "metal": 0.5, "metal_osc": 0.5, "vidrio": 0.5,
             "luz": 0.5, "luz_azul": 0.5, "luz_roja": 0.5, "luz_verde": 0.5}

BKT = {}  # material -> bmesh (una malla por material)


# ---------- utilidades de geometria (coordenadas de diseno) ----------
def B(p):
    return Vector((p[0], -p[2], p[1]))


def bm_de(mat):
    if mat not in BKT:
        BKT[mat] = bmesh.new()
    return BKT[mat]


def cara(mat, pts, ref=None):
    """Cara de la malla del material; se orienta hacia ref (normal deseada, en coordenadas de diseno)."""
    bm = bm_de(mat)
    f = bm.faces.new([bm.verts.new(B(p)) for p in pts])
    if ref is not None:
        nref = Vector((ref[0], -ref[2], ref[1]))
        if f.normal.dot(nref) < 0:
            f.normal_flip()


def centro(pts):
    return tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))


def caja(mat, c, s):
    lo = [c[i] - s[i] / 2 for i in range(3)]
    hi = [c[i] + s[i] / 2 for i in range(3)]
    for ax in range(3):
        o1, o2 = [i for i in range(3) if i != ax]
        for lado in (0, 1):
            ref = [0.0, 0.0, 0.0]
            ref[ax] = 1.0 if lado else -1.0
            pts = []
            for u, w in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = [0.0, 0.0, 0.0]
                p[ax] = hi[ax] if lado else lo[ax]
                p[o1] = hi[o1] if u else lo[o1]
                p[o2] = hi[o2] if w else lo[o2]
                pts.append(tuple(p))
            cara(mat, pts, ref)


def cilindro(mat, p0, p1, r, seg=12):
    a, b = B(p0), B(p1)
    rot = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4()
    m = Matrix.Translation((a + b) / 2) @ rot
    bmesh.ops.create_cone(bm_de(mat), cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r,
                          depth=(b - a).length, matrix=m, calc_uvs=False)


def esfera(mat, c, r):
    bmesh.ops.create_uvsphere(bm_de(mat), u_segments=12, v_segments=8, radius=r,
                              matrix=Matrix.Translation(B(c)))


def perfil_z(z):
    """Semiancho, techo y panza interpolados (Catmull-Rom) en z."""
    zs = [k[0] for k in CLAVES]
    i = int(np.clip(np.searchsorted(zs, z) - 1, 0, len(CLAVES) - 2))
    p0, p1, p2 = CLAVES[max(i - 1, 0)], CLAVES[i], CLAVES[i + 1]
    p3 = CLAVES[min(i + 2, len(CLAVES) - 1)]
    t = (z - p1[0]) / (p2[0] - p1[0])
    out = []
    for k in (1, 2, 3):
        out.append(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                          + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3))
    a, yt, yb = out
    return max(a, 0.02), yt, yb


def sup(z, t, off=0.0):
    """Punto del casco en (z, angulo t); off > 0 hacia fuera (normal aproximada)."""
    a, yt, yb = perfil_z(z)
    yc, h = 0.5 * (yt + yb), 0.5 * (yt - yb)
    c, s = math.cos(t), math.sin(t)
    n = NT if s >= 0 else NB
    x = a * math.copysign(abs(c) ** (2 / n), c)
    y = yc + h * math.copysign(abs(s) ** (2 / n), s)
    if off:
        nx, ny = x / (a * a), (y - yc) / (h * h)
        L = math.hypot(nx, ny) or 1.0
        x, y = x + off * nx / L, y + off * ny / L
    return (x, y, z)


def yc_z(z):
    _, yt, yb = perfil_z(z)
    return 0.5 * (yt + yb)


def dist_ang(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


def normal_casco(cen):
    return (cen[0], cen[1] - yc_z(cen[2]), 0.0)


# ---------- casco: paneles, franja azul lateral, morro azul, vientre oscuro, flancos grises ----------
def mat_casco(t, z):
    lado = min(dist_ang(t, 0.0), dist_ang(t, math.pi))
    if z > 7.6:
        return "azul"                                        # morro
    if lado <= 0.13 and -6.5 <= z <= 7.4:
        return "azul"                                        # franja azul a media altura
    if dist_ang(t, -math.pi / 2) <= 0.32 and -6.0 <= z <= 4.5:
        return "metal_osc"                                   # mecanica del vientre
    if math.sin(t) < -0.35:
        return "gris"                                        # flancos inferiores
    return "panel"


def casco():
    filas = [(z, False) for z in Z_BASE]
    for zs in Z_SEAM:
        filas += [(zs - EZ, False), (zs, True), (zs + EZ, False)]
    filas.sort()
    cols = [(t, False) for t in TH_BASE]
    for ts in T_SEAM:
        ts = ts % (2 * math.pi)
        cols += [(ts - ET, False), (ts, True), (ts + ET, False)]
    cols += [(-math.pi / 2 - KEEL_H, False), (-math.pi / 2 + KEEL_H, False)]
    cols = sorted(((t % (2 * math.pi), f) for t, f in cols))
    G = []
    for z, fz in filas:
        G.append([sup(z, t, -INSET if (fz or fc) else 0.0) for t, fc in cols])
    n = len(cols)
    for i in range(len(filas) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            q = [G[i][j], G[i][j2], G[i + 1][j2], G[i + 1][j]]
            cen = centro(q)
            cara(mat_casco(cols[j][0], cen[2]), q, normal_casco(cen))
    cara("metal_osc", G[0], (0, 0, -1))   # popa plana
    cara("azul", G[-1], (0, 0, 1))        # punta del morro


# ---------- cabina: acristalado y marco enrasados sobre el casco ----------
def parche(mat, zs, ts, off):
    G = [[sup(z, t, off) for t in ts] for z in zs]
    for i in range(len(zs) - 1):
        for k in range(len(ts) - 1):
            q = [G[i][k], G[i][k + 1], G[i + 1][k + 1], G[i + 1][k]]
            cara(mat, q, normal_casco(centro(q)))


def cabina():
    parche("vidrio", np.linspace(CAB_Z0, CAB_Z1, 10), np.linspace(CAB_T0, CAB_T1, 14), 0.016)
    for f in (0.25, 0.5, 0.75):  # tres marcos finos que dividen el cristal
        tc = CAB_T0 + f * (CAB_T1 - CAB_T0)
        parche("metal", np.linspace(CAB_Z0, CAB_Z1, 4), np.linspace(tc - 0.008, tc + 0.008, 3), 0.024)
    ancho_z, ancho_t = 0.06, 0.10
    zs = np.linspace(CAB_Z0 - ancho_z, CAB_Z1 + ancho_z, 9)
    ts = np.linspace(CAB_T0 - ancho_t, CAB_T1 + ancho_t, 13)
    G = [[sup(z, t, 0.022) for t in ts] for z in zs]
    for i in range(len(zs) - 1):
        for k in range(len(ts) - 1):
            zc = 0.5 * (zs[i] + zs[i + 1])
            tc = 0.5 * (ts[k] + ts[k + 1])
            if CAB_Z0 <= zc <= CAB_Z1 and CAB_T0 <= tc <= CAB_T1:
                continue
            q = [G[i][k], G[i][k + 1], G[i + 1][k + 1], G[i + 1][k]]
            cara("metal", q, normal_casco(centro(q)))


# ---------- ala delta: borde de ataque azul, cae hacia la punta, borde de fuga recto ----------
def espesor(x):
    return 0.2969 * math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4


def anillo_perfil(LE, TE, t, d, nc):
    arr, abj = [], []
    for k in range(nc):
        x = 0.5 * (1 - math.cos(math.pi * k / (nc - 1)))
        base = LE + (TE - LE) * x
        h = 5 * t * espesor(x)
        arr.append(base + d * h)
        abj.append(base - d * h)
    anillo = arr[::-1] + abj[1:-1]
    return [tuple(p) for p in anillo]


def loft(est, mat_fn):
    """est: lista (LE, TE, grosor, d, f). Une los perfiles con caras de material mat_fn(superior, f, borde_ataque)."""
    anillos = [anillo_perfil(Vector(LE), Vector(TE), t, Vector(d), NC) for LE, TE, t, d, _ in est]
    L = 2 * NC - 2
    for a in range(len(est) - 1):
        A, Bq = anillos[a], anillos[a + 1]
        fm = 0.5 * (est[a][4] + est[a + 1][4])
        d = Vector(est[a][3])
        for k in range(L):
            j = (k + 1) % L
            up = k <= NC - 2
            le = k in (NC - 2, NC - 1)
            cara(mat_fn(up, fm, le), [A[k], A[j], Bq[j], Bq[k]], tuple(d if up else -d))
    cara(mat_fn(True, 0.0, False), anillos[0], tuple(-Vector(est[0][3])))
    cara(mat_fn(True, 1.0, False), anillos[-1], tuple(Vector(est[-1][3])))


def raiz(f):
    """Factor de grosor: el ala entra en el casco afinandose (sin escalon de borde)."""
    return 0.15 + 0.85 * min(1.0, f / 0.45)


def mat_ala(up, fm, le):
    if le or fm > 0.93:
        return "azul"                                        # borde de ataque y puntas
    return "panel" if up else "gris"


def ala(sg):
    est = []
    for f in F_ALA:
        x = sg * (2.0 + 9.0 * f)                             # raiz dentro del casco, envergadura 11 m por lado
        y = 1.55 - 0.6 * f                                   # cae ligeramente hacia la punta
        # ala corta: cuerda de 6 m en la raiz y 1.6 m en la punta (antes delta de 9 m)
        LE, TE = (x, y, 1.8 - 4.0 * f), (x, y, -4.2 + 0.4 * f)
        ch = math.dist(LE, TE)
        est.append((LE, TE, raiz(f) * (0.13 - 0.06 * f) * ch, (0, 1, 0), f))
    loft(est, mat_ala)


def quilla():
    """Aleta baja bajo el vientre, azul marino."""
    caja("azul", (0.0, 0.45, -3.6), (0.14, 0.7, 4.8))


# ---------- motores: dos cilindros octogonales gemelos, toma delante, tobera detras ----------
def motor(sg):
    cx, cy = sg * MOTOR_X, MOTOR_Y
    phis = [2 * math.pi * k / 8 + math.pi / 8 for k in range(8)]
    rf = lambda z: float(np.interp(z, [MOTOR_Z1, -7.6, -3.0, MOTOR_Z0], [0.80, 0.94, 1.00, 1.00]))

    def aro(z, r):
        return [(cx + r * math.cos(p), cy + r * math.sin(p), z) for p in phis]

    def tira(zs, fn, mat):
        rs = [aro(z, fn(z)) for z in zs]
        for i in range(len(rs) - 1):
            A, Bq = rs[i], rs[i + 1]
            for k in range(len(phis)):
                j = (k + 1) % len(phis)
                q = [A[k], A[j], Bq[j], Bq[k]]
                cen = centro(q)
                cara(mat, q, (cen[0] - cx, cen[1] - cy, 0.0))

    tira(np.linspace(MOTOR_Z0, MOTOR_Z1, 22), rf, "gris")                       # carenado
    tira(np.array([MOTOR_Z0, -1.6]), lambda z: rf(z) + 0.02, "azul")           # franja azul en la toma
    for z0 in (-2.6, -5.4):                                                    # anillos metalicos
        tira(np.array([z0, z0 - 0.14]), lambda z: rf(z) + 0.03, "metal")
    tira(np.array([-8.45, MOTOR_Z1]), lambda z: 0.84, "metal_osc")             # borde de tobera
    cara("metal_osc", aro(MOTOR_Z0, 0.80), (0, 0, 1))                          # boca de toma oscura
    # tobera: interior oscuro y anillo azul fino (antes un disco blanco quemado)
    aro_int, aro_ext = aro(MOTOR_Z1, 0.56), aro(MOTOR_Z1, 0.66)
    cara("metal_osc", aro_int, (0, 0, -1))
    for k in range(len(phis)):
        j = (k + 1) % len(phis)
        cara("luz_azul", [aro_int[k], aro_int[j], aro_ext[j], aro_ext[k]], (0, 0, -1))
    for phi in (0.0, math.pi / 2, math.pi, 3 * math.pi / 2):           # costuras longitudinales: lecturas de panel
        caja("metal_osc", (cx + 0.80 * math.cos(phi), cy + 0.80 * math.sin(phi), (MOTOR_Z0 + MOTOR_Z1) / 2), (0.10, 0.10, 7.6))


# ---------- gondolas bajo el ala: carenado gris, banda azul de toma y tobera azul ----------
def gondola(sg):
    cx, cy = sg * 5.0, 0.80
    phis = [2 * math.pi * k / 8 + math.pi / 8 for k in range(8)]

    def aro(z, r):
        return [(cx + r * math.cos(p), cy + r * math.sin(p), z) for p in phis]

    def tira(zs, r, mat):
        rs = [aro(z, r(z)) for z in zs]
        for i in range(len(rs) - 1):
            A, Bq = rs[i], rs[i + 1]
            for k in range(len(phis)):
                j = (k + 1) % len(phis)
                q = [A[k], A[j], Bq[j], Bq[k]]
                cen = centro(q)
                cara(mat, q, (cen[0] - cx, cen[1] - cy, 0.0))

    tira(np.linspace(3.0, -5.2, 14), lambda z: 0.50 + 0.04 * math.sin(math.pi * (3.0 - z) / 8.2), "gris")
    tira(np.array([3.0, 2.2]), lambda z: 0.52, "azul")                          # banda azul de la toma
    cara("metal_osc", aro(3.0, 0.46), (0, 0, 1))                                # boca oscura
    tira(np.array([-5.2, -5.6]), lambda z: 0.36, "metal_osc")                   # collar de tobera
    cara("luz_azul", aro(-5.6, 0.30), (0, 0, -1))                              # tobera azul


# ---------- tren: 3 patas con patines, desplegado ----------
def tren():
    for gx, gz, ancho, largo in ((0.0, 4.9, 0.52, 1.2), (-1.9, -2.2, 0.6, 1.3), (1.9, -2.2, 0.6, 1.3)):
        top = perfil_z(gz)[2] - 0.05                         # tope de la pata: panza del casco
        caja("metal", (gx, 0.05, gz), (ancho, 0.10, largo))  # patin en y = 0
        cilindro("metal", (gx, top, gz), (gx, 0.10, gz), 0.08)
        cilindro("metal_osc", (gx, top - 0.15, gz), (gx, 0.55, gz), 0.13)
        sg = 1 if gx >= 0 else -1
        cilindro("metal", (gx, 0.55, gz), (gx + sg * 0.5, top - 0.1, gz + 0.4), 0.05)


# ---------- detalles: escotilla, sensores, RCS y luces ----------
def detalles():
    za = 0.5
    a = perfil_z(za)[0]
    caja("metal", (-(a + 0.01), 1.2, za), (0.05, 1.0, 1.0))            # escotilla enrasada
    caja("metal_osc", (-(a + 0.03), 1.2, za), (0.04, 0.85, 0.82))
    for sg, x, z in ((1, 4.0, -1.0), (-1, -6.5, -2.5), (1, 6.5, -2.5), (-1, -4.0, -1.0)):   # greebles del ala
        caja("metal_osc", (sg * abs(x), 1.55 - 0.1 * abs(x) / 11, z), (1.1, 0.06, 0.4))
    for sg in (-1, 1):                                                  # morro doble: quijadas azules laterales
        caja("azul", (sg * 0.95, 1.05, 7.4), (0.28, 0.42, 4.2))
        caja("azul", (sg * 0.80, 0.85, 9.4), (0.22, 0.30, 0.9))
    esfera("metal", (0.0, 1.80, 8.6), 0.16)                             # sensor de morro
    for sg, z in ((-1, 3.2), (1, 3.2)):                                 # rejillas de paneles en flancos
        for k in range(5):
            caja("metal_osc", (sg * 2.72, 1.2 + 0.25 * k, z - 0.9 * k), (0.04, 0.18, 0.5))
    cilindro("metal", (0.0, 3.3, 1.0), (0.0, 4.3, 1.0), 0.02, 8)     # antena
    for sg in (-1, 1):                                                  # toberas RCS de morro
        cilindro("metal_osc", (sg * 0.8, 1.6, 6.6), (sg * 0.9, 1.6, 6.6), 0.06, 8)
    caja("luz_roja", (-11.0, 0.9, -5.0), (0.25, 0.12, 0.25))           # babor
    caja("luz_verde", (11.0, 0.9, -5.0), (0.25, 0.12, 0.25))           # estribor
    caja("luz", (0.0, 2.9, -8.0), (0.12, 0.12, 0.12))                  # cola


def construir():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    BKT.clear()
    casco()
    cabina()
    ala(1)
    ala(-1)
    quilla()
    motor(1)
    motor(-1)
    gondola(1)
    gondola(-1)
    tren()
    detalles()


def escalar_y_centrar():
    """Centra la nave en x y z, apoya los patines en y = 0 y escala uniforme si no cabe en la plataforma."""
    bms = list(BKT.values())
    vs = [v.co for bm in bms for v in bm.verts]
    c = Vector(((min(p.x for p in vs) + max(p.x for p in vs)) / 2,
                (min(p.y for p in vs) + max(p.y for p in vs)) / 2,
                min(p.z for p in vs)))
    for bm in bms:
        bmesh.ops.translate(bm, vec=-c, verts=bm.verts)
    vs = [v.co for bm in bms for v in bm.verts]
    radio = max(math.hypot(p.x, p.y) for p in vs)
    env = 2 * max(abs(p.x) for p in vs)
    k = min(1.0, RADIO_MAX / radio, ENVERGADURA_MAX / env)
    if k < 1.0:
        for bm in bms:
            bmesh.ops.scale(bm, vec=(k, k, k), verts=bm.verts)
    print(f"escala {k:.3f}: radio {radio * k:.2f} m, envergadura {env * k:.2f} m")
    return k


def preparar_mallas(bm, mat):
    """Limpieza, normales suaves con aristas vivas en bordes, UV de caja y triangulos."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.79:
            e.smooth = False
    capa = bm.loops.layers.uv.verify()
    esc = ESCALA_UV.get(mat, 0.25)
    for f in bm.faces:
        n = Vector((f.normal.x, f.normal.z, -f.normal.y))
        ax = max(range(3), key=lambda i: abs(n[i]))
        for loop in f.loops:
            p = loop.vert.co
            p = (p.x, p.z, -p.y)
            uv = (p[0], p[2]) if ax == 1 else ((p[2], p[1]) if ax == 0 else (p[0], p[1]))
            loop[capa].uv = (uv[0] * esc, uv[1] * esc)


# ---------- textura del panel (color+AO y normal), 1024 px, en espacio UV ----------
def textura_panel(n=RES_TEX):
    """Paneles irregulares con juntas de ~1 cm, tono +-10 %, trampillas, rejillas, tornilleria,
    desconchones de metal y suciedad suave. Periodica: los bordes casan."""
    rng = np.random.default_rng(163)
    xs = np.arange(n)
    yy, xx = np.mgrid[0:n, 0:n]

    def particion(tams):
        b = [0]
        while b[-1] < n:
            b.append(b[-1] + int(rng.choice(tams)))
        b[-1] = n
        if n - b[-2] < 48:
            del b[-2]
        return b

    def dist_circ(a, b):
        d = np.abs(a - b) % n
        return np.minimum(d, n - d)

    filas = particion([96, 128, 192, 256])
    junta = np.zeros((n, n), bool)
    lum = np.ones((n, n), np.float32)
    for r in range(len(filas) - 1):
        y0, y1 = filas[r], filas[r + 1]
        cb = np.sort((np.array(particion([48, 48, 96, 128, 176, 256])[:-1]) + rng.integers(n)) % n)
        idx = (np.searchsorted(cb, xs, "right") - 1) % len(cb)
        tono = 1 + 0.10 * (rng.random(len(cb)) * 2 - 1)
        lum[y0:y1, :] = tono[idx][None, :]
        for b in cb:
            if rng.random() < 0.8:
                junta[y0:y1, dist_circ(xs + 0.5, b) <= 1.0] = True
    for y0 in filas[:-1]:
        if rng.random() < 0.8:
            junta[dist_circ(xs + 0.5, y0) <= 1.0, :] = True
    trampilla = np.zeros((n, n), bool)
    for _ in range(7):
        w, h = rng.integers(40, 60), rng.integers(36, 50)
        px0, py0 = rng.integers(0, n - w), rng.integers(0, n - h)
        m = np.zeros((n, n), bool)
        m[py0:py0 + h, px0:px0 + w] = True
        inner = np.zeros((n, n), bool)
        inner[py0 + 2:py0 + h - 2, px0 + 2:px0 + w - 2] = True
        trampilla |= m & ~inner
    rejilla = np.zeros((n, n), bool)
    for _ in range(4):
        px0, py0 = rng.integers(0, n - 56), rng.integers(0, n - 24)
        m = np.zeros((n, n), bool)
        m[py0:py0 + 24, px0:px0 + 56] = True
        rejilla |= m & (((yy - py0) % 4) < 2)
    tornillo = np.zeros((n, n), bool)
    for cxp, cyp in rng.integers(0, n, size=(80, 2)):
        tornillo[(yy - cyp) ** 2 + (xx - cxp) ** 2 < 2.2 ** 2] = True
    desconchon = np.zeros((n, n), bool)
    for cxp, cyp in rng.integers(0, n, size=(70, 2)):
        r = int(rng.integers(2, 6))
        desconchon[(yy - cyp) ** 2 + (xx - cxp) ** 2 < r * r] = True
    sucio = np.repeat(np.repeat(rng.random((n // 64, n // 64)), 64, 0), 64, 1)
    base = np.array(MATERIALES["panel"][0], np.float32)
    col = np.empty((n, n, 3), np.float32)
    col[:] = base
    col *= lum[..., None]
    col *= (1 - 0.05 * sucio)[..., None]
    col[tornillo] *= 0.8
    col[trampilla] *= 0.72
    col[rejilla] *= 0.45
    col[junta] *= 0.55
    col[desconchon] = np.array([0.42, 0.48, 0.54], np.float32)   # metal al descubierto
    h = 1.0 - 0.6 * junta.astype(np.float32) - 0.15 * trampilla.astype(np.float32) - 0.3 * desconchon
    gx = 0.5 * (np.roll(h, -1, 1) - np.roll(h, 1, 1))
    gy = 0.5 * (np.roll(h, -1, 0) - np.roll(h, 1, 0))
    nrm = np.stack([-gx * 6.0, -gy * 6.0, np.ones_like(h)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return np.clip(col, 0, 1), np.clip(nrm * 0.5 + 0.5, 0, 1)


def imagen_webp(nombre, arr, colorspace):
    """Imagen de Blender a partir de un array (n, n, 3); se empaqueta y el exportador la codifica en WebP."""
    n = arr.shape[0]
    im = bpy.data.images.new(nombre, n, n, alpha=False)
    im.colorspace_settings.name = colorspace
    rgba = np.concatenate([arr.astype(np.float32), np.ones((n, n, 1), np.float32)], -1)[::-1]
    im.pixels.foreach_set(rgba.ravel())
    im.pack()
    return im


def material(nombre, texturas=None):
    color, rug, met, emi, fuerza = MATERIALES[nombre]
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    m.use_backface_culling = False
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = met
    if emi is not None:
        b.inputs["Emission Color"].default_value = (*emi, 1.0)
        b.inputs["Emission Strength"].default_value = fuerza
    if texturas and nombre in texturas:
        nt = m.node_tree
        c_img, n_img = texturas[nombre]
        tc = nt.nodes.new("ShaderNodeTexImage")
        tc.image = c_img
        nt.links.new(tc.outputs["Color"], b.inputs["Base Color"])
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = n_img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.5
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def caja_bvh():
    verts, polis, off = [], [], 0
    for bm in BKT.values():
        bm.verts.index_update()
        verts += [v.co.copy() for v in bm.verts]
        polis += [[v.index + off for v in f.verts] for f in bm.faces]
        off += len(bm.verts)
    return BVHTree.FromPolygons(verts, polis), off


def hollin(co):
    """Manchas de hollin junto a las toberas (factor de oclusion, coordenadas de diseno)."""
    x, y, z = co.x, co.z, -co.y
    f = 1.0
    for sg in (-1, 1):
        r = math.hypot(x - sg * MOTOR_X, y - MOTOR_Y)
        if -9.0 < z < -6.0 and r < 1.1:
            f = min(f, 0.55 + 0.45 * r / 1.1)
    return f


def color0(bvh_todo, muestras, n_dir=24):
    """AO por rayos contra toda la nave y nieve en el lomo, por vertice de cada material."""
    bvh, _ = bvh_todo
    rng = np.random.default_rng(163)
    dirs = rng.normal(size=(n_dir, 3))
    dirs /= np.linalg.norm(dirs, axis=1)[:, None]
    for mat, bm in BKT.items():
        vals = []
        for v in bm.verts:
            n = Vector(v.normal)
            ocl = 0.0
            for d in dirs:
                dv = Vector(d)
                if dv.dot(n) < 0:
                    dv = -dv
                hit = bvh.ray_cast(v.co + n * 0.02, dv, 4.0)
                if hit[0] is not None:
                    ocl += 1 - (v.co - hit[0]).length / 4.0
            ao = max(0.3, min(1.0, 1 - 1.3 * ocl / len(dirs)))
            ao *= hollin(v.co)
            nieve = max(0.0, min(1.0, (v.normal.z - 0.5) * 2.0)) if mat in ("panel", "metal", "gris") else 0.0
            vals.append((ao, 0.0, nieve, 1.0))
        muestras[mat] = vals


def crear_objetos(muestras, texturas):
    objs = []
    for mat, bm in BKT.items():
        me = bpy.data.meshes.new("nave_" + mat)
        bm.to_mesh(me)
        col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        col.data.foreach_set("color", np.array(muestras[mat], dtype=np.float32).ravel())
        me.materials.append(material(mat, texturas))
        ob = bpy.data.objects.new("nave_" + mat, me)
        bpy.context.collection.objects.link(ob)
        objs.append(ob)
    return objs


def exportar(objs):
    os.makedirs(DIR_SALIDA, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=SALIDA, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=85, export_materials="EXPORT",
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_texcoords=True,
        export_normals=True, export_cameras=False, export_lights=False)


def triangulos():
    return sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == "MESH"
               for p in o.data.polygons)


if __name__ == "__main__":
    construir()
    escala = escalar_y_centrar()
    for mat, bm in BKT.items():
        preparar_mallas(bm, mat)
    bvh_todo = caja_bvh()
    muestras = {}
    color0(bvh_todo, muestras)
    col_arr, nrm_arr = textura_panel()
    texturas = {"panel": (imagen_webp("nave_panel_color", col_arr, "sRGB"),
                          imagen_webp("nave_panel_normal", nrm_arr, "Non-Color"))}
    objs = crear_objetos(muestras, texturas)
    exportar(objs)
    print("OK nave ->", SALIDA, "escala:", round(escala, 3), "triangulos:", triangulos(),
          "tam:", os.path.getsize(SALIDA))
