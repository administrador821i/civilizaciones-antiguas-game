"""Componentes del mundo frío (Gliese 163 d) según la lámina 'Cúpulas y ciudad' y la guía polar:
faro (18 m), puente_arco (28 m de luz), bloque_habitacional (10x10 m, 9 m), cupula_refugio (Ø12, 8.5 m),
farola_hielo (2.5 m) y oruga (6 m, vehículo de orugas polar).
Reutiliza 10_ciudad_lib.py (Pieza, exporta: UV, COLOR_0, materiales por nombre, GLB sin Draco).

Uso:
  blender -b --python 11_ciudad_frio.py -- [carpeta_salida] [nombre ...]          exporta GLB
  blender -b --python 11_ciudad_frio.py -- render entrada.glb salida.png [azimut] [elevación] [muestras]
"""
import os, sys, math, random, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
TAU = math.tau; PI = math.pi


# ---------- utilidades geométricas propias ----------

def prisma_eje(P, m, poli, eje, t0, t1):
    """prisma convexo: poli son pares (a, b) en los dos ejes distintos de `eje` (en orden x,y,z), extruido de t0 a t1"""
    idx = 'xyz'.index(eje); a, b = [i for i in range(3) if i != idx]

    def pt(p, t):
        v = [0.0, 0.0, 0.0]; v[a] = p[0]; v[b] = p[1]; v[idx] = t; return tuple(v)
    n = len(poli)
    for k in range(n):
        A, B = poli[k], poli[(k + 1) % n]
        P.quad(m, pt(A, t0), pt(B, t0), pt(B, t1), pt(A, t1))
    for k in range(1, n - 1):
        P.tri(m, pt(poli[0], t1), pt(poli[k], t1), pt(poli[k + 1], t1))
        P.tri(m, pt(poli[0], t0), pt(poli[k + 1], t0), pt(poli[k], t0))


def cilindro_eje(P, m, c, r, w, eje, n=12):
    """disco (rueda, tapa) de radio r y grosor w con eje en `eje`, centrado en c"""
    idx = 'xyz'.index(eje); a, b = [i for i in range(3) if i != idx]
    ring = [(math.cos(k / n * TAU) * r, math.sin(k / n * TAU) * r) for k in range(n)]
    s0, s1 = c[idx] - w / 2, c[idx] + w / 2

    def p3(s, u, v):
        p = [0.0, 0.0, 0.0]; p[idx] = s; p[a] = c[a] + u; p[b] = c[b] + v; return tuple(p)
    for k in range(n):
        A, B = ring[k], ring[(k + 1) % n]
        P.quad(m, p3(s0, *A), p3(s0, *B), p3(s1, *B), p3(s1, *A))
        P.tri(m, p3(s1, 0, 0), p3(s1, *A), p3(s1, *B)); P.tri(m, p3(s0, 0, 0), p3(s0, *B), p3(s0, *A))


def cupula_triangulada(P, m_vidrio, m_struts, R, H, y0, puerta=None, radio_tubo=.08, sub=2):
    """semiesfera geodésica (red triangular de ico(sub)) de radio R en planta y alto H, sobre y0.
    Cada cara superior es un triángulo de vidrio; las aristas, tubos. puerta=(ancho, alto) deja un hueco en +Z."""
    V, F = L.ico(sub)
    pos = lambda v: (R * v[0], y0 + H * v[1], R * v[2])
    caras = [f for f in F if sum(V[i][1] for i in f) / 3 > .02]
    aristas = set()
    for f in caras:
        cen = [sum(c) / 3 for c in zip(*[pos(V[i]) for i in f])]
        if puerta and abs(cen[0]) < puerta[0] / 2 and cen[2] > 0 and cen[1] < y0 + puerta[1]:
            continue
        P.tri(m_vidrio, pos(V[f[0]]), pos(V[f[1]]), pos(V[f[2]]))
    for f in caras:
        for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            aristas.add((min(e), max(e)))
    for a, b in aristas:
        P.tubo(m_struts, [pos(V[a]), pos(V[b])], radio_tubo, n=3)


def rrect(a, b, r, seg=3):
    return L.Pieza.rect_redondeado(None, a, b, r, seg)


# ---------- faro: torre facetada de piedra con columna de ventanas y linterna de diamante ----------

def faro():
    P = L.Pieza('faro'); n = 8                       # ocho caras: torre facetada
    # base de rocas de hielo alrededor del pie
    P.lathe('roca', [(3.3, -1.0), (3.3, .5), (2.9, 1.0), (2.2, 1.4)], n=n)
    rnd = random.Random(7)
    for k in range(7):
        a = k / 7 * TAU + rnd.uniform(-.2, .2); d = rnd.uniform(2.6, 4.0)
        P.esfera('hielo', (math.cos(a) * d, .05, math.sin(a) * d), rnd.uniform(1.2, 1.7), sub=2, sc=(1.25, .4, 1))
        P.monton_nieve((math.cos(a) * d, .45, math.sin(a) * d), .8, .7, .25, n=8)
    # fuste: piedra azul oscura que se estrecha hacia la galería (y 1.4 .. 15)
    def r_fuste(y): return 2.5 - .75 * (y - 1.4) / 13.6
    prof = [(r_fuste(y), y) for y in [1.4 + k * 13.6 / 12 for k in range(13)]]
    P.lathe('metal_osc', prof, n=n)                  # piedra azul oscura: el fuste usa el material azul marino
    # tiras de metal azul marino cada 4 m y ventanas cálidas en cada cara (columna)
    for y in (4.5, 9.0):
        P.lathe('metal_osc', [(r_fuste(y) + .05, y), (r_fuste(y) + .05, y + .25), (r_fuste(y) + .12, y + .25), (r_fuste(y) + .12, y)], n=n)
    for k in range(n):
        ang = k * TAU / n + TAU / (2 * n)              # centro de cada cara
        for y in (3.0, 5.6, 8.2, 10.8, 13.4):
            r = r_fuste(y) * math.cos(TAU / (2 * n)) + .03
            t = (-math.sin(ang), math.cos(ang))
            cx, cz = math.cos(ang) * r, math.sin(ang) * r
            w, h = .34, 1.1
            P.quad('ventana', (cx - t[0] * w, y, cz - t[1] * w), (cx + t[0] * w, y, cz + t[1] * w),
                   (cx + t[0] * w, y + h, cz + t[1] * w), (cx - t[0] * w, y + h, cz - t[1] * w))
    # galería con barandilla de metal y nieve en el borde
    P.lathe('metal_osc', [(2.45, 15.0), (2.45, 15.35), (2.85, 15.35), (2.85, 15.0)], n=n)
    P.monton_nieve((0.0, 15.35, 0.0), 2.1, 2.1, .25, n=12)
    for k in range(n):
        a = k * TAU / n
        P.tubo('metal', [(math.cos(a) * 2.85, 15.35, math.sin(a) * 2.85), (math.cos(a) * 2.85, 16.0, math.sin(a) * 2.85)], .05, n=4)
    # linterna: cristal cálido de ocho caras y diamante superior (emisivo)
    P.lathe('ventana', [(1.35, 15.35), (1.35, 16.5), (1.2, 16.6)], n=n)
    P.lathe('ventana', [(1.2, 16.6), (1.55, 16.95), (0.0, 18.0)], n=n)
    P.lathe('metal_osc', [(1.42, 15.35), (1.42, 15.42), (1.5, 15.42), (1.5, 15.35)], n=n)
    return P


# ---------- puente de arco de celosía: 28 m de luz ----------

def puente_arco():
    P = L.Pieza('puente_arco'); Lh = 14.0; yt = 3.4; W = 2.4; FLECHA = 9.0
    # estribos de roca con casquete de hielo y nieve
    for sx in (-1, 1):
        x = sx * (Lh + 1.4)
        P.caja('roca', (x, -.6, 0), (4.2, 2.4, 8.0))      # cimentación hasta y=-1.8
        P.caja('roca', (x + sx * .3, 1.9, 0), (3.2, 1.8, 6.6))
        P.caja('hielo', (x, 2.9, 0), (3.8, .4, 7.4))
        P.monton_nieve((x, 3.1, 0), 1.6, 2.2, .35, n=10)
    # tablero metálico con cubierta de hormigón
    P.caja('metal', (0, yt - .2, 0), (2 * Lh, .35, 2 * W))
    P.caja('hormigon', (0, yt + .02, 0), (2 * Lh - .4, .08, 2 * W - .3))
    for k in range(5):
        x = -Lh + 2.5 + k * (2 * Lh - 5) / 4
        P.monton_nieve((x, yt + .06, -W * .4 + .2 * (k % 2)), .9, .8, .12, n=6)
    # dos arcos de celosía (costillas) en z = ±W
    arco = lambda u: yt + FLECHA * (1 - u * u)
    for sz in (-1, 1):
        z = sz * (W - .1)
        us = [-1 + 2 * i / 28 for i in range(29)]
        P.tubo('metal', [(Lh * u, arco(u) + .05, z) for u in us], .28, n=6)
        # celosía: zigzag de diagonales entre cordón y tablero
        for k in range(28):
            u0, u1 = -1 + 2 * k / 28, -1 + 2 * (k + .5) / 28
            P.tubo('metal', [(Lh * u0, arco(u0), z), (Lh * u1, yt, z), (Lh * (u0 + 2 / 28), arco(u0 + 2 / 28), z)], .1, n=3)
        for k in range(1, 28):   # pendolones verticales
            u = -1 + 2 * k / 28
            P.tubo('metal', [(Lh * u, yt, z), (Lh * u, arco(u), z)], .07, n=3)
        # barandilla de tubo sobre el tablero
        P.tubo('metal', [(-Lh, yt + 1.1, sz * W), (Lh, yt + 1.1, sz * W)], .06, n=5)
        for k in range(15):
            x = -Lh + k * 2 * Lh / 14
            P.tubo('metal', [(x, yt, sz * W), (x, yt + 1.1, sz * W)], .05, n=3)
    # nieve acumulada en la coronación de cada arco
    for sz in (-1, 1):
        for u in (-.6, -.2, .2, .6):
            P.monton_nieve((Lh * u, arco(u) + .32, sz * (W - .1)), .7, .5, .22, n=6)
    # arriostramiento transversal (cruces entre arcos)
    for k in range(7):
        u = -.8 + k * .27
        P.tubo('metal', [(Lh * u, arco(u), -W + .1), (Lh * u, arco(u), W - .1)], .09, n=5)
    # farolas cálidas a lo largo de la barandilla
    for sz in (-1, 1):
        for k in range(5):
            x = -Lh + 2.0 + k * 2 * (Lh - 2) / 4
            P.tubo('metal', [(x, yt, sz * (W + .25)), (x, yt + 3.2, sz * (W + .25))], .07, n=5)
            P.caja('luz', (x, yt + 3.35, sz * (W + .25)), (.5, .22, .5))
    return P


# ---------- bloque habitacional: 10x10 m, 3 plantas, cúpula pequeña ----------

def bloque_habitacional():
    P = L.Pieza('bloque_habitacional'); A = 5.0
    P.prisma('hormigon', rrect(A + .3, A + .3, .9), -1.0, .2)                     # zócalo
    P.prisma('panel', rrect(A, A, .8), .2, 9.0)                                    # muros
    P.prisma('nieve', rrect(A - .15, A - .15, .6), 9.0, 9.45)                      # cubierta con nieve
    # cornisas salientes con nieve gruesa en los forjados
    for yc in (3.1, 6.1):
        P.prisma('panel', rrect(A + .45, A + .45, .9), yc, yc + .3)
        P.prisma('nieve', rrect(A + .5, A + .5, .95), yc + .3, yc + .62)
        for sx_ in (-1, 1):                       # montones de nieve en las esquinas de cada cornisa
            for sz_ in (-1, 1):
                P.monton_nieve((sx_ * (A + .3), yc + .62, sz_ * (A + .3)), 1.1, .9, .2, n=6)
    P.prisma('panel', rrect(A + .4, A + .4, .9), 9.0, 9.2)                         # alero de cubierta
    P.prisma('nieve', rrect(A + .45, A + .45, .9), 9.2, 9.5)
    # paños de cristal azul oscuro reflectante (metal_osc) en tres plantas y cuatro fachadas; 1 de cada 6 encendido.
    # Se dejan ~60 % de muro blanco entre paños: con bandas continuas el edificio se veía casi negro.
    k_pano = 0
    for p in range(3):
        y0 = .2 + 3 * p + .55; y1 = y0 + 2.1
        for s in (-1, 1):
            for eje in (0, 1):
                for xm in (-3.0, 0.0, 3.0):
                    k_pano += 1
                    m = 'ventana' if k_pano % 6 == 0 else 'metal_osc'
                    a0, a1 = xm - .6, xm + .6
                    if eje == 0:
                        pts = [(s * (A + .02), y0, a0), (s * (A + .02), y0, a1), (s * (A + .02), y1, a1), (s * (A + .02), y1, a0)]
                    else:
                        pts = [(a0, y0, s * (A + .02)), (a1, y0, s * (A + .02)), (a1, y1, s * (A + .02)), (a0, y1, s * (A + .02))]
                    # orientación: normal hacia fuera del edificio
                    u = [pts[1][i] - pts[0][i] for i in range(3)]; v = [pts[2][i] - pts[0][i] for i in range(3)]
                    nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
                    if sum(nrm[i] * pts[0][i] for i in range(3)) < 0: pts = pts[::-1]
                    P.quad(m, *pts)
    # entrada en +Z con marquesina y puerta
    P.caja('metal', (0, 1.1, A + .03), (1.5, 2.1, .1))
    P.caja('metal', (0, 2.75, A + .9), (2.8, .18, 1.9))
    # cúpula pequeña sobre la cubierta
    P.lathe('metal', [(2.6, 9.45), (2.6, 9.62), (2.45, 9.62), (2.45, 9.45)], n=24)
    cupula_triangulada(P, 'vidrio', 'metal_osc', 2.5, 2.5, 9.62, radio_tubo=.05, sub=2)
    P.esfera('luz', (0, 10.0, 0), .55, sub=1)
    return P


# ---------- cúpula refugio: domo geodésico de 12 m, 8.5 m de alto, base de piedra y escalera ----------

def cupula_refugio():
    P = L.Pieza('cupula_refugio'); R = 6.0; Y0 = 1.2; H = 7.3; rnd = random.Random(5)
    # base de piedra con escalera hacia +Z
    P.lathe('roca', [(7.4, -1.2), (7.4, Y0), (7.0, Y0 + .1)], n=40)
    P.disco('roca', (0, Y0, 0), 7.4, n=40, up=True)
    for k in range(4):
        P.caja('roca', (0, (k + 1) * .15 + .0, 9.2 - .6 * k), (3.0, (k + 1) * .3, .6))
    # domo geodésico: vidrio triangulado con aristas metálicas y hueco de entrada
    cupula_triangulada(P, 'vidrio', 'metal_osc', R, H, Y0, puerta=(2.4, 2.8), radio_tubo=.075, sub=2)
    # anillo de apoyo y suelo de jardín
    P.lathe('metal_osc', [(R + .1, Y0), (R + .1, Y0 + .25), (R + .3, Y0 + .25), (R + .3, Y0)], n=48)
    P.disco('jardin', (0, Y0 + .05, 0), R - .3, n=40, up=True)
    # plantas interiores: arbustos de tarjetas y un árbol pequeño
    for k in range(9):
        a = rnd.random() * TAU; q = math.sqrt(rnd.random()) * (R - 2.2)
        x, z = math.cos(a) * q, math.sin(a) * q
        if abs(x) < 1.4 and z > 0: continue
        rr = rnd.uniform(.7, 1.2); g = Y0 + .05
        for t in (0, PI / 2):
            P.quad('jardin', (x - math.cos(t) * rr, g, z - math.sin(t) * rr), (x + math.cos(t) * rr, g, z + math.sin(t) * rr),
                   (x + math.cos(t) * rr, g + rr * 1.5, z + math.sin(t) * rr), (x - math.cos(t) * rr, g + rr * 1.5, z - math.sin(t) * rr))
    P.lathe('corteza', [(.18, Y0), (.12, Y0 + 1.6)], n=6, cx=-2.2, cz=-1.6)
    for k in range(3):
        t = k * PI / 3
        P.quad('jardin', (-2.2 - math.cos(t) * 1.3, Y0 + 1.4, -1.6 - math.sin(t) * 1.3), (-2.2 + math.cos(t) * 1.3, Y0 + 1.4, -1.6 + math.sin(t) * 1.3),
               (-2.2 + math.cos(t) * 1.3, Y0 + 2.9, -1.6 + math.sin(t) * 1.3), (-2.2 - math.cos(t) * 1.3, Y0 + 2.9, -1.6 - math.sin(t) * 1.3))
    # luz cálida interior: lámparas en el anillo y una central
    for k in range(8):
        a = k * TAU / 8 + .2
        P.caja('luz', (math.cos(a) * 5.2, Y0 + .9, math.sin(a) * 5.2), (.35, .3, .35))
    P.esfera('luz', (0, Y0 + 5.8, 0), .35, sub=1)
    # nieve acumulada alrededor de la base
    n = 48; pts = [(math.cos(k / n * TAU) * (R + 1.6), math.sin(k / n * TAU) * (R + 1.6)) for k in range(n)]
    P.ventisquero(pts, 2.2, .9, semilla=11, sgn=-1.0, cerrado=True)
    return P


# ---------- farola de hielo: obelisco de 2.5 m con luz ----------

def farola_hielo():
    P = L.Pieza('farola_hielo'); n = 4
    P.lathe('hielo', [(.75, -.3), (.75, .1), (.62, .25)], n=10)            # peana de hielo
    P.monton_nieve((0, .25, 0), .6, .6, .12, n=8)
    P.lathe('hielo', [(.42, .1), (.36, 1.6), (.24, 2.2)], n=n)          # fuste de hielo (cuadrado)
    P.lathe('hielo', [(.24, 2.2), (0.0, 2.5)], n=n)                      # punta
    P.lathe('luz', [(.27, 1.75), (.27, 2.05), (.3, 2.05), (.3, 1.75)], n=n)   # banda de luz cálida ancha
    P.lathe('luz', [(.1, 2.2), (.1, 2.22), (.18, 2.22), (.18, 2.2)], n=n)
    return P


# ---------- oruga polar: 6 m, cabina con cristales, dos orugas con ruedas, faros ----------

def oruga():
    P = L.Pieza('oruga'); Lz = 3.0
    # banda de oruga: rectángulo redondeado en (y, z), extruido en x
    polo = [(p[1] + .8, p[0]) for p in rrect(Lz, .75, .7, seg=3)]
    for sx in (-1, 1):
        x0, x1 = (1.0, 1.9) if sx > 0 else (-1.9, -1.0)
        prisma_eje(P, 'metal_osc', polo, 'x', x0, x1)
        for zc in (-2.1, -.7, .7, 2.1):
            cilindro_eje(P, 'metal', (sx * 2.0, .55, zc), .4, .16, 'x', n=12)
        cilindro_eje(P, 'metal', (sx * 2.0, .8, 2.45), .42, .16, 'x', n=12)      # rueda guía delantera
        cilindro_eje(P, 'metal', (sx * 2.0, .6, -2.45), .42, .16, 'x', n=12)     # rueda motriz trasera
    # chasis entre orugas
    P.caja('metal', (0, 1.05, 0), (2.0, .5, 5.6))
    # cabina con cristales, techo con nieve y frente
    P.caja('metal', (0, 2.3, -.35), (2.4, 1.55, 3.4))
    P.caja('metal_osc', (0, 1.5, -2.25), (2.2, .7, 1.6))              # motor trasero
    P.quad('vidrio', (-1.0, 2.0, 1.36), (1.0, 2.0, 1.36), (1.0, 2.85, 1.36), (-1.0, 2.85, 1.36))   # parabrisas
    for sx in (-1, 1):
        P.quad('vidrio', (sx * 1.21, 2.0, -1.5), (sx * 1.21, 2.0, .6), (sx * 1.21, 2.85, .6), (sx * 1.21, 2.85, -1.5))
    P.caja('nieve', (0, 3.11, -.35), (2.5, .18, 3.5))
    P.monton_nieve((0, 3.2, -.2), 1.0, 1.1, .15, n=8)
    for sx in (-1, 1):
        P.caja('luz', (sx * .78, 1.85, 1.72), (.32, .2, .08))           # faros
    P.tubo('metal', [(.9, 3.2, -1.6), (.9, 4.6, -1.6)], .05, n=5)          # antena
    return P


CONSTRUCCIONES = {
    'faro': faro, 'puente_arco': puente_arco, 'bloque_habitacional': bloque_habitacional,
    'cupula_refugio': cupula_refugio, 'farola_hielo': farola_hielo, 'oruga': oruga}


# ---------- render de revisión (Cycles, atardecer) ----------

def renderiza(glb, out, az=35.0, el=12.0, muestras=24, ancho=640, alto=480, exposicion=-.3):
    import bpy, importlib
    from mathutils import Vector
    spec = importlib.util.spec_from_file_location('ciudad_materiales', os.path.join(HERE, '10_ciudad_materiales.py'))
    M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    mallas = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for ob in mallas:
        for slot in ob.material_slots:
            if slot.material is not None:
                M.monta(slot.material, slot.material.name.split('.')[0])
    for ob in mallas:                                    # en revisión, las ventanas y luces cálidas se ven como tales
        for slot in ob.material_slots:
            if slot.material is not None and slot.material.name.split('.')[0] in ('ventana', 'luz'):
                for nd in slot.material.node_tree.nodes:
                    if nd.bl_idname == 'ShaderNodeBsdfPrincipled':
                        nd.inputs['Emission Strength'].default_value = 4.0 if 'ventana' in slot.material.name else 12.0
    pts = [o.matrix_world @ Vector(c) for o in mallas for c in o.bound_box]
    mn = Vector(tuple(min(p[i] for p in pts) for i in range(3))); mx = Vector(tuple(max(p[i] for p in pts) for i in range(3)))
    centro = (mn + mx) / 2; radio = (mx - mn).length / 2
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = muestras; s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = exposicion
    s.render.resolution_x = ancho; s.render.resolution_y = alto; s.render.image_settings.file_format = 'PNG'
    # suelo de nieve
    bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -1.6))
    suelo = bpy.context.active_object
    ca = suelo.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', [1.0, 0.0, 0.0, 1.0] * len(suelo.data.vertices))
    mt = bpy.data.materials.new('suelo_nieve'); M.monta(mt, 'nieve'); suelo.data.materials.append(mt)
    tc = mt.node_tree.nodes.new('ShaderNodeTexCoord'); mp = mt.node_tree.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (120, 120, 1)
    for nd in list(mt.node_tree.nodes):
        if nd.bl_idname == 'ShaderNodeUVMap': mt.node_tree.nodes.remove(nd)
    for nd in mt.node_tree.nodes:
        if nd.bl_idname == 'ShaderNodeTexImage': mt.node_tree.links.new(mp.outputs['Vector'], nd.inputs['Vector'])
    mt.node_tree.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    # atardecer: fondo azul medio (cielo plano que también da luz fría) y sol bajo cálido de lado
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; nt = w.node_tree
    nt.nodes['Background'].inputs['Color'].default_value = (.22, .40, .62, 1.0)
    nt.nodes['Background'].inputs['Strength'].default_value = .9
    # cámara: encuadre con el modelo al 80 % del alto
    lente = 35.0; tg_v = 13.5 / lente; tg_h = 18.0 / lente          # sensor 36 mm, relación 4:3
    alto_m = mx.z - mn.z; ancho_m = max(mx.x - mn.x, mx.y - mn.y) * 1.1
    d = max(alto_m / (.8 * 2 * tg_v), ancho_m / (.8 * 2 * tg_h)) * 1.0      # 80 % del cuadro en el lado dominante
    a, e = math.radians(az), math.radians(el)
    dirv = Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e)))
    cam = bpy.data.cameras.new('cam'); cam.lens = lente; cam.clip_end = 5000
    co = bpy.data.objects.new('cam', cam); s.collection.objects.link(co); s.camera = co
    co.location = centro + dirv * d
    co.rotation_mode = 'QUATERNION'
    co.rotation_quaternion = (centro - co.location).normalized().to_track_quat('-Z', 'Y')
    # luz cálida rasante desde el lado del sol
    sol = bpy.data.lights.new('sol_bajo', 'SUN'); sol.energy = 3.2; sol.color = (1.0, .68, .42); sol.angle = .05
    so = bpy.data.objects.new('sol_bajo', sol); s.collection.objects.link(so)
    so.rotation_euler = (math.radians(78), 0, math.radians(-40))
    s.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDER', out, 'radio', round(radio, 2), 'distancia', round(d, 1))


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if argv and argv[0] == 'render':
        glb, out = argv[1], argv[2]
        az = float(argv[3]) if len(argv) > 3 else 35.0
        el = float(argv[4]) if len(argv) > 4 else 12.0
        mu = int(argv[5]) if len(argv) > 5 else 24
        renderiza(glb, out, az, el, mu)
    else:
        L.ejecuta(CONSTRUCCIONES, argv)
