import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))
BASE = "/home/user/oceanus_work/base_mesh/base_body.blend"
H = 1.95  # altura del habitante (guía: 1,95 m)
bpy.ops.wm.open_mainfile(filepath=BASE)
body = bpy.data.objects["Habitante_Base"]
bpy.context.view_layer.objects.active = body
body.select_set(True)

# 1) Eje: el modelo viene con Y como altura -> girar a Z arriba
body.location = (0, 0, 0)
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
body.rotation_euler = (math.radians(90), 0, 0)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
# 2) Pies en z=0, altura H, y un poco más delgado (anfibio esbelto)
mn = min(v.co.z for v in body.data.vertices)
for v in body.data.vertices:
    v.co.z -= mn
hraw = max(v.co.z for v in body.data.vertices)
s = H / hraw
for v in body.data.vertices:
    v.co *= s
    v.co.x *= 0.86
    v.co.y *= 0.92
body.data.update()
xs = [v.co.x for v in body.data.vertices]; ys = [v.co.y for v in body.data.vertices]
print("BBOX", min(xs), max(xs), min(ys), max(ys), H)

# 3) Estilizado: cabeza alargada y cuello fino
for v in body.data.vertices:
    if v.co.z > 1.62:
        t = (v.co.z - 1.62) / (H - 1.62)
        v.co.z = 1.62 + (v.co.z - 1.62) * 1.14
        v.co.y *= 1.0 + 0.10 * t
        v.co.x *= 0.92
body.data.update()

print('STAGE3', max(abs(v.co.x) for v in body.data.vertices), body.scale[:], body.location[:])
# 4) Centro de articulaciones medido en la malla (franjas por altura)
def band(zc, tol, pred):
    pts = [v.co for v in body.data.vertices if abs(v.co.z - zc) < tol and pred(v.co)]
    if not pts: return None
    n = len(pts)
    return Vector((sum(p.x for p in pts)/n, sum(p.y for p in pts)/n, zc))
def side_joint(zc, sx, tol=0.03):
    return band(zc, tol, lambda p: p.x*sx > 0.12) or Vector((sx*0.2, 0, zc))
J = {}
J["shoulder"] = {s: side_joint(0.81*H, s, 0.04) for s in (1, -1)}
J["elbow"]    = {s: side_joint(0.60*H, s, 0.03) for s in (1, -1)}
J["wrist"]    = {s: side_joint(0.45*H, s, 0.03) for s in (1, -1)}
J["hip"]      = {s: side_joint(0.50*H, s, 0.04) for s in (1, -1)}
J["knee"]     = {s: side_joint(0.27*H, s, 0.03) for s in (1, -1)}
J["ankle"]    = {s: side_joint(0.04*H, s, 0.02) for s in (1, -1)}
print("ELBOW", J["elbow"][1], "WRIST", J["wrist"][1], "KNEE", J["knee"][1])

print('STAGE4', max(abs(v.co.x) for v in body.data.vertices))
# 5) Piezas de detalle (se unen a la malla)
parts = []
def add_part(kind, loc, scale, rot=(0, 0, 0), mat=None):
    if kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1, location=loc)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=1, depth=2, location=loc)
    o = bpy.context.active_object
    o.scale = scale; o.rotation_euler = rot
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if mat: o.data.materials.clear(); o.data.materials.append(mat)
    parts.append(o)
    pass
    return o

mat_skin = bpy.data.materials.new("M_Piel_Anfibio_Humeda")
mat_skin.use_nodes = True
b = mat_skin.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.16, 0.50, 0.52, 1)
b.inputs["Roughness"].default_value = 0.32
b.inputs["Coat Weight"].default_value = 0.4
b.inputs["Subsurface Weight"].default_value = 0.25
b.inputs["Subsurface Radius"].default_value = (0.3, 0.7, 0.8)
b.inputs["Subsurface Scale"].default_value = 0.02
mat_glow = bpy.data.materials.new("M_Fotoforos_Cian")
mat_glow.use_nodes = True
g = mat_glow.node_tree.nodes["Principled BSDF"]
g.inputs["Base Color"].default_value = (0.0, 0.3, 0.35, 1)
g.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1)
g.inputs["Emission Strength"].default_value = 6.0
mat_dark = bpy.data.materials.new("M_Branquias_Ojos")
mat_dark.use_nodes = True
d = mat_dark.node_tree.nodes["Principled BSDF"]
d.inputs["Base Color"].default_value = (0.0, 0.07, 0.08, 1)
d.inputs["Roughness"].default_value = 0.6
mat_fin = bpy.data.materials.new("M_Aleta_Membrana")
mat_fin.use_nodes = True
f = mat_fin.node_tree.nodes["Principled BSDF"]
f.inputs["Base Color"].default_value = (0.25, 0.75, 0.78, 1)
f.inputs["Alpha"].default_value = 0.7
mat_fin.blend_method = 'BLEND' if hasattr(mat_fin, 'blend_method') else None

back_y = max(ys) * 0.92
front_y = min(ys) * 0.92
head_front = min(v.co.y for v in body.data.vertices if v.co.z > 1.70)
neck_front = min(v.co.y for v in body.data.vertices if 1.45 < v.co.z < 1.60 and abs(v.co.x) < 0.07)
# 5a) Cresta dorsal: 7 púas decrecientes desde la nuca hasta la cadera
for i in range(7):
    z = 1.50 - i * 0.10
    k = 1.0 - i * 0.08
    add_part('cone', (0, back_y + 0.02, z), (0.03*k, 0.03*k, 0.11*k), (math.radians(-18), 0, 0), mat_fin)
# 5b) Aletas de antebrazo y de espinilla (membrana fina en el lado externo)
for sx in (1, -1):
    ex, ey = J["elbow"][sx].x, J["elbow"][sx].y
    wx, wy = J["wrist"][sx].x, J["wrist"][sx].y
    add_part('sphere', ((ex+wx)/2 + sx*0.02, (ey+wy)/2 - 0.02, (0.60*H+0.45*H)/2),
             (0.004, 0.09, 0.16), (0, math.radians(sx*-8), 0), mat_fin)
    kx, ky = J["knee"][sx].x, J["knee"][sx].y
    add_part('sphere', (kx + sx*0.03, ky + 0.02, 0.15*H),
             (0.004, 0.06, 0.20), (0, 0, 0), mat_fin)
# 5d) Branquias (hendiduras oscuras a los lados del cuello)
for sx in (1, -1):
    add_part('sphere', (sx*0.07, neck_front + 0.004, 1.52), (0.006, 0.012, 0.05), (0, 0, 0), mat_dark)
# 5e) Ojos grandes oscuros en la cara frontal
for sx in (1, -1):
    add_part('sphere', (sx*0.04, head_front + 0.006, 1.80), (0.026, 0.014, 0.034), (0, 0, 0), mat_dark)
# 5f) Fotóforos cian: filas en pecho, costados de brazos y piernas
for i in range(5):
    for sx in (1, -1):
        add_part('sphere', (sx*0.05 + sx*0.01*i, front_y*0.9, 1.30 - i*0.07), (0.009, 0.009, 0.009), (0,0,0), mat_glow)
for sx in (1, -1):
    for t in range(4):
        p = J["elbow"][sx].lerp(J["wrist"][sx], t/3)
        add_part('sphere', (p.x + sx*0.02, p.y, p.z), (0.008, 0.008, 0.008), (0,0,0), mat_glow)
        q = J["knee"][sx].lerp(J["ankle"][sx], t/3)
        add_part('sphere', (q.x + sx*0.02, q.y, q.z), (0.008, 0.008, 0.008), (0,0,0), mat_glow)

# 6) Unir todo en un solo objeto y dejar la piel como material 0
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body = bpy.context.active_object
body.name = "Habitante_Anfibio"
print('BODY_PRE', max(abs(v.co.x) for v in body.data.vertices))
body.data.materials.clear()
for m in (mat_skin, mat_glow, mat_dark, mat_fin):
    body.data.materials.append(m)
bpy.ops.object.shade_smooth()
print("JOINED_VERTS", len(body.data.vertices), "DIMS", tuple(round(c,3) for c in body.dimensions))

# 7) Esqueleto A-pose con las articulaciones medidas
arm_data = bpy.data.armatures.new("Habitante_Rig_Data")
rig = bpy.data.objects.new("Habitante_Rig", arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
def bone(name, head, tail, parent=None):
    e = eb.new(name); e.head = head; e.tail = tail
    if parent: e.parent = eb[parent]
    return e
bone("Pelvis", (0,0,0.50*H), (0,0,0.56*H))
bone("Spine", (0,0,0.56*H), (0,0,0.70*H), "Pelvis")
bone("Chest", (0,0,0.70*H), (0,0,0.80*H), "Spine")
bone("Neck", (0,0,0.80*H), (0,0,0.87*H), "Chest")
bone("Head", (0,0,0.87*H), (0,front_y*0.1,0.99*H), "Neck")
for sx, side in ((1,"R"),(-1,"L")):
    bone(f"Shoulder_{side}", (0,0,0.81*H), J["shoulder"][sx], "Chest")
    bone(f"UpperArm_{side}", J["shoulder"][sx], J["elbow"][sx], f"Shoulder_{side}")
    bone(f"Forearm_{side}", J["elbow"][sx], J["wrist"][sx], f"UpperArm_{side}")
    bone(f"Hand_{side}", J["wrist"][sx], J["wrist"][sx] + Vector((sx*0.04, 0, -0.06)), f"Forearm_{side}")
    bone(f"Thigh_{side}", J["hip"][sx], J["knee"][sx], "Pelvis")
    bone(f"Calf_{side}", J["knee"][sx], J["ankle"][sx], f"Thigh_{side}")
    bone(f"Foot_{side}", J["ankle"][sx], J["ankle"][sx] + Vector((0, -0.12, -0.02)), f"Calf_{side}")
bpy.ops.object.mode_set(mode='OBJECT')

bpy.ops.object.select_all(action='DESELECT')
body.select_set(True); rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
print("GROUPS", len(body.vertex_groups), "MOD", [m.type for m in body.modifiers])

# 8) Escena: mundo, luz, cámara
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.render.film_transparent = False
sc.render.resolution_x = 540; sc.render.resolution_y = 960
world = bpy.data.worlds.new("Mundo"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.82, 0.9, 0.92, 1)
sun_d = bpy.data.lights.new("Sol", 'SUN'); sun_d.energy = 3.0
sun = bpy.data.objects.new("Sol", sun_d); sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
cam_d = bpy.data.cameras.new("Cam"); cam_d.lens = 85
cam = bpy.data.objects.new("Cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -5.2, 1.0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = f"{OUT}/habitante_v2_frontal.png"
bpy.ops.render.render(write_still=True)
cam.location = (5.2, 0, 1.0); cam.rotation_euler = (math.radians(90), 0, math.radians(90))
sc.render.filepath = f"{OUT}/habitante_v2_lateral.png"
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/habitante_v2.blend")
print("HABITANTE_V2 OK")
