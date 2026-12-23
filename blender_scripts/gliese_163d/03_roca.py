"""Rocas nevadas y acantilado: geometría fotogramétrica de Poly Haven (CC0), decimada y escalada.
Uso: python 03_roca.py [nombre ...]   (sin argumentos genera todos)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
from mathutils import Vector, noise

def nieve_roca(p, n):
    """La nieve se acumula en caras hacia arriba, con borde irregular."""
    return L.suave(.35, .8, n.y) * (.85 + .15 * noise.noise(Vector((p.x * 1.3, p.y * 1.3, p.z * 1.3))))

ROCAS = {  # nombre: (activo Poly Haven, altura máxima en m, triángulos)
    'roca_a': ('namaqualand_boulder_04', 4.8, 2400),
    'roca_b': ('namaqualand_boulder_05', 3.4, 2000),
    'roca_c': ('boulder_01', 2.3, 1500),
    'roca_d': ('coast_rocks_03', 1.5, 1200),
}

def roca(nombre, asset, altura, tris):
    L.escena_nueva()
    o = L.importar_ph(asset, altura)
    L.remallar(o, altura / 45, 0)          # topología limpia: la decimación directa no baja de 26k tris
    o.data.materials.clear(); o.data.materials.append(L.material('roca'))
    L.decimar(o, tris)
    L.construir(nombre, [o], {'roca': .12}, tris + 100, nieve=nieve_roca, ao_kw=dict(radio=2.5, rayos=32, suelo=.15))
    return L.verificar(nombre)

def nieve_penasco(p, n):
    """Nieve en lo que mira al cielo, más arriba del pie; el borde se rompe con ruido para no ser una capa lisa."""
    arriba = L.suave(-.05, .35, n.y)                      # repisas y crestas casi horizontales también cuentan
    alto = L.suave(0.0, 1.5, p.y)
    return arriba * alto * (.8 + .3 * noise.noise(Vector((p.x * .45, p.y * .45, p.z * .45))))

def acantilado():
    """Peñasco de cresta de unos 33 x 28 m. Malla estructurada (sin voxel: el remallado dejaba triángulos
    astillados): la cresta es el perfil de picos y collados sobre x; la cara frontal tiene repisas que se retiran
    hacia arriba, así cada repisa queda mirando al cielo y recibe nieve; laterales en talud hasta el suelo;
    trasera y base cerradas. Cada pieza se orienta hacia su normal esperada (hacia fuera).
    Antes salía negro porque la mitad de las caras tenían la normal hacia dentro y el AO medio era bajo."""
    import math
    import numpy as np
    L.escena_nueva()
    CRESTA = [(-14.0, 7.0), (-11.0, 16.0), (-8.0, 13.0), (-5.0, 22.0), (-2.0, 15.0), (1.0, 24.0),
              (4.0, 14.0), (7.0, 20.0), (10.0, 12.0), (13.0, 8.0)]
    NX, NY, KZ, KZT = 50, 24, 4, 4                        # ~0.56 m por columna y ~1.1 m por fila: 4 filas por repisa
    ZB = -10.0                                            # cara trasera: la meseta de arriba es ancha y queda casi plana
    xs = [-14.0 + 28.0 * i / NX for i in range(NX + 1)]   # ancho de cresta 28 m; la base se ensancha hasta ~36 m

    def cresta(x):                                        # picos y collados con curva suave (no pirámides) y temblor fino
        for (xa, ha), (xb, hb) in zip(CRESTA[:-1], CRESTA[1:]):
            if xa <= x <= xb:
                w = (1 - math.cos(math.pi * (x - xa) / (xb - xa))) / 2
                return ha + (hb - ha) * w + 1.0 * noise.noise(Vector((x * .9, 1.3, 0.0)))
        return CRESTA[0][1] if x < 0 else CRESTA[-1][1]
    T = [max(6.0, cresta(x)) for x in xs]
    TB = [.75 * t for t in T]                             # la trasera baja en talud: la cresta no queda como una mesa

    def frente_z(x, y):
        f = (y / 4.2 + .25 * noise.noise(Vector((x * .15, y * .05, 2.2)))) % 1.0
        z = 1.0 + 2.4 * (1 - f)                           # cada capa: talud que se retira hacia arriba (mira al cielo) y labio que sobresale
        z += .45 * noise.noise(Vector((x * .22, y * .08, 5.1)))
        z -= .9 * max(0.0, 1 - abs(noise.noise(Vector((x * .45, 4.3, y * .05)))) / .10)   # grietas verticales
        z += .12 * noise.noise(Vector((x * 1.1, y * 1.1, 3.3)))                           # grano fino
        return z

    def ensanche(i, j): return xs[i] * (1 + .3 * (1 - j / NY))     # la base se ensancha: los flancos quedan en talud y miran arriba
    def pf(i, j): y = T[i] * j / NY; x = ensanche(i, j); return (x, y, frente_z(x, y))
    def pb(i, j): y = TB[i] * j / NY; x = ensanche(i, j); return (x, y, ZB + .35 * noise.noise(Vector((x * .3, y * .2, 7.0))))
    def lerp(a, b, t): return tuple(a[c] + (b[c] - a[c]) * t for c in range(3))

    piezas = []   # (cuadriláteros, normal esperada hacia fuera)
    piezas.append(([[pf(i, j), pf(i + 1, j), pf(i + 1, j + 1), pf(i, j + 1)] for i in range(NX) for j in range(NY)], (0, 0, 1)))
    piezas.append(([[pb(i, j), pb(i + 1, j), pb(i + 1, j + 1), pb(i, j + 1)] for i in range(NX) for j in range(NY)], (0, 0, -1)))
    c = lambda i, k: lerp(pf(i, NY), pb(i, NY), k / KZT)
    piezas.append(([[c(i, k), c(i + 1, k), c(i + 1, k + 1), c(i, k + 1)] for i in range(NX) for k in range(KZT)], (0, 1, 0)))
    b = lambda i, k: lerp(pf(i, 0), pb(i, 0), k / KZ)
    piezas.append(([[b(i, k), b(i + 1, k), b(i + 1, k + 1), b(i, k + 1)] for i in range(NX) for k in range(KZ)], (0, -1, 0)))
    for i, sg in ((0, -1), (NX, 1)):                      # laterales en talud, de la cresta al suelo
        s = lambda j, k, i=i: lerp(pf(i, j), pb(i, j), k / KZ)
        piezas.append(([[s(j, k), s(j + 1, k), s(j + 1, k + 1), s(j, k + 1)] for j in range(NY) for k in range(KZ)],
                       (sg, 0, 0)))

    V, F = [], []
    indice = {}
    def vid(p):
        key = tuple(round(v, 5) for v in p)
        if key not in indice: indice[key] = len(V); V.append(key)
        return indice[key]
    for quads, esperada in piezas:
        s = np.zeros(3)
        for q in quads: s += np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
        if np.dot(s, esperada) < 0: quads = [q[::-1] for q in quads]         # cada pieza hacia fuera
        for q in quads:
            a, bb, cc, d = (vid(p) for p in q)
            F.append((a, bb, cc)); F.append((a, cc, d))
    o = L.malla_glTF('acantilado_roca', V, F, 'roca')
    for p in o.data.polygons: p.use_smooth = True
    L.centrar_base(o)
    L.construir('acantilado_roca', [o], {'roca': .12}, 6400, nieve=nieve_penasco, ao_kw=dict(radio=6.0, rayos=28, suelo=.3))
    return L.verificar('acantilado_roca')


if __name__ == '__main__':
    for n in (sys.argv[1:] or ['roca_a', 'roca_b', 'roca_c', 'roca_d', 'acantilado_roca']):
        if n == 'acantilado_roca': acantilado()
        else: roca(n, *ROCAS[n])
