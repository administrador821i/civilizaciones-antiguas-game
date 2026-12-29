"""
Apply REAL 1K PBR textures from user's g:\descargas\ to Earth monuments, bridges & boulders (Blender 5.3):
  - AmbientCG Rock020_1K-PNG (Color + NormalGL + Roughness) -> Atlantis bridges, Temple stylobate, shared rock texture
  - Poly Haven boulder_01_1k.blend -> Exported real photogrammetry boulder GLB+LOD + Babylon stone base
  - Poly Haven namaqualand_boulder_02_1k.blend -> Exported real photogrammetry boulder GLB+LOD + Petra cliff facade
  - Also copies web-ready PBR maps into assets/textures/pbr_real/ for Three.js rocks & masonry!
"""
import os, math, shutil
import bpy
import bmesh
from mathutils import Vector

ASSETS_ROOT = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets"
BLENDER_OUT = os.path.join(ASSETS_ROOT, "blender")
TEX_WEB_OUT = os.path.join(ASSETS_ROOT, "textures", "pbr_real")
os.makedirs(TEX_WEB_OUT, exist_ok=True)
os.makedirs(os.path.join(BLENDER_OUT, "shared"), exist_ok=True)

# Real user PBR sources
ROCK020_DIR = r"G:\descargas\Rock020_1K-PNG"
BOULDER01_DIR = r"G:\descargas\boulder_01_1k.blend"
NAMAQ_DIR = r"G:\descargas\namaqualand_boulder_02_1k.blend"

ROCK020_COL = os.path.join(ROCK020_DIR, "Rock020_1K-PNG_Color.png")
ROCK020_NRM = os.path.join(ROCK020_DIR, "Rock020_1K-PNG_NormalGL.png")
ROCK020_RGH = os.path.join(ROCK020_DIR, "Rock020_1K-PNG_Roughness.png")

B01_BLEND = os.path.join(BOULDER01_DIR, "boulder_01_1k.blend")
B01_COL = os.path.join(BOULDER01_DIR, "textures", "boulder_01_diff_1k.jpg")
B01_NRM = os.path.join(BOULDER01_DIR, "textures", "boulder_01_nor_gl_1k.exr")
B01_RGH = os.path.join(BOULDER01_DIR, "textures", "boulder_01_rough_1k.exr")

NAM_BLEND = os.path.join(NAMAQ_DIR, "namaqualand_boulder_02_1k.blend")
NAM_COL = os.path.join(NAMAQ_DIR, "textures", "namaqualand_boulder_02_diff_1k.jpg")
NAM_NRM = os.path.join(NAMAQ_DIR, "textures", "namaqualand_boulder_02_nor_gl_1k.exr")
NAM_RGH = os.path.join(NAMAQ_DIR, "textures", "namaqualand_boulder_02_rough_1k.exr")

# Copy & convert web-ready textures to assets/textures/pbr_real/
def save_web_tex(src, dst_name, is_srgb=True, resize_to=512):
    dst = os.path.join(TEX_WEB_OUT, dst_name)
    img = bpy.data.images.load(src, check_existing=False)
    img.colorspace_settings.name = "sRGB" if is_srgb else "Non-Color"
    if resize_to and (img.size[0] > resize_to or img.size[1] > resize_to):
        img.scale(resize_to, resize_to)
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG" if dst_name.lower().endswith(".jpg") else "PNG"
    scene.render.image_settings.quality = 88
    scene.render.image_settings.color_mode = "RGB"
    img.save_render(dst) if False else None
    img.filepath_raw = dst
    img.file_format = "JPEG" if dst_name.lower().endswith(".jpg") else "PNG"
    img.save()
    bpy.data.images.remove(img)
    print(f"WEB_TEX: {dst_name} ({os.path.getsize(dst)//1024}KB)")
    return dst

print("Converting & staging 1K/512 web-ready real PBR maps...")
WEB_ROCK020_COL = save_web_tex(ROCK020_COL, "rock020_color.jpg", True, 1024)
WEB_ROCK020_NRM = save_web_tex(ROCK020_NRM, "rock020_normal.png", False, 512)
WEB_ROCK020_RGH = save_web_tex(ROCK020_RGH, "rock020_rough.jpg", False, 512)

WEB_B01_COL = save_web_tex(B01_COL, "boulder01_color.jpg", True, 1024)
WEB_B01_NRM = save_web_tex(B01_NRM, "boulder01_normal.png", False, 512)
WEB_B01_RGH = save_web_tex(B01_RGH, "boulder01_rough.jpg", False, 512)

WEB_NAM_COL = save_web_tex(NAM_COL, "namaq02_color.jpg", True, 1024)
WEB_NAM_NRM = save_web_tex(NAM_NRM, "namaq02_normal.png", False, 512)
WEB_NAM_RGH = save_web_tex(NAM_RGH, "namaq02_rough.jpg", False, 512)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_real_pbr_mat(name, col_path, rgh_path, nrm_path, metallic=0.04, normal_strength=1.25, tint=None, rough_mult=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Albedo
    tex_a = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(col_path, check_existing=False)
    img_a.colorspace_settings.name = "sRGB"
    img_a.reload()
    img_a.pack()
    tex_a.image = img_a

    if tint:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 0.45
        mix.inputs[7].default_value = (tint[0], tint[1], tint[2], 1.0)
        nt.links.new(tex_a.outputs["Color"], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness
    tex_r = nt.nodes.new("ShaderNodeTexImage")
    img_r = bpy.data.images.load(rgh_path, check_existing=False)
    img_r.colorspace_settings.name = "Non-Color"
    img_r.reload()
    img_r.pack()
    tex_r.image = img_r
    if rough_mult != 1.0:
        m = nt.nodes.new("ShaderNodeMath")
        m.operation = "MULTIPLY"
        m.use_clamp = True
        m.inputs[1].default_value = rough_mult
        nt.links.new(tex_r.outputs["Color"], m.inputs[0])
        nt.links.new(m.outputs["Value"], bsdf.inputs["Roughness"])
    else:
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    # Normal
    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(nrm_path, check_existing=False)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.reload()
    img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_simple_pbr(name, rgb, rough=0.35, metallic=0.25):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def box_uv_and_crack(obj, uv_scale=0.24, crack_amp=0.025, subdiv=1, smooth=False):
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    if subdiv > 0:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=subdiv, use_grid_fill=True)
    if crack_amp > 0:
        for v in bm.verts:
            p = v.co
            n1 = math.sin(p.x * 2.5 + math.cos(p.z * 2.1 + p.y * 1.8))
            n2 = math.cos(p.y * 3.9 - math.sin(p.x * 3.4 + p.z * 2.9))
            ridge = 1.0 - abs(n1 * 0.6 + n2 * 0.4)
            v.co += v.normal * ((ridge - 0.55) * crack_amp)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * uv_scale, co.y * uv_scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * uv_scale, co.z * uv_scale)
            else:
                loop[uv_layer].uv = (co.x * uv_scale, co.z * uv_scale)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = smooth


def add_box(name, size, loc, mat, uv_scale=0.24, crack=0.025, subdiv=1):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(mat)
    box_uv_and_crack(ob, uv_scale=uv_scale, crack_amp=crack, subdiv=subdiv)
    return ob


def add_cyl(name, r1, r2, depth, segs, loc, mat, uv_scale=0.24, crack=0.012, smooth=False):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    box_uv_and_crack(ob, uv_scale=uv_scale, crack_amp=crack, subdiv=0, smooth=smooth)
    return ob


def export_lod_pair(out_dir, base_name, ratio_lod1=0.36):
    os.makedirs(out_dir, exist_ok=True)
    p0 = os.path.join(out_dir, f"{base_name}_lod0.glb")
    p1 = os.path.join(out_dir, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format="GLB", export_apply=True, export_materials="EXPORT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and len(obj.data.polygons) > 32:
            mod = obj.modifiers.new(name="LOD1_Dec", type="DECIMATE")
            mod.ratio = ratio_lod1
    bpy.ops.export_scene.gltf(filepath=p1, export_format="GLB", export_apply=True, export_materials="EXPORT")
    print(f"EXPORTED: {base_name} -> {os.path.getsize(p0)//1024}KB / {os.path.getsize(p1)//1024}KB")


# ===========================================================================
# 1. EXPORT REAL PHOTOGRAMMETRY BOULDERS FROM USER .blend FILES -> shared/
# ===========================================================================
def export_blend_boulder(blend_path, out_name, col_p, rgh_p, nrm_p, target_radius=1.8):
    clear_scene()
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    # Pick ONLY the single hero mesh in the active view layer (avoid hidden LOD collections)
    vl_meshes = [o for o in bpy.context.view_layer.objects if o.type == "MESH" and len(o.data.polygons) > 10]
    if not vl_meshes:
        vl_meshes = [o for o in bpy.data.objects if o.type == "MESH" and len(o.data.polygons) > 10]
        if vl_meshes:
            bpy.context.scene.collection.objects.link(vl_meshes[0])
    if not vl_meshes:
        return
    hero = max(vl_meshes, key=lambda o: len(o.data.polygons))
    for o in list(bpy.data.objects):
        if o != hero:
            bpy.data.objects.remove(o, do_unlink=True)
    ob = hero
    ob.hide_viewport = False
    ob.hide_set(False)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    ob.name = out_name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize scale & seat base slightly below Z=0 for grounded contact
    coords = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    xs = [c.x for c in coords]; ys = [c.y for c in coords]; zs = [c.z for c in coords]
    cx, cy, min_z = (min(xs)+max(xs))*0.5, (min(ys)+max(ys))*0.5, min(zs)
    max_span = max(max(xs)-min(xs), max(ys)-min(ys), max(zs)-min(zs), 0.01)
    s = (target_radius * 2.0) / max_span
    ob.location = (-cx * s, -cy * s, -min_z * s - 0.12)
    ob.scale = (s, s, s)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Replace material with clean web-ready packed PBR (no EXR export glitches)
    mat = make_real_pbr_mat(f"{out_name}_Mat", col_p, rgh_p, nrm_p, metallic=0.03, normal_strength=1.35)
    ob.data.materials.clear()
    ob.data.materials.append(mat)

    # Decimate LOD0 to web-friendly high detail (~2800 tris) & LOD1 (~700 tris)
    polys = len(ob.data.polygons)
    if polys > 3200:
        mod0 = ob.modifiers.new("WebLOD0", "DECIMATE")
        mod0.ratio = min(1.0, 2600.0 / polys)
    export_lod_pair(os.path.join(BLENDER_OUT, "shared"), out_name, ratio_lod1=0.28)


export_blend_boulder(B01_BLEND, "boulder_01", WEB_B01_COL, WEB_B01_RGH, WEB_B01_NRM, target_radius=1.8)
export_blend_boulder(NAM_BLEND, "namaqualand_boulder_02", WEB_NAM_COL, WEB_NAM_RGH, WEB_NAM_NRM, target_radius=1.9)


# ===========================================================================
# 2. ATLANTIS BRIDGE: REAL AmbientCG Rock020_1K-PNG on Arches, Deck & Submerged Piers
# ===========================================================================
clear_scene()
m_rock20 = make_real_pbr_mat("Atl_Rock020_Real", WEB_ROCK020_COL, WEB_ROCK020_RGH, WEB_ROCK020_NRM, metallic=0.04, normal_strength=1.45, tint=(0.95, 0.93, 0.88))
m_boulder = make_real_pbr_mat("Atl_Boulder01_Real", WEB_B01_COL, WEB_B01_RGH, WEB_B01_NRM, metallic=0.04, normal_strength=1.35)
m_orich = make_simple_pbr("Atl_Orich_Warm", (0.86, 0.62, 0.24), rough=0.30, metallic=0.28)

for i in range(13):
    t = (i / 12.0) * 2.0 - 1.0
    x = t * 7.2
    arch_z = 2.65 * (1.0 - t * t) + 0.35
    add_box(f"BridgeDeck_{i}", (1.35, 5.2, 0.68), (x, 0, arch_z), m_rock20, uv_scale=0.22, crack=0.03, subdiv=1)
    for s in (-1, 1):
        add_box(f"Parapet_{i}_{s}", (1.28, 0.44, 0.85), (x, s * 2.38, arch_z + 0.72), m_boulder, uv_scale=0.28, crack=0.02, subdiv=1)
        if i % 2 == 0:
            add_cyl(f"Finial_{i}_{s}", 0.18, 0.14, 0.55, 10, (x, s * 2.38, arch_z + 1.34), m_orich, crack=0.004, smooth=True)

for sx in (-6.8, 6.8):
    add_box(f"Pier_{sx}", (2.5, 5.9, 3.8), (sx, 0, -0.4), m_rock20, uv_scale=0.20, crack=0.05, subdiv=2)
    for sy in (-2.5, 2.5):
        add_cyl(f"Pillar_{sx}_{sy}", 0.46, 0.38, 3.6, 14, (sx, sy, 2.4), m_boulder, uv_scale=0.26, crack=0.015)
        add_cyl(f"Cap_{sx}_{sy}", 0.60, 0.44, 0.45, 14, (sx, sy, 4.35), m_orich, crack=0.005, smooth=True)

export_lod_pair(os.path.join(BLENDER_OUT, "atlantis"), "puente_atlante")


# ===========================================================================
# 3. ATLANTIS TEMPLO DE POSEIDON: Rock020 Real Stone Base + Boulder01 Columns + Smooth Orichalcum Dome
# ===========================================================================
clear_scene()
m_rock20 = make_real_pbr_mat("Atl_Rock020_Real", WEB_ROCK020_COL, WEB_ROCK020_RGH, WEB_ROCK020_NRM, metallic=0.04, normal_strength=1.35)
m_stone_light = make_real_pbr_mat("Atl_LightMarbleStone", WEB_B01_COL, WEB_B01_RGH, WEB_B01_NRM, metallic=0.04, normal_strength=1.05, tint=(1.0, 0.97, 0.92), rough_mult=0.72)
m_orich = make_simple_pbr("Atl_Orichalcum_Dome", (0.86, 0.64, 0.24), rough=0.28, metallic=0.30)

add_cyl("Step0", 12.2, 12.0, 0.9, 32, (0, 0, 0.45), m_rock20, uv_scale=0.18, crack=0.025)
add_cyl("Step1", 11.2, 11.0, 0.85, 32, (0, 0, 1.32), m_stone_light, uv_scale=0.20, crack=0.018)
add_cyl("Step2", 10.2, 10.0, 0.80, 32, (0, 0, 2.14), m_stone_light, uv_scale=0.20, crack=0.015)
add_cyl("CellaDrum", 6.8, 6.6, 9.2, 28, (0, 0, 7.1), m_orich, uv_scale=0.2, crack=0.008, smooth=True)

for i in range(16):
    a = (i / 16.0) * math.pi * 2.0
    cx, cy = math.cos(a) * 9.0, math.sin(a) * 9.0
    add_cyl(f"ColBase_{i}", 0.76, 0.62, 0.65, 14, (cx, cy, 2.86), m_rock20, uv_scale=0.32, crack=0.012)
    add_cyl(f"ColShaft_{i}", 0.56, 0.48, 8.2, 16, (cx, cy, 7.28), m_stone_light, uv_scale=0.28, crack=0.016, smooth=True)
    add_cyl(f"ColCap_{i}", 0.52, 0.82, 0.68, 14, (cx, cy, 11.72), m_orich, crack=0.006, smooth=True)

add_cyl("Entablature", 9.8, 9.6, 1.35, 32, (0, 0, 12.72), m_stone_light, uv_scale=0.22, crack=0.02)
add_cyl("GoldTrim", 10.1, 10.0, 0.42, 32, (0, 0, 13.55), m_orich, crack=0.004, smooth=True)

bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=9.2, location=(0, 0, 13.6))
dome = bpy.context.active_object
dome.name = "OrichalcumDome"
bm = bmesh.new()
bm.from_mesh(dome.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.1], context="VERTS")
for v in bm.verts:
    v.co.z *= 0.72
bm.to_mesh(dome.data)
bm.free()
dome.data.materials.append(m_orich)
box_uv_and_crack(dome, uv_scale=0.22, crack_amp=0.005, subdiv=0, smooth=True)
add_cyl("DomeSpire", 1.15, 0.18, 2.8, 16, (0, 0, 21.4), m_orich, crack=0.004, smooth=True)

export_lod_pair(os.path.join(BLENDER_OUT, "atlantis"), "templo_poseidon")


# ===========================================================================
# 4. PETRA AL-KHAZNEH: REAL Poly Haven namaqualand_boulder_02_1k Rock-Cut Facade!
# ===========================================================================
clear_scene()
m_namaq = make_real_pbr_mat("Petra_Namaqualand_Real", WEB_NAM_COL, WEB_NAM_RGH, WEB_NAM_NRM, metallic=0.03, normal_strength=1.45, tint=(0.98, 0.76, 0.66))
m_rock_trim = make_real_pbr_mat("Petra_Rock020_Trim", WEB_ROCK020_COL, WEB_ROCK020_RGH, WEB_ROCK020_NRM, metallic=0.03, normal_strength=1.2, tint=(1.0, 0.80, 0.68))

add_box("CliffFacadeBack", (24.0, 5.0, 32.0), (0, -2.8, 16.0), m_namaq, uv_scale=0.14, crack=0.12, subdiv=3)
for ci, cx in enumerate([-8.2, -5.0, -2.1, 2.1, 5.0, 8.2]):
    add_cyl(f"LowerCol_{ci}", 0.68, 0.56, 12.2, 16, (cx, 0.4, 6.8), m_namaq, uv_scale=0.22, crack=0.02)
    add_cyl(f"LowerCap_{ci}", 0.62, 0.92, 0.95, 14, (cx, 0.4, 13.2), m_rock_trim, uv_scale=0.28, crack=0.015)

add_box("LowerEntablature", (19.6, 2.6, 2.1), (0, 0.2, 14.7), m_namaq, uv_scale=0.18, crack=0.035, subdiv=2)
add_box("LowerPediment", (11.5, 2.4, 2.2), (0, 0.35, 16.8), m_rock_trim, uv_scale=0.20, crack=0.025, subdiv=1)
add_cyl("UpperTholos", 2.9, 2.75, 8.4, 24, (0, 0.2, 21.8), m_namaq, uv_scale=0.18, crack=0.025, smooth=True)
add_cyl("TholosCone", 3.1, 0.35, 3.6, 24, (0, 0.2, 27.8), m_rock_trim, uv_scale=0.22, crack=0.015, smooth=True)
add_cyl("TholosUrn", 0.55, 0.72, 1.4, 14, (0, 0.2, 30.2), m_rock_trim, uv_scale=0.30, crack=0.01, smooth=True)

for sx in (-6.6, 6.6):
    add_box(f"SplitWing_{sx}", (5.2, 2.2, 8.8), (sx, -0.2, 21.6), m_namaq, uv_scale=0.18, crack=0.04, subdiv=2)
    add_box(f"SplitRoof_{sx}", (5.6, 2.5, 1.6), (sx, -0.1, 26.6), m_rock_trim, uv_scale=0.20, crack=0.025, subdiv=1)

export_lod_pair(os.path.join(BLENDER_OUT, "petra"), "al_khazneh")


# ===========================================================================
# 5. BABYLON ISHTAR GATE: REAL Poly Haven boulder_01 Base + Glazed Lapis + Gold
# ===========================================================================
clear_scene()
m_b01 = make_real_pbr_mat("Bab_Boulder01_Base", WEB_B01_COL, WEB_B01_RGH, WEB_B01_NRM, metallic=0.03, normal_strength=1.35)
m_lapis = make_real_pbr_mat("Bab_LapisRock", WEB_ROCK020_COL, WEB_ROCK020_RGH, WEB_ROCK020_NRM, metallic=0.14, normal_strength=1.15, tint=(0.14, 0.36, 0.88), rough_mult=0.42)
m_gold = make_simple_pbr("Bab_GoldRelief", (0.88, 0.68, 0.24), rough=0.30, metallic=0.28)

for sx in (-6.8, 6.8):
    add_box(f"IshtarTower_{sx}", (5.6, 6.2, 15.2), (sx, 0, 7.6), m_lapis, uv_scale=0.22, crack=0.025, subdiv=2)
    add_box(f"IshtarBand_{sx}", (5.85, 6.45, 0.75), (sx, 0, 12.6), m_gold, crack=0.008, subdiv=1)
    add_box(f"IshtarBase_{sx}", (6.2, 6.8, 2.2), (sx, 0, 1.1), m_b01, uv_scale=0.24, crack=0.04, subdiv=2)
    for ci in range(-2, 3):
        add_box(f"Cren_{sx}_{ci}", (0.85, 0.9, 1.35), (sx + ci * 1.15, 2.7, 15.8), m_lapis, uv_scale=0.30, crack=0.01, subdiv=0)
        add_box(f"CrenB_{sx}_{ci}", (0.85, 0.9, 1.35), (sx + ci * 1.15, -2.7, 15.8), m_lapis, uv_scale=0.30, crack=0.01, subdiv=0)

add_box("ArchUpper", (8.2, 5.4, 5.4), (0, 0, 11.4), m_lapis, uv_scale=0.22, crack=0.022, subdiv=2)
add_box("ArchFrieze", (8.5, 5.65, 0.85), (0, 0, 13.6), m_gold, crack=0.008, subdiv=1)
for sx in (-3.6, 3.6):
    add_box(f"ArchJamb_{sx}", (1.1, 5.6, 8.8), (sx, 0, 4.4), m_gold, crack=0.012, subdiv=1)

export_lod_pair(os.path.join(BLENDER_OUT, "babylon"), "ishtar_gate")
print("ALL_REAL_USER_PBR_DONE")
