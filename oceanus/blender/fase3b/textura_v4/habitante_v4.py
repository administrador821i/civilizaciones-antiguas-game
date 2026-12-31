import bpy, bmesh, math, os
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
BASE = "/home/user/oceanus_work/base_mesh/base_body.blend"
H = 1.95
bpy.ops.wm.open_mainfile(filepath=BASE)
body = bpy.data.objects["Habitante_Base"]
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body
body.location = (0, 0, 0); bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
body.rotation_euler = (math.radians(90), 0, 0); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
mn = min(v.co.z for v in body.data.vertices)
for v in body.data.vertices: v.co.z -= mn
s = H / max(v.co.z for v in body.data.vertices)
for v in body.data.vertices:
    v.co *= s; v.co.x *= 0.86; v.co.y *= 0.92
# cabeza: cráneo más ancho, cuello fino, cabeza alargada
for v in body.data.vertices:
    if v.co.z > 1.62:
        v.co.z = 1.62 + (v.co.z - 1.62) * 1.14
        if v.co.z > 1.70: v.co.x *= 1.12
        v.co.x *= 0.92
body.data.update()
ys = [v.co.y for v in body.data.vertices]
head_front = min(v.co.y for v in body.data.vertices if v.co.z > 1.70)
neck_front = min(v.co.y for v in body.data.vertices if 1.45 < v.co.z < 1.60 and abs(v.co.x) < 0.07)
# articulaciones medidas (igual que v2)
def band(zc, tol, sx, minx=0.12):
    pts = [v.co for v in body.data.vertices if abs(v.co.z-zc) < tol and v.co.x*sx > minx]
    if not pts: return Vector((sx*0.2, 0, zc))
    n = len(pts); return Vector((sum(p.x for p in pts)/n, sum(p.y for p in pts)/n, zc))
J = {}
for name, zc, tol in [("shoulder",0.81*H,0.04),("elbow",0.60*H,0.03),("wrist",0.45*H,0.03),("hip",0.50*H,0.04),("knee",0.27*H,0.03),("ankle",0.04*H,0.02)]:
    J[name] = {sx: band(zc, tol, sx) for sx in (1,-1)}
# hundimiento de las cuencas oculares (sin bolas flotantes)
for v in body.data.vertices:
    for sx in (1,-1):
        d = math.hypot(v.co.x - sx*0.04, v.co.z - 1.80)
        if d < 0.04 and v.co.y < head_front + 0.03:
            v.co.y += 0.012 * (1 - d/0.04)
body.data.update()
# aletas y cresta extruidas de la propia malla (soldadas a la piel), en modo edición
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode='EDIT')
bm = bmesh.from_edit_mesh(body.data)
def pick(pred):
    bpy.ops.mesh.select_all(action='DESELECT')
    bm.faces.ensure_lookup_table()
    n = 0
    for f in bm.faces:
        f.select = False
    for f in bm.faces:
        if pred(f.calc_center_median(), f.normal):
            f.select = True; n += 1
    bm.select_flush_mode(); bmesh.update_edit_mesh(body.data)
    return n
bm.normal_update()
n_f = 0
for sx in (1,-1):
    n_f += pick(lambda c,n,sx=sx: c.x*sx > 0.2 and n.x*sx > 0.6 and 0.52*H < c.z < 0.7*H and c.y > -0.05)
    bpy.ops.mesh.extrude_region_shrink_fatten(TRANSFORM_OT_shrink_fatten={"value": 0.035})
    n_f += pick(lambda c,n,sx=sx: c.x*sx > 0.06 and n.x*sx > 0.6 and 0.22*H < c.z < 0.36*H)
    bpy.ops.mesh.extrude_region_shrink_fatten(TRANSFORM_OT_shrink_fatten={"value": 0.035})
n_c = pick(lambda c,n: n.y > 0.7 and abs(c.x) < 0.09 and 0.42*H < c.z < 0.84*H)
bpy.ops.mesh.extrude_region_shrink_fatten(TRANSFORM_OT_shrink_fatten={"value": 0.05})
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.object.mode_set(mode='OBJECT')
fins, crest = [n_f], [n_c]
print("FINS", len(fins), "CREST", len(crest), "VERTS", len(body.data.vertices))
# esqueleto A-pose
arm_data = bpy.data.armatures.new("Habitante_Rig_Data"); rig = bpy.data.objects.new("Habitante_Rig", arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); eb = arm_data.edit_bones
def bone(n, h, t, p=None):
    e = eb.new(n); e.head = h; e.tail = t
    if p: e.parent = eb[p]
bone("Pelvis",(0,0,0.5*H),(0,0,0.56*H)); bone("Spine",(0,0,0.56*H),(0,0,0.7*H),"Pelvis")
bone("Chest",(0,0,0.7*H),(0,0,0.8*H),"Spine"); bone("Neck",(0,0,0.8*H),(0,0,0.87*H),"Chest")
bone("Head",(0,0,0.87*H),(0,head_front*0.1,0.99*H),"Neck")
for sx, sd in ((1,"R"),(-1,"L")):
    bone(f"Shoulder_{sd}",(0,0,0.81*H),J["shoulder"][sx],"Chest")
    bone(f"UpperArm_{sd}",J["shoulder"][sx],J["elbow"][sx],f"Shoulder_{sd}")
    bone(f"Forearm_{sd}",J["elbow"][sx],J["wrist"][sx],f"UpperArm_{sd}")
    bone(f"Hand_{sd}",J["wrist"][sx],J["wrist"][sx]+Vector((sx*0.04,0,-0.06)),f"Forearm_{sd}")
    bone(f"Thigh_{sd}",J["hip"][sx],J["knee"][sx],"Pelvis")
    bone(f"Calf_{sd}",J["knee"][sx],J["ankle"][sx],f"Thigh_{sd}")
    bone(f"Foot_{sd}",J["ankle"][sx],J["ankle"][sx]+Vector((0,-0.12,-0.02)),f"Calf_{sd}")
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE')
# pesos por hueso más cercano (distancia al segmento), por fiabilidad con la malla extruida
def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length
bones = list(arm_data.bones)
for bn in bones:
    if bn.name not in body.vertex_groups: body.vertex_groups.new(name=bn.name)
for v in body.data.vertices:
    best = min(bones, key=lambda bn: seg_dist(v.co, bn.head_local, bn.tail_local))
    body.vertex_groups[best.name].add([v.index], 1.0, 'REPLACE')


# colores de vértice y máscara de brillo (líneas y fosforescencia en la piel)
body.data.update()
N_BASE = 10582
n_v = len(body.data.vertices)
cols_flat = []; glow_vals = []
for v in body.data.vertices:
    p = v.co
    base = (0.12, 0.42, 0.46)
    if 1.0 < p.z < 1.45 and abs(p.x) < 0.15 and p.y < 0: base = (0.55, 0.82, 0.80)
    if p.y > 0.02: base = (0.06, 0.28, 0.34)
    glow = 0.0
    if v.index >= N_BASE: glow = 0.8  # solo aletas y cresta brillan
    if math.hypot(abs(p.x)-0.04, p.z-1.80) < 0.035 and p.y < head_front + 0.05: base = (0.0, 0.03, 0.04); glow = 0.0
    cols_flat += [base[0], base[1], base[2], glow]
cl = body.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT')
cl.data.foreach_set("color", cols_flat)
body.data.update()
print("COLCHECK", n_v, len(cl.data), flush=True)
# materiales: textura proyectada desde la lámina 07 (frontal) con máscara de brillo; color por vértice como respaldo
uvl = body.data.uv_layers.new(name="UVMap")
for loop in body.data.loops:
    p = body.data.vertices[loop.vertex_index].co
    uvl.data[loop.index].uv = ((p.x + 0.5) / 1.0, min(1, max(0, p.z / 1.95)))
img_c = bpy.data.images.load(f"{OUT}/hab_color.png")
img_g = bpy.data.images.load(f"{OUT}/hab_glow.png")
mat = bpy.data.materials.new("M_Piel_Anfibio_v4"); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "UVMap"
tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img_c
tg = nt.nodes.new("ShaderNodeTexImage"); tg.image = img_g
va = nt.nodes.new("ShaderNodeAttribute"); va.attribute_name = "Col"; va.attribute_type = 'GEOMETRY'
mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
nt.links.new(uvn.outputs["UV"], tc.inputs["Vector"]); nt.links.new(uvn.outputs["UV"], tg.inputs["Vector"])
nt.links.new(tc.outputs["Alpha"], mix.inputs["Factor"])
nt.links.new(va.outputs["Color"], mix.inputs[6]); nt.links.new(tc.outputs["Color"], mix.inputs[7])
nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
mult = nt.nodes.new("ShaderNodeMath"); mult.operation = 'MULTIPLY'; mult.inputs[1].default_value = 1.2
nt.links.new(tg.outputs["Color"], mult.inputs[0]); nt.links.new(mult.outputs[0], bsdf.inputs["Emission Strength"])
bsdf.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1)
bsdf.inputs["Roughness"].default_value = 0.35
body.data.materials.clear(); body.data.materials.append(mat)
bpy.ops.object.shade_smooth()
body.name = "Habitante_Anfibio_v3"
# escena
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
sc.render.resolution_x = 540; sc.render.resolution_y = 960; sc.render.film_transparent = False
w = bpy.data.worlds.new("Mundo"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.82, 0.9, 0.92, 1)
sd_ = bpy.data.lights.new("Sol", 'SUN'); sd_.energy = 3.0
so = bpy.data.objects.new("Sol", sd_); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(30))
cd = bpy.data.cameras.new("Cam"); cd.lens = 85
cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -5.2, 1.0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = f"{OUT}/habitante_v4_frontal.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/habitante_v4.blend")
print("V4 OK")
