"""Vista de conjunto de la ciudad de Gliese 163 d: coloca los GLB en las posiciones del plano del SPEC
(x a la derecha, z hacia el espectador) y renderiza una vista aérea de comprobación (Cycles, muestras bajas).
Uso: blender -b --python 10_ciudad_conjunto.py -- carpeta_glb salida.png [ancho]"""
import bpy, sys, math, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
DIR, OUT = argv[0], argv[1]
ANCHO = int(argv[2]) if len(argv) > 2 else 960

# posiciones (x, z) del plano del SPEC; piezas repetidas por nombre
PLANO = [
    ('cupula_grande', (-50, 26)), ('cupula', (-20, 24)), ('cupula', (-80, 38)),
    ('plataforma', (26, 42)), ('puente', (62, 6)),
    ('modulo_a', (44, 30)), ('modulo_a', (64, 32)), ('modulo_a', (84, 34)),
    ('modulo_b', (52, 48)), ('modulo_b', (74, 50)),
    ('trinchera', (112, 44)), ('torre_ventilacion', (140, 62)), ('estacion_orugas', (100, 76)),
    ('torre_a', (72, -52)), ('torre_b', (98, -44)), ('torre_b', (58, -84)),
    ('torre_c', (84, -82)), ('torre_c', (122, -62)),
    ('bloque_a', (56, -34)), ('bloque_a', (112, -28)), ('bloque_a', (132, -88)),
    ('bloque_b', (88, -22)), ('bloque_b', (66, -108)), ('bloque_b', (144, -52)), ('bloque_b', (104, -122)),
    ('ascensor', (106, -96)), ('torre_control', (162, -24)),
]
PROV = {
    'nieve': (.93, .96, 1.0), 'roca': (.27, .25, .24), 'hielo': (.62, .84, .97), 'panel': (.93, .94, .95),
    'metal': (.62, .65, .70), 'metal_osc': (.07, .12, .24), 'hormigon': (.82, .82, .80), 'vidrio': (.70, .88, 1.0),
    'ventana': (1.0, .72, .38), 'luz': (1.0, .80, .52), 'luz_azul': (.35, .65, 1.0), 'jardin': (.20, .38, .10),
    'conifera': (.10, .24, .14), 'corteza': (.28, .20, .13), 'escarcha': (.80, .86, .92)}
EMI = {'ventana': 2.2, 'luz': 9, 'luz_azul': 9}

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 24; s.cycles.use_denoising = True
s.render.resolution_x = ANCHO; s.render.resolution_y = int(ANCHO * .56); s.render.image_settings.file_format = 'PNG'


def monta(mat, base):
    col = PROV.get(base, (.8, .8, .8)); emi = EMI.get(base, 0)
    mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(at.outputs['Color'], sep.inputs[0])
    rgb = nt.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*col, 1)
    ao = nt.nodes.new('ShaderNodeCombineColor')
    for k in range(3): nt.links.new(sep.outputs[0], ao.inputs[k])
    mul = nt.nodes.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
    nt.links.new(rgb.outputs[0], mul.inputs[1]); nt.links.new(ao.outputs[0], mul.inputs[2])
    nv = nt.nodes.new('ShaderNodeMixRGB'); nv.blend_type = 'MIX'
    nt.links.new(sep.outputs[2], nv.inputs[0]); nt.links.new(mul.outputs[0], nv.inputs[1])
    nv.inputs[2].default_value = (.92, .95, 1.0, 1); nt.links.new(nv.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .45
    if base == 'vidrio':
        bsdf.inputs['Transmission Weight'].default_value = .85; bsdf.inputs['Roughness'].default_value = .05
    if emi:
        bsdf.inputs['Emission Strength'].default_value = emi; nt.links.new(rgb.outputs[0], bsdf.inputs['Emission Color'])


cache = {}
for nombre, (x, z) in PLANO:
    if nombre not in cache:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(DIR, nombre + '.glb'))
        cache[nombre] = [o for o in bpy.data.objects if o not in before]
        for o in cache[nombre]:
            for slot in o.material_slots:
                if slot.material: monta(slot.material, slot.material.name.split('.')[0])
    for o in cache[nombre]:
        # copia de la malla (datos compartidos) en la posición del plano; conserva la orientación importada
        c = o.copy(); s.collection.objects.link(c)
        c.matrix_world = Matrix.Translation((x, -z, 0.0)) @ o.matrix_world

# suelo de nieve de referencia
bpy.ops.mesh.primitive_plane_add(size=600, location=(60, 0, -60))
suelo = bpy.context.active_object
m = bpy.data.materials.new('suelo'); m.use_nodes = True
m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.92, .95, 1, 1)
suelo.data.materials.append(m)

w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .68, .86, 1); bg.inputs[1].default_value = 1.1
sun = bpy.data.lights.new('sol', 'SUN'); sun.energy = 3.2; sun.color = (1.0, .95, .88); sun.angle = math.radians(1.5)
so = bpy.data.objects.new('sol', sun); s.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(-30))

cam = bpy.data.cameras.new('cam'); cam.lens = 24; cam.clip_end = 9000
co = bpy.data.objects.new('cam', cam); s.collection.objects.link(co); s.camera = co
from mathutils import Vector as V
pos = V((40, -330, 300)); tgt = V((60, 0, -40))
co.location = pos; co.rotation_mode = 'QUATERNION'
co.rotation_quaternion = (tgt - pos).normalized().to_track_quat('-Z', 'Y')
s.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('CONJUNTO', OUT)
