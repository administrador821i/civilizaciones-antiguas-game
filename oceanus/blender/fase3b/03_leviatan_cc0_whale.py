import bpy, math, os, random
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
L_TARGET = 28.0
bpy.ops.wm.open_mainfile(filepath="/home/user/oceanus_work/leviatan/whale_0.blend")
wh = bpy.data.objects["whale"]; rig = bpy.data.objects["Armature"]
for o in bpy.context.scene.objects:
    o.select_set(False)
wh.select_set(True); bpy.context.view_layer.objects.active = wh
for m in list(wh.modifiers):
    if m.type in ('EDGE_SPLIT','TRIANGULATE'): wh.modifiers.remove(m)
# 1) Aplicar modificadores de forma (Mirror, EdgeSplit, Triangulate) antes del rig
for m in list(wh.modifiers):
    if m.type == 'ARMATURE': break
    bpy.ops.object.modifier_apply(modifier=m.name)
# 2) Suavizado orgánico: subdivisión nivel 2, aplicada antes del rig
sub = wh.modifiers.new("Suavizado", 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
bpy.ops.object.modifier_move_to_index(modifier=sub.name, index=0)
bpy.ops.object.modifier_apply(modifier=sub.name)
print("VERTS_AFTER_SUBSURF", len(wh.data.vertices), "GROUPS", len(wh.vertex_groups), "MODS", [m.type for m in wh.modifiers])
# 3) Escala a 28 m (eje de longitud = X): escalar vértices y huesos en datos, sin transform_apply
print("XFORM", tuple(wh.scale), tuple(wh.rotation_euler), tuple(wh.location), tuple(rig.scale), tuple(rig.location))
dims = wh.dimensions
L = max(dims.x, dims.y, dims.z)
f = L_TARGET / L
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for eb in rig.data.edit_bones:
    eb.head *= f; eb.tail *= f
bpy.ops.object.mode_set(mode='OBJECT')
for v in wh.data.vertices:
    v.co *= f
mn = min(v.co.z for v in wh.data.vertices)
for v in wh.data.vertices:
    v.co.z -= mn
for eb in []: pass
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for eb in rig.data.edit_bones:
    eb.head.z -= mn; eb.tail.z -= mn
bpy.ops.object.mode_set(mode='OBJECT')
wh.data.update()
wh.data.update()
print("LEN_DIMS", tuple(round(x,2) for x in wh.dimensions))
mn_x = min(v.co.x for v in wh.data.vertices); mx_x = max(v.co.x for v in wh.data.vertices)
print("XRANGE", round(mn_x,2), round(mx_x,2), "YRANGE", round(min(v.co.y for v in wh.data.vertices),2), round(max(v.co.y for v in wh.data.vertices),2), "ZRANGE", round(min(v.co.z for v in wh.data.vertices),2), round(max(v.co.z for v in wh.data.vertices),2))

# 4) Materiales: piel azul-gris (ref 08) y fosforescencia cian
mat_skin = bpy.data.materials.new("M_Leviatan_Piel")
mat_skin.use_nodes = True
b = mat_skin.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.20, 0.27, 0.34, 1)
b.inputs["Roughness"].default_value = 0.45
b.inputs["Coat Weight"].default_value = 0.3
mat_glow = bpy.data.materials.new("M_Leviatan_Fosforo")
mat_glow.use_nodes = True
g = mat_glow.node_tree.nodes["Principled BSDF"]
g.inputs["Base Color"].default_value = (0.0, 0.3, 0.35, 1)
g.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1)
g.inputs["Emission Strength"].default_value = 6.0
mat_dark = bpy.data.materials.new("M_Leviatan_Oscuro")
mat_dark.use_nodes = True
mat_dark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.01, 0.02, 0.03, 1)
wh.data.materials.clear(); wh.data.materials.append(mat_skin)
bpy.ops.object.shade_smooth()

# 5) Detalles: respiraderos dorsales y puntos fosforescentes en flancos
parts = []
def add_sphere(loc, scale, mat):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=1, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat); parts.append(o); return o
mn_x = min(v.co.x for v in wh.data.vertices); mx_x = max(v.co.x for v in wh.data.vertices)
top = max(v.co.z for v in wh.data.vertices)
cx = (mn_x + mx_x) / 2
for dx in (-2.0, 0.0):
    add_sphere(wh.matrix_world @ Vector((cx + 4.0 + dx, 0.0, top - 0.25)), (0.9, 0.35, 0.10), mat_dark)
random.seed(7)
cands = [v for v in wh.data.vertices if abs(v.normal.z) < 0.35 and v.co.z > top * 0.35 and v.co.z < top * 0.75 and v.co.x > mn_x * 0.6 and v.co.x < mx_x * 0.6]
print('CANDS', len(cands), 'TOP', round(top,2), 'XR', round(mn_x,2), round(mx_x,2))
for v in random.sample(cands, min(28, len(cands))):
    p = wh.matrix_world @ v.co
    n = (wh.matrix_world.to_3x3() @ v.normal).normalized()
    add_sphere(p + n * 0.05, (0.12, 0.12, 0.12), mat_glow)
# 6) Unir piezas de detalle a la malla (sin perder el rig)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
wh.select_set(True); bpy.context.view_layer.objects.active = wh
bpy.ops.object.join()
wh.name = "Leviatan_Filtrador_28m"
wh.data.materials.clear()
for m in (mat_skin, mat_glow, mat_dark): wh.data.materials.append(m)
print("FINAL_VERTS", len(wh.data.vertices), "PARTS", len(parts))
# Rig intacto: parentado a Armature con modificador
rig.name = "Leviatan_Rig"

# 7) Escena y cámaras ortográficas (perfil y cenital)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24
sc.render.resolution_x = 960; sc.render.resolution_y = 540
sc.render.film_transparent = False
world = bpy.data.worlds.new("Mundo"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.80, 0.86, 0.90, 1)
sun_d = bpy.data.lights.new("Sol", 'SUN'); sun_d.energy = 3.0
sun = bpy.data.objects.new("Sol", sun_d); sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(55), 0, math.radians(35))
cam_d = bpy.data.cameras.new("Cam"); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 34
cam = bpy.data.objects.new("Cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
zc = wh.dimensions.z / 2
W = [wh.matrix_world @ v.co for v in wh.data.vertices]
cx_ = (min(p.x for p in W)+max(p.x for p in W))/2
zc = (min(p.z for p in W)+max(p.z for p in W))/2
cam.location = (cx_, -60, zc); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = f"{OUT}/leviatan_perfil.png"
bpy.ops.render.render(write_still=True)
cam.location = (cx_, 0, 60); cam.rotation_euler = (0, 0, 0)
cam_d.ortho_scale = 34
sc.render.filepath = f"{OUT}/leviatan_cenital.png"
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v1.blend")
print("LEVIATAN OK")
