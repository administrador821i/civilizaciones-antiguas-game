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

def acantilado():
    """Acantilado estratificado de 30 x 27.3 m: capas de 1.2-3 m con repisas que sobresalen, grietas verticales
    y nieve solo en las caras superiores de cada repisa. Campo de profundidad sobre rejilla (no macizo liso):
    el frente lleva la forma, la cara trasera es plana y se cierra con los laterales."""
    import random
    import bmesh                                          # solo disponible con bpy cargado
    L.escena_nueva()
    ANCHO, ALTO, PROF = 30.0, 27.3, 8.0
    NX, NY = 50, 45                                       # rejilla frontal: 0.6 m x 0.6 m, ~4500 tris
    rng = random.Random(7)
    lim = [0.0]
    while lim[-1] < ALTO: lim.append(lim[-1] + rng.uniform(1.2, 3.0))
    lim[-1] = ALTO
    prot = [rng.uniform(0.3, 1.6) for _ in range(len(lim) - 1)]   # cuanto sobresale cada capa

    def frente(x, y):
        y = min(y, ALTO - 1e-6)                                      # la fila superior cae justo en el limite
        i = next(k for k in range(len(lim) - 1) if lim[k + 1] > y)
        t = (y - lim[i]) / (lim[i + 1] - lim[i])
        z = prot[i] * (0.25 + 0.75 * t * t)                          # cada capa se abulta hacia arriba y corta en la repisa
        z += 0.22 * noise.noise(Vector((x * 0.6, y * 1.1, 1.7)))     # relieve irregular de la cara
        z += 0.10 * noise.noise(Vector((x * 2.2, y * 2.6, 5.3)))     # desconchones finos
        g = abs(noise.noise(Vector((x * 1.4, 4.3, y * 0.05))))       # grietas casi verticales
        if g < 0.08: z -= 0.9 * (1 - g / 0.08)
        return z

    xs = [-ANCHO / 2 + i * ANCHO / NX for i in range(NX + 1)]
    ys = [j * ALTO / NY for j in range(NY + 1)]
    verts = [(x, y, frente(x, y)) for x in xs for y in ys]
    idx = lambda i, j: i * (NY + 1) + j
    caras = []
    for i in range(NX):
        for j in range(NY):
            caras.append([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)])
    # borde en orden: columna izquierda, fila superior, columna derecha, fila inferior
    bucle = [idx(0, j) for j in range(NY + 1)] + [idx(i, NY) for i in range(1, NX + 1)] \
        + [idx(NX, j) for j in range(NY - 1, -1, -1)] + [idx(i, 0) for i in range(NX - 1, 0, -1)]
    n = len(bucle)
    base = len(verts)
    verts += [(verts[b][0], verts[b][1], -PROF) for b in bucle]   # cara trasera plana
    for k in range(n):
        a, b = bucle[k], bucle[(k + 1) % n]
        caras.append([a, b, base + (k + 1) % n, base + k])
    caras.append([base + k for k in range(n)][::-1])               # trasera (ngon, plano)
    o = L.malla_glTF('acantilado_roca', verts, caras, 'roca')
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    L.centrar_base(o)
    L.construir('acantilado_roca', [o], {'roca': .12}, 9600, nieve=lambda p, n: L.suave(.5, .95, n.y) * .9,
                ao_kw=dict(radio=6.0, rayos=28, suelo=.2))
    return L.verificar('acantilado_roca')

if __name__ == '__main__':
    for n in (sys.argv[1:] or ['roca_a', 'roca_b', 'roca_c', 'roca_d', 'acantilado_roca']):
        if n == 'acantilado_roca': acantilado()
        else: roca(n, *ROCAS[n])
