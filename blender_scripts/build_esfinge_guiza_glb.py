import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, noise

# ==============================================================================
# GREAT SPHINX OF GIZA — SCULPTED REALISTIC GLB GENERATOR (LOD0 + LOD1)
# Orientation in Blender:
#   +X = Front (East, facing sunrise)
#   +Y = Left side, -Y = Right side
#   +Z = Up
# Scale: ~22m long (including paws & tail), ~6.8m wide, ~8.4m tall at head.
# Semi-buried in desert sand drifts at base (Z=0 is ground plane).
# Zero paid addons, pure Blender 5.3 + procedural 2K PBR limestone/sand textures.
# ==============================================================================

OUT_DIR = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\egipto"
os.makedirs(OUT_DIR, exist_ok=True)
LOD0_PATH = os.path.join(OUT_DIR, "esfinge_guiza_lod0.glb")
LOD1_PATH = os.path.join(OUT_DIR, "esfinge_guiza_lod1.glb")
BLEND_PATH = os.path.join(OUT_DIR, "esfinge_guiza.blend")

# Clear default scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ==============================================================================
# 1. GENERATE 2K PBR TEXTURES (STRATIFIED ERODED GIZA LIMESTONE + NEMES + SAND)
# ==============================================================================
def build_limestone_textures():
    """Creates packed 1024x1024 Albedo, Normal (tangent-space), and Roughness
    images for weathered stratified Giza limestone with horizontal geological
    layers, pitting, and sand accumulation."""
    W, H = 1024, 1024
    col_img = bpy.data.images.new("Giza_Limestone_Albedo", width=W, height=H, alpha=False)
    nrm_img = bpy.data.images.new("Giza_Limestone_Normal", width=W, height=H, alpha=False)
    rgh_img = bpy.data.images.new("Giza_Limestone_Roughness", width=W, height=H, alpha=False)

    col_img.colorspace_settings.name = 'sRGB'
    nrm_img.colorspace_settings.name = 'Non-Color'
    rgh_img.colorspace_settings.name = 'Non-Color'

    # Precompute height field for horizontal geological strata + wind erosion
    heights = [0.0] * (W * H)
    albedo = [0.0] * (W * H * 4)
    rough = [0.0] * (W * H * 4)

    for y in range(H):
        v = y / float(H)
        # Horizontal sedimentary strata bands (characteristic of Giza Mokattam limestone)
        strata_major = math.sin(v * math.pi * 26.0) * 0.35 + math.sin(v * math.pi * 62.0 + 1.1) * 0.20
        strata_seam = max(0.0, math.sin(v * math.pi * 14.0 + 0.4)) ** 5.0
        for x in range(W):
            u = x / float(W)
            # Tileable-ish multi-octave noise
            p1 = Vector((math.cos(u * 6.28318) * 1.8, math.sin(u * 6.28318) * 1.8, v * 11.0))
            p2 = Vector((math.cos(u * 6.28318) * 5.2 + 7.1, math.sin(u * 6.28318) * 5.2 + 3.4, v * 28.0))
            p3 = Vector((math.cos(u * 6.28318) * 14.0 - 4.2, math.sin(u * 6.28318) * 14.0 + 9.1, v * 64.0))

            n1 = noise.noise(p1)  # ~[-0.7, 0.7]
            n2 = noise.noise(p2)
            n3 = noise.noise(p3)

            # Soft eroded horizontal channels (wind-scoured softer rock beds)
            warp_v = v + n1 * 0.018 + n2 * 0.006
            band = math.sin(warp_v * math.pi * 28.0) * 0.5 + 0.5
            fine_band = math.sin(warp_v * math.pi * 88.0 + n1 * 3.0) * 0.5 + 0.5
            # Deep wind-carved undercut fissures along bedding planes
            fissure = max(0.0, 0.24 - abs(math.sin(warp_v * math.pi * 12.0 + n1 * 0.6))) / 0.24
            fissure = (fissure ** 2.4) * (0.55 + 0.45 * max(0.0, n2 + 0.3))

            # Micro-pitting
            pit = max(0.0, -n3 - 0.18) * 1.4

            h_val = 0.55 + strata_major * 0.12 + (band - 0.5) * 0.22 + (fine_band - 0.5) * 0.08 + n1 * 0.14 + n2 * 0.08 - fissure * 0.42 - pit * 0.22 - strata_seam * 0.10
            idx = y * W + x
            heights[idx] = h_val

            # Authentic sun-bleached Giza Mokattam limestone palette (bright enough for ACESFilmic + sunset):
            # Highlights: (0.94, 0.85, 0.67), Midtones: (0.82, 0.72, 0.55), Eroded crevices: (0.54, 0.45, 0.32)
            t = max(0.0, min(1.0, h_val))
            r = 0.66 + 0.28 * t + (band - 0.5) * 0.06 - fissure * 0.16 + n2 * 0.03
            g = 0.57 + 0.27 * t + (band - 0.5) * 0.05 - fissure * 0.14 + n2 * 0.025
            b = 0.41 + 0.24 * t + (band - 0.5) * 0.04 - fissure * 0.11 + n2 * 0.02

            # Subtle sandy dust settling on lower bands
            if v < 0.25:
                sand_mix = (1.0 - v / 0.25) * 0.60
                r = r * (1.0 - sand_mix) + 0.88 * sand_mix
                g = g * (1.0 - sand_mix) + 0.77 * sand_mix
                b = b * (1.0 - sand_mix) + 0.57 * sand_mix

            p4 = idx * 4
            albedo[p4] = max(0.0, min(1.0, r))
            albedo[p4 + 1] = max(0.0, min(1.0, g))
            albedo[p4 + 2] = max(0.0, min(1.0, b))
            albedo[p4 + 3] = 1.0

            rv = max(0.55, min(0.98, 0.82 + fissure * 0.14 - (t - 0.5) * 0.12 + n3 * 0.06))
            rough[p4] = rv
            rough[p4 + 1] = rv
            rough[p4 + 2] = rv
            rough[p4 + 3] = 1.0

    # Sobel normal map from height field
    normals = [0.0] * (W * H * 4)
    strength = 4.2
    for y in range(H):
        ym = (y - 1) % H
        yp = (y + 1) % H
        for x in range(W):
            xm = (x - 1) % W
            xp = (x + 1) % W
            dx = (heights[y * W + xp] - heights[y * W + xm]) * strength
            dy = (heights[yp * W + x] - heights[ym * W + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            p4 = (y * W + x) * 4
            normals[p4] = nx * inv * 0.5 + 0.5
            normals[p4 + 1] = ny * inv * 0.5 + 0.5
            normals[p4 + 2] = nz * inv * 0.5 + 0.5
            normals[p4 + 3] = 1.0

    col_img.pixels.foreach_set(albedo)
    nrm_img.pixels.foreach_set(normals)
    rgh_img.pixels.foreach_set(rough)
    for img in (col_img, nrm_img, rgh_img):
        img.pack()
    return col_img, nrm_img, rgh_img


def build_nemes_textures(base_nrm, base_rgh):
    """Weathered limestone with faded carved Nemes stripes (horizontal ribs + faint
    ochre/lapis weathering traces, never flat plastic)."""
    W, H = 512, 512
    col_img = bpy.data.images.new("Giza_Nemes_Albedo", width=W, height=H, alpha=False)
    col_img.colorspace_settings.name = 'sRGB'
    pixels = [0.0] * (W * H * 4)
    for y in range(H):
        v = y / float(H)
        # Carved Nemes stripes (alternating raised pale limestone ribs & recessed weathered dark-ochre grooves)
        stripe = math.sin(v * math.pi * 34.0)
        is_groove = stripe < 0.0
        for x in range(W):
            u = x / float(W)
            n1 = noise.noise(Vector((u * 9.0, v * 9.0, 1.7)))
            n2 = noise.noise(Vector((u * 26.0, v * 26.0, 4.3)))
            wear = max(0.0, min(1.0, 0.55 + n1 * 0.45))
            if is_groove:
                # Recessed weathered groove (warm sandstone contrast so stripes read clearly)
                r = 0.60 + n2 * 0.04 + wear * 0.07
                g = 0.50 + n2 * 0.035 + wear * 0.06
                b = 0.36 + n2 * 0.025 + wear * 0.04
            else:
                # Raised sun-baked pale limestone rib
                r = 0.91 + n2 * 0.03 - (1.0 - wear) * 0.07
                g = 0.82 + n2 * 0.025 - (1.0 - wear) * 0.06
                b = 0.64 + n2 * 0.02 - (1.0 - wear) * 0.04
            p4 = (y * W + x) * 4
            pixels[p4] = max(0.0, min(1.0, r))
            pixels[p4 + 1] = max(0.0, min(1.0, g))
            pixels[p4 + 2] = max(0.0, min(1.0, b))
            pixels[p4 + 3] = 1.0
    col_img.pixels.foreach_set(pixels)
    col_img.pack()
    return col_img


def build_sand_textures():
    """Desert sand drift texture with wind ripples for the semi-buried base."""
    W, H = 512, 512
    col_img = bpy.data.images.new("Giza_Sand_Albedo", width=W, height=H, alpha=False)
    col_img.colorspace_settings.name = 'sRGB'
    pixels = [0.0] * (W * H * 4)
    for y in range(H):
        v = y / float(H)
        for x in range(W):
            u = x / float(W)
            n1 = noise.noise(Vector((u * 8.0, v * 8.0, 2.2)))
            ripple = math.sin((u * 22.0 + v * 6.0 + n1 * 1.4) * math.pi) * 0.5 + 0.5
            grain = noise.noise(Vector((u * 48.0, v * 48.0, 8.1)))
            r = 0.88 + ripple * 0.06 + grain * 0.025
            g = 0.77 + ripple * 0.05 + grain * 0.02
            b = 0.57 + ripple * 0.04 + grain * 0.015
            p4 = (y * W + x) * 4
            pixels[p4] = max(0.0, min(1.0, r))
            pixels[p4 + 1] = max(0.0, min(1.0, g))
            pixels[p4 + 2] = max(0.0, min(1.0, b))
            pixels[p4 + 3] = 1.0
    col_img.pixels.foreach_set(pixels)
    col_img.pack()
    return col_img


def make_pbr_mat(name, col_img, nrm_img=None, rgh_img=None, normal_str=1.0, roughness_fallback=0.88):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tex_c = nt.nodes.new('ShaderNodeTexImage')
    tex_c.image = col_img
    nt.links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])

    if rgh_img is not None:
        tex_r = nt.nodes.new('ShaderNodeTexImage')
        tex_r.image = rgh_img
        nt.links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])
    else:
        bsdf.inputs['Roughness'].default_value = roughness_fallback

    if nrm_img is not None:
        tex_n = nt.nodes.new('ShaderNodeTexImage')
        tex_n.image = nrm_img
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = normal_str
        nt.links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


# ==============================================================================
# 2. ORGANIC SCULPTING HELPERS (ZERO BOXES — LOFTED ANATOMICAL MESHES + EROSION)
# ==============================================================================
def add_lofted_mesh(bm, rings, cap_start=True, cap_end=True):
    """Connects a list of vertex-rings (each a list of Vector) into a smooth quad skin."""
    ring_verts = []
    for ring in rings:
        ring_verts.append([bm.verts.new(p) for p in ring])
    n_rings = len(ring_verts)
    n_seg = len(ring_verts[0])
    for i in range(n_rings - 1):
        r0 = ring_verts[i]
        r1 = ring_verts[i + 1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            except ValueError:
                pass
    if cap_start and len(ring_verts[0]) >= 3:
        center = sum((v.co for v in ring_verts[0]), Vector()) / len(ring_verts[0])
        cv = bm.verts.new(center)
        r0 = ring_verts[0]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                bm.faces.new((cv, r0[jn], r0[j]))
            except ValueError:
                pass
    if cap_end and len(ring_verts[-1]) >= 3:
        center = sum((v.co for v in ring_verts[-1]), Vector()) / len(ring_verts[-1])
        cv = bm.verts.new(center)
        rl = ring_verts[-1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                bm.faces.new((cv, rl[j], rl[jn]))
            except ValueError:
                pass


def apply_strata_erosion(bm, amp=0.14, freq=1.0, protect_fn=None):
    """Sculpts realistic horizontal limestone stratification + wind erosion directly
    into vertex positions so silhouettes are genuinely weathered rock, not smooth."""
    for v in bm.verts:
        p = v.co
        if protect_fn and protect_fn(p):
            w = 0.25
        else:
            w = 1.0
        # Horizontal geological bedding planes (Z-driven!)
        strata = math.sin(p.z * 3.8 + noise.noise(p * 0.35) * 1.4) * 0.55
        strata2 = math.sin(p.z * 9.5 + noise.noise(p * 0.7) * 1.2) * 0.25
        # Wind-scoured deeper erosion near mid-lower body (softer Member II limestone)
        soft_zone = math.exp(-((p.z - 2.3) ** 2) / 2.6) * 0.45
        n_surf = noise.noise(p * (0.55 * freq) + Vector((3.1, 1.7, 0.9)))
        n_fine = noise.noise(p * (1.8 * freq) + Vector((-2.3, 4.1, 2.7))) * 0.35

        disp = (strata * 0.45 + strata2 * 0.22 + n_surf * 0.55 + n_fine - soft_zone) * amp * w
        # Displace primarily outward horizontally (XY) with slight Z undulation
        radial = Vector((p.x, p.y, 0.0))
        if radial.length > 0.001:
            rdir = radial.normalized()
            v.co.x += rdir.x * disp
            v.co.y += rdir.y * disp
        v.co.z += (n_surf * 0.35 + n_fine * 0.2) * amp * w


def assign_triplanar_uvs(mesh, scale=0.18):
    """Generates clean box-projected UVs aligned horizontally so limestone strata
    run naturally parallel to the horizon across the entire sculpture."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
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


def finalize_mesh_obj(name, bm, mat, uv_scale=0.16):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    assign_triplanar_uvs(mesh, scale=uv_scale)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj


# ==============================================================================
# 3. SCULPT THE GREAT SPHINX OF GIZA (ANATOMICAL RECUMBENT LION + HUMAN HEAD)
# ==============================================================================
def build_sphinx_body(mat_limestone):
    bm = bmesh.new()
    # --- A) RECUMBENT LION TORSO (from X = -8.2 rear haunches to X = +5.2 chest) ---
    # Profile stations: (x, half_width_y, z_bottom, z_top, arch_flatness)
    torso_stations = [
        (-8.4, 1.35, 0.0, 1.65),
        (-7.6, 2.35, -0.1, 3.15),   # Rounded rump
        (-6.2, 2.95, -0.1, 3.85),   # Muscular haunches peak
        (-4.5, 2.75, -0.1, 3.70),   # Lower back dip
        (-2.4, 2.45, -0.1, 3.45),   # Waist/mid-spine (natural lion dip)
        (-0.2, 2.55, -0.1, 3.65),   # Ribcage broadening
        (1.8,  2.85, -0.1, 4.15),   # Broad lion shoulders
        (3.4,  2.95, -0.1, 4.45),   # Upper chest / shoulder crest
        (4.6,  2.55, -0.1, 4.05),   # Front chest rounding
        (5.4,  1.85, 0.0, 2.85),    # Lower sternum above paws
        (5.9,  1.05, 0.1, 1.55),    # Chest tip
    ]
    n_seg = 28
    rings = []
    for x, wy, zb, zt in torso_stations:
        ring = []
        zc = 0.5 * (zb + zt)
        hz = 0.5 * (zt - zb)
        for j in range(n_seg):
            ang = (j / float(n_seg)) * math.pi * 2.0
            cy = math.cos(ang)
            sz = math.sin(ang)
            # Flatten bottom slightly where lion rests on bedrock; round upper back
            if sz < -0.2:
                z_local = zb + (sz + 1.0) * 0.25 * hz
                y_local = cy * wy * 1.05
            else:
                # Slight muscular ridge on flanks
                flank = 1.0 + 0.06 * math.cos(ang * 2.0)
                y_local = cy * wy * flank
                z_local = zc + sz * hz
            ring.append(Vector((x, y_local, z_local)))
        rings.append(ring)
    add_lofted_mesh(bm, rings, cap_start=True, cap_end=True)

    # --- B) TWO LONG EXTENDED LION FOREPAWS (+X, Y = ±2.05, reaching X = +12.6) ---
    for side in (-1.0, 1.0):
        paw_stations = [
            (2.8,  side * 2.35, 1.05, 0.0, 2.45),  # Shoulder join
            (4.6,  side * 2.15, 0.95, 0.0, 1.95),  # Upper foreleg
            (6.4,  side * 2.02, 0.86, 0.0, 1.48),  # Forearm
            (8.4,  side * 1.98, 0.82, 0.0, 1.32),  # Mid paw
            (10.4, side * 1.98, 0.84, 0.0, 1.24),  # Wrist
            (11.6, side * 2.00, 0.96, 0.0, 1.18),  # Knuckles widening
            (12.5, side * 2.00, 0.88, 0.0, 0.88),  # Paw front toes
            (12.9, side * 2.00, 0.55, 0.0, 0.42),  # Claw tips
        ]
        p_rings = []
        p_seg = 20
        for px, py, ry, zb, zt in paw_stations:
            ring = []
            zc = 0.5 * (zb + zt)
            hz = 0.5 * (zt - zb)
            for j in range(p_seg):
                ang = (j / float(p_seg)) * math.pi * 2.0
                cy = math.cos(ang)
                sz = math.sin(ang)
                if sz < -0.15:
                    zl = zb + (sz + 1.0) * 0.18 * hz
                    yl = py + cy * ry * 1.04
                else:
                    # Subtle toe ridges near paw front (px > 11.2)
                    toe_bump = 0.0
                    if px > 11.0 and sz > 0.0:
                        toe_bump = 0.07 * math.sin(cy * math.pi * 3.5)
                    yl = py + cy * ry
                    zl = zc + sz * hz + toe_bump
                ring.append(Vector((px, yl, zl)))
            p_rings.append(ring)
        add_lofted_mesh(bm, p_rings, cap_start=True, cap_end=True)

    # --- C) FOLDED HIND LEGS & HAUNCH MUSCLES (along flanks X = -7.6 .. -2.6) ---
    for side in (-1.0, 1.0):
        hind_stations = [
            (-7.6, side * 2.35, 0.72, 0.0, 2.35),
            (-6.2, side * 2.88, 0.88, 0.0, 2.75),
            (-4.6, side * 2.95, 0.82, 0.0, 1.95),
            (-3.0, side * 2.78, 0.68, 0.0, 1.35),
            (-1.8, side * 2.55, 0.55, 0.0, 0.95),
        ]
        h_rings = []
        for hx, hy, ry, zb, zt in hind_stations:
            ring = []
            zc = 0.5 * (zb + zt)
            hz = 0.5 * (zt - zb)
            for j in range(16):
                ang = (j / 16.0) * math.pi * 2.0
                yl = hy + math.cos(ang) * ry
                zl = max(0.0, zc + math.sin(ang) * hz)
                ring.append(Vector((hx, yl, zl)))
            h_rings.append(ring)
        add_lofted_mesh(bm, h_rings, cap_start=True, cap_end=True)

    # --- D) CURVED LION TAIL WRAPPING AROUND RIGHT HAUNCH (Y < 0) ---
    tail_pts = [
        Vector((-8.1, -0.35, 1.95)),
        Vector((-8.5, -1.65, 1.45)),
        Vector((-7.8, -2.95, 1.05)),
        Vector((-6.3, -3.45, 0.85)),
        Vector((-4.6, -3.42, 0.82)),
        Vector((-3.4, -3.15, 0.92)),
    ]
    tail_rings = []
    for ti, tp in enumerate(tail_pts):
        tr = 0.36 - ti * 0.025 if ti < len(tail_pts) - 1 else 0.42  # tufted tip
        ring = []
        tang = (tail_pts[min(ti + 1, len(tail_pts) - 1)] - tail_pts[max(ti - 1, 0)]).normalized()
        up = Vector((0, 0, 1))
        side_v = tang.cross(up).normalized()
        up_v = side_v.cross(tang).normalized()
        for j in range(12):
            ang = (j / 12.0) * math.pi * 2.0
            ring.append(tp + side_v * (math.cos(ang) * tr) + up_v * (math.sin(ang) * tr * 0.85))
        tail_rings.append(ring)
    add_lofted_mesh(bm, tail_rings, cap_start=True, cap_end=True)

    # --- E) MUSCULAR NECK SUPPORTING THE HEAD (X = 3.2..4.8, Z = 3.6..5.4) ---
    neck_stations = [
        (3.4, 3.6, 1.55, 1.45),
        (3.7, 4.4, 1.32, 1.25),
        (3.9, 5.2, 1.18, 1.12),
    ]
    n_rings = []
    for nx, nz, rx, ry in neck_stations:
        ring = []
        for j in range(20):
            ang = (j / 20.0) * math.pi * 2.0
            ring.append(Vector((nx + math.cos(ang) * rx, math.sin(ang) * ry, nz)))
        n_rings.append(ring)
    add_lofted_mesh(bm, n_rings, cap_start=True, cap_end=True)

    # Apply realistic horizontal Giza limestone erosion to body
    apply_strata_erosion(bm, amp=0.16, freq=0.95)
    return finalize_mesh_obj("Esfinge_Cuerpo_Leon", bm, mat_limestone, uv_scale=0.15)


def build_sphinx_head_and_face(mat_limestone):
    """Sculpts the weathered human head of the Great Sphinx WITHOUT a nose:
    brow ridge, recessed eyes, prominent cheekbones, chipped nose bridge, full lips, chin."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=44, v_segments=32, radius=1.0)

    # Head center at (4.55, 0.0, 6.22), facing +X (prominent weathered face emerging from Nemes)
    cx, cy, cz = 4.55, 0.0, 6.22
    for v in bm.verts:
        nx, ny, nz = v.co.x, v.co.y, v.co.z
        # Base anatomical cranium/face proportions
        x = nx * 1.42
        y = ny * 1.22
        z = nz * 1.52

        # Taper jaw & chin downward
        if nz < 0.0:
            jaw_taper = 1.0 - 0.36 * (-nz) ** 1.3
            y *= jaw_taper
            x *= (1.0 - 0.14 * (-nz))

        # Sculpt facial features on front (+X) side
        if nx > 0.15:
            front = (nx - 0.15) / 0.85
            ay = abs(ny)

            # Brow ridge (nz ~ 0.28..0.42)
            brow = math.exp(-((nz - 0.34) ** 2) / 0.008) * math.exp(-(ay ** 2) / 0.32)
            x += brow * 0.19 * front

            # Recessed almond eye sockets (nz ~ 0.14..0.24, |ny| ~ 0.24..0.46)
            eye = math.exp(-((nz - 0.18) ** 2) / 0.0045) * math.exp(-((ay - 0.34) ** 2) / 0.018)
            x -= eye * 0.17 * front
            # Subtle eyeball bulge inside socket
            eyeball = math.exp(-((nz - 0.18) ** 2) / 0.0018) * math.exp(-((ay - 0.33) ** 2) / 0.007)
            x += eyeball * 0.07 * front

            # Prominent Egyptian cheekbones (nz ~ -0.04..0.10, |ny| ~ 0.38..0.64)
            cheek = math.exp(-((nz - 0.02) ** 2) / 0.016) * math.exp(-((ay - 0.48) ** 2) / 0.04)
            x += cheek * 0.16 * front
            y += (1.0 if ny >= 0 else -1.0) * cheek * 0.09

            # ERODED / MISSING NOSE: flat chipped triangular scar where the nose used to be
            # Upper bridge remnant (nz ~ 0.12..0.24) then sheared/indented flat (nz ~ -0.14..0.12)
            nose_col = math.exp(-(ay ** 2) / 0.016)
            bridge_remnant = math.exp(-((nz - 0.18) ** 2) / 0.005) * nose_col
            x += bridge_remnant * 0.11 * front
            missing_nose = math.exp(-((nz - (-0.01)) ** 2) / 0.014) * nose_col
            x -= missing_nose * 0.14 * front  # Chipped flat/slightly concave scar!

            # Full weathered Egyptian lips (nz ~ -0.26..-0.38)
            lip_upper = math.exp(-((nz + 0.27) ** 2) / 0.0022) * math.exp(-(ay ** 2) / 0.055)
            lip_groove = math.exp(-((nz + 0.32) ** 2) / 0.0010) * math.exp(-(ay ** 2) / 0.050)
            lip_lower = math.exp(-((nz + 0.37) ** 2) / 0.0025) * math.exp(-(ay ** 2) / 0.045)
            x += (lip_upper * 0.13 - lip_groove * 0.08 + lip_lower * 0.11) * front

            # Strong royal chin (nz ~ -0.58..-0.74)
            chin = math.exp(-((nz + 0.64) ** 2) / 0.014) * math.exp(-(ay ** 2) / 0.06)
            x += chin * 0.12 * front

        # Natural limestone weathering & fine strata on face (subtle so facial features read crisply!)
        world_p = Vector((cx + x, cy + y, cz + z))
        face_strata = math.sin(world_p.z * 5.2 + noise.noise(world_p * 0.6) * 0.8) * 0.028
        face_erosion = noise.noise(world_p * 1.4 + Vector((1.3, -0.7, 2.4))) * 0.042
        v.co = Vector((cx + x + face_strata + face_erosion, cy + y + face_erosion * 0.7, cz + z + face_erosion * 0.5))

    return finalize_mesh_obj("Esfinge_Cabeza_Rostro", bm, mat_limestone, uv_scale=0.35)


def build_sphinx_nemes(mat_nemes, mat_limestone):
    """Sculpts the iconic flared striped Nemes headdress wrapping behind the head,
    flaring wide at the sides, and draping down in two pleated lappets onto the chest."""
    bm = bmesh.new()

    # --- A) MAIN FLARED NEMES HOOD (sculpted authentic Giza silhouette: tapered back, wide triangular wings, flat royal crown) ---
    z_levels = [
        (4.15, 2.95, 3.85, 2.05, 0.35),  # Lower flares resting on shoulders
        (4.85, 2.75, 4.05, 2.48, 0.30),  # Wide flared wings lower
        (5.65, 2.62, 4.25, 2.85, 0.25),  # Widest iconic cobra-hood flare!
        (6.40, 2.68, 4.42, 2.72, 0.22),  # Upper temple flare
        (7.05, 2.85, 4.55, 2.15, 0.20),  # Forehead band transition
        (7.55, 3.15, 4.58, 1.48, 0.18),  # Flat royal crown top of Nemes
        (7.92, 3.55, 4.45, 0.65, 0.15),  # Top crown cap
    ]
    n_seg = 30
    rings = []
    for zl, x_back, x_front, wy, _ in z_levels:
        ring = []
        xc = 0.5 * (x_back + x_front)
        rx = 0.5 * (x_front - x_back)
        for j in range(n_seg):
            # Parameterize U-shaped / arched hood open at front face for lower levels
            ang = (j / float(n_seg)) * math.pi * 2.0
            ca = math.cos(ang)
            sa = math.sin(ang)
            px = xc + ca * rx
            py = sa * wy

            # Push front center slightly inward on face opening (zl < 7.2) so face emerges cleanly
            if ca > 0.35 and zl < 7.15:
                face_cut = (ca - 0.35) / 0.65
                px = min(px, 4.45 + 0.45 * (1.0 - face_cut))

            # Horizontal carved Nemes stripe ribs directly in geometry!
            rib = math.sin(zl * 16.0) * 0.035
            erode = noise.noise(Vector((px, py, zl)) * 0.85) * 0.075
            ring.append(Vector((px + rib * ca + erode, py + rib * sa + erode * 0.8, zl)))
        rings.append(ring)
    add_lofted_mesh(bm, rings, cap_start=True, cap_end=True)

    # --- B) TWO DRAPED FRONT LAPPETS (falling over the chest on left/right of neck) ---
    for side in (-1.0, 1.0):
        lappet_levels = [
            (3.45, 4.85, side * 1.38, 0.58, 0.42),
            (4.15, 4.72, side * 1.48, 0.62, 0.48),
            (4.90, 4.62, side * 1.58, 0.68, 0.52),
            (5.65, 4.55, side * 1.65, 0.72, 0.55),
        ]
        l_rings = []
        for lz, lx, ly, rx, ry in lappet_levels:
            ring = []
            for j in range(16):
                ang = (j / 16.0) * math.pi * 2.0
                rib = math.sin(lz * 16.0) * 0.028
                ring.append(Vector((lx + math.cos(ang) * (rx + rib), ly + math.sin(ang) * (ry + rib), lz)))
            l_rings.append(ring)
        add_lofted_mesh(bm, l_rings, cap_start=True, cap_end=True)

    # --- C) WORN URAEUS (COBRA REMNANT) ON FOREHEAD BROW BAND ---
    bmesh.ops.create_uvsphere(
        bm, u_segments=12, v_segments=10, radius=0.22,
        matrix=Matrix.Translation((5.65, 0.0, 7.22)) @ Matrix.Diagonal((0.85, 0.75, 1.45, 1.0))
    )

    return finalize_mesh_obj("Esfinge_Nemes_Tocado", bm, mat_nemes, uv_scale=0.38)


def build_sand_base_and_stele(mat_sand, mat_limestone):
    """Builds natural wind-blown desert sand drifts banking up around the Sphinx's
    lower body and paws (semienterrada en la arena) + weathered Dream Stele between paws."""
    bm_sand = bmesh.new()
    # Sculpted elliptical sand mound / wind-drifted apron around base
    rings = []
    n_seg = 40
    radii_z = [
        (1.00, -0.35),
        (0.88, 0.12),
        (0.74, 0.58),
        (0.58, 0.92),
        (0.42, 1.05),
    ]
    for sc, zr in radii_z:
        ring = []
        for j in range(n_seg):
            ang = (j / float(n_seg)) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            # Elongated around the recumbent lion + extended paws
            px = 2.0 + ca * 13.8 * sc
            py = sa * 6.8 * sc
            # Higher sand drift banking against flanks & rear, lower open trench in front of paws
            drift_bias = 0.65 if px < 4.5 else (0.35 if abs(py) > 1.8 else 0.05)
            n_d = noise.noise(Vector((px * 0.18, py * 0.18, 1.5)))
            pz = zr * drift_bias + n_d * 0.28 * sc
            if sc > 0.95:
                pz = -0.18  # Blend cleanly into ground plane Z=0
            ring.append(Vector((px, py, pz)))
        rings.append(ring)
    add_lofted_mesh(bm_sand, rings, cap_start=False, cap_end=True)
    sand_obj = finalize_mesh_obj("Esfinge_Arena_Base", bm_sand, mat_sand, uv_scale=0.14)

    # Weathered Dream Stele (Estela del Sueño de Tutmosis IV) standing between the forepaws
    bm_st = bmesh.new()
    # Rounded-top granite/limestone stele (X ~ 7.8, Y = 0, Z = 0..2.75)
    st_rings = []
    for zi, (sz, sy, sx) in enumerate([
        (-0.1, 0.95, 0.32),
        (1.85, 0.92, 0.30),
        (2.30, 0.80, 0.28),
        (2.60, 0.52, 0.24),
        (2.78, 0.18, 0.18),
    ]):
        ring = []
        for j in range(16):
            ang = (j / 16.0) * math.pi * 2.0
            ring.append(Vector((7.9 + math.cos(ang) * sx, math.sin(ang) * sy, sz)))
        st_rings.append(ring)
    add_lofted_mesh(bm_st, st_rings, cap_start=True, cap_end=True)
    apply_strata_erosion(bm_st, amp=0.03, freq=1.6)
    stele_obj = finalize_mesh_obj("Esfinge_Estela_Sueno", bm_st, mat_limestone, uv_scale=0.35)

    return sand_obj, stele_obj


# ==============================================================================
# 4. BUILD SCENE, EXPORT LOD0 (HIGH DETAIL) & LOD1 (SIMPLIFIED), SAVE .BLEND
# ==============================================================================
col_img, nrm_img, rgh_img = build_limestone_textures()
nemes_img = build_nemes_textures(nrm_img, rgh_img)
sand_img = build_sand_textures()

mat_limestone = make_pbr_mat("Mat_Caliza_Guiza", col_img, nrm_img, rgh_img, normal_str=1.25)
mat_nemes = make_pbr_mat("Mat_Nemes_Caliza", nemes_img, nrm_img, rgh_img, normal_str=1.10)
mat_sand = make_pbr_mat("Mat_Arena_Desierto", sand_img, None, None, roughness_fallback=0.94)

obj_body = build_sphinx_body(mat_limestone)
obj_head = build_sphinx_head_and_face(mat_limestone)
obj_nemes = build_sphinx_nemes(mat_nemes, mat_limestone)
obj_sand, obj_stele = build_sand_base_and_stele(mat_sand, mat_limestone)

all_objs = [obj_body, obj_head, obj_nemes, obj_sand, obj_stele]

# Save editable .blend file
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

# Export LOD0 (full sculpted detail)
bpy.ops.object.select_all(action='DESELECT')
for o in all_objs:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=LOD0_PATH,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_materials='EXPORT',
    export_yup=True,
    export_image_format='JPEG',
    export_jpeg_quality=86
)

lod0_tris = sum(len(o.data.polygons) for o in all_objs)
lod0_kb = os.path.getsize(LOD0_PATH) / 1024.0

# Create LOD1 by applying clean Decimate modifier (keeps exact silhouette & UVs!)
for o in all_objs:
    mod = o.modifiers.new(name="LOD1_Decimate", type='DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = 0.22 if o != obj_head else 0.30
    mod.use_collapse_triangulate = True

bpy.ops.export_scene.gltf(
    filepath=LOD1_PATH,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_materials='EXPORT',
    export_yup=True,
    export_image_format='JPEG',
    export_jpeg_quality=78
)

lod1_kb = os.path.getsize(LOD1_PATH) / 1024.0
print(f"SPHINX_GLB_OK lod0_polys={lod0_tris} lod0_kb={lod0_kb:.1f} lod1_kb={lod1_kb:.1f}")
