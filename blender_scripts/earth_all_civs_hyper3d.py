"""
Hyper-3D PBR Hero Monuments Upgrade for All Remaining Earth Civilizations (Blender 5.3 Headless, 0 credits)
Uses the user's real AmbientCG Rock020 & Poly Haven Boulder01/Namaqualand02 PBR normal/roughness/albedo maps.
Exports LOD0 + LOD1 GLBs for:
  - Rome: coliseo_roma, panteon_roma
  - Athens: partenon_atenas
  - Inca (Machu Picchu): templo_sol_inca
  - Tenochtitlan: templo_mayor
  - Chichen Itza: kukulkan_castillo
  - Angkor Wat: angkor_quincunce
  - Chang'an: pabellon_hanyuan
  - Babylon: hanging_gardens, ziggurat_etemenanki
"""
import os, math
import bpy
import bmesh

ASSETS_ROOT = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets"
BLENDER_OUT = os.path.join(ASSETS_ROOT, "blender")
TEX_WEB = os.path.join(ASSETS_ROOT, "textures", "pbr_real")

ROCK_NRM = os.path.join(TEX_WEB, "rock020_normal.png")
ROCK_RGH = os.path.join(TEX_WEB, "rock020_rough.jpg")
B01_NRM = os.path.join(TEX_WEB, "boulder01_normal.png")
B01_RGH = os.path.join(TEX_WEB, "boulder01_rough.jpg")
NAM_NRM = os.path.join(TEX_WEB, "namaq02_normal.png")
NAM_RGH = os.path.join(TEX_WEB, "namaq02_rough.jpg")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_stone_pbr(name, rgb, nrm_path=ROCK_NRM, rgh_path=ROCK_RGH, rough_mult=0.74, normal_strength=0.55, metallic=0.03):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_r = nt.nodes.new("ShaderNodeTexImage")
    img_r = bpy.data.images.load(rgh_path, check_existing=False)
    img_r.colorspace_settings.name = "Non-Color"
    img_r.reload(); img_r.pack()
    tex_r.image = img_r
    mult = nt.nodes.new("ShaderNodeMath")
    mult.operation = "MULTIPLY"; mult.use_clamp = True
    mult.inputs[1].default_value = rough_mult
    nt.links.new(tex_r.outputs["Color"], mult.inputs[0])
    nt.links.new(mult.outputs["Value"], bsdf.inputs["Roughness"])

    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(nrm_path, check_existing=False)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.reload(); img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_color_mat(name, rgb, rough=0.45, metallic=0.12):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def box_uv(obj, scale=0.20, smooth=False):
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


def add_box(name, size, loc, mat, rot=(0, 0, 0), uv_scale=0.20):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(mat)
    box_uv(ob, uv_scale, False)
    return ob


def add_cyl(name, r1, r2, h, segs, loc, mat, smooth=True, uv_scale=0.22):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=h, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    box_uv(ob, uv_scale, smooth)
    return ob


def export_lod(civ, base_name, ratio=0.40):
    out_dir = os.path.join(BLENDER_OUT, civ)
    os.makedirs(out_dir, exist_ok=True)
    p0 = os.path.join(out_dir, f"{base_name}_lod0.glb")
    p1 = os.path.join(out_dir, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format="GLB", export_apply=True, export_materials="EXPORT")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and len(o.data.polygons) > 36:
            m = o.modifiers.new("LOD1", "DECIMATE")
            m.ratio = ratio
    bpy.ops.export_scene.gltf(filepath=p1, export_format="GLB", export_apply=True, export_materials="EXPORT")
    print(f"EXPORTED: {civ}/{base_name} -> {os.path.getsize(p0)//1024}KB / {os.path.getsize(p1)//1024}KB")


# ===========================================================================
# 1. ROME: COLISEO ROMA (4-story elliptical travertine amphitheatre)
# ===========================================================================
clear_scene()
m_trav = make_stone_pbr("Rome_Travertine", (0.89, 0.83, 0.72), ROCK_NRM, ROCK_RGH, 0.70, 0.55)
m_warm = make_stone_pbr("Rome_TravertineDark", (0.78, 0.70, 0.58), B01_NRM, B01_RGH, 0.78, 0.65)
m_sand = make_color_mat("Rome_ArenaSand", (0.84, 0.73, 0.54), rough=0.88, metallic=0.02)

# Arena oval floor + stepped cavea seating bowl
add_cyl("ArenaFloor", 16.5, 16.5, 0.4, 32, (0, 0, 0.2), m_sand, False)
bpy.context.active_object.scale = (1.22, 1.0, 1.0)
bpy.ops.object.transform_apply(scale=True)

# 3 tiers of arched travertine piers around ellipse (28 bays)
rx_out, ry_out = 25.0, 20.5
for tier in range(4):
    z_base = tier * 3.6
    # Horizontal entablature cornice ring segments
    for i in range(28):
        a0 = (i / 28.0) * math.pi * 2.0
        a1 = ((i + 1) / 28.0) * math.pi * 2.0
        am = (a0 + a1) * 0.5
        px, py = math.cos(a0) * rx_out, math.sin(a0) * ry_out
        mx, my = math.cos(am) * rx_out, math.sin(am) * ry_out
        tang = math.atan2(math.cos(am) * ry_out, -math.sin(am) * rx_out)
        # Pier
        add_box(f"Pier_{tier}_{i}", (1.55, 2.6, 3.3), (px, py, z_base + 1.65), m_trav, rot=(0, 0, tang))
        # Spandrel lintel connecting piers
        add_box(f"Ring_{tier}_{i}", (5.6, 2.3, 0.95), (mx, my, z_base + 3.25), m_warm if tier == 3 else m_trav, rot=(0, 0, tang))
        # Inner stepped seating wall
        if tier < 3:
            ir = 1.0 - (0.28 - tier * 0.06)
            add_box(f"Seat_{tier}_{i}", (4.4, 2.8, 2.8), (mx * ir, my * ir, z_base + 1.4), m_warm, rot=(0, 0, tang))

export_lod("rome", "coliseo_roma")


# ===========================================================================
# 2. ROME: PANTEON ROMA (8-column portico, pediment, rotunda + coffered dome)
# ===========================================================================
clear_scene()
m_trav = make_stone_pbr("Pan_Marble", (0.91, 0.87, 0.79), ROCK_NRM, ROCK_RGH, 0.65, 0.45)
m_brick = make_stone_pbr("Pan_RomanBrick", (0.76, 0.58, 0.46), B01_NRM, B01_RGH, 0.78, 0.65)
m_bronze = make_color_mat("Pan_BronzeDome", (0.64, 0.58, 0.46), rough=0.42, metallic=0.28)

add_cyl("RotundaBase", 13.4, 13.4, 1.0, 32, (0, 0, 0.5), m_trav, False)
add_cyl("RotundaDrum", 12.8, 12.8, 10.2, 32, (0, 0, 6.1), m_brick, True)
add_cyl("CorniceMid", 13.2, 13.2, 0.75, 32, (0, 0, 6.5), m_trav, True)
add_cyl("CorniceTop", 13.3, 13.3, 0.95, 32, (0, 0, 11.4), m_trav, True)

# Hemispherical Dome with Oculus ring
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=12.6, location=(0, 0, 11.6))
dome = bpy.context.active_object
bm = bmesh.new(); bm.from_mesh(dome.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.1], context="VERTS")
for v in bm.verts:
    v.co.z *= 0.62
bm.to_mesh(dome.data); bm.free()
dome.data.materials.append(m_bronze)
box_uv(dome, 0.20, True)

# Frontal Portico (8 columns + pediment)
add_box("PorticoBase", (14.4, 7.2, 1.1), (0, 14.5, 0.55), m_trav)
for ci in range(8):
    cx = -6.0 + ci * (12.0 / 7.0)
    add_cyl(f"PCol_{ci}", 0.45, 0.40, 8.2, 14, (cx, 17.2, 5.2), m_trav, True)
add_box("PorticoEntab", (14.6, 7.4, 1.4), (0, 14.5, 9.9), m_trav)
bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=8.2, depth=7.4, location=(0, 14.5, 12.0))
ped = bpy.context.active_object
ped.rotation_euler = (math.pi * 0.5, 0, 0)
ped.scale = (1.0, 0.34, 1.0)
bpy.ops.object.transform_apply(rotation=True, scale=True)
ped.data.materials.append(m_trav)
box_uv(ped, 0.2, False)

export_lod("rome", "panteon_roma")


# ===========================================================================
# 3. ATHENS: PARTENON ATENAS (Pentelic Marble Peristyle 8x14 Doric Temple)
# ===========================================================================
clear_scene()
m_marb = make_stone_pbr("Ath_PentelicMarble", (0.93, 0.90, 0.83), ROCK_NRM, ROCK_RGH, 0.60, 0.38)
m_trim = make_stone_pbr("Ath_MarbleWarm", (0.86, 0.81, 0.72), B01_NRM, B01_RGH, 0.68, 0.48)
m_roof = make_color_mat("Ath_TerracottaRoof", (0.76, 0.44, 0.30), rough=0.76, metallic=0.02)

# 3-step crepidoma
add_box("Step0", (17.2, 32.0, 0.65), (0, 0, 0.32), m_trim)
add_box("Step1", (16.4, 31.2, 0.65), (0, 0, 0.96), m_marb)
add_box("Step2", (15.6, 30.4, 0.65), (0, 0, 1.60), m_marb)

# Inner Naos cella
add_box("NaosCella", (10.2, 22.0, 7.8), (0, 0, 5.8), m_trim)

# Peristyle Doric columns (8 across X, 14 along Y)
for ix in range(8):
    cx = -7.0 + ix * (14.0 / 7.0)
    for iy in range(14):
        if 0 < ix < 7 and 0 < iy < 13:
            continue
        cy = -14.2 + iy * (28.4 / 13.0)
        add_cyl(f"Doric_{ix}_{iy}", 0.50, 0.40, 7.8, 14, (cx, cy, 5.82), m_marb, True)
        add_box(f"Abacus_{ix}_{iy}", (1.12, 1.12, 0.36), (cx, cy, 9.85), m_marb)

# Architrave, frieze & pitched roof
add_box("Entablature", (15.8, 30.6, 1.55), (0, 0, 10.75), m_marb)
bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=9.4, depth=31.0, location=(0, 0, 12.95))
roof = bpy.context.active_object
roof.rotation_euler = (math.pi * 0.5, 0, 0)
roof.scale = (1.0, 0.32, 1.0)
bpy.ops.object.transform_apply(rotation=True, scale=True)
roof.data.materials.append(m_roof)
box_uv(roof, 0.22, False)

export_lod("athens", "partenon_atenas")


# ===========================================================================
# 4. INCA: TEMPLO DEL SOL (Machu Picchu Granite Curved Torreon + Rock Base)
# ===========================================================================
clear_scene()
m_gran = make_stone_pbr("Inca_Granite", (0.72, 0.71, 0.67), ROCK_NRM, ROCK_RGH, 0.80, 0.95)
m_dark = make_stone_pbr("Inca_Bedrock", (0.54, 0.55, 0.50), B01_NRM, B01_RGH, 0.86, 1.10)

# Natural granite bedrock outcrop + stepped agricultural terraces
add_cyl("BedrockBase", 9.6, 8.2, 3.6, 14, (0, 0, 1.6), m_dark, False)
add_box("TerraceLower", (16.0, 12.0, 1.8), (0, -3.5, 0.9), m_gran)
# Curved Torreon sanctuary walls (horseshoe segments)
for i in range(11):
    a = -0.35 + (i / 10.0) * (math.pi + 0.7)
    wx, wy = math.cos(a) * 5.2, math.sin(a) * 5.2
    add_box(f"TorreonWall_{i}", (1.65, 1.15, 5.2), (wx, wy, 5.6), m_gran, rot=(0, 0, a + math.pi * 0.5))
add_box("AltarRock", (3.2, 2.4, 1.6), (0, 0.5, 4.1), m_dark)
add_box("SideSanctuary", (7.4, 5.8, 4.2), (5.5, -2.5, 3.9), m_gran)

export_lod("inca", "templo_sol_inca")


# ===========================================================================
# 5. TENOCHTITLAN: TEMPLO MAYOR (5-tier Twin-Shrine Aztec Pyramid)
# ===========================================================================
clear_scene()
m_stucco = make_stone_pbr("Aztec_Limestone", (0.86, 0.82, 0.74), ROCK_NRM, ROCK_RGH, 0.74, 0.58)
m_tlaloc = make_color_mat("Aztec_TlalocBlue", (0.14, 0.44, 0.68), rough=0.62, metallic=0.04)
m_huitz = make_color_mat("Aztec_HuitzRed", (0.72, 0.20, 0.16), rough=0.64, metallic=0.04)

# 5 stepped pyramidal bodies
for t in range(5):
    w = 34.0 - t * 4.8
    d = 30.0 - t * 4.2
    add_box(f"Tier_{t}", (w, d, 3.4), (0, 0, 1.7 + t * 3.4), m_stucco)

# Twin grand frontal staircases with alfardas (balustrades)
for s in (-4.4, 4.4):
    add_box(f"StairRamp_{s}", (7.2, 16.5, 16.5), (s, 11.5, 8.2), m_stucco, rot=(0.62, 0, 0))
    for al in (-3.9, 3.9):
        add_box(f"Alfarda_{s}_{al}", (0.85, 17.5, 17.2), (s + al, 11.8, 8.6), m_stucco, rot=(0.62, 0, 0))

# Twin summit shrines: Tlaloc (Blue, left) & Huitzilopochtli (Red, right)
add_box("ShrineTlalocBase", (6.2, 6.2, 4.6), (-4.4, -1.2, 19.3), m_stucco)
add_box("ShrineTlalocRoof", (6.8, 6.8, 2.8), (-4.4, -1.2, 23.0), m_tlaloc)
add_box("ShrineHuitzBase", (6.2, 6.2, 4.6), (4.4, -1.2, 19.3), m_stucco)
add_box("ShrineHuitzRoof", (6.8, 6.8, 2.8), (4.4, -1.2, 23.0), m_huitz)

export_lod("tenochtitlan", "templo_mayor")


# ===========================================================================
# 6. CHICHEN ITZA: KUKULKAN EL CASTILLO (9-tier Maya Pyramid + 4 Staircases)
# ===========================================================================
clear_scene()
m_maya = make_stone_pbr("Maya_Limestone", (0.85, 0.80, 0.70), ROCK_NRM, ROCK_RGH, 0.76, 0.68)
m_trim = make_stone_pbr("Maya_CarvedTrim", (0.77, 0.72, 0.62), B01_NRM, B01_RGH, 0.80, 0.78)

for t in range(9):
    w = 30.0 - t * 2.45
    add_box(f"KukTier_{t}", (w, w, 2.15), (0, 0, 1.07 + t * 2.15), m_maya if t % 2 == 0 else m_trim)

# 4 Cardinal Staircases
for a in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
    dx, dy = math.sin(a) * 10.6, math.cos(a) * 10.6
    add_box(f"KukStair_{a:.1f}", (5.6, 15.2, 18.8), (dx, dy, 9.2), m_trim, rot=(0.56 * math.cos(a), -0.56 * math.sin(a), a))

# Summit Temple of Kukulkan
add_box("SummitTemple", (7.4, 7.4, 4.6), (0, 0, 21.6), m_maya)
add_box("SummitCornice", (8.0, 8.0, 0.85), (0, 0, 24.1), m_trim)

export_lod("chichen", "kukulkan_castillo")


# ===========================================================================
# 7. ANGKOR WAT: QUINCUNCE 5 LOTUS TOWERS (Carved Khmer Sandstone)
# ===========================================================================
clear_scene()
m_khmer = make_stone_pbr("Angkor_Sandstone", (0.68, 0.64, 0.56), ROCK_NRM, ROCK_RGH, 0.80, 0.85)
m_moss = make_stone_pbr("Angkor_AgedStone", (0.56, 0.57, 0.48), B01_NRM, B01_RGH, 0.84, 0.92)

# 2 Concentric Khmer galleries
add_box("GalleryOuter", (36.0, 36.0, 3.6), (0, 0, 1.8), m_moss)
add_box("GalleryInner", (24.0, 24.0, 4.4), (0, 0, 5.4), m_khmer)

def add_lotus_tower(name, x, y, z0, scale_h, scale_r):
    for tier in range(7):
        f = 1.0 - tier * 0.115
        r = 3.2 * scale_r * f
        h = 2.1 * scale_h * (1.0 - tier * 0.06)
        add_cyl(f"{name}_T{tier}", r, r * 0.82, h, 12, (x, y, z0 + tier * h * 0.88), m_khmer if tier % 2 == 0 else m_moss, False)

# Central tall tower + 4 corner quincunx towers
add_lotus_tower("CenterTower", 0, 0, 8.5, 1.35, 1.25)
for sx in (-10.5, 10.5):
    for sy in (-10.5, 10.5):
        add_lotus_tower(f"Corner_{sx}_{sy}", sx, sy, 6.2, 0.92, 0.88)

export_lod("angkor", "angkor_quincunce")


# ===========================================================================
# 8. CHANG'AN: PABELLON HANYUAN (Tang Dynasty Imperial Hall)
# ===========================================================================
clear_scene()
m_marb = make_stone_pbr("Tang_WhiteMarble", (0.91, 0.89, 0.85), ROCK_NRM, ROCK_RGH, 0.58, 0.35)
m_verm = make_color_mat("Tang_Vermilion", (0.74, 0.18, 0.14), rough=0.48, metallic=0.06)
m_tile = make_stone_pbr("Tang_GlazedTile", (0.22, 0.26, 0.32), B01_NRM, B01_RGH, 0.38, 0.55)
m_gold = make_color_mat("Tang_GoldTrim", (0.90, 0.72, 0.26), rough=0.28, metallic=0.35)

# 2-tier white marble Tang podium + imperial ramp
add_box("Podium0", (32.0, 18.0, 2.0), (0, 0, 1.0), m_marb)
add_box("Podium1", (28.0, 15.0, 1.8), (0, 0, 2.9), m_marb)
add_box("ImperialRamp", (8.0, 6.5, 3.6), (0, 10.5, 1.8), m_marb, rot=(0.45, 0, 0))

# Vermilion hall + perimeter columns
add_box("HallCore", (21.0, 10.5, 6.8), (0, 0, 7.2), m_verm)
for ix in range(9):
    cx = -11.5 + ix * (23.0 / 8.0)
    for sy in (-6.2, 6.2):
        add_cyl(f"TangCol_{ix}_{sy}", 0.34, 0.30, 6.8, 12, (cx, sy, 7.2), m_verm, True)

# Double sweeping Tang hipped roofs with golden ridge
add_box("RoofLower", (28.5, 16.5, 2.2), (0, 0, 11.4), m_tile)
add_box("UpperClerestory", (18.0, 8.8, 3.0), (0, 0, 13.8), m_verm)
add_box("RoofUpper", (23.5, 13.0, 2.4), (0, 0, 16.2), m_tile)
add_box("GoldRidge", (19.5, 0.9, 0.85), (0, 0, 17.7), m_gold)

export_lod("changan", "pabellon_hanyuan")


# ===========================================================================
# 9. BABYLON: HANGING GARDENS & ZIGGURAT ETEMENANKI
# ===========================================================================
clear_scene()
m_sand = make_stone_pbr("Bab_Sandstone", (0.86, 0.74, 0.56), NAM_NRM, NAM_RGH, 0.74, 0.62)
m_foliage = make_color_mat("Bab_GardenGreen", (0.22, 0.48, 0.24), rough=0.76, metallic=0.0)
m_lapis = make_color_mat("Bab_LapisShrine", (0.14, 0.34, 0.76), rough=0.32, metallic=0.14)
m_gold = make_color_mat("Bab_Gold", (0.90, 0.72, 0.26), rough=0.28, metallic=0.34)

# Hanging Gardens: 4 stepped vaulted sandstone terraces + lush greenery overhangs
for t in range(4):
    w = 24.0 - t * 4.4
    d = 20.0 - t * 3.6
    z = 1.8 + t * 3.5
    add_box(f"GardenTier_{t}", (w, d, 3.2), (0, 0, z), m_sand)
    add_box(f"GardenGreenery_{t}", (w + 0.7, d + 0.7, 0.75), (0, 0, z + 1.85), m_foliage)
export_lod("babylon", "hanging_gardens")

# Ziggurat Etemenanki: 7 stepped terraces + Lapis-Gold summit temple
clear_scene()
m_sand = make_stone_pbr("Zig_Sandstone", (0.85, 0.73, 0.55), NAM_NRM, NAM_RGH, 0.74, 0.65)
m_lapis = make_color_mat("Zig_Lapis", (0.14, 0.34, 0.78), rough=0.30, metallic=0.16)
m_gold = make_color_mat("Zig_Gold", (0.90, 0.72, 0.26), rough=0.26, metallic=0.34)
for t in range(7):
    w = 34.0 - t * 3.8
    add_box(f"ZigTier_{t}", (w, w, 3.0), (0, 0, 1.5 + t * 3.0), m_sand)
add_box("ZigRamp", (5.8, 22.0, 18.0), (0, 15.0, 9.0), m_sand, rot=(0.68, 0, 0))
add_box("ZigSummitLapis", (8.2, 8.2, 4.4), (0, 0, 23.2), m_lapis)
add_box("ZigSummitGold", (8.8, 8.8, 0.85), (0, 0, 25.6), m_gold)
export_lod("babylon", "ziggurat_etemenanki")

print("ALL_8_CIVS_HYPER3D_DONE")
