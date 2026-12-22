"""
Blender 5.3 Headless Asset Generator — Antiguo Egipto (Guiza en su estado perfecto)
Zona: Agente Piramides (Oeste x in [-130, 18], suelo y=0, Este=+X, Oeste=-X)

Genera activos GLB con LOD0 (alto detalle) y LOD1 (optimizado) con texturas PBR
(BaseColor, Roughness, NormalMap) generadas proceduralmente con numpy y empacadas:
  1. piramide_guiza_lod0.glb / piramide_guiza_lod1.glb
  2. templo_mortuorio_lod0.glb / templo_mortuorio_lod1.glb
  3. calzada_ceremonial_lod0.glb / calzada_ceremonial_lod1.glb
  4. edificio_patio_egipto_lod0.glb / edificio_patio_egipto_lod1.glb

Uso:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python egipto_01_piramides_ciudad.py -- [output_dir]
"""

import os
import sys
import math
import json
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# Output directory resolution
# ---------------------------------------------------------------------------
DEFAULT_OUT = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\egipto"
argv = sys.argv
if "--" in argv:
    extra = argv[argv.index("--") + 1:]
    OUT_DIR = extra[0] if extra else DEFAULT_OUT
else:
    OUT_DIR = DEFAULT_OUT

os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene Cleanup & Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth_by_angle(obj, angle_deg=35.0):
    mesh = obj.data
    if not mesh or not hasattr(mesh, "polygons"):
        return
    # In Blender 5.3, flat shading for crisp stonework is default; smooth selective meshes
    for p in mesh.polygons:
        p.use_smooth = False


def set_all_smooth(obj):
    mesh = obj.data
    if not mesh or not hasattr(mesh, "polygons"):
        return
    for p in mesh.polygons:
        p.use_smooth = True


def box_uv_project(obj, scale=1.0):
    """Deterministic tri-planar / box UV projection in bmesh (no UI context needed)."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def make_mesh_obj(name, bm, mat=None, uv_scale=0.18):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    box_uv_project(obj, scale=uv_scale)
    return obj


def add_box(bm, center, size):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_tapered_box(bm, center_bottom, w_bot, d_bot, w_top, d_top, height):
    """Creates a battered (trapezoidal) Egyptian stone volume resting at center_bottom.z."""
    cx, cy, cz = center_bottom
    hw0, hd0 = w_bot * 0.5, d_bot * 0.5
    hw1, hd1 = w_top * 0.5, d_top * 0.5
    v0 = bm.verts.new((cx - hw0, cy - hd0, cz))
    v1 = bm.verts.new((cx + hw0, cy - hd0, cz))
    v2 = bm.verts.new((cx + hw0, cy + hd0, cz))
    v3 = bm.verts.new((cx - hw0, cy + hd0, cz))
    v4 = bm.verts.new((cx - hw1, cy - hd1, cz + height))
    v5 = bm.verts.new((cx + hw1, cy - hd1, cz + height))
    v6 = bm.verts.new((cx + hw1, cy + hd1, cz + height))
    v7 = bm.verts.new((cx - hw1, cy + hd1, cz + height))
    bm.faces.new((v0, v3, v2, v1))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v3, v0, v4, v7))


def add_cavetto_cornice(bm, center_bottom, width, depth, height=0.65, flare=0.45):
    """Classic Egyptian torus roll + flared cavetto cornice."""
    cx, cy, cz = center_bottom
    # Torus band
    add_box(bm, (cx, cy, cz + height * 0.14), (width + 0.14, depth + 0.14, height * 0.24))
    # Flared cavetto
    add_tapered_box(
        bm,
        (cx, cy, cz + height * 0.24),
        width + 0.08, depth + 0.08,
        width + flare * 2.0, depth + flare * 2.0,
        height * 0.58,
    )
    # Flat crowning fillet
    add_box(
        bm,
        (cx, cy, cz + height * 0.91),
        (width + flare * 2.05, depth + flare * 2.05, height * 0.18),
    )


def add_cylinder_z(bm, center_bottom, r_bot, r_top, height, segs=12):
    cx, cy, cz = center_bottom
    mat = Matrix.Translation((cx, cy, cz + height * 0.5))
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
        matrix=mat,
    )


# ---------------------------------------------------------------------------
# Procedural PBR Image Generation (NumPy -> Packed Blender Images)
# ---------------------------------------------------------------------------
def _make_blender_image(name, rgba_array, is_data=False):
    h, w, _ = rgba_array.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    if is_data:
        try:
            img.colorspace_settings.name = "Non-Color"
        except Exception:
            pass
    flat = np.clip(rgba_array, 0.0, 1.0).astype(np.float32).ravel()
    img.pixels.foreach_set(flat)
    img.pack()
    return img


def _height_to_normal(height_map, strength=2.4):
    """Converts a 2D [0..1] tileable heightmap into an RGB tangent-space normal map."""
    gx = np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)
    gy = np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height_map)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= length
    ny /= length
    nz /= length
    rgba = np.zeros((height_map.shape[0], height_map.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = nx * 0.5 + 0.5
    rgba[..., 1] = ny * 0.5 + 0.5
    rgba[..., 2] = nz * 0.5 + 0.5
    rgba[..., 3] = 1.0
    return rgba


def _value_noise_2d(h, w, freq_y, freq_x, seed=1):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)
    y = np.linspace(0, freq_y, h, endpoint=False)
    x = np.linspace(0, freq_x, w, endpoint=False)
    yi = np.floor(y).astype(int) % freq_y
    xi = np.floor(x).astype(int) % freq_x
    yi1 = (yi + 1) % freq_y
    xi1 = (xi + 1) % freq_x
    fy = (y - np.floor(y)).astype(np.float32)[:, None]
    fx = (x - np.floor(x)).astype(np.float32)[None, :]
    fy = fy * fy * (3.0 - 2.0 * fy)
    fx = fx * fx * (3.0 - 2.0 * fx)
    v00 = grid[yi[:, None], xi[None, :]]
    v10 = grid[yi[:, None], xi1[None, :]]
    v01 = grid[yi1[:, None], xi[None, :]]
    v11 = grid[yi1[:, None], xi1[None, :]]
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy


def generate_tura_limestone_textures(size=512, rows=16, cols=8, warm_shift=0.0):
    """Generates Tura limestone ashlar block Albedo, Roughness, Normal maps."""
    yy, xx = np.mgrid[0:size, 0:size]
    u = xx / float(size)
    v = yy / float(size)

    row_idx = np.floor(v * rows).astype(int)
    u_stagger = (u * cols + (row_idx % 2) * 0.5) % cols
    col_idx = np.floor(u_stagger).astype(int)
    fu = u_stagger - col_idx
    fv = (v * rows) - row_idx

    # Mortar joints
    joint_h = (fv < 0.055) | (fv > 0.945)
    joint_v = (fu < 0.035) | (fu > 0.965)
    mortar = (joint_h | joint_v).astype(np.float32)

    # Per-block deterministic tint variation
    block_hash = np.sin(row_idx * 127.1 + col_idx * 311.7 + 17.3) * 43758.5453
    block_var = (block_hash - np.floor(block_hash)).astype(np.float32)

    n1 = _value_noise_2d(size, size, 16, 16, seed=11)
    n2 = _value_noise_2d(size, size, 48, 48, seed=23)
    n3 = _value_noise_2d(size, size, 96, 96, seed=37)
    grain = n1 * 0.5 + n2 * 0.32 + n3 * 0.18

    # Warm golden-sand Tura limestone
    base_r = 0.78 + warm_shift * 0.06 + (block_var - 0.5) * 0.10 + (grain - 0.5) * 0.11
    base_g = 0.65 + warm_shift * 0.02 + (block_var - 0.5) * 0.09 + (grain - 0.5) * 0.09
    base_b = 0.46 - warm_shift * 0.03 + (block_var - 0.5) * 0.07 + (grain - 0.5) * 0.07

    # Darken mortar joints slightly
    r = base_r * (1.0 - mortar * 0.36)
    g = base_g * (1.0 - mortar * 0.38)
    b = base_b * (1.0 - mortar * 0.40)

    albedo = np.stack([r, g, b, np.ones_like(r)], axis=-1)

    # Height for normal map
    bevel = np.minimum(np.minimum(fu, 1.0 - fu) * 8.0, np.minimum(fv, 1.0 - fv) * 8.0)
    bevel = np.clip(bevel, 0.0, 1.0)
    height = (1.0 - mortar * 0.55) * (0.65 + 0.25 * bevel + 0.10 * grain)
    normal = _height_to_normal(height, strength=3.0)

    rough = 0.68 + mortar * 0.22 + (grain - 0.5) * 0.16
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    return (
        _make_blender_image(f"Tex_Tura_Albedo_{rows}", albedo, is_data=False),
        _make_blender_image(f"Tex_Tura_Rough_{rows}", rough_rgba, is_data=True),
        _make_blender_image(f"Tex_Tura_Normal_{rows}", normal, is_data=True),
    )


def generate_chevron_pavement_textures(size=512):
    """Generates ochre-reddish chevron brick pavement PBR maps for the ceremonial causeway."""
    yy, xx = np.mgrid[0:size, 0:size]
    u = xx / float(size)
    v = yy / float(size)

    # Chevron / herringbone diagonal bands across v (width) repeating along u (length)
    # Mirror around v=0.5 so chevrons point along the causeway toward the temple!
    v_sym = np.abs(v - 0.5) * 2.0  # 0 at center, 1 at edge
    diag = (u * 12.0 + v_sym * 3.0) % 1.0
    brick_row = np.floor((u * 12.0 + v_sym * 3.0)).astype(int)
    brick_sub = (v_sym * 10.0) % 1.0

    # Mortar lines
    mortar = ((diag < 0.06) | (diag > 0.94) | (brick_sub < 0.07) | (brick_sub > 0.93)).astype(np.float32)

    # Side stone borders (edges of pavement)
    border = (v_sym > 0.86).astype(np.float32)

    n1 = _value_noise_2d(size, size, 24, 24, seed=51)
    n2 = _value_noise_2d(size, size, 64, 64, seed=73)
    grain = n1 * 0.6 + n2 * 0.4

    # Alternating warm terracotta/ochre-red chevron bands + sandy gold accent stripes
    band_alt = (brick_row % 3 == 0).astype(np.float32)
    r = (0.68 - band_alt * 0.16) + (grain - 0.5) * 0.10
    g = (0.34 + band_alt * 0.08) + (grain - 0.5) * 0.08
    b = (0.20 + band_alt * 0.06) + (grain - 0.5) * 0.06

    # Blend limestone border curbs
    r = r * (1.0 - border) + (0.72 + (grain - 0.5) * 0.08) * border
    g = g * (1.0 - border) + (0.61 + (grain - 0.5) * 0.07) * border
    b = b * (1.0 - border) + (0.45 + (grain - 0.5) * 0.06) * border

    # Apply mortar darkening
    r *= (1.0 - mortar * 0.42 * (1.0 - border * 0.5))
    g *= (1.0 - mortar * 0.42 * (1.0 - border * 0.5))
    b *= (1.0 - mortar * 0.42 * (1.0 - border * 0.5))

    albedo = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    height = (1.0 - mortar * 0.5) * (0.75 + 0.25 * grain)
    normal = _height_to_normal(height, strength=3.2)
    rough = 0.62 + mortar * 0.26 + (grain - 0.5) * 0.14
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    return (
        _make_blender_image("Tex_Chevron_Albedo", albedo, is_data=False),
        _make_blender_image("Tex_Chevron_Rough", rough_rgba, is_data=True),
        _make_blender_image("Tex_Chevron_Normal", normal, is_data=True),
    )


def generate_sandstone_plaster_textures(size=512):
    """Generates dressed sandstone / warm mudbrick plaster with subtle Egyptian frieze bands."""
    yy, xx = np.mgrid[0:size, 0:size]
    u = xx / float(size)
    v = yy / float(size)

    rows = 12
    cols = 6
    row_idx = np.floor(v * rows).astype(int)
    u_s = (u * cols + (row_idx % 2) * 0.5) % cols
    fu = u_s - np.floor(u_s)
    fv = (v * rows) - row_idx
    mortar = ((fv < 0.045) | (fv > 0.955) | (fu < 0.03) | (fu > 0.97)).astype(np.float32)

    n1 = _value_noise_2d(size, size, 12, 12, seed=89)
    n2 = _value_noise_2d(size, size, 48, 48, seed=97)
    grain = n1 * 0.55 + n2 * 0.45

    r = 0.74 + (grain - 0.5) * 0.11
    g = 0.59 + (grain - 0.5) * 0.09
    b = 0.42 + (grain - 0.5) * 0.08

    # Subtle weathered ochre band near base/top
    r *= (1.0 - mortar * 0.28)
    g *= (1.0 - mortar * 0.30)
    b *= (1.0 - mortar * 0.32)

    albedo = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    height = (1.0 - mortar * 0.45) * (0.7 + 0.3 * grain)
    normal = _height_to_normal(height, strength=2.6)
    rough = 0.74 + mortar * 0.18 + (grain - 0.5) * 0.14
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    return (
        _make_blender_image("Tex_CityStone_Albedo", albedo, is_data=False),
        _make_blender_image("Tex_CityStone_Rough", rough_rgba, is_data=True),
        _make_blender_image("Tex_CityStone_Normal", normal, is_data=True),
    )


def make_pbr_material(name, albedo_img=None, rough_img=None, normal_img=None,
                      base_color=(0.75, 0.62, 0.44, 1.0), metallic=0.0, roughness=0.72):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = base_color
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness

    if albedo_img is not None:
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.image = albedo_img
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = rough_img
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.85
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def export_glb(objs, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    total_polys = 0
    for o in objs:
        o.select_set(True)
        if o.type == "MESH" and o.data:
            total_polys += len(o.data.polygons)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_yup=True,
        export_apply=True,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORT] {os.path.basename(filepath)} -> {total_polys} polys, {kb:.1f} KB")
    return total_polys, round(kb, 1)


# ---------------------------------------------------------------------------
# 1. PIRAMIDE DE GUIZA (Unit base=1.0, height=1.0 -> scaled per pyramid in JS)
# ---------------------------------------------------------------------------
def build_pyramid_asset(lod=0):
    clear_scene()
    tex_a, tex_r, tex_n = generate_tura_limestone_textures(size=512 if lod == 0 else 256, rows=20, cols=10)
    mat_stone = make_pbr_material("Mat_Caliza_Tura", tex_a, tex_r, tex_n, metallic=0.0, roughness=0.72)
    mat_gold = make_pbr_material(
        "Mat_Piramidion_Oro",
        base_color=(0.95, 0.76, 0.24, 1.0),
        metallic=0.92,
        roughness=0.18,
    )

    objs = []
    # Main body: y=0 to y=0.915 (in Blender Z=0 to 0.915), unit base 1.0x1.0
    cap_z = 0.912
    cap_half = 0.5 * (1.0 - cap_z)

    bm = bmesh.new()
    if lod == 0:
        # Subtle stepped masonry courses for authentic Tura silhouette & light catch
        steps = 18
        for i in range(steps):
            z0 = (i / steps) * cap_z
            z1 = ((i + 1) / steps) * cap_z
            w0 = 1.0 - z0
            w1 = 1.0 - z1 * 0.992  # tiny micro-step ledge
            add_tapered_box(bm, (0, 0, z0), w0, w0, w1, w1, z1 - z0)
    else:
        add_tapered_box(bm, (0, 0, 0.0), 1.0, 1.0, cap_half * 2.0, cap_half * 2.0, cap_z)

    body = make_mesh_obj(f"Piramide_Cuerpo_LOD{lod}", bm, mat_stone, uv_scale=4.5)
    objs.append(body)

    # Golden Pyramidion capstone (0.912 -> 1.000)
    bm_cap = bmesh.new()
    v0 = bm_cap.verts.new((-cap_half, -cap_half, cap_z))
    v1 = bm_cap.verts.new((cap_half, -cap_half, cap_z))
    v2 = bm_cap.verts.new((cap_half, cap_half, cap_z))
    v3 = bm_cap.verts.new((-cap_half, cap_half, cap_z))
    vtop = bm_cap.verts.new((0.0, 0.0, 1.0))
    bm_cap.faces.new((v0, v3, v2, v1))
    bm_cap.faces.new((v0, v1, vtop))
    bm_cap.faces.new((v1, v2, vtop))
    bm_cap.faces.new((v2, v3, vtop))
    bm_cap.faces.new((v3, v0, vtop))
    cap = make_mesh_obj(f"Piramide_Piramidion_LOD{lod}", bm_cap, mat_gold, uv_scale=2.0)
    objs.append(cap)

    out_path = os.path.join(OUT_DIR, f"piramide_guiza_lod{lod}.glb")
    return export_glb(objs, out_path)


# ---------------------------------------------------------------------------
# 2. TEMPLO MORTUORIO ADOSADO A KEOPS (x = -12..0, z = 0)
#    Blender coords: X = East (+X), Y = -Z_three, Z = Up (+Y_three)
#    Origin at (0, 0, 0) -> placed at (0, 0, 0) in Three.js, spans X in [-12, 0]
# ---------------------------------------------------------------------------
def add_osiriac_colossus(bm_stone, bm_gold, x, y, z_base, scale=1.0, detailed=True):
    """Sculpted Egyptian Osiriac colossal statue facing +X (East)."""
    s = scale
    # Stepped pedestal
    add_box(bm_stone, (x, y, z_base + 0.45 * s), (1.35 * s, 1.25 * s, 0.90 * s))
    # Back pillar (dorsal stele)
    add_box(bm_stone, (x - 0.35 * s, y, z_base + 3.2 * s), (0.38 * s, 0.92 * s, 5.2 * s))
    # Mummiform lower body & legs
    add_tapered_box(bm_stone, (x + 0.04 * s, y, z_base + 0.90 * s), 0.72 * s, 0.78 * s, 0.84 * s, 0.94 * s, 2.35 * s)
    # Torso & broad shoulders
    add_tapered_box(bm_stone, (x + 0.05 * s, y, z_base + 3.25 * s), 0.80 * s, 0.92 * s, 0.88 * s, 1.26 * s, 1.25 * s)
    # Crossed arms on chest
    add_box(bm_stone, (x + 0.44 * s, y, z_base + 3.85 * s), (0.28 * s, 1.05 * s, 0.44 * s))
    if detailed:
        # Crook & flail in gold on chest
        add_box(bm_gold, (x + 0.58 * s, y - 0.16 * s, z_base + 4.10 * s), (0.10 * s, 0.10 * s, 0.68 * s))
        add_box(bm_gold, (x + 0.58 * s, y + 0.16 * s, z_base + 4.10 * s), (0.10 * s, 0.10 * s, 0.68 * s))
        # Usekh collar
        add_cylinder_z(bm_gold, (x + 0.08 * s, y, z_base + 4.38 * s), 0.56 * s, 0.48 * s, 0.18 * s, segs=10)
    # Head + Nemes headdress
    add_cylinder_z(bm_stone, (x + 0.10 * s, y, z_base + 4.52 * s), 0.34 * s, 0.32 * s, 0.62 * s, segs=10 if detailed else 6)
    # Nemes lappets flanking shoulders
    add_tapered_box(bm_stone, (x + 0.02 * s, y, z_base + 4.46 * s), 0.58 * s, 1.08 * s, 0.50 * s, 0.88 * s, 0.68 * s)
    # Ceremonial beard
    if detailed:
        add_box(bm_gold, (x + 0.44 * s, y, z_base + 4.54 * s), (0.12 * s, 0.12 * s, 0.34 * s))
    # Tall Atef / Pschent crown
    add_cylinder_z(bm_gold, (x + 0.06 * s, y, z_base + 5.14 * s), 0.28 * s, 0.16 * s, 0.82 * s, segs=8 if detailed else 6)


def add_egyptian_column(bm_stone, bm_accent, x, y, z_base, height=6.5, radius=0.58, segs=12):
    """Papyrus/lotus column with circular plinth, tapered shaft, necking bands, and flared bell capital."""
    # Plinth base
    add_cylinder_z(bm_stone, (x, y, z_base), radius * 1.42, radius * 1.32, 0.42, segs=segs)
    # Shaft
    shaft_h = height - 1.55
    add_cylinder_z(bm_stone, (x, y, z_base + 0.42), radius * 1.02, radius * 0.86, shaft_h, segs=segs)
    # Gold necking collar
    add_cylinder_z(bm_accent, (x, y, z_base + 0.42 + shaft_h), radius * 0.90, radius * 0.90, 0.22, segs=segs)
    # Flared papyrus bell capital
    add_cylinder_z(bm_stone, (x, y, z_base + 0.64 + shaft_h), radius * 0.88, radius * 1.48, 0.68, segs=segs)
    # Abacus block
    add_box(bm_stone, (x, y, z_base + height - 0.12), (radius * 2.1, radius * 2.1, 0.24))


def build_mortuary_temple_asset(lod=0):
    clear_scene()
    tex_a, tex_r, tex_n = generate_tura_limestone_textures(size=512 if lod == 0 else 256, rows=14, cols=7, warm_shift=0.2)
    mat_stone = make_pbr_material("Mat_Templo_Piedra", tex_a, tex_r, tex_n, metallic=0.0, roughness=0.70)
    mat_dark = make_pbr_material("Mat_Templo_Sombra", base_color=(0.24, 0.18, 0.13, 1.0), metallic=0.0, roughness=0.88)
    mat_gold = make_pbr_material("Mat_Templo_Oro", base_color=(0.90, 0.70, 0.22, 1.0), metallic=0.88, roughness=0.22)
    mat_lapis = make_pbr_material("Mat_Templo_Lapislazuli", base_color=(0.10, 0.22, 0.46, 1.0), metallic=0.08, roughness=0.38)

    bm_stone = bmesh.new()
    bm_dark = bmesh.new()
    bm_gold = bmesh.new()
    bm_lapis = bmesh.new()

    detailed = (lod == 0)
    col_segs = 12 if detailed else 6

    # --- A. Elevated Sanctuary Platform & Stepped Perimeter Wall (x = -12..-1) ---
    # Main platform base (y=0 -> y=2.20m to meet ramp at x=-2)
    add_tapered_box(bm_stone, (-6.2, 0.0, 0.0), 12.6, 26.0, 12.0, 25.0, 2.20)

    # Stepped Perimeter Enclosure Wall wrapping Keops East base (z/Y in [-37, 37])
    for side in (-1, 1):
        # Inner wall wing
        add_tapered_box(bm_stone, (-10.4, side * 24.5, 0.0), 3.6, 25.0, 2.9, 24.4, 5.2)
        add_cavetto_cornice(bm_stone, (-10.4, side * 24.5, 5.2), 2.9, 24.4, height=0.55, flare=0.28)
        # Stepped buttresses along the perimeter wall
        if detailed:
            for by in [14.5, 19.5, 24.5, 29.5, 34.5]:
                add_tapered_box(bm_stone, (-8.5, side * by, 0.0), 1.4, 2.2, 1.0, 1.8, 5.75)

    # --- B. Upper Monumental Sanctuary Facade against Keops East face (x = -12..-7.2) ---
    # Left & Right monumental niche towers (flanking central doorway)
    for side in (-1, 1):
        # Tower mass
        add_tapered_box(bm_stone, (-9.8, side * 6.8, 2.20), 5.2, 7.8, 4.4, 7.2, 11.4)
        add_cavetto_cornice(bm_stone, (-9.8, side * 6.8, 13.6), 4.4, 7.2, height=0.95, flare=0.52)
        # Deep dark recessed niche backing for the 2 Osiriac colossi on each side
        add_box(bm_dark, (-7.62, side * 6.8, 7.6), (0.35, 5.6, 8.2))
        # Niche divider pilaster between the 2 statues
        add_box(bm_stone, (-7.35, side * 6.8, 7.6), (0.75, 0.70, 8.4))
        # Outer framing pilasters
        add_box(bm_stone, (-7.30, side * 3.8, 7.8), (0.85, 0.85, 8.8))
        add_box(bm_stone, (-7.30, side * 9.8, 7.8), (0.85, 0.85, 8.8))
        # 2 Colossal Osiriac Statues in recessed niches (total = 4 colossi!)
        for sy in (5.2, 8.4):
            add_osiriac_colossus(bm_stone, bm_gold, -7.25, side * sy, 2.20, scale=1.22, detailed=detailed)

    # Central Sanctuary Portal connecting the two towers (x = -10.0..-7.4, Y in [-3.4, 3.4])
    add_tapered_box(bm_stone, (-9.8, 0.0, 2.20), 4.8, 6.2, 4.2, 5.8, 10.2)
    add_cavetto_cornice(bm_stone, (-9.8, 0.0, 12.4), 4.2, 5.8, height=0.85, flare=0.45)
    # Dark sanctuary doorway opening
    add_box(bm_dark, (-7.55, 0.0, 5.4), (0.55, 2.8, 6.4))
    # Winged solar disc & lintel frieze above central doorway
    add_box(bm_lapis, (-7.42, 0.0, 9.25), (0.35, 4.6, 0.85))
    add_cylinder_z(bm_gold, (-7.20, 0.0, 9.05), 0.38, 0.38, 0.45, segs=10 if detailed else 6)
    add_box(bm_gold, (-7.25, 0.0, 9.28), (0.18, 3.8, 0.28))

    # --- C. Forward Colonnaded Portico Gateway at top of Ramp (x = -5.6..-0.4, z = 0) ---
    # Open central passage (Y in [-3.4, 3.4]) with columns supporting the portico roof!
    for side in (-1, 1):
        # Side portico wing piers
        add_tapered_box(bm_stone, (-3.0, side * 4.9, 2.20), 4.4, 2.4, 3.9, 2.1, 6.4)
        # Front & inner papyrus columns flanking the central portal
        add_egyptian_column(bm_stone, bm_gold, -1.2, side * 3.1, 2.20, height=6.4, radius=0.52, segs=col_segs)
        add_egyptian_column(bm_stone, bm_gold, -4.6, side * 3.1, 2.20, height=6.4, radius=0.52, segs=col_segs)

    # Portico roof entablature & cavetto cornice (clear height = 6.4m above terrace -> y = 8.6m!)
    add_box(bm_stone, (-3.0, 0.0, 9.15), (5.2, 12.2, 1.10))
    add_cavetto_cornice(bm_stone, (-3.0, 0.0, 9.70), 5.2, 12.2, height=0.82, flare=0.45)
    # Upper clerestory shrine pavilion on portico roof (matches reference image!)
    add_tapered_box(bm_stone, (-3.2, 0.0, 10.52), 3.4, 5.2, 3.1, 4.8, 2.1)
    add_cavetto_cornice(bm_stone, (-3.2, 0.0, 12.62), 3.1, 4.8, height=0.55, flare=0.30)
    # Polychrome lapis/gold frieze on front lintel of portico
    add_box(bm_lapis, (-0.36, 0.0, 9.15), (0.16, 8.6, 0.62))
    add_box(bm_gold, (-0.28, 0.0, 9.15), (0.12, 4.2, 0.24))

    # Flanking forecourt shrines with secondary Osiriac sentinels (matches reference!)
    if detailed:
        for side in (-1, 1):
            add_tapered_box(bm_stone, (-3.8, side * 9.8, 2.20), 3.2, 5.6, 2.8, 5.2, 4.8)
            add_cavetto_cornice(bm_stone, (-3.8, side * 9.8, 7.0), 2.8, 5.2, height=0.52, flare=0.25)
            for sy in (8.2, 10.6):
                add_osiriac_colossus(bm_stone, bm_gold, -2.1, side * sy, 2.20, scale=0.72, detailed=True)

    objs = [
        make_mesh_obj(f"Templo_Piedra_LOD{lod}", bm_stone, mat_stone, uv_scale=0.14),
        make_mesh_obj(f"Templo_Sombra_LOD{lod}", bm_dark, mat_dark, uv_scale=0.2),
        make_mesh_obj(f"Templo_Oro_LOD{lod}", bm_gold, mat_gold, uv_scale=0.4),
        make_mesh_obj(f"Templo_Lapis_LOD{lod}", bm_lapis, mat_lapis, uv_scale=0.3),
    ]
    out_path = os.path.join(OUT_DIR, f"templo_mortuorio_lod{lod}.glb")
    return export_glb(objs, out_path)


# ---------------------------------------------------------------------------
# 3. CALZADA CEREMONIAL ELEVADA EN RAMPA (x = -2..18, z = 0, ancho 8.5m)
#    Rises gently from y=0.25 at x=18 up to y=2.20 at x=-2
# ---------------------------------------------------------------------------
def build_causeway_asset(lod=0):
    clear_scene()
    ch_a, ch_r, ch_n = generate_chevron_pavement_textures(size=512 if lod == 0 else 256)
    st_a, st_r, st_n = generate_tura_limestone_textures(size=512 if lod == 0 else 256, rows=10, cols=6, warm_shift=0.1)

    mat_chevron = make_pbr_material("Mat_Calzada_Chevron", ch_a, ch_r, ch_n, metallic=0.0, roughness=0.68)
    mat_stone = make_pbr_material("Mat_Calzada_Piedra", st_a, st_r, st_n, metallic=0.0, roughness=0.72)

    x0, x1 = -2.0, 18.0
    z_top0, z_top1 = 2.20, 0.25  # elevation at x=-2 (temple) and x=18 (east)
    half_w = 4.25  # total width = 8.5m
    pave_hw = 3.55  # inner chevron brick surface width = 7.1m

    # Stone ramp substructure + side parapets
    bm_stone = bmesh.new()
    # Main sloped embankment body
    segs = 8 if lod == 0 else 2
    for i in range(segs):
        t0 = i / float(segs)
        t1 = (i + 1) / float(segs)
        xa = x0 + (x1 - x0) * t0
        xb = x0 + (x1 - x0) * t1
        za = z_top0 + (z_top1 - z_top0) * t0
        zb = z_top0 + (z_top1 - z_top0) * t1

        # Solid ramp wedge
        v0 = bm_stone.verts.new((xa, -half_w, 0.0))
        v1 = bm_stone.verts.new((xb, -half_w, 0.0))
        v2 = bm_stone.verts.new((xb, half_w, 0.0))
        v3 = bm_stone.verts.new((xa, half_w, 0.0))
        v4 = bm_stone.verts.new((xa, -half_w + 0.15, za))
        v5 = bm_stone.verts.new((xb, -half_w + 0.15, zb))
        v6 = bm_stone.verts.new((xb, half_w - 0.15, zb))
        v7 = bm_stone.verts.new((xa, half_w - 0.15, za))
        bm_stone.faces.new((v0, v3, v2, v1))
        bm_stone.faces.new((v4, v5, v6, v7))
        bm_stone.faces.new((v0, v1, v5, v4))
        bm_stone.faces.new((v2, v3, v7, v6))
        if i == 0:
            bm_stone.faces.new((v3, v0, v4, v7))
        if i == segs - 1:
            bm_stone.faces.new((v1, v2, v6, v5))

        # Low stone parapet walls flanking both edges
        for side in (-1, 1):
            y_in = side * pave_hw
            y_out = side * (half_w - 0.10)
            y_a, y_b = (y_in, y_out) if y_in < y_out else (y_out, y_in)
            ph = 0.62
            p0 = bm_stone.verts.new((xa, y_a, za - 0.05))
            p1 = bm_stone.verts.new((xb, y_a, zb - 0.05))
            p2 = bm_stone.verts.new((xb, y_b, zb - 0.05))
            p3 = bm_stone.verts.new((xa, y_b, za - 0.05))
            p4 = bm_stone.verts.new((xa, y_a, za + ph))
            p5 = bm_stone.verts.new((xb, y_a, zb + ph))
            p6 = bm_stone.verts.new((xb, y_b, zb + ph))
            p7 = bm_stone.verts.new((xa, y_b, za + ph))
            bm_stone.faces.new((p4, p5, p6, p7))
            bm_stone.faces.new((p0, p1, p5, p4))
            bm_stone.faces.new((p2, p3, p7, p6))
            if i == 0:
                bm_stone.faces.new((p3, p0, p4, p7))
            if i == segs - 1:
                bm_stone.faces.new((p1, p2, p6, p5))

    # Chevron brick pavement top surface with explicit aligned UVs
    bm_pave = bmesh.new()
    uv_layer = bm_pave.loops.layers.uv.verify()
    pv0 = bm_pave.verts.new((x0, -pave_hw, z_top0 + 0.04))
    pv1 = bm_pave.verts.new((x1, -pave_hw, z_top1 + 0.04))
    pv2 = bm_pave.verts.new((x1, pave_hw, z_top1 + 0.04))
    pv3 = bm_pave.verts.new((x0, pave_hw, z_top0 + 0.04))
    face = bm_pave.faces.new((pv0, pv1, pv2, pv3))
    uvs = [(0.0, 0.0), (2.2, 0.0), (2.2, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm_pave, faces=bm_pave.faces)
    mesh_pave = bpy.data.meshes.new(f"Calzada_Chevron_Mesh_LOD{lod}")
    bm_pave.to_mesh(mesh_pave)
    bm_pave.free()
    obj_pave = bpy.data.objects.new(f"Calzada_Chevron_LOD{lod}", mesh_pave)
    bpy.context.scene.collection.objects.link(obj_pave)
    obj_pave.data.materials.append(mat_chevron)

    obj_stone = make_mesh_obj(f"Calzada_Muro_LOD{lod}", bm_stone, mat_stone, uv_scale=0.18)

    out_path = os.path.join(OUT_DIR, f"calzada_ceremonial_lod{lod}.glb")
    return export_glb([obj_stone, obj_pave], out_path)


# ---------------------------------------------------------------------------
# 4. EDIFICIO DE PATIO INTERIOR EGIPCIO (Casas/Templos sagrados con azotea almenada)
#    Footprint: 11.0m x 9.6m, height ~6.2m, sunken central courtyard, crenellated roof
# ---------------------------------------------------------------------------
def build_courtyard_building_asset(lod=0):
    clear_scene()
    st_a, st_r, st_n = generate_sandstone_plaster_textures(size=512 if lod == 0 else 256)
    mat_wall = make_pbr_material("Mat_Ciudad_Muro", st_a, st_r, st_n, metallic=0.0, roughness=0.76)
    mat_dark = make_pbr_material("Mat_Ciudad_Vano", base_color=(0.20, 0.15, 0.11, 1.0), metallic=0.0, roughness=0.90)
    mat_trim = make_pbr_material("Mat_Ciudad_Ocre", base_color=(0.66, 0.38, 0.22, 1.0), metallic=0.0, roughness=0.68)

    bm_wall = bmesh.new()
    bm_dark = bmesh.new()
    bm_trim = bmesh.new()

    detailed = (lod == 0)
    W, D, H = 11.0, 9.6, 5.4
    wall_t = 1.9

    # Base plinth
    add_box(bm_wall, (0.0, 0.0, 0.22), (W + 0.5, D + 0.5, 0.44))

    # 4 perimeter wings forming an authentic open central courtyard (patio interior)
    # North & South wings
    for sy in (-1, 1):
        add_tapered_box(bm_wall, (0.0, sy * (D * 0.5 - wall_t * 0.5), 0.44), W, wall_t, W - 0.36, wall_t - 0.22, H)
    # East & West wings
    inner_d = D - wall_t * 2.0
    for sx in (-1, 1):
        add_tapered_box(bm_wall, (sx * (W * 0.5 - wall_t * 0.5), 0.0, 0.44), wall_t, inner_d + 0.1, wall_t - 0.22, inner_d + 0.1, H)

    # Courtyard sunken stone floor
    add_box(bm_trim, (0.0, 0.0, 0.48), (W - wall_t * 2.0 + 0.2, inner_d + 0.2, 0.12))

    # Cavetto cornice around outer roofline
    add_cavetto_cornice(bm_wall, (0.0, 0.0, 0.44 + H), W - 0.36, D - 0.36, height=0.52, flare=0.26)

    # Crenellated rooftop parapets (azotea almenada) — matches reference image!
    roof_z = 0.44 + H + 0.52
    if detailed:
        # Merlons along X edges (North & South)
        for sy in (-1, 1):
            y_pos = sy * (D * 0.5 - 0.12)
            for ix in range(-4, 5):
                add_box(bm_wall, (ix * 1.15, y_pos, roof_z + 0.30), (0.68, 0.34, 0.60))
        # Merlons along Y edges (East & West)
        for sx in (-1, 1):
            x_pos = sx * (W * 0.5 - 0.12)
            for iy in range(-3, 4):
                add_box(bm_wall, (x_pos, iy * 1.15, roof_z + 0.30), (0.34, 0.68, 0.60))
        # Small rooftop sanctuary/stairwell pavilion (matches foreground right building in ref!)
        add_tapered_box(bm_wall, (-2.8, 2.2, roof_z), 2.8, 2.6, 2.6, 2.4, 1.55)
        add_cavetto_cornice(bm_wall, (-2.8, 2.2, roof_z + 1.55), 2.6, 2.4, height=0.32, flare=0.16)
        # Exterior vertical recessed niches & doorway
        add_box(bm_dark, (W * 0.5 - 0.12, 0.0, 2.1), (0.32, 1.75, 3.2))
        add_box(bm_trim, (W * 0.5 + 0.04, 0.0, 3.85), (0.28, 2.35, 0.42))
        for sy in (-3.0, 3.0):
            add_box(bm_dark, (W * 0.5 - 0.10, sy, 4.15), (0.24, 0.85, 1.15))
        for sx in (-3.2, 0.0, 3.2):
            for sy in (-1, 1):
                add_box(bm_dark, (sx, sy * (D * 0.5 - 0.10), 4.15), (0.90, 0.24, 1.10))
        # Inner courtyard corner columns
        for sx in (-1, 1):
            for sy in (-1, 1):
                add_cylinder_z(bm_wall, (sx * 2.7, sy * 2.1, 0.52), 0.24, 0.20, 4.2, segs=8)
    else:
        # Simplified continuous rooftop parapet for LOD1
        for sy in (-1, 1):
            add_box(bm_wall, (0.0, sy * (D * 0.5 - 0.12), roof_z + 0.25), (W, 0.34, 0.50))
        for sx in (-1, 1):
            add_box(bm_wall, (sx * (W * 0.5 - 0.12), 0.0, roof_z + 0.25), (0.34, D, 0.50))
        add_box(bm_dark, (W * 0.5 - 0.10, 0.0, 2.1), (0.30, 1.75, 3.2))

    objs = [
        make_mesh_obj(f"Edificio_Muro_LOD{lod}", bm_wall, mat_wall, uv_scale=0.18),
        make_mesh_obj(f"Edificio_Vano_LOD{lod}", bm_dark, mat_dark, uv_scale=0.25),
        make_mesh_obj(f"Edificio_Ocre_LOD{lod}", bm_trim, mat_trim, uv_scale=0.22),
    ]
    out_path = os.path.join(OUT_DIR, f"edificio_patio_egipto_lod{lod}.glb")
    return export_glb(objs, out_path)


# ---------------------------------------------------------------------------
# Main Execution
# ---------------------------------------------------------------------------
def main():
    report = {}
    for lod in (0, 1):
        p, kb = build_pyramid_asset(lod)
        report[f"piramide_guiza_lod{lod}.glb"] = {"polys": p, "kb": kb}

        p, kb = build_mortuary_temple_asset(lod)
        report[f"templo_mortuorio_lod{lod}.glb"] = {"polys": p, "kb": kb}

        p, kb = build_causeway_asset(lod)
        report[f"calzada_ceremonial_lod{lod}.glb"] = {"polys": p, "kb": kb}

        p, kb = build_courtyard_building_asset(lod)
        report[f"edificio_patio_egipto_lod{lod}.glb"] = {"polys": p, "kb": kb}

    summary_path = os.path.join(OUT_DIR, "_piramides_ciudad_manifest.json")
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print("DONE:", json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
