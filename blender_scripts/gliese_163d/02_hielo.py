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

def muro_glaciar(nombre, seed, tris=2600, grueso=1.0):
    """Pared de glaciar: 63 m de ancho (x), de y=-6 a unos 36 m, 25 m de fondo (z), frente hacia +z y origen en el centro del frente.
    Contrafuertes tallados: cada uno es la intersección de planos (caras lisas, aristas vivas) y la pared es la unión de
    todos, con grietas hondas entre ellos, repisas nevadas a media altura y cornisa de nieve que vuela un poco. grueso > 1: bloques más anchos, para las piezas que el juego estrecha en las curvas."""
    L.escena_nueva()
    rg = np.random.default_rng(seed)
    ANCHO, PROF, Y0, H = 63.0, 25.0, -6.0, 36.0
    NX, NY, NZ = 150, 44, 6
    ruido = lambda x, y, k: noise.noise(Vector((x, y, seed * 1.7 + k)))
    BLOQUES = []
    def bloque(cx, w, sale, alto, caras):
        """planos (a, b, c): z = a*x + b*y + c; el bloque es el mínimo de todos"""
        out = [(a, 0.0, -9.0 - a * x0) for a, x0 in ((rg.uniform(1.6, 3.6), cx - w), (-rg.uniform(1.6, 3.6), cx + w))]   # flancos: arrancan en z=-9 en cada borde
        for _ in range(caras):                                                      # frente: varias caras con giro e inclinación propios
            gx, gy, px, py = rg.uniform(-.55, .55), rg.uniform(-.30, .02), cx + rg.uniform(-.6, .6) * w, rg.uniform(4, 32)
            out.append((gx, gy, sale - gx * px - gy * py + rg.uniform(0, 1.2)))
        out.append((0.0, -.10, sale + 1.8))
        if alto < H: out.append((rg.uniform(-.3, .3), -2.6, 0.0)); a, b, _ = out[-1]; out[-1] = (a, b, sale - b * alto - a * cx)   # repisa
        BLOQUES.append(np.array(out))
    x = -ANCHO / 2 - 2
    while x < ANCHO / 2 + 2:                                                        # contrafuertes grandes, a toda altura
        w = rg.uniform(5.5, 11.0) * grueso; bloque(x + w, w * 1.18, rg.uniform(-3.5, 5.5), 99, int(rg.integers(3, 6))); x += 2 * w * .86
    for _ in range(int(11 / grueso)):                                                             # adosados bajos: repisas y desprendimientos
        bloque(rg.uniform(-.5, .5) * ANCHO, rg.uniform(2.6, 6.0) * grueso, rg.uniform(3.5, 8.0), rg.uniform(3, 27), int(rg.integers(2, 4)))
    for _ in range(int(5 / grueso)): bloque(rg.uniform(-.5, .5) * ANCHO, rg.uniform(1.8, 3.4) * grueso, rg.uniform(2.0, 6.0), 99, 2)   # costillas finas

    def frente_z(x, y):
        z = max(float((P[:, 0] * x + P[:, 1] * y + P[:, 2]).min()) for P in BLOQUES)
        z += 3.2 * max(0.0, (4.0 - y) / 10.0) + .30 * ruido(x * .5 / grueso, y * .22, 3)
        return max(-8.5, min(z, 9.5))
    def cornisa(x): return H - .7 - .8 * ruido(x * .09 / grueso, .3, 5)
    def pf(i, j):
        x = -ANCHO / 2 + ANCHO * i / NX; y = Y0 + (cornisa(x) - Y0) * j / NY
        return (x, y, frente_z(x, y))
    def tapa(i, k):
        a = pf(i, NY); f = (0, .055, .13, .27, .52, .86, 1)[k]; z = a[2] + (-PROF - a[2]) * f   # labio redondeado y luego nieve lisa, sin arrastrar el perfil del borde
        y = a[1] + (H + .5 - a[1]) * (0, .55, .85, 1, 1, 1, 1)[k] + (.5 * ruido(a[0] * .05 / grueso, z * .07, 8) if k > 2 else 0) - (0 if k < 5 else (1.2 if k == 5 else 5.0))
        return (a[0], y, z)
    def lado(i, j, k):   # los flancos también se tallan: en las esquinas de la bahía quedan a la vista
        a = pf(i, j); z = a[2] + (-PROF - a[2]) * k / NZ; f = math.sin(math.pi * k / NZ) * (0 if j == NY else 1)
        if j == NY: return tapa(i, k)
        return (a[0] + (1 if i else -1) * f * (.6 + .45 * (frente_z(z * 1.6 + 20, a[1]) + 4)), a[1], z)

    piezas = [([[pf(i, j), pf(i + 1, j), pf(i + 1, j + 1), pf(i, j + 1)] for i in range(NX) for j in range(NY)], (0, 0, 1)),
              ([[tapa(i, k), tapa(i + 1, k), tapa(i + 1, k + 1), tapa(i, k + 1)] for i in range(NX) for k in range(NZ)], (0, 1, 0))]
    for i, sg in ((0, -1), (NX, 1)):
        piezas.append(([[lado(i, j, k), lado(i, j + 1, k), lado(i, j + 1, k + 1), lado(i, j, k + 1)] for j in range(NY) for k in range(NZ)], (sg, 0, 0)))
    V, F = unir_piezas(piezas)
    muro = L.malla_glTF(nombre, V, F, 'hielo')
    # vetas claras: el AO se hornea por vértice; antes de decimar se funden las caras coplanares para gastar triángulos en aristas
    bpy.context.view_layer.objects.active = muro; muro.select_set(True)
    m = muro.modifiers.new('pl', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(4); bpy.ops.object.modifier_apply(modifier='pl')
    m = muro.modifiers.new('tr', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tr')
    print('antes de decimar', L.tris_de(muro)); L.decimar(muro, tris - 300)
    for p in muro.data.polygons: p.use_smooth = True
    muro.data.set_sharp_from_angle(angle=math.radians(20))
    partes = [muro]
    for i in range(4):   # bloques caídos al pie, medio hundidos
        x = rg.uniform(-.8, .8) * ANCHO / 2; s = rg.uniform(2.0, 5.0); z = frente_z(x, 0.0) + rg.uniform(1.0, 4.0)
        b = L.primitiva('ico', 'hielo', pos=(0, 0, 0), size=(1, 1, 1), sub=3); tallar(b, (s * 1.3, s * .8, s), seed * 31 + i, 12)
        for v in b.data.vertices: v.co += L.ptg(x, s * .2 - .4, z)
        L.decimar(b, 70); b.data.set_sharp_from_angle(angle=math.radians(16)); partes.append(b)
    L.construir(nombre, partes, {'hielo': .10}, tris, nieve=nieve_muro, ao_kw=dict(radio=9.0, rayos=36))
    return L.verificar(nombre)

def tallar(b, medidas, seed, cortes):
    """recorta una esfera de radio 1 con planos al azar (caras lisas) y una cumbre casi plana; medidas = semiejes en m"""
    rg = np.random.default_rng(seed); P = []
    for k in range(cortes):
        a = (k + rg.uniform(-.35, .35)) / cortes * math.tau * 2; n = np.array([math.cos(a), rg.uniform(-.05, .45), math.sin(a)]); n /= np.linalg.norm(n); P.append((n, rg.uniform(.50, .88)))
    n = np.array([rg.uniform(-.22, .22), 1.0, rg.uniform(-.22, .22)]); P.append((n / np.linalg.norm(n), .42))
    for v in b.data.vertices:
        g = L.gltf_de(v.co); q = np.array([g.x, g.y, g.z]); q /= np.linalg.norm(q)
        r = min([1.0] + [d / (q @ n) for n, d in P if q @ n > 1e-3])                # proyección radial: aristas exactas entre planos
        q = q * r * np.array(medidas); v.co = L.ptg(*q)
    b.data.update()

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

def iceberg(nombre, ancho, seed, tris=900):
    """Témpano tallado: dos o tres masas de caras lisas con cumbre nevada casi plana y pie sumergido (y de -5 a unos 6 m)."""
    L.escena_nueva(); rg = np.random.default_rng(seed); partes = []
    for k, (dx, dz, e) in enumerate([(0, 0, 1.0), (ancho * .30, ancho * .10, .62), (-ancho * .27, -ancho * .12, .55)]):
        b = L.primitiva('ico', 'hielo', pos=(0, 0, 0), size=(1, 1, 1), sub=5)
        tallar(b, (ancho * .5 * (.80 if k == 0 else e), 12.5 * (1.0 if k == 0 else e * rg.uniform(.8, 1.1)), ancho * .42 * (.85 if k == 0 else e)), seed * 7 + k, 11)
        for v in b.data.vertices:
            g = L.gltf_de(v.co); h = .16 * noise.noise(Vector((g.x * .6, g.y * .6, g.z * .6 + seed))); v.co = L.ptg(g.x + dx + h, max(g.y, -5.0), g.z + dz + h)
        L.decimar(b, tris * (2 if k == 0 else 1) // 4); partes.append(b)
        for p in b.data.polygons: p.use_smooth = True
        b.data.set_sharp_from_angle(angle=math.radians(15))
    L.construir(nombre, partes, {'hielo': .12}, tris, nieve=nieve_muro, ao_kw=dict(radio=5.0, rayos=24))
    return L.verificar(nombre)

def banquisa(nombre, ancho, fondo, seed, n=26):
    """Repisa de hielo marino rota: placas de Voronoi de canto vivo, separadas por grietas, con la nieve arriba (y ~ 0,5-1,3 m) y pie sumergido."""
    from scipy.spatial import Voronoi
    L.escena_nueva(); rg = np.random.default_rng(seed)
    P = np.c_[rg.uniform(-.5, .5, n) * ancho, rg.uniform(-.5, .5, n) * fondo]
    for _ in range(2):                                      # separa los centros para que las placas no salgan astilladas
        D = P[:, None] - P[None]; d = np.linalg.norm(D, axis=2) + 1e-6; P += (D / d[..., None] * np.clip(6 - d, 0, 6)[..., None] * .12).sum(1)
    lejos = np.array([[-9, -9], [9, -9], [9, 9], [-9, 9]]) * ancho
    vo = Voronoi(np.r_[P, lejos]); V, F = [], []
    for k in range(n):
        reg = vo.regions[vo.point_region[k]]
        if -1 in reg or not reg: continue
        c = P[k]; borde = math.hypot(c[0] / (ancho * .5), c[1] / (fondo * .5))
        if borde > .98: continue
        poli = np.array([vo.vertices[i] for i in reg]); a = np.arctan2(poli[:, 1] - c[1], poli[:, 0] - c[0]); poli = poli[np.argsort(a)]
        fino = []
        for i in range(len(poli)):                         # contorno subdividido y mordido
            p, q = poli[i], poli[(i + 1) % len(poli)]; m = max(1, int(np.linalg.norm(q - p) / 2.2))
            for t in range(m): fino.append(p + (q - p) * t / m)
        fino = np.array(fino); r = np.linalg.norm(fino - c, axis=1); lim = rg.uniform(5.5, 8.5)
        fino = c + (fino - c) * (np.minimum(r, lim) / r)[:, None]
        sep = .955 - .10 * max(0, borde - .45)
        alto = rg.uniform(.55, 1.25); gx, gz = rg.uniform(-.03, .03, 2); base = len(V); m = len(fino)
        def pto(q, e, y): d = (q - c) * e; w = .35 * noise.noise(Vector((q[0] * .5, q[1] * .5, seed))); return (c[0] + d[0] + w, y + d[0] * gx + d[1] * gz, c[1] + d[1] + w)
        for q in fino: V.append(pto(q, sep, -2.2))
        for q in fino: V.append(pto(q, sep, alto - .22))
        for q in fino: V.append(pto(q, sep * .955, alto))
        V.append((c[0], alto + .12, c[1]))
        for i in range(m):
            z = (i + 1) % m
            for o in (0, m): F.append((base + o + i, base + o + m + i, base + o + m + z)); F.append((base + o + i, base + o + m + z, base + o + z))
            F.append((base + 2 * m + i, base + 3 * m, base + 2 * m + z))
    o = L.malla_glTF(nombre, V, F, 'hielo')
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(28))
    L.construir(nombre, [o], {'hielo': .10}, 4000, nieve=nieve_muro, ao_kw=dict(radio=1.2, rayos=24, fuerza=.8))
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
    orden = sys.argv[1:] or ['glaciar_a', 'glaciar_b', 'glaciar_c', 'cascada_hielo', 'iceberg_a', 'iceberg_b', 'banquisa', 'aguja_hielo', 'bloque_hielo']
    for n in orden:
        if n == 'glaciar_a': glaciar(n, 2)
        elif n == 'glaciar_b': glaciar(n, 9)
        elif n == 'glaciar_c': muro_glaciar(n, 17, 2000, grueso=2.0)
        elif n == 'cascada_hielo': cascada()
        elif n == 'iceberg_a': iceberg(n, 24.0, 5)
        elif n == 'iceberg_b': iceberg(n, 19.0, 12)
        elif n == 'banquisa': banquisa(n, 52.0, 30.0, 4)
        elif n == 'aguja_hielo': cristales(n, 2400, 4)
        elif n == 'bloque_hielo': bloque(n, 6)
