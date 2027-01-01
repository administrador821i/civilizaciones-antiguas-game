r"""
Blender 5.3 Headless Asset Generator — Kepler-442 b (Templado-Fresco)
Agente: agente-guardianes
Escala real: 1 unidad = 1 metro. Texturas PBR sRGB luminosas guardadas a PNG + reload + pack.

14 activos GLB (LOD0 + LOD1) en scratch\planetas_glb\kepler_442b\:
  1. cupula_invernadero_lod0/1.glb    (Ø 18 m x H 8 m)
  2. torre_jardin_vertical_lod0/1.glb (H 24 m)
  3. puente_peatonal_lod0/1.glb       (L 28 m x H 6 m)
  4. pabellon_madera_lod0/1.glb       (Ø 12 m x H 6 m)
  5. invernadero_agricola_lod0/1.glb  (L 20 m)
  6. roca_templada_arco_lod0/1.glb    (H 3.8 m)
  7. nave_templado_fresco_lod0/1.glb  (L 16.8 m x E 14.2 m)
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
    return r"C:\Users\brando\.gemini\antigravity\brain\23d4f6ed-999a-432f-9e56-99c284996d4c\scratch\planetas_glb\kepler_442b"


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


def add_cyl(bm, center, r1, r2, h, segs=18, rot=(0.0, 0.0, 0.0)):
    mat = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=mat)


def add_sphere(bm, center, scale_xyz, u=14, v=9, half_top=False):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((scale_xyz[0], scale_xyz[1], scale_xyz[2], 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0, matrix=mat)
    if half_top:
        cz = center[2]
        to_del = [vt for vt in res["verts"] if vt.co.z < cz - 0.02]
        if to_del:
            bmesh.ops.delete(bm, geom=to_del, context='VERTS')


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0], dtype=np.float32)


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
    for idx, g in enumerate((8, 16, 32)):
        n += amp * _noise2d(res, g, seed + idx * 19)
        amp *= 0.5
    return (n - n.min()) / max(1e-6, (n.max() - n.min()))


def _normal_from_h(h, strength=2.2):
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
        assert mean_lum > 0.22, f"Texture {name} too dark ({mean_lum:.3f})!"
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


def _make_mat(name, base_rgba, rough_arr, height_arr, metallic=0.05, norm_str=0.55, alpha=1.0, emit_rgb=None, emit_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.99:
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.55
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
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
    r_rgba[..., :3] = np.clip(rough_arr, 0.06, 0.96)[..., None]
    tr = nt.nodes.new("ShaderNodeTexImage")
    tr.image = _pack_img(name + "_Rough", r_rgba, "Non-Color", verify_bright=False)
    nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])

    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = _pack_img(name + "_Norm", _normal_from_h(height_arr, 2.2), "Non-Color", verify_bright=False)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = norm_str
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_kepler_mats(res=256):
    fbm = _fbm(res, 442)
    y = np.arange(res)[:, None] / float(res)

    def solid_fbm(hex_c, var=0.08):
        c = hex_rgb(hex_c)
        a = np.ones((res, res, 4), dtype=np.float32)
        a[..., :3] = np.clip(c[None, None, :] * (1.0 - var * 0.5 + var * fbm[..., None]), 0.14, 0.99)
        return a

    m_white = _make_mat("Mat_K442_MetalBlanco", solid_fbm("#EDE8DC", 0.06), 0.38 + 0.10 * fbm, 0.5 + 0.15 * fbm, metallic=0.18, norm_str=0.35)
    wood_grain = 0.5 + 0.5 * np.sin(y * 2.0 * math.pi * 16.0 + fbm * 3.0)
    w_rgba = np.ones((res, res, 4), dtype=np.float32)
    wc = hex_rgb("#C9A478")
    w_rgba[..., :3] = np.clip(wc[None, None, :] * (0.88 + 0.18 * wood_grain[..., None]), 0.25, 0.96)
    m_wood = _make_mat("Mat_K442_MaderaClara", w_rgba, 0.68 + 0.12 * (1.0 - wood_grain), wood_grain, metallic=0.02, norm_str=0.55)
    m_glass = _make_mat("Mat_K442_Cristal", solid_fbm("#8EC2D8", 0.05), 0.08 * np.ones((res, res), dtype=np.float32), np.full((res, res), 0.5, dtype=np.float32), metallic=0.12, norm_str=0.10, alpha=0.45)
    m_green = _make_mat("Mat_K442_FollajeVerde", solid_fbm("#5A9A4A", 0.22), 0.72 + 0.14 * (1.0 - fbm), fbm, metallic=0.0, norm_str=0.60)
    m_autumn = _make_mat("Mat_K442_FollajeOtono", solid_fbm("#D9A441", 0.20), 0.70 + 0.14 * (1.0 - fbm), fbm, metallic=0.0, norm_str=0.55)
    m_stone = _make_mat("Mat_K442_PiedraGris", solid_fbm("#9A9E94", 0.18), 0.84 + 0.10 * (1.0 - fbm), fbm, metallic=0.03, norm_str=0.80)
    m_ship_green = _make_mat("Mat_K442_NaveVerde", solid_fbm("#3D734A", 0.08), 0.34 + 0.10 * fbm, 0.5 + 0.15 * fbm, metallic=0.28, norm_str=0.35)
    m_gold = _make_mat("Mat_K442_OroSuave", solid_fbm("#C9A24B", 0.08), 0.28 + 0.10 * fbm, 0.5 + 0.15 * fbm, metallic=0.60, norm_str=0.30, emit_rgb=(0.85, 0.70, 0.30), emit_str=0.08)
    m_glow = _make_mat("Mat_K442_LuzCalida", solid_fbm("#FFE0A8", 0.05), 0.20 * np.ones((res, res), dtype=np.float32), np.full((res, res), 0.5, dtype=np.float32), metallic=0.05, norm_str=0.1, emit_rgb=(1.0, 0.85, 0.56), emit_str=1.6)
    m_cyan = _make_mat("Mat_K442_MotorCian", solid_fbm("#9CE4F0", 0.05), 0.18 * np.ones((res, res), dtype=np.float32), np.full((res, res), 0.5, dtype=np.float32), metallic=0.10, norm_str=0.1, emit_rgb=(0.60, 0.90, 0.95), emit_str=2.8)

    return {
        "white": m_white, "wood": m_wood, "glass": m_glass, "green": m_green,
        "autumn": m_autumn, "stone": m_stone, "ship_green": m_ship_green,
        "gold": m_gold, "glow": m_glow, "cyan": m_cyan,
    }


def build_cupula_invernadero(mats, lod=0):
    col = bpy.data.collections.new(f"CupulaInvernadero_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_white, bm_glass, bm_stone, bm_green, bm_autumn = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_stone, (0, 0, 0.08), 9.2, 9.0, 0.96, 28 if hi else 14)
    add_sphere(bm_glass, (0, 0, 0.45), (8.85, 8.85, 7.55), 24 if hi else 12, 12 if hi else 6, half_top=True)
    ribs = 12 if hi else 6
    for i in range(ribs):
        ang = (math.pi * i) / ribs
        segs = 10 if hi else 5
        for s in range(segs):
            tm = 0.5 * ((s / segs) + ((s + 1) / segs)) * math.pi
            r_xy = math.cos(tm) * 8.95
            z = 0.45 + math.sin(tm) * 7.65
            add_box(bm_white, (r_xy * math.cos(ang), r_xy * math.sin(ang), z), (0.24, 0.24, (math.pi * 8.5 / segs)), rot=(0.0, tm - math.pi * 0.5, ang))
    add_box(bm_white, (0, -8.8, 2.0), (3.4, 1.4, 3.2))
    for tx, ty, tz, tr, tbm in ((0, 0, 2.6, 2.2, bm_green), (-3.5, 2.2, 2.1, 1.8, bm_autumn), (3.6, 1.8, 2.2, 1.9, bm_green), (-2.8, -3.2, 1.8, 1.5, bm_green), (3.0, -2.8, 1.9, 1.6, bm_autumn)):
        add_sphere(tbm, (tx, ty, tz), (tr, tr, tr * 0.9), 10 if hi else 6, 7 if hi else 5)
    for bm_i in (bm_white, bm_glass, bm_stone, bm_green, bm_autumn):
        add_box_uvs(bm_i, 0.18)
    create_mesh_obj(f"Cupula_Estructura_LOD{lod}", bm_white, mats["white"], True, col)
    create_mesh_obj(f"Cupula_Cristal_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"Cupula_Base_LOD{lod}", bm_stone, mats["stone"], False, col)
    create_mesh_obj(f"Cupula_Verde_LOD{lod}", bm_green, mats["green"], True, col)
    create_mesh_obj(f"Cupula_Otono_LOD{lod}", bm_autumn, mats["autumn"], True, col)
    return col


def build_torre_jardin_vertical(mats, lod=0):
    col = bpy.data.collections.new(f"TorreJardin_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_white, bm_wood, bm_glass, bm_green, bm_autumn, bm_glow = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_white, (0, 0, 0.05), 6.4, 6.2, 1.1, 20 if hi else 10)
    floors = [(5.8, 3.8, 0.4), (5.4, 3.8, -0.3), (4.9, 3.8, 0.35), (4.4, 3.8, -0.25), (3.8, 3.8, 0.2), (3.1, 3.6, 0.0)]
    z_cur = 0.6
    for idx, (r, h, off_x) in enumerate(floors):
        add_cyl(bm_glass, (off_x * 0.5, 0, z_cur + h * 0.5), r * 0.74, r * 0.74, h - 0.3, 18 if hi else 10)
        add_cyl(bm_glow, (off_x * 0.5, 0, z_cur + h * 0.48), r * 0.68, r * 0.68, h * 0.55, 14 if hi else 8)
        add_cyl(bm_wood, (off_x, 0, z_cur + h - 0.45), r, r * 1.02, 0.32, 20 if hi else 10)
        add_cyl(bm_white, (off_x, 0, z_cur + h - 0.12), r * 1.03, r * 1.03, 0.42, 20 if hi else 10)
        shrubs = 7 if hi else 4
        for s in range(shrubs):
            ang = (2.0 * math.pi * s) / shrubs + idx * 0.6
            tbm = bm_autumn if (s + idx) % 3 == 0 else bm_green
            add_sphere(tbm, (off_x + math.cos(ang) * r * 0.88, math.sin(ang) * r * 0.88, z_cur + h + 0.55), (0.95, 0.95, 0.82), 8 if hi else 5, 6 if hi else 4)
        # Ventanas en relieve: paneles de cristal que sobresalen de la pared de cada planta
        win = 14 if hi else 7
        for w in range(win):
            wa = (2.0 * math.pi * w) / win + idx * 0.3
            add_box(bm_glass, (off_x + math.cos(wa) * r * 0.98, math.sin(wa) * r * 0.98, z_cur + h * 0.45), (0.14, 0.55, h * 0.42), 0.0, (0.0, 0.0, wa))
        z_cur += h
    add_cyl(bm_wood, (0, 0, z_cur + 0.3), 2.5, 2.2, 0.6, 14 if hi else 8)
    add_sphere(bm_green, (0, 0, z_cur + 0.9), (2.2, 2.2, 0.85), 10 if hi else 6, 6 if hi else 4)
    for bm_i in (bm_white, bm_wood, bm_glass, bm_green, bm_autumn, bm_glow):
        add_box_uvs(bm_i, 0.18)
    create_mesh_obj(f"Torre_Blanco_LOD{lod}", bm_white, mats["white"], True, col)
    create_mesh_obj(f"Torre_Madera_LOD{lod}", bm_wood, mats["wood"], True, col)
    create_mesh_obj(f"Torre_Cristal_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"Torre_Verde_LOD{lod}", bm_green, mats["green"], True, col)
    create_mesh_obj(f"Torre_Otono_LOD{lod}", bm_autumn, mats["autumn"], True, col)
    create_mesh_obj(f"Torre_Luz_LOD{lod}", bm_glow, mats["glow"], True, col)
    return col


def build_puente_peatonal(mats, lod=0):
    col = bpy.data.collections.new(f"PuentePeatonal_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_white, bm_wood, bm_stone, bm_green = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    for sx in (-13.2, 13.2):
        add_box(bm_stone, (sx, 0, -0.2), (2.6, 5.0, 2.0), bevel=0.05 if hi else 0.0)
    segs = 14 if hi else 7
    for i in range(segs):
        t = (i + 0.5) / segs
        x = -14.0 + t * 28.0
        z_deck = 0.55 + math.sin(t * math.pi) * 1.45
        slope = math.cos(t * math.pi) * 0.16
        add_box(bm_wood, (x, 0, z_deck), (28.0 / segs + 0.12, 4.2, 0.36), rot=(0, -slope, 0))
        z_arch = 0.70 + math.sin(t * math.pi) * 5.25
        arch_slope = math.cos(t * math.pi) * 0.52
        for sy in (-2.05, 2.05):
            add_box(bm_white, (x, sy, z_arch), (28.0 / segs + 0.16, 0.28, 0.36), rot=(0, -arch_slope, 0))
            if hi and i % 2 == 1:
                h_cab = max(0.3, z_arch - z_deck)
                add_cyl(bm_white, (x, sy, z_deck + h_cab * 0.5), 0.05, 0.05, h_cab, 6)
            if i in (1, 2, segs - 3, segs - 2):
                add_sphere(bm_green, (x, sy * 1.05, z_deck + 0.45), (0.55, 0.45, 0.42), 7 if hi else 4, 5 if hi else 4)
    for bm_i in (bm_white, bm_wood, bm_stone, bm_green):
        add_box_uvs(bm_i, 0.22)
    create_mesh_obj(f"Puente_Arco_LOD{lod}", bm_white, mats["white"], True, col)
    create_mesh_obj(f"Puente_Tablero_LOD{lod}", bm_wood, mats["wood"], False, col)
    create_mesh_obj(f"Puente_Estribos_LOD{lod}", bm_stone, mats["stone"], False, col)
    create_mesh_obj(f"Puente_Verde_LOD{lod}", bm_green, mats["green"], True, col)
    return col


def build_pabellon_madera(mats, lod=0):
    col = bpy.data.collections.new(f"PabellonMadera_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_wood, bm_glass, bm_stone, bm_green, bm_glow = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_stone, (0, 0, 0.02), 6.1, 5.9, 0.94, 16 if hi else 8)
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8
        add_cyl(bm_wood, (math.cos(ang) * 4.8, math.sin(ang) * 4.8, 2.35), 0.22, 0.18, 3.8, 10 if hi else 6)
        if i % 2 == 0:
            ang2 = ang + math.pi / 8
            add_box(bm_glass, (math.cos(ang2) * 4.7, math.sin(ang2) * 4.7, 2.2), (0.12, 3.4, 3.4), rot=(0, 0, ang2))
    add_cyl(bm_wood, (0, 0, 4.55), 6.2, 3.2, 1.1, 16 if hi else 8)
    add_cyl(bm_green, (0, 0, 5.25), 5.8, 2.4, 0.75, 16 if hi else 8)
    add_cyl(bm_glass, (0, 0, 5.75), 2.1, 1.6, 0.50, 12 if hi else 6)
    add_sphere(bm_glow, (0, 0, 3.6), (0.65, 0.65, 0.45), 10 if hi else 6, 7 if hi else 4)
    for bm_i in (bm_wood, bm_glass, bm_stone, bm_green, bm_glow):
        add_box_uvs(bm_i, 0.22)
    create_mesh_obj(f"Pabellon_Madera_LOD{lod}", bm_wood, mats["wood"], True, col)
    create_mesh_obj(f"Pabellon_Cristal_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"Pabellon_Base_LOD{lod}", bm_stone, mats["stone"], False, col)
    create_mesh_obj(f"Pabellon_TechoVerde_LOD{lod}", bm_green, mats["green"], True, col)
    create_mesh_obj(f"Pabellon_Luz_LOD{lod}", bm_glow, mats["glow"], True, col)
    return col


def build_invernadero_agricola(mats, lod=0):
    col = bpy.data.collections.new(f"InvernaderoAgricola_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_white, bm_glass, bm_stone, bm_wood, bm_green, bm_autumn = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_stone, (0, 0, 0.15), (9.2, 20.2, 0.90))
    add_cyl(bm_glass, (0, 0, 0.65), 4.45, 4.45, 19.6, 18 if hi else 10, rot=(math.pi * 0.5, 0, 0))
    to_del = [v for v in bm_glass.verts if v.co.z < 0.55]
    if to_del:
        bmesh.ops.delete(bm_glass, geom=to_del, context='VERTS')
    ribs = 9 if hi else 5
    for ri in range(ribs):
        ry = -9.6 + ri * (19.2 / max(1, ribs - 1))
        nseg = 8 if hi else 4
        for si in range(nseg):
            a = (si + 0.5) * (math.pi / nseg)
            add_box(bm_white, (math.cos(a) * 4.52, ry, 0.65 + math.sin(a) * 4.48), (0.20, 0.22, 1.9 if hi else 3.6), rot=(0, a - math.pi * 0.5, 0))
    for bx in (-2.5, 0.0, 2.5):
        add_box(bm_wood, (bx, 0, 0.85), (1.45, 17.2, 0.60))
        for cy in range(-7, 8, 2 if hi else 4):
            tbm = bm_autumn if (cy + int(bx)) % 3 == 0 else bm_green
            add_sphere(tbm, (bx, float(cy), 1.35), (0.62, 0.72, 0.45), 7 if hi else 4, 5 if hi else 4)
    for bm_i in (bm_white, bm_glass, bm_stone, bm_wood, bm_green, bm_autumn):
        add_box_uvs(bm_i, 0.22)
    create_mesh_obj(f"Invernadero_Arcos_LOD{lod}", bm_white, mats["white"], True, col)
    create_mesh_obj(f"Invernadero_Cristal_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"Invernadero_Base_LOD{lod}", bm_stone, mats["stone"], False, col)
    create_mesh_obj(f"Invernadero_Bancales_LOD{lod}", bm_wood, mats["wood"], False, col)
    create_mesh_obj(f"Invernadero_CultivoV_LOD{lod}", bm_green, mats["green"], True, col)
    create_mesh_obj(f"Invernadero_CultivoO_LOD{lod}", bm_autumn, mats["autumn"], True, col)
    return col


def build_roca_templada_arco(mats, lod=0):
    col = bpy.data.collections.new(f"RocaTempladaArco_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_stone, bm_green, bm_autumn = bmesh.new(), bmesh.new(), bmesh.new()
    sd = 3 if hi else 2

    def add_boulder(bm, c, rxyz, seed):
        res = bmesh.ops.create_icosphere(bm, subdivisions=sd, radius=1.0)
        for v in res["verts"]:
            p = v.co
            n = 1.0 + 0.14 * math.sin(p.x * 3.1 + seed) * math.cos(p.y * 2.7 - seed) + 0.08 * math.sin(p.z * 4.5 + seed)
            v.co = Vector((c[0] + p.x * rxyz[0] * n, c[1] + p.y * rxyz[1] * n, max(-0.35, c[2] + p.z * rxyz[2] * n)))

    add_boulder(bm_stone, (-2.3, 0.0, 1.3), (1.15, 1.10, 1.65), 1)
    add_boulder(bm_stone, (2.3, 0.0, 1.3), (1.15, 1.10, 1.65), 2)
    add_boulder(bm_stone, (-1.6, 0.0, 2.7), (1.15, 1.00, 0.90), 3)
    add_boulder(bm_stone, (1.6, 0.0, 2.7), (1.15, 1.00, 0.90), 4)
    add_boulder(bm_stone, (0.0, 0.0, 3.2), (2.20, 1.05, 0.65), 5)
    add_boulder(bm_green, (0.0, 0.0, 3.55), (2.35, 0.95, 0.35), 6)
    add_boulder(bm_green, (-1.9, 0.0, 2.95), (1.05, 0.95, 0.35), 7)
    add_boulder(bm_green, (1.9, 0.0, 2.95), (1.05, 0.95, 0.35), 8)
    add_boulder(bm_autumn, (0.6, 0.3, 3.65), (0.75, 0.55, 0.22), 9)
    for bm_i in (bm_stone, bm_green, bm_autumn):
        add_box_uvs(bm_i, 0.30)
    create_mesh_obj(f"RocaArco_Piedra_LOD{lod}", bm_stone, mats["stone"], True, col)
    create_mesh_obj(f"RocaArco_Musgo_LOD{lod}", bm_green, mats["green"], True, col)
    create_mesh_obj(f"RocaArco_Liquen_LOD{lod}", bm_autumn, mats["autumn"], True, col)
    return col


def build_nave_templado_fresco(mats, lod=0):
    col = bpy.data.collections.new(f"NaveTempladoFresco_LOD{lod}")
    bpy.context.scene.collection.children.link(col)
    hi = (lod == 0)
    bm_white, bm_green, bm_gold, bm_glass, bm_cyan = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_sphere(bm_white, (0, 0.6, 1.45), (2.25, 7.8, 1.25), 20 if hi else 10, 12 if hi else 6)
    add_box(bm_white, (0, -4.6, 1.45), (3.4, 5.2, 1.45), bevel=0.25 if hi else 0.05)
    add_box(bm_green, (0, -2.4, 2.45), (1.35, 6.2, 0.25), bevel=0.06 if hi else 0.0)
    add_box(bm_gold, (0, -2.4, 2.60), (0.35, 6.4, 0.08))
    add_sphere(bm_glass, (0, 3.4, 2.15), (1.28, 3.4, 0.82), 16 if hi else 8, 10 if hi else 6)
    for s in (-1.0, 1.0):
        add_box(bm_white, (s * 3.4, -2.0, 1.35), (3.4, 5.2, 0.48), bevel=0.08 if hi else 0.0, rot=(0, s * 0.04, -s * 0.28))
        add_box(bm_white, (s * 5.6, -3.4, 1.32), (3.0, 3.2, 0.30), bevel=0.06 if hi else 0.0, rot=(0, s * 0.06, -s * 0.36))
        add_box(bm_green, (s * 4.2, -1.2, 1.52), (4.4, 0.65, 0.16), rot=(0, s * 0.05, -s * 0.34))
        add_box(bm_gold, (s * 4.4, -2.4, 1.58), (3.8, 0.22, 0.08), rot=(0, s * 0.05, -s * 0.32))
        add_box(bm_white, (s * 6.95, -4.2, 2.05), (0.22, 2.2, 1.65), bevel=0.04 if hi else 0.0, rot=(0, -s * 0.28, 0))
        add_box(bm_green, (s * 7.05, -4.2, 2.35), (0.24, 1.6, 0.35), rot=(0, -s * 0.28, 0))
        segs = 18 if hi else 10
        add_cyl(bm_white, (s * 1.45, -6.2, 1.55), 0.92, 0.85, 3.6, segs, rot=(math.pi * 0.5, 0, 0))
        add_cyl(bm_gold, (s * 1.45, -7.85, 1.55), 0.86, 0.78, 0.55, segs, rot=(math.pi * 0.5, 0, 0))
        add_cyl(bm_cyan, (s * 1.45, -8.25, 1.55), 0.62, 0.56, 0.35, segs, rot=(math.pi * 0.5, 0, 0))
    for bm_i in (bm_white, bm_green, bm_gold, bm_glass, bm_cyan):
        add_box_uvs(bm_i, 0.22)
    create_mesh_obj(f"NaveK442_Casco_LOD{lod}", bm_white, mats["white"], True, col)
    create_mesh_obj(f"NaveK442_Verde_LOD{lod}", bm_green, mats["ship_green"], True, col)
    create_mesh_obj(f"NaveK442_Oro_LOD{lod}", bm_gold, mats["gold"], True, col)
    create_mesh_obj(f"NaveK442_Cabina_LOD{lod}", bm_glass, mats["glass"], True, col)
    create_mesh_obj(f"NaveK442_Motores_LOD{lod}", bm_cyan, mats["cyan"], True, col)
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
    print(f"[KEPLER442B GLB] {os.path.basename(filepath)} | polys={polys} | size={kb:.1f} KB")


def main():
    out_dir = get_output_dir()
    os.makedirs(out_dir, exist_ok=True)
    jobs = [
        ("cupula_invernadero", build_cupula_invernadero),
        ("torre_jardin_vertical", build_torre_jardin_vertical),
        ("puente_peatonal", build_puente_peatonal),
        ("pabellon_madera", build_pabellon_madera),
        ("invernadero_agricola", build_invernadero_agricola),
        ("roca_templada_arco", build_roca_templada_arco),
        ("nave_templado_fresco", build_nave_templado_fresco),
    ]
    for prefix, builder in jobs:
        for lod, tres in ((0, 256), (1, 128)):
            clear_scene()
            mats = build_kepler_mats(tres)
            col = builder(mats, lod=lod)
            export_glb(col, os.path.join(out_dir, f"{prefix}_lod{lod}.glb"))


if __name__ == "__main__":
    main()
