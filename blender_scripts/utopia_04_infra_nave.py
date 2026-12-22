"""
Ciudad Utopía Solarpunk — Módulo 04: Infraestructura, Flora y Nave Espacial
Blender 5.3.1 (escala 1:10)

Elementos construidos (Láminas 2, 5, 7 y 9):
  1. COL_Puentes    : 3 puentes arqueados blancos sobre el río (arco parabólico H=4.5,
                      10 tirantes verticales finos, franja verde central, 2 pilas en el agua).
  2. COL_Vialidad   : 2 carreteras en terraza curvas en S en la colina derecha con curvas
                      Bézier biseladas, parapetos blancos, terraza verde y tira LED cálida.
  3. COL_Vegetacion : 1 prototipo de Árbol Paraguas (tronco nudoso con raíces expuestas,
                      ramificación principal, copa ancha plana de 6 lóbulos y lianas colgantes)
                      instanciado 55 veces con distribución determinista.
  4. COL_Naves      : Nave Espacial Componente 7 · Acabado 3 Templado-Fresco (delta alargada
                      L=12.0, E=8.6, H=2.8 escalada a 0.85) en (28, 22, 34) mirando a (-1, 0.3, 0.15),
                      doble tobera iónica cian (Emissive 8.0) y estela translúcida.

Sistema de coordenadas compartido:
  Z = 0 nivel del río | Cámara en (-42, -78, 18) mirando a (8, 40, 8).
"""

import bpy
import bmesh
import math
import random
from mathutils import Vector, Matrix, Euler


# =============================================================================
# UTILIDADES GENERALES (BLENDER 5.3 COMPATIBLE)
# =============================================================================

def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def get_or_create_collection(name: str) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link_to_collection(obj: bpy.types.Object, col: bpy.types.Collection):
    if obj.name not in col.objects:
        col.objects.link(obj)


def set_bsdf_input(bsdf, name: str, value):
    if bsdf is not None and name in bsdf.inputs:
        bsdf.inputs[name].default_value = value


def set_mesh_smooth(mesh: bpy.types.Mesh, smooth: bool = True):
    n_polys = len(mesh.polygons)
    if n_polys > 0:
        mesh.polygons.foreach_set("use_smooth", [smooth] * n_polys)


def create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    col: bpy.types.Collection,
    materials=None,
    smooth: bool = True,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    parent=None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    set_mesh_smooth(mesh, smooth)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if materials:
        for mat in materials:
            if mat is not None:
                obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    link_to_collection(obj, col)
    return obj


def add_cylinder_between(
    bm: bmesh.types.BMesh,
    p1: Vector,
    p2: Vector,
    r1: float,
    r2: float,
    segments: int = 8,
    mat_index: int = 0,
    cap_ends: bool = True,
):
    """Crea un cilindro/tronco cónico entre p1 y p2 en el bmesh dado."""
    vec = p2 - p1
    length = vec.length
    if length < 1e-6:
        return
    mid = (p1 + p2) * 0.5
    quat = Vector((0.0, 0.0, 1.0)).rotation_difference(vec.normalized())
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=length,
        matrix=mat,
    )
    verts_set = set(res["verts"])
    for f in bm.faces:
        if all(v in verts_set for v in f.verts):
            f.material_index = mat_index


def add_tube_along_points(
    bm: bmesh.types.BMesh,
    points,
    radii,
    segments: int = 10,
    mat_index: int = 0,
    cap_start: bool = True,
    cap_end: bool = True,
):
    """Genera un tubo continuo suavizado siguiendo una lista de puntos y radios."""
    n = len(points)
    if n < 2:
        return

    rings = []
    up_ref = Vector((0.0, 0.0, 1.0))

    for i in range(n):
        p = points[i]
        if i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == n - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()

        if tangent.length < 1e-6:
            tangent = Vector((0.0, 0.0, 1.0))

        ref = up_ref if abs(tangent.dot(up_ref)) < 0.95 else Vector((1.0, 0.0, 0.0))
        normal = tangent.cross(ref).normalized()
        binormal = tangent.cross(normal).normalized()

        r = radii[i]
        ring = []
        for s in range(segments):
            ang = (2.0 * math.pi * s) / segments
            offset = (normal * math.cos(ang) + binormal * math.sin(ang)) * r
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        r_a = rings[i]
        r_b = rings[i + 1]
        for s in range(segments):
            s_next = (s + 1) % segments
            try:
                f = bm.faces.new((r_a[s], r_a[s_next], r_b[s_next], r_b[s]))
                f.material_index = mat_index
            except ValueError:
                pass

    if cap_start:
        try:
            f = bm.faces.new(list(reversed(rings[0])))
            f.material_index = mat_index
        except ValueError:
            pass
    if cap_end:
        try:
            f = bm.faces.new(rings[-1])
            f.material_index = mat_index
        except ValueError:
            pass


# =============================================================================
# MATERIALES (BLENDER 5.3 SOCKET-SAFE)
# =============================================================================

def make_principled_material(
    name: str,
    color_hex: str,
    roughness: float = 0.45,
    metallic: float = 0.0,
    emission_hex: str = None,
    emission_strength: float = 0.0,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.1,
    subsurface_weight: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (300, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)

    set_bsdf_input(bsdf, "Base Color", hex_to_rgba(color_hex, 1.0))
    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Coat Weight", coat_weight)
    set_bsdf_input(bsdf, "Coat Roughness", coat_roughness)
    set_bsdf_input(bsdf, "Subsurface Weight", subsurface_weight)
    set_bsdf_input(bsdf, "Alpha", alpha)

    if emission_hex and emission_strength > 0.0:
        set_bsdf_input(bsdf, "Emission Color", hex_to_rgba(emission_hex, 1.0))
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_bark_material(name: str = "Mat_Corteza_Paraguas") -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (550, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (250, 0)

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-600, 0)

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.location = (-400, 0)
    if "Scale" in mapping.inputs:
        mapping.inputs["Scale"].default_value = (4.0, 4.0, 1.2)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-200, 100)
    if "Scale" in noise.inputs:
        noise.inputs["Scale"].default_value = 9.0
    if "Detail" in noise.inputs:
        noise.inputs["Detail"].default_value = 8.0
    if "Roughness" in noise.inputs:
        noise.inputs["Roughness"].default_value = 0.65

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (0, 140)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = hex_to_rgba("#382B20")
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = hex_to_rgba("#635140")

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (20, -140)
    if "Strength" in bump.inputs:
        bump.inputs["Strength"].default_value = 0.35
    if "Distance" in bump.inputs:
        bump.inputs["Distance"].default_value = 0.08

    set_bsdf_input(bsdf, "Roughness", 0.86)
    set_bsdf_input(bsdf, "Metallic", 0.0)

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    if "Normal" in bsdf.inputs:
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_foliage_material(
    name: str = "Mat_Follaje_Paraguas",
    dark_hex: str = "#2E5B24",
    light_hex: str = "#5E9238",
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (300, 0)

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    geom.location = (-550, 220)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-350, 220)

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-550, -80)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-350, -80)
    if "Scale" in noise.inputs:
        noise.inputs["Scale"].default_value = 6.5
    if "Detail" in noise.inputs:
        noise.inputs["Detail"].default_value = 6.0

    # Combinar componente Z de normal (luz cenital) con ruido orgánico
    math_mix = nt.nodes.new("ShaderNodeMath")
    math_mix.operation = "MULTIPLY_ADD"
    math_mix.location = (-140, 120)
    math_mix.inputs[1].default_value = 0.55

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (40, 140)
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = hex_to_rgba(dark_hex)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = hex_to_rgba(light_hex)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (60, -140)
    if "Strength" in bump.inputs:
        bump.inputs["Strength"].default_value = 0.25
    if "Distance" in bump.inputs:
        bump.inputs["Distance"].default_value = 0.05

    set_bsdf_input(bsdf, "Roughness", 0.58)
    set_bsdf_input(bsdf, "Subsurface Weight", 0.18)

    nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], math_mix.inputs[0])
    nt.links.new(noise.outputs["Fac"], math_mix.inputs[2])
    nt.links.new(math_mix.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    if "Normal" in bsdf.inputs:
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_ion_trail_material(name: str = "Mat_Nave_Estela") -> bpy.types.Material:
    """Material translúcido emisivo cian con desvanecimiento longitudinal por UV."""
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (620, 0)

    mix_shader = nt.nodes.new("ShaderNodeMixShader")
    mix_shader.location = (380, 0)

    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.location = (120, 120)

    emiss = nt.nodes.new("ShaderNodeEmission")
    emiss.location = (120, -80)
    if "Color" in emiss.inputs:
        emiss.inputs["Color"].default_value = hex_to_rgba("#6BE0FF")
    if "Strength" in emiss.inputs:
        emiss.inputs["Strength"].default_value = 3.2

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-560, 0)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-360, 0)

    # UV.x va de 1.0 (junto a la tobera) a 0.0 (cola de la estela)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-140, 100)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.55, 0.55, 0.55, 1.0)

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.location = (-360, -180)
    if "Blend" in lw.inputs:
        lw.inputs["Blend"].default_value = 0.35

    inv = nt.nodes.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.location = (-140, -180)
    inv.inputs[0].default_value = 1.0

    mult = nt.nodes.new("ShaderNodeMath")
    mult.operation = "MULTIPLY"
    mult.location = (120, 240)

    nt.links.new(tex_coord.outputs["UV"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["X"], ramp.inputs["Fac"])
    nt.links.new(lw.outputs["Facing"], inv.inputs[1])
    nt.links.new(ramp.outputs["Color"], mult.inputs[0])
    nt.links.new(inv.outputs["Value"], mult.inputs[1])

    nt.links.new(mult.outputs["Value"], mix_shader.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix_shader.inputs[1])
    nt.links.new(emiss.outputs["Emission"], mix_shader.inputs[2])
    nt.links.new(mix_shader.outputs["Shader"], out.inputs["Surface"])

    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def create_all_materials() -> dict:
    return {
        # Puentes & Vialidad
        "hormigon_blanco": make_principled_material(
            "Mat_Hormigon_Blanco", "#F0F2F4", roughness=0.42, metallic=0.05
        ),
        "acero_blanco": make_principled_material(
            "Mat_Acero_Blanco", "#F4F7FA", roughness=0.24, metallic=0.35, coat_weight=0.2
        ),
        "tirante_acero": make_principled_material(
            "Mat_Tirante_Acero", "#DCE2E8", roughness=0.22, metallic=0.78
        ),
        "calzada_clara": make_principled_material(
            "Mat_Calzada_Solarpunk", "#D5D9DC", roughness=0.65, metallic=0.02
        ),
        "verde_infra": make_foliage_material(
            "Mat_Verde_Infraestructura", "#2E5B24", "#5E9238"
        ),
        "luz_calida": make_principled_material(
            "Mat_Luz_Calida_Vial",
            "#FFE0A3",
            roughness=0.2,
            emission_hex="#FFC970",
            emission_strength=6.5,
        ),
        "pila_base": make_principled_material(
            "Mat_Pila_Agua", "#C7CDD1", roughness=0.58, metallic=0.05
        ),
        # Flora (Árboles Paraguas)
        "corteza_paraguas": make_bark_material("Mat_Corteza_Paraguas"),
        "follaje_paraguas": make_foliage_material(
            "Mat_Follaje_Paraguas", "#2E5B24", "#5E9238"
        ),
        # Nave Espacial Componente 7 · Acabado 3 Templado-Fresco
        "nave_blanco": make_principled_material(
            "Mat_Nave_BlancoPerla", "#F2F3F5", roughness=0.35, metallic=0.15, coat_weight=0.25
        ),
        "nave_gris": make_principled_material(
            "Mat_Nave_GrisSecundario", "#C8CDD3", roughness=0.38, metallic=0.22
        ),
        "nave_menta": make_principled_material(
            "Mat_Nave_MentaSalvia", "#8FB5A6", roughness=0.30, metallic=0.20, coat_weight=0.30
        ),
        "nave_carbon": make_principled_material(
            "Mat_Nave_Carbon", "#2B3038", roughness=0.45, metallic=0.65
        ),
        "nave_cabina": make_principled_material(
            "Mat_Nave_Cabina", "#1A2A44", roughness=0.08, metallic=0.15, coat_weight=1.0, coat_roughness=0.04
        ),
        "nave_ion": make_principled_material(
            "Mat_Nave_IonCian",
            "#4ECFFF",
            roughness=0.15,
            emission_hex="#4ECFFF",
            emission_strength=8.0,
        ),
        "nave_estela": make_ion_trail_material("Mat_Nave_Estela"),
    }


# =============================================================================
# 1. PUENTES ARQUEADOS BLANCOS (COL_Puentes — Lámina 2)
# =============================================================================

def build_single_bridge(
    name: str,
    location: tuple,
    length: float,
    rot_z: float,
    col: bpy.types.Collection,
    mats: dict,
):
    """Construye un puente arqueado blanco solarpunk completo con:
    - Tablero blanco suavemente abombado con parapetos esbeltos
    - Franja verde central con vegetación continua
    - Doble arco parabólico esbelto de acero blanco (H = 4.5 m)
    - 10 pares de tirantes verticales finos
    - 2 pilas hidrodinámicas sumergidas en el agua
    """
    parent = bpy.data.objects.new(name, None)
    parent.empty_display_type = "PLAIN_AXES"
    parent.empty_display_size = 1.5
    parent.location = location
    parent.rotation_euler = (0.0, 0.0, rot_z)
    link_to_collection(parent, col)

    half_l = length * 0.5
    deck_w = 3.6
    arch_h = 4.5
    camber_h = 0.42

    def deck_z(x: float) -> float:
        t = x / half_l
        return camber_h * (1.0 - t * t)

    def arch_z(x: float) -> float:
        t = x / (half_l * 0.94)
        return max(-0.45, arch_h * (1.0 - t * t))

    def arch_y(x: float, side: float) -> float:
        # Inclinación elegante hacia el interior en la clave del arco
        t = x / (half_l * 0.94)
        crest_factor = max(0.0, 1.0 - t * t)
        return side * (deck_w * 0.48 - 0.42 * crest_factor)

    # --- A. Tablero blanco + parapetos + franja verde central ---
    bm_deck = bmesh.new()
    n_seg = 28
    # Perfil transversal del tablero (y, z) en sentido antihorario
    # Incluye alero aerodinámico inferior y parapetos laterales
    hw = deck_w * 0.5
    profile = [
        (-hw - 0.14, 0.06),
        (-hw - 0.14, 0.48),  # Parapeto exterior izq
        (-hw + 0.04, 0.48),
        (-hw + 0.06, 0.14),  # Calzada izq
        (-0.36, 0.14),       # Borde jardinera central izq
        (-0.36, 0.24),
        (0.36, 0.24),        # Borde jardinera central der
        (0.36, 0.14),
        (hw - 0.06, 0.14),   # Calzada der
        (hw - 0.04, 0.48),
        (hw + 0.14, 0.48),   # Parapeto exterior der
        (hw + 0.14, 0.06),
        (hw - 0.45, -0.34),  # Sofito inclinado der
        (-hw + 0.45, -0.34), # Sofito inclinado izq
    ]
    n_prof = len(profile)
    deck_rings = []
    for i in range(n_seg + 1):
        x = -half_l + (length * i / n_seg)
        zc = deck_z(x)
        ring = [bm_deck.verts.new((x, py, zc + pz)) for (py, pz) in profile]
        deck_rings.append(ring)

    # Índices de material: 0=hormigon_blanco, 1=calzada_clara, 2=verde_infra
    for i in range(n_seg):
        r0 = deck_rings[i]
        r1 = deck_rings[i + 1]
        for j in range(n_prof):
            jn = (j + 1) % n_prof
            f = bm_deck.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            if j in (3, 7):
                f.material_index = 1  # Carriles de rodadura
            elif j == 5:
                f.material_index = 2  # Franja central verde base
            else:
                f.material_index = 0  # Estructura blanca

    # Tapas extremas del tablero
    bm_deck.faces.new(list(reversed(deck_rings[0]))).material_index = 0
    bm_deck.faces.new(deck_rings[-1]).material_index = 0

    # Seto/follaje abombado en la franja verde central
    rng = random.Random(int(abs(location[0] * 100 + location[1] * 17)))
    n_bush = int(length * 1.4)
    for k in range(n_bush):
        u = (k + 0.5) / n_bush
        bx = -half_l * 0.94 + u * (length * 0.94)
        bz = deck_z(bx) + 0.30
        rx = rng.uniform(0.32, 0.55)
        ry = rng.uniform(0.24, 0.34)
        rz = rng.uniform(0.16, 0.28)
        mat_b = (
            Matrix.Translation((bx, rng.uniform(-0.06, 0.06), bz))
            @ Matrix.Diagonal((rx, ry, rz, 1.0))
        )
        res = bmesh.ops.create_icosphere(bm_deck, subdivisions=2, radius=1.0, matrix=mat_b)
        vset = set(res["verts"])
        for f in bm_deck.faces:
            if all(v in vset for v in f.verts):
                f.material_index = 2

    create_mesh_object(
        f"{name}_Tablero",
        bm_deck,
        col,
        materials=[mats["hormigon_blanco"], mats["calzada_clara"], mats["verde_infra"]],
        smooth=True,
        parent=parent,
    )

    # --- B. Doble Arco Parabólico (H=4.5) + Arriostramientos + 10 Tirantes ---
    bm_arch = bmesh.new()
    arch_span = length * 0.94
    arch_half = arch_span * 0.5
    n_arch_pts = 32

    for side in (-1.0, 1.0):
        pts = []
        rads = []
        for i in range(n_arch_pts + 1):
            x = -arch_half + arch_span * (i / n_arch_pts)
            t = abs(x) / arch_half
            pts.append(Vector((x, arch_y(x, side), arch_z(x))))
            # Más robusto en los arranques, esbelto en la clave
            rads.append(0.16 + 0.10 * (t * t))
        add_tube_along_points(bm_arch, pts, rads, segments=12, mat_index=0)

    # 3 riostras transversales superiores entre ambos arcos
    for frac in (-0.28, 0.0, 0.28):
        x = frac * arch_half
        p_l = Vector((x, arch_y(x, -1.0), arch_z(x)))
        p_r = Vector((x, arch_y(x, 1.0), arch_z(x)))
        add_cylinder_between(bm_arch, p_l, p_r, 0.085, 0.085, segments=10, mat_index=0)

    # 10 tirantes verticales finos (10 estaciones a lo largo del vano, en ambos lados)
    n_cables = 10
    for k in range(n_cables):
        frac = -0.82 + 1.64 * (k / (n_cables - 1))
        x = frac * arch_half
        z_bot = deck_z(x) + 0.20
        z_top = arch_z(x)
        if z_top - z_bot > 0.35:
            for side in (-1.0, 1.0):
                p_bot = Vector((x, side * (hw - 0.02), z_bot))
                p_top = Vector((x, arch_y(x, side), z_top))
                add_cylinder_between(bm_arch, p_bot, p_top, 0.028, 0.028, segments=8, mat_index=1)
                # Collarín de anclaje en el tablero
                add_cylinder_between(
                    bm_arch,
                    p_bot,
                    p_bot + Vector((0.0, 0.0, 0.14)),
                    0.065,
                    0.055,
                    segments=8,
                    mat_index=0,
                )

    create_mesh_object(
        f"{name}_Arco_Tirantes",
        bm_arch,
        col,
        materials=[mats["acero_blanco"], mats["tirante_acero"]],
        smooth=True,
        parent=parent,
    )

    # --- C. 2 Pilas Hidrodinámicas en el Agua + Estribos de Orilla ---
    bm_piers = bmesh.new()
    pier_x_offset = half_l * 0.58
    for sx in (-1.0, 1.0):
        px = sx * pier_x_offset
        z_top = deck_z(px) - 0.28
        z_mid = -0.65
        z_bot = -2.20  # Sumergido bajo Z=0

        # Fuste elíptico hidrodinámico (orientado con la corriente del río en Y)
        ring_specs = [
            (z_bot, 0.62, 1.95),
            (z_mid, 0.56, 1.85),
            (z_top - 0.35, 0.48, 1.68),
            (z_top, 0.65, 1.88),  # Capitel acampanado bajo el tablero
        ]
        pier_rings = []
        segs = 16
        for rz, rx, ry in ring_specs:
            ring = []
            for s in range(segs):
                a = 2.0 * math.pi * s / segs
                ring.append(bm_piers.verts.new((px + math.cos(a) * rx, math.sin(a) * ry, rz)))
            pier_rings.append(ring)

        for i in range(len(pier_rings) - 1):
            ra, rb = pier_rings[i], pier_rings[i + 1]
            m_idx = 1 if i == 0 else 0
            for s in range(segs):
                sn = (s + 1) % segs
                f = bm_piers.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.material_index = m_idx
        bm_piers.faces.new(list(reversed(pier_rings[0]))).material_index = 1
        bm_piers.faces.new(pier_rings[-1]).material_index = 0

        # Estribo compacto en cada extremo del puente para anclar en las orillas
        ax = sx * (half_l + 0.55)
        abut_mat = (
            Matrix.Translation((ax, 0.0, -0.55))
            @ Matrix.Diagonal((1.4, deck_w + 0.35, 1.6, 1.0))
        )
        res = bmesh.ops.create_cube(bm_piers, size=1.0, matrix=abut_mat)
        vset = set(res["verts"])
        for f in bm_piers.faces:
            if all(v in vset for v in f.verts):
                f.material_index = 0

    create_mesh_object(
        f"{name}_Pilas",
        bm_piers,
        col,
        materials=[mats["hormigon_blanco"], mats["pila_base"]],
        smooth=True,
        parent=parent,
    )


def build_puentes(col_puentes: bpy.types.Collection, mats: dict):
    specs = [
        ("Puente_Arqueado_01_Sur", (-8.0, -42.0, 0.8), 24.0, 0.15),
        ("Puente_Arqueado_02_Centro", (-4.0, -18.0, 0.8), 22.0, -0.18),
        ("Puente_Arqueado_03_Norte", (-12.0, 8.0, 0.8), 26.0, 0.10),
    ]
    for name, loc, length, rot_z in specs:
        build_single_bridge(name, loc, length, rot_z, col_puentes, mats)


# =============================================================================
# 2. CARRETERAS EN TERRAZA (COL_Vialidad — Láminas 2 y 5)
# =============================================================================

def create_rect_bevel_profile(name: str, width: float, height: float, chamfer: float = 0.06):
    """Crea un perfil 2D simétrico en X e Y (robusto ante orientación Z_UP) sin enlazar a la escena."""
    curve_data = bpy.data.curves.new(name, type="CURVE")
    curve_data.dimensions = "2D"
    spline = curve_data.splines.new("POLY")

    hw = width * 0.5
    hh = height * 0.5
    c = min(chamfer, hw * 0.4, hh * 0.4)
    pts = [
        (-hw + c, -hh),
        (hw - c, -hh),
        (hw, -hh + c),
        (hw, hh - c),
        (hw - c, hh),
        (-hw + c, hh),
        (-hw, hh - c),
        (-hw, -hh + c),
    ]
    spline.points.add(len(pts) - 1)
    for i, (px, py) in enumerate(pts):
        spline.points[i].co = (px, py, 0.0, 1.0)
    spline.use_cyclic_u = True

    prof_obj = bpy.data.objects.new(name, curve_data)
    return prof_obj


def offset_curve_points(ctrl_pts, lateral_offset: float, z_offset: float):
    """Desplaza lateralmente (en XY) y verticalmente (en Z) los puntos de control de una curva."""
    out = []
    n = len(ctrl_pts)
    for i in range(n):
        p = Vector(ctrl_pts[i])
        if i == 0:
            t = Vector(ctrl_pts[1]) - p
        elif i == n - 1:
            t = p - Vector(ctrl_pts[-2])
        else:
            t = Vector(ctrl_pts[i + 1]) - Vector(ctrl_pts[i - 1])
        t_xy = Vector((t.x, t.y, 0.0))
        if t_xy.length < 1e-6:
            t_xy = Vector((0.0, 1.0, 0.0))
        t_xy.normalize()
        # Vector hacia la izquierda (lado del valle/cámara al avanzar hacia +Y)
        left = Vector((-t_xy.y, t_xy.x, 0.0))
        out.append(p + left * lateral_offset + Vector((0.0, 0.0, z_offset)))
    return out


def create_bezier_ribbon_curve(
    name: str,
    points,
    col: bpy.types.Collection,
    material: bpy.types.Material,
    bevel_profile=None,
    bevel_depth: float = 0.0,
    bevel_res: int = 4,
    parent=None,
) -> bpy.types.Object:
    curve_data = bpy.data.curves.new(f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 28
    curve_data.twist_mode = "Z_UP"
    curve_data.use_fill_caps = True

    if bevel_profile is not None:
        curve_data.bevel_mode = "OBJECT"
        curve_data.bevel_object = bevel_profile
    elif bevel_depth > 0.0:
        curve_data.bevel_mode = "ROUND"
        curve_data.bevel_depth = bevel_depth
        curve_data.bevel_resolution = bevel_res

    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, pt in enumerate(points):
        bp = spline.bezier_points[i]
        bp.co = Vector(pt)
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"

    if material is not None:
        curve_data.materials.append(material)

    obj = bpy.data.objects.new(name, curve_data)
    if parent is not None:
        obj.parent = parent
    link_to_collection(obj, col)
    return obj


def sample_catmull_rom(points, samples_per_seg: int = 8):
    """Muestrea suavemente la trayectoria en S para colocar pilares y arbustos en la terraza."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    if n < 2:
        return pts
    ext = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    sampled = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            sampled.append(pos)
    sampled.append(pts[-1])
    return sampled


def build_terraced_road(
    name: str,
    ctrl_pts,
    col: bpy.types.Collection,
    mats: dict,
    profiles: dict,
    seed: int,
):
    parent = bpy.data.objects.new(name, None)
    parent.empty_display_type = "PLAIN_AXES"
    parent.empty_display_size = 1.2
    link_to_collection(parent, col)

    # 1. Calzada principal biselada (curva Bézier 3D)
    create_bezier_ribbon_curve(
        f"{name}_Calzada",
        ctrl_pts,
        col,
        mats["calzada_clara"],
        bevel_profile=profiles["deck"],
        parent=parent,
    )

    # 2. Losa estructural blanca inferior (voladizo escultórico)
    slab_pts = offset_curve_points(ctrl_pts, 0.0, -0.26)
    create_bezier_ribbon_curve(
        f"{name}_LosaBlanca",
        slab_pts,
        col,
        mats["hormigon_blanco"],
        bevel_profile=profiles["slab"],
        parent=parent,
    )

    # 3. Parapetos blancos izquierdo (valle) y derecho (colina)
    parapet_l = offset_curve_points(ctrl_pts, 1.62, 0.42)
    parapet_r = offset_curve_points(ctrl_pts, -1.62, 0.42)
    create_bezier_ribbon_curve(
        f"{name}_Parapeto_Valle",
        parapet_l,
        col,
        mats["hormigon_blanco"],
        bevel_profile=profiles["parapet"],
        parent=parent,
    )
    create_bezier_ribbon_curve(
        f"{name}_Parapeto_Colina",
        parapet_r,
        col,
        mats["hormigon_blanco"],
        bevel_profile=profiles["parapet"],
        parent=parent,
    )

    # 4. Franja de terraza verde exterior (lado valle/cámara)
    planter_pts = offset_curve_points(ctrl_pts, 2.22, -0.10)
    create_bezier_ribbon_curve(
        f"{name}_JardineraBlanca",
        planter_pts,
        col,
        mats["hormigon_blanco"],
        bevel_profile=profiles["planter"],
        parent=parent,
    )
    green_pts = offset_curve_points(ctrl_pts, 2.22, 0.22)
    create_bezier_ribbon_curve(
        f"{name}_TerrazaVerde",
        green_pts,
        col,
        mats["verde_infra"],
        bevel_profile=profiles["green"],
        parent=parent,
    )

    # 5. Tira de iluminación cálida bajo el borde exterior
    led_pts = offset_curve_points(ctrl_pts, 2.45, -0.34)
    create_bezier_ribbon_curve(
        f"{name}_LuzCalida",
        led_pts,
        col,
        mats["luz_calida"],
        bevel_depth=0.075,
        bevel_res=4,
        parent=parent,
    )

    # 6. Pilares estructurales esbeltos + arbustos orgánicos en la terraza verde
    sampled = sample_catmull_rom(ctrl_pts, samples_per_seg=8)
    green_sampled = sample_catmull_rom(green_pts, samples_per_seg=8)

    bm_struct = bmesh.new()
    # Pilares cada 4 muestras
    for idx in range(1, len(sampled) - 1, 4):
        p = sampled[idx]
        p_top = p + Vector((0.0, 0.0, -0.42))
        p_bot = p + Vector((0.0, 0.0, -5.8))
        add_cylinder_between(bm_struct, p_bot, p_top, 0.42, 0.58, segments=10, mat_index=0)
        # Costilla transversal en voladizo hacia la terraza
        if idx < len(green_sampled):
            p_edge = green_sampled[idx] + Vector((0.0, 0.0, -0.52))
            add_cylinder_between(bm_struct, p_top + Vector((0.0, 0.0, -0.5)), p_edge, 0.18, 0.14, segments=8, mat_index=0)

    # Macizos vegetales orgánicos a lo largo de la terraza verde
    rng = random.Random(seed)
    for idx in range(0, len(green_sampled), 2):
        gp = green_sampled[idx]
        rx = rng.uniform(0.38, 0.65)
        ry = rng.uniform(0.38, 0.65)
        rz = rng.uniform(0.24, 0.45)
        mat_b = (
            Matrix.Translation(gp + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0.16)))
            @ Matrix.Diagonal((rx, ry, rz, 1.0))
        )
        res = bmesh.ops.create_icosphere(bm_struct, subdivisions=2, radius=1.0, matrix=mat_b)
        vset = set(res["verts"])
        for f in bm_struct.faces:
            if all(v in vset for v in f.verts):
                f.material_index = 1

    create_mesh_object(
        f"{name}_Pilares_Vegetacion",
        bm_struct,
        col,
        materials=[mats["hormigon_blanco"], mats["verde_infra"]],
        smooth=True,
        parent=parent,
    )


def build_carreteras_terraza(col_vialidad: bpy.types.Collection, mats: dict):
    profiles = {
        "deck": create_rect_bevel_profile("Prof_Via_Calzada", width=3.15, height=0.34, chamfer=0.05),
        "slab": create_rect_bevel_profile("Prof_Via_Losa", width=3.70, height=0.36, chamfer=0.12),
        "parapet": create_rect_bevel_profile("Prof_Via_Parapeto", width=0.22, height=0.58, chamfer=0.05),
        "planter": create_rect_bevel_profile("Prof_Via_Jardinera", width=1.05, height=0.40, chamfer=0.08),
        "green": create_rect_bevel_profile("Prof_Via_Verde", width=0.88, height=0.32, chamfer=0.12),
    }

    # Vía 1: Curva en S principal según coordenadas exactas de especificación
    road_1_pts = [
        (22.0, -46.0, 3.5),
        (36.0, -34.0, 6.2),
        (32.0, -22.0, 7.8),
        (44.0, -16.0, 9.0),
    ]
    # Vía 2: Terraza superior serpenteante en S sobre la colina derecha
    road_2_pts = [
        (27.0, -52.0, 6.8),
        (42.0, -38.5, 9.6),
        (38.0, -25.5, 11.4),
        (51.0, -14.5, 13.0),
    ]

    build_terraced_road("Via_Terraza_01_Inferior", road_1_pts, col_vialidad, mats, profiles, seed=501)
    build_terraced_road("Via_Terraza_02_Superior", road_2_pts, col_vialidad, mats, profiles, seed=502)


# =============================================================================
# 3. ÁRBOLES PARAGUAS (COL_Vegetacion — Lámina 9)
# =============================================================================

def create_umbrella_tree_prototype_mesh(mats: dict) -> bpy.types.Mesh:
    """Crea 1 prototipo de malla de Árbol Paraguas fiel a la Lámina 9:
    - Tronco curvo nudoso con raíces expuestas
    - 1 ramificación principal abriéndose bajo la copa
    - Copa ancha plana irregular de 6 lóbulos
    - Vides/lianas colgantes finas
    Materiales: [0] Mat_Corteza_Paraguas, [1] Mat_Follaje_Paraguas.
    """
    bm = bmesh.new()
    rng = random.Random(9009)

    # --- A. Raíces expuestas (5 raíces curvas agarrando el suelo) ---
    n_roots = 5
    for r_idx in range(n_roots):
        ang = (2.0 * math.pi * r_idx / n_roots) + rng.uniform(-0.22, 0.22)
        dir_v = Vector((math.cos(ang), math.sin(ang), 0.0))
        pts = [
            Vector((0.0, 0.0, 0.55)) + dir_v * 0.14,
            dir_v * 0.52 + Vector((0.0, 0.0, 0.24)),
            dir_v * 0.96 + Vector((0.0, 0.0, 0.02)),
            dir_v * 1.32 + Vector((0.0, 0.0, -0.28)),
        ]
        rads = [0.22, 0.15, 0.09, 0.035]
        add_tube_along_points(bm, pts, rads, segments=7, mat_index=0)

    # --- B. Tronco curvo nudoso principal (z = -0.2 a 2.55) ---
    trunk_pts = [
        Vector((0.00, 0.00, -0.25)),
        Vector((0.06, -0.04, 0.45)),
        Vector((0.20, 0.06, 1.15)),
        Vector((0.10, 0.16, 1.85)),
        Vector((-0.04, 0.10, 2.48)),  # Horquilla principal
    ]
    trunk_rads = [0.40, 0.31, 0.27, 0.24, 0.22]
    add_tube_along_points(bm, trunk_pts, trunk_rads, segments=10, mat_index=0)

    # Pequeño nudo orgánico en el tronco
    knot_mat = Matrix.Translation((0.22, 0.08, 1.30)) @ Matrix.Diagonal((0.14, 0.12, 0.16, 1.0))
    res_k = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=knot_mat)
    kset = set(res_k["verts"])
    for f in bm.faces:
        if all(v in kset for v in f.verts):
            f.material_index = 0

    # --- C. 1 Ramificación principal abriéndose en 2 brazos y 6 sub-ramas hacia los lóbulos ---
    fork_origin = trunk_pts[-1]
    arm_a_mid = fork_origin + Vector((-0.65, 0.35, 0.72))
    arm_b_mid = fork_origin + Vector((0.72, -0.25, 0.68))

    add_tube_along_points(
        bm,
        [fork_origin, fork_origin + Vector((-0.30, 0.18, 0.42)), arm_a_mid],
        [0.19, 0.15, 0.12],
        segments=8,
        mat_index=0,
    )
    add_tube_along_points(
        bm,
        [fork_origin, fork_origin + Vector((0.34, -0.14, 0.38)), arm_b_mid],
        [0.19, 0.15, 0.12],
        segments=8,
        mat_index=0,
    )

    # 6 lóbulos de la copa ancha plana irregular (Lámina 9)
    # Cada tupla: (dx, dy, dz, rx, ry, rz, arm_origin)
    lobe_specs = [
        (-1.45, 0.95, 3.65, 1.55, 1.32, 0.48, arm_a_mid),
        (-1.62, -0.78, 3.55, 1.48, 1.25, 0.45, arm_a_mid),
        (-0.15, 1.52, 3.78, 1.50, 1.28, 0.50, arm_a_mid),
        (1.48, 0.85, 3.70, 1.58, 1.30, 0.48, arm_b_mid),
        (1.65, -0.82, 3.58, 1.52, 1.26, 0.46, arm_b_mid),
        (0.18, -1.48, 3.64, 1.46, 1.22, 0.46, arm_b_mid),
    ]

    # Corona central plana unificando los 6 lóbulos
    central_lobes = [
        (0.0, 0.05, 3.92, 1.85, 1.75, 0.52),
        (0.45, 0.25, 4.02, 1.25, 1.15, 0.36),
        (-0.52, -0.18, 3.96, 1.22, 1.12, 0.35),
    ]

    # Ramas secundarias sosteniendo cada lóbulo desde abajo
    for lx, ly, lz, rx, ry, rz, origin in lobe_specs:
        target = Vector((lx * 0.78, ly * 0.78, lz - 0.12))
        mid_b = (origin + target) * 0.5 + Vector((0.0, 0.0, 0.18))
        add_tube_along_points(bm, [origin, mid_b, target], [0.10, 0.075, 0.045], segments=6, mat_index=0)

    def add_organic_canopy_lobe(cx, cy, cz, rx, ry, rz):
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        verts = res["verts"]
        for v in verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            # Aplanar parte superior e inferior para silueta de "paraguas"
            if z < 0.0:
                z *= 0.48
            else:
                z = (z ** 0.78) * 0.85
            # Perturbación orgánica determinista por posición
            wobble = 1.0 + 0.14 * math.sin(x * 4.1 + cx) * math.cos(y * 3.7 + cy)
            v.co = Vector((
                cx + x * rx * wobble,
                cy + y * ry * wobble,
                cz + z * rz,
            ))
        vset = set(verts)
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = 1

    for lx, ly, lz, rx, ry, rz, _ in lobe_specs:
        add_organic_canopy_lobe(lx, ly, lz, rx, ry, rz)
    for cx, cy, cz, rx, ry, rz in central_lobes:
        add_organic_canopy_lobe(cx, cy, cz, rx, ry, rz)

    # --- D. Vides / lianas colgantes finas bajo los bordes de la copa ---
    n_vines = 15
    for v_idx in range(n_vines):
        ang = (2.0 * math.pi * v_idx / n_vines) + rng.uniform(-0.18, 0.18)
        dist = rng.uniform(1.35, 2.55)
        vx = math.cos(ang) * dist
        vy = math.sin(ang) * dist
        z_start = rng.uniform(3.38, 3.60)
        vine_len = rng.uniform(0.95, 1.95)
        sway_x = rng.uniform(-0.14, 0.14)
        sway_y = rng.uniform(-0.14, 0.14)

        v_pts = [
            Vector((vx, vy, z_start)),
            Vector((vx + sway_x * 0.4, vy + sway_y * 0.4, z_start - vine_len * 0.35)),
            Vector((vx + sway_x * 0.9, vy + sway_y * 0.9, z_start - vine_len * 0.72)),
            Vector((vx + sway_x * 0.6, vy + sway_y * 0.6, z_start - vine_len)),
        ]
        v_rads = [0.028, 0.022, 0.017, 0.010]
        add_tube_along_points(bm, v_pts, v_rads, segments=5, mat_index=1, cap_start=False, cap_end=True)

    mesh = bpy.data.meshes.new("Arbol_Paraguas_Proto_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    set_mesh_smooth(mesh, True)
    mesh.materials.append(mats["corteza_paraguas"])
    mesh.materials.append(mats["follaje_paraguas"])
    mesh.update()
    return mesh


def river_center_x(y: float) -> float:
    """Trayectoria aproximada del eje del río pasando por los 3 puentes:
    (-8, -42), (-4, -18), (-12, 8).
    """
    if y <= -18.0:
        t = (y - (-42.0)) / 24.0
        return -8.0 + 4.0 * t
    else:
        t = (y - (-18.0)) / 26.0
        return -4.0 - 8.0 * t


def is_position_valid_for_tree(x: float, y: float, z: float, placed, min_spacing: float = 4.2) -> bool:
    # 1. No invadir el cauce del río (margen de seguridad +/- 9.5 m del eje)
    rcx = river_center_x(y)
    if abs(x - rcx) < 9.5:
        return False

    # 2. No bloquear el frente inmediato de la cámara (-42, -78, 18) -> (8, 40, 8)
    cam = Vector((-42.0, -78.0, 18.0))
    look_dir = (Vector((8.0, 40.0, 8.0)) - cam).normalized()
    rel = Vector((x, y, z + 2.5)) - cam
    dist_cam = rel.length
    if dist_cam < 19.0:
        return False
    proj = rel.dot(look_dir)
    if 0.0 < proj < 28.0:
        perp = (rel - look_dir * proj).length
        if perp < 9.5:
            return False

    # 3. Evitar estribos exactos de los 3 puentes
    bridges = [(-8.0, -42.0), (-4.0, -18.0), (-12.0, 8.0)]
    for bx, by in bridges:
        if abs(y - by) < 3.8 and abs(x - bx) < 14.5:
            return False

    # 4. Separación mínima entre árboles
    for px, py in placed:
        if (x - px) ** 2 + (y - py) ** 2 < min_spacing ** 2:
            return False

    return True


def estimate_zone_z(zone: str, x: float, y: float, rng: random.Random) -> float:
    if zone == "mirador_so":
        # Mirador Suroeste elevándose suavemente hacia el oeste y sur
        return 2.6 + max(0.0, (-22.0 - x) * 0.22) + max(0.0, (-38.0 - y) * 0.08) + rng.uniform(-0.3, 0.3)
    elif zone == "colinas_este":
        # Colina derecha acompañando las carreteras en terraza
        return 1.6 + max(0.0, (x - 10.0) * 0.25) + max(0.0, (y + 50.0) * 0.05) + rng.uniform(-0.4, 0.4)
    elif zone == "acantilados_oeste":
        # Acantilados Oeste altos enmarcando el fondo/izquierda
        return 3.8 + max(0.0, (-20.0 - x) * 0.30) + rng.uniform(-0.4, 0.4)
    else:
        # Orillas del río cerca del agua
        return rng.uniform(0.45, 1.65)


def build_arboles_paraguas(col_vegetacion: bpy.types.Collection, mats: dict):
    proto_mesh = create_umbrella_tree_prototype_mesh(mats)
    rng = random.Random(202604)

    # Cuotas exactas por zona: 12 + 18 + 13 + 12 = 55 árboles paraguas
    zone_configs = [
        ("mirador_so", 12, (-54.0, -23.0), (-64.0, -34.0), 4.6),
        ("colinas_este", 18, (14.0, 56.0), (-54.0, 26.0), 4.8),
        ("acantilados_oeste", 13, (-50.0, -23.0), (-26.0, 38.0), 4.8),
        ("orillas_rio", 12, (-28.0, 16.0), (-52.0, 28.0), 4.4),
    ]

    placed_xy = []
    tree_idx = 0

    for zone_name, target_count, x_range, y_range, spacing in zone_configs:
        created = 0
        attempts = 0
        while created < target_count and attempts < 800:
            attempts += 1
            if zone_name == "orillas_rio":
                y = rng.uniform(y_range[0], y_range[1])
                side = -1.0 if (created % 2 == 0) else 1.0
                x = river_center_x(y) + side * rng.uniform(10.5, 15.8)
            else:
                x = rng.uniform(x_range[0], x_range[1])
                y = rng.uniform(y_range[0], y_range[1])

            z = estimate_zone_z(zone_name, x, y, rng)
            cur_spacing = spacing if attempts < 450 else spacing * 0.72

            if is_position_valid_for_tree(x, y, z, placed_xy, min_spacing=cur_spacing):
                tree_idx += 1
                created += 1
                placed_xy.append((x, y))

                inst = bpy.data.objects.new(f"Arbol_Paraguas_{tree_idx:02d}_{zone_name}", proto_mesh)
                inst.location = (x, y, z)
                scale = rng.uniform(0.8, 1.8)
                inst.scale = (scale, scale, scale * rng.uniform(0.92, 1.08))
                inst.rotation_euler = (
                    rng.uniform(-0.05, 0.05),
                    rng.uniform(-0.05, 0.05),
                    rng.uniform(0.0, 2.0 * math.pi),
                )
                link_to_collection(inst, col_vegetacion)


# =============================================================================
# 4. NAVE ESPACIAL COMPONENTE 7 · ACABADO 3 TEMPLADO-FRESCO (COL_Naves — Lámina 7)
# =============================================================================

def build_nave_componente_7(col_naves: bpy.types.Collection, mats: dict):
    """Construye la Nave Espacial Componente 7 (Acabado 3 · Templado-Fresco):
    - Silueta delta alargada: L=12.0, E=8.6, H=2.8, escalada a 0.85
    - Posición: (28, 22, 34), orientada mirando hacia (-1, 0.3, 0.15)
    - Acabado 3: Blanco perla (#F2F3F5), Gris claro (#C8CDD3), Menta/Salvia (#8FB5A6),
      Carbón (#2B3038), Cabina oscura (#1A2A44), Doble tobera iónica cian (#4ECFFF, Emissive 8.0)
      + estela translúcida fina.
    Sistema local de modelado: proa en +X, envergadura en +-Y, dorso en +Z.
    """
    parent = bpy.data.objects.new("Nave_Componente_07_TempladoFresco", None)
    parent.empty_display_type = "ARROWS"
    parent.empty_display_size = 2.5
    parent.location = (28.0, 22.0, 34.0)
    parent.scale = (0.85, 0.85, 0.85)

    # Orientación exacta mirando hacia (-1, 0.3, 0.15) + ligero alabeo heroico de 12 deg
    forward = Vector((-1.0, 0.3, 0.15)).normalized()
    track_quat = forward.to_track_quat("X", "Z")
    bank_quat = Euler((math.radians(-12.0), 0.0, 0.0), "XYZ").to_quaternion()
    parent.rotation_euler = (track_quat @ bank_quat).to_euler("XYZ")
    link_to_collection(parent, col_naves)

    # --- A. Fuselaje aerodinámico suavizado blanco perla (L = 12.0: x de -6.0 a +6.0) ---
    bm_hull = bmesh.new()
    # Secciones transversales: (x, half_width_y, top_z, bot_z, chine_z)
    sections = [
        (-5.85, 1.38, 0.62, -0.45, 0.05),
        (-5.20, 1.62, 0.82, -0.58, 0.08),
        (-3.60, 1.85, 1.02, -0.72, 0.08),
        (-1.40, 1.92, 1.15, -0.76, 0.05),
        (0.80, 1.68, 1.12, -0.70, 0.00),
        (2.80, 1.24, 0.86, -0.55, -0.04),
        (4.40, 0.72, 0.46, -0.34, -0.05),
        (5.45, 0.30, 0.18, -0.15, -0.02),
        (6.00, 0.04, 0.03, -0.03, 0.00),
    ]
    n_ring_pts = 16
    hull_rings = []
    for sx, wy, tz, bz, cz in sections:
        ring = []
        for k in range(n_ring_pts):
            ang = 2.0 * math.pi * k / n_ring_pts
            ca = math.cos(ang)
            sa = math.sin(ang)
            py = ca * wy
            if sa >= 0.0:
                pz = cz + (sa ** 0.85) * (tz - cz)
            else:
                pz = cz - ((-sa) ** 0.85) * (cz - bz)
            ring.append(bm_hull.verts.new((sx, py, pz)))
        hull_rings.append(ring)

    for i in range(len(hull_rings) - 1):
        r0, r1 = hull_rings[i], hull_rings[i + 1]
        for k in range(n_ring_pts):
            kn = (k + 1) % n_ring_pts
            f = bm_hull.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            # Paneles secundarios gris claro en costados inferiores/medios
            if k in (1, 6, 9, 14) and 1 <= i <= 5:
                f.material_index = 1
            # Acento menta/salvia en la cresta dorsal trasera
            elif k in (3, 4) and 0 <= i <= 3:
                f.material_index = 2
            else:
                f.material_index = 0

    bm_hull.faces.new(list(reversed(hull_rings[0]))).material_index = 3  # Espejo de popa carbón
    bm_hull.faces.new(hull_rings[-1]).material_index = 0

    hull_obj = create_mesh_object(
        "Nave_C7_Fuselaje",
        bm_hull,
        col_naves,
        materials=[
            mats["nave_blanco"],
            mats["nave_gris"],
            mats["nave_menta"],
            mats["nave_carbon"],
        ],
        smooth=True,
        parent=parent,
    )
    subsurf = hull_obj.modifiers.new("Subsurf_Aero", type="SUBSURF")
    subsurf.levels = 2
    subsurf.render_levels = 2

    # --- B. Alas en flecha delta (Envergadura E = 8.6 -> y de -4.3 a +4.3) + Winglets + Estabilizadores ---
    bm_wings = bmesh.new()
    for side in (-1.0, 1.0):
        # Estaciones de perfil alar de raíz a punta: (y, x_le, x_te, z_mid, thickness)
        wing_stations = [
            (side * 1.45, 2.35, -5.25, -0.02, 0.44),
            (side * 2.55, 0.45, -5.05, 0.04, 0.30),
            (side * 3.70, -1.75, -4.85, 0.14, 0.18),
            (side * 4.30, -3.05, -4.75, 0.24, 0.10),
            (side * 4.30, -3.55, -4.90, 0.88, 0.07),  # Winglet elegante hacia arriba
        ]
        airfoil_rings = []
        for wy, x_le, x_te, zm, th in wing_stations:
            chord = x_le - x_te
            # Perfil alar de 8 puntos (borde de ataque -> extradós -> fuga -> intradós)
            pts_af = [
                (x_le, wy, zm),
                (x_le - chord * 0.22, wy, zm + th * 0.56),
                (x_le - chord * 0.58, wy, zm + th * 0.42),
                (x_te, wy, zm + th * 0.05),
                (x_te, wy, zm - th * 0.05),
                (x_le - chord * 0.58, wy, zm - th * 0.28),
                (x_le - chord * 0.22, wy, zm - th * 0.34),
            ]
            airfoil_rings.append([bm_wings.verts.new(p) for p in pts_af])

        n_af = len(airfoil_rings[0])
        for i in range(len(airfoil_rings) - 1):
            r0, r1 = airfoil_rings[i], airfoil_rings[i + 1]
            for k in range(n_af):
                kn = (k + 1) % n_af
                if side > 0:
                    f = bm_wings.faces.new((r0[k], r1[k], r1[kn], r0[kn]))
                else:
                    f = bm_wings.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                # Franja menta/salvia en el borde de ataque y winglets
                if i == 3 or k == 0:
                    f.material_index = 2
                elif k in (2, 5):
                    f.material_index = 1  # Paneles secundarios gris claro
                else:
                    f.material_index = 0  # Blanco perla

        bm_wings.faces.new(airfoil_rings[-1]).material_index = 2

        # Estabilizadores dorsales en V (alcanzando H total ~2.8 m: z de -0.8 a +2.0)
        fin_stations = [
            (-2.40, -5.45, side * 0.92, 0.72, 0.18),
            (-3.65, -5.65, side * 1.38, 1.38, 0.12),
            (-4.45, -5.75, side * 1.72, 1.98, 0.07),
        ]
        fin_rings = []
        for x_le, x_te, fy, fz, fth in fin_stations:
            ch = x_le - x_te
            pts_f = [
                (x_le, fy, fz),
                (x_le - ch * 0.35, fy + side * fth * 0.5, fz),
                (x_te, fy, fz),
                (x_le - ch * 0.35, fy - side * fth * 0.5, fz),
            ]
            fin_rings.append([bm_wings.verts.new(p) for p in pts_f])
        for i in range(len(fin_rings) - 1):
            r0, r1 = fin_rings[i], fin_rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                f = bm_wings.faces.new((r0[k], r1[k], r1[kn], r0[kn]))
                f.material_index = 2 if i == 1 else 0
        bm_wings.faces.new(fin_rings[-1]).material_index = 2

    create_mesh_object(
        "Nave_C7_Alas_Estabilizadores",
        bm_wings,
        col_naves,
        materials=[mats["nave_blanco"], mats["nave_gris"], mats["nave_menta"]],
        smooth=True,
        parent=parent,
    )

    # --- C. Cabina panorámica oscura (#1A2A44, Roughness 0.08) + Marco carbón ---
    bm_canopy = bmesh.new()
    canopy_mat = Matrix.Translation((2.05, 0.0, 0.72)) @ Matrix.Diagonal((2.15, 0.84, 0.56, 1.0))
    res_c = bmesh.ops.create_uvsphere(bm_canopy, u_segments=24, v_segments=14, radius=1.0, matrix=canopy_mat)
    for v in res_c["verts"]:
        # Afinar ligeramente hacia la proa
        if v.co.x > 2.05:
            t = (v.co.x - 2.05) / 2.15
            v.co.y *= (1.0 - 0.32 * t)
            v.co.z -= 0.18 * t
    for f in bm_canopy.faces:
        f.material_index = 0

    # Marco estructural carbón alrededor de la cabina
    rim_mat = Matrix.Translation((1.95, 0.0, 0.62)) @ Matrix.Diagonal((2.28, 0.90, 0.42, 1.0))
    res_r = bmesh.ops.create_uvsphere(bm_canopy, u_segments=20, v_segments=10, radius=1.0, matrix=rim_mat)
    rset = set(res_r["verts"])
    for f in bm_canopy.faces:
        if all(v in rset for v in f.verts):
            f.material_index = 1

    create_mesh_object(
        "Nave_C7_Cabina",
        bm_canopy,
        col_naves,
        materials=[mats["nave_cabina"], mats["nave_carbon"]],
        smooth=True,
        parent=parent,
    )

    # --- D. Detalles estructurales carbón + Doble tobera trasera con propulsor iónico cian ---
    bm_engines = bmesh.new()
    for side in (-1.0, 1.0):
        ey = side * 0.96
        ez = 0.04
        # Góndola/tobera exterior carbón
        add_cylinder_between(
            bm_engines,
            Vector((-4.60, ey, ez)),
            Vector((-6.05, ey, ez)),
            0.54,
            0.44,
            segments=18,
            mat_index=0,
        )
        # Anillo deflector gris metálico
        add_cylinder_between(
            bm_engines,
            Vector((-5.92, ey, ez)),
            Vector((-6.14, ey, ez)),
            0.46,
            0.40,
            segments=18,
            mat_index=1,
        )
        # Núcleo propulsor iónico cian emisivo (Emissive 8.0)
        add_cylinder_between(
            bm_engines,
            Vector((-5.80, ey, ez)),
            Vector((-6.18, ey, ez)),
            0.34,
            0.28,
            segments=18,
            mat_index=2,
        )
        # Toma de aire lateral carbón en el encastre alar
        add_cylinder_between(
            bm_engines,
            Vector((1.35, side * 1.48, -0.05)),
            Vector((-1.20, side * 1.65, -0.05)),
            0.26,
            0.34,
            segments=10,
            mat_index=0,
        )

    create_mesh_object(
        "Nave_C7_Toberas_Detalles",
        bm_engines,
        col_naves,
        materials=[mats["nave_carbon"], mats["nave_gris"], mats["nave_ion"]],
        smooth=True,
        parent=parent,
    )

    # --- E. Doble estela iónica translúcida fina detrás de las toberas ---
    bm_trail = bmesh.new()
    uv_layer = bm_trail.loops.layers.uv.new("UVMap")
    trail_len = 15.0
    n_tseg = 18
    rad_segs = 12

    for side in (-1.0, 1.0):
        ey = side * 0.96
        ez = 0.04
        rings = []
        for i in range(n_tseg + 1):
            u = i / n_tseg  # 0 en la tobera, 1 en el extremo lejano
            tx = -6.12 - u * trail_len
            # Cono sutil que se afina suavemente
            rad = 0.28 * (1.0 - 0.72 * (u ** 0.75))
            ring = []
            for s in range(rad_segs):
                a = 2.0 * math.pi * s / rad_segs
                ring.append(bm_trail.verts.new((tx, ey + math.cos(a) * rad, ez + math.sin(a) * rad)))
            rings.append((ring, 1.0 - u))

        for i in range(n_tseg):
            r0, uvx0 = rings[i]
            r1, uvx1 = rings[i + 1]
            for s in range(rad_segs):
                sn = (s + 1) % rad_segs
                f = bm_trail.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.material_index = 0
                uvs = [
                    (uvx0, s / rad_segs),
                    (uvx0, (s + 1) / rad_segs),
                    (uvx1, (s + 1) / rad_segs),
                    (uvx1, s / rad_segs),
                ]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv

    trail_obj = create_mesh_object(
        "Nave_C7_Estela_Ionica",
        bm_trail,
        col_naves,
        materials=[mats["nave_estela"]],
        smooth=True,
        parent=parent,
    )
    if hasattr(trail_obj, "visible_shadow"):
        trail_obj.visible_shadow = False


# =============================================================================
# PUNTO DE ENTRADA PRINCIPAL
# =============================================================================

def main():
    col_puentes = get_or_create_collection("COL_Puentes")
    col_vialidad = get_or_create_collection("COL_Vialidad")
    col_vegetacion = get_or_create_collection("COL_Vegetacion")
    col_naves = get_or_create_collection("COL_Naves")

    mats = create_all_materials()

    build_puentes(col_puentes, mats)
    build_carreteras_terraza(col_vialidad, mats)
    build_arboles_paraguas(col_vegetacion, mats)
    build_nave_componente_7(col_naves, mats)

    print(
        "[utopia_04_infra_nave] Completado: "
        "3 Puentes Arqueados (COL_Puentes), "
        "2 Carreteras en Terraza (COL_Vialidad), "
        "55 Árboles Paraguas (COL_Vegetacion), "
        "Nave Espacial Componente 7 Templado-Fresco (COL_Naves)."
    )


if __name__ == "__main__":
    main()
