"""Plantas frías (Gliese 163 d), según la lámina 'Vegetación + agua + animales' del dueño.
- abeto_a/b/c (12, 10 y 7 m): copa cónica densa hasta casi el suelo, tarjetas de rama del atlas conifera
  (rejilla doblada con puntas caídas) en pisos solapados; LOD1 <= 100 triángulos.
- arbol_desnudo (6.5 m): tronco retorcido grueso con corteza marrón, ramas tubulares y puntas escarchadas.
- matorral_a/b: arbusto redondo de ramitas escarchadas (atlas escarcha, sin rectángulos negros).
- atlas: conifera.webp (verde muy oscuro y nieve gruesa) y escarcha.webp (fondo neutro, sin negro).
Requiere la red (Poly Haven, CC0) para regenerar atlas. Uso: python 07_plantas_frias.py [nombre ...|atlas]"""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
V = import_module('05_vegetacion')      # Malla (acumulador de tarjetas con UV de atlas) y tronco
A = import_module('04_atlas')           # render de sprites del atlas
import bpy
from mathutils import Vector
from PIL import Image


def nieve_planta(p, n):
    """Nieve gruesa en superficies con normal hacia arriba (ramas y copa)."""
    return .35 + .5 * L.suave(.1, .7, n.y)


def tarjeta(M, base, t, w, hgt, celda, vt, vb, nu=2, nv=3, curva=.12, caida=.2):
    """Tarjeta de rama: rejilla nu x nv con la base en `base`, ancho +-w a lo largo de t, altura hgt.
    Las puntas se doblan hacia fuera y caen. vb/vt: v del atlas en la base y en la punta."""
    up = Vector((0, 1, 0))
    def punto(i, j):
        s = -1 + 2 * i / nu; f = j / nv
        p = Vector(base) + t * (s * w * (1 - .35 * f) + curva * hgt * f * f) + up * (f * hgt) - up * (caida * .5 * hgt * f * f * abs(s))
        return tuple(p)
    for j in range(nv):
        va = vb + (vt - vb) * (j / nv); vbb = vb + (vt - vb) * ((j + 1) / nv)
        for i in range(nu):
            pts = [punto(i, j), punto(i + 1, j), punto(i + 1, j + 1), punto(i, j + 1)]
            M.celda(pts, celda, w0=i / nu, w1=(i + 1) / nu, v0=va, v1=vbb)


def tubo(M, pts, radios, n=5):
    """Tubo de n lados siguiendo una polilínea (ramas y tronco). UV de caja se asigna después."""
    anillos = []
    for k, p in enumerate(pts):
        d = (Vector(pts[min(k + 1, len(pts) - 1)]) - Vector(pts[max(k - 1, 0)])).normalized()
        perp = d.cross(Vector((0, 0, 1))) if abs(d.z) < .9 else d.cross(Vector((1, 0, 0)))
        perp = perp.normalized(); perp2 = d.cross(perp).normalized()
        anillos.append([tuple(Vector(p) + (perp * math.cos(2 * math.pi * q / n) + perp2 * math.sin(2 * math.pi * q / n)) * radios[k]) for q in range(n)])
    base = len(M.v)
    for an in anillos: M.v.extend(an)
    for s in range(len(anillos) - 1):
        for q in range(n):
            a = base + s * n + q; b = base + s * n + (q + 1) % n
            c = base + (s + 1) * n + (q + 1) % n; e = base + (s + 1) * n + q
            M.f.append((a, b, c, e)); M.uv.append([(0, 0)] * 4)


# ---------------------------------------------------------------- abetos

def abeto(nombre, H, tiers, planos, Rmax, seed, lod=False, tris=1300):
    """Abeto: tronco de corteza + `tiers` pisos de tarjetas de rama (cada piso solapa al siguiente)."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr = V.Malla(); V.tronco(tr, H * .3, .3 * H / 12 + .12, .04, 6 if lod else 8, 2 if lod else 3)
    tr_obj = tr.objeto('tronco', 'corteza')
    cr = V.Malla(); y_ini = .05 * H; y_fin = .97 * H
    nu, nv = (1, 1) if lod else (2, 3)
    for k in range(tiers):
        f = (k + .5) / tiers
        yb = y_ini + (y_fin - y_ini) * k / tiers
        hgt = (y_fin - y_ini) / tiers * 2.0
        R = Rmax * (1 - .8 * f) + .25
        vt, vb = V._banda(0, k, tiers, rg, lod)
        for p in range(planos):
            a = 2 * math.pi * p / planos + k * .45 + rg.uniform(-.2, .2)
            t = Vector((math.cos(a), 0, math.sin(a)))
            celda = int(rg.integers(0, 12))
            tarjeta(cr, (0, yb, 0), t, R * rg.uniform(.85, 1.05), hgt * rg.uniform(.9, 1.1), celda, vt, vb, nu, nv)
    cr_obj = cr.objeto('copa', 'conifera'); cr_obj.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [tr_obj, cr_obj], {'corteza': .5}, tris,
                       nieve=nieve_planta, flex=lambda p, n: min(1, max(0, (p.y - .1 * H) / (.9 * H))),
                       ao_kw=dict(radio=4.0, rayos=24))


# ---------------------------------------------------------------- árbol desnudo

def arbol_desnudo(nombre, seed, lod=False):
    """Árbol de 6.5 m: tronco retorcido y grueso, ramas tubulares de corteza con nieve y puntas escarchadas."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr = V.Malla(); ramas = []; fr = V.Malla()
    S = 6 if lod else 12
    pts_t = []; rad_t = []
    for s in range(S + 1):
        y = 4.6 * s / S
        pts_t.append((.16 * math.sin(y * 1.1) + .06 * math.sin(y * 3.1), y, .12 * math.cos(y * .9)))
        rad_t.append(.42 * (1 - .55 * y / 6.5) * (1 + .08 * math.sin(y * 4.0)))
    tubo(tr, pts_t, rad_t, 6 if lod else 9)
    def rama(p, d, lng, r, prof):
        q = Vector(p) + Vector(d) * lng
        medio = Vector(p) + Vector(d) * lng * .5 + Vector((rg.normal(0, .05), 0, rg.normal(0, .05)))
        ramas_pts = [tuple(p), tuple(medio), tuple(q)]
        if not lod or prof >= 1: tubo(tr, ramas_pts, [r, r * .8, r * .6], 5)
        if prof <= 0 or (lod and prof <= 1):
            for _ in range(2 if not lod else 1):
                a = rg.uniform(0, 2 * math.pi); t = Vector((math.cos(a), 0, math.sin(a)))
                tarjeta(fr, tuple(q), t, .22, .45, int(rg.integers(0, 8)), .05, .95, 2, 2)
            return
        for _ in range(2 if lod else 3):
            dd = Vector(d) + Vector((rg.normal(0, .45), abs(rg.normal(0, .3)) + .15, rg.normal(0, .45))); dd.normalize()
            rama(q, dd, lng * rg.uniform(.6, .8), r * .7, prof - 1)
    for k in range(5 if not lod else 3):
        a = 2 * math.pi * k / 5 + rg.uniform(-.3, .3)
        d = Vector((math.cos(a) * .7, .75, math.sin(a) * .7)).normalized()
        rama((0, 3.2 + .3 * k, 0), d, 2.0, .2, 2 if lod else 3)
    tr_obj = tr.objeto('corteza', 'corteza')
    fr_obj = fr.objeto('escarcha', 'escarcha'); fr_obj.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [tr_obj, fr_obj], {'corteza': .5}, 100 if lod else 2600,
                       nieve=lambda p, n: .15 + .75 * L.suave(.3, .9, n.y), ao_kw=dict(radio=2.0, rayos=20))


# ---------------------------------------------------------------- matorrales escarchados

def matorral(nombre, alto, n, seed, tris=700):
    """Arbusto redondo: tarjetas de ramitas escarchadas (celdas 0..7 del atlas) en cúpula, sin tarjetas oscuras."""
    rg = np.random.default_rng(seed); L.escena_nueva(); M = V.Malla()
    for g in range(n):
        a = rg.uniform(0, 2 * math.pi); r0 = rg.uniform(0, alto * .3)
        dome = max(.25, 1 - (r0 / (alto * .6)) ** 2)
        hgt = alto * dome * rg.uniform(.75, 1.0)
        t = Vector((-math.sin(a), 0, math.cos(a)))
        tarjeta(M, (r0 * math.cos(a), 0, r0 * math.sin(a)), t, alto * .42 * rg.uniform(.9, 1.1), hgt, int(rg.integers(8, 16)), .05, .95, 2, 2, curva=.05, caida=.25)
    o = M.objeto(nombre, 'escarcha'); o.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [o], {}, tris, ao_kw=dict(radio=1.0, rayos=16, suelo=.4))


ORDEN = {
    'abeto_a': lambda: abeto('abeto_a', 12.0, 12, 9, 3.3, 41, tris=1450),
    'abeto_b': lambda: abeto('abeto_b', 10.0, 11, 8, 2.8, 42, tris=1250),
    'abeto_c': lambda: abeto('abeto_c', 7.0, 9, 9, 2.0, 43, tris=1050),
    'abeto_a_lod1': lambda: abeto('abeto_a_lod1', 12.0, 4, 3, 3.3, 41, lod=True, tris=100),
    'abeto_b_lod1': lambda: abeto('abeto_b_lod1', 10.0, 4, 3, 2.8, 42, lod=True, tris=100),
    'abeto_c_lod1': lambda: abeto('abeto_c_lod1', 7.0, 3, 3, 2.0, 43, lod=True, tris=100),
    'arbol_desnudo': lambda: arbol_desnudo('arbol_desnudo', 17),
    'arbol_desnudo_lod1': lambda: arbol_desnudo('arbol_desnudo_lod1', 17, lod=True),
    'matorral_a': lambda: matorral('matorral_a', 1.2, 14, 5),
    'matorral_b': lambda: matorral('matorral_b', .8, 11, 6),
}


# ---------------------------------------------------------------- atlas con alfa limpio

def mat_pino_frio():
    """Render del atlas: verde muy oscuro en la base y nieve gruesa en superficies hacia arriba."""
    m = bpy.data.materials.new('pino_frio'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfDiffuse')
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = .05; ramp.color_ramp.elements[1].position = .28
    ramp.color_ramp.elements[0].color = (.05, .13, .08, 1); ramp.color_ramp.elements[1].color = (.95, .97, 1.0, 1)
    nt.links.new(geo.outputs['Normal'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Color']); nt.links.new(bsdf.outputs[0], out.inputs[0])
    return m


def guardar_atlas(celdas, salida):
    """Atlas 4x4 de 256 px con alfa; el color bajo alfa cero se rellena con un tono neutro (sin rectángulo negro)."""
    R = A.R
    M = np.zeros((4 * R, 4 * R, 4), np.float32)
    for k, c in enumerate(celdas[:16]):
        i, j = k % 4, k // 4
        M[j * R:(j + 1) * R, i * R:(i + 1) * R] = c
    rgb = A.dilatar(M[..., :3], M[..., 3])
    vacio = M[..., 3] < .02
    rgb[vacio] = (.78, .84, .92)
    alfa = np.clip((M[..., 3] - .02) / .5, 0, 1)                     # borde suave, sin halo
    img = np.dstack([rgb, alfa])
    Image.fromarray((img * 255 + .5).astype(np.uint8), 'RGBA').save(f'{L.OUT}/{salida}', quality=90, method=6)
    print('ATLAS', salida, 'opacidad media', round(float(alfa.mean()), 3))


def regenerar_atlas():
    """conifera.webp (abetos con nieve gruesa) y escarcha.webp (ramitas escarchadas y flores)."""
    ang = lambda n, paso: [math.radians(k * paso + 30 * (n % 2)) for k in range(n)]
    arb = A.sprites('fir_tree_01', [math.radians(k * 60) for k in range(6)], mat_pino_frio, 1.0)
    arb += A.sprites('pine_tree_01', [math.radians(30 + k * 60) for k in range(6)], mat_pino_frio, 1.0)
    arb += A.sprites('fir_sapling_medium', [math.radians(k * 90) for k in range(4)], mat_pino_frio, 1.0)
    guardar_atlas(arb, 'conifera.webp')
    ram = A.sprites('dry_branches_medium_01', [math.radians(k * 45) for k in range(8)], A.mat_escarcha, 1.0)
    for c in ram: c[..., :3] = np.clip(c[..., :3] * .6 + .4, 0, 1)
    flores = [A.flor_algodon(k) for k in range(8)]
    guardar_atlas(ram + flores, 'escarcha.webp')


if __name__ == '__main__':
    args = sys.argv[1:]
    if 'atlas' in args:
        regenerar_atlas(); args = [a for a in args if a != 'atlas']
    for n in (args or list(ORDEN)):
        ORDEN[n]()
        L.verificar(n)
