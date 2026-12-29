"""Árboles frondosos (tronco + copa de tarjetas de hoja), matas, enredadera, y versiones ligeras de
helechos, hierba y rocas fotoescaneadas de Poly Haven (CC0). COLOR_0: r=oclusión, g=peso de viento.
Uso: python 03_vegetacion.py carpeta_polyhaven salida.glb"""
import bpy, sys, math, random, glob, os
import numpy as np
from mathutils import Vector, Matrix, noise
PH, OUT = sys.argv[1:3]; T = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection
mats = {}
def mat(n):
    if n not in mats:
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        nt.links.new(vc.outputs[0], nt.nodes['Principled BSDF'].inputs[0]); mats[n] = m
    return mats[n]

class M:
    def __init__(s): s.v, s.n, s.uv, s.c, s.f = [], [], [], [], []
    def add(s, p, n, uv, c): s.v.append(p); s.n.append(n); s.uv.append(uv); s.c.append((*c, 0, 1)); return len(s.v) - 1
    def obj(s, name, material):
        """coordenadas Y arriba -> Blender"""
        z = lambda p: (p[0], -p[2], p[1])
        me = bpy.data.meshes.new(name); me.from_pydata([z(p) for p in s.v], [], s.f)
        uv = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', li)
        uv.data.foreach_set('uv', np.array([s.uv[i] for i in li], 'f').ravel())
        c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.array(s.c, 'f').ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set([Vector(z(s.n[i])).normalized() for i in li])
        me.materials.append(mat(material)); o = bpy.data.objects.new(name, me); COL.objects.link(o); print('MALLA', name, len(s.v), len(me.loops) // 4 * 2); return o

CELL = [(0, .5), (.5, .5), (0, 0), (.5, 0)]   # esquina uv (abajo-izq) de cada celda del atlas
def card(m, base, up, side, size, cell, cen, ao, bend=.25, wind=(.3, 1), flat=.0, hang=False):
    """tarjeta de 2x2 tramos curvada; normales esféricas respecto al centro de la copa"""
    cu, cv = CELL[cell]; nn = side.cross(up).normalized(); ids = []; e = .006
    for i in range(3):
        for j in range(3):
            t, s_ = i / 2, j / 2 - .5
            p = base + up * (t * size) + side * (s_ * size) + nn * (-bend * size * (t * t * .5 + (s_ * 2) ** 2 * .28))
            n = (p - cen); n = (n.normalized() * (1 - flat) + nn * .15 + Vector((0, 1, 0)) * (.35 + flat)).normalized()
            vv = (1 - t) if hang else t
            ids.append(m.add(tuple(p), tuple(n), (cu + e + (j / 2) * (.5 - 2 * e), cv + e + vv * (.5 - 2 * e)), (min(1, ao * (.72 + .4 * t)), wind[0] + (wind[1] - wind[0]) * t)))
    for i in range(2):
        for j in range(2): a = ids[i * 3 + j]; m.f.append((a, a + 1, a + 4, a + 3))

def limb(m, pts, r0, r1, R, n=9, flare=0.0):
    L = 0; prev = None; u = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if u is None: u = d.cross(Vector((.3, .1, 1))).normalized()
        u = (u - d * u.dot(d)).normalized(); w = d.cross(u); t = i / (len(pts) - 1); r = r0 + (r1 - r0) * t ** .8
        if i: L += (p - pts[i - 1]).length
        row = []
        for k in range(n + 1):
            a = k / n * T; q = u * math.cos(a) + w * math.sin(a)
            rr = r * (1 + .10 * math.sin(a * 5 + t * 3)) * (1 + flare * max(0, 1 - t * 5) * (1 + .5 * math.sin(a * 5)))
            row.append(m.add(tuple(p + q * rr), tuple(q), (k / n * max(1, round(r0 * 5)), L * .55), (.55 + .45 * min(1, L / 1.2) if flare else .75, t * .15 if not flare else 0)))
        if prev:
            for k in range(n): m.f.append((prev[k], prev[k + 1], row[k + 1], row[k])[::-1])
        prev = row

def arbol(name, H, crown, trunk_h, r0, lobes, per, size, seed, spread=1.0, lean=.0):
    R = random.Random(seed); tr, le = M(), M()
    top = Vector((lean, trunk_h, R.uniform(-.2, .2))); pts = [Vector((0, -.35, 0)).lerp(top, i / 7) + Vector((math.sin(i * .9 + seed) * .13, 0, math.cos(i * 1.1 + seed) * .11)) * (i / 7 + .15) for i in range(8)]
    limb(tr, pts, r0, r0 * .62, R, 12, .75)
    cen = Vector((lean * 1.3, trunk_h + (H - trunk_h) * .42, 0)); LB = []
    for i in range(lobes):
        a = i * 2.39996 + R.uniform(-.3, .3); f = i / max(1, lobes - 1); el = (1 - f) * .95 + .08
        q = crown * (.70 * math.sqrt(f) + .08) * spread
        c = Vector((lean * 1.3 + math.cos(a) * q, trunk_h + (H - trunk_h) * (.30 + .52 * (1 - f ** 1.3)) + R.uniform(-.25, .3), math.sin(a) * q))
        rr = crown * R.uniform(.36, .50); LB.append((c, rr))
        s = pts[-1] if i % 3 else pts[-2]; mid = s.lerp(c, .45) + Vector((R.uniform(-.3, .3), -.35 + R.uniform(0, .5), R.uniform(-.3, .3)))
        bz = [s * (1 - t) ** 2 + mid * 2 * t * (1 - t) + c * t * t for t in [k / 7 for k in range(8)]]
        limb(tr, bz, r0 * R.uniform(.34, .46), .035, R, 7)
        for b in range(3):
            d = Vector((R.gauss(0, 1), R.gauss(.4, .7), R.gauss(0, 1))).normalized(); p0 = bz[4 + b % 3]
            limb(tr, [p0 + d * rr * .85 * t + Vector((0, .15 * t * t, 0)) for t in (0, .33, .66, 1)], r0 * .13, .015, R, 5)
    for c, rr in LB:
        for k in range(per):
            y = 1 - 2 * (k + .5) / per; a = k * 2.39996 + R.random(); q = math.sqrt(1 - y * y)
            d = Vector((math.cos(a) * q, y * .82, math.sin(a) * q)); p = c + d * rr * R.uniform(.45, .92)
            if any((p - c2).length < r2 * .42 for c2, r2 in LB if c2 is not c): continue
            up = (d + Vector((R.gauss(0, .35), .25 + R.gauss(0, .3), R.gauss(0, .35)))).normalized()
            sd = up.cross(Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1)))).normalized()
            out = (p - cen).length / (crown * 1.1); ao = min(1, .30 + .42 * min(1, out) + .32 * (d.y * .5 + .5))
            sz = size * R.uniform(.78, 1.22)
            card(le, p - up * sz * .42, up, sd, sz, R.choice((0, 1)), cen, ao, R.uniform(.1, .5), (.35, 1))
    tr.obj(name + '__corteza', 'corteza'); le.obj(name + '__hoja', 'hoja')

arbol('arbol_a', 10.5, 4.7, 3.7, .42, 13, 26, 2.05, 1)
arbol('arbol_b', 8.6, 5.0, 3.2, .36, 12, 25, 1.95, 2, 1.12, .7)
arbol('arbol_c', 12.0, 4.0, 4.6, .38, 13, 25, 2.0, 5, .85, -.3)

def mata(name, n, size, cell, seed, h=.5, r=.5):
    R = random.Random(seed); m = M(); cen = Vector((0, .05, 0))
    for i in range(n):
        a = i * 2.39996; q = r * math.sqrt((i + .3) / n); el = R.uniform(.35, 1.25) * (1 - q / r * .55)
        up = Vector((math.cos(a) * q / r, el, math.sin(a) * q / r)).normalized(); sd = up.cross(Vector((R.gauss(0, 1), .2, R.gauss(0, 1)))).normalized()
        p = Vector((math.cos(a) * q * .55, -.10 + R.uniform(0, h * .35), math.sin(a) * q * .55)); sz = size * R.uniform(.75, 1.2)
        card(m, p, up, sd, sz, cell if R.random() < .75 else (0 if cell == 3 else 3), cen, .55 + .45 * (p.y / h if h else 1), R.uniform(.1, .45), (0, .5))
    m.obj(name, 'hoja')
mata('mata', 11, .95, 1, 3); mata('arbusto', 26, 1.25, 0, 4, 1.0, .8); mata('arbusto_fino', 22, 1.35, 3, 6, .8, .6)
m = M(); R = random.Random(8)     # cortina colgante: cuelga hacia -Y y mira a +X
for i in range(3):
    s = 1.0; card(m, Vector((.05 + i * .05, .10, (i - 1) * .33)), Vector((.10, -1, 0)).normalized(), Vector((.15 * (i - 1), 0, 1)).normalized(), s * R.uniform(.85, 1.15), 2, Vector((-1, -.6, 0)), .9, .12, (0, .35), 0, True)
m.obj('cortina', 'hoja')
m = M()                            # hiedra pegada a un tubo: racimo corto en todas direcciones
for i in range(9):
    a = i * 2.39996; d = Vector((math.cos(a), R.uniform(-.5, .6), math.sin(a))).normalized(); card(m, d * -.08, d, d.cross(Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1)))).normalized(), .82 * R.uniform(.8, 1.2), i % 2, Vector((0, -.1, 0)), .85, .4, (0, .2))
m.obj('hiedra', 'hoja')

def scan(asset, picks, tris, wind, sink=0.0, norm=None):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{asset}/{asset}.gltf'); new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type != 'MESH' or not any(o.name.startswith(p) for p in picks): continue
        me = o.data; me.transform(o.matrix_world.to_3x3().to_4x4()); n = len(me.polygons)
        if n > tris:
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = tris / n; bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        lo, hi = co.min(0), co.max(0); co[:, :2] -= (lo[:2] + hi[:2]) / 2 if norm else 0; co[:, 2] -= lo[2] if norm else 0
        if norm: co /= max(hi - lo)
        me.vertices.foreach_set('co', co.ravel()); hh = max(1e-3, co[:, 2].max())
        while me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
        c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); t = np.clip(co[:, 2] / hh, 0, 1)
        c.data.foreach_set('color', np.stack([np.clip(.45 + .75 * t, 0, 1) if wind else np.ones_like(t), t * wind, t * 0, t * 0 + 1], 1).astype('f').ravel())
        me.materials.clear(); me.materials.append(mat(asset)); q = bpy.data.objects.new(asset + '__' + o.name.split('.')[0], me); COL.objects.link(q)
        print('SCAN', q.name, n, '->', len(me.polygons), 'dim', (hi - lo).round(2))
    for o in new: bpy.data.objects.remove(o)
scan('fern_02', ['fern_02_a', 'fern_02_b', 'fern_02_c'], 1300, .6)
scan('weed_plant_02', ['weed_plant_02_a', 'weed_plant_02_c', 'weed_plant_02_d'], 900, .4)
scan('anthurium_botany_01', ['anthurium_botany_01_a', 'anthurium_botany_01_c'], 1500, .3)
scan('grass_medium_01', ['grass_medium_01_mid_a', 'grass_medium_01_mid_b', 'grass_medium_01_mid_c', 'grass_medium_01_small_a', 'grass_medium_01_small_b'], 620, 1.0)
scan('grass_bermuda_01', ['grass_bermuda_01_seedling'], 400, .6)
scan('shrub_sorrel_01', ['shrub_sorrel_01_a', 'shrub_sorrel_01_d', 'shrub_sorrel_01_e'], 700, .4)
scan('dandelion_01', ['dandelion_01_c', 'dandelion_01_d', 'dandelion_01_e'], 600, .3)
scan('rock_moss_set_01', ['rock_moss_set_01_rock01', 'rock_moss_set_01_rock02', 'rock_moss_set_01_rock03', 'rock_moss_set_01_rock05'], 700, 0, norm=1)
scan('rock_moss_set_02', ['rock_moss_set_02_rock08', 'rock_moss_set_02_rock10', 'rock_moss_set_02_rock12'], 700, 0, norm=1)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_image_format='NONE')
