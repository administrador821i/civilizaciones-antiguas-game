"""Megaciudad orbital de Gliese 163 d vista desde el espacio.
Genera assets/blender/gliese_163d/orbital_ciudad.glb: placa de radio 1 con origen en su centro, Y arriba,
sin Draco, cuatro mallas (una por material). La textura del suelo se genera aqui mismo (calles, manzanas,
parques y puntos de luz) y va incrustada en el GLB. Con --render, saca tres capturas Cycles de prueba en WORK.
Uso: SCR/bl/v/bin/python blender_scripts/gliese_163d/30_orbital.py [-- --render]
"""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFilter

REPO = '/home/user/civilizaciones-antiguas-game'
OUT_DIR = os.path.join(REPO, 'assets/blender/gliese_163d')
OUT_GLB = os.path.join(OUT_DIR, 'orbital_ciudad.glb')
SCR = '/tmp/claude-0/-home-user/2b5d7e29-7588-57d4-b769-6c85d5a68bcb/scratchpad'
WORK = os.environ.get('ORBITAL_WORK', os.path.join(SCR, 'orbita/r5_modelo'))

MATS = ['orb_suelo', 'orb_blanco', 'orb_vidrio', 'orb_luz']
TRI_MAX, MALLAS_MAX, MB_MAX = 30000, 4, 1.2
TEX = 1024

# Anillos a ras de suelo: radios centrales y ancho (un tercio de los 0,05 de la versión anterior)
ANILLOS_R = [0.35, 0.60, 0.85, 0.975]
ANCHO_ANILLO = 0.0167
ANCHO_AVENIDA = 0.0053
AVENIDA_R0, AVENIDA_R1 = 0.10, 0.97
MARGEN = 0.012            # calle entre manzana y anillo o avenida
N_SECTORES = 12
N_PARQUES = 6
EDIF_MIN, EDIF_MAX = 25, 36   # con 40 el recuento pasa de 29.000 triángulos: el límite es 30.000
ASC = (0.35, 0.0)         # ascensor espacial, en la cruz de la avenida 0 y el anillo 0,35
Z_PLACA = 0.04
# Bandas entre anillos consecutivos: el margen separa las manzanas de las calles
BANDAS = [(0.13, ANILLOS_R[0] - ANCHO_ANILLO / 2)] + \
         [(ANILLOS_R[i] + ANCHO_ANILLO / 2, ANILLOS_R[i + 1] - ANCHO_ANILLO / 2) for i in range(3)]

NIEVE = (0.60, 0.64, 0.70)
MANZANA = (0.19, 0.23, 0.30)
PARQUE = (0.25, 0.36, 0.26)
AMBAR = (1.0, 0.62, 0.22)
CIAN = (0.25, 0.95, 1.0)


class Almacen:
    """Vértices deduplicados por material; el AO es el mínimo y el canal G el último escrito."""
    def __init__(self):
        self.d = {m: {'V': [], 'clave': {}, 'F': [], 'AO': {}, 'G': {}} for m in MATS}

    def punto(self, m, p, ao, g):
        s = self.d[m]
        k = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        i = s['clave'].get(k)
        if i is None:
            i = len(s['V']); s['clave'][k] = i; s['V'].append(k); s['AO'][i] = ao
        else:
            s['AO'][i] = min(s['AO'][i], ao)
        s['G'][i] = g
        return i

    def tri(self, m, a, b, c, ao=1.0, g=1.0):
        aos = ao if isinstance(ao, tuple) else (ao, ao, ao)
        ia = self.punto(m, a, aos[0], g); ib = self.punto(m, b, aos[1], g); ic = self.punto(m, c, aos[2], g)
        if len({ia, ib, ic}) == 3:           # descarta triángulos degenerados (ejes, puntas)
            self.d[m]['F'].append((ia, ib, ic))

    def quad(self, m, a, b, c, d, ao=1.0, g=1.0):
        aos = ao if isinstance(ao, tuple) else (ao, ao, ao, ao)
        self.tri(m, a, b, c, (aos[0], aos[1], aos[2]), g)
        self.tri(m, a, c, d, (aos[0], aos[2], aos[3]), g)


def lathe(st, m, prof, seg, ao=1.0, g=1.0, cx=0.0, cy=0.0):
    """Sólido de revolución: prof = [(radio, z)], une anillos consecutivos. ao puede ser función de z."""
    anillos = []
    for r, z in prof:
        anillos.append([(cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg), z)
                        for k in range(seg)])
    for i in range(len(prof) - 1):
        a_i = ao(prof[i][1]) if callable(ao) else ao
        a_j = ao(prof[i + 1][1]) if callable(ao) else ao
        for k in range(seg):
            k2 = (k + 1) % seg
            st.quad(m, anillos[i][k], anillos[i][k2], anillos[i + 1][k2], anillos[i + 1][k],
                    (a_i, a_i, a_j, a_j), g)


def caja(st, m, c, sx, sy, z0, h, ang, ao=1.0, g=1.0):
    """Prisma rectangular; sx a lo largo de ang, sy perpendicular."""
    ca, sa = math.cos(ang), math.sin(ang)
    esq = []
    for dx, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        x, y = dx * sx / 2, dy * sy / 2
        esq.append((c[0] + x * ca - y * sa, c[1] + x * sa + y * ca))
    abajo = [(x, y, z0) for x, y in esq]
    arriba = [(x, y, z0 + h) for x, y in esq]
    for i in range(4):
        j = (i + 1) % 4
        st.quad(m, abajo[i], abajo[j], arriba[j], arriba[i], ao, g)
    st.quad(m, arriba[0], arriba[1], arriba[2], arriba[3], ao, g)
    st.quad(m, abajo[0], abajo[3], abajo[2], abajo[1], ao, g)


def aguja(st, base, h, hw0, phi, cristal=True):
    """Aguja tipo vela de 6 lados, 42 triángulos. Solo una cara de la mitad alta va en cristal:
    así el blanco domina y el azul verdoso aparece como destello."""
    x0, y0, z0 = base
    T = (0.0, 0.3, 0.6, 0.85, 1.0)
    ux, uy = math.cos(phi), math.sin(phi)
    vx, vy = -uy, ux
    anillos = []
    for t in T:
        hw = hw0 * (1 - t) ** 1.2 * (1 + 0.6 * math.exp(-t * 14))
        th = 0.45 * hw + 0.002 if t < 1 else 0.0   # la punta colapsa en un solo vértice
        pts = []
        for k in range(6):
            a = 2 * math.pi * k / 6
            lx, ly = hw * math.cos(a), th * math.sin(a)
            pts.append((x0 + ux * lx + vx * ly, y0 + uy * lx + vy * ly, z0 + t * h))
        anillos.append(pts)
    for i in range(len(T) - 1):
        # AO suave: el canal R solo oscurece, y por debajo de 0,6 el blanco se lee cian
        ao_a, ao_b = 0.6 + 0.4 * T[i], 0.6 + 0.4 * T[i + 1]
        for k in range(6):
            k2 = (k + 1) % 6
            m = 'orb_vidrio' if (cristal and i >= 2 and k == 0) else 'orb_blanco'
            st.quad(m, anillos[i][k], anillos[i][k2], anillos[i + 1][k2], anillos[i + 1][k],
                    (ao_a, ao_a, ao_b, ao_b))


def edificio(st, m, c, sx, sy, ang, h, a_dos_aguas):
    """Edificio de 12 triángulos sin base: 4 muros (8) más tejado a dos aguas (4) o piramidal (4).
    sx sigue la dirección radial (ang); los muros arrancan de la placa."""
    ca, sa = math.cos(ang), math.sin(ang)
    zt, zr = Z_PLACA + 0.72 * h, Z_PLACA + h
    hx, hy = sx / 2, sy / 2

    def P(lx, ly, z):
        return (c[0] + lx * ca - ly * sa, c[1] + lx * sa + ly * ca, z)

    esq = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    for i in range(4):
        j = (i + 1) % 4
        a, b = esq[i], esq[j]
        st.quad(m, P(a[0], a[1], Z_PLACA), P(b[0], b[1], Z_PLACA), P(b[0], b[1], zt), P(a[0], a[1], zt),
                (0.55, 0.55, 1.0, 1.0))
    E = [P(x, y, zt) for x, y in esq]
    if a_dos_aguas:
        R1, R2 = P(-hx, 0, zr), P(hx, 0, zr)
        st.quad(m, E[0], E[1], R2, R1)
        st.quad(m, R1, R2, E[2], E[3])
    else:
        A = P(0, 0, zr)
        for i in range(4):
            st.tri(m, E[i], E[(i + 1) % 4], A)


def vientre(r):
    """Altura de la cara inferior del disco de la torre-hongo (perfil de lathe más abajo)."""
    return float(np.interp(r, [0, 0.08, 0.17, 0.25, 0.283], [0.742, 0.742, 0.744, 0.749, 0.757]))


def nervio(st, th, r0, r1, w=0.0035):
    """Costilla radial bajo el disco: sección triangular, 6 triángulos."""
    ca, sa = math.cos(th), math.sin(th)
    def pts(r):
        zt = vientre(r) + 0.0008                  # arranca dentro del disco para no dejar hueco
        zb = vientre(r) - 0.008
        L = (r * ca - w * sa, r * sa + w * ca, zt)
        Rr = (r * ca + w * sa, r * sa - w * ca, zt)
        T = (r * ca, r * sa, zb)
        return L, Rr, T
    L0, R0, T0 = pts(r0)
    L1, R1, T1 = pts(r1)
    st.quad('orb_blanco', L0, L1, T1, T0, 0.95)
    st.quad('orb_blanco', R0, R1, T1, T0, 0.95)
    st.tri('orb_blanco', L0, R0, T0, 0.95)
    st.tri('orb_blanco', L1, R1, T1, 0.95)


def anillo(st, R, seg, z):
    """Anillo plano de luz cian a ras de suelo, ancho ANCHO_ANILLO."""
    r0, r1 = R - ANCHO_ANILLO / 2, R + ANCHO_ANILLO / 2
    for k in range(seg):
        a, b = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
        st.quad('orb_luz', (r0 * math.cos(a), r0 * math.sin(a), z), (r1 * math.cos(a), r1 * math.sin(a), z),
                (r1 * math.cos(b), r1 * math.sin(b), z), (r0 * math.cos(b), r0 * math.sin(b), z), 1.0, 0.0)


def avenida(st, th, z):
    """Avenida radial de luz ámbar, plana y fina."""
    ux, uy = math.cos(th), math.sin(th)
    vx, vy = -uy, ux
    w = ANCHO_AVENIDA / 2
    def P(r, s):
        return (r * ux + s * vx, r * uy + s * vy, z)
    st.quad('orb_luz', P(AVENIDA_R0, -w), P(AVENIDA_R0, w), P(AVENIDA_R1, w), P(AVENIDA_R1, -w), 1.0, 1.0)


def cupula_baja(st, c, rad, alt, seg=10):
    """Domo de cristal sobre una manzana-parque."""
    prof = [(rad * math.cos(a), Z_PLACA + alt * math.sin(a))
            for a in [math.radians(d) for d in (0, 30, 60, 90)]]
    lathe(st, 'orb_vidrio', prof, seg, 0.9, cx=c[0], cy=c[1])


def disposicion(rng):
    """48 celdas (4 bandas x 12 sectores). N_PARQUES son parques sin edificios; el resto tiene
    25-40 edificios. Las celdas interiores son más altas."""
    celdas = []
    for lo, hi in BANDAS:
        for k in range(N_SECTORES):
            celdas.append({'r0': lo, 'r1': hi, 'a0': math.radians(360 / N_SECTORES * k),
                           'a1': math.radians(360 / N_SECTORES * (k + 1)), 'parque': False, 'edificios': []})
    for i in rng.sample(range(len(celdas)), N_PARQUES):
        celdas[i]['parque'] = True
    for c in celdas:
        if c['parque']:
            continue
        c['edificios'] = lotes(c, rng.randint(EDIF_MIN, EDIF_MAX), rng)
        assert EDIF_MIN <= len(c['edificios']) <= 45, 'sector con pocos edificios'
    for c in celdas:
        assert c['parque'] or not c['edificios'] or len(c['edificios']) >= EDIF_MIN
    return celdas


def lotes(c, n, rng):
    """Reparte n edificios en la celda: rejilla radial x angular, con calles entre ellos."""
    r0, r1 = c['r0'] + MARGEN, c['r1'] - MARGEN
    rm = (r0 + r1) / 2
    am = MARGEN / rm
    a0, a1 = c['a0'] + am, c['a1'] - am
    Lr = r1 - r0
    arco = rm * (a1 - a0)
    # Más lotes candidatos que edificios: el ascensor y el margen pueden descartar algunos
    na = max(2, round(math.sqrt((n + 6) * arco / Lr)))
    nr = math.ceil((n + 6) / na)
    dr, dth = Lr / nr, (a1 - a0) / na
    cand = [(i, j) for i in range(nr) for j in range(na)]
    rng.shuffle(cand)
    out = []
    for i, j in cand:
        if len(out) == n:
            break
        rc = r0 + (i + 0.5) * dr
        th = a0 + (j + 0.5) * dth
        cx, cy = rc * math.cos(th), rc * math.sin(th)
        if math.dist((cx, cy), ASC) < 0.12:
            continue
        t = min(1.0, rng.random() ** 1.6 * (1.25 - rc))   # más alto hacia el centro
        out.append({'c': (cx, cy), 'sx': dr * rng.uniform(0.55, 0.8), 'sy': rc * dth * rng.uniform(0.55, 0.8),
                    'ang': th, 'h': 0.008 + 0.052 * t, 'vidrio': rng.random() < 0.12,
                    'dos_aguas': rng.random() < 0.6})
    return out


def agujas(rng):
    """202 agujas: 110 pegadas a la base de la torre-hongo y 88 en 4 centros sobre el segundo anillo."""
    lista = []
    while len(lista) < 110:
        r = 0.10 + 0.13 * rng.random() ** 1.3
        a = rng.uniform(0, 2 * math.pi)
        x, y = r * math.cos(a), r * math.sin(a)
        if math.dist((x, y), ASC) < 0.12:
            continue
        h = rng.uniform(0.10, 0.28) * (1.0 - 0.25 * (r - 0.10) / 0.13)
        lista.append((x, y, h, rng.uniform(0, math.pi), 0.035))
    for k in range(4):
        cth = math.radians(45 + 90 * k)
        gx, gy = 0.60 * math.cos(cth), 0.60 * math.sin(cth)
        for _ in range(22):
            ra = 0.055 * math.sqrt(rng.random())
            aa = rng.uniform(0, 2 * math.pi)
            lista.append((gx + ra * math.cos(aa), gy + ra * math.sin(aa), rng.uniform(0.07, 0.20),
                          rng.uniform(0, math.pi), 0.035))
    return lista


def generar(disp, rng):
    st = Almacen()
    # Placa de radio 1 (espesor 0,04): fan de un solo centro; la textura se proyecta linealmente
    lathe(st, 'orb_suelo', [(0, Z_PLACA), (1, Z_PLACA), (1, 0), (0, 0)], 96, 0.85)
    # Anillos y avenidas de luz fina a ras de suelo
    for R in ANILLOS_R:
        anillo(st, R, 96, Z_PLACA + 0.0032)
    for k in range(N_SECTORES):
        avenida(st, math.radians(360 / N_SECTORES * k), Z_PLACA + 0.0018)
    # Tejido urbano
    for c in disp:
        for e in c['edificios']:
            edificio(st, 'orb_vidrio' if e['vidrio'] else 'orb_blanco', e['c'], e['sx'], e['sy'], e['ang'],
                     e['h'], e['dos_aguas'])
    # Cúpulas de los parques
    parques = [c for c in disp if c['parque']]
    for c in rng.sample(parques, 6):
        rm = (c['r0'] + c['r1']) / 2
        th = (c['a0'] + c['a1']) / 2
        cupula_baja(st, (rm * math.cos(th), rm * math.sin(th)), rng.uniform(0.014, 0.022), rng.uniform(0.012, 0.02))
    # Agujas: 110 junto a la torre-hongo y 88 en cuatro centros secundarios
    for x, y, h, phi, z0 in agujas(rng):
        aguja(st, (x, y, z0), h, 0.1 * h, phi)
    # Torre-hongo: fuste acampanado, disco de canto afilado con ventanas en el canto y costillas bajo el disco
    torre_ao = lambda z: 0.45 + 0.55 * min(1.0, z / 0.8)
    fuste = [(.09, .035), (.075, .055), (.05, .10), (.032, .18), (.026, .32), (.024, .46),
             (.026, .60), (.035, .68), (.05, .72), (.065, .745)]
    lathe(st, 'orb_blanco', fuste, 32, torre_ao)
    disco = [(0, .80), (.10, .806), (.20, .798), (.275, .778), (.283, .770), (.283, .757),
             (.25, .749), (.17, .744), (.08, .742), (0, .742)]
    lathe(st, 'orb_blanco', disco, 32, torre_ao)
    lathe(st, 'orb_luz', [(.2835, .7655), (.2835, .7685)], 32, 1.0, g=1.0)     # ventanas del canto, arriba
    lathe(st, 'orb_luz', [(.2835, .7580), (.2835, .7620)], 32, 1.0, g=1.0)     # ventanas del canto, abajo
    for k in range(16):
        nervio(st, 2 * math.pi * k / 16, 0.03, 0.245)
    cupula = [(.09 * math.cos(a), .80 + .08 * math.sin(a)) for a in [math.radians(d) for d in (0, 30, 60, 90)]]
    lathe(st, 'orb_vidrio', cupula, 24, 0.9)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        aguja(st, (.16 * math.cos(a), .16 * math.sin(a), .80), 0.15, 0.015, a)
    for sg in (-1, 1):
        lathe(st, 'orb_blanco', [(.006, .74), (.006, .93)], 8, 0.8, cx=sg * .26)
        lathe(st, 'orb_luz', [(0, .93), (.012, .93)], 8, 1.0, g=0.0, cx=sg * .26)
    # Ascensor espacial en (0,35; 0; 0): base acampanada, cable hasta y = 8
    asc = [(.07, .0), (.05, .02), (.03, .06), (.022, .14), (.018, .22), (.02, .25)]
    lathe(st, 'orb_blanco', asc, 16, 0.7, cx=ASC[0])
    lathe(st, 'orb_vidrio', [(.027, .085), (.027, .115), (.034, .115), (.034, .085), (.027, .085)], 16, 0.8, cx=ASC[0])
    lathe(st, 'orb_luz', [(.02, .25), (.024, .25)], 16, 1.0, g=0.0, cx=ASC[0])
    lathe(st, 'orb_blanco', [(.004, .25), (.004, 8.0)], 8, 0.9, cx=ASC[0])
    caja(st, 'orb_luz', ASC, .02, .02, 3.98, .04, 0, 1.0, g=1.0)
    # Torres de guarda en el borde, entre avenidas
    for k in range(12):
        th = math.radians(15 + 30 * k)
        cx, cy = .99 * math.cos(th), .99 * math.sin(th)
        lathe(st, 'orb_blanco', [(0, .04), (.018, .04), (.018, .20), (.010, .22), (0, .22)], 8, 0.6, cx=cx, cy=cy)
        lathe(st, 'orb_vidrio', [(.012, .20), (.019, .20), (.019, .21), (.012, .21)], 8, 0.8, cx=cx, cy=cy)
        lathe(st, 'orb_luz', [(0, .22), (.01, .22)], 8, 1.0, g=0.0, cx=cx, cy=cy)
    return st


def textura(disp, rng):
    """Suelo 1024 generado por código: calles y avenidas en nieve, manzanas gris azulado oscuro,
    parques verdes, y miles de puntos de luz ámbar y cian a lo largo de las calles. Devuelve las rutas
    del color y del emisivo; la coordenada UV es (x+1)/2, (y+1)/2 en el plano de la placa."""
    N = TEX
    ii, jj = np.mgrid[0:N, 0:N]
    X = 2 * (jj + 0.5) / N - 1
    Y = 1 - 2 * (ii + 0.5) / N     # fila 0 de la imagen = y 1, como exporta glTF
    R = np.hypot(X, Y)
    TH = np.mod(np.arctan2(Y, X), 2 * np.pi)
    ruido = np.asarray(Image.fromarray((np.random.default_rng(163).random((64, 64)) * 255).astype(np.uint8))
                       .resize((N, N), Image.BICUBIC), np.float32) / 255
    col = np.empty((N, N, 3), np.float32)
    col[:] = np.array(NIEVE, np.float32) * (0.92 + 0.12 * ruido)[..., None]
    for c in disp:
        r0, r1 = c['r0'] + MARGEN, c['r1'] - MARGEN
        am = MARGEN / ((r0 + r1) / 2)
        d = np.mod(TH - (c['a0'] + am), 2 * np.pi)
        mask = (R >= r0) & (R <= r1) & (d <= (c['a1'] - c['a0'] - 2 * am))
        base = PARQUE if c['parque'] else tuple(v * rng.uniform(0.9, 1.1) for v in MANZANA)
        col[mask] = np.array(base, np.float32)[None, :] * (0.9 + 0.2 * ruido[mask])[:, None]
    # Puntos de luz: avenidas ámbar (70 %) y anillos cian (70 %). Separados ~4 px para que se lean como puntos y no como línea
    emi = np.zeros((N, N, 3), np.float32)
    paso = 0.008
    puntos = []
    for k in range(N_SECTORES):
        th = math.radians(360 / N_SECTORES * k)
        for s in np.arange(AVENIDA_R0, AVENIDA_R1, paso):
            puntos.append((s * math.cos(th), s * math.sin(th), AMBAR if rng.random() < 0.7 else CIAN))
    for Rr in ANILLOS_R:
        n = int(2 * math.pi * Rr / paso)
        for t in range(n):
            th = 2 * math.pi * t / n
            puntos.append((Rr * math.cos(th), Rr * math.sin(th), CIAN if rng.random() < 0.7 else AMBAR))
    for x, y, cc in puntos:
        j = int((x + 1) / 2 * N)
        i = int((1 - y) / 2 * N)
        if 0 <= i < N - 1 and 0 <= j < N - 1:
            v = rng.uniform(0.6, 1.0)
            emi[i:i + 2, j:j + 2] = np.maximum(emi[i:i + 2, j:j + 2], np.array(cc, np.float32) * v)
    emi_img = Image.fromarray((np.clip(emi, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    emi_arr = np.clip(np.asarray(emi_img, np.float32) * 1.3, 0, 255).astype(np.uint8)
    os.makedirs(WORK, exist_ok=True)
    base_p = os.path.join(WORK, 'textura_suelo.webp')
    emi_p = os.path.join(WORK, 'textura_suelo_e.webp')
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(base_p, quality=85)
    Image.fromarray(emi_arr).save(emi_p, quality=90)
    return base_p, emi_p


def material(nombre, base, rough, metal=0.0, emis=None, fuerza=1.0, tex_base=None, tex_emi=None):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*base, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if tex_base:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = tex_base
        nt.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
    if emis:
        bsdf.inputs['Emission Color'].default_value = (*emis, 1)
        bsdf.inputs['Emission Strength'].default_value = fuerza
    if tex_emi:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = tex_emi
        nt.links.new(n.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    return m


def construir_mallas(st, base_p, emi_p):
    img_base = bpy.data.images.load(base_p)
    img_emi = bpy.data.images.load(emi_p)
    mats = {
        'orb_suelo': material('orb_suelo', (.95, .95, .95), .5, tex_base=img_base, tex_emi=img_emi),
        'orb_blanco': material('orb_blanco', (.92, .93, .95), .35),
        'orb_vidrio': material('orb_vidrio', (.02, .13, .22), .12, metal=0.0),
        'orb_luz': material('orb_luz', (.05, .05, .05), .6, emis=(1.0, .55, .2), fuerza=2.0),
    }
    # Piezas abiertas (base del ascensor, cable, costillas): doble cara para no depender del recálculo de normales
    for mt in mats.values():
        mt.use_backface_culling = False
    for m in MATS:
        s = st.d[m]
        if not s['F']:
            continue
        me = bpy.data.meshes.new(m)
        me.from_pydata(s['V'], [], s['F']); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        col = me.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
        for i in range(len(s['V'])):
            col.data[i].color = (s['AO'][i], s['G'].get(i, 1.0), 1.0, 1.0)
        me.color_attributes.active_color = col
        if m == 'orb_suelo':
            uv = me.uv_layers.new(name='UVMap')
            for lp in me.loops:
                x, y, _ = s['V'][lp.vertex_index]
                uv.data[lp.index].uv = ((x + 1) / 2, (y + 1) / 2)
        me.materials.append(mats[m])
        ob = bpy.data.objects.new(m, me)
        bpy.context.scene.collection.objects.link(ob)
        # Sombreado suave salvo aristas de más de 35 grados: sin esto el exportador duplica cada vértice por cara.
        # orb_blanco va suave del todo: los muros de 12 triángulos duplicarían ~37.000 vértices y el GLB pasaría de 1,2 MB.
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        if m == 'orb_blanco':
            bpy.ops.object.shade_smooth()
        else:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return mats


def exportar_y_verificar():
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=False,
                              export_yup=True, export_draco_mesh_compression_enable=False,
                              export_image_format='WEBP', export_vertex_color='ACTIVE',
                              export_cameras=False, export_lights=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=OUT_GLB)
    mallas = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris = sum(len(p.vertices) - 2 for o in mallas for p in o.data.polygons)
    mb = os.path.getsize(OUT_GLB) / 1e6
    print(f'mallas={len(mallas)} triangulos={tris} tamano_MB={mb:.3f}')
    assert len(mallas) <= MALLAS_MAX and tris <= TRI_MAX and mb < MB_MAX, 'fuera de contrato'


def renderizar():
    os.makedirs(WORK, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=OUT_GLB)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.view_settings.view_transform = 'Standard'
    sc.cycles.device = 'CPU'; sc.cycles.samples = 32; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 640, 400
    w = sc.world or bpy.data.worlds.new('mundo'); sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (.08, .11, .18, 1)  # luz de cielo: sin ella la sombra de la torre queda negra
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    # Luz rasante de amanecer desde la izquierda (viaja hacia +X, baja)
    sol = bpy.data.lights.new('sol', 'SUN'); sol.energy = 6.0; sol.color = (1, .78, .55); sol.angle = math.radians(0.6)
    so = bpy.data.objects.new('sol', sol); bpy.context.scene.collection.objects.link(so)
    d = Vector((1.0, 0.25, -0.2)).normalized()
    so.rotation_euler = Vector((0, 0, -1)).rotation_difference(d).to_euler()
    tomas = {
        'lejana_30': (3.6, 30, 15, (0, 0, .25), 35),
        'media': (1.8, 22, -25, (0, 0, .15), 35),
        'cerca': None,
    }
    for nombre, cfg in tomas.items():
        if cfg is None:
            pos, tgt = Vector((-0.02, -0.92, 0.16)), Vector((0.30, 0.02, 0.16))  # fuera de las agujas: dentro de una la cámara queda negra
            lente = 35
        else:
            D, el, az, tgt, lente = cfg
            el, az = math.radians(el), math.radians(az)
            pos = Vector((D * math.cos(el) * math.sin(az), -D * math.cos(el) * math.cos(az), D * math.sin(el)))
            tgt = Vector(tgt)
        cd = bpy.data.cameras.new(nombre); cd.lens = lente
        co = bpy.data.objects.new(nombre, cd); bpy.context.scene.collection.objects.link(co)
        co.location = pos
        co.rotation_mode = 'QUATERNION'
        co.rotation_quaternion = (tgt - pos).to_track_quat('-Z', 'Y')
        sc.camera = co
        sc.render.filepath = os.path.join(WORK, f'{nombre}.png')
        bpy.ops.render.render(write_still=True)
        print('render', sc.render.filepath)


if __name__ == '__main__':
    os.makedirs(OUT_DIR, exist_ok=True); os.makedirs(WORK, exist_ok=True)
    rng = random.Random(163)
    disp = disposicion(rng)
    base_p, emi_p = textura(disp, rng)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    st = generar(disp, rng)
    construir_mallas(st, base_p, emi_p)
    exportar_y_verificar()
    if '--render' in sys.argv:
        renderizar()
