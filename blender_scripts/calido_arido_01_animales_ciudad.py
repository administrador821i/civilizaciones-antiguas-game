"""
Blender 5.3 Headless Asset Generator — Bioma CALIDO ARIDO · Lamina 1 (ANIMALES + CIUDAD + CIELO)
Escala real: 1 u = 1 m | Texturas PBR sRGB luminosas verificadas (assert mean > 0.25, cero negros)
Genera 10 GLB (LOD0 + LOD1) + Vista Previa PNG (preview_lamina1.png):
  A) cuadrupedo_acorazado_lod0/1.glb (L 2.20m x H 1.10m x A 0.95m, rig + animacion caminar)
  B) ave_rapaz_desierto_lod0/1.glb   (env. 1.80m x L 0.85m, rig + animacion aleteo/planeo)
  C) cupula_adobe_lod0/1.glb         (diam. 4.00m x H 3.20m)
  D) ciudad_oasis_torres_lod0/1.glb  (diam. 28.00m x H 12.00m)
  E) nubes_calido_arido_lod0/1.glb   (cumulo, cirro y estrato de polvo ligero)

Uso:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python calido_arido_01_animales_ciudad.py -- [output_dir]
"""

import os
import sys
import math
import json
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

DEFAULT_OUT = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\calido_arido"
argv = sys.argv
if "--" in argv:
    extra = argv[argv.index("--") + 1:]
    OUT_DIR = extra[0] if extra else DEFAULT_OUT
else:
    OUT_DIR = DEFAULT_OUT
os.makedirs(OUT_DIR, exist_ok=True)


def hex_to_srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_lin(rgb):
    return tuple((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in rgb)


PAL = {
    "wood_dark":   hex_to_srgb("#4A2F1E"),
    "armor_ochre": hex_to_srgb("#C47A3A"),
    "adobe_sand":  hex_to_srgb("#D9A86C"),
    "adobe_light": hex_to_srgb("#E8C48F"),
    "cream":       hex_to_srgb("#F2E2C4"),
    "palm_green":  hex_to_srgb("#6A8B4A"),
    "water_cyan":  hex_to_srgb("#7EC8E3"),
    "water_deep":  hex_to_srgb("#3A7CA5"),
    "sunset_gold": hex_to_srgb("#F4A261"),
    "sunset_red":  hex_to_srgb("#E76F51"),
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def box_uv_project(obj, scale=0.35):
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


def make_mesh_obj(name, bm, mat=None, uv_scale=0.35, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    box_uv_project(obj, scale=uv_scale)
    return obj


def add_box(bm, center, size, rot_euler=(0, 0, 0)):
    mat = (Matrix.Translation(center)
           @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
           @ Matrix.Diagonal((size[0], size[1], size[2], 1.0)))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_tapered_box(bm, center_bottom, w_bot, d_bot, w_top, d_top, height):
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


def add_cyl(bm, center_bottom, r1, r2, h, segs=12, rot_euler=(0, 0, 0)):
    cx, cy, cz = center_bottom
    mat = (Matrix.Translation((cx, cy, cz))
           @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
           @ Matrix.Translation((0, 0, h * 0.5)))
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=h, matrix=mat
    )


def add_ellipsoid(bm, center, radii, subdiv=2, rot_euler=(0, 0, 0)):
    mat = (Matrix.Translation(center)
           @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
           @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0)))
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0, matrix=mat)


def add_dome(bm, center_bottom, radius, height, segs=20, rings=8):
    cx, cy, cz = center_bottom
    ring_list = []
    for r_i in range(rings):
        phi = (r_i / float(rings)) * (math.pi * 0.5)
        rr = math.cos(phi) * radius
        zz = cz + math.sin(phi) * height
        ring = []
        for s_i in range(segs):
            th = (s_i / float(segs)) * math.tau
            ring.append(bm.verts.new((cx + math.cos(th) * rr, cy + math.sin(th) * rr, zz)))
        ring_list.append(ring)
    apex = bm.verts.new((cx, cy, cz + height))
    for r_i in range(rings - 1):
        r0, r1 = ring_list[r_i], ring_list[r_i + 1]
        for s_i in range(segs):
            sn = (s_i + 1) % segs
            bm.faces.new((r0[s_i], r0[sn], r1[sn], r1[s_i]))
    top_r = ring_list[-1]
    for s_i in range(segs):
        sn = (s_i + 1) % segs
        bm.faces.new((top_r[s_i], top_r[sn], apex))


def _noise2d(h, w, fy, fx, seed=1):
    rng = np.random.default_rng(seed)
    grid = rng.random((fy, fx), dtype=np.float32)
    y = np.linspace(0, fy, h, endpoint=False)
    x = np.linspace(0, fx, w, endpoint=False)
    yi = np.floor(y).astype(int) % fy
    xi = np.floor(x).astype(int) % fx
    yi1, xi1 = (yi + 1) % fy, (xi + 1) % fx
    fyf = (y - np.floor(y)).astype(np.float32)[:, None]
    fxf = (x - np.floor(x)).astype(np.float32)[None, :]
    fyf = fyf * fyf * (3 - 2 * fyf)
    fxf = fxf * fxf * (3 - 2 * fxf)
    return ((grid[yi[:, None], xi[None, :]] * (1 - fxf) + grid[yi[:, None], xi1[None, :]] * fxf) * (1 - fyf)
            + (grid[yi1[:, None], xi[None, :]] * (1 - fxf) + grid[yi1[:, None], xi1[None, :]] * fxf) * fyf)


def _height_to_normal(hmap, strength=2.2):
    gx = np.roll(hmap, -1, axis=1) - np.roll(hmap, 1, axis=1)
    gy = np.roll(hmap, -1, axis=0) - np.roll(hmap, 1, axis=0)
    nx, ny, nz = -gx * strength, -gy * strength, np.ones_like(hmap)
    inv = 1.0 / (np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6)
    rgba = np.ones((hmap.shape[0], hmap.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = nx * inv * 0.5 + 0.5
    rgba[..., 1] = ny * inv * 0.5 + 0.5
    rgba[..., 2] = nz * inv * 0.5 + 0.5
    return rgba


def _make_img(name, rgba, is_data=False):
    arr = np.clip(rgba, 0.0, 1.0).astype(np.float32)
    if not is_data:
        mean_lum = float(np.mean(arr[..., :3]))
        assert mean_lum > 0.25, f"BaseColor {name} too dark ({mean_lum:.3f})"
    h, w, _ = arr.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    if is_data:
        try:
            img.colorspace_settings.name = "Non-Color"
        except Exception:
            pass
    img.pixels.foreach_set(arr.ravel())
    img.pack()
    return img


def make_organic_tex(prefix, base_rgb, size=256, freq=18, pattern="adobe", seed=11):
    g1 = _noise2d(size, size, freq, freq, seed)
    g2 = _noise2d(size, size, freq * 3, freq * 3, seed + 7)
    grain = g1 * 0.6 + g2 * 0.4
    yy, xx = np.mgrid[0:size, 0:size]
    u, v = xx / float(size), yy / float(size)
    if pattern == "scales":
        cell_y = np.sin(v * math.tau * 10.0) * 0.5 + 0.5
        cell_x = np.sin(u * math.tau * 12.0 + (np.floor(v * 10.0) % 2) * 1.5) * 0.5 + 0.5
        detail = (cell_y * cell_x) * 0.45 + grain * 0.55
    elif pattern == "feathers":
        bar = np.sin(v * math.tau * 16.0) * 0.5 + 0.5
        barb = _noise2d(size, size, 8, 64, seed + 3)
        detail = bar * 0.35 + barb * 0.45 + grain * 0.20
    else:
        detail = grain
    r = np.clip(base_rgb[0] + (detail - 0.5) * 0.16, 0.14, 0.98)
    g = np.clip(base_rgb[1] + (detail - 0.5) * 0.14, 0.12, 0.96)
    b = np.clip(base_rgb[2] + (detail - 0.5) * 0.12, 0.10, 0.94)
    alb = np.stack([r, g, b, np.ones_like(r)], axis=-1)
    nrm = _height_to_normal(detail, strength=2.4)
    rgh = np.clip(0.74 + (detail - 0.5) * 0.18, 0.45, 0.95)
    rgh_rgba = np.stack([rgh, rgh, rgh, np.ones_like(rgh)], axis=-1)
    return (
        _make_img(prefix + "_Alb", alb, False),
        _make_img(prefix + "_Rgh", rgh_rgba, True),
        _make_img(prefix + "_Nrm", nrm, True),
    )


def make_pbr_mat(name, base_srgb, alb=None, rgh=None, nrm=None, metallic=0.03, roughness=0.76, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    lin = srgb_to_lin(base_srgb)
    if "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = (lin[0], lin[1], lin[2], 1.0)
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 0.99 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if alb is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = alb
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if rgh is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = rgh
        nt.links.new(t.outputs["Color"], bsdf.inputs["Roughness"])
    if nrm is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = nrm
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.75
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def export_glb(objs, filepath, export_anim=False):
    bpy.ops.object.select_all(action="DESELECT")
    polys = 0
    for o in objs:
        o.select_set(True)
        if o.type == "MESH" and o.data:
            polys += len(o.data.polygons)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath, export_format="GLB", use_selection=True,
        export_materials="EXPORT", export_image_format="AUTO",
        export_yup=True, export_apply=not export_anim,
        export_animations=export_anim, export_skins=export_anim,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORT] {os.path.basename(filepath)} -> {polys} polys, {kb:.1f} KB (anim={export_anim})")
    return polys, round(kb, 1)


def skin_mesh_to_armature(mesh_obj, arm_obj, bone_rules):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    vgroups = {b.name: mesh_obj.vertex_groups.new(name=b.name) for b in arm_obj.data.bones}
    for v in mesh_obj.data.vertices:
        vgroups[bone_rules(v.co)].add([v.index], 1.0, "REPLACE")


def build_quadruped(lod=0, do_export=True):
    if do_export: clear_scene()
    sh_a, sh_r, sh_n = make_organic_tex("QuadShell", PAL["armor_ochre"], 256, 14, "scales", 11)
    sk_a, sk_r, sk_n = make_organic_tex("QuadSkin", PAL["adobe_sand"], 256, 18, "scales", 23)
    mat_shell = make_pbr_mat("Mat_Caparazon_Ocre", PAL["armor_ochre"], sh_a, sh_r, sh_n, 0.04, 0.70)
    mat_skin = make_pbr_mat("Mat_Piel_Desierto", PAL["adobe_sand"], sk_a, sk_r, sk_n, 0.03, 0.76)
    mat_claw = make_pbr_mat("Mat_Garras_Oscuras", PAL["wood_dark"], metallic=0.05, roughness=0.68)
    sub = 2 if lod == 0 else 1
    bm_shell, bm_skin, bm_claw = bmesh.new(), bmesh.new(), bmesh.new()
    add_ellipsoid(bm_skin, (0.0, 0.0, 0.56), (0.43, 0.68, 0.28), subdiv=sub)
    plate_ys = [-0.52, -0.35, -0.17, 0.0, 0.17, 0.34, 0.49] if lod == 0 else [-0.42, 0.0, 0.40]
    for py in plate_ys:
        t = abs(py) / 0.60
        rx, rz, cz = 0.475 * (1.0 - t * 0.28), 0.36 * (1.0 - t * 0.22), 0.74 - t * 0.08
        add_ellipsoid(bm_shell, (0.0, py, cz), (rx, 0.14 if lod == 0 else 0.26, rz), subdiv=sub)
        if lod == 0:
            add_ellipsoid(bm_skin, (0.0, py, cz + rz * 0.92), (0.08, 0.09, 0.07), subdiv=1)
            for sx in (-1, 1):
                add_ellipsoid(bm_skin, (sx * rx * 0.88, py, cz - 0.04), (0.08, 0.08, 0.06), subdiv=1)
    add_ellipsoid(bm_skin, (0.0, 0.78, 0.56), (0.24, 0.30, 0.20), subdiv=sub)
    add_ellipsoid(bm_shell, (0.0, 0.76, 0.67), (0.26, 0.28, 0.14), subdiv=sub)
    for sx in (-1, 1):
        add_ellipsoid(bm_claw, (sx * 0.18, 0.86, 0.60), (0.04, 0.04, 0.04), subdiv=1)
    for ty, tz, tr in [(-0.70, 0.50, 0.18), (-0.88, 0.45, 0.13), (-1.04, 0.41, 0.08)]:
        add_ellipsoid(bm_shell, (0.0, ty, tz), (tr, 0.15, tr * 0.85), subdiv=1)
    for lx, ly in [(-0.34, 0.40), (0.34, 0.40), (-0.34, -0.36), (0.34, -0.36)]:
        add_cyl(bm_skin, (lx, ly, 0.08), 0.13, 0.16, 0.44, segs=10 if lod == 0 else 6)
        add_ellipsoid(bm_skin, (lx, ly + 0.03, 0.08), (0.14, 0.16, 0.08), subdiv=1)
        if lod == 0:
            for cx_off in (-0.06, 0.0, 0.06):
                add_ellipsoid(bm_claw, (lx + cx_off, ly + 0.16, 0.04), (0.03, 0.06, 0.04), subdiv=1)
    o_shell = make_mesh_obj(f"Quad_Shell_LOD{lod}", bm_shell, mat_shell, 0.8, True)
    o_skin = make_mesh_obj(f"Quad_Skin_LOD{lod}", bm_skin, mat_skin, 0.8, True)
    o_claw = make_mesh_obj(f"Quad_Claw_LOD{lod}", bm_claw, mat_claw, 1.0, True)
    bpy.ops.object.select_all(action="DESELECT")
    o_shell.select_set(True); o_skin.select_set(True); o_claw.select_set(True)
    bpy.context.view_layer.objects.active = o_shell
    bpy.ops.object.join()
    body_obj = bpy.context.active_object
    body_obj.name = f"Cuadrupedo_Acorazado_LOD{lod}"
    arm_data = bpy.data.armatures.new(f"Rig_Cuadrupedo_LOD{lod}")
    arm_obj = bpy.data.objects.new(f"Rig_Cuadrupedo_LOD{lod}", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    b_root = eb.new("Root"); b_root.head = (0, 0, 0.56); b_root.tail = (0, 0.35, 0.56)
    b_head = eb.new("Head"); b_head.head = (0, 0.55, 0.58); b_head.tail = (0, 1.05, 0.58); b_head.parent = b_root
    b_tail = eb.new("Tail"); b_tail.head = (0, -0.55, 0.52); b_tail.tail = (0, -1.08, 0.42); b_tail.parent = b_root
    for lname, hd, tl in [("Leg_FL", (-0.34, 0.40, 0.50), (-0.34, 0.40, 0.04)), ("Leg_FR", (0.34, 0.40, 0.50), (0.34, 0.40, 0.04)),
                          ("Leg_BL", (-0.34, -0.36, 0.50), (-0.34, -0.36, 0.04)), ("Leg_BR", (0.34, -0.36, 0.50), (0.34, -0.36, 0.04))]:
        bl = eb.new(lname); bl.head = hd; bl.tail = tl; bl.parent = b_root
    bpy.ops.object.mode_set(mode="OBJECT")
    def quad_bone_rule(co):
        if co.z < 0.48:
            if co.y >= 0.05 and co.x < -0.14: return "Leg_FL"
            if co.y >= 0.05 and co.x > 0.14: return "Leg_FR"
            if co.y < 0.05 and co.x < -0.14: return "Leg_BL"
            if co.y < 0.05 and co.x > 0.14: return "Leg_BR"
        if co.y > 0.56: return "Head"
        if co.y < -0.56: return "Tail"
        return "Root"
    skin_mesh_to_armature(body_obj, arm_obj, quad_bone_rule)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 25
    pb = arm_obj.pose.bones
    for b in pb: b.rotation_mode = "XYZ"
    for f, phase in [(1, 0.0), (7, 0.5 * math.pi), (13, math.pi), (19, 1.5 * math.pi), (25, math.tau)]:
        s = math.sin(phase)
        pb["Root"].location = (0, 0, abs(s) * 0.035); pb["Root"].keyframe_insert("location", frame=f)
        pb["Head"].rotation_euler = (s * 0.06, 0, -s * 0.05); pb["Head"].keyframe_insert("rotation_euler", frame=f)
        pb["Tail"].rotation_euler = (0, 0, s * 0.12); pb["Tail"].keyframe_insert("rotation_euler", frame=f)
        pb["Leg_FL"].rotation_euler = (s * 0.32, 0, 0); pb["Leg_FL"].keyframe_insert("rotation_euler", frame=f)
        pb["Leg_BR"].rotation_euler = (s * 0.32, 0, 0); pb["Leg_BR"].keyframe_insert("rotation_euler", frame=f)
        pb["Leg_FR"].rotation_euler = (-s * 0.32, 0, 0); pb["Leg_FR"].keyframe_insert("rotation_euler", frame=f)
        pb["Leg_BL"].rotation_euler = (-s * 0.32, 0, 0); pb["Leg_BL"].keyframe_insert("rotation_euler", frame=f)
    if arm_obj.animation_data and arm_obj.animation_data.action:
        arm_obj.animation_data.action.name = "Walk"
    return export_glb([arm_obj, body_obj], os.path.join(OUT_DIR, f"cuadrupedo_acorazado_lod{lod}.glb"), True) if do_export else [arm_obj, body_obj]


def build_raptor(lod=0, do_export=True):
    if do_export: clear_scene()
    f1_a, f1_r, f1_n = make_organic_tex("RaptorBack", PAL["armor_ochre"], 256, 14, "feathers", 31)
    f2_a, f2_r, f2_n = make_organic_tex("RaptorChest", PAL["adobe_light"], 256, 14, "feathers", 37)
    mat_wing = make_pbr_mat("Mat_Plumas_Rapaz", PAL["armor_ochre"], f1_a, f1_r, f1_n, 0.03, 0.72)
    mat_chest = make_pbr_mat("Mat_Pecho_Rapaz", PAL["adobe_light"], f2_a, f2_r, f2_n, 0.02, 0.76)
    mat_dark = make_pbr_mat("Mat_Pico_Puntas", PAL["wood_dark"], metallic=0.06, roughness=0.58)
    sub, z0 = (2 if lod == 0 else 1), 0.35
    bm_w, bm_c, bm_d = bmesh.new(), bmesh.new(), bmesh.new()
    add_ellipsoid(bm_w, (0.0, 0.02, z0 + 0.03), (0.12, 0.28, 0.11), subdiv=sub)
    add_ellipsoid(bm_c, (0.0, 0.06, z0 - 0.03), (0.11, 0.24, 0.09), subdiv=sub)
    add_ellipsoid(bm_c, (0.0, 0.32, z0 + 0.06), (0.075, 0.095, 0.075), subdiv=sub)
    add_cyl(bm_d, (0.0, 0.39, z0 + 0.05), 0.032, 0.008, 0.09, segs=6, rot_euler=(-math.pi * 0.42, 0, 0))
    for sx in (-1, 1):
        add_ellipsoid(bm_d, (sx * 0.06, 0.34, z0 + 0.08), (0.018, 0.018, 0.018), subdiv=1)
    tail_n = 7 if lod == 0 else 3
    for i in range(tail_n):
        ang = ((i / float(max(1, tail_n - 1))) - 0.5) * 0.55
        add_box(bm_w, (math.sin(ang) * 0.24, -0.28 - math.cos(ang) * 0.10, z0 + 0.01), (0.055, 0.26, 0.018), rot_euler=(0, 0, -ang))
    for sx in (-1, 1):
        add_ellipsoid(bm_w, (sx * 0.30, 0.04, z0 + 0.05), (0.24, 0.14, 0.032), subdiv=sub, rot_euler=(0, sx * -0.10, sx * 0.08))
        add_ellipsoid(bm_w, (sx * 0.66, 0.00, z0 + 0.09), (0.22, 0.11, 0.022), subdiv=sub, rot_euler=(0, sx * -0.16, sx * -0.14))
        feathers = 5 if lod == 0 else 2
        for fi in range(feathers):
            t = fi / float(max(1, feathers - 1))
            add_box(bm_d, (sx * (0.76 + (1.0 - t) * 0.13), 0.06 - t * 0.18, z0 + 0.11 - t * 0.02),
                    (0.16, 0.032, 0.012), rot_euler=(0, sx * -0.18, sx * (-0.35 + t * 0.55)))
    for sx in (-0.05, 0.05):
        add_cyl(bm_d, (sx, -0.05, z0 - 0.11), 0.018, 0.022, 0.09, segs=6, rot_euler=(0.5, 0, 0))
    o_w = make_mesh_obj(f"Rapaz_Alas_LOD{lod}", bm_w, mat_wing, 1.2, True)
    o_c = make_mesh_obj(f"Rapaz_Pecho_LOD{lod}", bm_c, mat_chest, 1.2, True)
    o_d = make_mesh_obj(f"Rapaz_Puntas_LOD{lod}", bm_d, mat_dark, 1.4, True)
    bpy.ops.object.select_all(action="DESELECT")
    o_w.select_set(True); o_c.select_set(True); o_d.select_set(True)
    bpy.context.view_layer.objects.active = o_w
    bpy.ops.object.join()
    bird_obj = bpy.context.active_object
    bird_obj.name = f"Ave_Rapaz_Desierto_LOD{lod}"
    arm_data = bpy.data.armatures.new(f"Rig_Rapaz_LOD{lod}")
    arm_obj = bpy.data.objects.new(f"Rig_Rapaz_LOD{lod}", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    b_body = eb.new("Body"); b_body.head = (0, 0, z0); b_body.tail = (0, 0.28, z0 + 0.04)
    b_tail = eb.new("Tail"); b_tail.head = (0, -0.18, z0); b_tail.tail = (0, -0.42, z0); b_tail.parent = b_body
    b_wl1 = eb.new("Wing_L_In"); b_wl1.head = (-0.10, 0.04, z0 + 0.04); b_wl1.tail = (-0.48, 0.03, z0 + 0.07); b_wl1.parent = b_body
    b_wl2 = eb.new("Wing_L_Out"); b_wl2.head = (-0.48, 0.03, z0 + 0.07); b_wl2.tail = (-0.88, -0.02, z0 + 0.11); b_wl2.parent = b_wl1
    b_wr1 = eb.new("Wing_R_In"); b_wr1.head = (0.10, 0.04, z0 + 0.04); b_wr1.tail = (0.48, 0.03, z0 + 0.07); b_wr1.parent = b_body
    b_wr2 = eb.new("Wing_R_Out"); b_wr2.head = (0.48, 0.03, z0 + 0.07); b_wr2.tail = (0.88, -0.02, z0 + 0.11); b_wr2.parent = b_wr1
    bpy.ops.object.mode_set(mode="OBJECT")
    def bird_bone_rule(co):
        if co.x < -0.48: return "Wing_L_Out"
        if co.x < -0.11: return "Wing_L_In"
        if co.x > 0.48: return "Wing_R_Out"
        if co.x > 0.11: return "Wing_R_In"
        if co.y < -0.18: return "Tail"
        return "Body"
    skin_mesh_to_armature(bird_obj, arm_obj, bird_bone_rule)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 33
    pb = arm_obj.pose.bones
    for b in pb: b.rotation_mode = "XYZ"
    for f, in_a, out_a, bob in [(1, 0.0, 0.0, 0.0), (9, 0.42, 0.22, -0.05), (17, -0.34, -0.18, 0.06), (25, 0.10, 0.05, 0.02), (33, 0.0, 0.0, 0.0)]:
        pb["Body"].location = (0, 0, bob); pb["Body"].keyframe_insert("location", frame=f)
        pb["Wing_L_In"].rotation_euler = (0, in_a, 0); pb["Wing_L_In"].keyframe_insert("rotation_euler", frame=f)
        pb["Wing_L_Out"].rotation_euler = (0, out_a, 0); pb["Wing_L_Out"].keyframe_insert("rotation_euler", frame=f)
        pb["Wing_R_In"].rotation_euler = (0, -in_a, 0); pb["Wing_R_In"].keyframe_insert("rotation_euler", frame=f)
        pb["Wing_R_Out"].rotation_euler = (0, -out_a, 0); pb["Wing_R_Out"].keyframe_insert("rotation_euler", frame=f)
    if arm_obj.animation_data and arm_obj.animation_data.action:
        arm_obj.animation_data.action.name = "Flap_Glide"
    return export_glb([arm_obj, bird_obj], os.path.join(OUT_DIR, f"ave_rapaz_desierto_lod{lod}.glb"), True) if do_export else [arm_obj, bird_obj]


def build_adobe_dome(lod=0, do_export=True):
    if do_export: clear_scene()
    ad_a, ad_r, ad_n = make_organic_tex("AdobeDome", PAL["adobe_sand"], 256, 14, "adobe", 41)
    mat_adobe = make_pbr_mat("Mat_Adobe_Encalado", PAL["adobe_sand"], ad_a, ad_r, ad_n, 0.02, 0.80)
    mat_plinth = make_pbr_mat("Mat_Zocalo_Piedra", PAL["adobe_light"], metallic=0.02, roughness=0.84)
    mat_wood = make_pbr_mat("Mat_Puerta_Madera", PAL["wood_dark"], metallic=0.04, roughness=0.76)
    segs = 24 if lod == 0 else 12
    bm_a, bm_p, bm_w = bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_p, (0, 0, 0.0), 2.12, 2.04, 0.22, segs=segs)
    add_cyl(bm_a, (0, 0, 0.22), 2.00, 1.92, 1.43, segs=segs)
    add_cyl(bm_a, (0, 0, 1.62), 1.98, 1.95, 0.12, segs=segs)
    add_dome(bm_a, (0, 0, 1.65), 1.92, 1.55, segs=segs, rings=8 if lod == 0 else 4)
    add_tapered_box(bm_a, (0.0, -1.94, 0.20), 1.18, 0.42, 1.12, 0.36, 1.52)
    add_box(bm_w, (0.0, -2.06, 0.92), (0.82, 0.22, 1.32))
    add_box(bm_w, (0.0, -2.08, 1.58), (0.98, 0.28, 0.12))
    add_box(bm_p, (0.0, -2.18, 0.11), (1.24, 0.42, 0.22))
    for ang_deg in (-65, 65, 180):
        a = math.radians(ang_deg - 90)
        wx, wy = math.cos(a) * 1.92, math.sin(a) * 1.92
        add_box(bm_w, (wx, wy, 1.12), (0.36, 0.36, 0.56), rot_euler=(0, 0, a))
        add_ellipsoid(bm_w, (wx, wy, 1.40), (0.18, 0.18, 0.18), subdiv=1)
    objs = [
        make_mesh_obj(f"Cupula_Adobe_LOD{lod}", bm_a, mat_adobe, 0.45, True),
        make_mesh_obj(f"Cupula_Zocalo_LOD{lod}", bm_p, mat_plinth, 0.50, False),
        make_mesh_obj(f"Cupula_Madera_LOD{lod}", bm_w, mat_wood, 0.60, False),
    ]
    return export_glb(objs, os.path.join(OUT_DIR, f"cupula_adobe_lod{lod}.glb")) if do_export else objs


def _add_mini_palm(bm_trunk, bm_leaf, x, y, z0, h=4.2, detailed=True):
    add_cyl(bm_trunk, (x, y, z0 - 0.15), 0.24, 0.14, h + 0.15, segs=6)
    fronds = 7 if detailed else 4
    for i in range(fronds):
        a = (i / float(fronds)) * math.tau
        add_ellipsoid(bm_leaf, (x + math.cos(a) * 0.95, y + math.sin(a) * 0.95, z0 + h + 0.15),
                      (1.05, 0.26, 0.14), subdiv=1, rot_euler=(0, 0.32, a))


def build_oasis_city(lod=0, do_export=True):
    if do_export: clear_scene()
    sz = 512 if lod == 0 else 256
    ad_a, ad_r, ad_n = make_organic_tex("OasisAdobe", PAL["adobe_sand"], sz, 16, "adobe", 51)
    mat_adobe = make_pbr_mat("Mat_Ciudad_Adobe", PAL["adobe_sand"], ad_a, ad_r, ad_n, 0.02, 0.78)
    mat_light = make_pbr_mat("Mat_Ciudad_Arena", PAL["adobe_light"], metallic=0.02, roughness=0.84)
    mat_wood = make_pbr_mat("Mat_Ciudad_Madera", PAL["wood_dark"], metallic=0.04, roughness=0.76)
    mat_water = make_pbr_mat("Mat_Estanque_Turquesa", PAL["water_cyan"], metallic=0.08, roughness=0.14)
    mat_palm = make_pbr_mat("Mat_Palmera_Oasis", PAL["palm_green"], metallic=0.02, roughness=0.74)
    bm_a, bm_l, bm_w, bm_wt, bm_p = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    detailed = (lod == 0)
    d_segs = 18 if detailed else 10
    add_tapered_box(bm_l, (0, 0, 0.0), 28.0, 28.0, 27.2, 27.2, 0.65)
    for sy in (-12.2, 12.2):
        if sy < 0:
            add_tapered_box(bm_a, (-7.2, sy, 0.65), 10.6, 1.2, 10.4, 1.0, 2.6)
            add_tapered_box(bm_a, (7.2, sy, 0.65), 10.6, 1.2, 10.4, 1.0, 2.6)
            add_box(bm_a, (0.0, sy, 3.2), (4.4, 1.3, 1.1))
        else:
            add_tapered_box(bm_a, (0.0, sy, 0.65), 25.0, 1.2, 24.6, 1.0, 2.6)
    for sx in (-12.2, 12.2):
        add_tapered_box(bm_a, (sx, 0.0, 0.65), 1.2, 25.0, 1.0, 24.6, 2.6)
    add_tapered_box(bm_a, (0.0, 3.0, 0.65), 14.5, 11.5, 13.8, 10.8, 4.4)
    add_dome(bm_a, (0.0, 3.0, 5.05), 4.6, 3.8, segs=d_segs, rings=6 if detailed else 3)
    for dx, dy, dr, dh, base_h in [(-5.6, 4.2, 2.5, 2.1, 4.2), (5.6, 4.2, 2.5, 2.1, 4.2),
                                   (-6.2, -1.8, 2.3, 1.9, 3.5), (6.2, -1.8, 2.3, 1.9, 3.5),
                                   (0.0, 8.2, 2.8, 2.3, 4.6), (-8.5, 7.2, 2.1, 1.7, 3.2), (8.5, 7.2, 2.1, 1.7, 3.2)]:
        add_tapered_box(bm_a, (dx, dy, 0.65), dr * 2.05, dr * 2.05, dr * 1.92, dr * 1.92, base_h - 0.65)
        add_dome(bm_a, (dx, dy, base_h), dr * 0.94, dh, segs=d_segs, rings=5 if detailed else 3)
    for tx, ty, th in [(-5.8, 8.6, 12.0), (5.8, 8.6, 12.0), (-7.8, 1.2, 10.4)]:
        add_tapered_box(bm_a, (tx, ty, 0.65), 3.4, 3.4, 2.6, 2.6, th - 2.45)
        add_box(bm_a, (tx, ty, th - 1.65), (2.95, 2.95, 0.35))
        add_dome(bm_a, (tx, ty, th - 1.48), 1.28, 1.48, segs=12, rings=4)
        for sa in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
            add_box(bm_w, (tx + math.cos(sa) * 1.32, ty + math.sin(sa) * 1.32, th - 2.6), (0.35, 0.35, 0.95), rot_euler=(0, 0, sa))
    for fx in (-3.2, 0.0, 3.2):
        add_box(bm_w, (fx, -2.6, 2.1), (1.35, 0.4, 2.4))
    add_box(bm_l, (0.0, -6.8, 0.72), (9.8, 6.4, 0.35))
    add_box(bm_wt, (0.0, -6.8, 0.86), (8.8, 5.4, 0.14))
    for px, py, ph in [(-5.6, -6.5, 4.8), (5.6, -6.5, 4.6), (-9.4, -7.8, 4.4), (9.4, -7.8, 4.2),
                       (-10.2, 3.2, 5.0), (10.2, 3.2, 4.8), (-10.0, 9.6, 4.5), (10.0, 9.6, 4.7)]:
        _add_mini_palm(bm_w, bm_p, px, py, 0.65, h=ph, detailed=detailed)
    objs = [
        make_mesh_obj(f"CiudadOasis_Adobe_LOD{lod}", bm_a, mat_adobe, 0.16, True),
        make_mesh_obj(f"CiudadOasis_Base_LOD{lod}", bm_l, mat_light, 0.18, False),
        make_mesh_obj(f"CiudadOasis_Madera_LOD{lod}", bm_w, mat_wood, 0.30, False),
        make_mesh_obj(f"CiudadOasis_Agua_LOD{lod}", bm_wt, mat_water, 0.25, False),
        make_mesh_obj(f"CiudadOasis_Palmas_LOD{lod}", bm_p, mat_palm, 0.35, True),
    ]
    return export_glb(objs, os.path.join(OUT_DIR, f"ciudad_oasis_torres_lod{lod}.glb")) if do_export else objs


def build_desert_clouds(lod=0, do_export=True):
    if do_export: clear_scene()
    mat_cumulus = make_pbr_mat("Mat_Nube_Cumulo", PAL["cream"], metallic=0.0, roughness=0.92)
    mat_cirrus = make_pbr_mat("Mat_Nube_Cirro", PAL["adobe_light"], metallic=0.0, roughness=0.94, alpha=0.82)
    mat_stratus = make_pbr_mat("Mat_Nube_Estrato_Polvo", PAL["sunset_gold"], metallic=0.0, roughness=0.95, alpha=0.72)
    sub = 2 if lod == 0 else 1
    bm_cu, bm_ci, bm_st = bmesh.new(), bmesh.new(), bmesh.new()
    puffs = [(-9.0, 0.0, 2.2, 3.2, 2.4, 2.2), (-11.4, 0.3, 1.6, 2.2, 1.8, 1.5), (-6.6, -0.2, 1.7, 2.4, 1.9, 1.6),
             (-8.8, 0.4, 3.6, 2.1, 1.8, 1.7), (-10.2, -0.5, 2.6, 1.8, 1.6, 1.4)] if lod == 0 else [(-9.0, 0.0, 2.2, 3.8, 2.6, 2.4), (-7.0, 0.0, 1.7, 2.4, 2.0, 1.6)]
    for cx, cy, cz, rx, ry, rz in puffs:
        add_ellipsoid(bm_cu, (cx, cy, cz), (rx, ry, rz), subdiv=sub)
    for idx, (ox, oy, oz, sx) in enumerate([(0.0, 0.0, 3.6, 4.6), (1.4, 1.2, 4.0, 3.8), (-1.2, -1.0, 3.4, 3.4)]):
        add_ellipsoid(bm_ci, (ox, oy, oz), (sx, 0.75, 0.24), subdiv=1, rot_euler=(0, 0, 0.15 * idx))
    add_ellipsoid(bm_st, (9.2, 0.0, 1.4), (5.2, 2.6, 0.52), subdiv=sub)
    add_ellipsoid(bm_st, (11.2, 0.8, 1.8), (3.4, 1.9, 0.42), subdiv=1)
    objs = [
        make_mesh_obj(f"Nube_Cumulo_LOD{lod}", bm_cu, mat_cumulus, 0.15, True),
        make_mesh_obj(f"Nube_Cirro_LOD{lod}", bm_ci, mat_cirrus, 0.15, True),
        make_mesh_obj(f"Nube_Estrato_LOD{lod}", bm_st, mat_stratus, 0.15, True),
    ]
    return export_glb(objs, os.path.join(OUT_DIR, f"nubes_calido_arido_lod{lod}.glb")) if do_export else objs


def render_preview_png(out_png):
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.filepath = out_png
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("DesertPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        lin_sky = srgb_to_lin(PAL["water_cyan"])
        bg.inputs["Color"].default_value = (lin_sky[0], lin_sky[1], lin_sky[2], 1.0)
        bg.inputs["Strength"].default_value = 0.85
    bm_g = bmesh.new()
    add_box(bm_g, (0, 0, -0.15), (90, 90, 0.30))
    make_mesh_obj("Studio_Ground", bm_g, make_pbr_mat("Mat_Studio_Arena", PAL["cream"], metallic=0.0, roughness=0.90), 0.1, False)
    for fname, loc, scl, rz in [
        ("cuadrupedo_acorazado_lod0.glb", (-8.5, -5.5, 0.0), (2.2, 2.2, 2.2), 0.75),
        ("ave_rapaz_desierto_lod0.glb",   (-2.2, -5.0, 3.2), (2.4, 2.4, 2.4), 0.55),
        ("cupula_adobe_lod0.glb",         (4.5, -5.0, 0.0),  (1.25, 1.25, 1.25), -0.35),
        ("ciudad_oasis_torres_lod0.glb",  (0.0, 10.5, 0.0),  (0.72, 0.72, 0.72), 0.45),
        ("nubes_calido_arido_lod0.glb",   (0.0, 15.0, 11.5), (0.85, 0.85, 0.85), 0.0),
    ]:
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, fname))
        for r in [o for o in bpy.context.scene.objects if o not in before and o.parent is None]:
            r.location, r.scale, r.rotation_euler = loc, scl, (0, 0, rz)
    sun_d = bpy.data.lights.new("Sun", type="SUN"); sun_d.energy = 4.2; sun_d.color = (1.0, 0.93, 0.80)
    sun_o = bpy.data.objects.new("Sun", sun_d); sun_o.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
    scene.collection.objects.link(sun_o)
    fill_d = bpy.data.lights.new("Fill", type="AREA"); fill_d.energy = 900.0; fill_d.size = 14.0; fill_d.color = (0.82, 0.92, 1.0)
    fill_o = bpy.data.objects.new("Fill", fill_d); fill_o.location = (18, -16, 12); fill_o.rotation_euler = (math.radians(58), 0, math.radians(42))
    scene.collection.objects.link(fill_o)
    cam_d = bpy.data.cameras.new("PreviewCam"); cam_d.lens = 36.0
    cam_o = bpy.data.objects.new("PreviewCam", cam_d); cam_o.location = (0.0, -24.5, 9.8)
    cam_o.rotation_euler = (Vector((0.0, 3.0, 3.6)) - cam_o.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_o); scene.camera = cam_o
    bpy.ops.render.render(write_still=True)


def main():
    report = {}
    for lod in (0, 1):
        p, kb = build_quadruped(lod, True); report[f"cuadrupedo_acorazado_lod{lod}.glb"] = {"polys": p, "kb": kb}
        p, kb = build_raptor(lod, True); report[f"ave_rapaz_desierto_lod{lod}.glb"] = {"polys": p, "kb": kb}
        p, kb = build_adobe_dome(lod, True); report[f"cupula_adobe_lod{lod}.glb"] = {"polys": p, "kb": kb}
        p, kb = build_oasis_city(lod, True); report[f"ciudad_oasis_torres_lod{lod}.glb"] = {"polys": p, "kb": kb}
        p, kb = build_desert_clouds(lod, True); report[f"nubes_calido_arido_lod{lod}.glb"] = {"polys": p, "kb": kb}
    preview_path = os.path.join(OUT_DIR, "preview_lamina1.png")
    render_preview_png(preview_path)
    report["preview_lamina1.png"] = {"kb": round(os.path.getsize(preview_path) / 1024.0, 1)}
    with open(os.path.join(OUT_DIR, "_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print("DONE_LAMINA1:", json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
