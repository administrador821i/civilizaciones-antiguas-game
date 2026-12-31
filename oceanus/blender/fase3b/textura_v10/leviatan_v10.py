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
    def bez(p0, p1, t):
        mid = ((p0[0]+p1[0])/2, (p0[1]+p1[1])/2 + 12)   # curva hacia abajo, como en la lámina
        a_, b_, c_ = (1-t)**2, 2*(1-t)*t, t*t
        return (a_*p0[0]+b_*mid[0]+c_*p1[0], a_*p0[1]+b_*mid[1]+c_*p1[1])
    for (p0, p1) in WHISKERS:
        pts = [Vector((panel_to_model(*bez(p0, p1, i/8))[0], 0.0, panel_to_model(*bez(p0, p1, i/8))[1])) for i in range(9)]
        prev = None
        for i, P in enumerate(pts):
            r = 0.06*(1-i/10)+0.01
            if i < len(pts)-1:
                D = (pts[i+1]-P).normalized()
            else:
                D = (P-pts[i-1]).normalized()
            q = D.to_track_quat('Z', 'Y')
            ring = [bm.verts.new(P + q @ Vector((r*math.cos(2*math.pi*k/6), r*math.sin(2*math.pi*k/6), 0))) for k in range(6)]
            if prev is not None:
                for k in range(6):
                    k2 = (k+1) % 6
                    bm.faces.new((prev[k], prev[k2], ring[k2], ring[k]))
            else:
                bm.faces.new(ring[::-1])
            prev = ring
        bm.faces.new(prev)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
mesh = bpy.data.meshes.new("Leviatan_Filtrador_28m"); bm.to_mesh(mesh); bm.free(); mesh.update()
obj = bpy.data.objects.new(mesh.name, mesh); bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
bpy.ops.object.shade_smooth()
uv = mesh.uv_layers.new(name="UVMap")
for loop in mesh.loops:
    p = mesh.vertices[loop.vertex_index].co
    px = 18 + (p.x + 14.0)*28.06
    crop_x = px/1.5126
    crop_y = (131.0 - p.z*28.8)/1.5126
    uv.data[loop.index].uv = (min(1,max(0,crop_x/595.0)), min(1,max(0,1 - crop_y/205.0)))

# textura preparada en prep_tex.py (2048²): color con alfa y máscara de brillo
img_col = bpy.data.images.load(f"{OUT}/lev_color_v10.png")
img_gl = bpy.data.images.load(f"{OUT}/lev_glow_v10.png")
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
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = 0.85; mr.inputs["From Max"].default_value = 0.98
nt.links.new(ab.outputs[0], mr.inputs["Value"])
flat = nt.nodes.new("ShaderNodeRGB"); flat.outputs[0].default_value = (0.42, 0.50, 0.56, 1)
mix2 = nt.nodes.new("ShaderNodeMix"); mix2.data_type = 'RGBA'
nt.links.new(mr.outputs[0], mix2.inputs["Factor"])
nt.links.new(mix.outputs[2], mix2.inputs[6]); nt.links.new(flat.outputs[0], mix2.inputs[7])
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
suffix = "_bodyonly" if BODY_ONLY else ""
sc.render.filepath = f"{OUT}/leviatan_v10_perfil{suffix}.png"; bpy.ops.render.render(write_still=True)
if not BODY_ONLY:
    cam.location = (-42, -42, 16); cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f"{OUT}/leviatan_v10_3q.png"; bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/leviatan_v10.blend", compress=True)
bpy.ops.export_scene.gltf(filepath=f"{OUT}/leviatan_v10.glb", export_format='GLB')
print("LEV10 OK", flush=True)
