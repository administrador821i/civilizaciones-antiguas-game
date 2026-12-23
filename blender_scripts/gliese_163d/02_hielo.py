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

def bloques_caidos(seed, ancho, prof, n=4):
    """Bloques de hielo caídos al pie del frente (ico deformada, medio enterrada)."""
    rg = np.random.default_rng(seed + 20); partes = []
    for i in range(n):
        s = rg.uniform(2.5, 5.5); x = rg.uniform(-.8, .8) * ancho
        o = L.primitiva('ico', 'hielo', pos=(x, s * .3 - 1, rg.uniform(4, 10)), size=(s * 1.3, s * .9, s), sub=2)
        L.desplazar(o, lambda p, nn, s=s: L.fractal(p.x * .6, p.y * .6, p.z * .6, seed + i, 3) * .35 * s)
        partes.append(o)
    return partes

def frente_glaciar_obj(nombre, seed, ancho, prof, periodo_no_usado=None, amp=1.0, canal=0.0, prof_objeto=None, tris=14000, ancho_grieta=None):
    L.escena_nueva()
    b = L.primitiva('cube', 'hielo', pos=(0, 15, -prof / 2), size=(ancho * 2, 42, prof))
    L.remallar(b, .45, 1)
    forma_frente(b, seed, ancho, prof, amp=amp, canal=canal)
    L.desplazar(b, lambda p, n: (1 - L.suave(.6, .9, abs(n.y))) * (L.fractal(p.x * .3, p.y * .3, p.z * .3, seed + 2, 3) * .7))
    L.suavizar(b, 1, .4)
    L.decimar(b, tris - 1800)
    partes = [b] + bloques_caidos(seed, ancho, prof)
    for p in partes[1:]: L.decimar(p, 300)
    L.construir(nombre, partes, {'hielo': .10}, tris, nieve=nieve_glaciar, ao_kw=dict(radio=8.0, rayos=30))
    return L.verificar(nombre)

def glaciar(nombre, seed):
    return frente_glaciar_obj(nombre, seed, 30.0, 25.0, amp=1.0)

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

def iceberg(nombre, sx, sy, sz, tris, seed):
    """Iceberg con mesa plana sobre el agua y parte sumergida más rugosa; y=0 es la superficie."""
    L.escena_nueva()
    b = L.primitiva('ico', 'hielo', pos=(0, -1.2, 0), size=(sx, sy, sz), sub=3)
    L.remallar(b, max(.3, sx / 40), 1)
    def fn(p, n):
        mesa = max(0.0, p.y - 4.8 * sy / 9.5 - .6)
        bajo = L.suave(0, -4, p.y)
        return L.fractal(p.x * .22, p.y * .22, p.z * .22, seed, 4) * 2.6 * (1 - .3 * bajo) - mesa * 1.6 - bajo * 1.2
    L.desplazar(b, fn)
    L.decimar(b, tris)
    L.centrar_base(b, xz=True, base=False)     # la parte sumergida queda bajo y=0
    def nieve(p, n): return L.suave(.4, .9, n.y) * (1.0 if p.y > 3.5 else .3)
    L.construir(nombre, [b], {'hielo': .10}, tris + 200, nieve=nieve, ao_kw=dict(radio=6.0, rayos=28))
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
        elif n == 'iceberg_a': iceberg(n, 9, 6.5, 9, 3900, 5)
        elif n == 'iceberg_b': iceberg(n, 4.5, 3.2, 4.5, 2000, 12)
        elif n == 'aguja_hielo': cristales(n, 2400, 4)
        elif n == 'bloque_hielo': bloque(n, 6)
