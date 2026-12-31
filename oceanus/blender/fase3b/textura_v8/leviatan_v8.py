import bpy, bmesh, math, os, sys
from mathutils import Vector
OUT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, OUT)
from shapes import LOMO, VIENTRE, FINS, panel_to_model, curve_at
BODY_ONLY = "--body-only" in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
N_SEC, RING = 44, 32
def sec_k(t):  # semianchura / semialtura: 0.9 en el pecho, 0.5 en el pedúnculo
    if t < 0.1: return 0.85
    if t < 0.45: return 0.9
    return max(0.5, 0.9 - 0.4*(t-0.45)/0.4)
bm = bmesh.new()
x_nose = panel_to_model(18, 0)[0]; x_stock = panel_to_model(725, 0)[0]
rings = []
for i in range(N_SEC + 1):
    t = i / N_SEC
    x = x_nose + (x_stock - x_nose)*t
    px = 18 + (x + 14.0)*28.06
    top = panel_to_model(px, curve_at(LOMO, px))[1]
    bot = panel_to_model(px, curve_at(VIENTRE, px))[1]
    zc, hz = (top+bot)/2, max(0.12, (top-bot)/2)
    hy = sec_k(t)*hz
    rings.append([bm.verts.new((x, hy*math.cos(2*math.pi*k/RING), zc + hz*math.sin(2*math.pi*k/RING))) for k in range(RING)])
for i in range(N_SEC):
    for k in range(RING):
        k2 = (k+1) % RING
        bm.faces.new((rings[i][k], rings[i][k2], rings[i+1][k2], rings[i+1][k]))
for ring, flip in ((rings[0], False), (rings[-1], True)):
    c = bm.verts.new((sum(v.co.x for v in ring)/RING, 0.0, sum(v.co.z for v in ring)/RING))
    for k in range(RING):
        k2 = (k+1) % RING
        bm.faces.new((c, ring[k], ring[k2]) if flip else (c, ring[k2], ring[k]))
def fin_slab(poly_px, th):
    pts = []
    for px, py in poly_px:
        mx, mz = panel_to_model(px, py)
        pts.append(Vector((mx, 0.0, mz)))
    top = [bm.verts.new(p + Vector((0, th, 0))) for p in pts]
    bot = [bm.verts.new(p - Vector((0, th, 0))) for p in pts]
    n = len(pts)
    bm.faces.new(top); bm.faces.new(bot[::-1])
    for k in range(n):
        k2 = (k+1) % n
        bm.faces.new((top[k], top[k2], bot[k2], bot[k]))
if not BODY_ONLY:
    for poly in FINS.values():
        fin_slab(poly, 0.07)
    from shapes import WHISKERS
    for (p0, p1) in WHISKERS:
        a = Vector(panel_to_model(*p0)) if False else None
        m0, m1 = panel_to_model(*p0), panel_to_model(*p1)
        A, B = Vector((m0[0], 0.0, m0[1])), Vector((m1[0], 0.0, m1[1]))
        d = B - A; L_ = d.length
        for k in range(6):
            pass
        ring0 = [A + Vector((0.03*math.cos(2*math.pi*k/6), 0.03*math.sin(2*math.pi*k/6), 0)) for k in range(6)]
        ring1 = [B + Vector((0.01*math.cos(2*math.pi*k/6), 0.01*math.sin(2*math.pi*k/6), 0)) for k in range(6)]
        # tubo sencillo: anillo en A y en B alineados con la dirección
        q = d.normalized().to_track_quat('Z', 'Y')
        r0 = [bm.verts.new(A + q @ (Vector((0.03*math.cos(2*math.pi*k/6), 0.03*math.sin(2*math.pi*k/6), 0)))) for k in range(6)]
        r1 = [bm.verts.new(B + q @ (Vector((0.01*math.cos(2*math.pi*k/6), 0.01*math.sin(2*math.pi*k/6), 0)))) for k in range(6)]
        for k in range(6):
            k2 = (k+1) % 6
            bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
        bm.faces.new(r0[::-1]); bm.faces.new(r1)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
mesh = bpy.data.meshes.new("Leviatan_Filtrador_28m"); bm.to_mesh(mesh); bm.free(); mesh.update()
obj = bpy.data.objects.new(mesh.name, mesh); bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.shade_smooth()
bpy.ops.object.modifier_add(type='SUBSURF'); obj.modifiers["Subdivision"].levels = 1
bpy.ops.object.modifier_apply(modifier="Subdivision")
uv = mesh.uv_layers.new(name="UVMap")
for loop in mesh.loops:
    p = mesh.vertices[loop.vertex_index].co
    px = 18 + (p.x + 14.0)*28.06
    crop_x = px/1.5126
    crop_y = (131.0 - p.z*28.8)/1.5126
    uv.data[loop.index].uv = (min(1,max(0,crop_x/595.0)), min(1,max(0,1 - crop_y/205.0)))

# textura preparada en prep_tex.py (2048²): color con alfa y máscara de brillo
img_col = bpy.data.images.load(f"{OUT}/lev_color_v7.png")
img_gl = bpy.data.images.load(f"{OUT}/lev_glow_v7.png")
# material: color de la lámina donde hay pintura; procedural donde no (vientre blanco, fondo)
mat = bpy.data.materials.new("M_Leviatan_v7"); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "UVMap"
tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img_col; tc.interpolation = 'Linear'
tg = nt.nodes.new("ShaderNodeTexImage"); tg.image = img_gl
proc = nt.nodes.new("ShaderNodeRGB"); proc.outputs[0].default_value = (0.20, 0.27, 0.34, 1)
mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
nt.links.new(uvn.outputs["UV"], tc.inputs["Vector"]); nt.links.new(uvn.outputs["UV"], tg.inputs["Vector"])
nt.links.new(tc.outputs["Alpha"], mix.inputs["Factor"])
nt.links.new(proc.outputs[0], mix.inputs[6]); nt.links.new(tc.outputs["Color"], mix.inputs[7])
# lomo y vientre vistos desde arriba o abajo: mezcla hacia color liso (sin rayas de proyección)
geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(geo.outputs["Normal"], sep.inputs[0])
ab = nt.nodes.new("ShaderNodeMath"); ab.operation = 'ABSOLUTE'; nt.links.new(sep.outputs["Z"], ab.inputs[0])
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = 0.55; mr.inputs["From Max"].default_value = 0.9
nt.links.new(ab.outputs[0], mr.inputs["Value"])
flat = nt.nodes.new("ShaderNodeRGB"); flat.outputs[0].default_value = (0.42, 0.50, 0.56, 1)
mix2 = nt.nodes.new("ShaderNodeMix"); mix2.data_type = 'RGBA'
nt.links.new(mr.outputs[0], mix2.inputs["Factor"])
nt.links.new(mix.outputs[2], mix2.inputs[6]); nt.links.new(flat.outputs[0], mix2.inputs[7])
nt.links.new(mix2.outputs[2], bsdf.inputs["Base Color"])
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
suffix = "_bodyonly" if BODY_ONLY else ""
sc.render.filepath = f"{OUT}/leviatan_v7_perfil{suffix}.png"; bpy.ops.render.render(write_still=True)
if not BODY_ONLY:
    cam.location = (-42, -42, 16); cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f"{OUT}/leviatan_v7_3q.png"; bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v7.blend", compress=True)
print("LEV7 OK", flush=True)
