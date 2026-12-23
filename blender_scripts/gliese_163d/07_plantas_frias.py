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


def normales_follaje(o, mezcla=.5):
    """Normales por vértice hacia fuera y arriba: las tarjetas de follaje reciben luz del cielo y no salen negras."""
    me = o.data; ns = []
    for v in me.vertices:
        p = L.gltf_de(v.co); r = Vector((p.x, 0, p.z))
        r = r.normalized() if r.length > 1e-6 else Vector((0, 0, 1))
        n = (r * mezcla + Vector((0, 1, 0)) * (1 - mezcla)).normalized()
        ns.append(tuple(L.ptg(*n)))
    me.normals_split_custom_set_from_vertices(ns)
    return o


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
            # el sprite del atlas solo ocupa ~la mitad de la tarjeta: ancho 2,0-2,4 R para que la copa visible
            # tenga ~30 % del alto de radio y no quede estrecha
            tarjeta(cr, (0, yb, 0), t, R * rg.uniform(2.0, 2.4), hgt * rg.uniform(.9, 1.1), celda, vt, vb, nu, nv)
    cr_obj = cr.objeto('copa', 'conifera'); cr_obj.data.materials[0].use_backface_culling = False
    normales_follaje(cr_obj, .55)
    return L.construir(nombre, [tr_obj, cr_obj], {'corteza': .5}, tris,
                       nieve=nieve_planta, flex=lambda p, n: min(1, max(0, (p.y - .1 * H) / (.9 * H))),
                       ao_kw=dict(radio=4.0, rayos=24, fuerza=.45, suelo=.6))   # follaje: AO suave, la copa no se ennegrece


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
        if not lod and prof >= 2:   # escarcha sobre las ramas gruesas: sin ella el árbol sale negro y pelado
            a = rg.uniform(0, 2 * math.pi); t = Vector((math.cos(a), 0, math.sin(a)))
            tarjeta(fr, tuple(medio), t, .3, .5, int(rg.integers(0, 8)), .05, .95, 2, 2)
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
    # altura exacta de 6,5 m con la base en y=0 (la geometría de ramas sale más alta que el plan)
    ys = [p[1] for p in tr.v + fr.v]; k6 = 6.5 / (max(ys) - min(ys)); y0 = min(ys)
    tr.v = [(x * k6, (y - y0) * k6, z * k6) for x, y, z in tr.v]; fr.v = [(x * k6, (y - y0) * k6, z * k6) for x, y, z in fr.v]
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
    normales_follaje(o, .7)
    return L.construir(nombre, [o], {}, tris, ao_kw=dict(radio=1.0, rayos=16, fuerza=.5, suelo=.65))


# ---------------------------------------------------------------- farola de hielo

def farola_hielo(nombre='farola_hielo'):
    """Farola delgada de 3,2 m: poste de metal gris, cabezal pequeño de luz cálida y algo de nieve.
    Sustituye al obelisco azul de 11_ciudad_frio.py (que no se usa para este GLB)."""
    L.escena_nueva(); P = V.Malla()
    tubo(P, [(0, 0, 0), (0, .95, 0), (0, 3.0, 0)], [.085, .05, .034], 8)     # fuste cónico
    poste = P.objeto('poste', 'metal')
    base = V.Malla(); tubo(base, [(0, 0, 0), (0, .22, 0)], [.17, .15], 8)     # peana
    peana = base.objeto('peana', 'metal')
    # radios (semiejes) de las esferas: cabezal de luz cálida, casquete de nieve y montón de nieve en la peana
    luz = L.primitiva('ico', 'luz', (0, 3.07, 0), size=(.11, .07, .11), sub=2)
    nie = L.primitiva('ico', 'nieve', (.01, 3.15, 0), size=(.16, .035, .16), sub=2)
    nie2 = L.primitiva('ico', 'nieve', (.03, .2, -.02), size=(.14, .05, .13), sub=2)
    partes = [poste, peana, luz, nie, nie2]
    return L.construir(nombre, partes, {'metal': .5, 'nieve': .25}, 300, ao_kw=dict(radio=1.5, rayos=16, fuerza=.5, suelo=.6),
                       nieve=lambda p, n: .15 + .8 * L.suave(.5, .95, n.y))


ORDEN = {
    'farola_hielo': lambda: farola_hielo('farola_hielo'),
    'abeto_a': lambda: abeto('abeto_a', 11.5, 12, 11, 3.2, 41, tris=2400),
    'abeto_b': lambda: abeto('abeto_b', 9.5, 11, 11, 2.6, 42, tris=2400),
    'abeto_c': lambda: abeto('abeto_c', 7.0, 9, 11, 1.9, 43, tris=2400),
    'abeto_a_lod1': lambda: abeto('abeto_a_lod1', 11.5, 12, 11, 3.2, 41, lod=True, tris=340),
    'abeto_b_lod1': lambda: abeto('abeto_b_lod1', 9.5, 11, 11, 2.6, 42, lod=True, tris=340),
    'abeto_c_lod1': lambda: abeto('abeto_c_lod1', 7.0, 9, 11, 1.9, 43, lod=True, tris=340),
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


def _dilatar_color(rgb, a, pasos=10):
    """Extiende el color fuera del alfa para que el mip no oscurezca los bordes (sin halo negro)."""
    rgb = rgb.copy(); conocido = (a > .5).astype(np.float32)
    for _ in range(pasos):
        num = np.zeros_like(rgb); den = np.zeros(a.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                s = np.roll(np.roll(rgb * conocido[..., None], dy, 0), dx, 1)
                c = np.roll(np.roll(conocido, dy, 0), dx, 1)
                num += s; den += c
        falta = (conocido == 0) & (den > 0)
        rgb[falta] = num[falta] / den[falta][:, None]
        conocido = np.maximum(conocido, falta.astype(np.float32))
    return rgb


def rama_abeto(seed, W=512):
    """Rama de abeto como tarjeta: eje central, ramas a ambos lados con agujas, nieve en el borde de arriba.
    Base abajo de la celda, punta arriba (la v del atlas sube hacia la punta)."""
    from PIL import ImageDraw
    rg = np.random.default_rng(seed)
    M = Image.new('L', (W, W), 0); C = Image.new('RGB', (W, W), (0, 0, 0))
    dm, dc = ImageDraw.Draw(M), ImageDraw.Draw(C)
    caps = []                                        # trazos de nieve: borde superior de cada rama y aguja
    base = W * .985; tip = W * .02; cx = W / 2 + rg.uniform(-.03, .03) * W
    dm.polygon([(cx - W * .012, base), (cx + W * .012, base), (cx + W * .002, tip), (cx - W * .002, tip)], fill=255)
    dc.polygon([(cx - W * .012, base), (cx + W * .012, base), (cx + W * .002, tip), (cx - W * .002, tip)], fill=(44, 60, 56))
    n = int(rg.integers(22, 27))
    for k in range(n):
        t = (k + rg.uniform(-.25, .25)) / n; t = min(.98, max(.05, t))
        y = base + (tip - base) * t; x0 = cx + (rg.uniform(-.01, .01) * W)
        L = W * (.47 * (1 - t) ** .85 + .06) * rg.uniform(.85, 1.1)
        for lado in (-1, 1):
            a = math.radians(rg.uniform(38, 58))
            d = np.array([lado * math.sin(a), -math.cos(a)])
            p1 = np.array([x0, y]); p2 = p1 + d * L
            perp = np.array([-d[1], d[0]])
            wb = W * .038 * (1 - .4 * t)
            poly = [tuple(p1 + perp * wb), tuple(p2), tuple(p1 - perp * wb)]
            verde = rg.uniform(0, 1)
            # verde azulado oscuro: la nieve solo cubre una parte (si no, la copa sale blanca)
            col = (int(26 + 10 * verde), int(50 + 10 * verde), int(48 + 10 * verde))
            dm.polygon(poly, fill=255); dc.polygon(poly, fill=col)
            up = perp if perp[1] < 0 else -perp
            if rg.uniform(0, 1) < .9:                # nieve sobre el borde superior de cada rama
                caps.append((tuple(p1 + up * wb * .7 + d * L * .04), tuple(p1 + up * wb * .7 + d * L * rg.uniform(.6, .92)), max(3, int(wb * 1.0))))
            for s in range(12):                      # agujas laterales: dan volumen y silueta de abeto
                f = rg.uniform(.2, .95); pb = p1 + d * L * f
                dd = np.array([lado * math.sin(a + rg.uniform(.35, .7) * (1 if s % 2 else -1)), -math.cos(a + rg.uniform(.35, .7) * (1 if s % 2 else -1))])
                ln = L * (.55 - .2 * f) * rg.uniform(.8, 1.1)
                pe = pb + dd * ln; pw = W * .016 * (1 - f * .5)
                pp = np.array([-dd[1], dd[0]])
                pl = [tuple(pb + pp * pw), tuple(pe), tuple(pb - pp * pw)]
                dm.polygon(pl, fill=255); dc.polygon(pl, fill=col)
                upp = pp if pp[1] < 0 else -pp
                if rg.uniform(0, 1) < .6:
                    caps.append((tuple(pb + upp * pw * .6 + dd * ln * .08), tuple(pb + upp * pw * .6 + dd * ln * rg.uniform(.6, .85)), max(1, int(pw * .75))))
    S = Image.new('L', (W, W), 0); ds = ImageDraw.Draw(S)
    for a_, b_, w_ in caps: ds.line([a_, b_], fill=255, width=w_)
    m = np.asarray(M).astype(np.float32) / 255.
    c = np.asarray(C).astype(np.float32) / 255.
    nieve = (m > .5) & (np.asarray(S) > 127)         # solo donde hay agujas: la nieve se pega a la rama
    c[nieve] = np.array([.94, .96, .98])
    return m, c


def atlas_conifera(salida='conifera.webp'):
    """Atlas 4x4 de 256 px con ramas de abeto nevadas (sRGB medio de la copa ~ 60,85,80 con nieve visible)."""
    R = 256; out = np.zeros((4 * R, 4 * R, 4), np.float32)
    for k in range(16):
        m, c = rama_abeto(100 + k)
        im_a = Image.fromarray((m * 255).astype(np.uint8)).resize((R, R), Image.LANCZOS)
        im_c = Image.fromarray((c * 255).astype(np.uint8)).resize((R, R), Image.LANCZOS)
        a = np.asarray(im_a).astype(np.float32) / 255.
        rgb = np.asarray(im_c).astype(np.float32) / 255.
        a = np.clip(a * 1.2, 0, 1)                   # la cobertura sube un poco para que el mip no se coma las agujas
        rgb = _dilatar_color(rgb, a)
        i, j = k % 4, k // 4
        out[j * R:(j + 1) * R, i * R:(i + 1) * R, :3] = rgb
        out[j * R:(j + 1) * R, i * R:(i + 1) * R, 3] = a
    Image.fromarray((np.dstack([out[..., :3], out[..., 3]]) * 255 + .5).clip(0, 255).astype(np.uint8), 'RGBA').save(
        f'{L.OUT}/{salida}', quality=82, method=6)
    visible = out[..., 3] > .5
    print('ATLAS', salida, 'rgb medio (copa)', (out[..., :3][visible].mean(0) * 255).round(0), 'cobertura', round(float(visible.mean()), 3))


def regenerar_atlas():
    """escarcha.webp (ramitas escarchadas y flores). El atlas conifera lo hace atlas_conifera()."""
    ram = A.sprites('dry_branches_medium_01', [math.radians(k * 45) for k in range(8)], A.mat_escarcha, 1.0)
    for c in ram: c[..., :3] = np.clip(c[..., :3] * .6 + .4, 0, 1)
    flores = [A.flor_algodon(k) for k in range(8)]
    guardar_atlas(ram + flores, 'escarcha.webp')


if __name__ == '__main__':
    args = sys.argv[1:]
    if 'conifera' in args:
        atlas_conifera(); args = [a for a in args if a != 'conifera']
    if 'atlas' in args:
        regenerar_atlas(); args = [a for a in args if a != 'atlas']
    for n in (args or list(ORDEN)):
        ORDEN[n]()
        L.verificar(n)
