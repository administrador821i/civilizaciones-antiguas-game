# -*- coding: utf-8 -*-
"""
Ciudad Utopía Solarpunk — Módulo 02: Cúpulas de Colonia y Cúpulas de Cristal Geodésicas
Compatible con Blender 5.3.1 (escala 1:10, Z = 0 nivel del río).

Referencia visual: Láminas 1, 4, 5 y 8.
Cámara de referencia: (-42, -78, 18) mirando a (8, 40, 8).

Construye en la colección `COL_Cupulas` (sin alterar colecciones existentes):
  1. Cúpula de Colonia Hero en (-22, -26, 0.6) — Base orgánica 2 terrazas (Ø 16.5),
     cúpula geodésica Ø 15, H 6.8 (icosphere subdiv 3 + WIREFRAME 0.07), pasarela y bosque interior.
  2. Cúpula de Cristal Principal (Tipo A) en (6, -12, 0.8) — Ø 13.5, H 5.6, zócalo ajardinado y bosque interior.
  3. 4 Cúpulas Secundarias (Tipos B y C) en las colinas del Este:
     - (28, 6, 4.5)  Ø 7.5 (Tipo B)
     - (36, 14, 6.2) Ø 6.5 (Tipo B)
     - (44, 4, 7.5)  Ø 5.5 (Tipo C)
     - (24, 18, 4.8) Ø 6.0 (Tipo C)
"""

import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix


# =============================================================================
# UTILIDADES DE COLOR, MATERIALES Y COLECCIONES (BLENDER 5.3.1)
# =============================================================================

def srgb_to_linear(c: float) -> float:
    """Convierte un canal sRGB [0..1] a espacio lineal para Principled BSDF."""
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    """Convierte color hexadecimal '#RRGGBB' a tupla RGBA lineal."""
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_bsdf_input(bsdf, name: str, value) -> bool:
    """Asigna de forma segura un socket del Principled BSDF verificando existencia."""
    if bsdf is None:
        return False
    sock = bsdf.inputs.get(name)
    if sock is not None:
        sock.default_value = value
        return True
    return False


def get_or_clean_collection(name: str):
    """Obtiene o crea la colección `name`, limpiando solo su contenido previo."""
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    else:
        # Limpiar solo objetos de esta colección para permitir re-ejecución limpia
        for obj in list(col.objects):
            mesh_data = obj.data if obj.type == 'MESH' else None
            bpy.data.objects.remove(obj, do_unlink=True)
            if mesh_data is not None and mesh_data.users == 0:
                bpy.data.meshes.remove(mesh_data)
    return col


def get_or_create_material(name: str):
    """Crea o reinicia un material PBR con nodos habilitados."""
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new(type="ShaderNodeOutputMaterial")
    out_node.location = (300, 0)

    bsdf = nt.nodes.new(type="ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat, bsdf


def build_materials() -> dict:
    """Crea todos los materiales PBR fieles a las Láminas 4 y 8."""
    mats = {}

    # 1. Vidrio templado de domos y barandillas
    mat_vidrio, bsdf = get_or_create_material("Mat_Vidrio_Domo")
    set_bsdf_input(bsdf, "Base Color", (0.82, 0.93, 0.98, 1.0))
    set_bsdf_input(bsdf, "Roughness", 0.05)
    set_bsdf_input(bsdf, "IOR", 1.45)
    set_bsdf_input(bsdf, "Transmission Weight", 0.90)
    set_bsdf_input(bsdf, "Alpha", 0.32)
    set_bsdf_input(bsdf, "Specular IOR Level", 0.65)
    set_bsdf_input(bsdf, "Coat Weight", 0.25)
    set_bsdf_input(bsdf, "Coat Roughness", 0.03)
    if hasattr(mat_vidrio, "surface_render_method"):
        mat_vidrio.surface_render_method = 'BLENDED'
    if hasattr(mat_vidrio, "use_backface_culling"):
        mat_vidrio.use_backface_culling = False
    mats["vidrio"] = mat_vidrio

    # 2. Aluminio geodésico blanco/plata
    mat_alu, bsdf = get_or_create_material("Mat_Aluminio_Geodesico")
    set_bsdf_input(bsdf, "Base Color", hex_to_rgba("#E8ECEF"))
    set_bsdf_input(bsdf, "Metallic", 0.75)
    set_bsdf_input(bsdf, "Roughness", 0.25)
    set_bsdf_input(bsdf, "Coat Weight", 0.15)
    set_bsdf_input(bsdf, "Coat Roughness", 0.12)
    mats["aluminio"] = mat_alu

    # 3. Piedra / hormigón claro orgánico
    mat_horm, bsdf = get_or_create_material("Mat_Hormigon_Claro")
    set_bsdf_input(bsdf, "Base Color", hex_to_rgba("#CFCBB8"))
    set_bsdf_input(bsdf, "Metallic", 0.0)
    set_bsdf_input(bsdf, "Roughness", 0.65)
    mats["hormigon"] = mat_horm

    # 4. Tiras de luz arquitectónica cálida
    mat_luz, bsdf = get_or_create_material("Mat_Luz_Calida_Domo")
    luz_rgba = hex_to_rgba("#FFD9A0")
    set_bsdf_input(bsdf, "Base Color", luz_rgba)
    set_bsdf_input(bsdf, "Roughness", 0.20)
    set_bsdf_input(bsdf, "Emission Color", luz_rgba)
    set_bsdf_input(bsdf, "Emission Strength", 4.5)
    mats["luz"] = mat_luz

    # 5. Follaje verde frondoso del bosque interior
    mat_bosque, bsdf = get_or_create_material("Mat_Bosque_Interior")
    set_bsdf_input(bsdf, "Base Color", hex_to_rgba("#2E6B30"))
    set_bsdf_input(bsdf, "Roughness", 0.75)
    set_bsdf_input(bsdf, "Subsurface Weight", 0.15)
    mats["bosque"] = mat_bosque

    # 6. Material auxiliar: follaje claro para variedad en copas y terrazas
    mat_cesped, bsdf = get_or_create_material("Mat_Cesped_Terraza_Domo")
    set_bsdf_input(bsdf, "Base Color", hex_to_rgba("#4A8F3E"))
    set_bsdf_input(bsdf, "Roughness", 0.82)
    mats["cesped"] = mat_cesped

    # 7. Material auxiliar: troncos de árboles interiores
    mat_tronco, bsdf = get_or_create_material("Mat_Tronco_Interior_Domo")
    set_bsdf_input(bsdf, "Base Color", hex_to_rgba("#5C4330"))
    set_bsdf_input(bsdf, "Roughness", 0.88)
    mats["tronco"] = mat_tronco

    return mats


# =============================================================================
# UTILIDADES DE CREACIÓN DE MESHES CON BMESH (SIN DEPENDENCIAS DE CONTEXTO)
# =============================================================================

def link_mesh_object(name: str, bm: bmesh.types.BMesh, col, mat=None,
                     parent=None, smooth: bool = True, location=(0.0, 0.0, 0.0),
                     recalc_normals: bool = True):
    """Convierte un BMesh en objeto Mesh, lo enlaza a `col` y libera el BMesh."""
    mesh = bpy.data.meshes.new(name)
    if recalc_normals and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    if smooth and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    if mat is not None:
        obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def create_empty_parent(name: str, location, col, rotation_z: float = 0.0):
    """Crea un Empty organizador para agrupar cada cúpula."""
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = 'PLAIN_AXES'
    emp.empty_display_size = 1.5
    emp.location = Vector(location)
    emp.rotation_euler = (0.0, 0.0, rotation_z)
    col.objects.link(emp)
    return emp


def organic_radius(base_r: float, angle: float, wobble: float = 0.0,
                   lobes: int = 3, phase: float = 0.4) -> float:
    """Devuelve radio con modulación orgánica suave."""
    if wobble <= 0.0:
        return base_r
    return base_r * (1.0 + wobble * math.sin(lobes * angle + phase))


def add_profile_ring_to_bm(bm: bmesh.types.BMesh, profile_rz, segments: int = 64,
                           wobble: float = 0.0, lobes: int = 3, phase: float = 0.4,
                           closed_profile: bool = True, gap_angle=None,
                           gap_half_rad: float = 0.0):
    """
    Revoluciona un perfil 2D [(r, z), ...] alrededor del eje Z con opcional
    modulación orgánica del radio y opcional abertura angular (`gap_angle`).
    """
    rings = []
    angles = []
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        angles.append(ang)
        ca, sa = math.cos(ang), math.sin(ang)
        scale_w = organic_radius(1.0, ang, wobble=wobble, lobes=lobes, phase=phase)
        ring = []
        for (r, z) in profile_rz:
            rr = max(0.001, r * scale_w)
            ring.append(bm.verts.new((rr * ca, rr * sa, z)))
        rings.append(ring)

    n_prof = len(profile_rz)
    for i in range(segments):
        if gap_angle is not None and gap_half_rad > 0.0:
            mid_ang = angles[i] + math.pi / segments
            diff = abs((mid_ang - gap_angle + math.pi) % (2.0 * math.pi) - math.pi)
            if diff < gap_half_rad:
                continue
        r0 = rings[i]
        r1 = rings[(i + 1) % segments]
        limit = n_prof if closed_profile else n_prof - 1
        for j in range(limit):
            jn = (j + 1) % n_prof
            try:
                bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            except ValueError:
                pass


def add_disc_to_bm(bm: bmesh.types.BMesh, radius: float, z: float,
                   segments: int = 48, wobble: float = 0.0, lobes: int = 3,
                   phase: float = 0.4, crown_h: float = 0.0):
    """Añade un disco (opcionalmente abombado en el centro) para suelos y jardines."""
    center = bm.verts.new((0.0, 0.0, z + crown_h))
    mid_ring = []
    outer_ring = []
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        ca, sa = math.cos(ang), math.sin(ang)
        r_out = organic_radius(radius, ang, wobble=wobble, lobes=lobes, phase=phase)
        r_mid = r_out * 0.55
        mid_ring.append(bm.verts.new((r_mid * ca, r_mid * sa, z + crown_h * 0.65)))
        outer_ring.append(bm.verts.new((r_out * ca, r_out * sa, z)))

    for i in range(segments):
        inext = (i + 1) % segments
        bm.faces.new((center, mid_ring[i], mid_ring[inext]))
        bm.faces.new((mid_ring[i], outer_ring[i], outer_ring[inext], mid_ring[inext]))


def add_cylinder_segment(bm: bmesh.types.BMesh, p0: Vector, p1: Vector,
                         r0: float, r1: float, segments: int = 8):
    """Añade un tronco o rama cónica entre dos puntos 3D."""
    axis = p1 - p0
    length = axis.length
    if length < 1e-4:
        return
    z_dir = axis.normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.95 else Vector((1.0, 0.0, 0.0))
    x_dir = z_dir.cross(up).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    v0 = []
    v1 = []
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        ca, sa = math.cos(ang), math.sin(ang)
        radial = x_dir * ca + y_dir * sa
        v0.append(bm.verts.new(p0 + radial * r0))
        v1.append(bm.verts.new(p1 + radial * r1))

    for i in range(segments):
        inext = (i + 1) % segments
        try:
            bm.faces.new((v0[i], v0[inext], v1[inext], v1[i]))
        except ValueError:
            pass


# =============================================================================
# CONSTRUCCIÓN DE CÚPULA GEODÉSICA (VIDRIO + MALLA WIREFRAME REAL)
# =============================================================================

def build_geodesic_hemisphere_bm(radius: float, height: float,
                                 subdivisions: int = 3) -> bmesh.types.BMesh:
    """
    Crea una icosphere cortada limpiamente en hemisferio (Z >= 0),
    triangulada en el borde del corte y escalada a (radius, radius, height).
    """
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)

    # Cortar exactamente en el plano Z = 0 conservando la mitad superior
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm,
        geom=geom,
        plane_co=Vector((0.0, 0.0, 0.0)),
        plane_no=Vector((0.0, 0.0, 1.0)),
        clear_inner=True,
        clear_outer=False,
    )

    # Asegurar que toda la malla (incluyendo el borde cortado) sean triángulos limpios
    bmesh.ops.triangulate(bm, faces=bm.faces[:])

    # Escalar al radio y altura deseados
    scale_mat = Matrix.Diagonal((radius, radius, height, 1.0))
    bmesh.ops.transform(bm, matrix=scale_mat, verts=bm.verts[:])

    # Aplanar vértices casi en Z = 0 para asiento exacto
    for v in bm.verts:
        if abs(v.co.z) < 0.015:
            v.co.z = 0.0

    bm.normal_update()
    return bm


def create_geodesic_dome_assembly(prefix: str, radius: float, height: float,
                                  z_base: float, subdivisions: int,
                                  wire_thickness: float, col, mats: dict,
                                  parent):
    """
    Crea el conjunto completo de una cúpula geodésica:
      - Cubierta de vidrio templado suavizada (ligeramente interior para evitar z-fighting)
      - Estructura metálica triangular real mediante modificador WIREFRAME
      - Anillo base de anclaje metálico + óculo superior + anillo de luz interior
    """
    # 1. Cubierta de vidrio templado (escala 0.992 para quedar dentro del armazón)
    bm_glass = build_geodesic_hemisphere_bm(
        radius=radius * 0.992,
        height=height * 0.992,
        subdivisions=subdivisions,
    )
    obj_glass = link_mesh_object(
        f"{prefix}_Vidrio",
        bm_glass,
        col,
        mat=mats["vidrio"],
        parent=parent,
        smooth=True,
        location=(0.0, 0.0, z_base),
        recalc_normals=False,
    )

    # 2. Duplicado estructural con modificador WIREFRAME para malla triangular metálica real
    bm_frame = build_geodesic_hemisphere_bm(
        radius=radius,
        height=height,
        subdivisions=subdivisions,
    )
    obj_frame = link_mesh_object(
        f"{prefix}_Estructura_Geodesica",
        bm_frame,
        col,
        mat=mats["aluminio"],
        parent=parent,
        smooth=False,
        location=(0.0, 0.0, z_base),
        recalc_normals=False,
    )
    mod_wf = obj_frame.modifiers.new(name="Geodesic_Wireframe", type='WIREFRAME')
    mod_wf.thickness = wire_thickness
    mod_wf.offset = 0.0
    mod_wf.use_replace = True
    mod_wf.use_even_offset = True
    mod_wf.use_boundary = True
    mod_wf.use_relative_offset = False

    # 3. Anillo base de anclaje metálico y óculo superior de ventilación solar
    bm_trim = bmesh.new()
    # Anillo base
    add_profile_ring_to_bm(
        bm_trim,
        profile_rz=[
            (radius - 0.14, 0.0),
            (radius + 0.16, 0.0),
            (radius + 0.16, 0.16),
            (radius - 0.08, 0.22),
            (radius - 0.14, 0.14),
        ],
        segments=64,
        closed_profile=True,
    )
    # Óculo / corona superior
    oculus_r = max(0.45, radius * 0.11)
    oculus_z = height * math.sqrt(max(0.01, 1.0 - (oculus_r / radius) ** 2))
    add_profile_ring_to_bm(
        bm_trim,
        profile_rz=[
            (oculus_r * 0.72, oculus_z - 0.06),
            (oculus_r * 1.12, oculus_z - 0.06),
            (oculus_r * 1.18, oculus_z + 0.10),
            (oculus_r * 0.85, oculus_z + 0.20),
            (oculus_r * 0.65, oculus_z + 0.12),
        ],
        segments=32,
        closed_profile=True,
    )
    link_mesh_object(
        f"{prefix}_Anillos_Aluminio",
        bm_trim,
        col,
        mat=mats["aluminio"],
        parent=parent,
        smooth=True,
        location=(0.0, 0.0, z_base),
    )

    # 4. Anillo de luz cálida interior en la base y el óculo
    bm_light = bmesh.new()
    add_profile_ring_to_bm(
        bm_light,
        profile_rz=[
            (radius - 0.18, 0.04),
            (radius - 0.12, 0.04),
            (radius - 0.12, 0.13),
            (radius - 0.18, 0.13),
        ],
        segments=64,
        closed_profile=True,
    )
    add_profile_ring_to_bm(
        bm_light,
        profile_rz=[
            (oculus_r * 0.68, oculus_z - 0.04),
            (oculus_r * 0.82, oculus_z - 0.04),
            (oculus_r * 0.82, oculus_z + 0.05),
            (oculus_r * 0.68, oculus_z + 0.05),
        ],
        segments=32,
        closed_profile=True,
    )
    link_mesh_object(
        f"{prefix}_Luz_Domo",
        bm_light,
        col,
        mat=mats["luz"],
        parent=parent,
        smooth=True,
        location=(0.0, 0.0, z_base),
    )

    return obj_glass, obj_frame


# =============================================================================
# BOSQUE FRONDOSO INTERIOR Y VEGETACIÓN DE TERRAZAS
# =============================================================================

def add_foliage_cluster(bm: bmesh.types.BMesh, center: Vector, radius: float,
                        rng: random.Random, squash_z: float = 0.78,
                        subdivisions: int = 2):
    """Añade una masa orgánica de copa arbórea deformada suavemente."""
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    verts = ret["verts"]
    for v in verts:
        # Deformación orgánica suave para evitar esferas rígidas
        n = 0.86 + 0.28 * rng.random()
        v.co.x = v.co.x * n + center.x
        v.co.y = v.co.y * n + center.y
        v.co.z = v.co.z * n * squash_z + center.z


def build_interior_forest(prefix: str, dome_radius: float, dome_height: float,
                          z_floor: float, num_trees: int, num_shrubs: int,
                          seed: int, col, mats: dict, parent):
    """
    Genera un bosque frondoso interior contenido estrictamente dentro del
    volumen elipsoidal de la cúpula para verse nítidamente a través del vidrio.
    """
    rng = random.Random(seed)

    # Suelo ajardinado interior con ligera elevación central
    bm_soil = bmesh.new()
    add_disc_to_bm(
        bm_soil,
        radius=dome_radius * 0.96,
        z=z_floor,
        segments=48,
        crown_h=min(0.42, dome_height * 0.07),
    )
    link_mesh_object(
        f"{prefix}_Suelo_Interior",
        bm_soil,
        col,
        mat=mats["cesped"],
        parent=parent,
        smooth=True,
    )

    bm_trunks = bmesh.new()
    bm_canopy = bmesh.new()
    bm_lamps = bmesh.new()

    def max_safe_height(r_xy: float) -> float:
        """Altura máxima segura bajo la bóveda de vidrio a distancia radial r_xy."""
        norm_r = min(0.92, r_xy / max(0.1, dome_radius))
        return dome_height * math.sqrt(max(0.04, 1.0 - norm_r * norm_r)) * 0.80

    # Distribución en espiral áurea para árboles bien espaciados
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(num_trees):
        frac = (i + 0.5) / max(1, num_trees)
        r_dist = dome_radius * 0.74 * math.sqrt(frac)
        ang = i * golden_angle + rng.uniform(-0.25, 0.25)
        x = r_dist * math.cos(ang)
        y = r_dist * math.sin(ang)

        ground_z = z_floor + min(0.42, dome_height * 0.07) * max(0.0, 1.0 - (r_dist / dome_radius) ** 2)
        h_lim = max_safe_height(r_dist)
        tree_h = max(0.9, min(h_lim * rng.uniform(0.68, 0.92), dome_height * 0.72))

        trunk_top_z = ground_z + tree_h * 0.62
        r_base = max(0.06, tree_h * 0.048)
        r_top = r_base * 0.48
        lean_x = rng.uniform(-0.14, 0.14)
        lean_y = rng.uniform(-0.14, 0.14)

        p0 = Vector((x, y, ground_z - 0.05))
        p_mid = Vector((x + lean_x * 0.5, y + lean_y * 0.5, ground_z + tree_h * 0.32))
        p1 = Vector((x + lean_x, y + lean_y, trunk_top_z))

        add_cylinder_segment(bm_trunks, p0, p_mid, r_base, r_base * 0.72, segments=6)
        add_cylinder_segment(bm_trunks, p_mid, p1, r_base * 0.72, r_top, segments=6)

        # Copa principal + 2 a 3 subcopas frondosas
        canopy_r = min(tree_h * rng.uniform(0.32, 0.44), max(0.45, (dome_radius - r_dist) * 0.48))
        crown_center = Vector((p1.x, p1.y, min(ground_z + h_lim - canopy_r * 0.65, p1.z + canopy_r * 0.45)))
        add_foliage_cluster(bm_canopy, crown_center, canopy_r, rng, squash_z=0.76, subdivisions=2)

        n_sub = rng.randint(2, 3)
        for j in range(n_sub):
            sub_ang = (2.0 * math.pi * j / n_sub) + rng.uniform(-0.4, 0.4)
            sub_off = canopy_r * rng.uniform(0.48, 0.72)
            sx = crown_center.x + sub_off * math.cos(sub_ang)
            sy = crown_center.y + sub_off * math.sin(sub_ang)
            # Asegurar que no salga del domo
            sr = math.hypot(sx, sy)
            if sr > dome_radius * 0.80:
                scale_back = (dome_radius * 0.80) / sr
                sx *= scale_back
                sy *= scale_back
            sz = crown_center.z + rng.uniform(-canopy_r * 0.25, canopy_r * 0.20)
            # Rama secundaria
            branch_end = Vector((sx, sy, sz - canopy_r * 0.15))
            add_cylinder_segment(bm_trunks, p_mid.lerp(p1, 0.7), branch_end, r_top * 0.7, r_top * 0.35, segments=5)
            add_foliage_cluster(bm_canopy, Vector((sx, sy, sz)), canopy_r * rng.uniform(0.58, 0.78), rng, squash_z=0.74, subdivisions=1)

    # Sotobosque / arbustos frondosos
    for k in range(num_shrubs):
        ang = rng.uniform(0.0, 2.0 * math.pi)
        r_dist = dome_radius * rng.uniform(0.18, 0.84)
        x = r_dist * math.cos(ang)
        y = r_dist * math.sin(ang)
        ground_z = z_floor + min(0.42, dome_height * 0.07) * max(0.0, 1.0 - (r_dist / dome_radius) ** 2)
        sr = rng.uniform(0.28, min(0.65, dome_radius * 0.095))
        add_foliage_cluster(bm_canopy, Vector((x, y, ground_z + sr * 0.55)), sr, rng, squash_z=0.68, subdivisions=1)

    # Pequeños globos de luz cálida en el sendero interior (brillo acogedor a través del cristal)
    n_lamps = max(4, min(10, int(dome_radius)))
    for m in range(n_lamps):
        ang = 2.0 * math.pi * m / n_lamps + 0.3
        r_lamp = dome_radius * 0.78
        lx = r_lamp * math.cos(ang)
        ly = r_lamp * math.sin(ang)
        lz = z_floor + 0.42
        ret = bmesh.ops.create_icosphere(bm_lamps, subdivisions=1, radius=0.11)
        bmesh.ops.translate(bm_lamps, vec=Vector((lx, ly, lz)), verts=ret["verts"])

    link_mesh_object(f"{prefix}_Troncos_Interior", bm_trunks, col, mat=mats["tronco"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Bosque_Interior", bm_canopy, col, mat=mats["bosque"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Farolas_Interior", bm_lamps, col, mat=mats["luz"], parent=parent, smooth=True)


def build_terrace_shrubs(prefix: str, ring_radius: float, z_level: float,
                         count: int, seed: int, wobble: float, col, mats: dict,
                         parent, skip_angle_center=None, skip_half_width: float = 0.25):
    """Distribuye arbustos verdes sobre una terraza circular ajardinada."""
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        ang = 2.0 * math.pi * i / count + rng.uniform(-0.08, 0.08)
        if skip_angle_center is not None:
            diff = abs((ang - skip_angle_center + math.pi) % (2.0 * math.pi) - math.pi)
            if diff < skip_half_width:
                continue
        r = organic_radius(ring_radius, ang, wobble=wobble) + rng.uniform(-0.18, 0.18)
        x = r * math.cos(ang)
        y = r * math.sin(ang)
        sr = rng.uniform(0.24, 0.42)
        add_foliage_cluster(bm, Vector((x, y, z_level + sr * 0.45)), sr, rng, squash_z=0.65, subdivisions=1)
    link_mesh_object(f"{prefix}_Vegetacion_Terraza", bm, col, mat=mats["bosque"], parent=parent, smooth=True)


# =============================================================================
# PASARELA DE ACCESO ORGÁNICA (LÁMINA 8)
# =============================================================================

def build_access_walkway(prefix: str, start_r: float, length: float, width: float,
                         z_start: float, z_end: float, angle_rad: float,
                         col, mats: dict, parent):
    """
    Construye una pasarela de acceso elevada con losa de hormigón claro,
    tiras de luz cálida bajo el tablero, barandillas de vidrio y pasamanos de aluminio.
    """
    steps = 12
    half_w = width * 0.5
    dir_v = Vector((math.cos(angle_rad), math.sin(angle_rad), 0.0))
    perp_v = Vector((-math.sin(angle_rad), math.cos(angle_rad), 0.0))

    bm_slab = bmesh.new()
    bm_rail_glass = bmesh.new()
    bm_rail_metal = bmesh.new()
    bm_light = bmesh.new()

    slab_rings = []
    light_l_rings = []
    light_r_rings = []

    for i in range(steps + 1):
        t = i / steps
        # Curvatura suave en planta y perfil de rampa elegante
        dist = start_r + t * length
        curve_lat = math.sin(t * math.pi) * (length * 0.07)
        # Interpolación suavizada en Z (smoothstep)
        st = t * t * (3.0 - 2.0 * t)
        z = z_start + (z_end - z_start) * st
        c = dir_v * dist + perp_v * curve_lat + Vector((0.0, 0.0, z))

        # Sección transversal de la losa (trapezoidal orgánica)
        p_tl = c - perp_v * half_w
        p_tr = c + perp_v * half_w
        p_br = c + perp_v * (half_w * 0.84) + Vector((0.0, 0.0, -0.32))
        p_bl = c - perp_v * (half_w * 0.84) + Vector((0.0, 0.0, -0.32))
        slab_rings.append([
            bm_slab.verts.new(p_tl),
            bm_slab.verts.new(p_tr),
            bm_slab.verts.new(p_br),
            bm_slab.verts.new(p_bl),
        ])

        # Tiras de luz cálida bajo ambos voladizos de la pasarela
        for side_sign, target_list in ((-1.0, light_l_rings), (1.0, light_r_rings)):
            lc = c + perp_v * (side_sign * (half_w * 0.88)) + Vector((0.0, 0.0, -0.22))
            target_list.append([
                bm_light.verts.new(lc - perp_v * 0.04 + Vector((0.0, 0.0, 0.03))),
                bm_light.verts.new(lc + perp_v * 0.04 + Vector((0.0, 0.0, 0.03))),
                bm_light.verts.new(lc + perp_v * 0.04 + Vector((0.0, 0.0, -0.04))),
                bm_light.verts.new(lc - perp_v * 0.04 + Vector((0.0, 0.0, -0.04))),
            ])

    # Conectar caras de losa y luces
    for ring_list, bm_target in ((slab_rings, bm_slab), (light_l_rings, bm_light), (light_r_rings, bm_light)):
        for i in range(steps):
            r0 = ring_list[i]
            r1 = ring_list[i + 1]
            for j in range(4):
                jn = (j + 1) % 4
                bm_target.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
        # Tapas inicial y final
        bm_target.faces.new(ring_list[0][::-1])
        bm_target.faces.new(ring_list[-1])

    # Barandillas de vidrio, pasamanos de aluminio y pilares de apoyo
    rail_h = 0.58
    for side_sign in (-1.0, 1.0):
        g_prev_b = None
        g_prev_t = None
        m_prev = None
        for i in range(steps + 1):
            t = i / steps
            dist = start_r + t * length
            curve_lat = math.sin(t * math.pi) * (length * 0.07)
            st = t * t * (3.0 - 2.0 * t)
            z = z_start + (z_end - z_start) * st
            base_pt = dir_v * dist + perp_v * (curve_lat + side_sign * (half_w - 0.06)) + Vector((0.0, 0.0, z))
            top_pt = base_pt + Vector((0.0, 0.0, rail_h))

            vb = bm_rail_glass.verts.new(base_pt + Vector((0.0, 0.0, 0.04)))
            vt = bm_rail_glass.verts.new(top_pt - Vector((0.0, 0.0, 0.04)))
            if g_prev_b is not None:
                bm_rail_glass.faces.new((g_prev_b, vb, vt, g_prev_t))
            g_prev_b, g_prev_t = vb, vt

            # Pasamanos superior de aluminio
            if m_prev is not None:
                add_cylinder_segment(bm_rail_metal, m_prev, top_pt, 0.035, 0.035, segments=6)
            m_prev = top_pt

            # Postes metálicos cada 3 tramos
            if i % 3 == 0:
                add_cylinder_segment(bm_rail_metal, base_pt, top_pt, 0.028, 0.028, segments=6)

    # Pilares escultóricos de hormigón bajo la pasarela
    for t_pil in (0.35, 0.70):
        dist = start_r + t_pil * length
        curve_lat = math.sin(t_pil * math.pi) * (length * 0.07)
        st = t_pil * t_pil * (3.0 - 2.0 * t_pil)
        z = z_start + (z_end - z_start) * st
        p_top = dir_v * dist + perp_v * curve_lat + Vector((0.0, 0.0, z - 0.28))
        p_bot = Vector((p_top.x, p_top.y, -1.8))
        add_cylinder_segment(bm_slab, p_bot, p_top, 0.36, 0.26, segments=12)

    link_mesh_object(f"{prefix}_Pasarela_Hormigon", bm_slab, col, mat=mats["hormigon"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Pasarela_Vidrio", bm_rail_glass, col, mat=mats["vidrio"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Pasarela_Aluminio", bm_rail_metal, col, mat=mats["aluminio"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Pasarela_Luz", bm_light, col, mat=mats["luz"], parent=parent, smooth=True)


# =============================================================================
# 1. CÚPULA DE COLONIA HERO EN (-22, -26, 0.6) — LÁMINA 8
# =============================================================================

def build_hero_colony_dome(col, mats: dict):
    """
    Cúpula de Colonia Hero en (-22, -26, 0.6):
      - Base circular orgánica de 2 niveles en terrazas verdes (Ø 16.5, R = 8.25)
      - Anillos curvos de hormigón blanco con barandillas de vidrio
      - Tiras de iluminación cálida bajo los voladizos
      - Pasarela de acceso orgánica
      - Cúpula geodésica semiesférica (Ø 15.0, H = 6.8, icosphere subdiv 3 + WIREFRAME 0.07)
      - Bosque frondoso interior visible a través del cristal
    """
    parent = create_empty_parent("Cupula_Hero_Colonia", (-22.0, -26.0, 0.6), col)
    prefix = "Hero"
    wobble = 0.022
    segs = 72
    walkway_angle = math.radians(-42.0)  # Orientada hacia la cámara/río en primer plano

    # --- Base de 2 niveles en hormigón claro (con cimentación enterrada hasta Z=-1.4) ---
    bm_base = bmesh.new()

    # Cimentación + muro tambor Nivel 1 + voladizo curvo Nivel 1 (Ø 16.5 => R=8.25)
    add_profile_ring_to_bm(
        bm_base,
        profile_rz=[
            (7.45, -1.40),
            (7.65, 0.05),
            (7.55, 0.72),
            (8.25, 0.96),   # Voladizo exterior Nivel 1 (Ø 16.5)
            (8.25, 1.16),
            (8.05, 1.20),
            (6.95, 1.20),
            (6.95, 0.90),
            (7.45, 0.90),
        ],
        segments=segs,
        wobble=wobble,
        closed_profile=True,
    )

    # Muro tambor Nivel 2 + voladizo curvo Nivel 2 (R=7.85)
    add_profile_ring_to_bm(
        bm_base,
        profile_rz=[
            (7.15, 1.12),
            (7.22, 1.78),
            (7.85, 1.98),   # Voladizo exterior Nivel 2
            (7.85, 2.16),
            (7.62, 2.20),
            (7.35, 2.20),
            (7.35, 1.92),
            (7.15, 1.92),
        ],
        segments=segs,
        wobble=wobble * 0.5,
        closed_profile=True,
    )

    # Portal arqueado de entrada en la base de la pasarela
    portal_dir = Vector((math.cos(walkway_angle), math.sin(walkway_angle), 0.0))
    portal_perp = Vector((-math.sin(walkway_angle), math.cos(walkway_angle), 0.0))
    p_in = portal_dir * 7.25 + Vector((0.0, 0.0, 1.16))
    p_out = portal_dir * 8.45 + Vector((0.0, 0.0, 1.16))
    for side in (-1.0, 1.0):
        add_cylinder_segment(
            bm_base,
            p_in + portal_perp * (side * 1.15),
            p_in + portal_perp * (side * 1.15) + Vector((0.0, 0.0, 1.05)),
            0.22,
            0.18,
            segments=10,
        )
        add_cylinder_segment(
            bm_base,
            p_out + portal_perp * (side * 1.15),
            p_out + portal_perp * (side * 1.15) + Vector((0.0, 0.0, 0.95)),
            0.20,
            0.16,
            segments=10,
        )

    link_mesh_object(f"{prefix}_Base_Terrazas_Hormigon", bm_base, col, mat=mats["hormigon"], parent=parent, smooth=True)

    # --- Franjas de césped en las terrazas verdes Nivel 1 y Nivel 2 ---
    bm_grass = bmesh.new()
    # Terraza 1 (anillo ajardinado entre R 7.15 y 7.95 a Z = 1.18)
    add_profile_ring_to_bm(
        bm_grass,
        profile_rz=[
            (7.15, 1.16),
            (7.98, 1.16),
            (7.95, 1.24),
            (7.18, 1.24),
        ],
        segments=segs,
        wobble=wobble,
        closed_profile=True,
    )
    # Terraza 2 (borde verde exterior a la cúpula a Z = 2.18)
    add_profile_ring_to_bm(
        bm_grass,
        profile_rz=[
            (7.42, 2.15),
            (7.72, 2.15),
            (7.70, 2.23),
            (7.44, 2.23),
        ],
        segments=segs,
        wobble=wobble * 0.5,
        closed_profile=True,
    )
    link_mesh_object(f"{prefix}_Terrazas_Cesped", bm_grass, col, mat=mats["cesped"], parent=parent, smooth=True)

    # Vegetación en terrazas exteriores
    build_terrace_shrubs(
        f"{prefix}_T1",
        ring_radius=7.62,
        z_level=1.22,
        count=34,
        seed=101,
        wobble=wobble,
        col=col,
        mats=mats,
        parent=parent,
        skip_angle_center=walkway_angle,
        skip_half_width=0.22,
    )
    build_terrace_shrubs(
        f"{prefix}_T2",
        ring_radius=7.58,
        z_level=2.20,
        count=24,
        seed=102,
        wobble=wobble * 0.5,
        col=col,
        mats=mats,
        parent=parent,
    )

    # --- Barandillas de vidrio y pasamanos metálicos en ambos niveles ---
    bm_rail_g = bmesh.new()
    bm_rail_m = bmesh.new()
    for (r_rail, z_rail, w_fac, g_ang, g_hw) in (
        (8.16, 1.18, wobble, walkway_angle, 0.16),
        (7.78, 2.18, wobble * 0.5, None, 0.0),
    ):
        # Panel continuo de vidrio templado (con abertura en el acceso de la pasarela)
        add_profile_ring_to_bm(
            bm_rail_g,
            profile_rz=[
                (r_rail - 0.02, z_rail),
                (r_rail + 0.02, z_rail),
                (r_rail + 0.02, z_rail + 0.52),
                (r_rail - 0.02, z_rail + 0.52),
            ],
            segments=segs,
            wobble=w_fac,
            closed_profile=True,
            gap_angle=g_ang,
            gap_half_rad=g_hw,
        )
        # Pasamanos superior de aluminio
        add_profile_ring_to_bm(
            bm_rail_m,
            profile_rz=[
                (r_rail - 0.04, z_rail + 0.51),
                (r_rail + 0.04, z_rail + 0.51),
                (r_rail + 0.04, z_rail + 0.57),
                (r_rail - 0.04, z_rail + 0.57),
            ],
            segments=segs,
            wobble=w_fac,
            closed_profile=True,
            gap_angle=g_ang,
            gap_half_rad=g_hw,
        )
    link_mesh_object(f"{prefix}_Barandillas_Vidrio", bm_rail_g, col, mat=mats["vidrio"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Pasamanos_Aluminio", bm_rail_m, col, mat=mats["aluminio"], parent=parent, smooth=True)

    # --- Tiras de iluminación cálida bajo los voladizos de Nivel 1 y Nivel 2 ---
    bm_lights = bmesh.new()
    for (r_l, z_l, w_fac) in ((7.96, 0.88, wobble), (7.58, 1.88, wobble * 0.5)):
        add_profile_ring_to_bm(
            bm_lights,
            profile_rz=[
                (r_l - 0.08, z_l),
                (r_l + 0.08, z_l),
                (r_l + 0.08, z_l + 0.07),
                (r_l - 0.08, z_l + 0.07),
            ],
            segments=segs,
            wobble=w_fac,
            closed_profile=True,
        )
    link_mesh_object(f"{prefix}_Luces_Voladizos", bm_lights, col, mat=mats["luz"], parent=parent, smooth=True)

    # --- Pasarela de acceso ---
    build_access_walkway(
        prefix=prefix,
        start_r=7.90,
        length=9.5,
        width=2.1,
        z_start=1.18,
        z_end=-0.15,
        angle_rad=walkway_angle,
        col=col,
        mats=mats,
        parent=parent,
    )

    # --- Cúpula Geodésica Semiesférica (Ø 15.0 => R=7.5, H=6.8, subdiv=3, wireframe=0.07) ---
    z_dome_base = 2.15
    create_geodesic_dome_assembly(
        prefix=prefix,
        radius=7.5,
        height=6.8,
        z_base=z_dome_base,
        subdivisions=3,
        wire_thickness=0.07,
        col=col,
        mats=mats,
        parent=parent,
    )

    # --- Bosque frondoso interior ---
    build_interior_forest(
        prefix=prefix,
        dome_radius=7.5,
        dome_height=6.8,
        z_floor=z_dome_base + 0.02,
        num_trees=16,
        num_shrubs=28,
        seed=808,
        col=col,
        mats=mats,
        parent=parent,
    )


# =============================================================================
# 2. CÚPULA DE CRISTAL PRINCIPAL (TIPO A) EN (6, -12, 0.8)
# =============================================================================

def build_type_a_dome(col, mats: dict):
    """
    Cúpula de Cristal Principal (Tipo A) en (6, -12, 0.8):
      - Ø 13.5 (R = 6.75), H = 5.6
      - Zócalo circular ajardinado con voladizo, barandilla de vidrio y tira cálida
      - Malla geodésica metálica + cubierta de vidrio + bosque interior
    """
    parent = create_empty_parent("Cupula_TipoA_Principal", (6.0, -12.0, 0.8), col)
    prefix = "TipoA"
    dome_r = 6.75
    dome_h = 5.6
    segs = 64
    walkway_angle = math.radians(-135.0)

    # Zócalo circular ajardinado (hormigón claro)
    bm_base = bmesh.new()
    add_profile_ring_to_bm(
        bm_base,
        profile_rz=[
            (7.05, -1.40),
            (7.25, 0.05),
            (7.15, 0.82),
            (7.72, 1.04),   # Voladizo exterior
            (7.72, 1.24),
            (7.45, 1.28),
            (6.65, 1.28),
            (6.65, 1.00),
            (7.05, 1.00),
        ],
        segments=segs,
        wobble=0.012,
        closed_profile=True,
    )
    link_mesh_object(f"{prefix}_Zocalo_Hormigon", bm_base, col, mat=mats["hormigon"], parent=parent, smooth=True)

    # Franja ajardinada perimetral
    bm_grass = bmesh.new()
    add_profile_ring_to_bm(
        bm_grass,
        profile_rz=[
            (6.82, 1.24),
            (7.52, 1.24),
            (7.50, 1.32),
            (6.84, 1.32),
        ],
        segments=segs,
        wobble=0.012,
        closed_profile=True,
    )
    link_mesh_object(f"{prefix}_Zocalo_Cesped", bm_grass, col, mat=mats["cesped"], parent=parent, smooth=True)

    build_terrace_shrubs(
        f"{prefix}_Zocalo",
        ring_radius=7.22,
        z_level=1.30,
        count=28,
        seed=201,
        wobble=0.012,
        col=col,
        mats=mats,
        parent=parent,
        skip_angle_center=walkway_angle,
        skip_half_width=0.22,
    )

    # Barandilla de vidrio y pasamanos en el zócalo (abierta en la pasarela)
    bm_rg = bmesh.new()
    bm_rm = bmesh.new()
    add_profile_ring_to_bm(
        bm_rg,
        profile_rz=[
            (7.62, 1.26),
            (7.66, 1.26),
            (7.66, 1.74),
            (7.62, 1.74),
        ],
        segments=segs,
        wobble=0.012,
        closed_profile=True,
        gap_angle=walkway_angle,
        gap_half_rad=0.15,
    )
    add_profile_ring_to_bm(
        bm_rm,
        profile_rz=[
            (7.60, 1.73),
            (7.68, 1.73),
            (7.68, 1.79),
            (7.60, 1.79),
        ],
        segments=segs,
        wobble=0.012,
        closed_profile=True,
        gap_angle=walkway_angle,
        gap_half_rad=0.15,
    )
    link_mesh_object(f"{prefix}_Barandilla_Vidrio", bm_rg, col, mat=mats["vidrio"], parent=parent, smooth=True)
    link_mesh_object(f"{prefix}_Pasamanos_Aluminio", bm_rm, col, mat=mats["aluminio"], parent=parent, smooth=True)

    # Tira de luz cálida bajo el voladizo
    bm_luz = bmesh.new()
    add_profile_ring_to_bm(
        bm_luz,
        profile_rz=[
            (7.36, 0.94),
            (7.52, 0.94),
            (7.52, 1.01),
            (7.36, 1.01),
        ],
        segments=segs,
        wobble=0.012,
        closed_profile=True,
    )
    link_mesh_object(f"{prefix}_Luz_Zocalo", bm_luz, col, mat=mats["luz"], parent=parent, smooth=True)

    # Pasarela corta de acceso
    build_access_walkway(
        prefix=prefix,
        start_r=7.40,
        length=6.5,
        width=1.8,
        z_start=1.26,
        z_end=0.05,
        angle_rad=walkway_angle,
        col=col,
        mats=mats,
        parent=parent,
    )

    # Cúpula Geodésica (Ø 13.5, H 5.6)
    z_dome_base = 1.26
    create_geodesic_dome_assembly(
        prefix=prefix,
        radius=dome_r,
        height=dome_h,
        z_base=z_dome_base,
        subdivisions=3,
        wire_thickness=0.065,
        col=col,
        mats=mats,
        parent=parent,
    )

    # Bosque interior frondoso
    build_interior_forest(
        prefix=prefix,
        dome_radius=dome_r,
        dome_height=dome_h,
        z_floor=z_dome_base + 0.02,
        num_trees=13,
        num_shrubs=22,
        seed=404,
        col=col,
        mats=mats,
        parent=parent,
    )


# =============================================================================
# 3. CÚPULAS SECUNDARIAS (TIPOS B Y C) EN LAS COLINAS DEL ESTE
# =============================================================================

def build_secondary_dome(name: str, location, diameter: float, dome_type: str,
                         seed: int, col, mats: dict):
    """
    Construye una cúpula secundaria (Tipo B o Tipo C) adaptada a las laderas
    de las colinas del Este, con cimentación profunda, zócalo de hormigón claro,
    anillo de luz cálida, domo geodésico y vegetación interior.
    """
    radius = diameter * 0.5
    height = radius * (0.90 if dome_type == "B" else 0.94)
    subdivisions = 3 if dome_type == "B" else 2
    wire_thickness = 0.055 if dome_type == "B" else 0.048

    parent = create_empty_parent(name, location, col, rotation_z=(seed % 7) * 0.45)
    segs = 48

    # Zócalo con cimentación profunda (-2.2) para asentarse en colina sin flotar
    z_plinth_top = 0.85 if dome_type == "B" else 0.65
    outer_r = radius + (0.65 if dome_type == "B" else 0.48)

    bm_base = bmesh.new()
    add_profile_ring_to_bm(
        bm_base,
        profile_rz=[
            (radius + 0.20, -2.20),
            (radius + 0.32, 0.05),
            (radius + 0.25, z_plinth_top - 0.24),
            (outer_r, z_plinth_top - 0.10),
            (outer_r, z_plinth_top),
            (radius - 0.12, z_plinth_top),
            (radius - 0.12, z_plinth_top - 0.20),
            (radius + 0.20, z_plinth_top - 0.20),
        ],
        segments=segs,
        wobble=0.01,
        closed_profile=True,
    )
    link_mesh_object(f"{name}_Zocalo_Hormigon", bm_base, col, mat=mats["hormigon"], parent=parent, smooth=True)

    # Anillo ajardinado en el borde del zócalo
    bm_grass = bmesh.new()
    add_profile_ring_to_bm(
        bm_grass,
        profile_rz=[
            (radius + 0.06, z_plinth_top - 0.02),
            (outer_r - 0.08, z_plinth_top - 0.02),
            (outer_r - 0.10, z_plinth_top + 0.06),
            (radius + 0.08, z_plinth_top + 0.06),
        ],
        segments=segs,
        wobble=0.01,
        closed_profile=True,
    )
    link_mesh_object(f"{name}_Zocalo_Cesped", bm_grass, col, mat=mats["cesped"], parent=parent, smooth=True)

    # Tira de luz cálida bajo el voladizo del zócalo
    bm_luz = bmesh.new()
    r_luz = outer_r - 0.22
    z_luz = z_plinth_top - 0.18
    add_profile_ring_to_bm(
        bm_luz,
        profile_rz=[
            (r_luz - 0.06, z_luz),
            (r_luz + 0.06, z_luz),
            (r_luz + 0.06, z_luz + 0.06),
            (r_luz - 0.06, z_luz + 0.06),
        ],
        segments=segs,
        wobble=0.01,
        closed_profile=True,
    )
    link_mesh_object(f"{name}_Luz_Zocalo", bm_luz, col, mat=mats["luz"], parent=parent, smooth=True)

    # Barandilla de vidrio para Tipo B
    if dome_type == "B":
        bm_rg = bmesh.new()
        add_profile_ring_to_bm(
            bm_rg,
            profile_rz=[
                (outer_r - 0.08, z_plinth_top),
                (outer_r - 0.05, z_plinth_top),
                (outer_r - 0.05, z_plinth_top + 0.42),
                (outer_r - 0.08, z_plinth_top + 0.42),
            ],
            segments=segs,
            wobble=0.01,
            closed_profile=True,
        )
        link_mesh_object(f"{name}_Barandilla_Vidrio", bm_rg, col, mat=mats["vidrio"], parent=parent, smooth=True)

    # Cúpula Geodésica
    create_geodesic_dome_assembly(
        prefix=name,
        radius=radius,
        height=height,
        z_base=z_plinth_top,
        subdivisions=subdivisions,
        wire_thickness=wire_thickness,
        col=col,
        mats=mats,
        parent=parent,
    )

    # Bosque interior proporcionado al tamaño
    n_trees = 7 if dome_type == "B" else 5
    n_shrubs = 12 if dome_type == "B" else 9
    build_interior_forest(
        prefix=name,
        dome_radius=radius,
        dome_height=height,
        z_floor=z_plinth_top + 0.02,
        num_trees=n_trees,
        num_shrubs=n_shrubs,
        seed=seed,
        col=col,
        mats=mats,
        parent=parent,
    )


# =============================================================================
# PUNTO DE ENTRADA PRINCIPAL
# =============================================================================

def main():
    col = get_or_clean_collection("COL_Cupulas")
    mats = build_materials()

    # 1. Cúpula de Colonia Hero en (-22, -26, 0.6)
    build_hero_colony_dome(col, mats)

    # 2. Cúpula de Cristal Principal (Tipo A) en (6, -12, 0.8)
    build_type_a_dome(col, mats)

    # 3. 4 Cúpulas Secundarias (Tipos B y C) en las colinas del Este
    secondary_specs = [
        ("Cupula_TipoB_Este_01", (28.0, 6.0, 4.5), 7.5, "B", 301),
        ("Cupula_TipoB_Este_02", (36.0, 14.0, 6.2), 6.5, "B", 302),
        ("Cupula_TipoC_Este_01", (44.0, 4.0, 7.5), 5.5, "C", 303),
        ("Cupula_TipoC_Este_02", (24.0, 18.0, 4.8), 6.0, "C", 304),
    ]
    for name, loc, diam, dtype, seed in secondary_specs:
        build_secondary_dome(name, loc, diam, dtype, seed, col, mats)

    print(
        f"[Utopia 02] COL_Cupulas creada correctamente con "
        f"{len(col.objects)} objetos (Hero + Tipo A + 4 secundarias Este)."
    )


if __name__ == "__main__":
    main()
