"""Formaciones rocosas del resto de Gliese 667 C c: aguja, arco, acantilado y pared de cascada (GLB con AO por vértice),
y la textura de roca que comparten.
Uso: python 05_formaciones.py carpeta_descargas carpeta_salida [pieza ...]   (descarga previa: 00_descargar_polyhaven.py t:cliff_side)"""
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from PIL import Image
PH, OUT = sys.argv[1:3]; SOLO = sys.argv[3:]; os.makedirs(OUT, exist_ok=True)

# textura: cliff_side virada a caliza gris; normal en RG y rugosidad en B, como el resto del suelo
def lee(n, m='RGB'): return np.array(Image.open(f'{PH}/t/cliff_side_{n}.jpg').convert(m).resize((1024, 1024), Image.LANCZOS))
d = lee('diff').astype('f'); g = d @ np.array([.4, .45, .15], 'f'); d = (g[..., None] * .82 + d * .18) * np.array([1.06, 1.02, .94], 'f') * 1.12
h = lee('disp', 'L'); nr = lee('nor'); nr[..., 2] = lee('rough', 'L')
Image.fromarray(np.dstack([d.clip(0, 255).astype('u1'), np.maximum(h, 1)])).save(f'{OUT}/roca.webp', quality=84, method=5, exact=True)
Image.fromarray(nr).save(f'{OUT}/roca_n.webp', quality=88, method=5)

R = random.Random(667)
def bloque(c, s, giro=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=(R.uniform(-.09, .09), R.uniform(-.09, .09), giro + R.uniform(-.25, .25))); bpy.context.object.scale = s
def aguja():
    for i in range(11):  # sillares que menguan con la altura, algo descentrados
        t = i / 10; r = 5.0 * (1 - t) ** .85 + .75; bloque((math.sin(i * 1.7) * .5 * (1 - t), math.cos(i * 2.3) * .45 * (1 - t), -1.6 + 13.4 * t), (r, r * R.uniform(.72, .95), 2.1), i * .5)
    for i in range(5): a = i * 1.3; bloque((math.cos(a) * 2.5, math.sin(a) * 2.2, -.4), (2.4, 2.0, R.uniform(1.8, 4.6)), a)
def arco():
    for i in range(15):
        a = math.pi * i / 14; w = 1.9 + 1.5 * abs(math.cos(a)) ** 2; bloque((math.cos(a) * 5.0, math.sin(i) * .25, -1.2 + math.sin(a) * 6.9), (w * 1.05, w * 1.15 + .5, w), 0)
    for sx in (-1, 1):
        for i in range(4): bloque((sx * R.uniform(4.6, 6.6), R.uniform(-1.6, 1.6), -.5), (2.4, 2.2, R.uniform(1.6, 3.6)), i)
def acantilado(muesca=False):
    for i in range(13):
        x = -6.2 + 12.4 * i / 12; b = abs(x) / 6.2; alto = 9.6 - 3.8 * b ** 2 + R.uniform(-.7, .7)
        if muesca and abs(x) < 1.3: alto = 7.9
        fondo = -.5 if muesca and abs(x) < 1.3 else 0
        for k in range(3): z0 = -1.6 + (alto + 1.6) * k / 3; bloque((x, .9 - fondo + k * .45 + R.uniform(-.25, .25), z0 + (alto + 1.6) / 6), (1.75, 4.6 - k * .7, (alto + 1.6) / 3 + .5), 0)
    for i in range(9):  # derrubios al pie, dejando libre la caída del agua
        x = R.uniform(-6.5, 6.5)
        if not (muesca and abs(x) < 2.2): bloque((x, R.uniform(-2.7, -1.4), -.3), (R.uniform(1, 2.2), R.uniform(1, 2), R.uniform(.9, 2.4)), i)
def macizo():
    """Sierra al oeste de la capital: agujas, arco que se atraviesa volando y pared de la gran cascada (cae hacia -Y)"""
    R.seed(4421)
    def torre(x, y, r, alto, n=7):
        dx = R.uniform(-3, 3)
        for i in range(n):
            t = i / (n - 1); q = r * (1.25 - t ** .8 * .95); bloque((x + R.uniform(-.1, .1) * r + t * dx, y + R.uniform(-.1, .1) * r, -6 + (alto + 6) * t), (q * 1.9, q * R.uniform(1.5, 1.9), (alto + 6) / n * 1.35), i * .6)
    for i in range(15):  # pared de la cascada, con la cresta casi llana
        x = 6 + 28 * i / 14; b = max(0, abs(x - 20) - 9) / 6; alto = 29.5 - 4 * b ** 2 + (R.uniform(.5, 3.5) if b else 0)
        for k in range(4): z0 = -6 + (alto + 6) * k / 4; bloque((x, 7 + k * .5 + R.uniform(-.5, .5), z0 + (alto + 6) / 8), (4.0, 17 - k * 1.0, (alto + 6) / 4 + 1), 0)
    for i in range(17):  # lomo trasero, abierto detrás del arco
        x = -40 + 84 * i / 16
        if -23 < x < -3: continue
        alto = 33 - .010 * (x - 6) ** 2 + R.uniform(-4, 5); bloque((x, 21 + R.uniform(-2, 2), alto / 2 - 3), (8.5, 15, alto + 6), 0); bloque((x, 13, alto * .3 - 3), (7, 14, alto * .6 + 6), 0) if x < -20 or x > 34 else None
    for i in range(17):  # arco
        a = math.pi * i / 16; w = 5.2 + 3.4 * math.cos(a) ** 2; bloque((-13 + math.cos(a) * 11.5, 5 + math.sin(i * 1.3) * .6, -2 + math.sin(a) * 21), (w, w * 1.7, w), 0)
    for x, y, r_, h_ in ((-38, 0, 5, 38), (-31, -6, 4.2, 27), (-26, 3, 5, 46), (-42, 10, 5, 30), (-30, 14, 5.5, 40), (-1, 12, 5, 43), (4, 3, 4, 33), (12, 20, 4.5, 45), (30, 18, 5, 41), (36, 5, 5, 34), (41, 12, 4.4, 26), (22, 24, 5, 39), (38, -3, 3.4, 18)): torre(x, y, r_, h_)
    for i in range(26):  # derrubios, dejando libre la poza
        x = R.uniform(-44, 44); q = R.uniform(1.6, 5)
        if not 7 < x < 33 and not -20 < x < -6: bloque((x, R.uniform(-9, -1), R.uniform(-2, 1)), (q * 1.3, q, q * R.uniform(.8, 1.7)), i)
def pieza(nombre, f, tris, k=1.0):
    if SOLO and nombre not in SOLO: return
    bpy.ops.wm.read_factory_settings(use_empty=True); f()
    bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = bpy.data.objects[0]; bpy.ops.object.join(); o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for t, kw in (('REMESH', dict(mode='VOXEL', voxel_size=.16 * k)), ('SMOOTH', dict(factor=.5, iterations=3))):
        md = o.modifiers.new(t, t); [setattr(md, k, v) for k, v in kw.items()]; bpy.ops.object.modifier_apply(modifier=t)
    for v in o.data.vertices:  # estratos horizontales, fracturas y desgaste
        p, n = v.co / k, v.normal; q = p * .55 + Vector((nombre.__len__() * 3.1, 0, 0)); lado = 1 - abs(n.z)
        estrato = noise.noise(Vector((p.x * .12, p.y * .12, p.z * 1.9 + noise.noise(p * .25) * 1.4)))
        if k > 1:  # paredes altas: canales verticales y grietas en vez de estratos marcados
            v.co += n * (lado * (abs(noise.noise(Vector((v.co.x * .30, v.co.y * .30, v.co.z * .045)))) * 3.4 + abs(noise.noise(Vector((v.co.x * .75, v.co.y * .75, v.co.z * .12 + 9)))) * 1.7 - 1.5)
                         + noise.fractal(v.co * .16, 1.0, 2.1, 5) * 1.5 + (abs(noise.noise(v.co * .5)) - .25) * -.9 + estrato * .35 * lado); continue
        v.co += n * (noise.fractal(q, 1.0, 2.1, 5) * .42 + (abs(noise.noise(p * .8)) - .25) * -.5 + estrato * .38 * lado) * (k ** .8)
    md = o.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tris / (len(o.data.polygons) * 2)); bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); rg = np.random.default_rng(3); D = rg.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        n = v.normal; a = sum(1 for e in D if bvh.ray_cast(v.co + n * .05 * k, Vector(e if e @ np.array(n) > 0 else -e), 3.5 * k)[0] is None) / 40
        c.data[i].color = (.25 + .75 * a, 0, 0, 1)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); m = bpy.data.materials.new('risco'); me.materials.clear(); me.materials.append(m); o.name = nombre
    print('PIEZA', nombre, len(me.polygons), [round(x, 1) for x in o.dimensions])
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{nombre}.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_image_format='NONE', export_texcoords=False)
pieza('aguja', aguja, 3600); pieza('arco', arco, 3800); pieza('acantilado', acantilado, 4200); pieza('cascada', lambda: acantilado(True), 4200); pieza('macizo', macizo, 30000, 3.2)
