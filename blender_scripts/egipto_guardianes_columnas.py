"""
Blender 5.3 Headless Asset Generator — Antiguo Egipto (Guiza en estado perfecto)
Agente: agente-guardianes
Activos generados (LOD0 + LOD1 con texturas PBR empacadas):
  - puerta_guardianes_lod0.glb
  - puerta_guardianes_lod1.glb
  - columna_estriada_lod0.glb
  - columna_estriada_lod1.glb

Contrato de Coordenadas Maestro (glTF Y-up / Three.js):
  - Este = +X (hacia el Nilo y Pílono), Oeste = -X (hacia las Pirámides), Suelo = Y=0 (Blender Z=0)
  - Pasillo central COMPLETAMENTE DESPEJADO: z in [-5.0, 5.0] (Blender y in [-5.0, 5.0])
  - Puerta Monumental de Guardianes centrada en origen local (se coloca en x=20, z=0)
    -> Machones en y = ±6.45 (cara interna en |y| = 5.15 > 5.0), x in [-2.0, 2.6] (mundo x in [18.0, 22.6])
  - Columna Estriada Maestra centrada en origen local (se instancia en x=26,32,38,44; z=±6.2, ±11.6)
    -> Radio máximo <= 1.02 m (en z=±6.2, cara interna >= 5.18 > 5.0), altura H = 13.6 m.
"""

import os
import sys
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler


# ---------------------------------------------------------------------------
# Output directory resolution (CLI arg --outdir <path> or default)
# ---------------------------------------------------------------------------
def get_output_dir():
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        for i, arg in enumerate(extra):
            if arg == "--outdir" and i + 1 < len(extra):
                return extra[i + 1]
    return r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\egipto"


# ---------------------------------------------------------------------------
# Scene & Mesh Utilities
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)


def create_mesh_obj(name, bm, mat=None, smooth=False, collection=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    if collection is not None:
        collection.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def add_box_uvs(bm, scale=0.25):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


def add_beveled_box(bm, center, size, bevel=0.03, segments=1):
    sx, sy, sz = size
    cx, cy, cz = center
    mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = res["verts"]
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel,
            segments=segments,
            affect='EDGES',
            clamp_overlap=True,
        )
    return verts


def add_cylinder(bm, center, r_bottom, r_top, height, segs=24, rot=(0.0, 0.0, 0.0)):
    mat = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bottom,
        radius2=r_top,
        depth=height,
        matrix=mat,
    )


def add_uv_sphere(bm, center, scale_xyz, u_segs=16, v_segs=10, rot=(0.0, 0.0, 0.0)):
    mat = (
        Matrix.Translation(center)
        @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        @ Matrix.Diagonal((scale_xyz[0], scale_xyz[1], scale_xyz[2], 1.0))
    )
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0, matrix=mat)


def add_lathe_profile(bm, profile_rz, segs=32, center=(0.0, 0.0, 0.0), flute_count=0, flute_depth=0.0):
    """
    profile_rz: list of (radius, z) from bottom to top.
    Optional flute_count & flute_depth creates concave vertical flutes.
    """
    cx, cy, cz = center
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            ang = (2.0 * math.pi * i) / segs
            rr = r
            if flute_count > 0 and flute_depth > 0.0:
                # Concave flute profile with crisp arris ridges
                phase = (i * flute_count / segs) % 1.0
                # sin(pi * phase) is 0 at arris, 1 at center of flute
                flute = math.sin(math.pi * phase)
                rr = max(0.02, r - flute_depth * (flute ** 1.35))
            v = bm.verts.new((cx + rr * math.cos(ang), cy + rr * math.sin(ang), cz + z))
            ring.append(v)
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0 = rings[k]
        r1 = rings[k + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    # Cap bottom and top
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


# ---------------------------------------------------------------------------
# Procedural Packed PBR Textures (NumPy -> bpy.data.images)
# ---------------------------------------------------------------------------
def _make_value_noise_2d(res, grid, seed):
    rng = np.random.default_rng(seed)
    coarse = rng.random((grid, grid), dtype=np.float32)
    y = np.linspace(0, grid, res, endpoint=False)
    x = np.linspace(0, grid, res, endpoint=False)
    yi = np.floor(y).astype(np.int32) % grid
    xi = np.floor(x).astype(np.int32) % grid
    yi1 = (yi + 1) % grid
    xi1 = (xi + 1) % grid
    ty = (y - np.floor(y)).astype(np.float32)
    tx = (x - np.floor(x)).astype(np.float32)
    # Smoothstep
    ty = ty * ty * (3.0 - 2.0 * ty)
    tx = tx * tx * (3.0 - 2.0 * tx)
    c00 = coarse[np.ix_(yi, xi)]
    c10 = coarse[np.ix_(yi, xi1)]
    c01 = coarse[np.ix_(yi1, xi)]
    c11 = coarse[np.ix_(yi1, xi1)]
    top = c00 * (1.0 - tx[None, :]) + c10 * tx[None, :]
    bot = c01 * (1.0 - tx[None, :]) + c11 * tx[None, :]
    return top * (1.0 - ty[:, None]) + bot * ty[:, None]


def _fbm_2d(res, seed):
    n = np.zeros((res, res), dtype=np.float32)
    amp = 0.5
    for idx, g in enumerate((8, 16, 32, 64)):
        n += amp * _make_value_noise_2d(res, g, seed + idx * 17)
        amp *= 0.5
    return (n - n.min()) / max(1e-6, (n.max() - n.min()))


def _height_to_normal_rgba(height, strength=2.4):
    # Central differences with periodic wrap (seamless!)
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nz = np.ones_like(height, dtype=np.float32)
    nx = -dx
    ny = -dy
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= length
    ny /= length
    nz /= length
    rgba = np.ones((height.shape[0], height.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = nx * 0.5 + 0.5
    rgba[..., 1] = ny * 0.5 + 0.5
    rgba[..., 2] = nz * 0.5 + 0.5
    return rgba


def _numpy_to_packed_image(name, rgba, colorspace='sRGB'):
    res_y, res_x, _ = rgba.shape
    img = bpy.data.images.new(name, width=res_x, height=res_y, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    img.pack()
    return img


def build_pbr_materials(tex_res=512):
    mats = {}

    # 1. Ashlar Limestone / Sandstone (Sillares tallados)
    fbm1 = _fbm_2d(tex_res, seed=101)
    fbm2 = _fbm_2d(tex_res, seed=202)
    y_idx = np.arange(tex_res)[:, None]
    x_idx = np.arange(tex_res)[None, :]

    rows = 8
    cols = 4
    row_h = tex_res / rows
    col_w = tex_res / cols
    row_id = np.floor(y_idx / row_h).astype(np.int32)
    x_shifted = (x_idx + (row_id % 2) * (col_w * 0.5)) % tex_res
    col_id = np.floor(x_shifted / col_w).astype(np.int32)

    ry = (y_idx % row_h) / row_h
    rx = (x_shifted % col_w) / col_w
    mortar_y = np.minimum(ry, 1.0 - ry) < 0.045
    mortar_x = np.minimum(rx, 1.0 - rx) < 0.025
    mortar = (mortar_y | mortar_x).astype(np.float32)

    # Per-block warm tone variation
    block_hash = ((row_id * 37 + col_id * 17) % 11) / 10.0
    strata = 0.5 + 0.5 * np.sin((y_idx / tex_res) * 2.0 * math.pi * 12.0 + fbm1 * 3.0)

    # Warm Giza sandstone/limestone palette (#D8C097 base)
    tone = 0.88 + 0.12 * block_hash + 0.07 * (fbm1 - 0.5) + 0.04 * (strata - 0.5)
    tone = np.clip(tone * (1.0 - 0.24 * mortar), 0.35, 1.05)

    albedo = np.ones((tex_res, tex_res, 4), dtype=np.float32)
    albedo[..., 0] = np.clip(tone * 0.85, 0.0, 1.0)
    albedo[..., 1] = np.clip(tone * 0.74, 0.0, 1.0)
    albedo[..., 2] = np.clip(tone * 0.56, 0.0, 1.0)

    height = np.clip(0.65 + 0.22 * fbm2 + 0.08 * strata - 0.55 * mortar, 0.0, 1.0)
    normal_rgba = _height_to_normal_rgba(height, strength=3.2)

    rough = np.clip(0.76 + 0.14 * (1.0 - fbm2) + 0.12 * mortar, 0.45, 0.96)
    rough_rgba = np.ones((tex_res, tex_res, 4), dtype=np.float32)
    rough_rgba[..., 0] = rough
    rough_rgba[..., 1] = rough
    rough_rgba[..., 2] = rough

    mats["ashlar"] = _create_pbr_mat(
        "Mat_Arenisca_Sillares",
        _numpy_to_packed_image("Tex_Ashlar_BaseColor", albedo, "sRGB"),
        _numpy_to_packed_image("Tex_Ashlar_Roughness", rough_rgba, "Non-Color"),
        _numpy_to_packed_image("Tex_Ashlar_Normal", normal_rgba, "Non-Color"),
        metallic=0.0,
        normal_strength=0.85,
    )

    # 2. Fine Carved Stone (Guardian Colossi & Fluted Columns)
    fbm3 = _fbm_2d(tex_res, seed=303)
    fbm4 = _fbm_2d(tex_res, seed=404)
    chisel = 0.5 + 0.5 * np.sin((x_idx / tex_res) * 2.0 * math.pi * 24.0 + fbm3 * 4.5)
    c_tone = np.clip(0.92 + 0.09 * (fbm3 - 0.5) + 0.04 * (chisel - 0.5), 0.5, 1.0)

    c_albedo = np.ones((tex_res, tex_res, 4), dtype=np.float32)
    c_albedo[..., 0] = np.clip(c_tone * 0.87, 0.0, 1.0)
    c_albedo[..., 1] = np.clip(c_tone * 0.77, 0.0, 1.0)
    c_albedo[..., 2] = np.clip(c_tone * 0.60, 0.0, 1.0)

    c_height = np.clip(0.5 + 0.35 * fbm4 + 0.15 * chisel, 0.0, 1.0)
    c_norm = _height_to_normal_rgba(c_height, strength=1.8)

    c_rough = np.clip(0.62 + 0.18 * (1.0 - fbm3), 0.42, 0.88)
    c_rough_rgba = np.ones((tex_res, tex_res, 4), dtype=np.float32)
    c_rough_rgba[..., 0] = c_rough
    c_rough_rgba[..., 1] = c_rough
    c_rough_rgba[..., 2] = c_rough

    mats["carved"] = _create_pbr_mat(
        "Mat_Piedra_Esculpida",
        _numpy_to_packed_image("Tex_Carved_BaseColor", c_albedo, "sRGB"),
        _numpy_to_packed_image("Tex_Carved_Roughness", c_rough_rgba, "Non-Color"),
        _numpy_to_packed_image("Tex_Carved_Normal", c_norm, "Non-Color"),
        metallic=0.0,
        normal_strength=0.65,
    )

    # 3. Royal Ochre-Gold Carved Relief Accent (Harness borders, necking bands, cornice accents)
    g_albedo = np.ones((tex_res // 2, tex_res // 2, 4), dtype=np.float32)
    g_fbm = _fbm_2d(tex_res // 2, seed=505)
    g_tone = 0.90 + 0.10 * (g_fbm - 0.5)
    g_albedo[..., 0] = np.clip(g_tone * 0.84, 0.0, 1.0)
    g_albedo[..., 1] = np.clip(g_tone * 0.68, 0.0, 1.0)
    g_albedo[..., 2] = np.clip(g_tone * 0.38, 0.0, 1.0)
    g_norm = _height_to_normal_rgba(g_fbm, strength=1.4)
    g_rough = np.ones((tex_res // 2, tex_res // 2, 4), dtype=np.float32)
    g_rough[..., :3] = np.clip(0.42 + 0.16 * g_fbm[..., None], 0.25, 0.7)

    mats["royal_accent"] = _create_pbr_mat(
        "Mat_Relieve_Real_Ocre",
        _numpy_to_packed_image("Tex_Royal_BaseColor", g_albedo, "sRGB"),
        _numpy_to_packed_image("Tex_Royal_Roughness", g_rough, "Non-Color"),
        _numpy_to_packed_image("Tex_Royal_Normal", g_norm, "Non-Color"),
        metallic=0.22,
        normal_strength=0.5,
    )

    return mats


def _create_pbr_mat(name, img_base, img_rough, img_norm, metallic=0.0, normal_strength=0.7):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_base = nt.nodes.new("ShaderNodeTexImage")
    tex_base.image = img_base
    nt.links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])

    tex_rough = nt.nodes.new("ShaderNodeTexImage")
    tex_rough.image = img_rough
    nt.links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])

    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = img_norm
    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


# ---------------------------------------------------------------------------
# ASSET 1: PUERTA MONUMENTAL DE GUARDIANES (LOD0 & LOD1)
# ---------------------------------------------------------------------------
def build_guardian_gate(mats, lod=0):
    """
    Two monumental stone ashlar piers flanking the central passage at y = ±6.45
    (inner faces at |y| >= 5.15 m -> central corridor y in [-5.0, 5.0] 100% CLEAR).
    Local X in [-2.0, +2.6] -> world X in [18.0, 22.6] when placed at x=20.
    """
    col = bpy.data.collections.new(f"PuertaGuardianes_LOD{lod}")
    bpy.context.scene.collection.children.link(col)

    bm_ashlar = bmesh.new()
    bm_carved = bmesh.new()
    bm_accent = bmesh.new()

    is_hi = (lod == 0)
    sph_u = 14 if is_hi else 8
    sph_v = 10 if is_hi else 6
    cyl_s = 16 if is_hi else 8

    # Flush threshold paving across the central passage (z in [0, 0.04], zero obstacle)
    for ix in range(4):
        px = -1.6 + ix * 1.15
        add_beveled_box(bm_ashlar, (px, 0.0, 0.02), (1.10, 10.30, 0.04), bevel=0.008 if is_hi else 0.0)

    # Build North (+1) and South (-1) monumental piers symmetrically
    for side in (-1.0, 1.0):
        yc = side * 6.45  # pier center Y; pier width=2.55 -> inner face at |y| = 5.175 > 5.0!

        # 1. MASSIVE STEPPED STONE PLINTH (Z = 0.0 .. 2.02)
        # Footing collar (|y| >= 5.10)
        add_beveled_box(bm_ashlar, (0.25, yc, 0.18), (4.55, 2.70, 0.36), bevel=0.03 if is_hi else 0.0)
        # Main plinth ashlar body (2 courses)
        add_beveled_box(bm_ashlar, (0.25, yc, 0.76), (4.40, 2.56, 0.80), bevel=0.03 if is_hi else 0.0)
        add_beveled_box(bm_ashlar, (0.25, yc, 1.50), (4.36, 2.52, 0.72), bevel=0.03 if is_hi else 0.0)
        # Plinth cap molding
        add_beveled_box(bm_ashlar, (0.25, yc, 1.94), (4.48, 2.62, 0.18), bevel=0.025 if is_hi else 0.0)

        # 2. TALL MONUMENTAL ASHLAR PIER (Z = 2.02 .. 13.85)
        # Sits behind the guardian's chest (x in [-1.95, 1.55], y in [±5.20, ±7.70])
        num_courses = 12 if is_hi else 5
        z0 = 2.02
        z_top = 13.10
        ch = (z_top - z0) / num_courses
        for c in range(num_courses):
            zc = z0 + (c + 0.5) * ch
            # Subtle architectural taper & course variation
            taper = 1.0 - 0.035 * (c / max(1, num_courses - 1))
            jitter = 0.025 if (c % 2 == 0) else -0.025
            add_beveled_box(
                bm_ashlar,
                (-0.20 + jitter * 0.4, yc, zc),
                (3.52 * taper, 2.48 * taper, ch - 0.02),
                bevel=0.025 if is_hi else 0.0,
            )

        # Rear stepped buttress on West (-X) face for dramatic silhouette
        add_beveled_box(bm_ashlar, (-1.85, yc, 5.8), (0.35, 1.90, 7.6), bevel=0.02 if is_hi else 0.0)

        # Pristine Crown Cornice (Torus + Cavetto + Coping, Z = 13.10 .. 14.00)
        add_beveled_box(bm_accent, (-0.20, yc, 13.18), (3.58, 2.56, 0.16), bevel=0.03 if is_hi else 0.0)
        add_beveled_box(bm_ashlar, (-0.20, yc, 13.48), (3.76, 2.72, 0.44), bevel=0.04 if is_hi else 0.0)
        add_beveled_box(bm_ashlar, (-0.20, yc, 13.85), (3.92, 2.86, 0.30), bevel=0.03 if is_hi else 0.0)
        # Decorative crenellated crest blocks on top
        if is_hi:
            for cx_off in (-1.35, -0.45, 0.45, 1.35):
                add_beveled_box(bm_accent, (-0.20 + cx_off, yc, 14.12), (0.52, 2.40, 0.24), bevel=0.02)

        # 3. COLOSSAL GUARDIAN BULL/LION IN HIGH RELIEF (facing East +X, Z = 2.02 .. 9.3)
        # Front muscular forelegs standing on plinth (left & right legs at yc ± 0.54)
        for leg_s in (-1.0, 1.0):
            ly = yc + leg_s * 0.56
            # Carved hoof/paw resting cleanly on plinth Z = 2.02
            add_cylinder(bm_carved, (1.78, ly, 2.24), 0.34, 0.29, 0.44, segs=cyl_s)
            add_uv_sphere(bm_carved, (1.92, ly, 2.22), (0.28, 0.27, 0.20), sph_u, sph_v)
            # Lower cannon bone / shin
            add_cylinder(bm_carved, (1.72, ly, 3.05), 0.27, 0.31, 1.25, segs=cyl_s)
            # Muscular knee joint
            add_uv_sphere(bm_carved, (1.75, ly, 3.72), (0.33, 0.31, 0.34), sph_u, sph_v)
            # Powerful upper foreleg / shoulder thigh
            add_cylinder(bm_carved, (1.66, ly, 4.55), 0.32, 0.44, 1.55, segs=cyl_s)
            add_uv_sphere(bm_carved, (1.60, ly, 5.45), (0.58, 0.46, 0.62), sph_u, sph_v)

        # Broad muscular chest & barrel torso protruding East (+X)
        add_uv_sphere(bm_carved, (1.42, yc, 5.55), (0.98, 1.16, 1.12), sph_u, sph_v)
        add_beveled_box(bm_carved, (0.45, yc, 5.40), (2.40, 2.38, 2.15), bevel=0.14 if is_hi else 0.05)

        # Iconic Sculpted Curl Apron on the Chest (Pecho con rizos esculpidos en relieve)
        # Directly faithful to the rectangular apron of neat horizontal curl rows in the reference photo!
        add_beveled_box(bm_carved, (2.28, yc, 5.10), (0.26, 1.18, 1.75), bevel=0.05 if is_hi else 0.0)
        if is_hi:
            # 7 rows × 5 columns of raised sculpted spiral curls on the chest apron
            for r in range(7):
                cz = 4.35 + r * 0.24
                for k in range(5):
                    cy_c = yc + (k - 2) * 0.22
                    add_uv_sphere(bm_carved, (2.42, cy_c, cz), (0.09, 0.09, 0.095), 8, 6)
            # Shoulder curl bands sweeping up along both sides of chest
            for s_dir in (-1.0, 1.0):
                for r in range(6):
                    add_uv_sphere(
                        bm_accent,
                        (1.92 - r * 0.14, yc + s_dir * 1.12, 4.85 + r * 0.28),
                        (0.11, 0.12, 0.11),
                        8,
                        6,
                    )

        # Thick muscular neck & sculpted layered mane (Z = 6.3 .. 7.8)
        add_cylinder(bm_carved, (1.38, yc, 6.85), 0.92, 0.78, 1.55, segs=cyl_s, rot=(0.0, 0.22, 0.0))
        add_uv_sphere(bm_carved, (1.15, yc, 7.15), (0.95, 1.08, 1.05), sph_u, sph_v)

        # INTACT MONUMENTAL BULL/LION HEAD (Z = 7.2 .. 9.1, facing East +X)
        # Cranium & brow
        add_uv_sphere(bm_carved, (1.76, yc, 7.85), (0.72, 0.68, 0.72), sph_u, sph_v)
        # Broad sculpted muzzle / snout
        add_beveled_box(bm_carved, (2.30, yc, 7.52), (0.64, 0.68, 0.56), bevel=0.14 if is_hi else 0.04)
        # Sculpted nostrils & brow ridge
        for s_dir in (-1.0, 1.0):
            add_uv_sphere(bm_carved, (2.56, yc + s_dir * 0.18, 7.48), (0.10, 0.11, 0.10), 8, 6)
            add_uv_sphere(bm_carved, (2.18, yc + s_dir * 0.34, 8.05), (0.14, 0.14, 0.10), 8, 6)
            # Swept-back monumental curved bull horns
            add_cylinder(
                bm_accent,
                (1.72, yc + s_dir * 0.68, 8.48),
                0.14,
                0.08,
                0.78,
                segs=10 if is_hi else 6,
                rot=(s_dir * 0.55, -0.35, 0.0),
            )
            add_cylinder(
                bm_accent,
                (1.94, yc + s_dir * 0.92, 8.92),
                0.08,
                0.03,
                0.55,
                segs=8 if is_hi else 6,
                rot=(s_dir * 0.18, 0.32, 0.0),
            )
            # Carved bull ears below horns
            add_uv_sphere(bm_carved, (1.60, yc + s_dir * 0.72, 8.02), (0.14, 0.24, 0.12), 8, 6)

        # Tiered Royal Ceremonial Beard (under chin, hanging down to chest)
        add_beveled_box(bm_carved, (2.34, yc, 6.72), (0.34, 0.54, 1.05), bevel=0.06 if is_hi else 0.02)
        if is_hi:
            for br in range(5):
                add_beveled_box(bm_accent, (2.50, yc, 6.32 + br * 0.20), (0.08, 0.52, 0.10), bevel=0.02)

        # Sculpted Mane Crest arching behind head onto the pier
        add_beveled_box(bm_carved, (1.02, yc, 8.35), (0.95, 1.32, 1.20), bevel=0.18 if is_hi else 0.05)

        # 4. FLANK HIGH-RELIEF: ROYAL HARNESS / SADDLE BLANKET & HINDQUARTERS
        # Visible on BOTH inner passage face (towards central corridor) and outer face!
        for flank_s in (-1.0, 1.0):
            fy = yc + flank_s * 1.24  # |fy| = 5.21 on inner side (> 5.0!)
            # Draped Royal Harness / Saddle Blanket (Arreos Reales)
            add_beveled_box(bm_accent, (0.08, fy, 5.15), (1.72, 0.16, 1.88), bevel=0.03 if is_hi else 0.0)
            if is_hi:
                # Quilted rosette/curl border strips on the royal harness
                for hi in range(5):
                    add_beveled_box(
                        bm_carved,
                        (0.08, fy + flank_s * 0.07, 4.42 + hi * 0.36),
                        (1.56, 0.06, 0.14),
                        bevel=0.015,
                    )
                # Diagonal breast strap & flank strap
                add_beveled_box(bm_accent, (0.98, fy + flank_s * 0.05, 5.45), (0.22, 0.12, 1.95), bevel=0.02)

            # Sculpted Muscular Hindquarters & Rear Legs on the pier flanks
            add_uv_sphere(bm_carved, (-0.95, fy - flank_s * 0.18, 4.95), (0.68, 0.34, 0.78), sph_u, sph_v)
            # Rear leg thigh -> hock -> lower leg -> hoof resting on plinth Z=2.02
            add_cylinder(
                bm_carved,
                (-1.05, fy - flank_s * 0.14, 3.85),
                0.26,
                0.36,
                1.35,
                segs=cyl_s,
                rot=(0.0, -0.18, 0.0),
            )
            add_cylinder(
                bm_carved,
                (-1.18, fy - flank_s * 0.14, 2.75),
                0.24,
                0.26,
                1.15,
                segs=cyl_s,
                rot=(0.0, 0.10, 0.0),
            )
            add_cylinder(bm_carved, (-1.12, fy - flank_s * 0.14, 2.20), 0.29, 0.25, 0.36, segs=cyl_s)

            # Sculpted curved tail hanging down rear flank
            add_cylinder(
                bm_carved,
                (-1.58, fy - flank_s * 0.10, 3.75),
                0.09,
                0.11,
                1.85,
                segs=8,
                rot=(0.0, 0.08, 0.0),
            )
            add_uv_sphere(bm_accent, (-1.64, fy - flank_s * 0.10, 2.75), (0.14, 0.13, 0.20), 8, 6)

    add_box_uvs(bm_ashlar, scale=0.22)
    add_box_uvs(bm_carved, scale=0.35)
    add_box_uvs(bm_accent, scale=0.45)

    create_mesh_obj(f"Puerta_Sillares_LOD{lod}", bm_ashlar, mats["ashlar"], smooth=False, collection=col)
    create_mesh_obj(f"Puerta_Colosos_LOD{lod}", bm_carved, mats["carved"], smooth=True, collection=col)
    create_mesh_obj(f"Puerta_Arreos_LOD{lod}", bm_accent, mats["royal_accent"], smooth=True, collection=col)

    return col


# ---------------------------------------------------------------------------
# ASSET 2: COLUMNA MONUMENTAL ESTRIADA CON CAPITEL ESCULPIDO (LOD0 & LOD1)
# ---------------------------------------------------------------------------
def build_fluted_column(mats, lod=0):
    """
    Single master Persepolitan/Egyptian monumental fluted column at origin (0,0,0).
    Height H = 13.6 m. Max half-width <= 1.02 m (safe for z = ±6.2 -> |z| >= 5.18 > 5.0).
    """
    col = bpy.data.collections.new(f"ColumnaEstriada_LOD{lod}")
    bpy.context.scene.collection.children.link(col)

    bm_base = bmesh.new()
    bm_shaft = bmesh.new()
    bm_cap_carved = bmesh.new()
    bm_cap_accent = bmesh.new()

    is_hi = (lod == 0)

    # 1. MOLDED BASE (Z = 0.0 .. 1.48)
    # Square stepped plinth (2.00 x 2.00 m -> half-width 1.00 m)
    add_beveled_box(bm_base, (0.0, 0.0, 0.16), (2.00, 2.00, 0.32), bevel=0.03 if is_hi else 0.0)
    add_beveled_box(bm_base, (0.0, 0.0, 0.38), (1.82, 1.82, 0.14), bevel=0.02 if is_hi else 0.0)

    # Campaniform / Inverted-Bell Lotus Base + Torus + Astragal
    base_profile = [
        (0.92, 0.45),
        (0.90, 0.56),
        (0.84, 0.72),
        (0.75, 0.90),
        (0.68, 1.06),
        (0.73, 1.14),  # Torus lower
        (0.77, 1.24),  # Torus peak
        (0.73, 1.34),  # Torus upper
        (0.65, 1.40),  # Fillet
        (0.67, 1.45),  # Astragal bead
        (0.63, 1.48),
    ]
    add_lathe_profile(
        bm_base,
        base_profile,
        segs=48 if is_hi else 20,
        flute_count=24 if is_hi else 0,
        flute_depth=0.025 if is_hi else 0.0,
    )

    # 2. VERTICALLY FLUTED SHAFT (Z = 1.48 .. 10.15)
    # 24 crisp concave vertical flutes on LOD0 (72 radial segments), 12 flutes on LOD1 (36 segs)
    flute_n = 24 if is_hi else 12
    shaft_segs = flute_n * 3
    shaft_profile = []
    z_start, z_end = 1.48, 10.02
    steps = 10 if is_hi else 4
    for s in range(steps + 1):
        t = s / steps
        z = z_start + t * (z_end - z_start)
        # Subtle classical entasis curve
        r = 0.62 - 0.08 * t + 0.015 * math.sin(math.pi * t)
        shaft_profile.append((r, z))
    add_lathe_profile(
        bm_shaft,
        shaft_profile,
        segs=shaft_segs,
        flute_count=flute_n,
        flute_depth=0.048 if is_hi else 0.036,
    )

    # Upper Necking Astragal & Beaded Ring (Z = 10.02 .. 10.22)
    neck_profile = [
        (0.54, 10.02),
        (0.61, 10.08),
        (0.56, 10.14),
        (0.62, 10.19),
        (0.57, 10.24),
    ]
    add_lathe_profile(bm_cap_accent, neck_profile, segs=32 if is_hi else 16)

    # 3. DOUBLE SCULPTED CAPITAL (Z = 10.24 .. 13.60)
    # 3a. Lower Palm / Lotus Campaniform Bell Collar (Z = 10.24 .. 11.15)
    bell_profile = [
        (0.56, 10.24),
        (0.64, 10.42),
        (0.76, 10.65),
        (0.86, 10.88),
        (0.82, 11.02),
        (0.68, 11.15),
    ]
    add_lathe_profile(
        bm_cap_carved,
        bell_profile,
        segs=48 if is_hi else 20,
        flute_count=16 if is_hi else 0,
        flute_depth=0.04 if is_hi else 0.0,
    )
    # Overhanging floral/lotus collar ring
    add_lathe_profile(
        bm_cap_accent,
        [(0.66, 11.06), (0.78, 11.14), (0.64, 11.22)],
        segs=32 if is_hi else 16,
    )

    # 3b. Double-Scroll Vertical Volute Section (Z = 11.20 .. 12.42)
    # Central fluted square pillar core
    add_beveled_box(bm_cap_carved, (0.0, 0.0, 11.80), (0.94, 0.94, 1.20), bevel=0.04 if is_hi else 0.0)

    # Iconic paired back-to-back vertical volute scrolls on all 4 sides!
    vol_segs = 14 if is_hi else 8
    for face_idx in range(4):
        ang = face_idx * (math.pi * 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        # Tangent vector along the face
        tx, ty = -sa, ca
        for lr in (-1.0, 1.0):
            # Vertical ribbon connecting upper and lower scroll
            rx = ca * 0.52 + tx * (lr * 0.28)
            ry = sa * 0.52 + ty * (lr * 0.28)
            add_cylinder(bm_cap_carved, (rx, ry, 11.80), 0.10, 0.10, 0.92, segs=8)
            # Lower spiral volute boss (Z = 11.42) & Upper spiral volute boss (Z = 12.18)
            for vz in (11.42, 12.18):
                sx = ca * 0.56 + tx * (lr * 0.34)
                sy = sa * 0.56 + ty * (lr * 0.34)
                # Spiral cylinder oriented outward
                rot_v = (0.0, math.pi * 0.5, ang)
                add_cylinder(bm_cap_carved, (sx, sy, vz), 0.20, 0.20, 0.24, segs=vol_segs, rot=rot_v)
                if is_hi:
                    # Inner spiral eye boss
                    ex = ca * 0.68 + tx * (lr * 0.34)
                    ey = sa * 0.68 + ty * (lr * 0.34)
                    add_uv_sphere(bm_cap_accent, (ex, ey, vz), (0.09, 0.09, 0.09), 8, 6)

    # Abacus collar above volutes (Z = 12.40 .. 12.56)
    add_beveled_box(bm_cap_accent, (0.0, 0.0, 12.48), (1.18, 1.18, 0.16), bevel=0.03 if is_hi else 0.0)

    # 3c. Addorsed Double Bull/Lion Protome Capital (Z = 12.56 .. 13.60)
    # Oriented along X (+X and -X) so Y half-width stays <= 0.65 m (total clearance in Z!)
    sph_u = 12 if is_hi else 7
    sph_v = 8 if is_hi else 5
    # Central saddle / impost block cradling the architrave beam
    add_beveled_box(bm_cap_carved, (0.0, 0.0, 12.95), (1.35, 0.84, 0.78), bevel=0.05 if is_hi else 0.0)
    add_beveled_box(bm_cap_accent, (0.0, 0.0, 13.45), (0.96, 0.92, 0.30), bevel=0.03 if is_hi else 0.0)

    for p_dir in (-1.0, 1.0):
        # Protruding sculpted bull/lion chest
        add_uv_sphere(bm_cap_carved, (p_dir * 0.68, 0.0, 12.92), (0.36, 0.44, 0.38), sph_u, sph_v)
        # Tucked forelegs under chest
        for ly in (-0.22, 0.22):
            add_cylinder(
                bm_cap_carved,
                (p_dir * 0.78, ly, 12.66),
                0.10,
                0.12,
                0.36,
                segs=8,
                rot=(0.0, p_dir * 1.15, 0.0),
            )
        # Proud sculpted head looking outward along ±X
        add_uv_sphere(bm_cap_carved, (p_dir * 0.88, 0.0, 13.28), (0.28, 0.26, 0.28), sph_u, sph_v)
        add_beveled_box(bm_cap_carved, (p_dir * 1.06, 0.0, 13.16), (0.24, 0.24, 0.22), bevel=0.05 if is_hi else 0.02)
        # Horns & curled mane accent
        if is_hi:
            for hy in (-0.22, 0.22):
                add_cylinder(
                    bm_cap_accent,
                    (p_dir * 0.84, hy, 13.52),
                    0.055,
                    0.02,
                    0.26,
                    segs=6,
                    rot=(hy * 2.2, -p_dir * 0.3, 0.0),
                )

    add_box_uvs(bm_base, scale=0.45)
    add_box_uvs(bm_shaft, scale=0.35)
    add_box_uvs(bm_cap_carved, scale=0.55)
    add_box_uvs(bm_cap_accent, scale=0.60)

    create_mesh_obj(f"Columna_Basa_LOD{lod}", bm_base, mats["ashlar"], smooth=True, collection=col)
    create_mesh_obj(f"Columna_Fuste_LOD{lod}", bm_shaft, mats["carved"], smooth=True, collection=col)
    create_mesh_obj(f"Columna_Capitel_LOD{lod}", bm_cap_carved, mats["carved"], smooth=True, collection=col)
    create_mesh_obj(f"Columna_Ornamento_LOD{lod}", bm_cap_accent, mats["royal_accent"], smooth=True, collection=col)

    return col


# ---------------------------------------------------------------------------
# Export Helper & Polygon Stats
# ---------------------------------------------------------------------------
def export_collection_glb(col, filepath):
    bpy.ops.object.select_all(action='DESELECT')
    total_polys = 0
    total_verts = 0
    for obj in col.objects:
        obj.select_set(True)
        if obj.type == 'MESH':
            total_polys += len(obj.data.polygons)
            total_verts += len(obj.data.vertices)

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials='EXPORT',
        export_image_format='AUTO',
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[GLB OK] {os.path.basename(filepath)} | polys={total_polys} | verts={total_verts} | size={kb:.1f} KB")
    return total_polys, kb


def main():
    out_dir = get_output_dir()
    print(f"=== Generando activos de agente-guardianes en: {out_dir} ===")

    # Generate each asset cleanly in its own scene so only its textures get packed
    jobs = [
        ("puerta_guardianes_lod0.glb", build_guardian_gate, 0, 512),
        ("puerta_guardianes_lod1.glb", build_guardian_gate, 1, 256),
        ("columna_estriada_lod0.glb", build_fluted_column, 0, 512),
        ("columna_estriada_lod1.glb", build_fluted_column, 1, 256),
    ]

    summary = []
    for fname, builder, lod, tres in jobs:
        clear_scene()
        mats = build_pbr_materials(tex_res=tres)
        col = builder(mats, lod=lod)
        fpath = os.path.join(out_dir, fname)
        polys, kb = export_collection_glb(col, fpath)
        summary.append((fname, polys, kb))

    print("=== RESUMEN FINAL ===")
    for fname, polys, kb in summary:
        print(f"  - {fname}: {polys} polys, {kb:.1f} KB")


if __name__ == "__main__":
    main()
