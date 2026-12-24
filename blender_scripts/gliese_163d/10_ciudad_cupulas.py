"""Cúpulas de Gliese 163 d según la lámina: cupula_grande (r 14) y cupula (r 11). Casquete de vidrio liso con una red de
hexágonos grandes y finos, aro blanco, terraza con galería, seis brazos en cuña con jardín y loma verde con arroyo dentro.
Uso: blender -b --python 10_ciudad_cupulas.py -- [carpeta_salida] [cupula_grande cupula]"""
import os, sys, math, random, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
L.UV_MODO = 'constante'   # escala de textura igual en muros y cubiertas (ver 10_ciudad_lib.py)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)

Y0 = 2.5          # altura del suelo del jardín (SPEC: base de 2.5 m)
ALT = .66         # casquete rebajado: alto = 0.66 R
TAU = math.tau


def esclusa(P, R):
    """esclusa de 3 m en el lateral +X, fuera del casquete (no tapa la cúpula): volumen de panel, puerta de 2.2 m
    en su cara exterior y marquesina metálica"""
    xc = R + 2.8                                    # centro del volumen: de R + 1.2 (sobre la base) a R + 4.4
    # túnel de sección redondeada con banda de cristal a los lados
    perfil = [(math.cos(t) * 1.9, Y0 - .2 + math.sin(t) * 2.7) for t in [math.pi * i / 10 for i in range(11)]]
    P.grid('panel', [[(x, y, z) for z, y in perfil] for x in (R + 1.2, R + 2.8, R + 4.4)])
    P.caja('panel', (R + 4.36, Y0 + 1.15, 0), (.1, 2.5, 2.6))
    for s in (-1, 1): P.caja('ventana', (xc, Y0 + 1.1, s * 1.72), (2.4, .7, .12))
    P.caja('metal', (R + 4.9, Y0 + 2.5, 0), (.8, .25, 3.6))            # marquesina
    xf = R + 4.42
    P.quad('ventana', (xf, Y0, -1.0), (xf, Y0, 1.0), (xf, Y0 + 2.2, 1.0), (xf, Y0 + 2.2, -1.0))
    for z in (-1.1, 1.1):
        P.caja('metal_osc', (xf + .05, Y0 + 1.1, z), (.12, 2.4, .2))
    P.caja('metal_osc', (xf + .05, Y0 + 2.3, 0), (.12, .2, 2.4))
    for k in range(3):
        P.caja('luz', (xf + .1, Y0 + 2.7, -1.6 + k * 1.6), (.15, .18, .35))


def colina(R, r):
    """altura del jardín sobre el suelo: loma central (la misma fórmula siembra los árboles en gliese_163d_mundo.js)"""
    return .30 + .30 * R * max(0.0, 1 - (r / (R * .95)) ** 2)


def cupula(nombre, R, seed):
    rnd = random.Random(seed); P = L.Pieza(nombre, flexmax=20.0); V, F = L.ico(2)
    def unit(v): l = math.sqrt(sum(c * c for c in v)); return tuple(c / l for c in v)
    def pos(v, k=1.0): return (R * k * v[0], Y0 + R * ALT * k * v[1], R * k * v[2])
    # --- red de hexágonos grandes: dual de la icosfera, girada para que ningún pentágono quede en la cumbre ---
    ca, sa = math.cos(.42), math.sin(.42)
    V = [(x, y * ca - z * sa, y * sa + z * ca) for x, y, z in V]
    C = [unit(tuple(sum(V[i][k] for i in f) / 3 for k in range(3))) for f in F]; ar = {}
    for i, f in enumerate(F):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): ar.setdefault((min(a, b), max(a, b)), []).append(i)
    for a, b in ar.values():
        p, q = C[a], C[b]
        if p[1] < q[1]: p, q = q, p
        if p[1] <= .01: continue
        if q[1] < .01: u = (p[1] - .01) / (p[1] - q[1]); q = unit(tuple(p[k] + (q[k] - p[k]) * u for k in range(3)))   # se corta en el aro
        P.tubo('panel', [pos(unit(tuple(p[k] + (q[k] - p[k]) * t for k in range(3))), 1.002) for t in (0, .5, 1)], .062 * (R / 14) ** .3, n=3)
    # --- vidrio: casquete liso, con el reflejo continuo de una sola pieza ---
    P.lathe('vidrio', [(R * math.cos(t), Y0 + R * ALT * math.sin(t)) for t in [math.pi / 2 * i / 18 for i in range(18)]] + [(.01, Y0 + R * ALT)], n=64)
    # --- base: aro, terraza con galería hundida y columnas, y zócalo al agua ---
    P.lathe('panel', [(R - .35, Y0 - .1), (R - .30, Y0 + .30), (R + .25, Y0 + .34), (R + .55, Y0 + .05), (R + 1.7, Y0 - .10), (R + 1.8, Y0 - .55), (R + .9, Y0 - .65)], n=96)
    P.lathe('fachada', [(R + .95, .95), (R + .95, Y0 - .6)], n=96)
    P.lathe('hormigon', [(R + .9, 1.0), (R + 2.5, .95), (R + 2.6, .45), (R + 1.9, .35)], n=96)
    P.lathe('fachada', [(R + 1.95, -.5), (R + 1.95, .4)], n=96)
    P.lathe('hormigon', [(R + 3.1, -1.5), (R + 3.1, -.45), (R + 1.9, -.4)], n=96)
    for k in range(48):
        a = (k + .5) / 48 * TAU; P.caja('panel', (math.cos(a) * (R + 1.35), 1.45, math.sin(a) * (R + 1.35)), (.5, 1.1, .16), -a)
        if k % 2: P.caja('hormigon', (math.cos(a) * (R + 2.3), -.05, math.sin(a) * (R + 2.3)), (.5, 1.0, .3), -a)
    for k in range(20):                                                            # jardineras de la terraza
        a = (k + .2) / 20 * TAU; d, t = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a)); r = R + 1.75; w = 1.0
        P.quad('jardin', *[(d[0] * r + t[0] * w * s_, .95 + h_, d[1] * r + t[1] * w * s_) for s_, h_ in ((-1, 0), (1, 0), (1, .8), (-1, .8))])
    # --- cinco brazos en cuña: dos muros que bajan de la terraza al agua con un jardín entre ellos; el sexto hueco es la esclusa ---
    for k in range(6):
        a = k * TAU / 6 + TAU / 12; d, t = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        def q(r, s_, y): return (d[0] * r + t[0] * s_, y, d[1] * r + t[1] * s_)
        r0, r1 = R + .3, R + 7.2; w0, w1 = 2.3, 1.7
        for sg in (-1, 1):
            A = [q(r0, sg * w0, Y0 + .05), q(r1, sg * w1, .75)]; B = [q(r0, sg * (w0 - .5), Y0 + .05), q(r1, sg * (w1 - .5), .75)]
            P.quad('panel', A[0], A[1], B[1], B[0]); P.quad('hormigon', A[0], (A[0][0], -1.5, A[0][2]), (A[1][0], -1.5, A[1][2]), A[1]); P.quad('hormigon', B[0], B[1], (B[1][0], 0, B[1][2]), (B[0][0], 0, B[0][2]))
        P.quad('hormigon', q(r1, -w1, -1.5), q(r1, w1, -1.5), q(r1, w1, .95), q(r1, -w1, .95)); P.quad('panel', q(r1 - .5, -w1, .95), q(r1, -w1, .95), q(r1, w1, .95), q(r1 - .5, w1, .95)); P.quad('hormigon', q(r1 - .5, -w1, .95), q(r1 - .5, w1, .95), q(r1 - .5, w1, 0), q(r1 - .5, -w1, 0))
        P.quad('hormigon', q(r0, -w0, Y0 - .75), q(r1, -w1, .25), q(r1, w1, .25), q(r0, w0, Y0 - .75))
        for i in range(9):                                                         # matas en el jardín del brazo
            u = (i + .5) / 9; r = r0 + (r1 - r0) * u; y = Y0 - .75 + (.95 - Y0) * u; b = rnd.random() * 3; s0 = rnd.uniform(-.6, .6); w = rnd.uniform(.5, .9)
            c = q(r, s0, y); P.quad('jardin', (c[0] - math.cos(b) * w, y, c[2] - math.sin(b) * w), (c[0] + math.cos(b) * w, y, c[2] + math.sin(b) * w), (c[0] + math.cos(b) * w, y + w * 1.2, c[2] + math.sin(b) * w), (c[0] - math.cos(b) * w, y + w * 1.2, c[2] - math.sin(b) * w))
    # --- jardín: loma central con sotobosque; el arbolado lo siembra el juego (instancias) ---
    def suelo(x, z): return Y0 + colina(R, math.hypot(x, z)) + .25 * math.sin(x * .9 + seed) * math.cos(z * .8)
    P.grid('selva', [[(math.cos(j / 48 * TAU) * R * .97 * i / 11, suelo(math.cos(j / 48 * TAU) * R * .97 * i / 11, math.sin(j / 48 * TAU) * R * .97 * i / 11), math.sin(j / 48 * TAU) * R * .97 * i / 11) for j in range(49)] for i in range(12)])
    # laguna y arroyo que baja hacia la cara sur
    px, pz = R * .16, -R * .30; P.disco('agua_dulce', (px, suelo(0, pz) + .22, pz), R * .17, n=28)
    izq, der = [], []
    for i in range(14):
        z = pz + (R * .9 - pz) * i / 13; x = px + R * .12 * math.sin(i * .9); w = .35 + .03 * i
        izq.append((x - w, suelo(x, z) + .16, z)); der.append((x + w, suelo(x, z) + .16, z))
    P.grid('agua_dulce', [izq, der])
    esclusa(P, R)
    return P


def grande():
    return cupula('cupula_grande', 14.0, seed=11)


def mediana():
    return cupula('cupula', 11.0, seed=23)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'cupula_grande': grande, 'cupula': mediana}, argv)
