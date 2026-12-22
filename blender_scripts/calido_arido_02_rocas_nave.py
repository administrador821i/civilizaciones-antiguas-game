r"""
Blender 5.3 Headless Asset Generator — Bioma CÁLIDO ÁRIDO · Lámina 2 (ROCAS + NAVE)
Agente: agente-guardianes
Escala real: 1 unidad = 1 metro. Texturas PBR sRGB luminosas verificadas (assert mean > 0.25)
y guardadas a PNG en disco antes de `img.pack()` para evitar texturas negras en Blender 5.3.

Activos GLB (LOD0 + LOD1) generados en scratch\calido_arido\:
  A) roca_aguja_pinaculo_lod0/1.glb    (H 12.0 m)
  B) roca_meseta_butte_lod0/1.glb      (H  8.0 m)
  C) roca_arco_natural_lod0/1.glb      (H  7.5 m)
  D) roca_acantilado_pared_lod0/1.glb  (H 10.0 m)
  E) roca_bloque_estratificado_lod0/1.glb (H 2.5 m)
  F) roca_agrietada_lod0/1.glb         (H  2.2 m)
  G) roca_cluster_lod0/1.glb           (H  3.5 m)
  H) roca_pequena_decorativa_lod0/1.glb (H 0.6 m)
  NAVE) nave_calido_arido_lod0/1.glb   (L 22.0 m x E 18.5 m)
+ Vista previa PNG: preview_lamina2.png
"""
import os
import sys
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler


def get_output_dir():
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        for i, arg in enumerate(extra):
            if arg == "--outdir" and i + 1 < len(extra):
                return extra[i + 1]
    return r"C:\Users\brando\.gemini\antigravity\brain\23d4f6ed-999a-432f-9e56-99c284996d4c\scratch\calido_arido"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)


def create_mesh_obj(name, bm, mat=None, smooth=True, collection=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    (collection or bpy.context.scene.collection).objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def add_box_uvs(bm, scale=0.22):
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


def add_box(bm, center, size, bevel=0.0, rot=(0.0, 0.0, 0.0)):
    sx, sy, sz = size
    mat = (
        Matrix.Translation(center)
        @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0.0:
        edges = list({e for v in res["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    return res["verts"]


def add_cyl(bm, center, r1, r2, h, segs=16, rot=(0.0, 0.0, 0.0)):
    mat = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=mat)


def add_stratified_rock_mass(bm, center, radius_xyz, subdiv=3, seed=1, strata_freq=3.8, strata_amp=0.11, crack_amp=0.07, flat_top_z=None, clamp_z0=True):
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    verts = res["verts"]
    cx, cy, cz = center
    rx, ry, rz = radius_xyz
    for v in verts:
        p = v.co
        ang = math.atan2(p.y, p.x)
        crack = math.sin(ang * 5.0 + seed * 1.7) * 0.5 + math.sin(ang * 11.0 + seed * 3.1) * 0.5
        crack_notch = -crack_amp * max(0.0, crack - 0.35)
        n1 = math.sin(p.x * 2.7 + seed) * math.cos(p.y * 2.3 - seed * 0.7) * 0.14
        n2 = math.sin((p.x + p.y) * 4.3 + p.z * 3.1 + seed) * 0.06
        strata = strata_amp * math.sin(p.z * strata_freq * math.pi + seed * 0.5)
        radial_mod = 1.0 + n1 + n2 + strata + crack_notch

        nx = cx + p.x * rx * radial_mod
        ny = cy + p.y * ry * radial_mod
        nz = cz + p.z * rz * (1.0 + 0.08 * n1)
        if flat_top_z is not None and nz > flat_top_z:
            nz = flat_top_z + (nz - flat_top_z) * 0.12
        if clamp_z0 and nz < 0.0:
            nz = 0.0
        v.co = Vector((nx, ny, nz))
    return verts


def normalize_mesh_height_and_ground(bm, target_h):
    zs = [v.co.z for v in bm.verts]
    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    zmin, zmax = min(zs), max(zs)
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    cur_h = max(1e-4, zmax - zmin)
    s = target_h / cur_h
    for v in bm.verts:
        v.co.x = (v.co.x - cx) * s
        v.co.y = (v.co.y - cy) * s
        v.co.z = (v.co.z - zmin) * s


def _noise2d(res, grid, seed):
    rng = np.random.default_rng(seed)
    c = rng.random((grid, grid), dtype=np.float32)
    y = np.linspace(0, grid, res, endpoint=False)
    x = np.linspace(0, grid, res, endpoint=False)
    yi = np.floor(y).astype(np.int32) % grid
    xi = np.floor(x).astype(np.int32) % grid
    yi1, xi1 = (yi + 1) % grid, (xi + 1) % grid
    ty = (y - np.floor(y)).astype(np.float32)
    tx = (x - np.floor(x)).astype(np.float32)
    ty = ty * ty * (3.0 - 2.0 * ty)
    tx = tx * tx * (3.0 - 2.0 * tx)
    top = c[np.ix_(yi, xi)] * (1.0 - tx[None, :]) + c[np.ix_(yi, xi1)] * tx[None, :]
    bot = c[np.ix_(yi1, xi)] * (1.0 - tx[None, :]) + c[np.ix_(yi1, xi1)] * tx[None, :]
    return top * (1.0 - ty[:, None]) + bot * ty[:, None]


def _fbm(res, seed):
    n = np.zeros((res, res), dtype=np.float32)
    amp = 0.5
    for idx, g in enumerate((8, 16, 32, 64)):
        n += amp * _noise2d(res, g, seed + idx * 17)
        amp *= 0.5
    return (n - n.min()) / max(1e-6, (n.max() - n.min()))


def _normal_from_h(h, strength=2.6):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nz = np.ones_like(h, dtype=np.float32)
    nx, ny = -dx, -dy
    l = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgba = np.ones((h.shape[0], h.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = (nx / l) * 0.5 + 0.5
    rgba[..., 1] = (ny / l) * 0.5 + 0.5
    rgba[..., 2] = (nz / l) * 0.5 + 0.5
    return rgba


def _pack_img(name, rgba, cs='sRGB', verify_bright=True):
    mean_lum = float(rgba[..., :3].mean())
    if verify_bright:
        assert mean_lum > 0.25, f"Texture {name} failed sRGB brightness check (mean={mean_lum:.3f} <= 0.25)!"
    img = bpy.data.images.new(name, width=rgba.shape[1], height=rgba.shape[0], alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    tmp_dir = os.path.join(get_output_dir(), "_tex_cache")
    os.makedirs(tmp_dir, exist_ok=True)
    tmp_png = os.path.join(tmp_dir, f"{name}.png")
    img.filepath_raw = tmp_png
    img.file_format = 'PNG'
    img.save()
    img.reload()
    try:
        img.colorspace_settings.name = cs
    except Exception:
        pass
    img.pack()
    return img


def _make_pbr_mat(name, base_rgba, rough_arr, height_arr, metallic=0.04, norm_str=0.75, emit_rgb=None, emit_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    if emit_rgb is not None and emit_str > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emit_rgb[0], emit_rgb[1], emit_rgb[2], 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emit_str
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tb = nt.nodes.new("ShaderNodeTexImage")
    tb.image = _pack_img(name + "_Base", base_rgba, "sRGB", verify_bright=True)
    nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])

    r_rgba = np.ones_like(base_rgba)
    r_rgba[..., :3] = np.clip(rough_arr, 0.08, 0.96)[..., None]
    tr = nt.nodes.new("ShaderNodeTexImage")
    tr.image = _pack_img(name + "_Rough", r_rgba, "Non-Color", verify_bright=False)
    nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])

    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = _pack_img(name + "_Norm", _normal_from_h(height_arr, 2.8), "Non-Color", verify_bright=False)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = norm_str
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0], dtype=np.float32)


def build_rock_mat(res=256):
    fbm1 = _fbm(res, 101)
    fbm2 = _fbm(res, 202)
    y = np.arange(res)[:, None] / float(res)
    x = np.arange(res)[None, :] / float(res)

    strata = 0.5 + 0.5 * np.sin(y * 2.0 * math.pi * 9.0 + fbm1 * 4.0)
    fine_strata = 0.5 + 0.5 * np.sin(y * 2.0 * math.pi * 26.0 + fbm2 * 2.5)
    vcrack = np.clip((np.abs(np.sin(x * 2.0 * math.pi * 6.0 + fbm1 * 3.5)) < 0.06).astype(np.float32) * fbm2, 0.0, 1.0)

    c_rust = hex_rgb("#9C3D1E")
    c_terra = hex_rgb("#C75B2E")
    c_ochre = hex_rgb("#D98A4A")
    c_sand = hex_rgb("#E8B07A")
    c_dark = hex_rgb("#5A2A16")

    mix1 = c_terra[None, None, :] * (1.0 - strata[..., None]) + c_ochre[None, None, :] * strata[..., None]
    mix2 = mix1 * (1.0 - 0.35 * fine_strata[..., None]) + c_sand[None, None, :] * (0.35 * fine_strata[..., None])
    mix3 = mix2 * (1.0 - 0.25 * (1.0 - fbm1[..., None])) + c_rust[None, None, :] * (0.25 * (1.0 - fbm1[..., None]))
    final_rgb = mix3 * (1.0 - 0.55 * vcrack[..., None]) + c_dark[None, None, :] * (0.55 * vcrack[..., None])

    rgba = np.ones((res, res, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(final_rgb, 0.14, 0.96)
    height = np.clip(0.50 + 0.25 * strata + 0.18 * fbm2 - 0.45 * vcrack, 0.0, 1.0)
    rough = np.clip(0.84 + 0.10 * (1.0 - fbm1) + 0.05 * vcrack, 0.78, 0.96)

    return _make_pbr_mat("Mat_Roca_Calido_Arido", rgba, rough, height, metallic=0.02, norm_str=0.85)


def build_ship_mats(res=256):
    fbm = _fbm(res, 303)
    y = np.arange(res)[:, None]
    x = np.arange(res)[None, :]
    seam = (((y % (res // 4)) < 3) | ((x % (res // 4)) < 3)).astype(np.float32)

    c_hull = hex_rgb("#C8A06A")
    c_hi = hex_rgb("#E2C59D")
    hull = np.ones((res, res, 4), dtype=np.float32)
    blend = np.clip(0.35 + 0.50 * fbm, 0.0, 1.0)[..., None]
    hull[..., :3] = np.clip((c_hull * (1.0 - blend) + c_hi * blend) * (1.0 - 0.25 * seam[..., None]), 0.25, 0.96)
    m_hull = _make_pbr_mat("Mat_Nave_Casco_Arena", hull, 0.58 + 0.16 * (1.0 - fbm), 0.65 - 0.45 * seam + 0.15 * fbm, metallic=0.14, norm_str=0.65)

    frame = np.ones((res, res, 4), dtype=np.float32)
    f_val = 0.27 + 0.09 * fbm - 0.04 * seam
    frame[..., 0] = np.clip(f_val * 0.96, 0.20, 0.50)
    frame[..., 1] = np.clip(f_val * 1.00, 0.22, 0.52)
    frame[..., 2] = np.clip(f_val * 1.10, 0.25, 0.58)
    m_frame = _make_pbr_mat("Mat_Nave_Chasis_Oscuro", frame, 0.46 + 0.14 * fbm, 0.60 - 0.35 * seam + 0.15 * fbm, metallic=0.38, norm_str=0.55)

    c_org = hex_rgb("#D86A2A")
    org = np.ones((res // 2, res // 2, 4), dtype=np.float32)
    ofbm = _fbm(res // 2, 404)
    org[..., :3] = np.clip(c_org[None, None, :] * (0.90 + 0.16 * ofbm[..., None]), 0.16, 0.98)
    m_orange = _make_pbr_mat("Mat_Nave_Acento_Naranja", org, 0.44 + 0.14 * ofbm, 0.5 + 0.2 * ofbm, metallic=0.10, norm_str=0.40)

    glass = np.ones((res // 2, res // 2, 4), dtype=np.float32)
    glass[..., 0] = 0.24 + 0.06 * ofbm
    glass[..., 1] = 0.32 + 0.08 * ofbm
    glass[..., 2] = 0.40 + 0.08 * ofbm
    m_glass = _make_pbr_mat("Mat_Nave_Cabina_Cristal", glass, 0.10 * np.ones((res // 2, res // 2), dtype=np.float32), np.full((res // 2, res // 2), 0.5, dtype=np.float32), metallic=0.22, norm_str=0.15)

    c_cyan = hex_rgb("#A8D8E8")
    cyan = np.ones((res // 2, res // 2, 4), dtype=np.float32)
    cyan[..., :3] = np.clip(c_cyan[None, None, :] * (0.92 + 0.08 * ofbm[..., None]), 0.55, 1.0)
    m_cyan = _make_pbr_mat("Mat_Nave_Motor_Cian", cyan, 0.20 * np.ones((res // 2, res // 2), dtype=np.float32), np.full((res // 2, res // 2), 0.5, dtype=np.float32), metallic=0.10, norm_str=0.10, emit_rgb=(0.66, 0.85, 0.91), emit_str=3.2)

    return {"hull": m_hull, "frame": m_frame, "orange": m_orange, "glass": m_glass, "cyan": m_cyan}


def build_rock_A_spire(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_A_Aguja_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (0.0, 0.0, 1.4), (3.2, 2.4, 1.8), sd, 11, strata_freq=5.0)
    add_stratified_rock_mass(bm, (0.0, 0.0, 3.0), (2.3, 1.8, 1.6), sd, 12, strata_freq=5.0)
    add_stratified_rock_mass(bm, (-0.1, 0.0, 6.2), (1.35, 1.10, 6.2), sd, 13, strata_freq=6.0)
    add_stratified_rock_mass(bm, (1.45, 0.35, 4.6), (0.95, 0.85, 4.4), sd, 14, strata_freq=5.5)
    add_stratified_rock_mass(bm, (-1.35, -0.30, 4.0), (0.90, 0.80, 3.8), sd, 15, strata_freq=5.5)
    normalize_mesh_height_and_ground(bm, 12.0)
    add_box_uvs(bm, 0.16)
    create_mesh_obj(f"Roca_Aguja_Pinaculo_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_B_butte(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_B_Meseta_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (0.0, 0.0, 1.6), (6.6, 5.0, 2.0), sd, 21, strata_freq=5.5, flat_top_z=3.0)
    add_stratified_rock_mass(bm, (0.0, 0.0, 3.4), (5.2, 4.0, 2.0), sd, 22, strata_freq=5.5, flat_top_z=5.0)
    add_stratified_rock_mass(bm, (0.0, 0.0, 5.4), (4.2, 3.2, 2.2), sd, 23, strata_freq=4.5, flat_top_z=6.9)
    add_stratified_rock_mass(bm, (0.0, 0.0, 7.2), (4.9, 3.7, 1.05), sd, 24, strata_freq=3.5, flat_top_z=7.9)
    normalize_mesh_height_and_ground(bm, 8.0)
    add_box_uvs(bm, 0.14)
    create_mesh_obj(f"Roca_Meseta_Butte_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_C_arch(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_C_Arco_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (-4.2, 0.0, 2.8), (2.0, 1.9, 3.2), sd, 31, strata_freq=5.0)
    add_stratified_rock_mass(bm, (4.2, 0.0, 2.8), (2.1, 1.9, 3.2), sd, 32, strata_freq=5.0)
    add_stratified_rock_mass(bm, (-3.1, 0.0, 5.4), (2.0, 1.7, 1.6), sd, 33, strata_freq=4.5)
    add_stratified_rock_mass(bm, (3.1, 0.0, 5.4), (2.0, 1.7, 1.6), sd, 34, strata_freq=4.5)
    add_stratified_rock_mass(bm, (0.0, 0.0, 6.45), (4.6, 1.75, 1.25), sd, 35, strata_freq=4.0, flat_top_z=7.4)
    normalize_mesh_height_and_ground(bm, 7.5)
    add_box_uvs(bm, 0.15)
    create_mesh_obj(f"Roca_Arco_Natural_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_D_cliff(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_D_Acantilado_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (0.0, 0.2, 4.8), (5.8, 2.2, 5.1), sd, 40, strata_freq=6.0, flat_top_z=9.6)
    for i, ox in enumerate((-4.0, -1.35, 1.4, 4.0)):
        oy = -0.55 + 0.35 * math.sin(i * 1.9)
        h_var = 9.5 + 0.5 * math.cos(i * 1.4)
        add_stratified_rock_mass(bm, (ox, oy, h_var * 0.5), (1.9, 1.8, h_var * 0.52), sd, 41 + i, strata_freq=6.0, flat_top_z=h_var)
    normalize_mesh_height_and_ground(bm, 10.0)
    add_box_uvs(bm, 0.13)
    create_mesh_obj(f"Roca_Acantilado_Pared_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_E_block(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_E_Bloque_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (-0.5, 0.0, 1.2), (1.3, 1.1, 1.35), sd, 51, strata_freq=4.5, flat_top_z=2.4)
    add_stratified_rock_mass(bm, (0.55, 0.1, 0.8), (1.15, 1.05, 0.95), sd, 52, strata_freq=4.5, flat_top_z=1.6)
    add_stratified_rock_mass(bm, (1.25, -0.1, 0.45), (0.85, 0.95, 0.55), sd, 53, strata_freq=4.0, flat_top_z=0.9)
    normalize_mesh_height_and_ground(bm, 2.5)
    add_box_uvs(bm, 0.30)
    create_mesh_obj(f"Roca_Bloque_Estratificado_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_F_cracked(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_F_Agrietada_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    add_stratified_rock_mass(bm, (-0.72, 0.05, 1.0), (1.05, 1.20, 1.15), sd, 61, strata_freq=3.5)
    add_stratified_rock_mass(bm, (0.76, -0.05, 0.95), (1.02, 1.18, 1.10), sd, 62, strata_freq=3.5)
    add_stratified_rock_mass(bm, (0.0, 0.0, 0.42), (1.10, 1.05, 0.50), sd, 63, strata_freq=3.0)
    normalize_mesh_height_and_ground(bm, 2.2)
    add_box_uvs(bm, 0.32)
    create_mesh_obj(f"Roca_Agrietada_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_G_cluster(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_G_Cluster_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 3 if lod == 0 else 2
    specs = [
        (0.0, 0.0, 1.7, (1.35, 1.25, 1.85), 71),
        (-1.45, 0.35, 1.0, (1.10, 0.95, 1.15), 72),
        (1.40, -0.30, 1.1, (1.15, 1.05, 1.25), 73),
        (0.55, 1.25, 0.75, (0.95, 0.85, 0.85), 74),
        (-0.65, -1.15, 0.65, (0.85, 0.80, 0.75), 75),
    ]
    for cx, cy, cz, rxyz, seed in specs:
        add_stratified_rock_mass(bm, (cx, cy, cz), rxyz, sd, seed, strata_freq=4.5)
    normalize_mesh_height_and_ground(bm, 3.5)
    add_box_uvs(bm, 0.24)
    create_mesh_obj(f"Roca_Cluster_LOD{lod}", bm, mat, True, col)
    return col


def build_rock_H_small(mat, lod=0):
    col = bpy.data.collections.new(f"Roca_H_Pequena_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    bm = bmesh.new()
    sd = 2 if lod == 0 else 1
    add_stratified_rock_mass(bm, (-0.15, 0.0, 0.28), (0.44, 0.36, 0.32), sd, 81, strata_freq=3.0)
    add_stratified_rock_mass(bm, (0.48, 0.14, 0.11), (0.18, 0.15, 0.13), sd, 82, strata_freq=2.5)
    normalize_mesh_height_and_ground(bm, 0.6)
    add_box_uvs(bm, 0.80)
    create_mesh_obj(f"Roca_Pequena_Decorativa_LOD{lod}", bm, mat, True, col)
    return col


def build_desert_ship(mats, lod=0):
    col = bpy.data.collections.new(f"Nave_CalidoArido_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)

    bm_hull = bmesh.new()
    bm_frame = bmesh.new()
    bm_orange = bmesh.new()
    bm_glass = bmesh.new()
    bm_cyan = bmesh.new()

    add_box(bm_hull, (0.0, 8.2, 1.55), (2.2, 5.6, 1.25), bevel=0.18 if hi else 0.05)
    add_box(bm_hull, (0.0, 2.2, 1.95), (3.8, 7.6, 1.95), bevel=0.20 if hi else 0.05)
    add_box(bm_hull, (0.0, -4.4, 2.15), (4.6, 8.2, 2.35), bevel=0.22 if hi else 0.05)

    for s in (-1.0, 1.0):
        add_box(bm_hull, (s * 1.15, 7.6, 1.45), (0.85, 6.4, 0.95), bevel=0.10 if hi else 0.0, rot=(0.0, 0.0, -s * 0.09))
        add_box(bm_frame, (s * 1.05, 10.65, 1.35), (0.55, 0.85, 0.65))
        add_box(bm_frame, (s * 2.55, 1.2, 1.55), (1.35, 6.8, 1.35), bevel=0.08 if hi else 0.0)
        add_box(bm_orange, (s * 2.55, 4.75, 1.55), (1.15, 0.45, 0.95))

    add_box(bm_frame, (0.0, -0.5, 0.75), (3.4, 13.5, 0.75), bevel=0.10 if hi else 0.0)
    for sx, sy in ((-2.4, -3.5), (2.4, -3.5), (0.0, 6.2)):
        add_box(bm_frame, (sx, sy, 0.25), (0.65, 2.2, 0.50))

    for s in (-1.0, 1.0):
        add_box(bm_hull, (s * 4.4, -3.6, 1.78), (3.8, 7.8, 0.92), bevel=0.12 if hi else 0.0, rot=(0.0, s * 0.06, -s * 0.34))
        add_box(bm_hull, (s * 7.2, -5.6, 1.52), (4.4, 4.8, 0.56), bevel=0.08 if hi else 0.0, rot=(0.0, s * 0.08, -s * 0.44))
        add_box(bm_frame, (s * 9.05, -6.9, 1.38), (0.45, 2.8, 0.44), rot=(0.0, s * 0.08, -s * 0.15))
        add_box(bm_frame, (s * 6.0, -3.1, 1.68), (6.8, 0.55, 0.46), rot=(0.0, s * 0.07, -s * 0.48))
        add_box(bm_orange, (s * 5.6, -4.6, 2.02), (2.4, 1.2, 0.14), rot=(0.0, s * 0.07, -s * 0.38))
        add_box(bm_orange, (s * 7.6, -6.1, 1.76), (1.6, 0.85, 0.12), rot=(0.0, s * 0.08, -s * 0.44))
        add_box(bm_frame, (s * 2.15, -6.8, 3.05), (0.28, 3.8, 1.35), rot=(0.0, s * 0.28, 0.0))
        add_box(bm_orange, (s * 2.28, -7.2, 3.45), (0.30, 1.6, 0.35), rot=(0.0, s * 0.28, 0.0))

    add_box(bm_glass, (0.0, 4.6, 2.82), (1.75, 4.6, 1.02), bevel=0.22 if hi else 0.08, rot=(-0.14, 0.0, 0.0))
    add_box(bm_frame, (0.0, 4.8, 3.22), (0.18, 4.4, 0.16), rot=(-0.14, 0.0, 0.0))
    add_box(bm_frame, (0.0, 3.2, 3.12), (1.85, 0.24, 0.85))
    add_box(bm_frame, (0.0, 5.8, 2.75), (1.55, 0.22, 0.65))
    add_box(bm_orange, (0.0, -1.6, 3.25), (1.6, 3.8, 0.16))

    segs = 20 if hi else 10
    for s in (-1.0, 1.0):
        ex = s * 1.45
        ez = 2.05
        add_cyl(bm_frame, (ex, -9.4, ez), 1.18, 1.02, 2.8, segs, rot=(math.pi * 0.5, 0.0, 0.0))
        add_cyl(bm_cyan, (ex, -10.85, ez), 0.78, 0.72, 0.45, segs, rot=(math.pi * 0.5, 0.0, 0.0))
        add_cyl(bm_hull, (ex, -8.2, ez), 1.26, 1.22, 0.85, segs, rot=(math.pi * 0.5, 0.0, 0.0))

    for bm_i in (bm_hull, bm_frame, bm_orange, bm_glass, bm_cyan):
        add_box_uvs(bm_i, 0.20)

    create_mesh_obj(f"Nave_Casco_LOD{lod}", bm_hull, mats["hull"], False, col)
    create_mesh_obj(f"Nave_Chasis_LOD{lod}", bm_frame, mats["frame"], False, col)
    create_mesh_obj(f"Nave_Naranja_LOD{lod}", bm_orange, mats["orange"], False, col)
    create_mesh_obj(f"Nave_Cabina_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"Nave_MotoresCian_LOD{lod}", bm_cyan, mats["cyan"], True, col)
    return col


def export_glb(col, filepath):
    bpy.ops.object.select_all(action='DESELECT')
    polys = 0
    for obj in col.objects:
        obj.select_set(True)
        if obj.type == 'MESH':
            polys += len(obj.data.polygons)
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
    print(f"[LAMINA2 GLB] {os.path.basename(filepath)} | polys={polys} | size={kb:.1f} KB")


def render_preview_png(out_png):
    clear_scene()
    rock_mat = build_rock_mat(256)
    ship_mats = build_ship_mats(256)

    bm_g = bmesh.new()
    add_box(bm_g, (0.0, 0.0, -0.15), (140.0, 100.0, 0.30))
    g_mat = bpy.data.materials.new("Mat_Studio_Ground")
    g_mat.use_nodes = True
    g_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.78, 0.68, 1.0)
    g_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.90
    create_mesh_obj("Studio_Ground", bm_g, g_mat, False)

    placements = [
        (build_rock_A_spire, (-25.0, 12.0, 0.0), 0.25),
        (build_rock_B_butte, (-13.0, 12.5, 0.0), -0.20),
        (build_rock_C_arch, (0.0, 12.0, 0.0), 0.10),
        (build_rock_D_cliff, (13.0, 13.0, 0.0), -0.12),
        (build_rock_E_block, (-22.0, -3.5, 0.0), 0.35),
        (build_rock_F_cracked, (-14.5, -4.0, 0.0), -0.25),
        (build_rock_G_cluster, (-6.5, -4.0, 0.0), 0.20),
        (build_rock_H_small, (0.5, -4.5, 0.0), 0.40),
    ]
    for fn, pos, rot_z in placements:
        col = fn(rock_mat, lod=0)
        for obj in col.objects:
            obj.location = pos
            obj.rotation_euler = (0.0, 0.0, rot_z)

    ship_col = build_desert_ship(ship_mats, lod=0)
    for obj in ship_col.objects:
        obj.location = (16.5, -5.5, 0.2)
        obj.rotation_euler = (0.0, 0.0, -2.15)

    scene = bpy.context.scene
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.95, 0.90, 0.84, 1.0)
        bg.inputs["Strength"].default_value = 1.1

    def add_light(name, ltype, energy, loc, rot, color=(1.0, 0.95, 0.88)):
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        scene.collection.objects.link(lo)

    add_light("KeySun", "SUN", 4.5, (20, -30, 35), (0.65, 0.15, 0.55), (1.0, 0.94, 0.84))
    add_light("FillSun", "SUN", 1.8, (-25, -20, 20), (0.9, -0.3, -0.8), (0.85, 0.92, 1.0))

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 32
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    cam_obj.location = (-1.5, -58.0, 23.5)
    direction = Vector((-1.5, 2.5, 3.8)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 20
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW PNG OK] {out_png} ({os.path.getsize(out_png) / 1024.0:.1f} KB)")


def main():
    out_dir = get_output_dir()
    os.makedirs(out_dir, exist_ok=True)
    rock_jobs = [
        ("roca_aguja_pinaculo", build_rock_A_spire),
        ("roca_meseta_butte", build_rock_B_butte),
        ("roca_arco_natural", build_rock_C_arch),
        ("roca_acantilado_pared", build_rock_D_cliff),
        ("roca_bloque_estratificado", build_rock_E_block),
        ("roca_agrietada", build_rock_F_cracked),
        ("roca_cluster", build_rock_G_cluster),
        ("roca_pequena_decorativa", build_rock_H_small),
    ]
    for prefix, builder in rock_jobs:
        for lod, tres in ((0, 256), (1, 128)):
            clear_scene()
            mat = build_rock_mat(tres)
            col = builder(mat, lod=lod)
            export_glb(col, os.path.join(out_dir, f"{prefix}_lod{lod}.glb"))

    for lod, tres in ((0, 256), (1, 128)):
        clear_scene()
        smats = build_ship_mats(tres)
        col = build_desert_ship(smats, lod=lod)
        export_glb(col, os.path.join(out_dir, f"nave_calido_arido_lod{lod}.glb"))

    render_preview_png(os.path.join(out_dir, "preview_lamina2.png"))


if __name__ == "__main__":
    main()
