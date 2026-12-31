"""
Atlantis Classical Mediterranean Redesign (Blender 5.3)
Inspired directly by the 4 user reference images:
  1. templo_poseidon_lod0/1.glb: Multi-tiered classical travertine sanctuary with front triangular pediment,
     two colonnaded drums, 4 corner domed pavilions, and golden ribbed imperial dome + lantern.
  2. puente_atlante_lod0/1.glb: Bright Mediterranean limestone arched canal bridge with carved balustrades.
Uses real AmbientCG Rock020 normal/roughness maps for authentic stone surface depth without turning stone dark brown.
"""
import os, math
import bpy
import bmesh

ASSETS_ROOT = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets"
OUT_ATL = os.path.join(ASSETS_ROOT, "blender", "atlantis")
TEX_WEB = os.path.join(ASSETS_ROOT, "textures", "pbr_real")

ROCK_NRM = os.path.join(TEX_WEB, "rock020_normal.png")
ROCK_RGH = os.path.join(TEX_WEB, "rock020_rough.jpg")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_travertine_mat(name, base_rgb, rough_mult=0.72, normal_strength=0.45, metallic=0.03):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (base_rgb[0], base_rgb[1], base_rgb[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Real Roughness map modulated
    tex_r = nt.nodes.new("ShaderNodeTexImage")
    img_r = bpy.data.images.load(ROCK_RGH, check_existing=False)
    img_r.colorspace_settings.name = "Non-Color"
    img_r.reload(); img_r.pack()
    tex_r.image = img_r
    mult = nt.nodes.new("ShaderNodeMath")
    mult.operation = "MULTIPLY"; mult.use_clamp = True
    mult.inputs[1].default_value = rough_mult
    nt.links.new(tex_r.outputs["Color"], mult.inputs[0])
    nt.links.new(mult.outputs["Value"], bsdf.inputs["Roughness"])

    # Real Rock020 NormalGL map for stone micro-detail
    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(ROCK_NRM, check_existing=False)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.reload(); img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_gold_mat(name, rgb=(0.90, 0.72, 0.28), rough=0.26, metallic=0.32):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def box_uv(obj, scale=0.22, smooth=False):
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth


def add_box(name, size, loc, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(mat)
    box_uv(ob, 0.20, False)
    return ob


def add_cyl(name, r1, r2, h, segs, loc, mat, smooth=True):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=h, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    box_uv(ob, 0.22, smooth)
    return ob


def add_dome(name, radius, z_scale, loc, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=14, radius=radius, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.05], context="VERTS")
    for v in bm.verts:
        v.co.z *= z_scale
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat)
    box_uv(ob, 0.25, True)
    return ob


def export_lod(base_name, ratio=0.40):
    p0 = os.path.join(OUT_ATL, f"{base_name}_lod0.glb")
    p1 = os.path.join(OUT_ATL, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format="GLB", export_apply=True, export_materials="EXPORT")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and len(o.data.polygons) > 36:
            m = o.modifiers.new("LOD1", "DECIMATE")
            m.ratio = ratio
    bpy.ops.export_scene.gltf(filepath=p1, export_format="GLB", export_apply=True, export_materials="EXPORT")
    print(f"EXPORTED: {base_name} -> {os.path.getsize(p0)//1024}KB / {os.path.getsize(p1)//1024}KB")


# ===========================================================================
# 1. GRAN TEMPLO DE POSEIDON ESCALONADO (Referencia Foto 2)
# ===========================================================================
clear_scene()
m_trav = make_travertine_mat("Atl_Travertine_Bright", (0.91, 0.87, 0.79), rough_mult=0.68, normal_strength=0.40)
m_trim = make_travertine_mat("Atl_Travertine_Warm", (0.85, 0.79, 0.69), rough_mult=0.72, normal_strength=0.52)
m_gold = make_gold_mat("Atl_Imperial_Gold", (0.91, 0.73, 0.28), rough=0.24, metallic=0.32)

# Wide stepped classical podium + grand frontal staircase
add_cyl("Podium0", 13.8, 13.5, 1.0, 32, (0, 0, 0.5), m_trim, False)
add_cyl("Podium1", 12.6, 12.4, 1.0, 32, (0, 0, 1.5), m_trav, False)
add_cyl("Podium2", 11.4, 11.2, 0.9, 32, (0, 0, 2.45), m_trav, False)

# Grand frontal staircase & portico facing +Y (South towards canal)
for si in range(6):
    add_box(f"Stair_{si}", (7.6 - si * 0.25, 1.1, 0.45), (0, 13.8 - si * 0.75, 0.22 + si * 0.44), m_trav)
# Frontal portico (6 columns + triangular pediment)
for ci, cx in enumerate([-3.2, -1.9, -0.65, 0.65, 1.9, 3.2]):
    add_cyl(f"PorticoCol_{ci}", 0.34, 0.29, 6.2, 14, (cx, 10.6, 5.9), m_trav, True)
add_box("PorticoLintel", (7.6, 2.2, 0.9), (0, 10.6, 9.35), m_trim)
# Triangular classical pediment (prism)
bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=4.4, depth=2.1, location=(0, 10.6, 10.85))
ped = bpy.context.active_object
ped.name = "PorticoPediment"
ped.rotation_euler = (math.pi * 0.5, 0, 0)
ped.scale = (1.0, 0.42, 1.0)
bpy.ops.object.transform_apply(rotation=True, scale=True)
ped.data.materials.append(m_trav)
box_uv(ped, 0.22, False)

# Tier 1 Rotunda: 16 classical travertine columns + entablature
add_cyl("Tier1Core", 7.6, 7.5, 7.6, 28, (0, 0, 6.6), m_trim, True)
for i in range(16):
    a = (i / 16.0) * math.pi * 2.0
    cx, cy = math.cos(a) * 9.8, math.sin(a) * 9.8
    add_cyl(f"T1Col_{i}", 0.44, 0.38, 7.4, 14, (cx, cy, 6.6), m_trav, True)
    add_cyl(f"T1Cap_{i}", 0.42, 0.58, 0.5, 12, (cx, cy, 10.5), m_gold, True)
add_cyl("Tier1Ring", 10.6, 10.4, 1.25, 32, (0, 0, 11.2), m_trav, True)

# Tier 2 Upper Colonnaded Drum (Foto 2 silhouette!)
add_cyl("Tier2Core", 5.8, 5.7, 5.4, 24, (0, 0, 14.4), m_trav, True)
for i in range(14):
    a = (i / 14.0) * math.pi * 2.0
    cx, cy = math.cos(a) * 7.2, math.sin(a) * 7.2
    add_cyl(f"T2Col_{i}", 0.32, 0.27, 5.0, 12, (cx, cy, 14.3), m_trav, True)
add_cyl("Tier2Ring", 7.8, 7.7, 1.0, 28, (0, 0, 17.2), m_trav, True)

# 4 Flanking Classical Corner Pavilions with Golden Cupolas (Foto 2!)
for ka in (0.78, 2.35, 3.92, 5.50):
    px, py = math.cos(ka) * 10.8, math.sin(ka) * 10.8
    add_cyl(f"PavBase_{ka:.1f}", 2.2, 2.1, 4.2, 16, (px, py, 5.0), m_trim, True)
    for pi in range(6):
        pa = (pi / 6.0) * math.pi * 2.0
        add_cyl(f"PavCol_{ka:.1f}_{pi}", 0.18, 0.16, 3.8, 10, (px + math.cos(pa) * 1.65, py + math.sin(pa) * 1.65, 9.0), m_trav, True)
    add_cyl(f"PavCornice_{ka:.1f}", 2.15, 2.1, 0.5, 16, (px, py, 11.1), m_trav, True)
    add_dome(f"PavDome_{ka:.1f}", 1.85, 0.78, (px, py, 11.35), m_gold)

# Main Imperial Golden Ribbed Dome + Classical Lantern + Finial
add_dome("ImperialGoldenDome", 6.9, 0.78, (0, 0, 17.6), m_gold)
add_cyl("LanternDrum", 1.55, 1.50, 2.1, 16, (0, 0, 23.6), m_trav, True)
add_dome("LanternCap", 1.52, 0.85, (0, 0, 24.6), m_gold)
add_cyl("LanternSpire", 0.32, 0.05, 1.8, 10, (0, 0, 26.5), m_gold, True)

export_lod("templo_poseidon", ratio=0.38)


# ===========================================================================
# 2. PUENTE CLÁSICO MEDITERRÁNEO EN TRAVERTINO CLARO (Referencia Foto 3)
# ===========================================================================
clear_scene()
m_trav = make_travertine_mat("Bridge_Travertine", (0.90, 0.86, 0.77), rough_mult=0.72, normal_strength=0.55)
m_trim = make_travertine_mat("Bridge_StoneTrim", (0.83, 0.78, 0.69), rough_mult=0.76, normal_strength=0.65)

for i in range(15):
    t = (i / 14.0) * 2.0 - 1.0
    x = t * 7.2
    arch_z = 2.55 * (1.0 - t * t) + 0.30
    add_box(f"Deck_{i}", (1.18, 5.0, 0.60), (x, 0, arch_z), m_trav)
    for s in (-1, 1):
        # Classical carved stone balustrade rail + posts
        add_box(f"Rail_{i}_{s}", (1.15, 0.34, 0.24), (x, s * 2.32, arch_z + 1.08), m_trav)
        add_box(f"Plinth_{i}_{s}", (1.15, 0.38, 0.26), (x, s * 2.32, arch_z + 0.40), m_trim)
        add_cyl(f"Baluster_{i}_{s}", 0.11, 0.09, 0.56, 8, (x, s * 2.32, arch_z + 0.74), m_trav, True)

for sx in (-6.9, 6.9):
    add_box(f"Abutment_{sx}", (2.4, 5.6, 3.6), (sx, 0, -0.5), m_trim)
    for sy in (-2.35, 2.35):
        add_box(f"EndPost_{sx}_{sy}", (0.62, 0.62, 1.55), (sx, sy, 1.25), m_trav)

export_lod("puente_atlante", ratio=0.40)
print("ATLANTIS_CLASSICAL_REDESIGN_DONE")
