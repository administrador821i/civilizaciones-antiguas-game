import bpy, bmesh, math, os
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
N_ST, RING, L = 48, 40, 28.0
def prof(t):
    if t < 0.2: return max(0.16, math.sin(math.pi/2 * t/0.2) ** 0.6)
    if t < 0.62: return 1.0
    if t < 0.9: return 1.0 - 0.72 * ((t-0.62)/0.28) ** 1.6
    return 0.28
def bump(t, a, b):
    return math.sin(math.pi*(t-a)/(b-a)) if a < t < b else 0.0
bm = bmesh.new(); rings = []
for i in range(N_ST + 1):
    t = i / N_ST; x = -L/2 + L*t; f = prof(t)
    hz, hy = 3.3*f, 2.6*f
    fluke = 1 + 2.6*(t-0.9)/0.1 if t > 0.9 else 1.0
    ring = []
    for k in range(RING):
        a = 2*math.pi*k/RING; s_, c_ = math.sin(a), math.cos(a)
        y = hy*c_*fluke
        z = (hz*s_ if s_ > 0 else hz*0.95*s_) * (0.25 if t > 0.9 else 1.0)
        # aleta dorsal: cresta en el lomo entre t 0.36 y 0.52
        if s_ > 0.85 and abs(c_) < 0.5: z += 1.9*bump(t, 0.36, 0.52)
        # pectorales: abultamiento lateral largo en el tercio anterior del cuerpo
        if -0.6 < s_ < 0.1 and abs(c_) > 0.6:
            b2 = bump(t, 0.16, 0.42)
            y += math.copysign(0.9*b2*hy, c_); z -= 0.5*b2*hz*0.5
        # pliegues de garganta
        if t < 0.3 and s_ < -0.2 and abs(c_) < 0.8:
            z -= 0.22*abs(math.sin(k*1.7))*(1 - t/0.3)
        ring.append(bm.verts.new((x, y, z)))
    rings.append(ring)
front = bm.verts.new((-L/2, 0, 0)); back = bm.verts.new((L/2, 0, 0))
for i in range(N_ST):
    for k in range(RING):
        k2 = (k+1) % RING
        bm.faces.new((rings[i][k], rings[i][k2], rings[i+1][k2], rings[i+1][k]))
for k in range(RING):
    bm.faces.new((front, rings[0][(k+1) % RING], rings[0][k]))
    bm.faces.new((back, rings[-1][k], rings[-1][(k+1) % RING]))
def prism(p3, th, axis=(0, 1, 0)):
    ax = Vector(axis) * th
    v = [bm.verts.new(p + ax) for p in p3] + [bm.verts.new(p - ax) for p in p3]
    bm.faces.new(v[:3]); bm.faces.new(v[3:][::-1])
    for k in range(3):
        bm.faces.new((v[k], v[(k+1) % 3], v[3+(k+1) % 3], v[3+k]))
for sy in (1, -1):
    xt = L/2
    prism([Vector((xt-1.4, 0, 0.0)), Vector((xt+0.9, 0, sy*2.6)), Vector((xt-0.3, 0, sy*0.4))], 0.18)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
mesh = bpy.data.meshes.new("Leviatan_Filtrador_28m"); bm.to_mesh(mesh); bm.free(); mesh.update()
obj = bpy.data.objects.new(mesh.name, mesh); bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.shade_smooth()
bpy.ops.object.modifier_add(type='SUBSURF'); obj.modifiers["Subdivision"].levels = 1
bpy.ops.object.modifier_apply(modifier="Subdivision")
# colores: lomo azul-gris, vientre claro, puntos cian en flancos y pectorales
cols = []
for v in mesh.vertices:
    p = v.co
    base = (0.20, 0.27, 0.34)
    if p.z < -1.2 and abs(p.y) < 2.2: base = (0.74, 0.80, 0.84)
    glow = 0.0
    if abs(p.y) > 1.2 and math.sin(p.x*3.1)*math.sin(p.z*4.3) > 0.85: glow = 0.8
    if 0.16*L/2*0 + (-14 + 28*0.16) < p.x < (-14 + 28*0.42) and abs(p.y) > 2.2 and p.z < 0.5: glow = max(glow, 0.5)
    cols += [base[0], base[1], base[2], glow]
cl = mesh.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); cl.data.foreach_set("color", cols)
mat = bpy.data.materials.new("M_Leviatan_v3"); mat.use_nodes = True
nt = mat.node_tree; b = nt.nodes["Principled BSDF"]
at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "Col"; at.attribute_type = 'GEOMETRY'
mm = nt.nodes.new("ShaderNodeMath"); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 3.0
nt.links.new(at.outputs["Color"], b.inputs["Base Color"]); nt.links.new(at.outputs["Alpha"], mm.inputs[0]); nt.links.new(mm.outputs[0], b.inputs["Emission Strength"])
b.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1); b.inputs["Roughness"].default_value = 0.4
mesh.materials.append(mat)
print("LEV3_VERTS", len(mesh.vertices), "DIMS", tuple(round(c,2) for c in obj.dimensions), flush=True)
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
sc.render.filepath = f"{OUT}/leviatan_v3_perfil.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v3.blend"); print("LEV3 OK", flush=True)
