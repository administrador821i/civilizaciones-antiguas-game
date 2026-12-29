"""Atlas de follaje (albedo con oclusión + alfa) modelado y renderizado en Cycles.
Uso: python 01_atlas_hojas.py salida.png [px_por_celda]
Celdas 2x2: rama ancha A | rama ancha B / enredadera colgante | mata fina."""
import bpy, sys, math, random
import numpy as np
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[1]
PX = int(sys.argv[2]) if len(sys.argv) > 2 else 1024

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False
    s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'
    s.render.resolution_x = s.render.resolution_y = PX
    s.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.12; cam.location = (0, 0, 10)
    s.camera = cam
    return s

def material():
    m = bpy.data.materials.new('hoja'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1.0
    b.inputs['Specular IOR Level'].default_value = 0.0
    c = nt.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'col'
    nt.links.new(c.outputs[0], b.inputs['Base Color'])
    return m

class Mesh:
    def __init__(s): s.v = []; s.f = []; s.c = []
    def leaf(s, M, L, W, col, fold=0.35, curl=0.3):
        """hoja ovada con nervio central, doblada y curvada"""
        prof = [(0, .06), (.12, .55), (.3, .95), (.5, 1), (.7, .78), (.87, .4), (1, .02)]
        i0 = len(s.v)
        for t, w in prof:
            for side in (-1, -.5, 0, .5, 1):
                x = side * w * W; y = t * L
                z = abs(side) * w * W * fold - curl * L * t * t + 0.02 * L * math.sin(t * 22) * abs(side)
                s.v.append(M @ Vector((x, y, z)))
                k = 1.32 if side == 0 else (1.0 + 0.10 * math.sin(t * 30 + abs(side) * 5))
                s.c.append((col[0] * k, col[1] * k, col[2] * k, 1))
        for a in range(len(prof) - 1):
            for b in range(4):
                p = i0 + a * 5 + b; s.f.append((p, p + 1, p + 6, p + 5))
    def stem(s, pts, r0, r1, col):
        i0 = len(s.v); n = len(pts)
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            u = d.cross(Vector((0, 0, 1))); u = u.normalized() if u.length > .01 else Vector((1, 0, 0)); w = d.cross(u)
            r = r0 + (r1 - r0) * i / (n - 1)
            for k in range(5):
                a = k / 5 * math.tau; s.v.append(p + (u * math.cos(a) + w * math.sin(a)) * r); s.c.append((*col, 1))
        for i in range(n - 1):
            for k in range(5):
                a = i0 + i * 5 + k; b = i0 + i * 5 + (k + 1) % 5; s.f.append((a, b, b + 5, a + 5))
    def build(s, mat):
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in s.v], [], s.f)
        at = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array(s.c, 'f').ravel())
        me.materials.append(mat); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o)
        for p in me.polygons: p.use_smooth = True

def green(R, dark=0.0):
    base = R.choice([(.085, .20, .028), (.11, .25, .035), (.065, .165, .03), (.15, .29, .04), (.19, .32, .05)])
    k = R.uniform(.8, 1.25) * (1 - dark)
    return tuple(x * k for x in base)

def branch(m, R, p, ang, length, L, W, depth, z, tilt=0.0, dens=1.0):
    """rama con hojas alternas y ramitas laterales"""
    pts = []; n = 9; a = ang; q = Vector(p)
    for i in range(n):
        pts.append(q.copy()); a += R.uniform(-.13, .13) + tilt / n
        q = q + Vector((math.cos(a), math.sin(a), 0)) * length / (n - 1)
        q.z = z + .05 * math.sin(i)
    m.stem(pts, .011 * (depth + 1), .004, (.10, .065, .03))
    cnt = int(length / L * 3.6 * dens)
    for i in range(cnt):
        t = (i + .6) / cnt; k = min(int(t * (n - 1)), n - 2); f = t * (n - 1) - k
        c = pts[k].lerp(pts[k + 1], f); d = pts[k + 1] - pts[k]; da = math.atan2(d.y, d.x)
        side = 1 if i % 2 else -1
        la = da + side * R.uniform(.5, 1.25) - math.pi / 2
        s = R.uniform(.7, 1.15) * (1 - .3 * t)
        M = Matrix.Translation(c + Vector((0, 0, R.uniform(-.1, .1)))) @ Euler((R.uniform(-.55, .55), R.uniform(-.7, .7), la)).to_matrix().to_4x4()
        m.leaf(M, L * s, W * s, green(R, max(0, -z) * .55), R.uniform(.15, .5), R.uniform(.05, .45))
    if depth > 0:
        for j in range(5):
            t = .12 + j * .17; k = int(t * (n - 1)); side = 1 if j % 2 else -1
            branch(m, R, pts[k], a * 0 + ang + side * R.uniform(.5, 1.0), length * R.uniform(.45, .62) * (1 - t * .45), L, W, depth - 1, z + R.uniform(-.12, .14), 0, dens)

def cell(kind):
    s = reset(); mat = material(); m = Mesh(); R = random.Random(kind * 17 + 5)
    if kind in (0, 1):
        for layer, z in ((0, -.6), (1, -.2), (2, .2)):
            for j in range(4 if layer < 2 else 3):
                a = math.pi / 2 + (j - 1.5) * .52 + R.uniform(-.12, .12)
                branch(m, R, (0.0, -.93, z), a, R.uniform(1.25, 1.62) * (1 - abs(a - math.pi / 2) * .26), .17 if kind == 0 else .135, .055 if kind == 0 else .05, 1, z)
    elif kind == 2:   # enredadera colgante (de arriba abajo)
        for j in range(15):
            x = -.80 + j * .114 + R.uniform(-.03, .03); ln = R.uniform(.85, 1.78)
            branch(m, R, (x, .95, R.uniform(-.4, .3)), -math.pi / 2 + R.uniform(-.06, .06), ln, .125, .052, 0, R.uniform(-.4, .3), 0, 1.5)
    else:             # mata fina redondeada
        for j in range(34):
            a = math.pi / 2 + R.uniform(-1.25, 1.25); z = R.uniform(-.6, .4)
            branch(m, R, (R.uniform(-.22, .22), -.93, z), a, R.uniform(.9, 1.7) * (1 - abs(a - math.pi / 2) * .3), .10, .036, 0, z, R.uniform(-.4, .4), 1.25)
    m.build(mat)
    s.render.filepath = f'{OUT}.{kind}.png'; bpy.ops.render.render(write_still=True)

for k in range(4): cell(k)
from PIL import Image, ImageFilter
from scipy import ndimage
A = Image.new('RGBA', (PX * 2, PX * 2))
for k in range(4): A.paste(Image.open(f'{OUT}.{k}.png').convert('RGBA'), ((k % 2) * PX, (k // 2) * PX))
a = np.array(A)
# dilata el color bajo el alfa para que los mipmaps no saquen halos
ix = ndimage.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True)
rgb = a[..., :3][ix[0], ix[1]]
Image.fromarray(np.dstack([rgb, a[..., 3]])).save(OUT)
