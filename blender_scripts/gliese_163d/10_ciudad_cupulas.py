"""Cúpulas geodésicas de Gliese 163 d (segunda vuelta): cupula_grande (r 14) y cupula (r 11).
Red hexagonal (dual de la icosfera subdiv 3: une centroides de triángulos vecinos) con nervios de 0.18 m blancos
y paneles de vidrio. Casquete rebajado (alto = 0.62 R). Base escalonada de tres anillos con ventanas corridas y
6 brazos-rampa que sobresalen 5 m. Interior: colina de terreno verde, árboles de copa volumétrica (tarjetas `jardin`),
sendero y esclusa en +Z. Nieve acumulada abajo.
Uso: blender -b --python 10_ciudad_cupulas.py -- [carpeta_salida] [cupula_grande cupula]"""
import os, sys, math, random, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
L.UV_MODO = 'constante'   # escala de textura igual en muros y cubiertas (ver 10_ciudad_lib.py)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)

Y0 = 2.5          # altura del suelo del jardín (SPEC: base de 2.5 m)
ALT = .62         # casquete rebajado: alto = 0.62 R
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


def cupula(nombre, R, arboles, arbustos, seed):
    rnd = random.Random(seed)
    P = L.Pieza(nombre, flexmax=20.0)
    V, F = L.ico(3)

    def pos(v):
        return (R * v[0], Y0 + R * ALT * v[1], R * v[2])

    def cent(f):
        return tuple(sum(V[i][k] for i in f) / 3 for k in range(3))

    def unit(v):
        l = math.sqrt(sum(c * c for c in v)); return tuple(c / l for c in v)

    kept = {i for i, f in enumerate(F) if cent(f)[1] > .02}
    C = {i: unit(cent(F[i])) for i in kept}

    # --- nervios de la red hexagonal: un tubo por cada arista compartida entre dos celdas ---
    aristas = {}
    for i in kept:
        a, b, c = F[i]
        for e in ((a, b), (b, c), (c, a)):
            aristas.setdefault((min(e), max(e)), []).append(i)
    for (a, b), fs in aristas.items():
        if len(fs) == 2 and all(f in kept for f in fs):
            P.tubo('panel', [pos(C[fs[0]]), pos(C[fs[1]])], .09 * (R / 14) ** .3, n=4)

    # --- paneles de vidrio: un hexágono (o pentágono) por vértice con todas sus caras dentro ---
    incid = {}
    for i in kept:
        for v in F[i]: incid.setdefault(v, []).append(i)
    grado = {}
    for f in F:
        for v in f: grado[v] = grado.get(v, 0) + 1
    for v, fs in incid.items():
        if len(fs) != grado[v]: continue          # celda incompleta: borde de la cúpula
        vv = V[v]
        if vv[1] < .25: continue
        # orden angular alrededor del vértice
        ax = unit(vv)
        aux = (0, 1, 0) if abs(ax[1]) < .9 else (1, 0, 0)
        e1 = unit((ax[1] * aux[2] - ax[2] * aux[1], ax[2] * aux[0] - ax[0] * aux[2], ax[0] * aux[1] - ax[1] * aux[0]))
        e2 = (ax[1] * e1[2] - ax[2] * e1[1], ax[2] * e1[0] - ax[0] * e1[2], ax[0] * e1[1] - ax[1] * e1[0])
        fs = sorted(fs, key=lambda i: math.atan2(sum(C[i][k] * e2[k] for k in range(3)), sum(C[i][k] * e1[k] for k in range(3))))
        cen = pos(ax)
        for k in range(len(fs)):
            p, q = pos(C[fs[k]]), pos(C[fs[(k + 1) % len(fs)]])
            P.tri('vidrio', cen, p, q)

    # --- base escalonada: tres anillos (hormigón, panel con ventanas corridas, hormigón) ---
    E.loft_perfiles(P, 'hormigon', [(-1.5, E.superelipse(R + 3.4, R + 3.4, p=2, n=64)), (.6, E.superelipse(R + 3.4, R + 3.4, p=2, n=64))])
    E.loft_perfiles(P, 'panel', [(.6, E.superelipse(R + 2.1, R + 2.1, p=2, n=64)), (1.7, E.superelipse(R + 2.1, R + 2.1, p=2, n=64))])
    E.loft_perfiles(P, 'fachada', [(.95, E.superelipse(R + 2.14, R + 2.14, p=2, n=64)), (1.45, E.superelipse(R + 2.14, R + 2.14, p=2, n=64))])
    E.loft_perfiles(P, 'panel', [(1.7, E.superelipse(R + .9, R + .9, p=2, n=64)), (Y0, E.superelipse(R + .9, R + .9, p=2, n=64))])
    E.loft_perfiles(P, 'fachada', [(1.95, E.superelipse(R + .94, R + .94, p=2, n=64)), (2.35, E.superelipse(R + .94, R + .94, p=2, n=64))])
    P.lathe('panel', [(R - .25, Y0), (R - .25, Y0 + .2), (R + .25, Y0 + .2), (R + .25, Y0)], n=96)     # marco blanco
    for k in range(12):
        a = k / 12 * TAU
        P.caja('luz', (math.cos(a) * (R + 1.0), 2.55, math.sin(a) * (R + 1.0)), (.22, .12, .22), -a)

    # --- seis brazos-rampa radiales que sobresalen 5 m, en ángulos sin tocar la esclusa (+Z) ---
    for k in range(6):
        a = k * TAU / 6 + TAU / 12                  # desfasados 30 °: la esclusa de +X queda libre
        d = (math.cos(a), math.sin(a)); p = (-math.sin(a), math.cos(a)); w = 1.6
        r0, r1 = R - 1.2, R + 5.0
        def q(r, s, y): return (d[0] * r + p[0] * s, y, d[1] * r + p[1] * s)
        A, B = q(r0, w, Y0), q(r0, -w, Y0); Cc, D = q(r1, -w, 1.0), q(r1, w, 1.0)
        P.quad('hormigon', A, B, Cc, D)
        A2, B2, C2, D2 = (A[0], A[1] - .5, A[2]), (B[0], B[1] - .5, B[2]), (Cc[0], Cc[1] - .5, Cc[2]), (D[0], D[1] - .5, D[2])
        P.quad('hormigon', A, D, D2, A2); P.quad('hormigon', B, B2, C2, Cc)
        P.quad('hormigon', Cc, C2, D2, D); P.quad('hormigon', A2, B2, B, A)
        # jardinera verde en el centro del brazo
        P.quad('jardin', q(r0 + .5, .7, Y0 + .02), q(r0 + .5, -.7, Y0 + .02), q(r1 - .8, -.7, 1.02), q(r1 - .8, .7, 1.02))

    # --- terreno del jardín: colina suave, sendero y lomas ---
    def suelo(x, z):
        return Y0 + .25 + 1.6 * math.exp(-((x - .9) ** 2 + (z + R * .35) ** 2) / (2 * (R * .34) ** 2)) + .35 * math.exp(-((x + R * .3) ** 2 + (z - R * .2) ** 2) / (2 * (R * .22) ** 2))
    rs = [R * .95 * i / 9 for i in range(10)]
    anillos = []
    for r in rs:
        fila = []
        for j in range(49):
            a = j / 48 * TAU; x, z = math.cos(a) * r, math.sin(a) * r
            fila.append((x, suelo(x, z), z))
        anillos.append(fila)
    # el atlas jardin deja huecos sin hojas: debajo va tierra oscura para que el suelo se lea verde, no nevado
    P.grid('corteza', [[(x, y - .05, z) for x, y, z in fila] for fila in anillos])
    P.grid('jardin', anillos)   # césped denso (atlas jardin) con parches de tierra bajo los árboles
    # sendero de hormigón hasta la esclusa
    izq, der = [], []
    for i in range(12):
        z = (R - 1.2) - (R - 1.2) * i / 11 * .92
        x = 0.0
        izq.append((x - .7, suelo(x - .7, z) + .04, z)); der.append((x + .7, suelo(x + .7, z) + .04, z))
    P.grid('hormigon', [izq, der])

    def franja(pts, ancho):
        """franja de hormigón de `ancho` m a lo largo de la polilínea pts (x, z), apoyada en suelo()"""
        filas = [[], []]
        for i, (x, z) in enumerate(pts):
            a = pts[max(i - 1, 0)]; b = pts[min(i + 1, len(pts) - 1)]
            tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1.0
            nx, nz = -tz / l * ancho / 2, tx / l * ancho / 2
            for fila, s in ((filas[0], 1), (filas[1], -1)):
                px_, pz_ = x + s * nx, z + s * nz
                fila.append((px_, suelo(px_, pz_) + .04, pz_))
        P.grid('hormigon', filas)

    # estanque helado al oeste y un segundo sendero desde su orilla hacia la pared
    px, pz = -R * .42, -R * .25; rp = R * .19
    P.disco('hielo', (px, suelo(px, pz) + .05, pz), rp, n=28)
    franja([(px - rp - .5 - k * (R * .85 - rp - .5) / 9, pz) for k in range(10)], .9)

    # --- árboles de copa volumétrica (tarjetas jardin) y coníferas ---
    colocados = [(px, pz, rp + .3)]
    intentos = 0
    while len(colocados) < arboles and intentos < 3000:
        intentos += 1
        a = rnd.random() * TAU; q_ = math.sqrt(rnd.random()) * (R - 3.0)
        x, z = math.cos(a) * q_, math.sin(a) * q_
        rc = rnd.uniform(1.5, 2.4) * (R / 14) ** .5
        if abs(x) < 1.6 and z > -.5: continue
        # copa limitada al 55 % de la altura interior del casquete: entre las copas y el vidrio queda aire
        g = suelo(x, z); h = rnd.uniform(1.8, 2.8)
        techo = .55 * R * ALT * math.sqrt(max(0.0, 1 - (math.hypot(x, z) / R) ** 2)) - (g - Y0)
        if techo < 3.0: continue
        rc = min(rc, techo * .3); h = min(h, techo * .25)
        if h + 1.9 * rc > techo: continue
        if any(math.hypot(x - u, z - w) < rc + vr + 1.2 for u, w, vr in colocados): continue
        colocados.append((x, z, rc))
        P.disco('corteza', (x, g + .03, z), rc * .9, n=10)   # tierra bajo la copa
        P.lathe('corteza', [(.22, g), (.14, g + h)], n=6, cx=x, cz=z)
        cy = g + h + rc * .35
        # copa redondeada: tarjetas de hojas repartidas en un volumen esférico, de tamaños distintos y
        # orientadas hacia fuera; el alfa del atlas recorta una silueta irregular, no bloques cuadrados
        for k in range(14):
            t = rnd.random() * TAU; el = rnd.uniform(-.25, .85)            # acimut y elevación de la tarjeta
            dist = rc * rnd.uniform(.3, .8)
            cx_ = x + math.cos(t) * math.cos(el) * dist; cz_ = z + math.sin(t) * math.cos(el) * dist
            cyy = cy + math.sin(el) * dist * .9
            sw = rc * rnd.uniform(.4, .8); sh = rc * rnd.uniform(.4, .7)
            ux, uz = -math.sin(t) * sw, math.cos(t) * sw
            P.quad('jardin', (cx_ - ux, cyy - sh, cz_ - uz), (cx_ + ux, cyy - sh, cz_ + uz), (cx_ + ux, cyy + sh, cz_ + uz), (cx_ - ux, cyy + sh, cz_ - uz))
        for k in range(2):    # tarjetas horizontales en la cima para cerrar el volumen de la copa
            t = rnd.random() * TAU; rr = rc * rnd.uniform(.35, .6)
            yh = cy + rc * rnd.uniform(.7, .95)
            P.quad('jardin', (x - math.cos(t) * rr, yh, z - math.sin(t) * rr), (x + math.cos(t) * rr, yh, z + math.sin(t) * rr),
                   (x + math.cos(t) * rr, yh, z + math.sin(t) * rr + .01), (x - math.cos(t) * rr, yh, z - math.sin(t) * rr + .01))
    for _ in range(4):
        a = rnd.random() * TAU; q_ = rnd.uniform(.4, .8) * (R - 3.0)
        x, z = math.cos(a) * q_, math.sin(a) * q_
        if abs(x) < 1.6 and z > -.5: continue
        g = suelo(x, z); hh = rnd.uniform(3.0, 4.2) * (R / 14) ** .5; rr_ = hh * .28
        P.lathe('conifera', [(rr_, g + .02), (rr_ * .62, g + hh * .45), (rr_ * .28, g + hh * .75), (0.0, g + hh)], n=8, cx=x, cz=z)
    for _ in range(arbustos):
        a = rnd.random() * TAU; q_ = math.sqrt(rnd.random()) * (R - 2.5)
        x, z = math.cos(a) * q_, math.sin(a) * q_
        if abs(x) < 1.6 and z > -.5: continue
        if math.hypot(x - px, z - pz) < rp + .3: continue       # no se pinta sobre el estanque
        g = suelo(x, z); r = rnd.uniform(.5, 1.0)
        for k in range(4):
            t = k * math.pi / 4 + rnd.random()
            P.quad('jardin', (x - math.cos(t) * r, g + .02, z - math.sin(t) * r), (x + math.cos(t) * r, g + .02, z + math.sin(t) * r),
                   (x + math.cos(t) * r, g + r * 1.1, z + math.sin(t) * r), (x - math.cos(t) * r, g + r * 1.1, z - math.sin(t) * r))

    # --- esclusa en +Z (puerta de 2.2 m) ---
    esclusa(P, R)
    # --- nieve acumulada en el suelo que rodea la base ---
    # ventisquero continuo en anillo pegado al borde de la cúpula, abierto frente a la esclusa (+Z)
    n = 48; a0 = math.pi / 2 + .3
    pts = [((math.cos(a0 + k / n * (TAU - .6)) * (R + .5)), (math.sin(a0 + k / n * (TAU - .6)) * (R + .5))) for k in range(n + 1)]
    P.ventisquero(pts, 3.4, 1.5, semilla=int(R) * 7, sgn=-1.0, cerrado=False, M=5)
    return P


def grande():
    return cupula('cupula_grande', 14.0, arboles=18, arbustos=40, seed=11)


def mediana():
    return cupula('cupula', 11.0, arboles=14, arbustos=28, seed=23)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'cupula_grande': grande, 'cupula': mediana}, argv)
