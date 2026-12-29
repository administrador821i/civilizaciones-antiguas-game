"""Cúmulos volumétricos de Gliese 667 C c: cuatro nubes con densidad OpenVDB renderizadas en Cycles a un atlas 2x2 con transparencia.
Uso: python 06_nubes.py carpeta_salida [muestras]"""
import bpy, sys, os, math, tempfile, glob
import numpy as np
from PIL import Image
sys.path[:0] = glob.glob(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(bpy.__file__)))), 'python/lib/python*/site-packages'))
import openvdb as vdb  # viene dentro de Blender
OUT = sys.argv[1]; MUESTRAS = int(sys.argv[2]) if len(sys.argv) > 2 else 48
TMP = tempfile.mkdtemp(); NX, NY, NZ = 176, 96, 88

def ruido(forma, celdas, rg):
    g = rg.random([c + 2 for c in celdas]).astype('f'); ejes = [np.linspace(0, c, n, endpoint=False) for c, n in zip(celdas, forma)]
    i = [e.astype(int) for e in ejes]; f = [(lambda t: t * t * (3 - 2 * t))(e - k) for e, k in zip(ejes, i)]; o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[0] if a else 1 - f[0])[:, None, None] * (f[1] if b else 1 - f[1])[None, :, None] * (f[2] if c else 1 - f[2])[None, None, :]
                o = o + g[np.ix_(i[0] + a, i[1] + b, i[2] + c)] * w
    return o
def nube(semilla, ancho, alto, bultos):
    rg = np.random.default_rng(semilla); X, Y, Z = np.meshgrid(np.linspace(-1, 1, NX), np.linspace(-.55, .55, NY), np.linspace(0, 1, NZ), indexing='ij')
    fbm = sum(ruido((NX, NY, NZ), (7 * 2 ** k, 4 * 2 ** k, 4 * 2 ** k), rg) * .5 ** k for k in range(5)) / 1.94
    bil = sum(np.abs(ruido((NX, NY, NZ), (9 * 2 ** k, 5 * 2 ** k, 5 * 2 ** k), rg) * 2 - 1) * .5 ** k for k in range(4)) / 1.87
    d = np.full(X.shape, 9., 'f')
    for i in range(bultos):  # coliflor: bultos grandes al centro y pequeños hacia los bordes
        t = rg.uniform(-1, 1); r = (.17 + .17 * (1 - abs(t)) ** 1.2) * rg.uniform(.7, 1.15); cx = t * ancho; cz = .16 + max(0, (1 - abs(t) ** 1.6)) * alto * rg.uniform(.15, 1)
        d = np.minimum(d, np.sqrt((X - cx) ** 2 + (Y - rg.uniform(-.2, .2)) ** 2 + ((Z - cz) * 1.05) ** 2) - r)
    d += (fbm - .5) * .30 + (bil - .35) * .13; base = np.clip((Z - .10 - (fbm - .5) * .10) / .07, 0, 1)
    borde = np.clip((.93 - np.abs(X)) / .1, 0, 1) * np.clip((.52 - np.abs(Y)) / .06, 0, 1) * np.clip((.97 - Z) / .06, 0, 1)
    return (np.clip(-d / .055, 0, 1) * base * borde).astype('f')

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = MUESTRAS; c.use_denoising = True; c.volume_bounces = 10; c.max_bounces = 12; c.volume_step_rate = 1.0
sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 1024, 512; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .56, .78, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
so = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); so.data.energy = 7.5; so.data.color = (1, .93, .82); so.data.angle = .02; so.rotation_euler = (math.radians(38), math.radians(34), 0); sc.collection.objects.link(so)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, -5, .47); cam.rotation_euler = (math.radians(90), 0, 0)
m = bpy.data.materials.new('nube'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); s = nt.nodes.new('ShaderNodeVolumePrincipled'); s.inputs['Density'].default_value = 34; s.inputs['Anisotropy'].default_value = .45; s.inputs['Color'].default_value = (.985, .985, .985, 1)
nt.links.new(s.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs['Volume'])
atlas = np.zeros((1024, 2048, 4), 'u1')
for k, (sem, an, al, n) in enumerate([(3, .62, .50, 26), (11, .74, .30, 30), (23, .48, .62, 24), (31, .70, .20, 24)]):
    g = vdb.FloatGrid(); g.copyFromArray(nube(sem, an, al, n)); g.name = 'density'; g.gridClass = vdb.GridClass.FOG_VOLUME
    t = vdb.createLinearTransform([[2 / NX, 0, 0, 0], [0, 1.1 / NY, 0, 0], [0, 0, 1 / NZ, 0], [-1, -.55, 0, 1]]); g.transform = t
    f = f'{TMP}/n{k}.vdb'; vdb.write(f, g); v = bpy.data.volumes.new(f'n{k}'); v.filepath = f; v.materials.append(m); o = bpy.data.objects.new(f'n{k}', v); sc.collection.objects.link(o)
    sc.render.filepath = f'{TMP}/n{k}.png'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
    atlas[(k // 2) * 512:(k // 2) * 512 + 512, (k % 2) * 1024:(k % 2) * 1024 + 1024] = np.array(Image.open(f'{TMP}/n{k}.png').convert('RGBA')); print('NUBE', k, flush=True)
os.makedirs(OUT, exist_ok=True); Image.fromarray(atlas).save(f'{OUT}/cumulos.webp', quality=86, method=5, exact=True)
