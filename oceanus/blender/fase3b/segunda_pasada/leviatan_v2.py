import bpy, bmesh, math, os
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
N_ST, RING = 44, 32
L = 28.0
def prof(t):
    if t < 0.2: f = max(0.14, math.sin(math.pi/2 * t/0.2) ** 0.6)
    elif t < 0.62: f = 1.0
    elif t < 0.9: f = 1.0 - 0.72 * ((t-0.62)/0.28) ** 1.6
    else: f = 0.28
    return f
bm = bmesh.new()
rings = []
for i in range(N_ST + 1):
    t = i / N_ST
    x = -L/2 + L*t
    f = prof(t)
    hz, hy = 3.3*f, 2.6*f
    if t < 0.2: hz *= 0.85
    fluke = max(1.0, 1 + 2.6*(t-0.9)/0.1) if t > 0.9 else 1.0
    ring = []
    for k in range(RING):
        a = 2*math.pi*k/RING
        s_, c_ = math.sin(a), math.cos(a)
        y = hy*c_*fluke
        z = (hz*s_ if s_ > 0 else hz*0.8*s_) * (0.25 if t > 0.9 else 1.0)
        ring.append(bm.verts.new((x, y, z)))
    rings.append(ring)
front = bm.verts.new((-L/2, 0, 0)); back = bm.verts.new((L/2, 0, 0))
for i in range(N_ST):
    r0, r1 = rings[i], rings[i+1]
    for k in range(RING):
        k2 = (k+1) % RING
        bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
for k in range(RING):
    bm.faces.new((front, rings[0][(k+1) % RING], rings[0][k]))
    bm.faces.new((back, rings[-1][k], rings[-1][(k+1) % RING]))
bm.normal_update()
# aletas: dorsal y pectorales como prismas de 3 vértices engrosados
def prism(p3, th, axis=(0, 0, 1)):
    ax = Vector(axis) * th
    v = [bm.verts.new(p + ax) for p in p3] + [bm.verts.new(p - ax) for p in p3]
    bm.faces.new(v[:3]); bm.faces.new(v[3:][::-1])
    for k in range(3):
        bm.faces.new((v[k], v[(k+1) % 3], v[3+(k+1) % 3], v[3+k]))
fin_start = len(bm.verts)
# aleta dorsal: base en el lomo, punta hacia arriba y atrás
x0, x1 = -4.0, -1.0
z0 = 3.3*prof(0.42); z1 = 3.3*prof(0.5)
prism([Vector((x0, 0, z0-0.5)), Vector((x1, 0, z1-0.5)), Vector((x0+0.6, 0, z0+3.2))], 0.22)
# aletas pectorales largas a ambos lados del vientre
for sy in (1, -1):
    t0 = 0.22
    xr = -L/2 + L*t0; hy = 2.6*prof(t0); hz = 3.3*prof(t0)
    p = [Vector((xr, sy*hy*0.6, -0.4*hz)), Vector((xr+3.0, sy*hy*0.6, -0.9*hz)), Vector((xr-1.0, sy*hy*2.8, -1.1*hz))]
    prism(p, 0.25)
# aleta caudal horizontal (flukes): lóbulos triangulares en el extremo
for sy in (1, -1):
    xt = L/2
    prism([Vector((xt-1.4, 0, 0.0)), Vector((xt+0.9, 0, sy*2.4)), Vector((xt-0.3, 0, sy*0.4))], 0.18, axis=(0, 1, 0))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
bm.normal_update()
mesh = bpy.data.meshes.new("Leviatan_Filtrador_28m")
bm.to_mesh(mesh); bm.free()
mesh.update()
obj = bpy.data.objects.new("Leviatan_Filtrador_28m", mesh)
bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.shade_smooth()
# ajuste de altura: apoyar el lomo centrado en z=0 (ya lo está)
bpy.ops.object.modifier_add(type='SUBSURF')
obj.modifiers["Subdivision"].levels = 1
bpy.ops.object.modifier_apply(modifier="Subdivision")
# colores por vértice con brillo en alfa (aletas y puntos de flanco)
mesh = obj.data
n = len(mesh.vertices)
cols = []
for v in mesh.vertices:
    p = v.co
    base = (0.20, 0.27, 0.34)
    if p.z < -0.35*3.3*max(0.3, prof(0.5)) and abs(p.y) < 2.0: base = (0.72, 0.78, 0.82)
    glow = 0.0
    if abs(p.y) > 1.2 and math.sin(p.x*3.1)*math.sin(p.z*4.3) > 0.85: glow = 0.8
    cols += [base[0], base[1], base[2], glow]
cl = mesh.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT')
cl.data.foreach_set("color", cols)
mat = bpy.data.materials.new("M_Leviatan_v2"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]
at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "Col"; at.attribute_type = 'GEOMETRY'
mm = nt.nodes.new("ShaderNodeMath"); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 3.0
nt.links.new(at.outputs["Color"], b.inputs["Base Color"])
nt.links.new(at.outputs["Alpha"], mm.inputs[0]); nt.links.new(mm.outputs[0], b.inputs["Emission Strength"])
b.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1)
b.inputs["Roughness"].default_value = 0.4
b.inputs["Coat Weight"].default_value = 0.3
mesh.materials.append(mat)
print("LEV_VERTS", n, "DIMS", tuple(round(c,2) for c in obj.dimensions), flush=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
sc.render.resolution_x = 960; sc.render.resolution_y = 540; sc.render.film_transparent = False
w = bpy.data.worlds.new("Mundo"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.80, 0.86, 0.90, 1)
sd = bpy.data.lights.new("Sol", 'SUN'); sd.energy = 3.0
so = bpy.data.objects.new("Sol", sd); sc.collection.objects.link(so); so.rotation_euler = (math.radians(55), 0, math.radians(35))
cd = bpy.data.cameras.new("Cam"); cd.type = 'ORTHO'; cd.ortho_scale = 34
cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, -60, 0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = f"{OUT}/leviatan_v2_perfil.png"; bpy.ops.render.render(write_still=True)
cam.location = (0, 0, 60); cam.rotation_euler = (0, 0, 0)
sc.render.filepath = f"{OUT}/leviatan_v2_cenital.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v2.blend")
print("LEV2 OK", flush=True)
