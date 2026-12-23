"""Atlas con alfa de la vegetación nevada (1024 px, 4x4 celdas de 256):
  conifera.webp: ramas de fir_tree_01 / pine_tree_01 / fir_sapling (Poly Haven, CC0) renderizadas con nieve encima.
  escarcha.webp: ramitas de dry_branches_medium_01 escarchadas y 8 flores de algodón (procedural).
Uso: python 04_atlas.py. Requiere red (curl a Poly Haven)."""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
import bpy
from mathutils import Vector
from PIL import Image

R = 256; TMP = L.WORK + '/atlas'; os.makedirs(TMP, exist_ok=True)

def mat_nieve_pino():
    """Material de render: verde oscuro en la base, blanco donde la normal mira hacia arriba (nieve)."""
    m = bpy.data.materials.new('atlas_nieve'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfDiffuse')
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = .25; ramp.color_ramp.elements[1].position = .7
    ramp.color_ramp.elements[0].color = (.07, .18, .09, 1); ramp.color_ramp.elements[1].color = (.92, .95, .98, 1)
    nt.links.new(geo.outputs['Normal'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Color']); nt.links.new(bsdf.outputs[0], out.inputs[0])
    return m

def mat_escarcha():
    m = bpy.data.materials.new('atlas_escarcha'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfDiffuse')
    bsdf.inputs['Color'].default_value = (.80, .88, .96, 1); nt.links.new(bsdf.outputs[0], out.inputs[0])
    return m

def configurar_render():
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24
    sc.cycles.use_denoising = False; sc.render.resolution_x = R; sc.render.resolution_y = R
    sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    bpy.ops.object.camera_add(location=(0, -7, .5), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.25; sc.camera = cam
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(20))); bpy.context.object.data.energy = 3.0

def sprites(asset, angulos, mat_fn, altura=1.0):
    """Renderiza un activo de Poly Haven a varios ángulos; devuelve lista de arrays RGBA (R x R)."""
    L.escena_nueva(); material = mat_fn()
    o = L.importar_ph(asset, altura, centrar=True)
    configurar_render()
    o.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.material_override = material
    out = []
    for k, a in enumerate(angulos):
        o.rotation_euler.z = a
        ruta = f'{TMP}/{asset}_{k}.png'; bpy.context.scene.render.filepath = ruta
        bpy.ops.render.render(write_still=True)
        out.append(np.asarray(Image.open(ruta).convert('RGBA')).astype(np.float32) / 255.)
    return out

def dilatar(rgb, a, pasos=12):
    """Rellena el color bajo el alfa cero con el color vecino (sin halo oscuro al filtrar)."""
    rgb = rgb.copy(); m = a >= .5
    for _ in range(pasos):
        acc = np.zeros_like(rgb); cnt = np.zeros(a.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sm = np.roll(np.roll(rgb * m[..., None], dy, 0), dx, 1); sc = np.roll(np.roll(m.astype(np.float32), dy, 0), dx, 1)
            acc += sm; cnt += sc
        nuevo = (cnt > 0) & ~m
        rgb[nuevo] = acc[nuevo] / cnt[nuevo][:, None]; m = m | nuevo
    return rgb

def atlas(celdas, salida):
    """celdas: lista de 16 arrays RGBA R x R (se rellenan o se repiten)."""
    A = np.zeros((4 * R, 4 * R, 4), np.float32)
    for k, c in enumerate(celdas[:16]):
        i, j = k % 4, k // 4
        A[j * R:(j + 1) * R, i * R:(i + 1) * R] = c
    rgb = dilatar(A[..., :3], A[..., 3])
    img = np.dstack([rgb, A[..., 3]])
    Image.fromarray((img * 255 + .5).astype(np.uint8), 'RGBA').save(f'{L.OUT}/{salida}', quality=90, method=6)
    print('ATLAS', salida, img.shape, 'opacidad media', round(float(A[..., 3].mean()), 3))

def flor_algodon(seed):
    """Flor de algodón: cabeza de penachos blancos suaves sobre un tallo fino (procedural)."""
    rg = np.random.default_rng(seed); img = np.zeros((R, R, 4), np.float32)
    yy, xx = np.mgrid[0:R, 0:R] / R
    tallo = (np.abs(xx - .5) < .012) & (yy > .45)
    img[tallo] = (.25, .40, .22, 1)
    for _ in range(26):
        cx, cy = .5 + rg.normal(0, .09), .35 + rg.normal(0, .09); r = rg.uniform(.04, .09)
        d = np.hypot(xx - cx, yy - cy); m = d < r
        tex = .85 + .15 * rg.random()
        img[m, :3] = (tex, tex, tex * .98); img[m, 3] = 1
    return img

if __name__ == '__main__':
    arbol = sprites('fir_tree_01', [math.radians(k * 60) for k in range(6)], mat_nieve_pino, 1.0)
    arbol += sprites('pine_tree_01', [math.radians(30 + k * 60) for k in range(6)], mat_nieve_pino, 1.0)
    arbol += sprites('fir_sapling_medium', [math.radians(k * 90) for k in range(4)], mat_nieve_pino, 1.0)
    atlas(arbol, 'conifera.webp')
    rama = sprites('dry_branches_medium_01', [math.radians(k * 45) for k in range(8)], mat_escarcha, 1.0)
    for c in rama: c[..., :3] = np.clip(c[..., :3] * .6 + .4, 0, 1)   # ramitas: tono escarchado
    flores = [flor_algodon(k) for k in range(8)]
    atlas(rama + flores, 'escarcha.webp')
