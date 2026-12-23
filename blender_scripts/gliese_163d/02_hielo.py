"""Formaciones de hielo: frentes de glaciar, cascada helada, icebergs, aguja y bloque de hielo.
Uso: python 02_hielo.py [nombre ...]   (sin argumentos genera todos)
Coordenadas glTF: frente hacia +z, base en y=0 (los glaciares bajan a y=-6 para hundirse en el terreno)."""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
from mathutils import Vector, noise
import bpy

def nieve_glaciar(p, n):
    """Nieve acumulada en superficies casi horizontales y en el techo nevado; las caras verticales quedan azules."""
    base = L.suave(.25, .8, n.y) * .9
    if p.y > 31: base = max(base, .9)
    return base * (.85 + .15 * noise.noise(Vector((p.x * .2, p.y * .2, p.z * .2))))

def forma_frente(o, seed, ancho=30.0, prof=25.0, alto=(-6.0, 36.0), amp=1.0, canal=0.0):
    """Remodela la caja en un frente de glaciar: planta en zigzag (entrantes y salientes de 4-10 m),
    techo ondulado con grietas y torres que baja hacia atrás, terrazas desfasadas, grietas profundas,
    cuevas azules al pie y laterales irregulares. canal>0 abre una hondonada central (cascada)."""
    rg = np.random.default_rng(seed)
    xs = np.linspace(-ancho, ancho, 9)
    zs = rg.choice([-1.0, 1.0], 9) * rg.uniform(4, 10, 9) * amp; zs[0] = zs[-1] = 0.0
    cuevas = [(rg.uniform(-.7, .7) * ancho, rg.uniform(4, 7)) for _ in range(3)]
    torres = [(rg.uniform(-.8, .8) * ancho, rg.uniform(3, 5)) for _ in range(4)]
    y0, y1 = alto
    for v in o.data.vertices:
        x, y, z = L.gltf_de(v.co).x, L.gltf_de(v.co).y, L.gltf_de(v.co).z
        w = (z + prof) / prof                                           # 0 atrás .. 1 frente
        vv = (y - y0) / (y1 - y0)                                       # 0 base .. 1 techo
        # frente: zigzag de planta + relieve + terrazas desfasadas + grietas + cuevas
        zf = np.interp(x, xs, zs) + 2.2 * amp * L.fractal(x * .06, y * .03, 0, seed, 2)
        f, _ = math.modf((y - y0 + 1.8 * L.fractal(x * .07, 0, 0, seed + 3, 2)) / (4.4 + seed * .25))
        zf += 1.0 * amp * (1 - f) ** 2 - .3 * (1 - f)
        g = L.ruido(x * .09, y * .025, 0, seed + 1)
        zf -= 5.0 * max(0.0, 1 - abs(g) / .08) ** 1.5 * L.suave(1.5, 8, y)
        for cx, cw in cuevas: zf -= 6.5 * L.suave(cw, cw * .4, abs(x - cx)) * L.suave(6, 0, y)
        if canal > 0: zf -= 6.5 * L.suave(canal + 1.5, canal - 1.0, abs(x)) * L.suave(-1, 4, y)
        nz = -prof + w * (zf + prof)
        # techo: ondulado, con grietas que bajan hacia atrás y torres sueltas hacia el frente
        H = 36 + 4.5 * amp * L.fractal(x * .06, 0, z * .09, seed + 4, 3) - 3.0 * (1 - w)
        H -= 2.2 * max(0.0, 1 - abs(L.ruido(x * .13, 0, z * .22, seed + 9)) / .07) ** 1.5
        for tx, th in torres: H += th * L.suave(2.8, .8, abs(x - tx)) * L.suave(.55, .95, w)
        H = min(max(H, 30.0), 42.0)
        ny = y0 + vv * (H - y0)
        nx = x * (1 + .04 * L.fractal(z * .1, y * .05, 0, seed + 7, 2))
        if canal > 0 and abs(x) < canal: pass
        v.co = L.ptg(nx, ny, nz)
    o.data.update()
    return cuevas

def nieve_muro(p, n):
    """Solo la tapa plana (y casi horizontal) lleva nieve; la pared queda de hielo azul."""
    return L.suave(.55, .9, n.y)

def unir_piezas(piezas):
    """Piezas de cuadriláteros (glTF) con la normal esperada hacia fuera -> lista de vértices y triángulos.
    Los vértices coincidentes se sueldan por coordenadas, así las piezas vecinas comparten arista."""
    V, F, indice = [], [], {}
    def vid(p):
        clave = tuple(round(c, 4) for c in p)
        if clave not in indice: indice[clave] = len(V); V.append(clave)
        return indice[clave]
    for quads, esperada in piezas:
        s = np.zeros(3)
        for q in quads: s += np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
        if np.dot(s, esperada) < 0: quads = [q[::-1] for q in quads]
        for q in quads:
            a, b, c, d = (vid(p) for p in q)
            F.append((a, b, c)); F.append((a, c, d))
    return V, F

def muro_glaciar(nombre, seed, tris=2600):
    """Pared de glaciar: 63 m de ancho (x), de y=-6 a unos 36 m, 25 m de fondo (z), frente hacia +z y origen en el centro del frente.
    Caras planas de fractura (celdas de Voronoi alargadas, cada una con su plano), entrantes y salientes, pie más
    adelantado que la cornisa, grietas que serpentean y una tapa de placas de nieve rotas junto al borde."""
    L.escena_nueva()
    rg = np.random.default_rng(seed)
    ANCHO, PROF, Y0, H = 63.0, 25.0, -6.0, 36.0
    NX, NY, NZ = 84, 25, 7
    ruido = lambda x, y, k: noise.noise(Vector((x, y, seed * 1.7 + k)))

    def celdas(n, ax, ay, salto, giro):
        """n placas de fractura: centro (en unidades de celda), salida en z e inclinación propia"""
        return dict(c=np.c_[rg.uniform(-.55, .55, n) * ANCHO / ax, rg.uniform(Y0, H, n) / ay], ax=ax, ay=ay,
                    z=rg.uniform(-salto, salto, n), gx=rg.uniform(-giro, giro, n), gy=rg.uniform(-giro, giro, n) * .5)
    GRANDES, CHICAS = celdas(26, 8.0, 17.0, 2.4, .55), celdas(120, 3.6, 7.0, .8, .45)
    def placas(C, x, y):
        q = np.array([x / C['ax'] + .14 * y / C['ay'], y / C['ay']])          # fracturas algo diagonales
        d = ((C['c'] - q) ** 2).sum(1); k = int(d.argmin())
        return C['z'][k] + (x - C['c'][k, 0] * C['ax']) * C['gx'][k] * .5 + (y - C['c'][k, 1] * C['ay']) * C['gy'][k] * .35
    GRIETAS = [(x + rg.uniform(-3, 3), rg.uniform(3.5, 7.0), rg.uniform(1.1, 2.4), rg.uniform(0, 50)) for x in (-22, -7, 9, 23)]

    def cornisa(x): return H - 1.6 * abs(ruido(x * .11, .3, 5)) * 2 - (1.5 if ruido(x * .33, 1.7, 6) > .12 else 0)
    def frente_z(x, y):
        q = (y - Y0) / (H - Y0)
        z = 5.0 * ruido(x * .055, y * .012, 1) + 7.0 * (1 - q) ** 1.6 - 2.0
        z += placas(GRANDES, x, y) + placas(CHICAS, x, y) + .35 * ruido(x * .9, y * .5, 3)
        for gx, hondo, ancho, f in GRIETAS:
            d = abs(x - gx - 2.6 * ruido(y * .09, f, 8))
            z -= hondo * max(0.0, 1 - d / (ancho * (.6 + .9 * q))) ** 1.3 * (.35 + .65 * q)
        if y < 3.5: z -= 2.6 * (1 - max(y, 0) / 3.5) * max(0.0, ruido(x * .16, 2.0, 4) + .1)   # socavones azules a ras de agua
        return max(-PROF + 6, min(z, 9.5))

    def pf(i, j):
        x = -ANCHO / 2 + ANCHO * i / NX; y = Y0 + (cornisa(x) - Y0) * j / NY
        if 0 < i < NX and 0 < j < NY: x += .28 * ruido(i * 1.3, j * 1.7, 9)
        return (x, y, frente_z(x, y))
    def tapa(i, k):
        a = pf(i, NY); t = (k / NZ) ** 1.5; z = a[2] + (-PROF - a[2]) * t
        # placas de nieve partidas cerca de la cornisa; al fondo enlaza con la meseta
        esc = 1.5 * max(0.0, 1 - t * 1.8) * (1 if ruido(a[0] * .17 + z * .10, z * .2, 11) > .03 else 0)
        return (a[0], a[1] + (H - a[1]) * L.suave(0, .7, t) - (esc if k else 0), z)
    def lado(i, j, k):   # los flancos también se fracturan: en las esquinas de la bahía quedan a la vista
        a = pf(i, j); z = a[2] + (-PROF - a[2]) * k / NZ; f = math.sin(math.pi * k / NZ) * (0 if j == NY else 1)
        return (a[0] - (1 if i else -1) * f * (2.0 + 1.1 * placas(GRANDES, z * 1.5 + 20, a[1]) + placas(CHICAS, z + 12, a[1])), a[1], z)

    piezas = [([[pf(i, j), pf(i + 1, j), pf(i + 1, j + 1), pf(i, j + 1)] for i in range(NX) for j in range(NY)], (0, 0, 1)),
              ([[tapa(i, k), tapa(i + 1, k), tapa(i + 1, k + 1), tapa(i, k + 1)] for i in range(NX) for k in range(NZ)], (0, 1, 0))]
    for i, sg in ((0, -1), (NX, 1)):
        piezas.append(([[lado(i, j, k), lado(i, j + 1, k), lado(i, j + 1, k + 1), lado(i, j, k + 1)] for j in range(NY) for k in range(NZ)], (sg, 0, 0)))
    V, F = unir_piezas(piezas)
    muro = L.malla_glTF(nombre, V, F, 'hielo')
    for p in muro.data.polygons: p.use_smooth = True
    muro.data.set_sharp_from_angle(angle=math.radians(24))   # aristas vivas de fractura
    partes = [muro]
    # bloques caídos al pie, medio hundidos
    for i in range(5):
        x = rg.uniform(-.8, .8) * ANCHO / 2; s = rg.uniform(2.0, 5.0); z = frente_z(x, 0.0) + rg.uniform(1.0, 4.0)
        b = L.primitiva('ico', 'hielo', pos=(x, s * .2 - .8, z), size=(s * 1.3, s * .8, s), sub=2)
        L.desplazar(b, lambda p, nn, s=s, i=i: L.fractal(p.x * .6, p.y * .6, p.z * .6, seed + i, 3) * .35 * s)
        L.decimar(b, 90); partes.append(b)
    L.construir(nombre, partes, {'hielo': .10}, tris, nieve=nieve_muro, ao_kw=dict(radio=11.0, rayos=36))
    return L.verificar(nombre)

def glaciar(nombre, seed):
    return muro_glaciar(nombre, seed)

def cascada():
    """Frente de 40 m con hondonada central de 10 m (x -5..5, por donde cae el agua) y carámbanos a los lados."""
    L.escena_nueva()
    b = L.primitiva('cube', 'hielo', pos=(0, 15, -7), size=(40, 42, 14))
    L.remallar(b, .4, 1)
    forma_frente(b, 13, ancho=20.0, prof=14.0, amp=.6, canal=5.0)
    L.desplazar(b, lambda p, n: (1 - L.suave(.6, .9, abs(n.y))) * (L.fractal(p.x * .3, p.y * .3, p.z * .3, 14, 3) * .6))
    L.suavizar(b, 1, .4)
    L.decimar(b, 11000)
    partes = [b]
    rg = np.random.default_rng(7)
    for i in range(96):
        lado = 1 if i % 2 else -1
        x = lado * rg.uniform(5.9, 19.5); z = -.8 - rg.uniform(0, 1.6)
        L_ = rg.uniform(1.8, 6.5); r = rg.uniform(.16, .45)
        c = L.primitiva('cone', 'hielo', pos=(0, 0, 0), r=r, h=L_, verts=6)      # girar en el origen, luego colocar
        c.rotation_euler = (math.pi, 0, 0); bpy.ops.object.transform_apply(rotation=True)
        c.location = L.ptg(x, 35.4 - L_ / 2, z); bpy.ops.object.transform_apply(location=True)
        partes.append(c)
    L.construir('cascada_hielo', partes, {'hielo': .10}, 16000, nieve=nieve_glaciar, ao_kw=dict(radio=6.0, rayos=30))
    return L.verificar('cascada_hielo')

def iceberg(nombre, ancho, seed, tris=1100):
    """Témpano tallado por planos de fractura: cumbre ladeada con nieve, caras lisas de aristas vivas y pie sumergido (y de -5 a unos 6 m)."""
    L.escena_nueva()
    rg = np.random.default_rng(seed)
    b = L.primitiva('ico', 'hielo', pos=(0, 0, 0), size=(ancho, 12.5, ancho * .8), sub=5)
    cortes = []
    for _ in range(26):
        n = rg.normal(size=3); n[1] = n[1] * .22; n /= np.linalg.norm(n); cortes.append((n, rg.uniform(.45, .9)))
    cumbre = np.array([rg.uniform(-.4, .4), 1.0, rg.uniform(-.3, .3)]); cumbre /= np.linalg.norm(cumbre); cortes.append((cumbre * np.array([.35, 1, .35]) / np.linalg.norm(cumbre * np.array([.35, 1, .35])), .34))
    esc = np.array([ancho / 2, 6.25, ancho * .4])
    for v in b.data.vertices:
        g = L.gltf_de(v.co); q = np.array([g.x, g.y, g.z]) / esc
        for n, d in cortes:
            e = q @ n - d
            if e > 0: q = q - n * e
        q = q * esc; q = q + .22 * np.array([noise.noise(Vector((q[1] * .5, q[2] * .5, seed))), noise.noise(Vector((q[0] * .5, q[2] * .5, seed + 4))), 0])
        v.co = L.ptg(q[0], q[1] + .6, q[2])
    for p in b.data.polygons: p.use_smooth = True
    b.name = nombre
    L.decimar(b, tris); b.data.set_sharp_from_angle(angle=math.radians(16))
    L.construir(nombre, [b], {'hielo': .12}, tris, nieve=nieve_muro, ao_kw=dict(radio=5.0, rayos=24))
    return L.verificar(nombre)

def cristales(nombre, tris_objetivo, seed):
    """Agujas de hielo azul: racimo de prismas hexagonales con punta piramidal (aguja y bloque se generan por separado)."""
    rg = np.random.default_rng(seed)
    V, F = [], []
    def prisma(cx, cz, r, h, tilt, rot):
        base = len(V)
        for k in range(6):
            a = rot + k * math.pi / 3
            V.append((cx + r * math.cos(a), 0, cz + r * math.sin(a)))
        for k in range(6):
            a = rot + k * math.pi / 3
            V.append((cx + r * .92 * math.cos(a), h, cz + r * .92 * math.sin(a)))
        tip = len(V); V.append((cx + tilt, h + r * 2.4, cz)); bot = len(V); V.append((cx, -.05, cz))
        for k in range(6):
            a, b2 = base + k, base + (k + 1) % 6; c, d = base + 6 + k, base + 6 + (k + 1) % 6
            F.append((a, b2, d, c)); F.append((c, d, tip))
            F.append((b2, a, bot))
    for i in range(9):
        cx, cz = rg.uniform(-1.6, 1.6), rg.uniform(-1.6, 1.6)
        prisma(cx, cz, rg.uniform(.18, .34), rg.uniform(1.6, 4.8), rg.uniform(-.25, .25), rg.uniform(0, 1))
    L.escena_nueva()
    o = L.malla_glTF(nombre, V, [list(f) for f in F], 'hielo')
    # el mesh se construye en glTF: y es altura; la base de cada cristal queda en y=0
    L.construir(nombre, [o], {'hielo': .10}, tris_objetivo, ao_kw=dict(radio=2.0, rayos=24))
    return L.verificar(nombre)

def bloque(nombre, seed):
    L.escena_nueva()
    b = L.primitiva('cube', 'hielo', pos=(0, 1.1, 0), size=(3.0, 2.2, 2.2))
    L.remallar(b, .07, 2)
    L.desplazar(b, lambda p, n: L.fractal(p.x * 1.2, p.y * 1.2, p.z * 1.2, seed, 4) * .16 + (.05 if p.y > 1.8 else 0))
    L.decimar(b, 2300)
    L.centrar_base(b)
    L.construir(nombre, [b], {'hielo': .10}, 2400, nieve=lambda p, n: L.suave(.5, .9, n.y), ao_kw=dict(radio=1.5, rayos=24))
    return L.verificar(nombre)

def mitad(nombre, origen):
    """Decima a la mitad un GLB ya existente (silueta y grietas por colapso de aristas de menor error).
    origen: carpeta con la version previa (no reutilizar la salida: la decimacion se aplicaria dos veces).
    Conserva COLOR_0, UV y nombres de material/nodo; las normales se recalculan suaves al exportar."""
    ruta = f'{origen}/{nombre}.glb'
    L.escena_nueva()
    bpy.ops.import_scene.gltf(filepath=ruta)
    o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
    antes = L.tris_de(o)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('dc', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = 0.5
    bpy.ops.object.modifier_apply(modifier='dc')
    # las normales custom del GLB original quedan desfasadas tras colapsar: se descartan y se recalculan
    for at in ('custom_normal', 'sharp_edge'):
        if at in o.data.attributes: o.data.attributes.remove(o.data.attributes[at])
    for p in o.data.polygons: p.use_smooth = True
    o.data.update()
    print(f'MITAD {nombre}: {antes} -> {L.tris_de(o)} tris')
    L.exportar(nombre, [o])
    return L.verificar(nombre)

if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[1] == '--mitad':   # --mitad <carpeta_previa> <nombre> ...
        for n in sys.argv[3:]: mitad(n, sys.argv[2])
        sys.exit(0)
    orden = sys.argv[1:] or ['glaciar_a', 'glaciar_b', 'cascada_hielo', 'iceberg_a', 'iceberg_b', 'aguja_hielo', 'bloque_hielo']
    for n in orden:
        if n == 'glaciar_a': glaciar(n, 2)
        elif n == 'glaciar_b': glaciar(n, 9)
        elif n == 'cascada_hielo': cascada()
        elif n == 'iceberg_a': iceberg(n, 24.0, 5, 1400)
        elif n == 'iceberg_b': iceberg(n, 19.0, 12, 1200)
        elif n == 'aguja_hielo': cristales(n, 2400, 4)
        elif n == 'bloque_hielo': bloque(n, 6)
