"""
Ciudad Utopía Solarpunk — Módulo 03:
- Clúster Central de Torres Afiladas (COL_Torres)
- Torre Cilíndrica de Observación Este (COL_Torre_Este)
- Ascensor Espacial (COL_Ascensor)

Compatible con Blender 5.3.1 (escala 1:10).
Sistema de coordenadas compartido: Z = 0 nivel del río.
No elimina objetos existentes en la escena.
"""

import math
import bpy
import bmesh
from mathutils import Vector, Matrix


# =============================================================================
# UTILIDADES DE COLECCIONES, COLORES, MATERIALES Y MALLAS
# =============================================================================

def get_or_create_collection(name: str) -> bpy.types.Collection:
    """Obtiene o crea una colección y la enlaza a la escena sin borrar objetos."""
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    return col


def srgb_channel_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> tuple:
    """Convierte un color hexadecimal sRGB (#RRGGBB) a tupla RGBA lineal."""
    h = hex_str.strip().lstrip("#")
    r = srgb_channel_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_bsdf_input(bsdf, candidates, value) -> bool:
    """Valida la existencia del socket en BSDF_PRINCIPLED antes de asignar."""
    if isinstance(candidates, str):
        candidates = (candidates,)
    for sock_name in candidates:
        sock = bsdf.inputs.get(sock_name)
        if sock is not None:
            sock.default_value = value
            return True
    return False


def get_or_create_material(
    name: str,
    base_hex: str,
    roughness: float = 0.5,
    metallic: float = 0.0,
    ior: float = 1.45,
    transmission: float = 0.0,
    emission_hex: str = None,
    emission_strength: float = 0.0,
    coat_weight: float = 0.0,
) -> bpy.types.Material:
    """Crea o actualiza un material PBR validando los sockets de Blender 5.3."""
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)

    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True

    nt = mat.node_tree
    if nt is None:
        return mat

    bsdf = None
    output = None
    for node in nt.nodes:
        if node.type == "BSDF_PRINCIPLED":
            bsdf = node
        elif node.type == "OUTPUT_MATERIAL":
            output = node

    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (0.0, 0.0)
    if output is None:
        output = nt.nodes.new("ShaderNodeOutputMaterial")
        output.location = (300.0, 0.0)

    # Garantizar enlace BSDF -> Surface
    surface_input = output.inputs.get("Surface")
    bsdf_output = bsdf.outputs.get("BSDF")
    if surface_input is not None and bsdf_output is not None:
        already_linked = any(
            lk.from_node == bsdf and lk.to_node == output
            for lk in nt.links
        )
        if not already_linked:
            nt.links.new(bsdf_output, surface_input)

    base_rgba = hex_to_rgba(base_hex, 1.0)
    set_bsdf_input(bsdf, ("Base Color",), base_rgba)
    set_bsdf_input(bsdf, ("Roughness",), roughness)
    set_bsdf_input(bsdf, ("Metallic",), metallic)
    set_bsdf_input(bsdf, ("IOR",), ior)

    if transmission > 0.0:
        set_bsdf_input(bsdf, ("Transmission Weight", "Transmission"), transmission)
    if coat_weight > 0.0:
        set_bsdf_input(bsdf, ("Coat Weight", "Clearcoat"), coat_weight)

    if emission_hex is not None and emission_strength > 0.0:
        em_rgba = hex_to_rgba(emission_hex, 1.0)
        set_bsdf_input(bsdf, ("Emission Color", "Emission"), em_rgba)
        set_bsdf_input(bsdf, ("Emission Strength",), emission_strength)

    return mat


def create_materials() -> dict:
    """Construye la paleta de materiales PBR fiel a la Lámina 3."""
    return {
        "vidrio": get_or_create_material(
            "Mat_Vidrio_Celeste",
            base_hex="#A8D4E6",
            roughness=0.06,
            metallic=0.15,
            ior=1.45,
            transmission=0.72,
            coat_weight=0.25,
        ),
        "blanco": get_or_create_material(
            "Mat_Blanco_Estructural",
            base_hex="#F2F4F7",
            roughness=0.25,
            metallic=0.12,
        ),
        "acero": get_or_create_material(
            "Mat_Acero_Plata",
            base_hex="#C7D0D6",
            roughness=0.24,
            metallic=0.82,
        ),
        "verde": get_or_create_material(
            "Mat_Terraza_Verde",
            base_hex="#3A9A58",
            roughness=0.72,
            metallic=0.0,
        ),
        "emisor_calido": get_or_create_material(
            "Mat_Emisor_Calido",
            base_hex="#FFD9A0",
            roughness=0.20,
            metallic=0.0,
            emission_hex="#FFD9A0",
            emission_strength=3.2,
        ),
        "haz_ascensor": get_or_create_material(
            "Mat_Haz_Ascensor",
            base_hex="#B8ECFF",
            roughness=0.10,
            metallic=0.0,
            emission_hex="#B8ECFF",
            emission_strength=9.0,
        ),
    }


def create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    collection: bpy.types.Collection,
    material: bpy.types.Material = None,
    location: tuple = (0.0, 0.0, 0.0),
    smooth: bool = True,
) -> bpy.types.Object:
    """Convierte un BMesh en objeto enlazado a la colección sin usar bpy.ops."""
    if len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth and len(mesh.polygons) > 0:
        for poly in mesh.polygons:
            poly.use_smooth = True

    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    if material is not None:
        obj.data.materials.append(material)

    collection.objects.link(obj)
    return obj


# =============================================================================
# PRIMITIVAS ORGÁNICAS Y ARQUITECTÓNICAS EN BMESH
# =============================================================================

def add_loft_rings(
    bm: bmesh.types.BMesh,
    rings: list,
    cap_bottom: bool = False,
    cap_top: bool = False,
):
    """Conecta una lista de anillos (cada anillo es lista de Vector de igual longitud)."""
    if len(rings) < 2:
        return
    seg_count = len(rings[0])
    vert_rings = [[bm.verts.new(pt) for pt in ring] for ring in rings]

    for r_idx in range(len(vert_rings) - 1):
        r0 = vert_rings[r_idx]
        r1 = vert_rings[r_idx + 1]
        for i in range(seg_count):
            j = (i + 1) % seg_count
            try:
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            except ValueError:
                pass

    if cap_bottom and seg_count >= 3:
        center = sum(rings[0], Vector((0.0, 0.0, 0.0))) / seg_count
        c_vert = bm.verts.new(center)
        r0 = vert_rings[0]
        for i in range(seg_count):
            j = (i + 1) % seg_count
            try:
                bm.faces.new((c_vert, r0[j], r0[i]))
            except ValueError:
                pass

    if cap_top and seg_count >= 3:
        center = sum(rings[-1], Vector((0.0, 0.0, 0.0))) / seg_count
        c_vert = bm.verts.new(center)
        r_top = vert_rings[-1]
        for i in range(seg_count):
            j = (i + 1) % seg_count
            try:
                bm.faces.new((c_vert, r_top[i], r_top[j]))
            except ValueError:
                pass


def add_tube_along_points(
    bm: bmesh.types.BMesh,
    points: list,
    radii: list,
    sides: int = 8,
    cap_ends: bool = True,
):
    """Genera un tubo/nervadura de sección poligonal a lo largo de una polilínea 3D."""
    n_pts = len(points)
    if n_pts < 2:
        return

    rings = []
    up_ref = Vector((0.0, 0.0, 1.0))
    prev_normal = None

    for idx in range(n_pts):
        p = points[idx]
        r = radii[idx]
        if idx == 0:
            tangent = (points[1] - points[0]).normalized()
        elif idx == n_pts - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[idx + 1] - points[idx - 1]).normalized()

        if tangent.length < 1e-6:
            tangent = Vector((0.0, 0.0, 1.0))

        # Marco ortonormal continuo por transporte paralelo (sin giros bruscos)
        if prev_normal is None:
            ref = up_ref if abs(tangent.dot(up_ref)) < 0.92 else Vector((1.0, 0.0, 0.0))
            binormal = tangent.cross(ref).normalized()
            normal = binormal.cross(tangent).normalized()
        else:
            proj = prev_normal - tangent * prev_normal.dot(tangent)
            if proj.length < 1e-6:
                ref = up_ref if abs(tangent.dot(up_ref)) < 0.92 else Vector((1.0, 0.0, 0.0))
                binormal = tangent.cross(ref).normalized()
                normal = binormal.cross(tangent).normalized()
            else:
                normal = proj.normalized()
                binormal = tangent.cross(normal).normalized()
        prev_normal = normal

        ring = []
        for s in range(sides):
            ang = (2.0 * math.pi * s) / sides
            offset = (normal * math.cos(ang) + binormal * math.sin(ang)) * r
            ring.append(p + offset)
        rings.append(ring)

    add_loft_rings(bm, rings, cap_bottom=cap_ends, cap_top=cap_ends)


def add_organic_disc(
    bm: bmesh.types.BMesh,
    center: Vector,
    radius_bottom: float,
    radius_top: float,
    z_bottom: float,
    z_top: float,
    segments: int = 48,
    wobble_amp: float = 0.0,
    wobble_freq: int = 3,
    wobble_phase: float = 0.0,
    cap_bottom: bool = True,
    cap_top: bool = True,
):
    """Crea un disco/tambor orgánico ligeramente ondulado en planta."""
    ring_bot = []
    ring_top = []
    for i in range(segments):
        ang = (2.0 * math.pi * i) / segments
        mod = 1.0
        if wobble_amp > 0.0:
            mod += wobble_amp * math.sin(wobble_freq * ang + wobble_phase)
            mod += 0.55 * wobble_amp * math.cos((wobble_freq + 2) * ang - wobble_phase)
        cx = math.cos(ang)
        sy = math.sin(ang)
        ring_bot.append(Vector((center.x + radius_bottom * mod * cx, center.y + radius_bottom * mod * sy, center.z + z_bottom)))
        ring_top.append(Vector((center.x + radius_top * mod * cx, center.y + radius_top * mod * sy, center.z + z_top)))

    add_loft_rings(bm, [ring_bot, ring_top], cap_bottom=cap_bottom, cap_top=cap_top)


def add_torus_ring(
    bm: bmesh.types.BMesh,
    center: Vector,
    major_radius: float,
    minor_radius_r: float,
    minor_radius_z: float,
    major_segments: int = 36,
    minor_segments: int = 10,
):
    """Agrega un anillo toroidal (sección elíptica) al BMesh."""
    rings = []
    for i in range(major_segments):
        phi = (2.0 * math.pi * i) / major_segments
        c_phi = math.cos(phi)
        s_phi = math.sin(phi)
        ring = []
        for j in range(minor_segments):
            theta = (2.0 * math.pi * j) / minor_segments
            r = major_radius + minor_radius_r * math.cos(theta)
            z = minor_radius_z * math.sin(theta)
            ring.append(Vector((center.x + r * c_phi, center.y + r * s_phi, center.z + z)))
        rings.append(ring)

    # Conectar anillos cerrando el bucle mayor
    vert_rings = [[bm.verts.new(pt) for pt in ring] for ring in rings]
    for i in range(major_segments):
        r0 = vert_rings[i]
        r1 = vert_rings[(i + 1) % major_segments]
        for j in range(minor_segments):
            k = (j + 1) % minor_segments
            try:
                bm.faces.new((r0[j], r1[j], r1[k], r0[k]))
            except ValueError:
                pass


def add_foliage_cluster(
    bm: bmesh.types.BMesh,
    center: Vector,
    radius: float,
    scale_z: float = 0.65,
    subdivisions: int = 1,
):
    """Añade un volumen vegetal orgánico (icosphere achatada) en el BMesh."""
    mat = Matrix.Translation(center) @ Matrix.Diagonal((radius, radius, radius * scale_z, 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0, matrix=mat)


# =============================================================================
# 1. CLÚSTER CENTRAL DE TORRES AFILADAS (COL_Torres)
# =============================================================================

def tower_profile_point(
    t: float,
    height: float,
    rx_base: float,
    ry_base: float,
    bend_x: float,
    bend_y: float,
    twist_total: float,
    yaw: float,
):
    """
    Calcula centro (Vector), radios (rx, ry) y rotación angular a altura normalizada t in [0, 1].
    Perfil Solarpunk afilado: ligero ensanchamiento en base inferior y estrechamiento
    orgánico progresivo hasta una aguja esbelta.
    """
    z = t * height
    # Curva suave de estrechamiento con suave abombamiento orgánico cerca de t = 0.14
    swell = 1.0 + 0.08 * math.sin(math.pi * min(1.0, t / 0.38)) * (1.0 - t)
    taper = ((1.0 - t) ** 1.18) * swell
    # Mantener punta fina no degenerada
    taper = max(taper, 0.035)

    rx = rx_base * taper
    ry = ry_base * taper

    # Ligera curvatura elegante hacia la aguja
    curve_factor = math.sin(t * math.pi * 0.85) * (t ** 1.25)
    cx = bend_x * curve_factor
    cy = bend_y * curve_factor

    angle_rot = yaw + twist_total * (t ** 1.15)
    return Vector((cx, cy, z)), rx, ry, angle_rot


def build_single_spire_tower(
    idx: int,
    base_pos: Vector,
    height: float,
    rx_base: float,
    ry_base: float,
    num_ribs: int,
    bend_x: float,
    bend_y: float,
    twist_total: float,
    yaw: float,
    col: bpy.types.Collection,
    mats: dict,
):
    """Construye una torre orgánica afilada completa (vidrio, nervaduras, terrazas, podios, luz)."""
    prefix = f"Torre_{idx:02d}_H{int(height)}"

    # --- A. Núcleo acristalado orgánico ---
    bm_glass = bmesh.new()
    z_steps = 30
    radial_segs = 24
    rings = []

    for s in range(z_steps + 1):
        t = s / z_steps
        c, rx, ry, rot = tower_profile_point(t, height, rx_base, ry_base, bend_x, bend_y, twist_total, yaw)
        c_rot = math.cos(rot)
        s_rot = math.sin(rot)
        ring = []
        for k in range(radial_segs):
            ang = (2.0 * math.pi * k) / radial_segs
            lx = rx * math.cos(ang)
            ly = ry * math.sin(ang)
            gx = c.x + lx * c_rot - ly * s_rot
            gy = c.y + lx * s_rot + ly * c_rot
            ring.append(Vector((gx, gy, c.z)))
        rings.append(ring)

    add_loft_rings(bm_glass, rings, cap_bottom=True, cap_top=True)
    create_mesh_object(f"{prefix}_Vidrio", bm_glass, col, mats["vidrio"], location=base_pos, smooth=True)

    # --- B. 6–8 Nervaduras blancas verticales exteriores siguiendo la silueta ---
    bm_ribs = bmesh.new()
    rib_steps = 28
    for r_i in range(num_ribs):
        ang = (2.0 * math.pi * r_i) / num_ribs
        pts = []
        rads = []
        for s in range(rib_steps + 1):
            t = s / rib_steps
            c, rx, ry, rot = tower_profile_point(t, height, rx_base, ry_base, bend_x, bend_y, twist_total, yaw)
            c_rot = math.cos(rot)
            s_rot = math.sin(rot)
            # Proyección exterior de la nervadura
            out_scale = 1.045 + 0.03 * (1.0 - t)
            lx = rx * out_scale * math.cos(ang)
            ly = ry * out_scale * math.sin(ang)
            gx = c.x + lx * c_rot - ly * s_rot
            gy = c.y + lx * s_rot + ly * c_rot
            pts.append(Vector((gx, gy, c.z)))
            rads.append(max(0.055, 0.19 * (1.0 - 0.72 * t)))

        # Extender ligeramente por encima de la aguja para confluir en corona afilada
        c_apex, _, _, _ = tower_profile_point(1.0, height, rx_base, ry_base, bend_x, bend_y, twist_total, yaw)
        pts.append(Vector((c_apex.x, c_apex.y, height + 0.75)))
        rads.append(0.035)
        add_tube_along_points(bm_ribs, pts, rads, sides=6, cap_ends=True)

    # Anillo de podio blanco en la base de cada torre
    add_organic_disc(
        bm_ribs,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=max(rx_base, ry_base) * 1.28,
        radius_top=max(rx_base, ry_base) * 1.15,
        z_bottom=-0.6,
        z_top=1.35,
        segments=28,
        wobble_amp=0.04,
        wobble_freq=4,
        wobble_phase=idx * 0.7,
    )

    # --- C. Terrazas verdes cada 6 unidades de altura ---
    bm_green = bmesh.new()
    bm_warm = bmesh.new()

    z_terrace = 6.0
    t_idx = 0
    while z_terrace < height - 4.2:
        t = z_terrace / height
        c, rx, ry, rot = tower_profile_point(t, height, rx_base, ry_base, bend_x, bend_y, twist_total, yaw)
        avg_r = 0.5 * (rx + ry)
        if avg_r < 0.52:
            break

        c_rot = math.cos(rot)
        s_rot = math.sin(rot)
        t_segs = 28
        overhang = 0.48 + 0.24 * (1.0 - t)

        # Losa blanca volada de la terraza (en bm_ribs) y capa vegetal verde encima (en bm_green)
        ring_white_bot = []
        ring_white_top = []
        ring_green_bot = []
        ring_green_top = []

        for k in range(t_segs):
            ang = (2.0 * math.pi * k) / t_segs
            wave = 1.0 + 0.16 * math.sin(2.0 * ang + t_idx * 1.3)
            rx_out = rx + overhang * wave
            ry_out = ry + overhang * wave
            rx_gr = rx + overhang * 0.90 * wave
            ry_gr = ry + overhang * 0.90 * wave

            lx_w = rx_out * math.cos(ang)
            ly_w = ry_out * math.sin(ang)
            gx_w = c.x + lx_w * c_rot - ly_w * s_rot
            gy_w = c.y + lx_w * s_rot + ly_w * c_rot

            lx_g = rx_gr * math.cos(ang)
            ly_g = ry_gr * math.sin(ang)
            gx_g = c.x + lx_g * c_rot - ly_g * s_rot
            gy_g = c.y + lx_g * s_rot + ly_g * c_rot

            ring_white_bot.append(Vector((gx_w, gy_w, c.z - 0.26)))
            ring_white_top.append(Vector((gx_w, gy_w, c.z + 0.06)))
            ring_green_bot.append(Vector((gx_g, gy_g, c.z + 0.04)))
            ring_green_top.append(Vector((gx_g, gy_g, c.z + 0.24)))

        add_loft_rings(bm_ribs, [ring_white_bot, ring_white_top], cap_bottom=True, cap_top=True)
        add_loft_rings(bm_green, [ring_green_bot, ring_green_top], cap_bottom=False, cap_top=True)

        # Pequeños macizos vegetales en el perímetro de la terraza
        bush_count = max(5, int(avg_r * 3.5))
        for b_i in range(bush_count):
            ang = (2.0 * math.pi * (b_i + 0.35 * t_idx)) / bush_count
            wave = 1.0 + 0.16 * math.sin(2.0 * ang + t_idx * 1.3)
            lx_b = (rx + overhang * 0.62 * wave) * math.cos(ang)
            ly_b = (ry + overhang * 0.62 * wave) * math.sin(ang)
            bx = c.x + lx_b * c_rot - ly_b * s_rot
            by = c.y + lx_b * s_rot + ly_b * c_rot
            b_rad = 0.22 + 0.12 * ((b_i + t_idx) % 3) * 0.5
            add_foliage_cluster(bm_green, Vector((bx, by, c.z + 0.32)), radius=b_rad, scale_z=0.72, subdivisions=1)

        # Franja de luz cálida sutil bajo el voladizo de la terraza
        add_torus_ring(
            bm_warm,
            center=Vector((c.x, c.y, c.z - 0.30)),
            major_radius=avg_r * 0.96,
            minor_radius_r=0.06,
            minor_radius_z=0.05,
            major_segments=24,
            minor_segments=6,
        )

        z_terrace += 6.0
        t_idx += 1

    # --- D. Luz cálida en el podio y vestíbulo base ---
    add_organic_disc(
        bm_warm,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=max(rx_base, ry_base) * 1.19,
        radius_top=max(rx_base, ry_base) * 1.17,
        z_bottom=0.25,
        z_top=1.08,
        segments=28,
        wobble_amp=0.03,
        wobble_freq=4,
        wobble_phase=idx * 0.7,
        cap_bottom=False,
        cap_top=False,
    )

    create_mesh_object(f"{prefix}_Nervaduras_Podio", bm_ribs, col, mats["blanco"], location=base_pos, smooth=True)
    create_mesh_object(f"{prefix}_Terrazas_Verdes", bm_green, col, mats["verde"], location=base_pos, smooth=True)
    create_mesh_object(f"{prefix}_Luz_Podio", bm_warm, col, mats["emisor_calido"], location=base_pos, smooth=True)

    # --- E. Aguja metálica superior ---
    bm_spire = bmesh.new()
    c_apex, _, _, _ = tower_profile_point(1.0, height, rx_base, ry_base, bend_x, bend_y, twist_total, yaw)
    spire_h = 2.2 + 0.06 * height
    add_tube_along_points(
        bm_spire,
        [
            Vector((c_apex.x, c_apex.y, height - 0.5)),
            Vector((c_apex.x, c_apex.y, height + spire_h * 0.55)),
            Vector((c_apex.x, c_apex.y, height + spire_h)),
        ],
        [0.14, 0.06, 0.015],
        sides=8,
        cap_ends=True,
    )
    create_mesh_object(f"{prefix}_Aguja_Acero", bm_spire, col, mats["acero"], location=base_pos, smooth=True)


def build_central_tower_cluster(mats: dict):
    """Construye COL_Torres centrado en (8, 68, 0.2): podio circular R=20 + 7 torres afiladas."""
    col = get_or_create_collection("COL_Torres")
    origin = Vector((8.0, 68.0, 0.2))

    # --- 1. Podio circular orgánico ajardinado en la bahía (R = 20) ---
    bm_podium_white = bmesh.new()
    bm_podium_green = bmesh.new()
    bm_podium_warm = bmesh.new()

    # 3 niveles aterrazados que emergen desde debajo del nivel del río (Z = -1.6 local)
    tiers = [
        # (r_bot, r_top, z_bot, z_top, wobble_amp, phase)
        (20.6, 20.0, -1.8, 0.85, 0.045, 0.2),
        (17.2, 16.5, 0.70, 1.85, 0.050, 1.1),
        (13.2, 12.6, 1.70, 2.75, 0.042, 2.3),
    ]
    for r_b, r_t, z_b, z_t, w_amp, w_ph in tiers:
        add_organic_disc(
            bm_podium_white,
            center=Vector((0.0, 0.0, 0.0)),
            radius_bottom=r_b,
            radius_top=r_t,
            z_bottom=z_b,
            z_top=z_t,
            segments=64,
            wobble_amp=w_amp,
            wobble_freq=3,
            wobble_phase=w_ph,
        )
        # Capa verde ajardinada superior de cada terraza del podio
        add_organic_disc(
            bm_podium_green,
            center=Vector((0.0, 0.0, 0.0)),
            radius_bottom=r_t * 0.965,
            radius_top=r_t * 0.955,
            z_bottom=z_t - 0.05,
            z_top=z_t + 0.16,
            segments=64,
            wobble_amp=w_amp,
            wobble_freq=3,
            wobble_phase=w_ph,
        )
        # Franja luminosa cálida perimetral en el frente de cada terraza del podio
        add_torus_ring(
            bm_podium_warm,
            center=Vector((0.0, 0.0, z_b + 0.55 if z_b > 0 else 0.42)),
            major_radius=r_t * 0.992,
            minor_radius_r=0.14,
            minor_radius_z=0.12,
            major_segments=56,
            minor_segments=8,
        )

    # Macizos vegetales orgánicos distribuidos sobre los jardines del podio
    garden_rings = [
        (18.2, 1.05, 18, 0.85),
        (14.5, 2.02, 14, 0.95),
        (10.2, 2.92, 10, 0.80),
    ]
    for gr_r, gr_z, count, b_size in garden_rings:
        for i in range(count):
            ang = (2.0 * math.pi * i) / count + gr_z * 0.4
            px = gr_r * math.cos(ang)
            py = gr_r * math.sin(ang)
            rad = b_size * (0.75 + 0.45 * ((i * 7) % 5) / 4.0)
            add_foliage_cluster(bm_podium_green, Vector((px, py, gr_z + rad * 0.35)), radius=rad, scale_z=0.62, subdivisions=1)

    create_mesh_object("Podio_Bahia_Estructura", bm_podium_white, col, mats["blanco"], location=origin, smooth=True)
    create_mesh_object("Podio_Bahia_Jardines", bm_podium_green, col, mats["verde"], location=origin, smooth=True)
    create_mesh_object("Podio_Bahia_Luz_Calida", bm_podium_warm, col, mats["emisor_calido"], location=origin, smooth=True)

    # --- 2. Las 7 torres esbeltas afiladas (alturas: 42, 33, 28, 24, 21, 18, 15) ---
    # Distribuidas en composición piramidal orgánica orientada hacia la cámara (-42, -78, 18)
    towers_spec = [
        # (dx, dy, dz_podium, height, rx, ry, ribs, bend_x, bend_y, twist, yaw)
        (0.0,   1.8,  2.70, 42.0, 3.35, 2.75, 8,  0.55,  0.35,  0.28, 0.20),
        (-6.8,  4.2,  2.70, 33.0, 2.80, 2.35, 7, -0.65,  0.40, -0.24, 0.85),
        (6.6,   3.5,  2.70, 28.0, 2.55, 2.15, 7,  0.60,  0.25,  0.22, 1.40),
        (-3.2, -5.8,  2.70, 24.0, 2.35, 1.95, 6, -0.40, -0.45,  0.20, 2.10),
        (5.4,  -6.2,  1.80, 21.0, 2.15, 1.85, 6,  0.45, -0.35, -0.20, 0.55),
        (-11.4, -2.5, 1.80, 18.0, 1.95, 1.70, 6, -0.50, -0.20,  0.18, 1.15),
        (11.6,  -1.2, 1.80, 15.0, 1.80, 1.55, 6,  0.42, -0.18, -0.18, 2.60),
    ]

    for idx, spec in enumerate(towers_spec, start=1):
        dx, dy, dz_p, h, rx, ry, ribs, bx, by, tw, yw = spec
        pos = origin + Vector((dx, dy, dz_p))
        build_single_spire_tower(
            idx=idx,
            base_pos=pos,
            height=h,
            rx_base=rx,
            ry_base=ry,
            num_ribs=ribs,
            bend_x=bx,
            bend_y=by,
            twist_total=tw,
            yaw=yw,
            col=col,
            mats=mats,
        )


# =============================================================================
# 2. TORRE CILÍNDRICA DE OBSERVACIÓN ESTE (COL_Torre_Este)
# =============================================================================

def build_east_observation_tower(mats: dict):
    """
    Construye COL_Torre_Este en (46, -18, 8.8):
    - Base aterrazada circular verde (R = 6.5)
    - Cilindro acristalado H = 18, Ø = 4.4 (R = 2.2)
    - Rejilla estructural metálica exterior
    - Corona superior ensanchada en filigrana
    - 4 anillos botánicos verdes
    - Luz cálida interior
    """
    col = get_or_create_collection("COL_Torre_Este")
    origin = Vector((46.0, -18.0, 8.8))

    # --- 1. Base aterrazada circular verde (R = 6.5) ---
    bm_base_white = bmesh.new()
    bm_base_green = bmesh.new()

    base_tiers = [
        # (r_bot, r_top, z_bot, z_top)
        (6.75, 6.50, -2.20, 0.55),
        (5.40, 5.20,  0.45, 1.45),
        (4.15, 3.95,  1.35, 2.35),
    ]
    for r_b, r_t, z_b, z_t in base_tiers:
        add_organic_disc(
            bm_base_white,
            center=Vector((0.0, 0.0, 0.0)),
            radius_bottom=r_b,
            radius_top=r_t,
            z_bottom=z_b,
            z_top=z_t,
            segments=48,
            wobble_amp=0.02,
            wobble_freq=4,
            wobble_phase=0.5,
        )
        add_organic_disc(
            bm_base_green,
            center=Vector((0.0, 0.0, 0.0)),
            radius_bottom=r_t * 0.96,
            radius_top=r_t * 0.95,
            z_bottom=z_t - 0.04,
            z_top=z_t + 0.16,
            segments=48,
            wobble_amp=0.02,
            wobble_freq=4,
            wobble_phase=0.5,
        )

    # Vegetación perimetral sobre las terrazas base
    for r_fol, z_fol, cnt in ((5.85, 0.72, 16), (4.60, 1.62, 12), (3.45, 2.52, 10)):
        for i in range(cnt):
            ang = (2.0 * math.pi * i) / cnt + z_fol * 0.5
            rad = 0.36 + 0.14 * (i % 3) * 0.5
            add_foliage_cluster(
                bm_base_green,
                Vector((r_fol * math.cos(ang), r_fol * math.sin(ang), z_fol + rad * 0.45)),
                radius=rad,
                scale_z=0.72,
                subdivisions=1,
            )

    create_mesh_object("Torre_Este_Base_Muros", bm_base_white, col, mats["blanco"], location=origin, smooth=True)
    create_mesh_object("Torre_Este_Base_Jardin", bm_base_green, col, mats["verde"], location=origin, smooth=True)

    # --- 2. Cilindro acristalado (H = 18.0, Ø = 4.4 -> R = 2.2) ---
    z0 = 2.30
    cyl_h = 18.0
    cyl_r = 2.20

    bm_glass = bmesh.new()
    add_organic_disc(
        bm_glass,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=cyl_r,
        radius_top=cyl_r,
        z_bottom=z0,
        z_top=z0 + cyl_h,
        segments=40,
        cap_bottom=True,
        cap_top=True,
    )
    create_mesh_object("Torre_Este_Cilindro_Vidrio", bm_glass, col, mats["vidrio"], location=origin, smooth=True)

    # --- 3. Rejilla estructural metálica exterior + Corona superior en filigrana ---
    bm_steel = bmesh.new()
    grid_r = cyl_r + 0.09
    num_cols = 16

    # Columnas finas verticales
    for i in range(num_cols):
        ang = (2.0 * math.pi * i) / num_cols
        cx = grid_r * math.cos(ang)
        cy = grid_r * math.sin(ang)
        add_tube_along_points(
            bm_steel,
            [Vector((cx, cy, z0)), Vector((cx, cy, z0 + cyl_h))],
            [0.055, 0.055],
            sides=6,
            cap_ends=True,
        )

    # Anillos horizontales estructurales cada 1.5 unidades
    num_rings = 13
    for r_i in range(num_rings):
        rz = z0 + (cyl_h * r_i) / (num_rings - 1)
        add_torus_ring(
            bm_steel,
            center=Vector((0.0, 0.0, rz)),
            major_radius=grid_r,
            minor_radius_r=0.055,
            minor_radius_z=0.055,
            major_segments=40,
            minor_segments=6,
        )

    # Celosía helicoidal fina (doble hélice cruzada exterior)
    helix_steps = 36
    for h_i in range(8):
        base_ang = (2.0 * math.pi * h_i) / 8.0
        for direction in (-1.0, 1.0):
            pts = []
            rads = []
            for s in range(helix_steps + 1):
                t = s / helix_steps
                ang = base_ang + direction * t * (math.pi * 1.25)
                hz = z0 + t * cyl_h
                pts.append(Vector(((grid_r + 0.03) * math.cos(ang), (grid_r + 0.03) * math.sin(ang), hz)))
                rads.append(0.032)
            add_tube_along_points(bm_steel, pts, rads, sides=5, cap_ends=False)

    # Corona superior ensanchada en filigrana (z0 + 16.8 hasta z0 + 21.2)
    crown_z_base = z0 + cyl_h - 1.2
    crown_h = 4.2
    crown_ribs = 20

    for i in range(crown_ribs):
        ang = (2.0 * math.pi * i) / crown_ribs
        pts = []
        rads = []
        for s in range(13):
            t = s / 12.0
            # Curva de cáliz ensanchada que se abre hasta R = 3.65 y remata suavemente hacia adentro
            flare = cyl_r + 1.50 * math.sin(t * math.pi * 0.78) + 0.25 * (t ** 2)
            if t > 0.82:
                flare -= 0.45 * ((t - 0.82) / 0.18) ** 1.6
            ang_twist = ang + 0.12 * math.sin(t * math.pi)
            cz = crown_z_base + t * crown_h
            pts.append(Vector((flare * math.cos(ang_twist), flare * math.sin(ang_twist), cz)))
            rads.append(0.065 * (1.0 - 0.45 * t))
        add_tube_along_points(bm_steel, pts, rads, sides=6, cap_ends=True)

    # Anillos concéntricos de filigrana en la corona
    for frac, r_crown, thickness in (
        (0.28, 3.08, 0.075),
        (0.55, 3.62, 0.085),
        (0.80, 3.72, 0.070),
        (1.00, 3.30, 0.060),
    ):
        add_torus_ring(
            bm_steel,
            center=Vector((0.0, 0.0, crown_z_base + frac * crown_h)),
            major_radius=r_crown,
            minor_radius_r=thickness,
            minor_radius_z=thickness,
            major_segments=48,
            minor_segments=8,
        )

    # Aguja central ligera sobre el mirador
    add_tube_along_points(
        bm_steel,
        [Vector((0.0, 0.0, z0 + cyl_h)), Vector((0.0, 0.0, z0 + cyl_h + 4.8))],
        [0.10, 0.02],
        sides=8,
        cap_ends=True,
    )
    create_mesh_object("Torre_Este_Rejilla_Corona", bm_steel, col, mats["acero"], location=origin, smooth=True)

    # Plataforma blanca del mirador superior
    bm_crown_white = bmesh.new()
    add_organic_disc(
        bm_crown_white,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=2.45,
        radius_top=3.35,
        z_bottom=z0 + cyl_h - 0.45,
        z_top=z0 + cyl_h + 0.25,
        segments=40,
    )
    create_mesh_object("Torre_Este_Mirador_Losa", bm_crown_white, col, mats["blanco"], location=origin, smooth=True)

    # --- 4. Cuatro anillos botánicos verdes alrededor del cilindro ---
    bm_rings_white = bmesh.new()
    bm_rings_green = bmesh.new()
    botanical_heights = [z0 + 3.6, z0 + 7.2, z0 + 10.8, z0 + 14.4]

    for idx_b, bz in enumerate(botanical_heights):
        # Jardinera estructural blanca
        add_torus_ring(
            bm_rings_white,
            center=Vector((0.0, 0.0, bz - 0.14)),
            major_radius=cyl_r + 0.52,
            minor_radius_r=0.46,
            minor_radius_z=0.18,
            major_segments=40,
            minor_segments=8,
        )
        # Anillo verde de sustrato y follaje continuo
        add_torus_ring(
            bm_rings_green,
            center=Vector((0.0, 0.0, bz + 0.08)),
            major_radius=cyl_r + 0.56,
            minor_radius_r=0.38,
            minor_radius_z=0.16,
            major_segments=40,
            minor_segments=8,
        )
        # Arbustos orgánicos sobresaliendo en cada anillo botánico
        bush_n = 14
        for j in range(bush_n):
            ang = (2.0 * math.pi * j) / bush_n + idx_b * 0.45
            rad = 0.24 + 0.10 * ((j + idx_b) % 3) * 0.5
            br = cyl_r + 0.58
            add_foliage_cluster(
                bm_rings_green,
                Vector((br * math.cos(ang), br * math.sin(ang), bz + 0.26)),
                radius=rad,
                scale_z=0.75,
                subdivisions=1,
            )

    create_mesh_object("Torre_Este_Anillos_Jardinera", bm_rings_white, col, mats["blanco"], location=origin, smooth=True)
    create_mesh_object("Torre_Este_Anillos_Botanicos", bm_rings_green, col, mats["verde"], location=origin, smooth=True)

    # --- 5. Luz cálida interior ---
    bm_warm = bmesh.new()
    # Núcleo interior luminoso visible a través del vidrio celeste
    add_organic_disc(
        bm_warm,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=0.85,
        radius_top=0.85,
        z_bottom=z0 + 0.4,
        z_top=z0 + cyl_h - 0.5,
        segments=24,
        cap_bottom=False,
        cap_top=True,
    )
    # Anillos cálidos interiores en pisos intermedios y mirador
    for lz in (z0 + 1.8, z0 + 5.4, z0 + 9.0, z0 + 12.6, z0 + 16.2, z0 + cyl_h + 0.45):
        add_torus_ring(
            bm_warm,
            center=Vector((0.0, 0.0, lz)),
            major_radius=1.88 if lz < z0 + cyl_h else 2.85,
            minor_radius_r=0.12,
            minor_radius_z=0.10,
            major_segments=32,
            minor_segments=6,
        )
    create_mesh_object("Torre_Este_Luz_Interior", bm_warm, col, mats["emisor_calido"], location=origin, smooth=True)


# =============================================================================
# 3. ASCENSOR ESPACIAL (COL_Ascensor)
# =============================================================================

def build_space_elevator(mats: dict):
    """
    Construye COL_Ascensor en (28, 86, 6.5):
    - Plataforma circular anclada en la montaña (Ø 7 -> R = 3.5)
    - Base cónica afilada de H = 26
    - Cable/tether vertical luminoso ultrafino hasta Z = 165 (global)
    - Anillos emisores ascendentes
    """
    col = get_or_create_collection("COL_Ascensor")
    origin = Vector((28.0, 86.0, 6.5))
    target_global_z = 165.0
    tether_top_local = target_global_z - origin.z  # 158.5

    # --- 1. Plataforma circular anclada en la montaña (Ø 7 -> R = 3.5) ---
    bm_plat_white = bmesh.new()
    bm_plat_steel = bmesh.new()
    bm_plat_warm = bmesh.new()

    # Cimentación profunda hacia la montaña para evitar flotación
    add_organic_disc(
        bm_plat_white,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=4.20,
        radius_top=3.50,
        z_bottom=-4.50,
        z_top=0.40,
        segments=48,
    )
    # Plataforma principal Ø 7.0 (R = 3.5)
    add_organic_disc(
        bm_plat_white,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=3.50,
        radius_top=3.45,
        z_bottom=0.40,
        z_top=1.15,
        segments=48,
    )
    # Anillo de anclaje metálico perimetral
    add_torus_ring(
        bm_plat_steel,
        center=Vector((0.0, 0.0, 1.18)),
        major_radius=3.48,
        minor_radius_r=0.16,
        minor_radius_z=0.14,
        major_segments=48,
        minor_segments=8,
    )
    # Iluminación cálida de bahía de embarque en la plataforma
    add_torus_ring(
        bm_plat_warm,
        center=Vector((0.0, 0.0, 0.82)),
        major_radius=3.52,
        minor_radius_r=0.09,
        minor_radius_z=0.12,
        major_segments=48,
        minor_segments=6,
    )

    # --- 2. Base cónica afilada de H = 26.0 (z_local = 1.15 a 27.15) ---
    cone_z0 = 1.15
    cone_h = 26.0
    cone_steps = 28
    cone_segs = 36

    cone_rings = []
    for s in range(cone_steps + 1):
        t = s / cone_steps
        # Perfil hiperbólico aerodinámico afilado desde R = 3.10 hasta R = 0.36
        r = 0.36 + (3.10 - 0.36) * ((1.0 - t) ** 1.65)
        z = cone_z0 + t * cone_h
        ring = [
            Vector((r * math.cos(2.0 * math.pi * k / cone_segs), r * math.sin(2.0 * math.pi * k / cone_segs), z))
            for k in range(cone_segs)
        ]
        cone_rings.append(ring)

    add_loft_rings(bm_plat_white, cone_rings, cap_bottom=True, cap_top=True)

    # 6 contrafuertes/aletas metálicas radiales abrazando el cono afilado
    num_fins = 6
    for f_i in range(num_fins):
        ang = (2.0 * math.pi * f_i) / num_fins
        c_a = math.cos(ang)
        s_a = math.sin(ang)
        pts = []
        rads = []
        for s in range(20):
            t = s / 19.0
            r_cone = 0.36 + (3.10 - 0.36) * ((1.0 - t) ** 1.65)
            r_fin = r_cone + 0.38 * ((1.0 - t) ** 1.15) + 0.05
            z = cone_z0 - 0.4 + t * (cone_h + 0.5)
            pts.append(Vector((r_fin * c_a, r_fin * s_a, z)))
            rads.append(max(0.05, 0.20 * (1.0 - 0.70 * t)))
        add_tube_along_points(bm_plat_steel, pts, rads, sides=6, cap_ends=True)

    # Collarín electromagnético de lanzamiento en la cúspide del cono
    apex_z = cone_z0 + cone_h
    for dz, mr, tr in ((-1.4, 0.72, 0.10), (-0.5, 0.62, 0.12), (0.35, 0.52, 0.11)):
        add_torus_ring(
            bm_plat_steel,
            center=Vector((0.0, 0.0, apex_z + dz)),
            major_radius=mr,
            minor_radius_r=tr,
            minor_radius_z=tr,
            major_segments=32,
            minor_segments=8,
        )

    create_mesh_object("Ascensor_Base_Conica", bm_plat_white, col, mats["blanco"], location=origin, smooth=True)
    create_mesh_object("Ascensor_Estructura_Acero", bm_plat_steel, col, mats["acero"], location=origin, smooth=True)
    create_mesh_object("Ascensor_Luz_Plataforma", bm_plat_warm, col, mats["emisor_calido"], location=origin, smooth=True)

    # Franjas acristaladas verticales en la base cónica
    bm_slits = bmesh.new()
    for f_i in range(num_fins):
        ang = (2.0 * math.pi * (f_i + 0.5)) / num_fins
        c_a = math.cos(ang)
        s_a = math.sin(ang)
        pts = []
        rads = []
        for s in range(16):
            t = 0.06 + 0.84 * (s / 15.0)
            r_cone = 0.36 + (3.10 - 0.36) * ((1.0 - t) ** 1.65)
            z = cone_z0 + t * cone_h
            pts.append(Vector(((r_cone + 0.03) * c_a, (r_cone + 0.03) * s_a, z)))
            rads.append(max(0.04, 0.14 * (1.0 - 0.65 * t)))
        add_tube_along_points(bm_slits, pts, rads, sides=6, cap_ends=True)
    create_mesh_object("Ascensor_Ventanales_Cono", bm_slits, col, mats["vidrio"], location=origin, smooth=True)

    # --- 3. Cable/tether vertical luminoso ultrafino hasta Z = 165 global ---
    bm_beam = bmesh.new()
    beam_start_z = apex_z - 1.5
    beam_steps = 24
    beam_pts = []
    beam_rads = []
    for s in range(beam_steps + 1):
        t = s / beam_steps
        bz = beam_start_z + t * (tether_top_local - beam_start_z)
        # Haz ultrafino con ligero adelgazamiento en altura extrema
        br = 0.105 * (1.0 - 0.25 * t)
        beam_pts.append(Vector((0.0, 0.0, bz)))
        beam_rads.append(br)
    add_tube_along_points(bm_beam, beam_pts, beam_rads, sides=12, cap_ends=True)

    # --- 4. Anillos emisores ascendentes a lo largo del tether ---
    # Espaciado progresivo ascendente hacia el espacio
    ring_heights = []
    cur_z = apex_z + 1.8
    step_z = 4.2
    while cur_z < tether_top_local - 4.0:
        ring_heights.append(cur_z)
        cur_z += step_z
        step_z = min(13.5, step_z * 1.14)

    bm_climber_steel = bmesh.new()
    for idx_r, rz in enumerate(ring_heights):
        progress = (rz - apex_z) / max(1.0, tether_top_local - apex_z)
        major_r = 0.58 - 0.22 * progress
        minor_r = 0.065 - 0.015 * progress
        add_torus_ring(
            bm_beam,
            center=Vector((0.0, 0.0, rz)),
            major_radius=major_r,
            minor_radius_r=minor_r,
            minor_radius_z=minor_r * 1.15,
            major_segments=28,
            minor_segments=8,
        )
        # Cada 3 anillos, añadir collarín estabilizador metálico fino
        if idx_r % 3 == 0:
            add_torus_ring(
                bm_climber_steel,
                center=Vector((0.0, 0.0, rz - 0.22)),
                major_radius=major_r * 1.12,
                minor_radius_r=0.04,
                minor_radius_z=0.04,
                major_segments=24,
                minor_segments=6,
            )

    # Cápsula ascendente ("climber pod") a media altura (global Z ~ 74)
    pod_z = 67.5
    add_organic_disc(
        bm_climber_steel,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=0.45,
        radius_top=0.82,
        z_bottom=pod_z - 1.4,
        z_top=pod_z,
        segments=24,
    )
    add_organic_disc(
        bm_climber_steel,
        center=Vector((0.0, 0.0, 0.0)),
        radius_bottom=0.82,
        radius_top=0.42,
        z_bottom=pod_z,
        z_top=pod_z + 1.6,
        segments=24,
    )
    add_torus_ring(
        bm_beam,
        center=Vector((0.0, 0.0, pod_z)),
        major_radius=0.88,
        minor_radius_r=0.08,
        minor_radius_z=0.10,
        major_segments=28,
        minor_segments=8,
    )

    create_mesh_object("Ascensor_Haz_Anillos_Emisores", bm_beam, col, mats["haz_ascensor"], location=origin, smooth=True)
    create_mesh_object("Ascensor_Capsula_Estabilizadores", bm_climber_steel, col, mats["acero"], location=origin, smooth=True)


# =============================================================================
# PUNTO DE ENTRADA PRINCIPAL
# =============================================================================

def build_all():
    mats = create_materials()
    build_central_tower_cluster(mats)
    build_east_observation_tower(mats)
    build_space_elevator(mats)
    print(
        "[utopia_03_torres_ascensor] Generadas colecciones: "
        "COL_Torres (podio R=20 + 7 torres afiladas), "
        "COL_Torre_Este (torre cilíndrica de observación), "
        "COL_Ascensor (plataforma, cono H=26 y tether luminoso hasta Z=165)."
    )


if __name__ == "__main__":
    build_all()
