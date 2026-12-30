"""Renders de muestra (Cycles, bajo coste) de modelos GLB del mundo frío con sus texturas reales.
Uso: python render_muestras.py salida.png modelo1 [modelo2 ...]   (los modelos son los nombres de assets/blender/gliese_163d)
Variables opcionales: RM_SPP (muestras, 32), RM_RES (ancho, 640)."""
import sys, os, math
import bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
from PIL import Image

TEX = '/tmp/claude-0/-home-user/2b5d7e29-7588-57d4-b769-6c85d5a68bcb/scratchpad/w163/png'
os.makedirs(TEX, exist_ok=True)
def png(nombre):
    """Las texturas webp se convierten a png para cargarlas en Blender."""
    dst = f'{TEX}/{nombre}.png'
    if not os.path.exists(dst):
        Image.open(f'{L.OUT}/{nombre}.webp').convert('RGB').save(dst)
    return dst
def png_n(nombre):
    dst = f'{TEX}/{nombre}_n.png'
    if not os.path.exists(dst): Image.open(f'{L.OUT}/{nombre}_n.webp').convert('RGB').save(dst)
    return dst

def cargar_img(ruta, nombre):
    im = bpy.data.images.get(nombre) or bpy.data.images.load(ruta); im.colorspace_settings.name = 'sRGB' if 'n' not in nombre.split('_')[-1:] else 'Non-Color'; return im

def material_vista(nt, nombre):
    """Material de vista previa: color webp, normal OpenGL y rugosidad del canal B; COLOR_0.R = AO, COLOR_0.B = nieve."""
    b = nt.nodes['Principled BSDF']
    base = nt.nodes.new('ShaderNodeTexImage'); base.image = cargar_img(png(nombre), nombre + '_c')
    nrm = nt.nodes.new('ShaderNodeTexImage'); nrm.image = cargar_img(png_n(nombre), nombre + '_nc'); nrm.image.colorspace_settings.name = 'Non-Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(nrm.outputs['Color'], sep.inputs[0])
    comb = nt.nodes.new('ShaderNodeCombineColor'); nt.links.new(sep.outputs['Red'], comb.inputs['Red']); nt.links.new(sep.outputs['Green'], comb.inputs['Green'])
    comb.inputs['Blue'].default_value = 1.0
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.6; nt.links.new(comb.outputs[0], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    nt.links.new(sep.outputs['Blue'], b.inputs['Roughness'])
    va = nt.nodes.new('ShaderNodeVertexColor'); va.layer_name = 'Color'
    sv = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(va.outputs['Color'], sv.inputs[0])
    col = nt.nodes.new('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1.0
    nt.links.new(base.outputs['Color'], col.inputs[6]); nt.links.new(sv.outputs['Red'], col.inputs[7])
    col2 = col
    if nombre in ('hielo', 'roca', 'metal', 'hormigon', 'nieve'):
        nie = nt.nodes.new('ShaderNodeTexImage'); nie.image = cargar_img(png('nieve'), 'nieve_c')
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['Factor'].default_value = 0.0
        nt.links.new(sv.outputs['Blue'], mx.inputs['Factor'])
        nt.links.new(col.outputs[2], mx.inputs[6]); nt.links.new(nie.outputs['Color'], mx.inputs[7])
        col2 = mx
    nt.links.new(col2.outputs[2], b.inputs['Base Color'])
    b.inputs['Specular IOR Level'].default_value = .5 if nombre != 'hielo' else .8
    if nombre == 'hielo': b.inputs['Transmission Weight'].default_value = 0.0
    return b

def material_atlas(nt, nombre):
    """Hojas con alfa del atlas (conifera / escarcha): color RGB y alfa del mismo webp."""
    b = nt.nodes['Principled BSDF']
    dst = f'{TEX}/{nombre}_rgba.png'
    if not os.path.exists(dst): Image.open(f'{L.OUT}/{nombre}.webp').convert('RGBA').save(dst)
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = cargar_img(dst, nombre + '_atl')
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = .9
    return b

def cielo(nt):
    bg = nt.nodes['Background'] if 'Background' in nt.nodes else nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_elevation = math.radians(12); sky.sun_rotation = math.radians(-35)
    sky.sun_intensity = 0.8; sky.altitude = 2200.0; sky.air_density = 1.3
    nt.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0

def escena_render(modelos, salida, res=640, spp=32):
    L.escena_nueva()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = spp; sc.cycles.use_denoising = True
    sc.cycles.preview_samples = spp; sc.render.resolution_x = res; sc.render.resolution_y = int(res * 5 / 8)
    sc.render.film_transparent = False; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = -0.9
    w = bpy.data.worlds.new('mundo'); sc.world = w; w.use_nodes = True; cielo(w.node_tree)
    # suelo nevado de 400 m (UV de caja a 0.25 por metro)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    suelo = bpy.context.object; suelo.data.materials.append(L.material('nieve'))
    L.uv_caja(suelo, {'nieve': .25})
    suelo.name = 'suelo_nieve'
    # sol
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(70), 0, math.radians(-30))); sol = bpy.context.object; sol.data.energy = 1.3; sol.data.angle = math.radians(1.5)
    # modelos en fila
    x = 0.0; objs = []; tramos = []  # los modelos se colocan en fila en x
    for nombre in modelos:
        ruta = f'{L.OUT}/{nombre}.glb'
        bpy.ops.import_scene.gltf(filepath=ruta)
        importados = [o for o in bpy.context.selected_objects if o.type == 'MESH']
        mn, mx = L.cajas_glb(ruta); ancho = mx[0] - mn[0]
        for o in importados:
            # el importador deja la malla en Z-up de Blender; el ancho de caja real se conserva
            o.location.x += x - (mn[0] + mx[0]) / 2
            o.location.z += 0.0
            for mat in o.data.materials:
                if mat is None: continue
                mat.use_nodes = True; nt = mat.node_tree
                for nd in list(nt.nodes): 
                    if nd.type != 'OUTPUT_MATERIAL': nt.nodes.remove(nd)
                out = nt.nodes.get('Material Output') or nt.nodes.new('ShaderNodeOutputMaterial')
                bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
                if mat.name in ('hielo', 'roca', 'corteza', 'panel', 'hormigon', 'metal', 'metal_osc', 'nieve'):
                    material_vista(nt, mat.name)
                elif mat.name in ('conifera', 'escarcha'):
                    material_atlas(nt, mat.name); mat.use_backface_culling = False
                elif mat.name == 'vidrio': bsdf.inputs['Alpha'].default_value = .3
                else: bsdf.inputs['Base Color'].default_value = (.6, .6, .6, 1)
        objs += importados; tramos.append((x, ancho))
        x += ancho + 8
    # encuadre: cámara orientada al centro del conjunto (coordenadas glTF y conversión a Blender)
    cajas = [L.cajas_glb(f'{L.OUT}/{n}.glb') for n in modelos]
    mn = [min(c[0][k] for c in cajas) for k in range(3)]; mx = [max(c[1][k] for c in cajas) for k in range(3)]
    izq = min(t[0] - t[1] / 2 for t in tramos); der = max(t[0] + t[1] / 2 for t in tramos)
    centro = [(izq + der) / 2 - (mn[0] + mx[0]) / 2 + (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2]
    ext = max(der - izq, max(b - a for a, b in zip(mn, mx)))
    d = ext * 1.45 + 14 if ext > 20 else ext * 1.5 + 4
    obj_cam = L.ptg(centro[0] + d * .45, centro[1] + d * .22, centro[2] + d * .9)
    objetivo = L.ptg(centro[0], centro[1] * 1.05, centro[2])
    bpy.ops.object.camera_add(location=obj_cam); cam = bpy.context.object
    cam.rotation_euler = (objetivo - obj_cam).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam; cam.data.lens = 45
    bpy.ops.object.select_all(action='DESELECT')
    sc.render.filepath = salida; bpy.ops.render.render(write_still=True)
    print('RENDER', salida)

if __name__ == '__main__':
    arg = [a for a in sys.argv[1:] if a != '--']
    escena_render(arg[1:], arg[0], int(os.environ.get('RM_RES', 640)), int(os.environ.get('RM_SPP', 32)))
