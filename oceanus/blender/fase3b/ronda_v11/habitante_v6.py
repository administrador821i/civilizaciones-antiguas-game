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
# cabeza v6: cráneo más plano y ancho, morro aplanado, cuencas oculares más grandes
for v in body.data.vertices:
    if v.co.z > 1.70:
        v.co.x *= 1.06
        v.co.y *= 0.97
    if abs(v.co.x) < 0.035 and 1.62 < v.co.z < 1.78 and v.co.y < head_front + 0.04:
        v.co.y -= 0.018 * (1 - abs(v.co.x)/0.035)   # morro más plano y ancho
    for sx in (1,-1):
        d = math.hypot(v.co.x - sx*0.045, v.co.z - 1.80)
        if d < 0.055 and v.co.y < head_front + 0.04:
            v.co.y += 0.018 * (1 - d/0.055)          # cuenca más grande y profunda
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


# color por vértice muestreado de tres vistas de la lámina 07 (frontal, perfil, posterior)
from mathutils import Vector as V
def load_px(name):
    im = bpy.data.images.load(f"{OUT}/{name}.png")
    n = im.size[0]
    buf = [0.0]*(n*n*4); im.pixels.foreach_get(buf)
    return n, buf
views = {"front": load_px("hv_front_color"), "side": load_px("hv_side_color"), "back": load_px("hv_back_color")}
glows = {"front": load_px("hv_front_glow"), "side": load_px("hv_side_glow"), "back": load_px("hv_back_glow")}
def sample(buf, n, u, v):
    if not (0 <= u <= 1 and 0 <= v <= 1): return None
    cx = min(n-1, int(u*(n-1)+0.5)); cy = min(n-1, int((1-v)*(n-1)+0.5))
    row = (n-1-cy)  # Blender guarda las filas de abajo arriba
    i = (row*n + cx)*4
    return buf[i], buf[i+1], buf[i+2], buf[i+3]
FALLBACK = (0.06, 0.28, 0.34)
cols_flat = []
for vtx in body.data.vertices:
    p = vtx.co; nrm = vtx.normal
    cand = []
    cand.append(("front", max(0.0, -nrm.y), (p.x+0.5)/1.0, p.z/1.95))
    cand.append(("back", max(0.0, nrm.y), (-p.x+0.5)/1.0, p.z/1.95))
    cand.append(("side", abs(nrm.x), (p.y+0.3)/0.6, p.z/1.95))
    acc = [0.0, 0.0, 0.0]; gacc = 0.0; wsum = 0.0
    for name, dw, u, v in cand:
        w2 = dw**2
        if w2 < 1e-3: continue
        smp = sample(views[name][1], views[name][0], u, v)
        if smp is None or smp[3] < 0.5: continue
        acc[0] += w2*smp[0]; acc[1] += w2*smp[1]; acc[2] += w2*smp[2]
        gs = sample(glows[name][1], glows[name][0], u, v)
        gacc += w2*(gs[0] if gs else 0.0)
        wsum += w2
    if wsum < 0.05:
        c = FALLBACK; g = 0.0
    else:
        c = (acc[0]/wsum, acc[1]/wsum, acc[2]/wsum); g = gacc/wsum
    cols_flat += [c[0], c[1], c[2], min(1.0, g)]
cl = body.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT')
cl.data.foreach_set("color", cols_flat)
mat = bpy.data.materials.new("M_Piel_Anfibio_v5"); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
va = nt.nodes.new("ShaderNodeAttribute"); va.attribute_name = "Col"; va.attribute_type = 'GEOMETRY'
mult = nt.nodes.new("ShaderNodeMath"); mult.operation = 'MULTIPLY'; mult.inputs[1].default_value = 2.5
nt.links.new(va.outputs["Color"], bsdf.inputs["Base Color"])
nt.links.new(va.outputs["Alpha"], mult.inputs[0]); nt.links.new(mult.outputs[0], bsdf.inputs["Emission Strength"])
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
w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.65, 0.68, 1)
sd_ = bpy.data.lights.new("Sol", 'SUN'); sd_.energy = 1.2
so = bpy.data.objects.new("Sol", sd_); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(30))
cd = bpy.data.cameras.new("Cam"); cd.lens = 85
cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -5.2, 1.0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = f"{OUT}/habitante_v6_frontal.png"; bpy.ops.render.render(write_still=True)
tgt = Vector((0, 0, 1.0)); cam.location = (3.6, -3.6, 1.6)
cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = f"{OUT}/habitante_v6_3q.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/habitante_v6.blend")
print("V5 OK")
