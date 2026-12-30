"""Vegetación nevada: abetos (tronco de corteza + tarjetas de rama 'conifera' por bandas del atlas, con LOD1),
árbol desnudo con escarcha, matorrales escarchados y flor de algodón.
Requiere antes 04_atlas.py (conifera.webp y escarcha.webp). Uso: python 05_vegetacion.py [nombre ...]"""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
import bpy, bmesh
from mathutils import Vector

class Malla:
    """Acumula vértices, caras y UV (una UV por esquina de cara) en coordenadas glTF."""
    def __init__(s): s.v, s.f, s.uv = [], [], []
    def tri_o_quad(s, pts, uvs):
        base = len(s.v); s.v.extend(pts); s.f.append(tuple(range(base, base + len(pts)))); s.uv.append(uvs)
    def celda(s, pts, celda, w0=0.0, w1=1.0, v0=0.0, v1=1.0):
        """Quad con UV de una celda del atlas (4x4); w,v dentro de la celda."""
        i, j = celda % 4, celda // 4
        u_a, u_b = (i + w0) / 4, (i + w1) / 4; v_a, v_b = (j + v0) / 4, (j + v1) / 4
        s.tri_o_quad(pts, [(u_a, v_a), (u_b, v_a), (u_b, v_b), (u_a, v_b)])
    def objeto(s, nombre, mat):
        me = bpy.data.meshes.new(nombre)
        me.from_pydata([tuple(L.ptg(*p)) for p in s.v], [], s.f); me.update()
        uvl = me.uv_layers.new(name='UVMap')
        for poly, uvs in zip(me.polygons, s.uv):
            for li, uv in zip(poly.loop_indices, uvs): uvl.data[li].uv = uv
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        o = L.enlazar(bpy.data.objects.new(nombre, me)); o.data.materials.append(L.material(mat)); return o

def tronco(M, H, r0, r1, n=8, seg=4):
    """Tronco cónico (glTF, y arriba) de corteza; UV de caja se asigna después."""
    for s_ in range(seg + 1):
        f = s_ / seg; y = f * H; r = r0 + (r1 - r0) * f
        for k in range(n):
            a = 2 * math.pi * k / n; M.v.append((r * math.cos(a), y, r * math.sin(a)))
    for s_ in range(seg):
        for k in range(n):
            a = s_ * n + k; b = s_ * n + (k + 1) % n; c = (s_ + 1) * n + (k + 1) % n; d = (s_ + 1) * n + k
            M.f.append((a, b, c, d)); M.uv.append([(0, 0)] * 4)
    top = len(M.v); M.v.append((0, H, 0))
    for k in range(n):
        M.f.append((seg * n + k, seg * n + (k + 1) % n, top)); M.uv.append([(0, 0)] * 3)

def abeto(nombre, H, T, planos, Rmax, seed, lod=False):
    """Abeto: tronco + T bandas de tarjetas en `planos` ángulos. Cada banda muestra una franja del árbol del atlas."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr = Malla(); tronco(tr, H * .22, .34 * H / 13 + .12, .05, 6 if lod else 8, 2 if lod else 4)
    tr_obj = tr.objeto('tronco', 'corteza')
    cr = Malla(); base_y = H * .12
    for k in range(T):
        fc = (k + .5) / T                      # 0 abajo .. 1 arriba (copa)
        y0 = base_y + (H - base_y) * k / T; y1 = base_y + (H - base_y) * (k + 1) / T
        R = Rmax * (1 - .8 * fc) + .3
        ancho = 2 * R * 1.0; alto = (y1 - y0) * 1.35
        for p in range(planos):
            celda = int(rg.integers(0, 12))           # cada plano muestra un árbol distinto del atlas
            a = math.pi * p / planos + rg.uniform(-.25, .25)
            t = Vector((math.cos(a), 0, math.sin(a)))
            off = rg.uniform(-.35, .35) * R
            yc = (y0 + y1) / 2
            izq = t * -ancho / 2; der = t * ancho / 2      # tarjeta: más estrecha arriba, puntas caídas hacia fuera
            c0 = (izq.x, yc - alto / 2, izq.z); c1 = (der.x, yc - alto / 2, der.z)
            e = rg.uniform(.45, .7)                    # copa irregular: la punta de cada tarjeta se estrecha distinto
            c2 = (der.x * e, yc + alto / 2, der.z * e + off); c3 = (izq.x * e, yc + alto / 2, izq.z * e + off)
            cr.celda([c0, c1, c2, c3], celda, 0, 1, *_banda(celda, k, T, rg, lod)[::-1])   # base -> v inferior de la banda
    cr_obj = cr.objeto('copa', 'conifera')
    cr_obj.data.materials[0].use_backface_culling = False
    fl = lambda p, n: min(1, max(0, (p.y - .1 * H) / (.9 * H)))
    return L.construir(nombre, [tr_obj, cr_obj], {'corteza': .5}, 4000 if not lod else 700,
                       nieve=lambda p, n: L.suave(.6, .95, n.y) * .5, flex=fl, ao_kw=dict(radio=4.0, rayos=24))

def _banda(celda, k, T, rg, lod):
    """Rango vertical (v) de la banda k dentro de la celda: el árbol del atlas ocupa el 80% central."""
    fb0 = k / T; fb1 = (k + 1) / T
    v_top = .1 + .8 * (1 - fb1); v_bot = .1 + .8 * (1 - fb0)
    return v_top, v_bot

def arbol_desnudo(nombre, seed):
    """Árbol de 6 m: tronco y ramas tubulares de corteza con puntas de escarcha (atlas escarcha)."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr = Malla(); ramas = []
    def rama(p, d, lng, r, prof):
        q = Vector(p) + Vector(d) * lng
        pts = [tuple(p), tuple(q)]
        ramas.append((pts, r, r * .7))
        if prof <= 0:
            return
        for k in range(3):
            dd = Vector(d) + Vector(rg.normal(0, .45, 3)); dd.z *= .8; dd.y = abs(dd.y) * .8 + .15; dd.normalize()
            rama(q, dd, lng * rg.uniform(.6, .8), r * .72, prof - 1)
    rama((0, 0, 0), (0, 1, 0), 2.2, .28, 3)
    fr = Malla(); corte = Malla()
    for pts, r0, r1 in ramas:
        a, b = Vector(pts[0]), Vector(pts[1]); dv = (b - a).normalized()
        perp = dv.cross(Vector((0, 0, 1))).normalized() if abs(dv.z) < .95 else Vector((1, 0, 0))
        perp2 = dv.cross(perp).normalized()
        n = 5
        base = len(corte.v)
        for c, rr, p in ((0, r0, a), (1, r1, b)):
            for k in range(n):
                ang = 2 * math.pi * k / n; w = perp * math.cos(ang) * rr + perp2 * math.sin(ang) * rr
                corte.v.append(tuple(Vector(p) + w))
        for k in range(n):
            x0, x1 = base + k, base + (k + 1) % n; y0, y1 = base + n + k, base + n + (k + 1) % n
            corte.f.append((x0, x1, y1, y0)); corte.uv.append([(0, 0)] * 4)
    # puntas: tarjetas de escarcha en los extremos de las ramas más finas
    for pts, r0, r1 in ramas[-27:]:
        q = Vector(pts[1]); 
        for k in range(2):
            ang = rg.uniform(0, math.pi); t = Vector((math.cos(ang), rg.uniform(-.2, .3), math.sin(ang)))
            fr.celda([tuple(q - t * .35), tuple(q + t * .35), tuple(q + t * .35 + Vector((0, .5, 0))), tuple(q - t * .35 + Vector((0, .5, 0)))], int(rg.integers(8, 16)))
    cor = corte.objeto('corteza', 'corteza'); fro = fr.objeto('escarcha', 'escarcha'); fro.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [cor, fro], {'corteza': .5}, 3000, nieve=lambda p, n: L.suave(.5, .9, n.y) * .4, ao_kw=dict(radio=2.0, rayos=20))

def matorral(nombre, alto, n, seed, celdas=range(8, 16), mat='escarcha', tris=700):
    """Matorral escarchado: grupos de tarjetas cruzadas (4 planos) de celdas del atlas."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    M = Malla()
    for g in range(n):
        cx, cz = rg.uniform(-.45, .45) * alto, rg.uniform(-.45, .45) * alto; h = alto * rg.uniform(.6, 1.0); w = h * rg.uniform(.8, 1.1)
        celda = int(rg.choice(list(celdas)))
        for p in range(4):
            a = math.pi * p / 4 + rg.uniform(-.2, .2)
            t = Vector((math.cos(a), 0, math.sin(a))) * w / 2
            c = [(cx - t.x, 0, cz - t.z), (cx + t.x, 0, cz + t.z), (cx + t.x * .6, h, cz + t.z * .6), (cx - t.x * .6, h, cz - t.z * .6)]
            M.celda(c, celda)
    o = M.objeto(nombre, mat); o.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [o], {}, tris, ao_kw=dict(radio=1.0, rayos=16, suelo=.4))

def flor(nombre):
    """Mata de 0,4 m con flores de algodón blancas (celdas 8..15 del atlas escarcha)."""
    rg = np.random.default_rng(31); L.escena_nueva(); M = Malla()
    for g in range(9):
        cx, cz = rg.uniform(-.14, .14), rg.uniform(-.14, .14); h = rg.uniform(.22, .4); w = h * .9
        celda = int(rg.integers(8, 16))
        for p in range(3):
            a = math.pi * p / 3 + rg.uniform(-.2, .2); t = Vector((math.cos(a), 0, math.sin(a))) * w / 2
            M.celda([(cx - t.x, 0, cz - t.z), (cx + t.x, 0, cz + t.z), (cx + t.x * .5, h, cz + t.z * .5), (cx - t.x * .5, h, cz - t.z * .5)], celda)
    o = M.objeto('flor_algodon', 'escarcha'); o.data.materials[0].use_backface_culling = False
    return L.construir('flor_algodon', [o], {}, 250, ao_kw=dict(radio=.4, rayos=12, suelo=.5))

ORDEN = {
    'abeto_a': lambda: abeto('abeto_a', 13.0, 30, 10, 3.6, 41),
    'abeto_b': lambda: abeto('abeto_b', 9.0, 26, 10, 2.6, 42),
    'abeto_c': lambda: abeto('abeto_c', 4.0, 16, 6, 1.4, 43),
    'abeto_a_lod1': lambda: abeto('abeto_a_lod1', 13.0, 10, 3, 3.6, 41, lod=True),
    'abeto_b_lod1': lambda: abeto('abeto_b_lod1', 9.0, 9, 3, 2.6, 42, lod=True),
    'abeto_c_lod1': lambda: abeto('abeto_c_lod1', 4.0, 6, 3, 1.4, 43, lod=True),
    'arbol_desnudo': lambda: arbol_desnudo('arbol_desnudo', 17),
    'matorral_a': lambda: matorral('matorral_a', 1.2, 9, 5),
    'matorral_b': lambda: matorral('matorral_b', .8, 7, 6),
    'flor_algodon': lambda: flor('flor_algodon'),
}

if __name__ == '__main__':
    for n in (sys.argv[1:] or list(ORDEN)):
        ORDEN[n](); L.verificar(n)
