"""Edificios de la ciudad polar de Gliese 163 d (segunda vuelta, según AMPLIACIÓN 1 y recortes de referencia).
torre_a (96 m), torre_b (74 m), torre_c (58 m): torres de pétalos blancos con núcleo de cristal `fachada`,
contrafuertes en arco y coronación cortada. bloque_a (24 m), bloque_b (16 m): volúmenes escalonados con voladizos.
torre_control (42 m), modulo_a, modulo_b (sobre pilotes telescópicos), pasarela (tubo aislado), trinchera (naves en A),
torre_ventilacion (60 m, base troncocónica con contrafuertes), estacion_orugas (hangar y oruga fuera), puente, plataforma.
Uso: blender -b --python 10_ciudad_edificios.py -- [carpeta_salida] [nombre ...]"""
import os, sys, math, random, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
TAU = math.tau; PI = math.pi


def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))


def superelipse(a, b, cx=0.0, cz=0.0, p=2.6, n=48):
    """contorno cerrado (último = primero) tipo estadio/elipse"""
    pts = []
    for k in range(n + 1):
        t = k / n * TAU; c = math.cos(t); s = math.sin(t)
        pts.append((cx + a * math.copysign(abs(c) ** (2 / p), c), cz + b * math.copysign(abs(s) ** (2 / p), s)))
    return pts


def loft_perfiles(P, m, perfiles):
    """perfiles: [(y, contorno cerrado [(x, z)])] de abajo arriba"""
    P.grid(m, [[(x, y, z) for x, z in cont] for y, cont in perfiles])


def contorno_cerrado(lista):
    return list(lista) + [lista[0]]


# ---------------- torres de pétalos ----------------

def anillo_nieve(P, R, ancho, alto, semilla, n=36):
    """ventisquero continuo en anillo: arranca pegado al radio R y muere a ras de suelo hacia fuera"""
    pts = [(math.cos(k / n * TAU) * R, math.sin(k / n * TAU) * R) for k in range(n)]
    P.ventisquero(pts, ancho, alto, semilla=semilla, sgn=-1.0, cerrado=True)

def torre_en(P, ox, oz, H, R, npet, tor_deg, seed, sail=False, terrazas=(), contrafuertes=True,
             corona=0.07, n_ang=14, filas=56, pref_mat='panel'):
    """torre de pétalos blancos: cáscaras separadas (cristal y núcleo `fachada` entre ellas), arco de contrafuerte,
    torsión y coronación cortada en diagonal. sail=True: una vela curva con costillas horizontales."""
    rnd = random.Random(seed); tor = math.radians(tor_deg); YB = .6
    if npet > 1: H = H / 1.07     # el bulto de la coronación añade un 7 %: la altura total queda en H
    a0 = rnd.random() * TAU

    def rad(t): return R * (.5 + .5 * (1 - t) ** 2.5) + R * .55 * math.exp(-t * 22)   # pie 1.55 R, vientre ~.6 R

    def cen(t): return (ox + (R * 1.3 * t * t if sail else 0.0), oz)

    def ytop(a):
        d = math.atan2(math.sin(a - a0), math.cos(a - a0))
        return H * (1 - corona * .5 * (1 - math.cos(a - a0))) + (H * .07 * math.exp(-(d / .45) ** 2) if npet > 1 else 0.0)

    def yat(t, a): return YB + (ytop(a) - YB) * t

    # filas: uniformes en t más un surco fino (0.04 m de ancho, 0.08 m de profundidad) cada 4 m de junta de panel.
    # Las filas de surco van a cota absoluta (anillos rectos, no ondulados)
    sc = H * .95; ranuras = [(4.0 * k - YB) / sc for k in range(1, int(H * .9 / 4) + 1)]
    filas_t = [(i / filas, None, False) for i in range(filas + 1)]
    for tg in ranuras:
        yg = YB + tg * sc
        for d, hd in ((-.03, False), (-.02, True), (.02, True), (.03, False)):
            filas_t.append((tg + d / sc, yg + d, hd))
    filas_t.sort(key=lambda r: r[0])

    # pétalos: cada uno cubre la mitad de su sector (torre_a 3 x 60 °, torre_b 2 x 90 °), estrechándose hacia arriba;
    # entre ellos quedan franjas anchas de núcleo `fachada` de la base a la coronación
    for k in range(npet):
        ak = a0 + k * TAU / npet
        if sail: hw = lambda t: PI * (.42 - .08 * t)
        else: hw = lambda t, npet=npet: (PI / npet) * .5 * (1 - .2 * t)
        ext, inn = [], []
        for t, yabs, hd in filas_t:
            cx, cz = cen(t); fe, fi = [], []
            for j in range(n_ang + 1):
                s = -1 + 2 * j / n_ang; ang = ak + tor * t + s * hw(t)
                ro = rad(t) * (1 + .025 * s * s) - (.08 if hd else 0.0)
                y = yat(t, ang) if yabs is None else yabs
                fe.append((cx + math.cos(ang) * ro, y, cz + math.sin(ang) * ro))
                fi.append((cx + math.cos(ang) * (ro - .6), y, cz + math.sin(ang) * (ro - .6)))
            ext.append(fe); inn.append(fi)
        P.grid(pref_mat, ext); P.grid(pref_mat, inn)
        for lado in (0, n_ang):   # cantos del pétalo (sombra por el grosor de 0.6 m)
            tira = [[ext[i][lado], inn[i][lado]] for i in range(len(filas_t))]
            P.grid(pref_mat, tira)

    # núcleo de cristal `fachada` que queda a la vista entre pétalos (más retirado que los pétalos)
    cor = []
    for i in range(filas + 1):
        t = i / filas; cx, cz = cen(t); R_ = rad(t) * .62
        cor.append([(cx + math.cos(j / 36 * TAU) * R_, YB + (H * .93 - YB) * t, cz + math.sin(j / 36 * TAU) * R_) for j in range(37)])
    P.grid('fachada', cor)

    # contrafuertes en arco: salen del suelo a 1.6 R y se funden al fuste hacia t = .3
    if contrafuertes:
        for k in range(npet):
            ak = a0 + k * TAU / npet + tor * .3
            pts = []
            for i in range(25):
                u = i / 24; cx, cz = cen(.3 * u)
                r = rad(.3) + (1.6 * R - rad(.3)) * (1 - u) ** 2
                pts.append((cx + math.cos(ak) * r, .3 * H * u ** 1.2 + .15, cz + math.sin(ak) * r))
            P.tubo(pref_mat, pts, lambda t: .48 - .18 * t, n=6)

    # costillas horizontales de la vela
    if sail:
        for i in range(10):
            t = .14 + i * .08; cx, cz = cen(t); pts = []
            for j in range(15):
                s = -1 + 2 * j / 14; ang = a0 + tor * t + s * (PI * (.42 - .08 * t))
                ro = rad(t) * 1.03
                pts.append((cx + math.cos(ang) * ro, yat(t, ang), cz + math.sin(ang) * ro))
            P.tubo('metal', pts, .2, n=4)

    # terrazas ajardinadas con barandilla y nieve
    for t in terrazas:
        y = YB + (H * (1 - corona * .25) - YB) * t; cx, cz = cen(t); R_ = rad(t)
        P.lathe('hormigon', [(R_ * .95, y), (R_ + 1.7, y), (R_ + 1.7, y + .45), (R_ * .95, y + .45)], n=40, cx=cx, cz=cz)
        P.lathe('jardin', [(R_ * .95, y + .46), (R_ + 1.5, y + .46)], n=40, cx=cx, cz=cz)
        P.lathe('metal', [(R_ + 1.62, y + .45), (R_ + 1.7, y + .45), (R_ + 1.7, y + 1.1), (R_ + 1.62, y + 1.1)], n=40, cx=cx, cz=cz)


# ---------------- velas cerradas: pétalos blancos que nacen anchos y acaban en punta (ronda 3) ----------------

def _cara(P, m, a, b, c, ref):
    """triángulo con la normal lejos de `ref` (punto interior de la pieza, constante o función de y)"""
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]; vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
    cen = [(a[i] + b[i] + c[i]) / 3 for i in range(3)]
    r = ref(cen[1]) if callable(ref) else ref
    if nx * (cen[0] - r[0]) + ny * (cen[1] - r[1]) + nz * (cen[2] - r[2]) < 0:
        b, c = c, b
    P.tri(m, a, b, c)


def _malla_cerrada(P, m, filas, ref):
    """rejilla de puntos (filas x columnas) en dos triángulos por celda, orientados hacia fuera"""
    for i in range(len(filas) - 1):
        for j in range(len(filas[0]) - 1):
            a, b, c, d = filas[i][j], filas[i][j + 1], filas[i + 1][j + 1], filas[i + 1][j]
            _cara(P, m, a, b, c, ref); _cara(P, m, a, c, d, ref)


def _prisma_cerrado(P, m, poli, y0, y1):
    """prisma convexo cerrado de contorno (x, z) entre y0 e y1, con tapas"""
    ref = (0.0, (y0 + y1) / 2, 0.0); n = len(poli)
    bot = [(x, y0, z) for x, z in poli]; top = [(x, y1, z) for x, z in poli]
    _malla_cerrada(P, m, [bot + bot[:1], top + top[:1]], ref)
    c0 = poli[0]
    for k in range(1, n - 1):
        _cara(P, m, (c0[0], y1, c0[1]), (poli[k][0], y1, poli[k][1]), (poli[k + 1][0], y1, poli[k + 1][1]), ref)
        _cara(P, m, (c0[0], y0, c0[1]), (poli[k][0], y0, poli[k][1]), (poli[k + 1][0], y0, poli[k + 1][1]), ref)


def vela_torre(nombre, H, R0, npet, lean, twist, alpha0, p_taper, n_t=40, n_s=8, facetas=False,
               bulbo=.07, flare=.5, grosor=.5, n_nuc=16, a0=.4):
    """Torre de `npet` velas blancas (panel) de radio R0 en la base que se cierran en punta a H, con un núcleo de
    cristal (fachada) visible solo en las franjas entre velas. Cada vela es un sólido cerrado: cara exterior,
    cara interior, cantos y base. lean: desplazamiento de la punta en X (m); twist: giro total (rad)."""
    P = L.Pieza(nombre)
    Rb = R0 if facetas else R0 / (1 + bulbo)       # el borde exterior de la vela toca el radio de huella R0
    def prof(t): return (1 - t) ** p_taper * (1 + flare * math.exp(-t / .08)) / (1 + flare)   # pie abierto, punta fina
    def eje(t): return lean * t * t
    def fac(s): return 1 - bulbo * (1 - abs(s)) if facetas else 1 + bulbo * (1 - s * s)
    def alfa(t): return alpha0 * (1 - t) ** .25
    def grueso(t): return grosor * (1 - t) ** .6
    T = [i / n_t for i in range(n_t + 1)]; S = [-1 + 2 * j / n_s for j in range(n_s + 1)]
    for k in range(npet):
        ak = a0 + k * TAU / npet

        def punto(t, s, dentro=False):
            r = Rb * prof(t) * fac(s)
            if dentro: r = max(r - grueso(t), .35 * r)
            ang = ak + twist * t + s * alfa(t)
            return (eje(t) + math.cos(ang) * r, H * t, math.sin(ang) * r)

        def ref_vela(y, ak=ak):
            t = y / H; r0 = Rb * prof(t) * fac(0); rin = max(r0 - grueso(t), .35 * r0); ang = ak + twist * t
            return (eje(t) + math.cos(ang) * (r0 + rin) / 2, y, math.sin(ang) * (r0 + rin) / 2)

        ext = [[punto(t, s) for s in S] for t in T]
        ints = [[punto(t, s, True) for s in S] for t in T]
        _malla_cerrada(P, 'panel', ext, ref_vela)
        _malla_cerrada(P, 'panel', ints, ref_vela)
        for j in (0, len(S) - 1):                  # cantos
            _malla_cerrada(P, 'panel', [[ext[i][j], ints[i][j]] for i in range(len(T))], ref_vela)
        _malla_cerrada(P, 'panel', [ext[0], ints[0]], ref_vela)   # base
    # núcleo de cristal: cono que se cierra en la punta, visible entre velas
    nuc = [[(eje(t) + math.cos(m_ / n_nuc * TAU) * .5 * Rb * prof(t), H * t, math.sin(m_ / n_nuc * TAU) * .5 * Rb * prof(t))
            for m_ in range(n_nuc + 1)] for t in T]
    _malla_cerrada(P, 'fachada', nuc, lambda y: (eje(y / H), y, 0.0))
    P.disco('fachada', (0.0, 0.0, 0.0), .5 * Rb, n=n_nuc, up=False)
    return P


def torre_a():
    # vela mayor: tres velas de 54 grados de semiancho, base abierta, punta a 5 m del eje
    return vela_torre('torre_a', 96.0, 14.0, 3, 5.0, .5, .95, .7, n_t=40, n_s=8, bulbo=.07, flare=.9, grosor=.5, n_nuc=16, a0=.4)


def torre_b():
    # vela doble inclinada: dos velas opuestas que se inclinan 9 m hacia la punta
    return vela_torre('torre_b', 74.0, 11.0, 2, 9.0, -.6, 1.47, .8, n_t=40, n_s=8, bulbo=.07, flare=.8, grosor=.45, n_nuc=16, a0=.2)


def torre_c():
    # aguja facetada: cuatro cantos blancos con caras de cristal entre ellos, más esbelta y de punta aguda
    return vela_torre('torre_c', 58.0, 10.0, 4, 3.0, .3, .66, 1.6, n_t=34, n_s=4, facetas=True, bulbo=.12, flare=.3,
                      grosor=.35, n_nuc=8, a0=.0)


# ---------------- bloques escalonados ----------------

def bloque_escalonado(nombre, tramos, seed):
    """tramos: [(y0, y1, a, b, dx, dz)] de planta estadio; cada tramo en voladizo sobre el de abajo"""
    P = L.Pieza(nombre); rnd = random.Random(seed)
    for k, (y0, y1, a, b, dx, dz) in enumerate(tramos):
        # cuerpo de fachada cristalina
        loft_perfiles(P, 'fachada', [(y0, superelipse(a, b, dx, dz)), (y0 + (y1 - y0) / 2, superelipse(a, b, dx, dz)), (y1, superelipse(a, b, dx, dz))])
        # cubierta del tramo (abanico) y bandas de panel por planta
        c = [(x, y1, z) for x, z in superelipse(a, b, dx, dz, n=48)[:-1]]
        for i in range(len(c)):
            P.tri('panel', (dx, y1, dz), c[i], c[(i + 1) % len(c)])
        if k == 0:
            c0 = [(x, y0, z) for x, y_, z in c]
            for i in range(len(c0)):
                P.tri('hormigon', (dx, y0, dz), c0[(i + 1) % len(c0)], c0[i])
        fy = y0 + 3.2
        while fy < y1 - .6:
            loft_perfiles(P, 'panel', [(fy, superelipse(a + .32, b + .32, dx, dz)), (fy + .42, superelipse(a + .32, b + .32, dx, dz))])
            fy += 3.2
        # terraza del tramo siguiente: losa de hormigón con barandilla y nieve
        if k + 1 < len(tramos):
            ny0 = tramos[k + 1][0]
            loft_perfiles(P, 'hormigon', [(y1, superelipse(a + .55, b + .55, dx, dz)), (ny0, superelipse(a + .55, b + .55, dx, dz))])
            yr = y1 + .4 + 1.0
            P.tubo_cerrado('metal', [(x, yr, z) for x, z in superelipse(a + .5, b + .5, dx, dz)[:-1]], .04, n=4)
            for q in range(6):
                t = q / 6 * TAU
                P.monton_nieve((dx + math.cos(t) * (a + .25), ny0 - .3, dz + math.sin(t) * (b + .25)), .9, .9, .25, n=8)
    y1 = tramos[-1][1]; dx, dz = tramos[-1][4], tramos[-1][5]
    for q in range(8):
        t = q / 8 * TAU + .2
        P.monton_nieve((dx + math.cos(t) * .6 * tramos[-1][2], y1, dz + math.sin(t) * .6 * tramos[-1][3]), 1.0, .9, .25, n=8)
    return P


def bloque_bandas(nombre, H, rx, rz, rr, plantas, techo):
    """Edificio bajo de planta redondeada: zócalo de hormigón de 1 m, cristal retranqueado 0.5 m y una franja
    blanca (panel) en cada forjado que sobresale 0.35 m. Azotea con jardín ('jardin') o con maquinaria ('maquinas')."""
    P = L.Pieza(nombre)
    def C(y, off):
        return [(x, y, z) for x, z in contorno_cerrado(P.rect_redondeado(rx + off, rz + off, max(.3, rr + off), seg=3))]
    H_cuerpo = H - (1.8 if techo != 'jardin' else 0.0)      # las unidades de aire van dentro de la altura del SPEC
    yb = 1.0; yt = H_cuerpo - 1.2; fh = (yt - yb) / plantas
    _prisma_cerrado(P, 'hormigon', P.rect_redondeado(rx + .4, rz + .4, rr + .4, seg=3), 0.0, yb)
    for k in range(1, plantas + 1):            # franjas blancas en los forjados
        ya = yb + k * fh; yl = ya + .45; ref = (0.0, ya + .225, 0.0)
        _malla_cerrada(P, 'panel', [C(ya, .35), C(yl, .35)], ref)     # canto exterior
        _malla_cerrada(P, 'panel', [C(yl, .35), C(yl, -.5)], ref)     # cara superior
        _malla_cerrada(P, 'panel', [C(ya, -.5), C(ya, .35)], ref)     # cara inferior
    for k in range(plantas):                   # cristal retranqueado entre franjas
        ya = yb if k == 0 else yb + k * fh + .45; yz = yb + (k + 1) * fh
        _malla_cerrada(P, 'fachada', [C(ya, -.5), C(yz, -.5)], (0.0, (ya + yz) / 2, 0.0))
    # antepecho y azotea
    _malla_cerrada(P, 'panel', [C(yt + .45, 0), C(H_cuerpo, 0)], (0.0, (yt + H_cuerpo) / 2, 0.0))
    cima = [(x, H_cuerpo, z) for x, _, z in C(H_cuerpo, 0)]
    for k in range(len(cima) - 1):
        _cara(P, 'panel', (0.0, H_cuerpo, 0.0), cima[k], cima[k + 1], (0.0, H_cuerpo - 1.0, 0.0))
    if techo == 'jardin':
        verde = [(x, H_cuerpo + .05, z) for x, _, z in C(H_cuerpo, -1.2)]
        for k in range(len(verde) - 1):
            _cara(P, 'jardin', (0.0, H_cuerpo + .05, 0.0), verde[k], verde[k + 1], (0.0, H_cuerpo, 0.0))
    else:
        P.caja('metal', (rx * .45, H_cuerpo + .9, -rz * .3), (2.2, 1.6, 1.6))      # climatizador
        P.caja('metal', (-rx * .35, H_cuerpo + .6, rz * .35), (1.4, 1.2, 1.4))
        P.cilindro('metal', (-rx * .1, H_cuerpo, -rz * .5), .6, 1.2, n=10)          # chimenea de ventilación
    return P


def bloque_a():
    return bloque_bandas('bloque_a', 24.0, 6.6, 5.2, 2.2, 6, 'jardin')


def bloque_b():
    return bloque_bandas('bloque_b', 16.0, 5.8, 4.6, 2.0, 4, 'maquinas')


# ---------------- torre de control (ref_control) ----------------

def torre_control():
    P = L.Pieza('torre_control'); n = 36
    # pie acampanado con 8 contrafuertes
    P.lathe('hormigon', [(7.0, -1.5), (7.0, .4), (5.4, 1.4), (4.2, 3.5), (3.5, 6.0)], n=n)
    for k in range(8):
        a = k / 8 * TAU + .2; pts = []
        for i in range(21):
            u = i / 20; r = 3.6 + (6.6 - 3.6) * (1 - u) ** 2
            pts.append((math.cos(a) * r, 10.0 * u ** 1.3 + .2, math.sin(a) * r))
        P.tubo('panel', pts, lambda t: .42 - .14 * t, n=5)
    # fuste estriado r 3.5
    filas = []
    for i in range(41):
        y = 6.0 + (30.0 - 6.0) * i / 40
        R = 3.5
        filas.append([(math.cos(j / n * TAU) * R * (1 + .055 * math.cos(12 * j / n * TAU)), y, math.sin(j / n * TAU) * R * (1 + .055 * math.cos(12 * j / n * TAU))) for j in range(n + 1)])
    P.grid('panel', filas)
    # cabeza de tres niveles: r 7 -> 8.5, ventanal corrido y techo plano
    loft_perfiles(P, 'panel', [(30.0, superelipse(7.0, 7.0, p=2, n=48)), (32.8, superelipse(7.0, 7.0, p=2, n=48))])
    # ventanal corrido en tres niveles: cristal de la cabeza y bandas de ventana pequeñas
    loft_perfiles(P, 'vidrio', [(30.9, superelipse(7.25, 7.25, p=2, n=48)), (31.9, superelipse(7.25, 7.25, p=2, n=48))])
    loft_perfiles(P, 'vidrio', [(32.8, superelipse(7.3, 7.3, p=2, n=48)), (35.4, superelipse(7.3, 7.3, p=2, n=48))])
    for j in range(24):
        a = j / 24 * TAU; P.caja('ventana', (math.cos(a) * 7.35, 33.6, math.sin(a) * 7.35), (.6, .9, .1), -a)

    loft_perfiles(P, 'panel', [(35.4, superelipse(8.5, 8.5, p=2, n=48)), (36.6, superelipse(8.5, 8.5, p=2, n=48))])
    P.disco('panel', (0, 36.6, 0), 8.5, n=48, up=True)
    loft_perfiles(P, 'vidrio', [(36.6, superelipse(8.2, 8.2, p=2, n=48)), (37.6, superelipse(8.2, 8.2, p=2, n=48))])
    P.disco('panel', (0, 37.6, 0), 8.2, n=48, up=True)
    # antenas y radar
    P.tubo('metal', [(0, 37.6, 0), (0, 42.0, 0)], lambda t: .14 * (1 - t) + .05, n=6)
    P.tubo('metal', [(2.2, 37.6, 1.0), (2.2, 40.5, 1.0)], .06, n=5)
    P.tubo('metal', [(-1.8, 37.6, -1.6), (-1.8, 39.6, -1.6)], .06, n=5)
    P.lathe('metal', [(1.6, 38.0), (2.5, 39.6), (1.6, 39.9)], n=20, cx=-3.5, cz=3.0)
    P.monton_nieve((4.0, 0.0, -5.0), 2.6, 2.0, .9, n=8)
    return P


# ---------------- módulos polares sobre pilotes ----------------

def modulo(nombre, Lg, An, pilotes, seed):
    P = L.Pieza(nombre); rnd = random.Random(seed)
    yb, yt = 3.0, 6.0
    C = lambda a, b: contorno_cerrado(P.rect_redondeado(a, b, .7, seg=3))
    # prisma con aristas achaflanadas y bisel (contorno interior en los remates)
    loft_perfiles(P, 'panel', [(yb, C(Lg / 2 - .12, An / 2 - .12)), (yb + .12, C(Lg / 2, An / 2)),
                              (yt - .12, C(Lg / 2, An / 2)), (yt, C(Lg / 2 - .12, An / 2 - .12))])
    # marco saliente de la fachada corta
    for sx in (-1, 1):
        P.caja('panel', (sx * (Lg / 2 + .08), (yb + yt) / 2, 0), (.16, yt - yb - .4, An * .72))
    # gran ventanal cálido en los extremos
    for sx in (-1, 1):
        P.quad('ventana', (sx * (Lg / 2 + .02), yb + .8, -An * .32), (sx * (Lg / 2 + .02), yb + .8, An * .32),
               (sx * (Lg / 2 + .02), yt - .8, An * .32), (sx * (Lg / 2 + .02), yt - .8, -An * .32))
    # lados largos: banda de ventanas cálidas grandes con parteluces de panel cada 2 m
    for sz in (-1, 1):
        P.quad('ventana', (-Lg / 2 + 1.0, yb + .9, sz * (An / 2 + .02)), (Lg / 2 - 1.0, yb + .9, sz * (An / 2 + .02)),
               (Lg / 2 - 1.0, yt - .9, sz * (An / 2 + .02)), (-Lg / 2 + 1.0, yt - .9, sz * (An / 2 + .02)))
        k = int(Lg / 2.0)
        for i in range(k + 1):
            x = -Lg / 2 + 1.0 + i * (Lg - 2.0) / k
            P.caja('panel', (x, (yb + yt) / 2, sz * (An / 2 + .07)), (.18, yt - yb - 1.8, .16))
    # franja azul marino bajo el alero, por encima de las ventanas
    loft_perfiles(P, 'metal_osc', [(5.3, C(Lg / 2 + .03, An / 2 + .03)), (5.55, C(Lg / 2 + .03, An / 2 + .03))])
    # equipos de techo y pretil
    loft_perfiles(P, 'panel', [(yt, C(Lg / 2 - .1, An / 2 - .1)), (yt + .3, C(Lg / 2 - .1, An / 2 - .1))])
    P.caja('metal', (Lg * .22, yt + .9, -An * .18), (1.8, 1.1, 1.4))  # climatizador
    P.cilindro('metal', (-Lg * .18, yt + .3, An * .2), .25, 1.2, n=8)
    P.monton_nieve((0.0, yt + .3, 0.0), 2.4, 1.6, .25, n=8)
    # seis pilotes telescópicos: dos diámetros, collarín y zapata
    for k in range(pilotes):
        x = -Lg / 2 + 1.6 + k * (Lg - 3.2) / (pilotes - 1); z = (An / 2 - 1.1) if k % 2 == 0 else (-An / 2 + 1.1)
        P.cilindro('metal', (x, -1.2, z), .3, 2.6, n=10, tapa=False)
        P.cilindro('metal', (x, 1.4, z), .2, yb - 1.4, n=8, tapa=False)
        P.lathe('metal_osc', [(.36, 1.36), (.36, 1.5), (.25, 1.5), (.25, 1.36)], n=10, cx=x, cz=z)
        P.lathe('hormigon', [(.85, -1.5), (.85, -1.2), (.45, -1.1), (0, -1.1)], n=12, cx=x, cz=z)
    # escalera con barandilla en +Z
    zb = An / 2 + .9
    for i in range(11):
        y = .25 + i * .25; P.caja('metal', (0, y, zb + i * .25 * .8), (2.0, .08, .26))
    for sx in (-1, 1):
        P.tubo('metal', [(sx * 1.05, 0.0, zb), (sx * 1.05, yb, zb)], .05, n=5)
        P.tubo('metal', [(sx * 1.05, yb + .9, zb + .9), (sx * 1.05, yb + .9, zb - .3)], .04, n=4)
    P.tubo('metal', [(-1.05, yb + .9, zb - .2), (1.05, yb + .9, zb - .2)], .04, n=4)
    return P


def modulo_a():
    return modulo('modulo_a', 14.0, 7.0, 6, 31)


def modulo_b():
    return modulo('modulo_b', 18.0, 8.0, 6, 32)


# ---------------- pasarela tubular aislada ----------------

def pasarela():
    P = L.Pieza('pasarela'); n = 18
    yc, r = 4.5, 1.5
    # tubo cilíndrico aislado de 10 m con costillas cada 1 m y ventanillas
    P.tubo('panel', [(-5.0, yc, 0), (5.0, yc, 0)], r, n=n, tapa=True)
    for i in range(11):
        x = -5 + i
        P.tubo('metal', [(x - .04, yc, 0), (x + .04, yc, 0)], r + .06, n=n)
    for i in range(10):
        xc = -4.5 + i
        for sz in (1, -1):   # ventanillas a ambos lados del tubo
            zf = sz * (r + .02)
            P.quad('ventana', (xc - .22, yc - .25, zf), (xc + .22, yc - .25, zf), (xc + .22, yc + .25, zf), (xc - .22, yc + .25, zf))
    # horquillas en los extremos y en el centro
    for x in (-4.2, 0.0, 4.2):
        P.tubo('metal', [(x, 0.0, -.9), (x, yc - r + .05, 0)], .11, n=5)
        P.tubo('metal', [(x, 0.0, .9), (x, yc - r + .05, 0)], .11, n=5)
        P.lathe('hormigon', [(.7, -1.5), (.7, -1.2), (.4, -1.1), (0, -1.1)], n=10, cx=x, cz=0)
    P.monton_nieve((-2.0, yc + r * .7, 0), .7, .6, .2, n=8)
    return P


# ---------------- trinchera: naves en A ----------------

def trinchera():
    P = L.Pieza('trinchera'); yb = -3.95   # naves apoyadas en la solera del foso (cota -4)
    # foso de muros de hormigón verticales (de -4.5 a 0 m) con hueco para dos rampas acristaladas en cada lado largo
    for sz in (-1, 1):
        zc = sz * 10.6
        for x0, x1 in ((-21.0, -18.8), (-15.2, 15.2), (18.8, 21.0)):
            P.caja('hormigon', ((x0 + x1) / 2, -2.0, zc), (x1 - x0, 5.0, .8))
    for sx in (-1, 1):
        P.caja('hormigon', (sx * 20.6, -2.0, 0), (.8, 5.0, 21.2))
    P.caja('hormigon', (0, -4.25, 0), (40.0, .5, 20.0))                      # solera
    P.caja('panel', (0, .3, 11.2), (38.0, .4, .4)); P.caja('panel', (0, .3, -11.2), (38.0, .4, .4))   # cornisas
    # rampas: paño de vidrio entre dos paredes de hormigón (de cota 0 en el borde a -4 en la solera)
    for sz in (-1, 1):
        for sx in (-1, 1):
            x = sx * 17.0; z0, z1 = sz * 11.0, sz * 7.2
            P.quad('vidrio', (x - 1.7, 0.0, z0), (x + 1.7, 0.0, z0), (x + 1.7, -4.0, z1), (x - 1.7, -4.0, z1))
            for xa in (x - 1.9, x + 1.9):
                P.tri('hormigon', (xa, 0.0, z0), (xa, -4.0, z1), (xa, 0.0, z1))
                P.tubo('metal_osc', [(xa, .9, z0), (xa, -3.1, z1)], .05, n=3)     # pasamanos
    # ventisqueros continuos pegados a los muros exteriores (recorrido rectangular a 0.6 m de la cornisa)
    pts = []
    for (ax, az), (bx, bz) in (((21.9, -11.9), (21.9, 11.9)), ((21.9, 11.9), (-21.9, 11.9)),
                               ((-21.9, 11.9), (-21.9, -11.9)), ((-21.9, -11.9), (21.9, -11.9))):
        n = 8
        for k in range(n):
            pts.append((ax + (bx - ax) * k / n, az + (bz - az) * k / n))
    P.ventisquero(pts, 2.8, 1.0, semilla=21, sgn=-1.0, cerrado=True, M=4)
    # dos naves en A de 12 m: estructura de vigas vista, tejado alterno vidrio/panel
    for xc in (-9.5, 9.5):
        hw = 5.5; zl, zr = -7.5, 7.5; ya = yb; yt = yb + 12.0; NB = 8
        for sg in (-1, 1):          # faldones: sg -1 izquierda, +1 derecha
            xa = xc + sg * hw
            for j in range(NB):
                z0 = zl + (zr - zl) * j / NB; z1 = zl + (zr - zl) * (j + 1) / NB
                mat = 'vidrio' if j % 2 == 0 else 'panel'
                P.quad(mat, (xa, ya, z0), (xc, yt, z0), (xc, yt, z1), (xa, ya, z1))
            for j in range(NB + 1):   # correas / cabios de viga vista
                z = zl + (zr - zl) * j / NB
                P.tubo('metal_osc', [(xa, ya, z), (xc, yt, z)], .11, n=4)
            # alero: canto de panel y tabica de viga vista a lo largo del pie del faldón
            P.caja('panel', (xa + sg * .25, ya + .15, 0.0), (.5, .3, zr - zl + 1.4))
            P.tubo('metal_osc', [(xa + sg * .5, ya + .05, zl - .7), (xa + sg * .5, ya + .05, zr + .7)], .1, n=4)
        P.tubo('metal_osc', [(xc, yt, zl), (xc, yt, zr)], .16, n=6)         # cumbrera
        for zz in (zl, zr):          # hastiales acristalados (fachada) con montantes que siguen la pendiente
            P.tri('fachada', (xc - hw, ya, zz), (xc + hw, ya, zz), (xc, yt, zz))
            for j in range(1, 8):
                x = xc - hw + 2 * hw * j / 8; h = (yt - ya) * (1 - abs(x - xc) / hw)
                P.caja('metal_osc', (x, ya + h / 2, zz + .06), (.14, h, .2))
            P.caja('metal_osc', (xc, ya + 3.0, zz + .05), (.16, 6.0, .2))  # montante central
            P.caja('metal_osc', (xc, ya + 1.7, zz + .15), (2.4, 3.4, .2))  # puerta (marco)
            P.quad('ventana', (xc - .8, ya + .2, zz + .3), (xc + .8, ya + .2, zz + .3), (xc + .8, ya + 2.3, zz + .3), (xc - .8, ya + 2.3, zz + .3))
            P.tubo('metal_osc', [(xc - hw, ya, zz), (xc, yt, zz)], .12, n=4)  # pares de hastial
            P.tubo('metal_osc', [(xc + hw, ya, zz), (xc, yt, zz)], .12, n=4)
        for xx in (xc - hw, xc + hw):   # pilares de esquina y tirantes horizontales
            P.caja('metal_osc', (xx, ya + .5, -7.4), (.3, 1.0, .3)); P.caja('metal_osc', (xx, ya + .5, 7.4), (.3, 1.0, .3))
        P.tubo('metal_osc', [(xc - hw, ya + 2.5, zl), (xc - hw, ya + 2.5, zr)], .1, n=4)
        P.tubo('metal_osc', [(xc + hw, ya + 2.5, zl), (xc + hw, ya + 2.5, zr)], .1, n=4)
    # tuberías de conducción térmica entre naves
    P.tubo('metal', [(-19.0, -1.5, 14.0), (19.0, -1.5, 14.0)], .32, n=8)
    return P


# ---------------- torre de ventilación geotérmica (60 m) ----------------

def torre_ventilacion():
    P = L.Pieza('torre_ventilacion', flexmax=60); n = 24; H = 60.0
    rad = lambda y: 5.0 - 1.4 * (y / H) ** .9 + .18 * math.exp(-((y - 22) / 3) ** 2)
    # base troncocónica r 9 con 6 contrafuertes
    loft_perfiles(P, 'hormigon', [(-1.5, superelipse(9.0, 9.0, p=2, n=n)), (0.0, superelipse(9.0, 9.0, p=2, n=n)),
                                 (7.0, superelipse(4.8, 4.8, p=2, n=n))])
    for k in range(6):
        a = k / 6 * TAU; pts = []
        for i in range(17):
            u = i / 16; r = 4.8 + 4.2 * (1 - u) ** 2
            pts.append((math.cos(a) * r, 14.0 * u ** 1.1, math.sin(a) * r))
        P.tubo('hormigon', pts, lambda t: .75 - .3 * t, n=5)
    # fuste de hormigón r 5 -> 3.6 con costillas verticales
    filas = []
    for i in range(45):
        y = 7.0 + (H - 7.0) * i / 44
        filas.append([(math.cos(j / n * TAU) * rad(y), y, math.sin(j / n * TAU) * rad(y)) for j in range(n + 1)])
    P.grid('hormigon', filas)
    for k in range(10):
        a = k / 10 * TAU + .1; pts = []
        for i in range(16):
            y = 7.0 + (H - 7.0) * i / 15
            pts.append((math.cos(a) * (rad(y) + .12), y, math.sin(a) * (rad(y) + .12)))
        P.tubo('hormigon', pts, .17, n=4)
    # cuatro anillos de panel
    for y in (16.0, 28.0, 40.0, 52.0):
        loft_perfiles(P, 'panel', [(y, superelipse(rad(y) + .55, rad(y) + .55, p=2, n=n)), (y + .9, superelipse(rad(y) + .55, rad(y) + .55, p=2, n=n))])
    # tuberías de conducción a la base
    P.tubo('metal', [(4.6, 2.0, 0.0), (9.0, 2.0, 0.0)], .38, n=8)
    P.tubo('metal', [(0.0, 1.2, 4.2), (0.0, 1.2, 8.0)], .3, n=8)
    for k in range(3):   # tuberías verticales de conducción adosadas al fuste, con abrazaderas
        a = k * TAU / 3 + .5; rr = rad(20) + .45
        P.tubo('metal', [(math.cos(a) * rr, 9.0, math.sin(a) * rr), (math.cos(a) * rr, H - 2.0, math.sin(a) * rr)], .22, n=6)
        for y in range(12, int(H) - 4, 8):
            P.caja('metal_osc', (math.cos(a) * rr, y, math.sin(a) * rr), (.5, .5, .5))
    # boca superior con labio y rejas
    loft_perfiles(P, 'metal_osc', [(H, superelipse(rad(H) + .25, rad(H) + .25, p=2, n=n)), (H + 1.2, superelipse(rad(H) + .25, rad(H) + .25, p=2, n=n))])
    P.disco('metal_osc', (0, H + 1.2, 0), rad(H) + .25, n=n, up=True)
    for k in range(4):
        P.caja('metal', (0, H + .3, 0), (2 * rad(H) * .9, .08, .1), ang=k * PI / 4)
    anillo_nieve(P, 6.4, 2.2, .9, 31)
    return P


# ---------------- estación de orugas: hangar y vehículo fuera ----------------

def estacion_orugas():
    P = L.Pieza('estacion_orugas')
    # hangar bajo con cubierta curva; el frente queda abierto hacia +X
    sec = lambda x: [(6.0 * math.sin(PI * i / 20), 7.0 * math.cos(PI * i / 20)) for i in range(21)] + [(0.0, 7.0)]
    P.loft_x('panel', [-16.0 + 13.0 * i / 6 for i in range(7)], lambda x: [(y, z) for y, z in sec(x)])
    P.caja('hormigon', (-9.5, -.4, 0), (14.0, .8, 15.0))
    P.caja('panel', (-16.1, 3.0, 0), (.3, 6.0, 14.0))              # muro del fondo
    # vehículo oruga fuera del hangar: cabina doble articulada con morro
    ox = 6.0
    for sec_x, cab in (((-4.4, -.4), 'trasera'), ((.0, 4.4), 'delantera')):
        xa, xb = sec_x[0] + ox, sec_x[1] + ox
        def perfil(x, xb=xb, cab=cab):
            f = clamp((x - (xb - 1.6)) / 1.6) if cab == 'delantera' else 0.0   # morro: se estrecha hacia delante
            h = 3.0 - 1.1 * f; w = 2.7 - .5 * f; yc = 1.0 + h / 2
            return contorno_cerrado([(yc - h / 2, -w / 2), (yc + h / 2, -w / 2), (yc + h / 2, w / 2), (yc - h / 2, w / 2)])
        xs_c = [xa + (xb - xa) * i / 8 for i in range(9)]
        P.loft_x('metal', xs_c, perfil)
        # parabrisas y faros del morro
        if cab == 'delantera':
            P.quad('vidrio', (xb + .01, 2.3, -1.15), (xb + .01, 2.3, 1.15), (xb + .01, 3.6, .9), (xb + .01, 3.6, -.9))
            for z in (-.95, .95):
                P.caja('luz', (xb + .03, 2.0, z), (.12, .22, .22))
    # articulación entre cabinas
    P.caja('metal_osc', (ox - .2, 2.0, 0), (.6, 1.4, 1.5))
    # cuatro cadenas con ruedas y eslabones (dos por lado, una por cabina)
    for xa, xb in ((-4.4 + ox, -.4 + ox), (.0 + ox, 4.4 + ox)):
        for z in (-1.55, 1.55):
            cx = (xa + xb) / 2; L_ = xb - xa
            pts = []
            r_end = .55
            for t in range(13):   # extremo delantero
                a = -PI / 2 + PI * t / 12; pts.append((xb - r_end + math.cos(a) * r_end, .65 + math.sin(a) * .55, z))
            for t in range(13):   # extremo trasero
                a = PI / 2 + PI * t / 12; pts.append((xa + r_end + math.cos(a) * r_end, .65 + math.sin(a) * .55, z))
            loop = pts + [pts[0]]
            P.tubo('metal_osc', loop, .26, n=5, tapa=False)
            for k in range(int(L_ / .42)):
                x = xa + .5 + k * .42
                P.caja('metal_osc', (x, 1.2 + .14, z), (.32, .14, .18))
            for k in range(4):
                P.rueda_z('metal', (xa + .8 + k * (L_ - 1.6) / 3, .62, z), .34, .32)
    P.caja('luz', (-5.0 + ox, 3.4, 1.0), (.1, .2, .2))
    P.caja('luz', (-5.0 + ox, 3.4, -1.0), (.1, .2, .2))
    P.tubo('metal', [(-2.2 + ox, 3.1, 1.2), (-2.2 + ox, 5.4, 1.2)], .08, n=5)  # escape
    P.monton_nieve((-6.0, 0, 9.5), 2.2, 1.7, .5, n=8)
    return P


# ---------------- puente arqueado (30 m, eje Z) ----------------

def puente():
    P = L.Pieza('puente'); n = 60; W = 5.0; Lg = 30.0; NS = 2.6
    deck = lambda u: .3 + (NS - .3) * (1 - u * u)
    pos = lambda u: u * Lg / 2
    filas = []
    for k in range(n + 1):
        u = -1 + 2 * k / n; z = pos(u); y = deck(u)
        filas.append([(-W / 2, y, z), (-W / 4, y, z), (0.0, y, z), (W / 4, y, z), (W / 2, y, z)])
    P.grid('panel', filas)
    for sx in (-1, 1):
        arco = [(sx * (W / 2 - .15), deck(u) + 3.6 * (1 - u * u) ** .9 + .05, pos(u)) for u in [-1 + 2 * i / 40 for i in range(41)]]
        P.tubo('panel', arco, .24, n=8)
        for k in range(0, 41, 4):
            u = -1 + 2 * k / 40
            P.tubo('metal', [(sx * (W / 2 - .15), deck(u), pos(u)), arco[k]], .05, n=4)
        rail = [(sx * (W / 2 - .05), deck(u) + 1.1, pos(u)) for u in [-1 + 2 * i / 60 for i in range(61)]]
        P.tubo('metal', rail, .05, n=6)
        for k in range(0, 61, 3):
            u = -1 + 2 * k / 60
            P.tubo('metal', [(sx * (W / 2 - .05), deck(u), pos(u)), (sx * (W / 2 - .05), deck(u) + 1.1, pos(u))], .03, n=4)
    for sz in (-1, 1):
        P.caja('hormigon', (0, -.9, sz * (Lg / 2 + .6)), (W + 2.2, 2.4, 3.0))
        P.caja('hormigon', (0, .05, sz * (Lg / 2 + .4)), (W + .8, .25, 1.2))
    for k in range(10):
        u = -.9 + .2 * k
        P.monton_nieve((-W / 2 + .45, deck(u) + .05, pos(u)), .6, .6, .15, n=6)
    for sz in (-1, 1):
        P.monton_nieve((2.7, .0, sz * (Lg / 2 + 2.4)), 1.6, 1.2, .6, n=8)
    return P


# ---------------- plataforma de aterrizaje (r 9, altura 0.6) ----------------

def plataforma():
    P = L.Pieza('plataforma'); n = 96
    P.lathe('hormigon', [(9.0, -1.5), (9.0, .6), (8.6, .6), (0.0, .6)], n=n)
    P.lathe('metal', [(8.4, .6), (8.4, .66), (8.9, .66), (8.9, .6)], n=n)
    P.lathe('luz_azul', [(8.92, .66), (8.92, .72), (8.97, .72), (8.97, .66)], n=n)
    P.lathe('luz_azul', [(6.1, .6), (6.1, .605), (6.25, .605), (6.25, .6)], n=n)
    P.lathe('metal_osc', [(3.2, .6), (3.2, .605), (3.9, .605), (3.9, .6)], n=n)
    for k in range(4):
        P.caja('metal_osc', (0, .61, 0), (2.4, .02, .18), ang=k * PI / 4)
    for k in range(8):
        a = k / 8 * TAU
        P.cilindro('luz_azul', (math.cos(a) * 8.7, .6, math.sin(a) * 8.7), .08, .22, n=6, tapa=True)
    for k in range(6):
        a = k / 6 * TAU + .3
        P.monton_nieve((math.cos(a) * 7.0, .6, math.sin(a) * 7.0), .9, .8, .16, n=6)
    return P


CONSTRUCCIONES = {
    'torre_a': torre_a, 'torre_b': torre_b, 'torre_c': torre_c,
    'bloque_a': bloque_a, 'bloque_b': bloque_b,
    'torre_control': torre_control, 'modulo_a': modulo_a, 'modulo_b': modulo_b,
    'pasarela': pasarela, 'trinchera': trinchera, 'torre_ventilacion': torre_ventilacion,
    'estacion_orugas': estacion_orugas, 'puente': puente, 'plataforma': plataforma}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta(CONSTRUCCIONES, argv)
