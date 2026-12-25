"""Efectos volumétricos para el juego: densidad OpenVDB horneada en Cycles a un atlas de celdas.
Uso: python generar.py <efecto> <carpeta_salida> [muestras]   (efectos: ver EFECTOS)
En bucle (32 fotogramas): bruma, nieve, vapor, estela. Variantes estáticas (6 cúmulos): cumulo."""
import bpy, sys, os, math, tempfile, glob, time
import numpy as np
from PIL import Image
from mathutils import Vector
sys.path[:0] = glob.glob(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(bpy.__file__)))), 'python/lib/python*/site-packages'))
import openvdb as vdb  # viene dentro de Blender

def paso(a, b, x):  # 0 en a, 1 en b, transición suave (smoothstep; también vale con b < a)
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def valor(g, c):  # ruido de valor periódico: la celosía g da la vuelta con módulo; c = coordenadas en celdas
    P = g.shape; i = [np.floor(x) for x in c]; s = [paso(0, 1, x - k) for x, k in zip(c, i)]; plano = g.ravel(); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for z in (0, 1):
                ix, iy, iz = [(k + d).astype(np.int64) % n for k, d, n in zip(i, (a, b, z), P)]
                w = (s[0] if a else 1 - s[0]) * (s[1] if b else 1 - s[1]) * (s[2] if z else 1 - s[2])
                o = o + plano[(ix * P[1] + iy) * P[2] + iz] * w
    return o

def alto_caja(celda):  # altura del cartel en unidades de ancho 2: 2*alto/ancho (4:3 -> 1.5)
    return 2 * celda[1] / celda[0]

def caja_uvw(rejilla):  # centros de celda normalizados (0..1) en X, Y y Z
    NX, NY, NZ = rejilla
    return np.broadcast_arrays((np.arange(NX) + .5)[:, None, None] / NX, (np.arange(NY) + .5)[None, :, None] / NY, (np.arange(NZ) + .5)[None, None, :] / NZ)

def desplazar(c, fase, n, P, eje):  # al completar el bucle la celosía sube n periodos enteros en su eje
    c = list(c); c[eje] = c[eje] - fase * n * P[eje]; return c

def fbm(u, v, w, fase, octavas, lat_oct, deforma=(), lat_def=()):
    """FBM periódico con deformación de dominio. octavas/deforma: (fx, fy, fz, P, n, amplitud, eje); P = forma de la celosía."""
    dx = dy = dz = 0
    for (fx, fy, fz, P, n, a, eje), (lx, ly, lz) in zip(deforma, lat_def):
        c = desplazar([u * fx, v * fy, w * fz], fase, n, P, eje)
        dx = dx + a * (2 * valor(lx, c) - 1); dy = dy + a * (2 * valor(ly, c) - 1); dz = dz + a * (2 * valor(lz, c) - 1)
    F = 0; S = 0
    for (fx, fy, fz, P, n, a, eje), L in zip(octavas, lat_oct):
        F = F + a * valor(L, desplazar([(u + dx) * fx, (v + dy) * fy, (w + dz) * fz], fase, n, P, eje)); S += a
    return F / S  # aprox 0..1

# ---- Bruma (cascada): octavas y deformación con la semilla original; no cambiar sin regenerar el atlas
BRUMA = {'octavas': [(3, 2, 3, (3, 2, 3), 1, .5, 2), (6, 4, 6, (6, 4, 6), 1, .3, 2), (12, 8, 12, (12, 8, 6), 2, .6, 2),
                     (24, 12, 24, (24, 12, 8), 2, .45, 2), (48, 24, 40, (48, 24, 8), 2, .35, 2)],
         'deforma': [(2, 2, 2, (2, 2, 2), 1, .16, 2), (4, 4, 4, (4, 4, 4), 2, .10, 2), (6, 6, 6, (6, 6, 6), 3, .05, 2)]}
RG = np.random.default_rng(20260)  # semilla fija: el efecto sale igual en cada ejecución
LAT_BRUMA_OCT = [RG.random(o[3]) for o in BRUMA['octavas']]
LAT_BRUMA_DEF = [[RG.random(d[3]) for _ in range(3)] for d in BRUMA['deforma']]
LAT_BASE = RG.random((6, 2, 2))  # altura de la base modulada en X; periodo 2 en la fase
LAT_ANCHO = [RG.random((6, 2, 2)), RG.random((6, 2, 2))]  # ancho de cada lateral por altura; periodo 2 en la fase

def densidad_bruma(fase, rejilla, celda=None):  # fase en [0, 1); la caja es X -1..1, Y -.5..5, Z 0..1.5
    u, v, w = caja_uvw(rejilla)
    F = fbm(u, v, w, fase, BRUMA['octavas'], LAT_BRUMA_OCT, BRUMA['deforma'], LAT_BRUMA_DEF)
    Fn = np.clip((F - .30) / .40, 0, 1)  # FBM normalizado; el umbral de este ruido pone el borde
    X, Y, h = 2 * u - 1, v - .5, w
    ancho = [.34 * (1 + .25 * (2 * valor(L, (h * 6, v * 2, np.full(u.shape, 2 * fase))) - 1)) for L in LAT_ANCHO]  # cada lateral irregular
    gx = np.exp(-(X / np.where(X < 0, ancho[0], ancho[1])) ** 2)  # campana en X, sin paredes
    hz = np.where(h < .18, 1.0, np.exp(-(h - .18) / .16))  # máximo al 15-20 % de la altura, caída exponencial hacia arriba
    thr = .20 + .32 * h  # más arriba solo sobreviven los penachos más densos: se deshacen
    pres = paso(thr, thr + .30, Fn)
    dm = np.exp(-(Y / .24) ** 2)  # grosor de la bruma en profundidad
    nb = valor(LAT_BASE, (u * 6, v * 2, np.full(u.shape, 2 * fase)))  # altura de la base modulada por ruido en X
    fb = paso(0, .15 * (.5 + .6 * nb), h) ** 2  # base: desvanece en el 15 % inferior, altura variable
    env = paso(.88, .78, np.abs(X)) * paso(.94, .78, h)  # cero antes de los bordes laterales y superior (6 %)
    return (pres * gx * hz * dm * fb * env).astype('f')

# ---- Campos auxiliares: billow y ruido fino 3D, ejes de celda, recortes y bocanadas
def billow(x, y, z, oct_lats):  # abs(2n-1) en octavas; x, y, z en unidades de caja
    x, y, z = np.broadcast_arrays(x, y, z); B = 0; S = 0
    for f, a, L in oct_lats:
        B = B + a * np.abs(2 * valor(L, (x * f, y * f, z * f)) - 1); S += a
    return B / S

def ruido_fino(x, y, z, oct_lats):  # fbm de valor en octavas finas, en [0, 1]
    x, y, z = np.broadcast_arrays(x, y, z); F = 0; S = 0
    for f, a, L in oct_lats:
        F = F + a * valor(L, (x * f, y * f, z * f)); S += a
    return F / S

def cielo(seed, octavas):  # celosías fijas por efecto: [(frecuencia, amplitud, celosía)]
    r = np.random.default_rng(seed)
    return [(f, a, r.random((f, f, f))) for f, a in octavas]

def ejes(rejilla, H):  # centros de celda en unidades de caja (X -1..1, Y -.5..5, Z 0..H)
    NX, NY, NZ = rejilla
    return (2 * (np.arange(NX) + .5) / NX - 1, (np.arange(NY) + .5) / NY - .5, (np.arange(NZ) + .5) / NZ * H)

def rango(eje, c, m):  # celdas del eje dentro de c ± m, como slice
    i = np.where(np.abs(eje - c) <= m)[0]
    return slice(i[0], i[-1] + 1) if i.size else slice(0, 0)

# ---- Cúmulo estático: coliflor 3D de 9-12 madres en fila base solapada, hijas y nietas. 6 variantes.
CUMULO_PILARES = [  # (altura de la base, pilares (centro x, semiancho, cima z))
    (.10, [(-.25, .22, 0.516), (.22, .22, 0.596)]),  # estándar
    (.08, [(-.30, .20, 0.292), (.08, .25, 0.340), (.36, .15, 0.276)]),  # ancha y baja
    (.10, [(-.25, .15, 0.220), (0, .18, .612), (.25, .15, 0.220)]),  # torre con base ancha
    (.10, [(-.30, .12, 0.596), (0, .14, .404), (.30, .12, 0.580)]),  # dos cimas, valle a 2/3 de la altura
    (.10, [(-.38, .12, 0.324), (-.15, .14, 0.420), (.14, .14, 0.500), (.40, .10, 0.380)]),  # alargada asimétrica, base horizontal
    (.10, [(-.12, .08, 0.260), (.10, .08, 0.324)]),  # pequeña deshilachada
]
CUM_BILL = cielo(5, [(5, 1.), (10, .5)])  # relieve grande (amplitud 0.08)
CUM_FINO = cielo(9, [(20, 1.), (40, .5), (80, .25)])  # relieve fino (amplitud 0.03)
CUM_EROS = cielo(13, [(10, 1.), (20, .5), (40, .25), (80, .125)])  # erosión del contorno: jirones y huecos
LAT_ZB = np.random.default_rng(3).random((4, 4, 1))  # ondulación suave de la base
LIM_X, LIM_Z = .70, .72  # ninguna esfera (con su radio) sale de aquí: el envolvente no corta nada

def madres_cumulo(zb, pilares, seed):  # fila base: centros cada 0.55 r (solapados); cimas de bultos por encima
    rng = np.random.default_rng(seed); out = []
    for xc, hw, cima in pilares:
        x = xc - hw
        while x <= xc + hw + 1e-9:
            r = rng.uniform(.12, .20); out.append((x, rng.uniform(-.10, .10), zb + .75 * r, r)); x += .55 * r
        n = max(1, int((cima - zb) / .16))
        for k in range(1, n + 1):
            r = rng.uniform(.14, .20); z = zb + (cima - zb) * k / (n + 1)
            out.append((xc + hw * rng.uniform(-.5, .5), rng.uniform(-.10, .10), z, r))
    return out

def esferas_coliflor(madres, seed):  # hijas (10-14) sobre la superficie de cada madre, nietas (5-6) sobre cada hija; solo arriba y a los lados
    rng = np.random.default_rng(seed); esf = []
    def direccion():
        while True:
            d = rng.normal(size=3); d /= np.linalg.norm(d)
            if d[2] >= -.1: return d
    def dentro(x, y, z, r): return abs(x) + r <= LIM_X and z + r <= LIM_Z
    for px, py, pz, pr in madres:
        esf.append((px, py, pz, pr))
        for _ in range(rng.integers(10, 15)):
            d = direccion(); rc = pr * rng.uniform(.35, .55); c = (px + d[0] * pr * .8, py + d[1] * pr * .8, pz + d[2] * pr * .8)
            if dentro(*c, rc): esf.append((*c, rc))
            for _ in range(rng.integers(5, 7)):
                e = direccion(); rn = rc * rng.uniform(.35, .55); q = (c[0] + e[0] * rc * .8, c[1] + e[1] * rc * .8, c[2] + e[2] * rc * .8)
                if dentro(*q, rn): esf.append((*q, rn))
    return esf

def densidad_cumulo(vi, rejilla, celda):
    H = alto_caja(celda); X1, Y1, Z1 = ejes(rejilla, H); X, Y, Z = np.meshgrid(X1, Y1, Z1, indexing='ij')
    zb, pilares = CUMULO_PILARES[vi]
    zb_eff = zb + .02 * (2 * valor(LAT_ZB, ((X + 1) / 2 * 4, (Y + .5) * 4, np.zeros(X.shape))) - 1) + .05 * (2 * billow(X, Y, 0 * Z, CUM_BILL) - 1)  # base ondulada y deshilachada
    Zc = np.where(Z < zb_eff, zb_eff + (Z - zb_eff) * 4, Z)  # base plana: por debajo de zb la z se comprime x4 y el corte es seco
    S = np.full(X.shape, 9.)
    for cx, cy, cz, r in esferas_coliflor(madres_cumulo(zb, pilares, 100 + vi), 200 + vi):
        sx = rango(X1, cx, r + .02); sy = rango(Y1, cy, r + .02)
        if sx.stop <= sx.start or sy.stop <= sy.start: continue
        val = np.sqrt((X1[sx][:, None, None] - cx) ** 2 + (Y1[sy][None, :, None] - cy) ** 2 + (Zc[sx, sy, :] - cz) ** 2) - r
        S[sx, sy, :] = np.minimum(S[sx, sy, :], val)
    d = S + .08 * (2 * billow(X, Y, Z, CUM_BILL) - 1) + .03 * (2 * billow(X, Y, Z, CUM_FINO) - 1)  # relieve a dos escalas
    nucleo = np.clip(paso(0, -.10, d) - .8 * (1 - paso(0, -.16, d)) * billow(X, Y, Z, CUM_EROS), 0, 1)  # franja de borde erosionada
    rng = np.random.default_rng(300 + vi)
    for _ in range(5):  # jirones sueltos, poco densos, alrededor de la nube
        jx, jy, jz, jr = rng.uniform(-.6, .6), rng.uniform(-.1, .1), rng.uniform(.2, .6), rng.uniform(.03, .05)
        sd = np.sqrt((X - jx) ** 2 + (Y - jy) ** 2 + (Z - jz) ** 2) - jr
        nucleo = np.maximum(nucleo, .35 * paso(.01, -.03, sd))
    env = paso(.80, .76, np.abs(X)) * paso(.80, .76, Z / H)  # seguro: no debe quitar nada
    q = nucleo.sum(); assert q > 0 and (nucleo * (1 - env)).sum() / q < .005, 'el envolvente corta el cúmulo'
    return (nucleo * env).astype('f')

def acumular_bocanadas(dens, ej, bocanadas, lat_bill, lat_fino, estira=1., duro=(.35, .75)):  # bocanada = (cx, cy, cz, rx, ry, rz, cizalla, opacidad, edad)
    X1, Y1, Z1 = ej
    for cx, cy, cz, rx, ry, rz, sh, op, a in bocanadas:
        sx = rango(X1, cx, rx * 2 + abs(sh) * rz * 2); sy = rango(Y1, cy, ry * 2); sz = rango(Z1, cz, rz * 2)
        if sx.stop <= sx.start or sy.stop <= sy.start or sz.stop <= sz.start or op <= 0: continue
        dx = X1[sx][:, None, None] - cx - sh * (Z1[sz][None, None, :] - cz); dy = Y1[sy][None, :, None] - cy; dz = Z1[sz][None, None, :] - cz
        lx, ly, lz = dx / rx + .7 * a, dy / ry, dz / rz
        q = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2) + .35 * (2 * billow(lx, ly, lz, lat_bill) - 1)  # borde que viaja con la bocanada
        dens[sx, sy, sz] += op * paso(1., .55, q) * paso(duro[0], duro[1], ruido_fino(lx / estira, ly, lz, lat_fino))  # agujeros; estira alarga el ruido en X  # agujeros: no se funden en masa
BOC_BILL = cielo(21, [(3, 1.), (6, .5), (12, .25)]); BOC_FINO = cielo(23, [(4, 1.), (8, .5), (16, .25)])

def densidad_nieve(fase, rejilla, celda):  # vetas de viento: bocanadas 6:1 en X, inclinadas hacia +X, con cola a sotavento
    H = alto_caja(celda); ej = ejes(rejilla, H); X1, Y1, Z1 = ej
    rng = np.random.default_rng(31); bocs = []
    for _ in range(60):
        o, yj, zj, r, jit = rng.random(), rng.uniform(-.25, .25), rng.random(), .04 + .05 * rng.random(), .03 * rng.standard_normal()
        a = (fase + o) % 1
        cx, cz, op = -.72 + 1.20 * a + jit, min(.55, -.12 * np.log(1 - .999 * zj)), .3 * np.sin(np.pi * a) ** 1.5
        bocs.append((cx, yj, cz, 6 * r, r, .8 * r, .5, op, a))
        bocs.append((cx + 3 * r, yj, cz, 12 * r, .4 * r, .3 * r, .5, .4 * op, a))  # cola fina
    dens = np.zeros(rejilla)
    acumular_bocanadas(dens, ej, bocs, BOC_BILL, BOC_FINO, estira=5., duro=(.45, .7))
    env = paso(.92, .86, np.abs(X1))[:, None, None] * paso(0, .16, Z1)[None, None, :] ** 3  # seguro: borde lateral y suelo
    return (dens * env).astype('f')

def densidad_estela(fase, rejilla, celda):  # 90 bocanadas que salen de las dos alas (frenadas, se deshacen hacia fuera) más 30 centrales casi quietas
    H = alto_caja(celda); ej = ejes(rejilla, H); X1, Y1, Z1 = ej
    rng = np.random.default_rng(41); bocs = []
    for i in range(90):
        o, yj, xj, zj = rng.random(), rng.uniform(-1, 1), .01 * rng.standard_normal(), rng.random()
        a = (fase + o) % 1; s = 1 if i % 2 == 0 else -1
        r = .06 + .16 * a
        bocs.append((s * .62 * a ** .7 + xj, .15 * yj * a, .10 + .25 * a * a + .01 * zj, r, .8 * r, .6 * r, 0, .25 * (1 - a) ** 1.5 * paso(0, .08, a), a))
    for _ in range(30):  # relleno central casi quieto: une las dos alas por el centro
        o = rng.random(); a = (fase + o) % 1
        bocs.append((rng.uniform(-.16, .16), .05 * rng.uniform(-1, 1), .12 + .06 * a, .10 + .05 * a, .8 * (.10 + .05 * a), .6 * (.10 + .05 * a), 0, .25 * np.sin(np.pi * a), a))
    dens = np.zeros(rejilla)
    acumular_bocanadas(dens, ej, bocs, BOC_BILL, BOC_FINO)
    env = paso(.92, .86, np.abs(X1))[:, None, None] * paso(0, .07, Z1)[None, None, :] ** 3
    return (dens * env).astype('f')

def densidad_vapor(fase, rejilla, celda):  # haz que nace a la izquierda y se dobla con el viento hacia +X, con serpenteo
    H = alto_caja(celda); ej = ejes(rejilla, H); X1, Y1, Z1 = ej
    rng = np.random.default_rng(51); bocs = []
    for i in range(55):  # edades por estratos: penacho continuo desde la base
        o, yj, amp = (i + rng.random()) / 55, rng.uniform(-1, 1), .85 + .3 * rng.random()
        a = (fase + o) % 1
        cx = -.3 + .45 * a ** 1.6 + .10 * a * np.sin(2 * np.pi * (1.5 * a - fase))
        r = (.06 + .28 * a) * amp
        bocs.append((cx, .04 * yj * a, .15 + .8 * H * a, r, r, 1.1 * r, 0, .3 * amp * (1 - a) ** 1.2 * paso(0, .05, a), a))
    dens = np.zeros(rejilla)
    acumular_bocanadas(dens, ej, bocs, BOC_BILL, BOC_FINO)
    env = paso(.85, .75, np.abs(X1))[:, None, None] * paso(0, .10, Z1 / H)[None, None, :] ** 3 * paso(.96, .90, Z1 / H)[None, None, :]
    return (dens * env).astype('f')

EFECTOS = {
    'bruma': {'densidad': densidad_bruma, 'celda': (256, 192), 'columnas': 8, 'filas': 4, 'rejilla': (112, 56, 84),
              'densidad_material': 20.0, 'muestras': 64, 'energia': 3.0},
    'cumulo': {'densidad': densidad_cumulo, 'celda': (512, 256), 'columnas': 3, 'filas': 2, 'rejilla': (256, 128, 128), 'variantes': True,
               'densidad_material': 18.0, 'color': (.93, .94, .96), 'muestras': 64, 'energia': 3.0},
    'nieve': {'densidad': densidad_nieve, 'celda': (256, 128), 'columnas': 8, 'filas': 4, 'rejilla': (192, 96, 96),
              'densidad_material': 3.0, 'muestras': 64, 'energia': 3.0},
    'vapor': {'densidad': densidad_vapor, 'celda': (128, 256), 'columnas': 8, 'filas': 4, 'rejilla': (64, 32, 160),
              'densidad_material': 6.0, 'muestras': 64, 'energia': 3.0},
    'estela': {'densidad': densidad_estela, 'celda': (256, 128), 'columnas': 8, 'filas': 4, 'rejilla': (192, 96, 96),
               'densidad_material': 3.0, 'muestras': 64, 'energia': 3.0},
}

def escribir_vdb(dens, rejilla, ruta, celda):
    NX, NY, NZ = rejilla; H = alto_caja(celda); vx, vy, vz = 2 / NX, 1 / NY, H / NZ
    g = vdb.FloatGrid(); g.copyFromArray(dens); g.name = 'density'; g.gridClass = vdb.GridClass.FOG_VOLUME
    g.transform = vdb.createLinearTransform([[vx, 0, 0, 0], [0, vy, 0, 0], [0, 0, vz, 0], [-1 + vx / 2, -.5 + vy / 2, vz / 2, 1]])
    vdb.write(ruta, g)

def preparar(E, muestras, nombre):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = muestras; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.volume_bounces = 4; c.max_bounces = 6; c.volume_step_rate = 1.0
    sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = E['celda']; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
    im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '32'; im.color_mode = 'RGBA'; im.exr_codec = 'ZIP'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = 2.0; cam.location = (0, -5, alto_caja(E['celda']) / 2); cam.rotation_euler = (math.radians(90), 0, 0)
    m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); s = nt.nodes.new('ShaderNodeVolumePrincipled')
    s.inputs['Density'].default_value = E['densidad_material']; s.inputs['Anisotropy'].default_value = .2; s.inputs['Color'].default_value = (*E.get('color', (1, 1, 1)), 1)
    nt.links.new(s.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs['Volume'])
    # Soles puros; la dirección es hacia donde viaja la luz. Lote A: desde +X, +Z y -Y. Lote B: desde -X, -Z y +Y.
    luces = {'A': [], 'B': []}
    for lote, color, d in [('A', (1, 0, 0), (-1, 0, 0)), ('A', (0, 1, 0), (0, 0, -1)), ('A', (0, 0, 1), (0, 1, 0)),
                           ('B', (1, 0, 0), (1, 0, 0)), ('B', (0, 1, 0), (0, 0, 1)), ('B', (0, 0, 1), (0, -1, 0))]:
        L = bpy.data.lights.new(f'sol{lote}{len(luces[lote])}', 'SUN'); L.color = color; L.angle = .02; L.energy = 0
        o = bpy.data.objects.new(L.name, L); sc.collection.objects.link(o)
        o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
        assert (o.rotation_euler.to_matrix() @ Vector((0, 0, -1)) - Vector(d)).length < 1e-4, 'sol mal orientado'
        luces[lote].append(o)
    return sc, m, luces

def leer_exr(ruta):  # devuelve (alto, ancho, 4) premultiplicado, con la fila 0 arriba
    im = bpy.data.images.load(ruta); w, h = im.size; buf = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(buf); bpy.data.images.remove(im)
    return buf.reshape(h, w, 4)[::-1].copy()

def atlas(frames, E, canales):
    CW, CH = E['celda']; cols = E['columnas']; filas = E['filas']; out = np.zeros((filas * CH, cols * CW, canales), 'f')
    for f, x in enumerate(frames):
        r, k = divmod(f, cols); out[r * CH:(r + 1) * CH, k * CW:(k + 1) * CW] = x
    return out

def main():
    nombre, OUT = sys.argv[1], sys.argv[2]; E = EFECTOS[nombre]
    MU = int(sys.argv[3]) if len(sys.argv) > 3 else E['muestras']
    TMP = tempfile.mkdtemp(); NF = E['columnas'] * E['filas']; CW, CH = E['celda']; var = E.get('variantes', False)
    sc, mat, luces = preparar(E, MU, nombre); A, B = [], []
    for f in range(NF):
        t0 = time.time(); ruta = f'{TMP}/d{f:02d}.vdb'
        arg = f if var else f / NF  # variantes: índice; bucle: fase
        escribir_vdb(E['densidad'](arg, E['rejilla'], E['celda']), E['rejilla'], ruta, E['celda'])
        vol = bpy.data.volumes.new(f'd{f:02d}'); vol.filepath = ruta; vol.materials.append(mat)
        o = bpy.data.objects.new(vol.name, vol); sc.collection.objects.link(o)
        for lote, lista in (('A', A), ('B', B)):
            for L in luces['A'] + luces['B']:
                L.data.energy = E['energia'] if L.name.startswith('sol' + lote) else 0
            sc.render.filepath = f'{TMP}/{lote}{f:02d}.exr'; bpy.ops.render.render(write_still=True)
            lista.append(leer_exr(sc.render.filepath))
        bpy.data.objects.remove(o); bpy.data.volumes.remove(vol)
        print(f'FOTOGRAMA {f} {time.time() - t0:.1f}s', flush=True)
    Ar, Br = np.stack(A), np.stack(B)
    P = np.percentile(np.concatenate([Ar[..., :3].ravel(), Br[..., :3].ravel()]), 99.8)  # un factor para todo el efecto
    print('percentil 99.8 =', P, 'max rgb-alfa A =', float((Ar[..., :3] - Ar[..., 3:]).max()), flush=True)
    enc = lambda x: np.round(np.sqrt(np.clip(x / P, 0, 1)) * 255).astype('u1')
    alfa = np.round(np.clip(Ar[..., 3], 0, 1) * 255).astype('u1')
    rgba_a = np.concatenate([enc(Ar[..., :3]), alfa[..., None]], axis=-1); rgb_b = enc(Br[..., :3])
    rgba_a = atlas([x for x in rgba_a], E, 4).astype('u1'); rgb_b = atlas([x for x in rgb_b], E, 3).astype('u1')
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(rgba_a, 'RGBA').save(f'{OUT}/{nombre}_a.webp', quality=86, method=6, exact=True, alpha_quality=60)  # alfa lineal: 60 basta y pesa menos
    Image.fromarray(rgb_b, 'RGB').save(f'{OUT}/{nombre}_b.webp', quality=86, method=6, exact=True)
    # Autocomprobación sobre los ficheros ya escritos
    al = np.asarray(Image.open(f'{OUT}/{nombre}_a.webp').convert('RGBA'))[..., 3].astype('f') / 255
    cel = [al[(f // E['columnas']) * CH:(f // E['columnas'] + 1) * CH, (f % E['columnas']) * CW:(f % E['columnas'] + 1) * CW] for f in range(NF)]
    borde = max(max(c[0].max(), c[-1].max(), c[:, 0].max(), c[:, -1].max()) for c in cel)
    print(f'ASSERT borde: alfa maxima en el borde de celda={borde:.5f}')
    lados = max(max(c[:, :int(CW * .08)].mean(), c[:, CW - int(CW * .08):].mean(), c[:int(CH * .08)].mean()) for c in cel)
    print(f'ASSERT franjas 8 %: alfa media maxima en laterales y arriba={lados:.5f}')
    assert borde < .02, 'la densidad no llega a cero en el borde'
    assert lados < .03, 'los laterales o la parte superior no mueren antes del recorte'
    if not var:
        cons = np.mean([np.abs(cel[i + 1] - cel[i]).mean() for i in range(NF - 1)]); cierre = np.abs(cel[NF - 1] - cel[0]).mean()
        print(f'ASSERT bucle: dif31-0={cierre:.5f} consecutivos={cons:.5f} ratio={cierre / cons:.3f}')
        assert cierre <= 1.5 * cons, 'el bucle da un salto'

if __name__ == '__main__':
    main()
