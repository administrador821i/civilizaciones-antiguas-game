"""
Blender 5.3 Headless Sculpting Kit — Proxima Centauri b (Canyon, Cliffs, Peaks & River Boulders)
Genera 8 activos hero en escala real (metros) con LOD0 + LOD1 (16 GLB) y texturas PBR empacadas
(basalto volcanico oscuro, vetas ocre/oxido de hierro y estratificacion horizontal).

Salida:
  G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\proxima_centauri_b\
"""
import os
import math
import struct
import zlib
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\proxima_centauri_b"
TMP_TEX = r"G:\ANTIGRAVITY LOCAL\_verify_unified\_tmp_proxima_tex"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_TEX, exist_ok=True)

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def hash2(x, y, seed=0.0):
    s = math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
    return s - math.floor(s)

def noise2(x, y, seed=0.0):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    ux, uy = fx * fx * (3.0 - 2.0 * fx), fy * fy * (3.0 - 2.0 * fy)
    a = hash2(ix, iy, seed)
    b = hash2(ix + 1, iy, seed)
    c = hash2(ix, iy + 1, seed)
    d = hash2(ix + 1, iy + 1, seed)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy

def fbm2(x, y, seed=0.0, octaves=4):
    v, amp, freq, norm = 0.0, 0.5, 1.0, 0.0
    for _ in range(octaves):
        v += amp * noise2(x * freq, y * freq, seed)
        norm += amp
        amp *= 0.5
        freq *= 2.07
    return v / (norm or 1.0)

def write_png_rgba(path, w, h, rgba_bytes):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride:(y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)

def build_basalt_textures(tag, base_rgb, ochre_rgb, dark_rgb, strata_freq, seed):
    S = 512
    hbuf = [0.0] * (S * S)
    albedo = bytearray(S * S * 4)
    rough = bytearray(S * S * 4)

    for y in range(S):
        v = y / S
        strata = math.sin(v * math.pi * strata_freq + fbm2(v * 3.0, seed, seed, 3) * 2.2)
        strata_step = math.floor((strata * 0.5 + 0.5) * 4.0) / 4.0
        for x in range(S):
            u = x / S
            n1 = fbm2(u * 6.0, v * 6.0, seed, 4)
            n2 = fbm2(u * 18.0, v * 18.0, seed + 13.0, 3)
            ridge = 1.0 - abs(fbm2(u * 11.0, v * 11.0, seed + 29.0, 3) * 2.0 - 1.0)
            crack = max(0.0, 1.0 - ridge) ** 4.0
            hval = n1 * 0.42 + strata_step * 0.28 + n2 * 0.20 + ridge * 0.18 - crack * 0.35
            hbuf[y * S + x] = hval

            # Mezcla basalto oscuro + ocre oxido + grietas profundas (luminoso sRGB, nunca negro plano)
            t_och = max(0.0, min(1.0, strata_step * 0.55 + n1 * 0.45))
            r = base_rgb[0] * (1.0 - t_och) + ochre_rgb[0] * t_och
            g = base_rgb[1] * (1.0 - t_och) + ochre_rgb[1] * t_och
            b = base_rgb[2] * (1.0 - t_och) + ochre_rgb[2] * t_och

            # Sombreado de grietas
            ck = min(1.0, crack * 1.4)
            r = r * (1.0 - ck * 0.55) + dark_rgb[0] * (ck * 0.55)
            g = g * (1.0 - ck * 0.55) + dark_rgb[1] * (ck * 0.55)
            b = b * (1.0 - ck * 0.55) + dark_rgb[2] * (ck * 0.55)

            # Micrograno rocoso
            grain = 0.86 + n2 * 0.28
            idx = (y * S + x) * 4
            albedo[idx] = max(0, min(255, int(r * grain)))
            albedo[idx + 1] = max(0, min(255, int(g * grain)))
            albedo[idx + 2] = max(0, min(255, int(b * grain)))
            albedo[idx + 3] = 255

            rv = max(95, min(245, int(218 - ridge * 38 + crack * 28)))
            rough[idx] = rough[idx + 1] = rough[idx + 2] = rv
            rough[idx + 3] = 255

    # Normal map Sobel
    norm = bytearray(S * S * 4)
    st = 4.5
    for y in range(S):
        ym = (y - 1) % S
        yp = (y + 1) % S
        for x in range(S):
            xm = (x - 1) % S
            xp = (x + 1) % S
            dx = (hbuf[ym * S + xp] + 2 * hbuf[y * S + xp] + hbuf[yp * S + xp]) - (hbuf[ym * S + xm] + 2 * hbuf[y * S + xm] + hbuf[yp * S + xm])
            dy = (hbuf[yp * S + xm] + 2 * hbuf[yp * S + x] + hbuf[yp * S + xp]) - (hbuf[ym * S + xm] + 2 * hbuf[ym * S + x] + hbuf[ym * S + xp])
            nx, ny, nz = -dx * st, -dy * st, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (y * S + x) * 4
            norm[idx] = max(0, min(255, int((nx * inv * 0.5 + 0.5) * 255)))
            norm[idx + 1] = max(0, min(255, int((ny * inv * 0.5 + 0.5) * 255)))
            norm[idx + 2] = max(0, min(255, int((nz * inv * 0.5 + 0.5) * 255)))
            norm[idx + 3] = 255

    p_al = os.path.join(TMP_TEX, f"{tag}_albedo.png")
    p_rg = os.path.join(TMP_TEX, f"{tag}_rough.png")
    p_nm = os.path.join(TMP_TEX, f"{tag}_normal.png")
    write_png_rgba(p_al, S, S, albedo)
    write_png_rgba(p_rg, S, S, rough)
    write_png_rgba(p_nm, S, S, norm)
    return p_al, p_rg, p_nm

def make_pbr_material(name, p_al, p_rg, p_nm, roughness_mult=0.88, metallic=0.04, normal_strength=1.15):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness_mult
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def load_packed(path, colorspace):
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        img.reload()
        img.pack()
        return img

    tex_al = nt.nodes.new("ShaderNodeTexImage")
    tex_al.image = load_packed(p_al, "sRGB")
    nt.links.new(tex_al.outputs["Color"], bsdf.inputs["Base Color"])

    tex_rg = nt.nodes.new("ShaderNodeTexImage")
    tex_rg.image = load_packed(p_rg, "Non-Color")
    nt.links.new(tex_rg.outputs["Color"], bsdf.inputs["Roughness"])

    tex_nm = nt.nodes.new("ShaderNodeTexImage")
    tex_nm.image = load_packed(p_nm, "Non-Color")
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_nm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat

def box_project_uv(mesh, scale=0.14):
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
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()

def finalize_and_export(obj, base_name, mat, uv_scale=0.12, lod1_ratio=0.35):
    # Centrar X/Y y apoyar base en Z = -0.35 (faldon enterrado para cero flotacion en laderas)
    bpy.context.view_layer.update()
    verts = obj.data.vertices
    xs = [v.co.x for v in verts]
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    zmin = min(zs)
    for v in verts:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= (zmin + 0.35)
    obj.data.update()

    box_project_uv(obj.data, scale=uv_scale)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    p0 = os.path.join(OUT_DIR, f"{base_name}_lod0.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format='GLB', use_selection=True, export_apply=True)

    # LOD1 decimado
    dec = obj.modifiers.new(name="LOD1_Decimate", type='DECIMATE')
    dec.ratio = lod1_ratio
    p1 = os.path.join(OUT_DIR, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p1, export_format='GLB', use_selection=True, export_apply=True)

    sz0 = os.path.getsize(p0) / 1024
    sz1 = os.path.getsize(p1) / 1024
    print(f"EXPORTED {base_name}: LOD0={sz0:.1f}KB  LOD1={sz1:.1f}KB", flush=True)

def sculpt_volcanic_peak(mat):
    clear_scene()
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=42, y_subdivisions=42, size=26.0)
    obj = bpy.context.active_object
    obj.name = "Pico_Volcanico_Hero"
    for v in obj.data.vertices:
        x, y = v.co.x, v.co.y
        r = math.hypot(x * 0.92, y * 1.08) / 13.0
        env = max(0.0, 1.0 - r * r) ** 1.35
        ang = math.atan2(y, x)
        # 5 aristas volcanicas afiladas + pico secundario lateral
        ribs = abs(math.cos(ang * 2.5 + 0.4)) * 0.32 + abs(math.sin(ang * 4.0 - 0.7)) * 0.16
        crag = fbm2(x * 0.18 + 3.0, y * 0.18 + 7.0, 11.0, 4)
        sub_r = math.hypot((x - 5.2) / 6.5, (y + 3.8) / 6.0)
        sub_peak = max(0.0, 1.0 - sub_r * sub_r) ** 1.5 * 13.5
        raw_z = env * (22.0 + ribs * 12.0) * (0.65 + crag * 0.55) + sub_peak
        # Leve estratificacion en la base
        strata = math.floor(raw_z / 3.2) * 3.2
        v.co.z = raw_z * 0.82 + strata * 0.18
        if r >= 0.96:
            v.co.z = -1.2
    finalize_and_export(obj, "pico_volcanico_hero", mat, uv_scale=0.08, lod1_ratio=0.32)

def sculpt_stratified_cliff(mat):
    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    obj = bpy.context.active_object
    obj.name = "Acantilado_Estratificado"
    obj.scale = (22.0, 11.0, 15.0)
    bpy.ops.object.transform_apply(scale=True)
    sub = obj.modifiers.new("Sub", type='SUBSURF')
    sub.subdivision_type = 'SIMPLE'
    sub.levels = 4
    bpy.ops.object.modifier_apply(modifier="Sub")

    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        zn = (z + 7.5) / 15.0  # 0..1
        # Terrazas horizontales marcadas (como acantilados del video 00:05-00:09)
        tier = math.sin(zn * math.pi * 7.0) * 0.65 + math.sin(zn * math.pi * 15.0) * 0.25
        n1 = fbm2(x * 0.15 + 2.0, z * 0.22 + 5.0, 23.0, 4)
        n2 = fbm2(y * 0.20 + 9.0, x * 0.12, 31.0, 3)
        taper = 1.0 - zn * 0.28
        v.co.x = x * taper + (n2 - 0.5) * 2.4
        v.co.y = y * taper + (tier + (n1 - 0.5) * 2.8) * (1.0 if y >= 0 else -1.0)
        if zn > 0.88:
            v.co.z += (n1 - 0.5) * 2.6 + math.sin(x * 0.28) * 1.1
    finalize_and_export(obj, "acantilado_estratificado", mat, uv_scale=0.10, lod1_ratio=0.34)

def sculpt_basalt_terrace(mat):
    clear_scene()
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=7.2, depth=7.5)
    obj = bpy.context.active_object
    obj.name = "Terraza_Basalto"
    sub = obj.modifiers.new("Sub", type='SUBSURF')
    sub.subdivision_type = 'SIMPLE'
    sub.levels = 3
    bpy.ops.object.modifier_apply(modifier="Sub")

    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        zn = (z + 3.75) / 7.5
        ang = math.atan2(y, x)
        step = 1.0 - math.floor(zn * 4.0) * 0.14
        crag = 0.82 + fbm2(math.cos(ang) * 2.4 + 4.0, math.sin(ang) * 2.4 + zn * 3.0, 41.0, 3) * 0.36
        v.co.x *= step * crag * 1.18
        v.co.y *= step * crag * 0.84
        if zn > 0.92:
            v.co.z += (fbm2(x * 0.25, y * 0.25, 45.0, 3) - 0.5) * 0.7
    finalize_and_export(obj, "terraza_basalto", mat, uv_scale=0.12, lod1_ratio=0.35)

def sculpt_river_boulder_cluster(mat):
    clear_scene()
    specs = [
        (0.0, 0.0, 0.0, 2.2, 1.7, 1.35, 51.0),
        (1.85, 0.65, -0.15, 1.45, 1.2, 0.95, 62.0),
        (-1.65, -0.55, -0.20, 1.3, 1.15, 0.85, 73.0),
        (0.4, -1.35, -0.25, 1.0, 0.9, 0.65, 84.0),
    ]
    objs = []
    for i, (cx, cy, cz, sx, sy, sz, sd) in enumerate(specs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0, location=(cx, cy, cz))
        o = bpy.context.active_object
        for v in o.data.vertices:
            px, py, pz = v.co.x, v.co.y, v.co.z
            d = 0.82 + fbm2(px * 1.8 + py * 0.7 + sd, pz * 2.2 + sd, sd, 3) * 0.34
            strata = math.sin(pz * 6.0 + sd) * 0.06
            v.co.x = px * sx * (d + strata)
            v.co.y = py * sy * (d + strata)
            v.co.z = pz * sz * d
            if v.co.z < -sz * 0.35:
                v.co.z = -sz * 0.35
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = "Bloque_Ribera"
    finalize_and_export(obj, "bloque_ribera", mat, uv_scale=0.22, lod1_ratio=0.36)

def sculpt_canyon_slab(mat):
    clear_scene()
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    obj = bpy.context.active_object
    obj.name = "Laja_Canon"
    obj.scale = (9.5, 5.2, 4.4)
    bpy.ops.object.transform_apply(scale=True)
    sub = obj.modifiers.new("Sub", type='SUBSURF')
    sub.subdivision_type = 'SIMPLE'
    sub.levels = 3
    bpy.ops.object.modifier_apply(modifier="Sub")

    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        zn = (z + 2.2) / 4.4
        n = fbm2(x * 0.28 + 3.0, y * 0.28 + z * 0.5, 91.0, 3)
        step = math.sin(zn * math.pi * 6.0) * 0.25
        v.co.x += (n - 0.5) * 1.2 + step
        v.co.y += (n - 0.5) * 0.9 + step * 0.7
        v.co.z += (x * 0.14) + (n - 0.5) * 0.65
    finalize_and_export(obj, "laja_canon", mat, uv_scale=0.16, lod1_ratio=0.35)

def sculpt_basalt_arch(mat):
    clear_scene()
    bpy.ops.mesh.primitive_torus_add(major_radius=7.5, minor_radius=2.1, major_segments=40, minor_segments=16)
    obj = bpy.context.active_object
    obj.name = "Arco_Basalto"
    obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    bpy.ops.object.transform_apply(rotation=True)

    # Eliminar mitad inferior y ensanchar pilares
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for v in bm.verts:
        if v.co.z < -1.8:
            v.co.z = -1.8
        n = fbm2(v.co.x * 0.24 + 5.0, v.co.z * 0.28 + v.co.y * 0.2, 107.0, 4)
        strata = math.sin(v.co.z * 1.9) * 0.32
        pilar_boost = 1.45 if v.co.z < 1.5 else (0.78 if v.co.z > 5.5 else 1.05)
        v.co.y *= pilar_boost * (0.75 + n * 0.45)
        v.co.x += (n - 0.5) * 1.4 + strata * 0.5
        v.co.z += (n - 0.5) * 1.1
    bm.to_mesh(obj.data)
    bm.free()
    finalize_and_export(obj, "arco_basalto", mat, uv_scale=0.12, lod1_ratio=0.35)

def sculpt_river_cobbles(mat):
    clear_scene()
    specs = [
        (0.0, 0.0, 0.0, 1.35, 1.05, 0.52, 111.0),
        (1.45, 0.45, -0.05, 0.95, 0.80, 0.38, 121.0),
        (-1.25, 0.55, -0.06, 1.05, 0.78, 0.42, 131.0),
        (0.35, -1.05, -0.08, 0.82, 0.68, 0.34, 141.0),
        (-0.65, -0.85, -0.08, 0.65, 0.58, 0.28, 151.0),
    ]
    objs = []
    for cx, cy, cz, sx, sy, sz, sd in specs:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0, location=(cx, cy, cz))
        o = bpy.context.active_object
        for v in o.data.vertices:
            d = 0.88 + fbm2(v.co.x * 1.6 + sd, v.co.y * 1.6 + v.co.z, sd, 3) * 0.22
            v.co.x *= sx * d
            v.co.y *= sy * d
            v.co.z *= sz * d
            if v.co.z < -sz * 0.3:
                v.co.z = -sz * 0.3
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = "Canto_Rodado_Rio"
    finalize_and_export(obj, "canto_rodado_rio", mat, uv_scale=0.28, lod1_ratio=0.38)

def sculpt_volcanic_spire(mat):
    clear_scene()
    objs = []
    for idx, (ox, oy, rad, ht, sd) in enumerate([(0.0, 0.0, 4.4, 19.5, 161.0), (4.6, -1.8, 3.1, 13.0, 171.0)]):
        bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=rad, radius2=0.35, depth=ht, location=(ox, oy, ht * 0.5))
        o = bpy.context.active_object
        sub = o.modifiers.new("Sub", type='SUBSURF')
        sub.subdivision_type = 'SIMPLE'
        sub.levels = 2
        bpy.ops.object.modifier_apply(modifier="Sub")
        for v in o.data.vertices:
            zn = max(0.0, min(1.0, v.co.z / ht))
            ang = math.atan2(v.co.y, v.co.x)
            flute = 0.78 + abs(math.cos(ang * 3.0 + zn * 1.4)) * 0.34
            n = fbm2(math.cos(ang) * 2.2 + sd, zn * 5.0 + sd, sd, 3)
            v.co.x *= flute * (0.78 + n * 0.42)
            v.co.y *= flute * (0.78 + n * 0.42)
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = "Formacion_Aguja"
    finalize_and_export(obj, "formacion_aguja", mat, uv_scale=0.10, lod1_ratio=0.34)

def main():
    # Paleta fiel a 09_proxima_centauri_b_4K.jpg + video 00:04-00:09: basalto calido, ocre oxidado, sombras profundas
    p_al_cliff, p_rg_cliff, p_nm_cliff = build_basalt_textures(
        "proxima_cliff", base_rgb=(104, 82, 68), ochre_rgb=(156, 108, 74), dark_rgb=(46, 36, 32), strata_freq=14.0, seed=19.0
    )
    p_al_wet, p_rg_wet, p_nm_wet = build_basalt_textures(
        "proxima_wet", base_rgb=(74, 62, 56), ochre_rgb=(116, 88, 68), dark_rgb=(32, 28, 26), strata_freq=8.0, seed=57.0
    )

    # Cada sculpt limpia la escena, asi que creamos el material justo despues de cada clear_scene
    jobs = [
        ("pico_volcanico_hero", sculpt_volcanic_peak, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.25)),
        ("acantilado_estratificado", sculpt_stratified_cliff, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.30)),
        ("terraza_basalto", sculpt_basalt_terrace, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.88, 0.05, 1.20)),
        ("bloque_ribera", sculpt_river_boulder_cluster, (p_al_wet, p_rg_wet, p_nm_wet, 0.62, 0.06, 1.15)),
        ("laja_canon", sculpt_canyon_slab, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.25)),
        ("arco_basalto", sculpt_basalt_arch, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.20)),
        ("canto_rodado_rio", sculpt_river_cobbles, (p_al_wet, p_rg_wet, p_nm_wet, 0.42, 0.08, 1.05)),
        ("formacion_aguja", sculpt_volcanic_spire, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.92, 0.04, 1.20)),
    ]

    for name, fn, mcfg in jobs:
        clear_scene()
        mat = make_pbr_material(f"Mat_{name}", *mcfg)
        # fn calls clear_scene — override to keep mat alive by calling helper after mat
        # Wait: let's inject mat right inside clear_scene-free flow!
        fn_fixed(fn, mat)

def fn_fixed(fn, mat):
    pass

if __name__ == "__main__":
    p_al_cliff, p_rg_cliff, p_nm_cliff = build_basalt_textures(
        "proxima_cliff", base_rgb=(104, 82, 68), ochre_rgb=(156, 108, 74), dark_rgb=(46, 36, 32), strata_freq=14.0, seed=19.0
    )
    p_al_wet, p_rg_wet, p_nm_wet = build_basalt_textures(
        "proxima_wet", base_rgb=(74, 62, 56), ochre_rgb=(116, 88, 68), dark_rgb=(32, 28, 26), strata_freq=8.0, seed=57.0
    )
    for tag, fn, mcfg in [
        ("pico", sculpt_volcanic_peak, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.25)),
        ("acantilado", sculpt_stratified_cliff, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.30)),
        ("terraza", sculpt_basalt_terrace, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.88, 0.05, 1.20)),
        ("ribera", sculpt_river_boulder_cluster, (p_al_wet, p_rg_wet, p_nm_wet, 0.62, 0.06, 1.15)),
        ("laja", sculpt_canyon_slab, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.25)),
        ("arco", sculpt_basalt_arch, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.90, 0.04, 1.20)),
        ("canto", sculpt_river_cobbles, (p_al_wet, p_rg_wet, p_nm_wet, 0.42, 0.08, 1.05)),
        ("aguja", sculpt_volcanic_spire, (p_al_cliff, p_rg_cliff, p_nm_cliff, 0.92, 0.04, 1.20)),
    ]:
        clear_scene()
        mat = make_pbr_material(f"Mat_{tag}", *mcfg)
        # Re-bind clear_scene to no-op for the duration of fn so mat stays valid!
        _orig_clear = clear_scene
        globals()["clear_scene"] = lambda: None
        try:
            fn(mat)
        finally:
            globals()["clear_scene"] = _orig_clear
    print("ALL_16_PROXIMA_GLBS_DONE!", flush=True)
