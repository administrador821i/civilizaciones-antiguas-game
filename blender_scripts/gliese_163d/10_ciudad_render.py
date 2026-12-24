"""Render de comprobación (Cycles, muestras bajas) de un GLB de la ciudad de Gliese 163 d con las texturas reales
de assets/blender/gliese_163d, cielo Nishita, sol bajo y suelo de nieve.
Uso: blender -b --python 10_ciudad_render.py -- entrada.glb salida.png cx cy cz tx ty tz [lente_mm] [ancho]
Coordenadas en metros, Y arriba (cámara y objetivo del SPEC)."""
import bpy, sys, math, os, importlib.util
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_materiales', os.path.join(HERE, '10_ciudad_materiales.py'))
M = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(M)

argv = sys.argv[sys.argv.index('--') + 1:]
GLB, OUT = argv[0], argv[1]
CAM = [float(x) for x in argv[2:8]]
LENTE = float(argv[8]) if len(argv) > 8 else 35.0
ANCHO = int(argv[9]) if len(argv) > 9 else 640

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 32; s.cycles.use_denoising = True
s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = -1.25
s.render.resolution_x = ANCHO; s.render.resolution_y = int(ANCHO * .625)
s.render.image_settings.file_format = 'PNG'

for ob in list(bpy.data.objects):
    if ob.type != 'MESH': continue
    for slot in ob.material_slots:
        if slot.material is not None:
            M.monta(slot.material, slot.material.name.split('.')[0])

# suelo de nieve (1 repetición de nieve cada 4 m)
bpy.ops.mesh.primitive_plane_add(size=2000, location=(0, 0, -0.02))
suelo = bpy.context.active_object
ca = suelo.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')   # AO = 1, sin nieve extra
ca.data.foreach_set('color', [1.0, 0.0, 0.0, 1.0] * len(suelo.data.vertices))
mt = bpy.data.materials.new('suelo_nieve'); M.monta(mt, 'nieve')
suelo.data.materials.append(mt)
tc = mt.node_tree.nodes.new('ShaderNodeTexCoord'); mp = mt.node_tree.nodes.new('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (500, 500, 1)
for n in mt.node_tree.nodes:
    if n.bl_idname == 'ShaderNodeUVMap': mt.node_tree.nodes.remove(n)
for n in mt.node_tree.nodes:
    if n.bl_idname == 'ShaderNodeTexImage':
        mt.node_tree.links.new(mp.outputs['Vector'], n.inputs['Vector'])
mt.node_tree.links.new(tc.outputs['UV'], mp.inputs['Vector'])

# cielo Nishita con sol bajo (la luz la aporta el propio cielo)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
nt = w.node_tree
sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'   # Nishita en Blender 5
sky.sun_elevation = math.radians(16); sky.sun_rotation = math.radians(-35); sky.air_density = 1.2
nt.links.new(sky.outputs['Color'], nt.nodes['Background'].inputs['Color'])
nt.nodes['Background'].inputs['Strength'].default_value = 1.0

cam = bpy.data.cameras.new('cam'); cam.lens = LENTE; cam.clip_end = 8000
co = bpy.data.objects.new('cam', cam); s.collection.objects.link(co); s.camera = co
pos = Vector((CAM[0], -CAM[2], CAM[1])); tgt = Vector((CAM[3], -CAM[5], CAM[4]))
co.location = pos; co.rotation_mode = 'QUATERNION'
co.rotation_quaternion = (tgt - pos).normalized().to_track_quat('-Z', 'Y')
s.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('RENDER', OUT)
