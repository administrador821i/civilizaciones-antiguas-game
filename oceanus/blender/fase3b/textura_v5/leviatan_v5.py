import bpy, bmesh, math, os
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
SRC = "/home/user/oceanus_work/tex/08_fauna_nativa_pelagica.png"
bpy.ops.wm.read_factory_settings(use_empty=True)
N_ST, RING, L = 48, 40, 28.0
def prof(t):
    if t < 0.2: return max(0.16, math.sin(math.pi/2 * t/0.2) ** 0.6)
    if t < 0.62: return 1.0
    if t < 0.9: return 1.0 - 0.58 * ((t-0.62)/0.28) ** 1.6
    return max(0.2, 0.42 - 0.22*(t-0.9)/0.1)  # cola más gruesa que v4, se cierra en la punta
def bump(t, a, b):
    return math.sin(math.pi*(t-a)/(b-a)) if a < t < b else 0.0
bm = bmesh.new(); rings = []
for i in range(N_ST + 1):
    t = i / N_ST; x = -L/2 + L*t; f = prof(t)
    hz, hy = 3.3*f, 2.6*f
    if t < 0.14: hy *= 1.12; hz *= 0.82   # morro ancho y plano
    fluke = 1 + 2.6*(t-0.9)/0.1 if t > 0.9 else 1.0
    ring = []
    for k in range(RING):
        a = 2*math.pi*k/RING; s_, c_ = math.sin(a), math.cos(a)
        y = hy*c_*fluke
        z = (hz*s_ if s_ > 0 else hz*1.2*s_)  # vientre con volumen * (0.25 if t > 0.9 else 1.0)
        if -0.6 < s_ < 0.1 and abs(c_) > 0.6:
            y += math.copysign(0.25*bump(t, 0.16, 0.42)*hy, c_)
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
prism_faces = []
def prism(p3, th, axis):
    ax = Vector(axis) * th
    c = sum((p for p in p3), Vector()) / 3
    v = [bm.verts.new(p + ax) for p in p3] + [bm.verts.new(p - ax) for p in p3]
    fs = [bm.faces.new(v[:3]), bm.faces.new(v[3:][::-1])]
    for k in range(3):
        fs.append(bm.faces.new((v[k], v[(k+1) % 3], v[3+(k+1) % 3], v[3+k])))
    prism_faces.append((fs, c))
# pectorales: láminas separadas, ~1/3 de la longitud del cuerpo
hy3 = 2.6*prof(0.25)
for sy in (1, -1):
    prism([Vector((-7.5, sy*hy3*0.85, -0.6)), Vector((-3.0, sy*hy3*0.85, -1.4)), Vector((-9.8, sy*hy3*2.7, -3.6))], 0.12, (0, 0, 1))
# aleta dorsal, más atrás que antes
hz_d1, hz_d2 = 3.3*prof(0.44), 3.3*prof(0.56)
prism([Vector((-1.0, 0, hz_d1-1.0)), Vector((2.4, 0, hz_d2-1.0)), Vector((1.2, 0, 3.3*prof(0.5)+3.0))], 0.14, (0, 1, 0))
# lóbulos caudales (flukes) en el plano vertical
for sy in (1, -1):
    prism([Vector((12.6, 0, 0.0)), Vector((14.9, 0, sy*2.4)), Vector((13.7, 0, sy*0.4))], 0.18, (0, 1, 0))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
for fs, c in prism_faces:           # forzar normales hacia fuera en cada lámina
    for f in fs:
        if f.normal.dot(f.calc_center_median() - c) < 0: f.normal_flip()
mesh = bpy.data.meshes.new("Leviatan_Filtrador_28m"); bm.to_mesh(mesh); bm.free(); mesh.update()
obj = bpy.data.objects.new(mesh.name, mesh); bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.shade_smooth()
bpy.ops.object.modifier_add(type='SUBSURF'); obj.modifiers["Subdivision"].levels = 1
bpy.ops.object.modifier_apply(modifier="Subdivision")
# UV planar desde el perfil: u = x (−14.5…14.5), v = z (−5…5)
uv = mesh.uv_layers.new(name="UVMap")
for loop in mesh.loops:
    p = mesh.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = ((p.x + 14.5)/29.0, min(1, max(0, (p.z + 5.0)/10.0)))
# textura preparada en prep_tex.py (2048²): color con alfa y máscara de brillo
img_col = bpy.data.images.load(f"{OUT}/lev_color.png")
img_gl = bpy.data.images.load(f"{OUT}/lev_glow.png")
# material: color de la lámina donde hay pintura; procedural donde no (vientre blanco, fondo)
mat = bpy.data.materials.new("M_Leviatan_v4"); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "UVMap"
tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img_col; tc.interpolation = 'Linear'
tg = nt.nodes.new("ShaderNodeTexImage"); tg.image = img_gl
proc = nt.nodes.new("ShaderNodeRGB"); proc.outputs[0].default_value = (0.20, 0.27, 0.34, 1)
mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
nt.links.new(uvn.outputs["UV"], tc.inputs["Vector"]); nt.links.new(uvn.outputs["UV"], tg.inputs["Vector"])
nt.links.new(tc.outputs["Alpha"], mix.inputs["Factor"])
nt.links.new(proc.outputs[0], mix.inputs[6]); nt.links.new(tc.outputs["Color"], mix.inputs[7])
nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
mult = nt.nodes.new("ShaderNodeMath"); mult.operation = 'MULTIPLY'; mult.inputs[1].default_value = 4.0
nt.links.new(tg.outputs["Color"], mult.inputs[0]); nt.links.new(mult.outputs[0], bsdf.inputs["Emission Strength"])
bsdf.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1); bsdf.inputs["Roughness"].default_value = 0.4
mesh.materials.append(mat)
print("LEV4_VERTS", len(mesh.vertices), "DIMS", tuple(round(c,2) for c in obj.dimensions), flush=True)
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
sc.render.filepath = f"{OUT}/leviatan_v5_perfil.png"; bpy.ops.render.render(write_still=True)
cam.location = (-42, -42, 16); cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = f"{OUT}/leviatan_v5_3q.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v5.blend", compress=True); print("LEV5 OK", flush=True)
