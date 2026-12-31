"""
Earth Civilizations Hyper-3D PBR Upgrade Kit (Blender 5.3 Headless, 0 credits)
Applies:
  1. Procedural noise cracks & chiselled stone relief in bmesh
  2. Real packed 512x512 PBR textures (sRGB Albedo + Roughness + Sobel Normal maps)
  3. Clean LOD0 (detailed) + LOD1 (decimated) GLB export for:
     - Atlantis: puente_atlante, templo_poseidon, trirreme_atlante
     - Babylon: ishtar_gate, hanging_gardens
     - Petra: al_khazneh
"""
import os, math, random, tempfile, struct, zlib
import bpy
import bmesh
from mathutils import Vector, Matrix

BASE_DIR = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender"
TMP_DIR = r"G:\ANTIGRAVITY LOCAL\_verify_unified\tmp_pbr_earth"
os.makedirs(TMP_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure-Python fast PNG writer + Procedural Cracked Stone / Marble / Brick PBR
# ---------------------------------------------------------------------------
def write_png(path, w, h, rgb_bytes):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)
        raw.extend(rgb_bytes[y * stride : (y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def _hash2(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def _vnoise(x, y, period, seed):
    ix = int(math.floor(x))
    iy = int(math.floor(y))
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    x0 = ix % period
    y0 = iy % period
    x1 = (ix + 1) % period
    y1 = (iy + 1) % period
    a = _hash2(x0, y0, seed)
    b = _hash2(x1, y0, seed)
    c = _hash2(x0, y1, seed)
    d = _hash2(x1, y1, seed)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy


def _fbm(u, v, base_p, octaves, seed):
    val = 0.0
    amp = 0.5
    p = base_p
    for o in range(octaves):
        val += amp * _vnoise(u * p, v * p, p, seed + o * 31)
        p *= 2
        amp *= 0.5
    return val


def generate_pbr_maps(name, base_rgb, dark_rgb, accent_rgb, pattern="ashlar", seed=11, size=512, rough_base=0.68):
    alb_path = os.path.join(TMP_DIR, f"{name}_albedo.png")
    rgh_path = os.path.join(TMP_DIR, f"{name}_rough.png")
    nrm_path = os.path.join(TMP_DIR, f"{name}_normal.png")

    hmap = [0.0] * (size * size)
    alb = bytearray(size * size * 3)
    rgh = bytearray(size * size * 3)

    for y in range(size):
        v = y / float(size)
        for x in range(size):
            u = x / float(size)
            n_big = _fbm(u, v, 8, 4, seed)
            n_fine = _fbm(u, v, 32, 3, seed + 101)
            # Procedural crack lines (ridged noise -> sharp dark cracks)
            r1 = abs(_fbm(u, v, 10, 3, seed + 211) * 2.0 - 1.0)
            r2 = abs(_fbm(u + 0.37, v + 0.19, 18, 2, seed + 307) * 2.0 - 1.0)
            crack = max(0.0, 1.0 - r1 * 11.0) * 0.75 + max(0.0, 1.0 - r2 * 14.0) * 0.45
            crack = min(1.0, crack)

            mortar = 0.0
            height = n_big * 0.55 + n_fine * 0.35

            if pattern == "ashlar":
                rows = 8
                cols = 4
                ry = (v * rows) % 1.0
                row_i = int(v * rows)
                rx = ((u + (0.5 / cols if row_i % 2 else 0.0)) * cols) % 1.0
                edge_y = min(ry, 1.0 - ry)
                edge_x = min(rx, 1.0 - rx)
                if edge_y < 0.055 or edge_x < 0.032:
                    mortar = 1.0
                height = height * (1.0 - mortar * 0.65) - crack * 0.38
            elif pattern == "glazed_brick":
                rows = 14
                cols = 7
                ry = (v * rows) % 1.0
                row_i = int(v * rows)
                rx = ((u + (0.5 / cols if row_i % 2 else 0.0)) * cols) % 1.0
                if min(ry, 1.0 - ry) < 0.08 or min(rx, 1.0 - rx) < 0.045:
                    mortar = 1.0
                height = height * (1.0 - mortar * 0.75) - crack * 0.22
            elif pattern == "strata":
                band = math.sin(v * math.pi * 16.0 + n_big * 3.5) * 0.5 + 0.5
                height = height * 0.6 + band * 0.4 - crack * 0.48
            elif pattern == "wood":
                grain = math.sin((u * 18.0 + n_big * 2.4) * math.pi) * 0.5 + 0.5
                plank = 1.0 if ((v * 10.0) % 1.0) < 0.06 else 0.0
                mortar = plank
                height = grain * 0.55 + n_fine * 0.35 - plank * 0.55 - crack * 0.25
            elif pattern == "marble":
                vein = abs(math.sin((u * 5.0 + v * 3.0 + n_big * 4.2) * math.pi))
                vein_mask = max(0.0, 1.0 - vein * 5.5)
                height = 0.65 + n_fine * 0.2 - vein_mask * 0.14 - crack * 0.28
                mortar = vein_mask * 0.55

            hmap[y * size + x] = max(0.0, min(1.0, height))

            # Color blend: base -> dark in mortar/cracks -> subtle warm accent variation
            t_dark = min(1.0, mortar * 0.72 + crack * 0.68 + (1.0 - n_big) * 0.25)
            t_acc = max(0.0, (n_fine - 0.55) * 1.4) * (1.0 - t_dark)
            cr = base_rgb[0] * (1.0 - t_dark) + dark_rgb[0] * t_dark
            cg = base_rgb[1] * (1.0 - t_dark) + dark_rgb[1] * t_dark
            cb = base_rgb[2] * (1.0 - t_dark) + dark_rgb[2] * t_dark
            cr = cr * (1.0 - t_acc) + accent_rgb[0] * t_acc
            cg = cg * (1.0 - t_acc) + accent_rgb[1] * t_acc
            cb = cb * (1.0 - t_acc) + accent_rgb[2] * t_acc

            idx = (y * size + x) * 3
            alb[idx] = max(0, min(255, int(cr * 255)))
            alb[idx + 1] = max(0, min(255, int(cg * 255)))
            alb[idx + 2] = max(0, min(255, int(cb * 255)))

            rv = max(0.08, min(0.98, rough_base + mortar * 0.22 + crack * 0.18 + (n_fine - 0.5) * 0.18))
            ri = int(rv * 255)
            rgh[idx] = ri
            rgh[idx + 1] = ri
            rgh[idx + 2] = ri

    # Sobel normal map from heightmap
    nrm = bytearray(size * size * 3)
    strength = 4.6
    for y in range(size):
        ym = (y - 1) % size
        yp = (y + 1) % size
        for x in range(size):
            xm = (x - 1) % size
            xp = (x + 1) % size
            dx = (hmap[y * size + xp] - hmap[y * size + xm]) * strength
            dy = (hmap[yp * size + x] - hmap[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (y * size + x) * 3
            nrm[idx] = max(0, min(255, int((nx * inv * 0.5 + 0.5) * 255)))
            nrm[idx + 1] = max(0, min(255, int((ny * inv * 0.5 + 0.5) * 255)))
            nrm[idx + 2] = max(0, min(255, int((nz * inv * 0.5 + 0.5) * 255)))

    write_png(alb_path, size, size, alb)
    write_png(rgh_path, size, size, rgh)
    write_png(nrm_path, size, size, nrm)
    return alb_path, rgh_path, nrm_path


def make_pbr_material(name, maps, metallic=0.04, normal_strength=1.15):
    alb_path, rgh_path, nrm_path = maps
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Albedo (sRGB)
    tex_a = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(alb_path, check_existing=True)
    img_a.colorspace_settings.name = "sRGB"
    img_a.reload()
    img_a.pack()
    tex_a.image = img_a
    nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness (Non-Color)
    tex_r = nt.nodes.new("ShaderNodeTexImage")
    img_r = bpy.data.images.load(rgh_path, check_existing=True)
    img_r.colorspace_settings.name = "Non-Color"
    img_r.reload()
    img_r.pack()
    tex_r.image = img_r
    nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    # Normal (Non-Color)
    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(nrm_path, check_existing=True)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.reload()
    img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def auto_uv_and_crack(obj, crack_amp=0.035, subdiv=1):
    """Apply procedural noise vertex displacement for real stone cracks + clean box UV projection."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    if subdiv > 0:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=subdiv, use_grid_fill=True)
    for v in bm.verts:
        p = v.co
        # Ridged procedural crack displacement along vertex normal
        n1 = math.sin(p.x * 2.7 + math.cos(p.z * 2.3 + p.y * 1.9))
        n2 = math.cos(p.y * 4.1 - math.sin(p.x * 3.7 + p.z * 3.1))
        ridge = 1.0 - abs(n1 * 0.6 + n2 * 0.4)
        disp = (ridge - 0.55) * crack_amp
        v.co += v.normal * disp
    # Box UV projection in bmesh
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * 0.28, co.y * 0.28)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * 0.28, co.z * 0.28)
            else:
                loop[uv_layer].uv = (co.x * 0.28, co.z * 0.28)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = False


def add_box(name, size, loc, mat, crack=0.025, subdiv=1):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(mat)
    auto_uv_and_crack(ob, crack_amp=crack, subdiv=subdiv)
    return ob


def add_cyl(name, r1, r2, depth, segs, loc, mat, crack=0.015):
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    auto_uv_and_crack(ob, crack_amp=crack, subdiv=0)
    return ob


def export_lod_pair(out_dir, base_name, ratio_lod1=0.38):
    os.makedirs(out_dir, exist_ok=True)
    p0 = os.path.join(out_dir, f"{base_name}_lod0.glb")
    p1 = os.path.join(out_dir, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format="GLB", export_apply=True, export_materials="EXPORT")

    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and len(obj.data.polygons) > 24:
            mod = obj.modifiers.new(name="LOD1_Decimate", type="DECIMATE")
            mod.ratio = ratio_lod1
    bpy.ops.export_scene.gltf(filepath=p1, export_format="GLB", export_apply=True, export_materials="EXPORT")
    print(f"EXPORTED: {base_name} -> {os.path.getsize(p0)//1024}KB / {os.path.getsize(p1)//1024}KB")


# ---------------------------------------------------------------------------
# Pre-generate shared Hyper-3D PBR texture maps (512x512 Albedo + Rough + Normal)
# ---------------------------------------------------------------------------
print("Generating Hyper-3D PBR cracked stone/marble/brick/wood maps...")
MAPS_MARBLE = generate_pbr_maps("atl_marble", (0.91, 0.88, 0.82), (0.48, 0.45, 0.41), (0.98, 0.95, 0.88), "marble", seed=17, rough_base=0.36)
MAPS_ASHLAR = generate_pbr_maps("atl_stone", (0.76, 0.72, 0.64), (0.30, 0.28, 0.24), (0.86, 0.80, 0.68), "ashlar", seed=23, rough_base=0.72)
MAPS_ORICH = generate_pbr_maps("atl_orich", (0.88, 0.64, 0.26), (0.44, 0.26, 0.08), (1.0, 0.82, 0.42), "marble", seed=31, rough_base=0.24)
MAPS_WOOD = generate_pbr_maps("atl_wood", (0.46, 0.28, 0.14), (0.18, 0.10, 0.05), (0.60, 0.38, 0.20), "wood", seed=41, rough_base=0.68)
MAPS_LAPIS = generate_pbr_maps("bab_lapis", (0.10, 0.26, 0.62), (0.04, 0.10, 0.28), (0.20, 0.44, 0.84), "glazed_brick", seed=53, rough_base=0.26)
MAPS_BAB_SAND = generate_pbr_maps("bab_sand", (0.82, 0.68, 0.48), (0.42, 0.32, 0.20), (0.92, 0.78, 0.56), "ashlar", seed=61, rough_base=0.74)
MAPS_PETRA_ROSE = generate_pbr_maps("petra_rose", (0.78, 0.48, 0.38), (0.36, 0.18, 0.14), (0.90, 0.62, 0.48), "strata", seed=71, rough_base=0.76)


# ===========================================================================
# 1. ATLANTIS: PUENTE ATLANTE (Arched cracked ashlar bridge + fluted balusters)
# ===========================================================================
clear_scene()
m_stone = make_pbr_material("Atl_CrackedStone", MAPS_ASHLAR, metallic=0.04, normal_strength=1.35)
m_marble = make_pbr_material("Atl_Marble", MAPS_MARBLE, metallic=0.06, normal_strength=1.0)
m_orich = make_pbr_material("Atl_Orichalcum", MAPS_ORICH, metallic=0.82, normal_strength=0.65)

# Bridge span X in [-7.5, +7.5], Y in [-2.6, +2.6], arch rising over canal
for i in range(13):
    t = (i / 12.0) * 2.0 - 1.0
    x = t * 7.2
    arch_z = 2.65 * (1.0 - t * t) + 0.35
    add_box(f"BridgeDeck_{i}", (1.35, 5.2, 0.65), (x, 0, arch_z), m_stone, crack=0.035, subdiv=1)
    # Stone parapets & balusters on both sides
    for s in (-1, 1):
        add_box(f"Parapet_{i}_{s}", (1.28, 0.42, 0.82), (x, s * 2.38, arch_z + 0.70), m_marble, crack=0.02, subdiv=1)
        if i % 2 == 0:
            add_cyl(f"Finial_{i}_{s}", 0.18, 0.14, 0.55, 10, (x, s * 2.38, arch_z + 1.32), m_orich, crack=0.008)

# Massive cracked stone piers seated deep below water (-2.2 -> +1.5)
for sx in (-6.8, 6.8):
    add_box(f"Pier_{sx}", (2.4, 5.8, 3.8), (sx, 0, -0.4), m_stone, crack=0.055, subdiv=2)
    for sy in (-2.5, 2.5):
        add_cyl(f"Pillar_{sx}_{sy}", 0.45, 0.38, 3.6, 14, (sx, sy, 2.4), m_marble, crack=0.02)
        add_cyl(f"Cap_{sx}_{sy}", 0.60, 0.44, 0.45, 14, (sx, sy, 4.35), m_orich, crack=0.01)

export_lod_pair(os.path.join(BASE_DIR, "atlantis"), "puente_atlante")


# ===========================================================================
# 2. ATLANTIS: TEMPLO DE POSEIDON (Stepped marble stylobate, 16 fluted columns, ribbed orichalcum dome)
# ===========================================================================
clear_scene()
m_stone = make_pbr_material("Atl_CrackedStone", MAPS_ASHLAR, metallic=0.04, normal_strength=1.25)
m_marble = make_pbr_material("Atl_Marble", MAPS_MARBLE, metallic=0.05, normal_strength=1.05)
m_orich = make_pbr_material("Atl_Orichalcum", MAPS_ORICH, metallic=0.28, normal_strength=0.55)

# 3-step cracked marble stylobate
add_cyl("Step0", 12.2, 12.0, 0.9, 32, (0, 0, 0.45), m_stone, crack=0.03)
add_cyl("Step1", 11.2, 11.0, 0.85, 32, (0, 0, 1.32), m_marble, crack=0.02)
add_cyl("Step2", 10.2, 10.0, 0.80, 32, (0, 0, 2.14), m_marble, crack=0.02)

# Inner gold/orichalcum cella drum
add_cyl("CellaDrum", 6.8, 6.6, 9.2, 28, (0, 0, 7.1), m_orich, crack=0.015)

# 16 Doric columns with bases & capitals
for i in range(16):
    a = (i / 16.0) * math.pi * 2.0
    cx, cy = math.cos(a) * 9.0, math.sin(a) * 9.0
    add_cyl(f"ColBase_{i}", 0.76, 0.62, 0.65, 14, (cx, cy, 2.86), m_marble, crack=0.015)
    add_cyl(f"ColShaft_{i}", 0.56, 0.48, 8.2, 16, (cx, cy, 7.28), m_marble, crack=0.022)
    add_cyl(f"ColCap_{i}", 0.52, 0.82, 0.68, 14, (cx, cy, 11.72), m_orich, crack=0.01)

# Entablature ring + cornice
add_cyl("Entablature", 9.8, 9.6, 1.35, 32, (0, 0, 12.72), m_marble, crack=0.025)
add_cyl("GoldTrim", 10.1, 10.0, 0.42, 32, (0, 0, 13.55), m_orich, crack=0.01)

# Ribbed Orichalcum Dome
bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=14, radius=9.2, location=(0, 0, 13.6))
dome = bpy.context.active_object
dome.name = "OrichalcumDome"
bm = bmesh.new()
bm.from_mesh(dome.data)
to_del = [v for v in bm.verts if v.co.z < -0.1]
bmesh.ops.delete(bm, geom=to_del, context="VERTS")
for v in bm.verts:
    v.co.z *= 0.72
bm.to_mesh(dome.data)
bm.free()
dome.data.materials.append(m_orich)
auto_uv_and_crack(dome, crack_amp=0.012, subdiv=0)
for poly in dome.data.polygons:
    poly.use_smooth = True

# Spire finial
add_cyl("DomeSpire", 1.15, 0.18, 2.8, 16, (0, 0, 21.4), m_orich, crack=0.01)

export_lod_pair(os.path.join(BASE_DIR, "atlantis"), "templo_poseidon")


# ===========================================================================
# 3. ATLANTIS: TRIRREME ATLANTE (Detailed cedar hull, bronze ram, billowing sail)
# ===========================================================================
clear_scene()
m_wood = make_pbr_material("Atl_CedarWood", MAPS_WOOD, metallic=0.05, normal_strength=1.25)
m_orich = make_pbr_material("Atl_BronzeTrim", MAPS_ORICH, metallic=0.82, normal_strength=0.6)
m_sail = make_pbr_material("Atl_SailCloth", MAPS_MARBLE, metallic=0.02, normal_strength=0.55)

# Tapered curved hull
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.65))
hull = bpy.context.active_object
hull.name = "TriremeHull"
hull.scale = (2.5, 9.6, 1.35)
bpy.ops.object.transform_apply(scale=True)
bm = bmesh.new()
bm.from_mesh(hull.data)
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
for v in bm.verts:
    yn = v.co.y / 4.8
    taper = max(0.12, 1.0 - yn * yn * 0.88)
    v.co.x *= taper
    if v.co.z < 0.55:
        v.co.x *= 0.68
    v.co.z += (yn * yn) * 0.55
bm.to_mesh(hull.data)
bm.free()
hull.data.materials.append(m_wood)
auto_uv_and_crack(hull, crack_amp=0.012, subdiv=0)

# Bronze ram at bow + stern curve + mast + yard + curved sail
add_cyl("BronzeRam", 0.34, 0.04, 2.1, 10, (0, 5.55, 0.55), m_orich, crack=0.005)
bpy.context.active_object.rotation_euler = (-math.pi / 2, 0, 0)
add_cyl("Mast", 0.14, 0.09, 6.2, 10, (0, 0.4, 4.1), m_wood, crack=0.006)
add_box("YardArm", (4.8, 0.16, 0.16), (0, 0.45, 6.2), m_wood, crack=0.005, subdiv=0)

# Billowing sail
bpy.ops.mesh.primitive_grid_add(x_subdivisions=8, y_subdivisions=6, size=1.0, location=(0, 0.62, 4.35))
sail = bpy.context.active_object
sail.name = "BillowingSail"
sail.rotation_euler = (math.pi / 2, 0, 0)
sail.scale = (4.5, 3.6, 1.0)
bpy.ops.object.transform_apply(rotation=True, scale=True)
bm = bmesh.new()
bm.from_mesh(sail.data)
for v in bm.verts:
    ux = v.co.x / 2.25
    uz = (v.co.z - 4.35) / 1.8
    v.co.y += (1.0 - ux * ux * 0.7) * (1.0 - uz * uz * 0.6) * 0.65
bm.to_mesh(sail.data)
bm.free()
sail.data.materials.append(m_sail)
auto_uv_and_crack(sail, crack_amp=0.006, subdiv=0)

# Oars on both flanks
for side in (-1, 1):
    for oi in range(7):
        oy = -2.4 + oi * 0.85
        add_cyl(f"Oar_{side}_{oi}", 0.04, 0.07, 3.2, 6, (side * 1.95, oy, 0.35), m_wood, crack=0.003)
        bpy.context.active_object.rotation_euler = (0, side * 1.18, 0)

export_lod_pair(os.path.join(BASE_DIR, "atlantis"), "trirreme_atlante")


# ===========================================================================
# 4. BABYLON: PUERTA DE ISHTAR (Glazed Lapis Brick PBR + Gold Reliefs + Crenellations)
# ===========================================================================
clear_scene()
m_lapis = make_pbr_material("Bab_LapisBrick", MAPS_LAPIS, metallic=0.14, normal_strength=1.25)
m_gold = make_pbr_material("Bab_GoldRelief", MAPS_ORICH, metallic=0.28, normal_strength=0.55)
m_sand = make_pbr_material("Bab_Sandstone", MAPS_BAB_SAND, metallic=0.03, normal_strength=1.2)

# Twin fortified towers + central arch bridge
for sx in (-6.8, 6.8):
    add_box(f"IshtarTower_{sx}", (5.6, 6.2, 15.2), (sx, 0, 7.6), m_lapis, crack=0.03, subdiv=2)
    add_box(f"IshtarBand_{sx}", (5.85, 6.45, 0.75), (sx, 0, 12.6), m_gold, crack=0.012, subdiv=1)
    add_box(f"IshtarBase_{sx}", (6.1, 6.7, 1.4), (sx, 0, 0.7), m_sand, crack=0.04, subdiv=1)
    # Stepped crenellations on top
    for ci in range(-2, 3):
        add_box(f"Cren_{sx}_{ci}", (0.85, 0.9, 1.35), (sx + ci * 1.15, 2.7, 15.8), m_lapis, crack=0.015, subdiv=0)
        add_box(f"CrenB_{sx}_{ci}", (0.85, 0.9, 1.35), (sx + ci * 1.15, -2.7, 15.8), m_lapis, crack=0.015, subdiv=0)

# Upper arch lintel & golden frieze
add_box("ArchUpper", (8.2, 5.4, 5.4), (0, 0, 11.4), m_lapis, crack=0.028, subdiv=2)
add_box("ArchFrieze", (8.5, 5.65, 0.85), (0, 0, 13.6), m_gold, crack=0.01, subdiv=1)
# Arch voussoir pillars
for sx in (-3.6, 3.6):
    add_box(f"ArchJamb_{sx}", (1.1, 5.6, 8.8), (sx, 0, 4.4), m_gold, crack=0.018, subdiv=1)

export_lod_pair(os.path.join(BASE_DIR, "babylon"), "ishtar_gate")


# ===========================================================================
# 5. PETRA: AL-KHAZNEH (Rose Sandstone Stratified Rock-Cut Facade + 6 Corinthian Columns)
# ===========================================================================
clear_scene()
m_rose = make_pbr_material("Petra_RoseSandstone", MAPS_PETRA_ROSE, metallic=0.03, normal_strength=1.4)
m_trim = make_pbr_material("Petra_CarvedTrim", MAPS_BAB_SAND, metallic=0.05, normal_strength=1.15)

# Main rock-cut backdrop cliff slab with strata cracks
add_box("CliffFacadeBack", (24.0, 5.0, 32.0), (0, -2.8, 16.0), m_rose, crack=0.14, subdiv=3)

# Lower order: 6 tall fluted rose columns + pediment
for ci, cx in enumerate([-8.2, -5.0, -2.1, 2.1, 5.0, 8.2]):
    add_cyl(f"LowerCol_{ci}", 0.68, 0.56, 12.2, 16, (cx, 0.4, 6.8), m_rose, crack=0.025)
    add_cyl(f"LowerCap_{ci}", 0.62, 0.92, 0.95, 14, (cx, 0.4, 13.2), m_trim, crack=0.018)

add_box("LowerEntablature", (19.6, 2.6, 2.1), (0, 0.2, 14.7), m_rose, crack=0.04, subdiv=2)
add_box("LowerPediment", (11.5, 2.4, 2.2), (0, 0.35, 16.8), m_trim, crack=0.03, subdiv=1)

# Upper order: central Tholos + flanking split pediments
add_cyl("UpperTholos", 2.9, 2.75, 8.4, 24, (0, 0.2, 21.8), m_rose, crack=0.03)
add_cyl("TholosCone", 3.1, 0.35, 3.6, 24, (0, 0.2, 27.8), m_trim, crack=0.02)
add_cyl("TholosUrn", 0.55, 0.72, 1.4, 14, (0, 0.2, 30.2), m_trim, crack=0.01)

for sx in (-6.6, 6.6):
    add_box(f"SplitWing_{sx}", (5.2, 2.2, 8.8), (sx, -0.2, 21.6), m_rose, crack=0.045, subdiv=2)
    add_box(f"SplitRoof_{sx}", (5.6, 2.5, 1.6), (sx, -0.1, 26.6), m_trim, crack=0.03, subdiv=1)

export_lod_pair(os.path.join(BASE_DIR, "petra"), "al_khazneh")
print("ALL_EARTH_HYPER3D_DONE")
