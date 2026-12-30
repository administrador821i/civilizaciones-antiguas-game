"""Habitantes nativos de Gliese 163 d (Gliesanos del Hielo), segun la lamina de Brando del 25 dic 2026:
explorador/ingeniero con armadura, natural de cuatro brazos y erudito con tunica y baculo.

Ejecutar: <blender python> blender_scripts/gliese_163d/23_gliesanos.py [-- <carpeta> [variante...]]
Reutiliza el esqueleto, los ciclos Walk/Idle y las utilidades de 22_habitantes.py (mismas unidades: glTF, metros).
Se modela con las proporciones de aquel esqueleto (2,0 m con la cresta) y el juego lo escala a 2,2 m.

Cada parte es un campo de distancia -> malla densa (alta) y malla reducida (baja). La baja lleva color+oclusion,
normales y brillo horneados de la alta. Genera gliesano_{explorador,natural,erudito}.glb y sus _lod1 (color por vertice).
"""
import importlib.util
import math
import os
import sys

import bpy
import bmesh
import numpy as np

_s = importlib.util.spec_from_file_location("hab", os.path.join(os.path.dirname(os.path.abspath(__file__)), "22_habitantes.py"))
H = importlib.util.module_from_spec(_s)
_s.loader.exec_module(H)
seg, eli, caja, une, quita = H._seg, H._eli, H._caja, H._une, H._quita

SALIDA = H.DIR_SALIDA
TEX = 1024

# ---------- colores (lineales) ----------
PIEL, PIEL_SOMBRA, AZUL, HIELO = (.60, .64, .76), (.30, .34, .50), (.16, .38, .68), (.50, .78, .95)
PIEL_E, PIEL_E_SOMBRA, HUESO = (.46, .38, .36), (.22, .16, .16), (.62, .55, .48)
CIAN, GARRA, NEGRO = (.05, .75, .95), (.05, .045, .05), (.012, .014, .02)
BLANCO, MONO, CUERO, CUERO_OSC, NARANJA, METAL, FORRO = (.56, .59, .63), (.045, .065, .095), (.16, .075, .035), (.06, .03, .016), (.75, .22, .03), (.16, .17, .19), (.50, .42, .33)
TELA, TELA2, ORO, CREMA = (.035, .085, .16), (.075, .15, .24), (.42, .27, .10), (.50, .47, .42)


def sua(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mez(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def sim(P):
    Q = P.copy()
    Q[..., 0] = np.abs(Q[..., 0])
    return Q


def ruido(P, f):
    """ruido barato y continuo en -1..1 para poros, escamas y tela"""
    x, y, z = P[..., 0] * f, P[..., 1] * f, P[..., 2] * f
    return (np.sin(x * 1.7 + 1.3 * np.sin(z * 1.1 + y)) + np.sin(y * 1.9 + 1.2 * np.sin(x * 1.3 + 2)) + np.sin(z * 1.6 + 1.4 * np.sin(y * .9 + 4))) / 3


def hoja(P, a, b, ancho, grueso, normal):
    """placa afilada (hoja) de a hasta la punta b, con nervio central"""
    a, b, n = np.array(a, float), np.array(b, float), np.array(normal, float)
    L = np.linalg.norm(b - a); u = (b - a) / L
    n = n - u * (n @ u); n /= np.linalg.norm(n); w = np.cross(u, n)
    q = P - a; t = (q @ u) / L; tt = np.clip(t, 0, 1)
    p = np.minimum(1, .55 + tt * 1.8) * (1 - tt) ** .7 + .03
    d = (np.abs(q @ w) / (ancho * p) + np.abs(q @ n) / (grueso * p) - 1) * grueso * p * .75
    return np.maximum(d, np.maximum(-t, t - 1) * L)


CRESTA = [((0, 1.762, .078), (0, 1.990, -.010), .036, .017), ((.028, 1.768, .062), (.066, 1.945, -.030), .030, .015),
          ((.054, 1.764, .038), (.116, 1.885, -.045), .026, .014), ((.070, 1.735, .008), (.142, 1.812, -.062), .022, .013),
          ((.068, 1.690, -.008), (.130, 1.742, -.080), .018, .012), ((.058, 1.645, -.006), (.108, 1.672, -.074), .015, .010),
          ((0, 1.805, .010), (0, 2.000, -.110), .034, .017), ((.034, 1.800, -.005), (.080, 1.930, -.125), .029, .015),
          ((.058, 1.775, -.025), (.114, 1.858, -.130), .025, .013), ((.055, 1.725, -.050), (.100, 1.775, -.145), .020, .012),
          ((0, 1.790, -.080), (0, 1.880, -.195), .024, .013), ((0, 1.715, -.092), (0, 1.770, -.185), .020, .012), ((0, 1.635, -.080), (0, 1.675, -.155), .017, .010)]


def d_cresta(P):
    Q = sim(P); d = None
    for a, b, an, gr in CRESTA:
        c = (a[0] * .9, .35, .85) if a[2] > 0 else (a[0] * 4, .5, .5)
        h = hoja(Q, a, b, an, gr, c)
        d = h if d is None else np.minimum(d, h)
    return d


def d_cabeza(P):
    Q = sim(P)
    d = une(.05, eli(Q, (0, 1.735, -.012), (.080, .080, .104)), seg(Q, (0, 1.700, .035), (0, 1.622, .098), .064, .031))
    d = une(.022, d, seg(Q, (.062, 1.728, .040), (.034, 1.632, .080), .020, .015), seg(Q, (.014, 1.738, .098), (.078, 1.776, .042), .015, .012))
    d = une(.018, d, seg(Q, (0, 1.745, .088), (0, 1.652, .118), .012, .013))                       # caballete
    d = une(.014, d, seg(Q, (0, 1.606, .098), (0, 1.545, .116), .017, .003), seg(Q, (.024, 1.612, .080), (.034, 1.562, .086), .011, .002))
    cu = Q.copy(); a = -.42; x, y = Q[..., 0] - .045, Q[..., 1] - 1.712                             # cuenca del ojo inclinada hacia fuera
    cu[..., 0], cu[..., 1] = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
    d = quita(.012, d, eli(cu, (0, 0, .092), (.031, .0175, .034)))
    d = quita(.004, d, seg(Q, (.008, 1.660, .134), (.014, 1.642, .126), .0035, .003))
    d = quita(.004, d, seg(Q, (0, 1.6235, .131), (.026, 1.632, .106), .0032, .002))               # boca
    d = quita(.010, d, seg(Q, (.052, 1.690, .062), (.036, 1.650, .078), .007, .004))                # hueco de la mejilla
    return d + .0012 * ruido(P, 260) * sua(1.60, 1.70, P[..., 1])


def d_cuello(P):
    Q = sim(P)
    return une(.02, une(.04, seg(Q, (0, 1.70, -.030), (0, 1.43, -.014), .050, .066), eli(Q, (0, 1.42, -.01), (.12, .05, .06))), seg(Q, (.044, 1.66, .0), (.030, 1.44, .046), .013, .015))


def ojo(P):
    Q = sim(P)
    d = eli(Q, (.043, 1.7115, .068), (.0265, .0185, .021))
    return np.minimum(d, np.minimum(eli(Q, (.066, 1.7625, .056), (.0075, .006, .0075)), eli(Q, (.073, 1.746, .046), (.006, .005, .006))))


def c_ojo(P):
    Q = sim(P); e = np.hypot((Q[..., 0] - .045) / .0052, (Q[..., 1] - 1.7115) / .0105)
    return mez(CIAN, NEGRO, (e < 1) & (Q[..., 1] < 1.735)), 1.0 * ((e >= 1) | (Q[..., 1] > 1.735))


def tono(vieja):
    return (PIEL_E, PIEL_E_SOMBRA, HUESO, HUESO) if vieja else (PIEL, PIEL_SOMBRA, AZUL, HIELO)


def c_cabeza(vieja):
    a, b, c, _ = tono(vieja)

    def f(P):
        Q = sim(P); col = mez(a, b, .35 + .35 * ruido(P, 45))
        cuenca = np.hypot((Q[..., 0] - .045) / .036, (Q[..., 1] - 1.712) / .024)
        col = mez(col, NEGRO, .85 * (1 - sua(.75, 1.25, cuenca)) * (P[..., 2] > .02))
        col = mez(col, c, .55 * sua(1.752, 1.800, P[..., 1]))
        col = mez(col, b, .7 * (1 - sua(.0, .006, np.abs(Q[..., 1] - 1.626 - Q[..., 0] * .3))) * (Q[..., 0] < .03) * (P[..., 2] > .09))
        return col, 0 * P[..., 0]
    return f


def c_cresta(vieja):
    a, b, c, h = tono(vieja)

    def f(P):
        r = np.linalg.norm((P - np.array((0, 1.72, .0))) * np.array((1, .9, .8)), axis=-1)
        col = mez(a, c, sua(.06, .16, r)); col = mez(col, h, sua(.15, .24, r) * .8)
        return mez(col, b, .25 + .25 * ruido(P, 90)), (0 if vieja else .10) * sua(.16, .24, r) * (np.abs(P[..., 0]) < .03)
    return f


# ---------- cuerpo desnudo ----------
def mano(Q, m, dedo, k=1.0):
    """mano de tres dedos y pulgar con garras; m centro de la palma, dedo hacia donde caen"""
    m = np.array(m, float); u = np.array(dedo, float); u /= np.linalg.norm(u)
    d = eli(Q, m, (.024 * k, .046 * k, .036 * k)); g = None
    for dz, l in ((-.026, .92), (0, 1), (.026, .92)):
        a = m + u * .034 * k + np.array((0, 0, dz * k)); b = a + (u * .058 + np.array((.012, 0, dz * .35))) * k * l; c = b + (u * .046 + np.array((-.014, 0, dz * .1))) * k * l
        d = une(.012 * k, d, une(.006, seg(Q, a, b, .0135 * k, .0115 * k), seg(Q, b, c, .0120 * k, .0085 * k)))
        q = seg(Q, c, c + (u * .036 + np.array((-.010, 0, 0))) * k, .0085 * k, .001); g = q if g is None else np.minimum(g, q)
    a = m + np.array((-.006, .012, .030)) * k; b = a + (u * .036 + np.array((-.012, 0, .030))) * k; c = b + (u * .036 + np.array((-.010, 0, .004))) * k
    d = une(.012 * k, d, seg(Q, a, b, .0145 * k, .012 * k), seg(Q, b, c, .012 * k, .008 * k))
    return d, np.minimum(g, seg(Q, c, c + (u * .030 + np.array((-.006, 0, -.004))) * k, .008 * k, .001))


HOMBRO, CODO, MUNECA, PALMA = (.198, 1.398, 0), (.282, 1.125, -.020), (.312, .865, .030), (.318, .815, .036)
HOMBRO2, CODO2, MUNECA2, PALMA2 = (.128, 1.215, .040), (.196, 1.010, .020), (.186, .815, .092), (.186, .776, .102)
CAE, CAE2 = (.02, -1, .10), (-.05, -1, .22)


def brazo1(Q):
    d = une(.03, eli(Q, (.205, 1.390, 0), (.062, .070, .060)), seg(Q, HOMBRO, CODO, .045, .036), eli(Q, (.238, 1.262, .012), (.040, .075, .040)))
    d = une(.025, d, seg(Q, CODO, MUNECA, .038, .025), eli(Q, (.292, 1.045, -.008), (.040, .085, .042)))
    return d


def brazo2(Q):
    return une(.02, eli(Q, (.132, 1.205, .038), (.038, .045, .040)), seg(Q, HOMBRO2, CODO2, .031, .024), seg(Q, CODO2, MUNECA2, .027, .017), eli(Q, (.194, .955, .042), (.026, .055, .028)))


def d_tronco(P):
    Q = sim(P)
    d = une(.07, eli(Q, (0, .925, -.004), (.122, .100, .092)), eli(Q, (0, 1.075, .0), (.098, .150, .076)), eli(Q, (0, 1.285, -.004), (.158, .150, .108)))
    d = une(.05, d, seg(Q, (0, 1.415, -.012), (.165, 1.405, -.008), .064, .055))
    d = une(.022, d, eli(Q, (.070, 1.338, .074), (.078, .050, .036)))
    for y in (1.215, 1.155, 1.095, 1.030):
        d = une(.014, d, eli(Q, (.031, y, .070 - (1.215 - y) * .03), (.030, .029, .020)))
    for y in (1.225, 1.175, 1.125):
        d = une(.016, d, seg(Q, (.125, y, .035), (.085, y - .03, .068), .014, .010))
    return d


def d_piernas(P):
    Q = sim(P)
    d = une(.045, seg(Q, (.082, .895, 0), (.100, .525, .040), .086, .052), eli(Q, (.112, .74, .012), (.066, .15, .072)))
    d = une(.025, d, eli(Q, (.100, .520, .058), (.044, .052, .040)), seg(Q, (.100, .520, .035), (.100, .245, -.060), .050, .029), eli(Q, (.104, .415, -.028), (.046, .095, .046)))
    d = une(.025, d, seg(Q, (.100, .245, -.062), (.100, .080, .020), .033, .036), eli(Q, (.100, .062, .035), (.048, .040, .052)))
    for dx, l in ((-.042, .90), (.006, 1.0), (.050, .88)):
        d = une(.018, d, seg(Q, (.100 + dx * .5, .052, .055), (.100 + dx, .040, .055 + .075 * l), .027, .023), seg(Q, (.100 + dx, .040, .055 + .075 * l), (.100 + dx * 1.15, .024, .055 + .125 * l), .024, .017))
    return une(.012, d, seg(Q, (.100, .070, -.010), (.100, .035, -.062), .024, .014))


def d_garras_pie(P):
    Q = sim(P); d = seg(Q, (.100, .034, -.062), (.100, .008, -.098), .013, .002)
    for dx, l in ((-.042, .90), (.006, 1.0), (.050, .88)):
        d = np.minimum(d, seg(Q, (.100 + dx * 1.15, .026, .055 + .125 * l), (.100 + dx * 1.2, .008, .055 + .172 * l), .015, .002))
    return d


def d_placas(P):
    """placas dermicas de hombros y antebrazos, y espinas de la espalda"""
    Q = sim(P); d = None
    for a, b, an in (((.155, 1.445, .020), (.262, 1.425, .010), .036), ((.180, 1.425, .040), (.272, 1.372, .040), .032), ((.175, 1.440, -.030), (.268, 1.395, -.045), .032),
                     ((.205, 1.385, .052), (.272, 1.312, .035), .026), ((.300, 1.085, -.040), (.352, 1.190, -.075), .024), ((.306, 1.015, -.030), (.352, 1.095, -.070), .021), ((.312, .950, -.012), (.350, 1.010, -.050), .017)):
        h = hoja(Q, a, b, an, .014, (.55, .75, .2) if a[1] > 1.2 else (0, .3, 1)); d = h if d is None else np.minimum(d, h)
    for y in (1.50, 1.42, 1.34, 1.26):
        d = np.minimum(d, hoja(Q, (0, y, -.085), (0, y + .035, -.165), .018, .010, (0, 1, .4)))
    return d


def c_piel(vieja=False):
    a, b, c, h = tono(vieja)

    def f(P):
        Q = sim(P); n = ruido(P, 38); col = mez(a, b, np.clip(.22 + .30 * n + .25 * sua(.95, .15, P[..., 1]), 0, 1))
        manchas = sua(.35, .75, ruido(P, 75) + .3 * ruido(P, 190))
        zona = np.maximum(sua(.15, .24, Q[..., 0]) * sua(1.15, 1.35, P[..., 1]), sua(-.02, -.08, P[..., 2]))
        col = mez(col, c, .60 * manchas * zona)
        return col, 0 * P[..., 0]
    return f


def c_placas(P):
    col = mez(AZUL, HIELO, sua(-.5, .8, ruido(P, 60)))
    return mez(col, PIEL, .25), 0 * P[..., 0]


def liso(color, emision=0.0, var=.12, f=60):
    def g(P):
        return np.asarray(color) * (1 + var * ruido(P, f))[..., None], np.full(P.shape[:-1], float(emision))
    return g


# ---------- explorador ----------
def d_mono(P):
    Q = sim(P)
    d = une(.03, np.minimum(d_tronco(P) - .014, 9), brazo1(Q) - .013)
    d = une(.04, d, seg(Q, (.085, .90, 0), (.100, .49, .012), .098, .072), seg(Q, (.100, .49, .012), (.100, .20, -.004), .070, .062))
    arr = .004 * np.sin(P[..., 1] * 95 + 3 * ruido(P, 14)) * (sua(.62, .52, P[..., 1]) + sua(.17, .24, Q[..., 0]) * (P[..., 1] > 1))  # arrugas
    return np.maximum(d + arr, seg(Q, MUNECA, (.32, .70, .05), .03, .03) * -1)


def d_peto(P):
    Q = sim(P); b = d_tronco(P)
    casco = np.maximum(b - .040, -(b - .012))
    frente = np.maximum(casco, np.maximum(1.205 - .10 * Q[..., 0] - P[..., 1], P[..., 1] - 1.425)); frente = np.maximum(frente, Q[..., 0] - .150)
    escote = np.hypot(Q[..., 0] / .085, (P[..., 1] - 1.46) / .075) - 1
    frente = quita(.008, frente, escote * .07)
    ranura = np.minimum(np.abs(Q[..., 0] - .060) - .0025, np.abs(P[..., 1] - 1.285 - .25 * Q[..., 0]) - .0025)
    frente = quita(.004, frente, np.maximum(ranura, .03 - P[..., 2]))
    vientre = np.maximum(np.maximum(b - .030, -(b - .012)), np.maximum(1.120 + .5 * Q[..., 0] - P[..., 1], P[..., 1] - 1.190)); vientre = np.maximum(vientre, .02 - P[..., 2])
    return np.minimum(frente, vientre)


def d_hombreras(P):
    Q = sim(P); e = eli(Q, (.222, 1.392, 0), (.092, .098, .096)); cap = np.maximum(np.maximum(e, -(e + .020)), 1.352 - .35 * (Q[..., 0] - .2) - P[..., 1])
    cap = np.maximum(cap, .150 - Q[..., 0])
    e2 = eli(Q, (.238, 1.340, 0), (.080, .085, .084)); capa2 = np.maximum(np.maximum(e2, -(e2 + .018)), np.maximum(1.285 - P[..., 1], .20 - Q[..., 0]))
    guante = np.maximum(np.maximum(seg(Q, CODO, MUNECA, .064, .050), -(seg(Q, CODO, MUNECA, .040, .030))), np.maximum(P[..., 1] - 1.055, .885 - P[..., 1]))
    rod = np.maximum(eli(Q, (.100, .505, .045), (.068, .085, .062)), .035 - P[..., 2])
    return np.minimum(np.minimum(cap, capa2), np.minimum(guante, rod))


def d_luces(P):
    Q = sim(P)
    disco = np.maximum(np.linalg.norm(Q - np.array((.262, 1.405, .070)), axis=-1) - .021, -9)
    pant = caja(Q, (.349, .975, .018), (.010, .042, .022), .004)
    d = np.minimum(disco, pant)
    for s in ((.052, 1.205, .118),):
        d = np.minimum(d, une(.008, seg(Q, s, (.105, 1.150, .118), .010, .010), seg(Q, (.105, 1.150, .118), (.150, 1.175, .060), .010, .010)))
    return d


def d_correas(P):
    Q = sim(P); b = d_tronco(P)
    tir = np.maximum(np.maximum(b - .050, -(b - .02)), np.maximum(np.abs(Q[..., 0] - .092 - .15 * (P[..., 1] - 1.3)) - .014, np.maximum(1.0 - P[..., 1], P[..., 1] - 1.50)))
    cinto = np.maximum(np.maximum(b - .036, -(b - .005)), np.abs(P[..., 1] - .985) - .026)
    muslo = seg(Q, (.085, .90, 0), (.100, .49, .012), .098, .072)
    m1 = np.maximum(np.abs(muslo - .004) - .009, np.abs(P[..., 1] - .72 - .25 * (Q[..., 0] - .1)) - .013)
    m2 = np.maximum(np.abs(muslo - .004) - .009, np.abs(P[..., 1] - .62) - .011)
    bol = np.minimum(caja(Q, (.105, .925, .100), (.034, .040, .024), .010), caja(Q, (.168, .930, .015), (.024, .046, .036), .010))
    bol = np.minimum(bol, np.minimum(caja(Q, (.190, .700, .010), (.022, .058, .036), .010), caja(Q, (.293, 1.235, .025), (.020, .034, .030), .008)))
    return np.minimum(np.minimum(np.minimum(tir, cinto), np.minimum(m1, m2)), bol)


def d_bota(P):
    Q = sim(P)
    d = une(.035, seg(Q, (.100, .335, -.004), (.100, .09, -.004), .082, .070), eli(Q, (.102, .062, .060), (.064, .060, .118)), eli(Q, (.100, .05, -.03), (.058, .05, .06)))
    for y in (.29, .225, .155):
        d = np.minimum(d, np.maximum(seg(Q, (.100, .34, -.004), (.100, .09, -.004), .092, .080), np.abs(P[..., 1] - y) - .012))
    return np.maximum(d, .022 - P[..., 1])


def d_suela(P):
    Q = sim(P); d = np.maximum(np.maximum(eli(Q, (.102, .02, .040), (.072, .06, .148)), P[..., 1] - .034), .010 - P[..., 1])
    for z in (-.07, -.02, .03, .08, .13):
        d = np.minimum(d, caja(Q, (.102, .010, z), (.050, .010, .010), .003))
    return d


def d_forro(P):
    Q = sim(P); r = np.hypot(np.hypot(Q[..., 0] - .100, P[..., 2] + .004) - .080, (P[..., 1] - .352) * .8) - .022
    return r + .006 * ruido(P, 170)


def d_respirador(P):
    Q = sim(P)
    d = une(.01, eli(Q, (0, 1.548, .118), (.040, .032, .036)), seg(Q, (.034, 1.548, .108), (.060, 1.540, .085), .024, .021))
    m = une(.01, seg(Q, (.062, 1.540, .080), (.105, 1.500, .055), .016, .016), seg(Q, (.105, 1.500, .055), (.110, 1.440, .095), .016, .016))
    return np.minimum(d, m + .0025 * np.sin(np.linalg.norm(Q - np.array((.0, 1.548, .118)), axis=-1) * 520))


def d_metal(P):
    Q = sim(P); r = np.hypot(Q[..., 0] / 1.12, P[..., 2] + .008)
    aro = np.hypot(r - .092, (P[..., 1] - 1.468) * .75) - .021
    heb = caja(Q, (0, .985, .122), (.030, .024, .012), .005)
    moc = une(.02, caja(P, (0, 1.29, -.185), (.125, .150, .060), .030), caja(P, (0, 1.17, -.215), (.095, .060, .050), .025))
    bomb = seg(Q, (.105, 1.42, -.205), (.105, 1.18, -.205), .040, .040)
    return np.minimum(np.minimum(aro, heb), np.minimum(moc, bomb))


def d_guante_m(P):
    Q = sim(P); d, _ = mano(Q, PALMA, CAE, 1.12)
    return une(.02, d, seg(Q, (.308, .905, .024), (.316, .845, .034), .036, .032))


HERR = np.array((-.335, .735, .085))


def d_herramienta(P):
    d = une(.006, caja(P, HERR, (.024, .085, .032), .010), caja(P, HERR + np.array((0, .055, .035)), (.017, .040, .020), .008))
    return np.minimum(d, seg(P, HERR + np.array((0, -.08, 0)), HERR + np.array((0, -.125, .002)), .024, .017))


def d_cristal(P):
    a = HERR + np.array((0, -.115, .002))
    return np.minimum(hoja(P, a, a + np.array((.004, -.150, .012)), .024, .020, (0, 0, 1)), np.minimum(caja(P, HERR + np.array((0, .02, .034)), (.012, .030, .006), .003),
                      hoja(P, a, a + np.array((-.030, -.070, .014)), .012, .010, (0, 0, 1))))


def c_blanco(P):
    s = sua(.35, .85, ruido(P, 55) * .5 + ruido(P, 160) * .5)
    return mez(BLANCO, (.25, .26, .28), .55 * s), 0 * P[..., 0]


# ---------- erudito ----------
def r_tunica(y):
    return np.interp(y, (.10, .45, .80, 1.00, 1.20, 1.40), (.268, .238, .192, .150, .172, .178))


def d_falda(P, amp=1.0, y0=.10, y1=1.44, k=1.0, fr=11):
    th = np.arctan2(P[..., 2], P[..., 0]); y = P[..., 1]; baja = sua(1.02, .30, y)
    r = r_tunica(y) * k * (1 + amp * .055 * baja * (np.cos(th * fr + 2 * np.sin(y * 2)) + .4 * np.cos(th * fr * 2.3)))
    e = np.hypot(P[..., 0], P[..., 2] / .80)
    return np.maximum((e - r) * .72, np.maximum(y0 - y, y - y1))


def d_tunica(P):
    y = P[..., 1]; borde = .20 + .10 * np.abs(np.sin(np.arctan2(P[..., 2], P[..., 0]) * 1.5))
    ab = np.abs(P[..., 0]) - np.interp(y, (.1, 1.0, 1.5), (.150, .055, .05))
    d = np.maximum(d_falda(P), borde - y)
    return np.maximum(d, np.where(P[..., 2] > 0, -ab, -1) * .8)


def d_estola(P):
    """paneles delantero y trasero con punta"""
    y, x = P[..., 1], np.abs(P[..., 0]); b = d_falda(P, .35, .0, 1.5, 1.05)
    ancho = np.interp(y, (.28, .42, 1.0, 1.4), (.0, .088, .060, .072))
    return np.maximum(np.maximum(b, -(b + .022)), np.maximum(x - ancho, .285 - y))


def d_manga(P, lado):
    if lado > 0:
        a, b, c = np.array(HOMBRO), np.array(CODO), np.array((.312, .935, .020))
    else:
        a, b, c = np.array((-.198, 1.398, 0)), np.array(CODO_B), np.array(CODO_B) + (np.array(MANO_B) - np.array(CODO_B)) * .62
    u = (c - b) / np.linalg.norm(c - b)
    d = une(.04, seg(P, a, b, .066, .066), seg(P, b, c + u * .04, .066, .098)); d += .005 * np.sin((P @ u) * 95 + 2 * ruido(P, 18))
    hueco = seg(P, c - u * .02, c + u * .12, .060, .098)
    return np.maximum(quita(.01, d, hueco), (P - c) @ u)


def d_capa(P):
    """esclavina de dos capas con picos y cuello vuelto"""
    th = np.arctan2(P[..., 0], P[..., 2]); y = P[..., 1]; r = np.hypot(P[..., 0], P[..., 2] / .66)
    def capa(y0, r0, r1, pico):
        fin = y0 - pico * np.abs(np.cos(th * 1.0)) ** 6 - .5 * pico * np.abs(np.sin(th)) ** 8
        t = np.clip((1.50 - y) / (1.50 - y0), 0, 1.4); R = r0 + (r1 - r0) * t ** .62 + .006 * np.cos(th * 16) * t
        c = np.abs(r - R) * .75 - .010
        return np.maximum(c, np.maximum(fin - y, y - 1.52))
    d = np.minimum(capa(1.265, .090, .292, .085), capa(1.345, .088, .245, .060))
    cuello = np.hypot(np.hypot(P[..., 0] / 1.05, P[..., 2] + .012) - .096, (y - 1.500) * .55) - .021
    return np.minimum(d, cuello)


def d_cinto_e(P):
    b = d_falda(P, 0, .0, 1.6, 1.0)
    return np.minimum(np.maximum(b - .018, np.abs(P[..., 1] - 1.020) - .030), np.maximum(b - .024, np.abs(P[..., 1] - .985) - .008))


def d_gemas(P):
    d = np.minimum(eli(P, (0, 1.020, .148), (.026, .030, .016)), eli(P, (0, 1.415, .152), (.024, .027, .016)))
    return np.minimum(d, eli(P, (0, .930, .160), (.012, .016, .010)))


def d_aros(P):
    d = 9
    for c, r in (((0, 1.020, .140), .036), ((0, 1.415, .144), .033)):
        d = np.minimum(d, np.hypot(np.hypot(P[..., 0] - c[0], P[..., 1] - c[1]) - r, P[..., 2] - c[2] - .004) - .0085)
    return d


CODO_B, MANO_B = (-.275, 1.130, -.030), (-.345, 1.120, .205)   # brazo derecho doblado: sujeta el baculo
BX, BZ = -.362, .222


def d_baculo(P):
    t = np.array((BX, 0, BZ))
    d = seg(P, t + (0, .02, 0), t + (0, 1.62, 0), .013, .016) + .002 * np.sin(P[..., 1] * 60 + 3 * np.arctan2(P[..., 2] - BZ, P[..., 0] - BX))
    for s in (1, -1):
        d = une(.012, d, seg(P, t + (0, 1.60, 0), t + (s * .060, 1.70, 0), .017, .013), seg(P, t + (s * .060, 1.70, 0), t + (s * .052, 1.81, 0), .013, .009), seg(P, t + (s * .052, 1.81, 0), t + (s * .022, 1.875, 0), .010, .002))
    return d


def d_bola(P):
    t = np.array((BX, 1.745, BZ))
    aro = np.hypot(np.hypot(P[..., 0] - BX + .055, P[..., 1] - 1.56) - .030, P[..., 2] - BZ) - .0035
    return np.minimum(np.minimum(hoja(P, t - (0, .005, 0), t + (0, .080, 0), .024, .024, (0, 0, 1)), hoja(P, t + (0, .005, 0), t - (0, .060, 0), .024, .024, (0, 0, 1))), aro)


def d_mano_b(P):
    Q = P.copy(); m = np.array((BX, 1.122, BZ))
    d = une(.02, seg(P, np.array(CODO_B), np.array(MANO_B) - (0, 0, .02), .036, .025), eli(P, m + (.026, 0, -.016), (.022, .040, .034)))
    for k in range(4):
        y = m[1] + .034 - k * .021
        d = une(.006, d, seg(P, (BX + .026, y, BZ + .004), (BX + .006, y - .003, BZ + .028), .0115, .0105), seg(P, (BX + .006, y - .003, BZ + .028), (BX - .024, y - .006, BZ + .012), .0105, .0075))
    return d


def c_tela(base, glifos):
    def f(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; col = mez(base, np.asarray(base) * .45, .5 + .5 * ruido(P, 30)); em = 0 * x
        if glifos:
            ancho = np.interp(y, (.28, .42, 1.0, 1.4), (.0, .088, .060, .072)); b = ancho - x
            col = mez(col, ORO, 1 - sua(.009, .012, b))
            l = np.minimum(np.abs(x - .028 - .012 * np.sign(np.sin(y * 42))) - .0022, np.where((np.sin(y * 42 + .4) > .93), x - .040, 1))
            l = np.minimum(l, np.where(np.abs(np.mod(y, .15) - .075) < .034, np.abs(np.hypot(x, (np.mod(y, .15) - .075) * .75) - .017) - .0024, 1))
            g = (1 - sua(0, .0028, l)) * (b > .016) * (y < 1.36); col = mez(col, CIAN, g); em = g * .8
        return col, em
    return f


def c_tunica(P):
    th = np.arctan2(P[..., 2], P[..., 0]); y = P[..., 1]; x = np.abs(P[..., 0]); borde = .20 + .10 * np.abs(np.sin(th * 1.5))
    col = mez(TELA, TELA2, .5 + .5 * ruido(P, 24)); ab = x - np.interp(y, (.1, 1.0, 1.5), (.150, .055, .05))
    oro = np.maximum(1 - sua(.016, .020, y - borde), (1 - sua(.014, .018, ab)) * (P[..., 2] > 0))
    linea = (1 - sua(.001, .004, np.abs(y - borde - .050 - .012 * np.sign(np.sin(th * 26)))))
    col = mez(mez(col, ORO, oro), CIAN, linea * .9)
    return col, linea * .55


def c_capa(P):
    th = np.arctan2(P[..., 0], P[..., 2]); y = P[..., 1]
    f1 = 1.265 - .085 * np.abs(np.cos(th)) ** 6 - .0425 * np.abs(np.sin(th)) ** 8; f2 = 1.345 - .060 * np.abs(np.cos(th)) ** 6 - .03 * np.abs(np.sin(th)) ** 8
    r = np.hypot(P[..., 0], P[..., 2] / .66); fuera = r > .088 + (.245 - .088) * np.clip((1.5 - y) / .155, 0, 1.4) ** .62 + .02
    b = np.where(fuera, y - f1, np.where(y > f2 - .01, y - f2, y - f1)); col = mez(TELA2, (.13, .21, .30), .5 + .5 * ruido(P, 26))
    col = mez(col, ORO, 1 - sua(.013, .016, b)); g = 1 - sua(.001, .0035, np.abs(b - .036 - .007 * np.sign(np.sin(th * 30))))
    return mez(col, CIAN, g * .9), g * .6


# ---------- partes de cada variante: (campo, caja, paso, triangulos en baja, color) ----------
def lados(f, x0, x1, y0, y1, z0, z1, paso, tris, col):
    """la misma parte a cada lado del cuerpo, en mallas separadas"""
    return [(f, (s * x1 if s < 0 else x0, y0, z0), (-x0 if s < 0 else x1, y1, z1), paso, tris, col) for s in (1, -1)]


def cabeza(vieja, base=1.40):
    return [(lambda P: une(.012, une(.03, d_cabeza(P), d_cuello(P)), 9 + 0 * P[..., 0]), (-.13, base, -.13), (.13, 1.83, .15), .0026, 1500, c_cabeza(vieja)),
            (d_cresta, (-.16, 1.62, -.21), (.16, 2.02, .10), .0026, 1100, c_cresta(vieja))] + lados(ojo, .012, .082, 1.685, 1.775, .03, .095, .0014, 70, c_ojo)


def partes(v):
    Mq = lambda P: mano(sim(P), PALMA, CAE)
    M2 = lambda P: mano(sim(P), PALMA2, CAE2, .80)
    segundos = lados(lambda P: une(.012, brazo2(sim(P)), M2(P)[0]), .085, .26, .60, 1.27, -.03, .19, .0032, 480, c_piel()) + lados(lambda P: M2(P)[1], .10, .26, .58, .76, .03, .21, .002, 50, liso(GARRA))
    if v == "natural":
        cuerpo = lambda P: une(.030, une(.045, d_tronco(P), d_piernas(P)), brazo1(sim(P)), brazo2(sim(P))) + .0009 * ruido(P, 210)
        return cabeza(False) + [(cuerpo, (-.37, 0, -.14), (.37, 1.48, .20), .0045, 3300, c_piel())] \
            + lados(lambda P: une(.012, seg(sim(P), CODO, MUNECA, .030, .025), Mq(P)[0]), .26, .40, .66, .95, -.05, .13, .0028, 300, c_piel()) \
            + lados(lambda P: Mq(P)[1], .26, .40, .60, .78, -.05, .14, .002, 60, liso(GARRA)) + segundos[2:] \
            + lados(lambda P: M2(P)[0], .13, .26, .62, .83, .02, .20, .0026, 240, c_piel()) \
            + [(d_placas, (-.37, .93, -.18), (.37, 1.56, .07), .0032, 620, c_placas), (d_garras_pie, (-.19, 0, -.11), (.19, .05, .25), .0025, 150, liso(GARRA))]
    if v == "explorador":
        return cabeza(False, 1.47) + segundos + [
            (d_mono, (-.36, .15, -.15), (.36, 1.47, .16), .0045, 1700, liso(MONO, 0, .30, 45)), (d_peto, (-.18, 1.10, -.16), (.18, 1.44, .17), .003, 700, c_blanco),
            (d_hombreras, (-.37, .40, -.12), (.37, 1.50, .14), .0035, 1000, c_blanco), (d_luces, (-.37, .92, .0), (.37, 1.44, .14), .0025, 260, liso(CIAN, 1.0)),
            (d_correas, (-.33, .56, -.16), (.33, 1.51, .17), .0032, 1000, liso(CUERO, 0, .25)), (d_bota, (-.19, 0, -.12), (.19, .36, .20), .0035, 700, liso(CUERO, 0, .3)),
            (d_suela, (-.19, -.005, -.12), (.19, .04, .20), .0032, 220, liso(CUERO_OSC)), (d_forro, (-.21, .31, -.12), (.21, .39, .12), .0035, 220, liso(FORRO, 0, .3, 150)),
            (d_respirador, (-.14, 1.41, .02), (.14, 1.60, .17), .0022, 480, liso(NARANJA)), (d_metal, (-.17, 1.09, -.27), (.17, 1.51, .14), .0035, 600, liso(METAL, 0, .25)),
            (d_herramienta, (-.38, .60, .03), (-.29, .83, .16), .0025, 160, liso(BLANCO)), (d_cristal, (-.40, .44, .04), (-.29, .80, .14), .0022, 120, liso(HIELO, .9))] \
            + lados(d_guante_m, .25, .41, .62, .93, -.06, .16, .0032, 330, liso(METAL, 0, .3))
    return cabeza(True, 1.44) + [
        (lambda P: d_falda(P, 1.0, .055, 1.0, .90, 15), (-.30, .04, -.24), (.30, 1.0, .24), .0045, 520, liso(CREMA, 0, .14, 40)),
        (d_tunica, (-.32, .15, -.26), (.32, 1.45, .26), .0042, 1100, c_tunica), (d_estola, (-.13, .27, -.26), (.13, 1.49, .26), .0028, 620, c_tela(TELA, True)),
        (d_capa, (-.36, 1.12, -.24), (.36, 1.56, .24), .0032, 1200, c_capa), (d_cinto_e, (-.20, .97, -.17), (.20, 1.06, .17), .003, 260, liso(CUERO, 0, .3)),
        (d_gemas, (-.04, .90, .12), (.04, 1.45, .18), .002, 90, liso(CIAN, 1.0)), (d_aros, (-.05, .97, .11), (.05, 1.46, .17), .002, 200, liso(ORO)),
        (lambda P: d_manga(P, 1), (.13, .90, -.14), (.44, 1.47, .14), .004, 420, c_tunica_manga), (lambda P: d_manga(P, -1), (-.44, 1.00, -.14), (-.13, 1.47, .20), .004, 460, c_tunica_manga),
        (lambda P: une(.012, seg(P, CODO, MUNECA, .030, .025), mano(P, PALMA, CAE)[0]), (.26, .66, -.05), (.40, 1.00, .13), .0028, 340, c_piel(True)), (lambda P: mano(P, PALMA, CAE)[1], (.26, .60, -.05), (.40, .78, .14), .002, 50, liso(GARRA)),
        (d_mano_b, (-.41, 1.05, -.07), (-.24, 1.19, .27), .0028, 380, c_piel(True)), (d_piernas_e, (-.19, 0, -.05), (.19, .13, .22), .0035, 320, c_piel(True)), (d_garras_pie, (-.19, 0, .10), (.19, .05, .25), .0025, 110, liso(GARRA)),
        (d_baculo, (-.45, 0, .18), (-.27, 1.89, .27), .003, 420, c_baculo), (d_bola, (-.46, 1.51, .19), (-.32, 1.84, .26), .002, 170, liso(CIAN, 1.0))]


def d_piernas_e(P):
    return np.maximum(d_piernas(P), P[..., 1] - .13)


def c_tunica_manga(P):
    col = mez(TELA, TELA2, .5 + .5 * ruido(P, 24))
    if P[..., 0].mean() > 0:
        b = P[..., 1] - .935
    else:
        u = np.array(MANO_B) - np.array(CODO_B); b = np.linalg.norm(u) * .62 - (P - np.array(CODO_B)) @ (u / np.linalg.norm(u))
    return mez(col, ORO, 1 - sua(.022, .026, b)), 0 * b


def c_baculo(P):
    y = P[..., 1]; col = mez((.19, .12, .075), (.09, .055, .035), .5 + .5 * ruido(P * np.array((3, .4, 3)), 90))
    return mez(col, METAL, (y > 1.59) | (y < .26) | (np.abs(y - 1.30) < .02)), 0 * y


# ---------- esqueleto ----------
def huesos(v):
    der = dict(codo=CODO, muneca=MUNECA) if v != "erudito" else dict(codo=(-CODO_B[0],) + CODO_B[1:], muneca=(-MANO_B[0],) + MANO_B[1:])
    E = [e for e in ESQ0 if not e[0].startswith(("brazo", "antebrazo"))]
    for s, n in ((1, "I"), (-1, "D")):
        m = lambda p: (s * p[0], p[1], p[2])
        q = der if s < 0 else dict(codo=CODO, muneca=MUNECA)
        E += [("brazo_" + n, m(HOMBRO), m(q["codo"]), "columna"), ("antebrazo_" + n, m(q["codo"]), m(q["muneca"]), "brazo_" + n)]
        if v != "erudito":
            E += [("bmenor_" + n, m(HOMBRO2), m(CODO2), "columna"), ("amenor_" + n, m(CODO2), m(MUNECA2), "bmenor_" + n)]
    return E


ESQ0 = list(H.ESQUELETO)
H.GROSOR.update(bmenor=.034, amenor=.028, brazo=.052, antebrazo=.042, cabeza=.10)


def pesos(v, p):
    x, y, z = p
    if v == "erudito":
        if x < -.25 and z > .10 and (abs(x - BX) < .10 and abs(z - BZ) < .06):
            return [("antebrazo_D", 1.0)]
        if y < 1.0 and not (x > .25 and y > .58):  # la tunica acompana a las dos piernas sin partirse
            t = float(sua(-.16, .16, np.float64(x))); q = float(sua(1.0, .72, np.float64(y))); r = float(sua(.66, .30, np.float64(y)))
            if y < .13 and z > .03 and abs(abs(x) - .1) < .08:
                return [("pie_" + ("I" if x > 0 else "D"), 1.0)]
            out = {"raiz": 1 - q}
            for n, w in (("I", t), ("D", 1 - t)):
                out["muslo_" + n] = q * w * (1 - .75 * r); out["espinilla_" + n] = q * w * .75 * r
            return [(k, w) for k, w in out.items() if w > .01][:4]
        if y > 1.46 and abs(x) < .16:
            pass
        elif y > 1.12 and math.hypot(x, z) < .34 and not (abs(x) > .20 and y < 1.30):
            b = float(sua(.17, .30, np.float64(abs(x)))) * .55
            return [("columna", 1 - b), ("brazo_" + ("I" if x > 0 else "D"), b)] if b > .01 else [("columna", 1.0)]
    if v == "explorador" and x < -.28 and y < .84 and z > .055:
        return [("antebrazo_D", 1.0)]
    if y > 1.60:
        return [("cabeza", 1.0)]
    return H.pesos_hueso(p, .024)


# ---------- mallas ----------
def malla_sdf(parte):
    """vertices (glTF) y caras de la superficie de una parte"""
    f, lo, hi, paso, tris, col = parte
    lo, hi = np.array(lo, float) - 3 * paso, np.array(hi, float) + 3 * paso
    n = np.ceil((hi - lo) / paso).astype(int); ejes = [lo[i] + paso * np.arange(n[i]) for i in range(3)]
    campo = np.empty(n, np.float32)
    for i in range(0, n[0], 24):
        campo[i:i + 24] = f(np.stack(np.meshgrid(ejes[0][i:i + 24], ejes[1], ejes[2], indexing="ij"), -1))
    campo[0], campo[-1], campo[:, 0], campo[:, -1], campo[:, :, 0], campo[:, :, -1] = (1,) * 6
    g = H.openvdb.FloatGrid(1.0); g.copyFromArray(campo)
    v, t, q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    return lo + paso * v, [tuple(x) for x in t] + [tuple(x) for x in q]


def objeto(nombre, V, caras):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], caras); me.update()
    ob = bpy.data.objects.new(nombre, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def pintar(ob, col, nombre="Col"):
    me = ob.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    c, e = col(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)); c = np.clip(np.broadcast_to(c, (n, 3)), 0, 1)
    for nom, val in ((nombre, c), ("Brillo", c * np.asarray(e, float)[:, None])):
        a = me.color_attributes.new(nom, "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.c_[val, np.ones(n)].astype(np.float32).ravel())


def reducir(ob, tris):
    m = ob.modifiers.new("r", "DECIMATE"); m.ratio = min(1, tris / max(1, sum(len(p.vertices) - 2 for p in ob.data.polygons)))
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); return me


def unir(obs, nombre):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = nombre
    for p in obs[0].data.polygons:
        p.use_smooth = True
    return obs[0]


def hornear(alta, baja, v):
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 1
    b = sc.render.bake; b.use_selected_to_active = True; b.cage_extrusion = .012; b.max_ray_distance = .03; b.margin = 6
    ma = bpy.data.materials.new("alta"); ma.use_nodes = True; N = ma.node_tree; at = N.nodes.new("ShaderNodeAttribute"); em = N.nodes.new("ShaderNodeEmission")
    N.links.new(at.outputs["Color"], em.inputs["Color"]); sal = N.nodes["Material Output"]; pr = N.nodes["Principled BSDF"]; alta.data.materials.clear(); alta.data.materials.append(ma)
    mb = bpy.data.materials.new("gliesano_" + v); mb.use_nodes = True; NB = mb.node_tree; baja.data.materials.clear(); baja.data.materials.append(mb); im = {}
    bpy.ops.object.select_all(action="DESELECT"); alta.select_set(True); baja.select_set(True); bpy.context.view_layer.objects.active = baja
    for k, tipo, atr, lado in (("color", "EMIT", "Col", TEX), ("brillo", "EMIT", "Brillo", TEX // 2), ("ao", "AO", None, TEX), ("normal", "NORMAL", None, TEX)):
        i = im[k] = bpy.data.images.new(f"{v}_{k}", lado, lado, float_buffer=False); i.colorspace_settings.name = "sRGB" if k in ("color", "brillo") else "Non-Color"
        t = NB.nodes.new("ShaderNodeTexImage"); t.image = i; NB.nodes.active = t; im[k + "_n"] = t
        at.attribute_name = atr or "Col"; N.links.new((em if tipo == "EMIT" else pr).outputs[0], sal.inputs["Surface"]); sc.cycles.samples = 24 if tipo == "AO" else 1
        bpy.ops.object.bake(type=tipo)
    c = np.empty(TEX * TEX * 4, np.float32); a = c.copy(); im["color"].pixels.foreach_get(c); im["ao"].pixels.foreach_get(a)
    c = c.reshape(-1, 4); c[:, :3] *= (.35 + .65 * np.clip(a.reshape(-1, 4)[:, :1], 0, 1) ** .8) ; im["color"].pixels.foreach_set(c.ravel()); im["color"].update()
    B = NB.nodes["Principled BSDF"]; nm = NB.nodes.new("ShaderNodeNormalMap")
    NB.links.new(im["color_n"].outputs[0], B.inputs["Base Color"]); NB.links.new(im["normal_n"].outputs[0], nm.inputs["Color"]); NB.links.new(nm.outputs[0], B.inputs["Normal"])
    NB.links.new(im["brillo_n"].outputs[0], B.inputs["Emission Color"]); B.inputs["Emission Strength"].default_value = 1.0; B.inputs["Roughness"].default_value = .62
    NB.nodes.remove(im["ao_n"])
    for i in (im["color"], im["normal"], im["brillo"]):
        i.pack()


def vincular(ob, arm, v):
    for n, *_ in H.ESQUELETO:
        ob.vertex_groups.new(name=n)
    for w in ob.data.vertices:
        for n, k in pesos(v, tuple(H.gltf_de(w.co))):
            ob.vertex_groups[n].add([w.index], k, "REPLACE")
    ob.parent = arm; ob.modifiers.new("Armadura", "ARMATURE").object = arm


def brazos_extra(arm, v):
    for clip, N in (("Walk", H.N_WALK), ("Idle", H.N_IDLE)):
        (H.clip_walk if clip == "Walk" else H.clip_idle)(arm)
        for f in range(1, N + 2):
            u = (f - 1) / N * 2 * math.pi
            for lado, s in (("I", 0), ("D", math.pi)):
                if v == "erudito":
                    if lado == "D":
                        H.pose(arm, "brazo_D", f, rot=(0, 0, 0)); H.pose(arm, "antebrazo_D", f, rot=(.02 * math.sin(u), 0, 0))
                    continue
                a = .16 if clip == "Walk" else .05
                H.pose(arm, "bmenor_" + lado, f, rot=(a * math.sin(u + s), 0, 0)); H.pose(arm, "amenor_" + lado, f, rot=(.10 + a * .8 * math.sin(u + s + .8), 0, 0))


def exportar(ruta, obs, anim):
    for o in [o for o in bpy.context.scene.objects if o.name.startswith("Icosphere")]:
        bpy.data.objects.remove(o)  # icosfera por defecto de bpy: no es parte del personaje
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.export_scene.gltf(filepath=ruta, export_format="GLB", use_selection=True, export_yup=True, export_image_format="JPEG", export_jpeg_quality=86, export_materials="EXPORT",
                              export_vertex_color="ACTIVE" if not anim else "NONE", export_draco_mesh_compression_enable=False, export_animations=anim, export_animation_mode="ACTIONS", export_skins=anim)


def variante(v, carpeta):
    H.limpiar(); H.ESQUELETO[:] = huesos(v); altas, bajas, lejos = [], [], []
    for i, p in enumerate(partes(v)):
        V, C = malla_sdf(p)
        if not C:
            raise RuntimeError(f"{v}: la parte {i} sale vacia")
        o = objeto(f"p{i}", V, C); me, me1 = reducir(o, p[4]), reducir(o, max(8, p[4] * .085))
        for lista, m in ((bajas, me), (lejos, me1)):
            q = bpy.data.objects.new("b", m); bpy.context.scene.collection.objects.link(q); lista.append(q)
        pintar(lejos[-1], p[5]); pintar(o, p[5]); altas.append(o)
    alta, baja, l1 = unir(altas, "alta"), unir(bajas, "gliesano_" + v), unir(lejos, f"gliesano_{v}_lod1")
    l1.data.color_attributes.remove(l1.data.color_attributes["Brillo"]); l1.data.materials.append(H.material_color("gliesano_lejos", .6))
    bpy.context.view_layer.objects.active = baja; bpy.ops.object.select_all(action="DESELECT"); baja.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode="OBJECT")
    l1.hide_render = True; hornear(alta, baja, v); bpy.data.objects.remove(alta)
    arm = H.esqueleto("gliesano_" + v); vincular(baja, arm, v); brazos_extra(arm, v)
    arm.animation_data.action = bpy.data.actions["Walk"]
    exportar(os.path.join(carpeta, f"gliesano_{v}.glb"), [arm, baja], True); exportar(os.path.join(carpeta, f"gliesano_{v}_lod1.glb"), [l1], False)
    print(f"[{v}] triangulos {H.tris_de([baja])} / lejos {H.tris_de([l1])}", flush=True)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(a[0] if a else SALIDA, exist_ok=True)
    for v in a[1:] or ("explorador", "natural", "erudito"):
        variante(v, a[0] if a else SALIDA)
