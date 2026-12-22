"""
utopia_05_cielo_render.py
-------------------------
Ciudad Utopía Solarpunk — Cielo, 2 Planetas/Lunas, Iluminación Dorada,
Nubes Luminosas, Bruma del Valle, Cámara Hero y Exportación (.blend / .glb).

Compatible con Blender 5.3.1 (sin borrar objetos ni colecciones existentes).
Fiel a la atmósfera, iluminación y composición panorámica de la Lámina 5.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


# =============================================================================
# CONSTANTES DE ESCENA Y EXPORTACIÓN
# =============================================================================

COLLECTION_NAME = "COL_Cielo_Planetas"
EXPORT_DIR = r"g:/ANTIGRAVITY LOCAL/ia-tools/.Open Design/civilisaciones/assets/blender/utopia"

BLEND_FILENAME = "ciudad_utopia_solarpunk.blend"
GLB_CIUDAD = "utopia_ciudad.glb"
GLB_CUPULA = "utopia_cupula_colonia.glb"
GLB_NAVE = "utopia_nave_templado.glb"

COL_CUPULAS_NAME = "COL_Cupulas"
COL_NAVES_NAME = "COL_Naves"

CAMERA_LOCATION = Vector((-42.0, -78.0, 17.5))
CAMERA_TARGET = Vector((10.0, 32.0, 9.5))
CAMERA_LENS_MM = 24.0
CAMERA_CLIP_START = 0.1
CAMERA_CLIP_END = 1500.0
RENDER_RES_X = 1920
RENDER_RES_Y = 900

SUN_ORIGIN = Vector((-120.0, 40.0, 28.0))
SUN_TARGET = Vector((0.0, 0.0, 0.0))
SUN_COLOR = (1.0, 0.88, 0.68)
SUN_ENERGY = 5.2
SUN_ANGLE = 0.035

SKY_ZENITH_HEX = "#1B5EA8"
SKY_MID_HEX = "#6FB3E8"
SKY_HORIZON_GOLD_HEX = "#FFE2B3"
WORLD_STRENGTH = 1.25


# =============================================================================
# UTILIDADES SEGURAS PARA BLENDER 5.3.1
# =============================================================================

def srgb_channel_to_linear(c: float) -> float:
    """Convierte un canal sRGB [0..1] a espacio lineal."""
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_color: str, alpha: float = 1.0) -> tuple:
    """Convierte '#RRGGBB' a tupla RGBA lineal para shaders de Blender."""
    h = hex_color.lstrip("#")
    r = srgb_channel_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_input_safe(node, socket_key, value) -> bool:
    """Asigna un valor a un socket de entrada (por nombre o índice) solo si existe."""
    if node is None:
        return False
    if isinstance(socket_key, int):
        if 0 <= socket_key < len(node.inputs):
            sock = node.inputs[socket_key]
        else:
            return False
    else:
        sock = node.inputs.get(socket_key)
    if sock is None:
        return False
    try:
        sock.default_value = value
        return True
    except (TypeError, ValueError):
        return False


def link_safe(links, from_node, from_socket, to_node, to_socket) -> bool:
    """Conecta dos sockets de manera segura verificando su existencia."""
    if from_node is None or to_node is None:
        return False
    out_s = (
        from_node.outputs[from_socket]
        if isinstance(from_socket, int) and from_socket < len(from_node.outputs)
        else from_node.outputs.get(from_socket)
    )
    in_s = (
        to_node.inputs[to_socket]
        if isinstance(to_socket, int) and to_socket < len(to_node.inputs)
        else to_node.inputs.get(to_socket)
    )
    if out_s is None or in_s is None:
        return False
    links.new(out_s, in_s)
    return True


def get_mix_rgba_sockets(mix_node):
    """Obtiene los sockets (Factor, A, B, Result) de un ShaderNodeMix en modo RGBA."""
    factor_s = None
    a_s = None
    b_s = None
    for sock in mix_node.inputs:
        if sock.name == "Factor" and sock.type == "VALUE" and factor_s is None:
            factor_s = sock
        elif sock.name == "A" and sock.type == "RGBA" and a_s is None:
            a_s = sock
        elif sock.name == "B" and sock.type == "RGBA" and b_s is None:
            b_s = sock
    result_s = None
    for sock in mix_node.outputs:
        if sock.name == "Result" and sock.type == "RGBA":
            result_s = sock
            break
    return factor_s, a_s, b_s, result_s


def get_or_create_collection(name: str, parent=None):
    """Obtiene o crea una colección sin borrar nada existente en la escena."""
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    target_parent = parent if parent is not None else bpy.context.scene.collection
    if col.name not in target_parent.children:
        target_parent.children.link(col)
    return col


def link_object_to_collection(obj, col):
    """Vincula un objeto exclusivamente a la colección indicada."""
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    col.objects.link(obj)


def remove_existing_object_in_collection(name: str, col):
    """Reemplaza limpiamente un objeto previo propio dentro de COL_Cielo_Planetas."""
    existing = bpy.data.objects.get(name)
    if existing is not None and existing.name in col.objects:
        bpy.data.objects.remove(existing, do_unlink=True)


def set_no_shadow(obj):
    """Desactiva la proyección de sombras en objetos celestes/atmosféricos."""
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False


def configure_alpha_blend_material(mat):
    """Configura transparencia suave compatible con Blender 4.2+ y 5.3."""
    if hasattr(mat, "surface_render_method"):
        try:
            mat.surface_render_method = "BLENDED"
        except TypeError:
            pass
    if hasattr(mat, "blend_method"):
        try:
            mat.blend_method = "BLEND"
        except TypeError:
            pass
    if hasattr(mat, "shadow_method"):
        try:
            mat.shadow_method = "NONE"
        except TypeError:
            pass
    if hasattr(mat, "use_backface_culling"):
        mat.use_backface_culling = False


def set_smooth_shading(mesh):
    """Aplica sombreado suave a todos los polígonos de una malla."""
    if len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def look_at_euler(origin: Vector, target: Vector) -> Euler:
    """Calcula rotación Euler orientando el eje -Z desde origin hacia target (Y arriba)."""
    direction = target - origin
    if direction.length < 1e-6:
        return Euler((0.0, 0.0, 0.0), "XYZ")
    return direction.to_track_quat("-Z", "Y").to_euler("XYZ")


# =============================================================================
# 1. CONFIGURACIÓN DE RENDER Y CÁMARA HERO
# =============================================================================

def configure_render_settings(scene):
    """Configura resolución panorámica 1920x900, motor y gestión de color segura."""
    scene.render.resolution_x = RENDER_RES_X
    scene.render.resolution_y = RENDER_RES_Y
    scene.render.resolution_percentage = 100
    scene.render.pixel_aspect_x = 1.0
    scene.render.pixel_aspect_y = 1.0

    for engine_id in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        try:
            scene.render.engine = engine_id
            break
        except TypeError:
            continue

    # Gestión de color luminosa y fiel a la paleta solarpunk
    for vt in ("AgX", "Filmic", "Standard"):
        try:
            scene.view_settings.view_transform = vt
            break
        except TypeError:
            continue

    try:
        scene.view_settings.exposure = 0.0
        scene.view_settings.gamma = 1.0
    except (AttributeError, TypeError):
        pass


def create_hero_camera(scene, col):
    """Crea Camera_Hero en el mirador Suroeste apuntando al valle panorámico."""
    cam_name = "Camera_Hero"
    remove_existing_object_in_collection(cam_name, col)

    cam_data = bpy.data.cameras.new(cam_name)
    cam_data.type = "PERSP"
    cam_data.lens = CAMERA_LENS_MM
    cam_data.lens_unit = "MILLIMETERS"
    cam_data.sensor_width = 36.0
    cam_data.clip_start = CAMERA_CLIP_START
    cam_data.clip_end = CAMERA_CLIP_END

    cam_obj = bpy.data.objects.new(cam_name, cam_data)
    cam_obj.location = CAMERA_LOCATION.copy()
    cam_obj.rotation_euler = look_at_euler(CAMERA_LOCATION, CAMERA_TARGET)

    link_object_to_collection(cam_obj, col)
    scene.camera = cam_obj
    return cam_obj


# =============================================================================
# 2. SOL DORADO, LUZ DE RELLENO CELESTE Y WORLD SHADER
# =============================================================================

def create_lighting(col):
    """Crea el Sol dorado de amanecer/mañana a la izquierda y relleno celeste."""
    # Sol principal dorado
    sun_name = "Sol_Utopia"
    remove_existing_object_in_collection(sun_name, col)

    sun_data = bpy.data.lights.new(sun_name, type="SUN")
    sun_data.color = SUN_COLOR
    sun_data.energy = SUN_ENERGY
    sun_data.angle = SUN_ANGLE

    sun_obj = bpy.data.objects.new(sun_name, sun_data)
    sun_obj.location = SUN_ORIGIN.copy()
    sun_obj.rotation_euler = look_at_euler(SUN_ORIGIN, SUN_TARGET)
    link_object_to_collection(sun_obj, col)

    # Luz de relleno celeste desde el cuadrante opuesto para sombras azules luminosas
    fill_name = "Luz_Relleno_Celeste"
    remove_existing_object_in_collection(fill_name, col)

    fill_data = bpy.data.lights.new(fill_name, type="SUN")
    fill_data.color = (0.58, 0.80, 1.0)
    fill_data.energy = 0.85
    fill_data.angle = 0.45
    if hasattr(fill_data, "use_shadow"):
        fill_data.use_shadow = False

    fill_obj = bpy.data.objects.new(fill_name, fill_data)
    fill_origin = Vector((95.0, -45.0, 85.0))
    fill_obj.location = fill_origin
    fill_obj.rotation_euler = look_at_euler(fill_origin, Vector((0.0, 20.0, 0.0)))
    link_object_to_collection(fill_obj, col)

    return sun_obj, fill_obj


def build_world_shader(scene):
    """
    Construye el cielo gradiente Solarpunk:
    Cenit azul celeste (#1B5EA8) -> azul claro (#6FB3E8) ->
    resplandor dorado cálido en el horizonte izquierdo (#FFE2B3).
    """
    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("World_Utopia_Solarpunk")
        scene.world = world
    else:
        world.name = "World_Utopia_Solarpunk"

    world.use_nodes = True
    nt = world.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    # Nodos principales requeridos
    n_texcoord = nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-1000, 0)

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    n_sep.location = (-780, 120)

    # Rampa vertical principal (Z): dorado horizonte -> azul claro -> cenit azul profundo
    n_ramp = nodes.new("ShaderNodeValToRGB")
    n_ramp.location = (-480, 220)
    n_ramp.color_ramp.interpolation = "B_SPLINE"

    elems = n_ramp.color_ramp.elements
    # Elemento 0: horizonte dorado cálido
    elems[0].position = 0.0
    elems[0].color = hex_to_linear_rgba(SKY_HORIZON_GOLD_HEX)
    # Elemento 1: cenit azul celeste intenso
    elems[1].position = 0.72
    elems[1].color = hex_to_linear_rgba(SKY_ZENITH_HEX)

    # Paradas intermedias para transición luminosa y suave
    e_low = elems.new(0.10)
    e_low.color = hex_to_linear_rgba("#D6E9FA")
    e_mid = elems.new(0.28)
    e_mid.color = hex_to_linear_rgba(SKY_MID_HEX)

    # Resplandor direccional dorado en el horizonte izquierdo (Oeste-Noroeste, X < 0, Y > 0, Z ~ 0.06)
    sun_dir = (SUN_ORIGIN - SUN_TARGET).normalized()
    n_sun_vec = nodes.new("ShaderNodeCombineXYZ")
    n_sun_vec.location = (-780, -180)
    set_input_safe(n_sun_vec, "X", sun_dir.x)
    set_input_safe(n_sun_vec, "Y", sun_dir.y)
    set_input_safe(n_sun_vec, "Z", sun_dir.z)

    n_dot = nodes.new("ShaderNodeVectorMath")
    n_dot.operation = "DOT_PRODUCT"
    n_dot.location = (-560, -160)

    n_map_glow = nodes.new("ShaderNodeMapRange")
    n_map_glow.location = (-360, -160)
    n_map_glow.clamp = True
    set_input_safe(n_map_glow, "From Min", 0.35)
    set_input_safe(n_map_glow, "From Max", 0.99)
    set_input_safe(n_map_glow, "To Min", 0.0)
    set_input_safe(n_map_glow, "To Max", 0.88)

    n_pow_glow = nodes.new("ShaderNodeMath")
    n_pow_glow.operation = "POWER"
    n_pow_glow.use_clamp = True
    n_pow_glow.location = (-160, -160)
    set_input_safe(n_pow_glow, 1, 2.2)

    # Mezcla del gradiente celeste con el resplandor dorado izquierdo
    n_mix = nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.blend_type = "MIX"
    n_mix.clamp_factor = True
    n_mix.location = (60, 120)

    factor_s, a_s, b_s, result_s = get_mix_rgba_sockets(n_mix)
    if b_s is not None:
        b_s.default_value = hex_to_linear_rgba(SKY_HORIZON_GOLD_HEX)

    n_bg = nodes.new("ShaderNodeBackground")
    n_bg.location = (300, 120)
    set_input_safe(n_bg, "Strength", WORLD_STRENGTH)

    n_out = nodes.new("ShaderNodeOutputWorld")
    n_out.location = (520, 120)

    # Conexiones
    link_safe(links, n_texcoord, "Generated", n_sep, "Vector")
    link_safe(links, n_sep, "Z", n_ramp, "Fac")

    link_safe(links, n_texcoord, "Generated", n_dot, 0)
    link_safe(links, n_sun_vec, "Vector", n_dot, 1)
    link_safe(links, n_dot, "Value", n_map_glow, "Value")
    link_safe(links, n_map_glow, "Result", n_pow_glow, 0)

    if factor_s is not None and a_s is not None and result_s is not None:
        links.new(n_pow_glow.outputs["Value"], factor_s)
        links.new(n_ramp.outputs["Color"], a_s)
        links.new(result_s, n_bg.inputs["Color"])
    else:
        link_safe(links, n_ramp, "Color", n_bg, "Color")

    link_safe(links, n_bg, "Background", n_out, "Surface")
    return world


# =============================================================================
# 3. DOS PLANETAS / LUNAS EN EL CIELO SUPERIOR DERECHO
# =============================================================================

def create_uv_sphere_object(name: str, radius: float, location: Vector, segments: int, rings: int, col):
    """Crea una esfera UV suave usando bmesh sin depender de bpy.ops."""
    remove_existing_object_in_collection(name, col)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(
        bm,
        u_segments=segments,
        v_segments=rings,
        radius=radius,
    )
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location.copy()
    set_no_shadow(obj)
    link_object_to_collection(obj, col)
    return obj


def create_planet_material(name: str, is_major: bool = True):
    """
    Material atmosférico para el gran planeta celeste-grisáceo y la luna menor.
    Iluminación lateral en media luna/creciente con cara oscura integrada al azul del cielo.
    """
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_texcoord = nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-950, 100)

    n_mapping = nodes.new("ShaderNodeMapping")
    n_mapping.location = (-750, 100)
    if is_major:
        # Bandas suaves horizontales/diagonales de nubes planetarias
        set_input_safe(n_mapping, "Scale", (1.2, 1.2, 2.8))
        set_input_safe(n_mapping, "Rotation", (0.18, -0.22, 0.35))
    else:
        set_input_safe(n_mapping, "Scale", (2.6, 2.6, 2.6))

    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.location = (-520, 150)
    set_input_safe(n_noise, "Scale", 3.4 if is_major else 5.2)
    set_input_safe(n_noise, "Detail", 8.0 if is_major else 6.0)
    set_input_safe(n_noise, "Roughness", 0.58 if is_major else 0.65)
    set_input_safe(n_noise, "Distortion", 0.45 if is_major else 0.12)

    n_ramp = nodes.new("ShaderNodeValToRGB")
    n_ramp.location = (-280, 180)
    elems = n_ramp.color_ramp.elements
    if is_major:
        # Celeste-grisáceo con nubes suaves luminosas
        elems[0].position = 0.25
        elems[0].color = hex_to_linear_rgba("#6E8FA8")
        elems[1].position = 0.78
        elems[1].color = hex_to_linear_rgba("#DCEAF5")
        e_mid = elems.new(0.52)
        e_mid.color = hex_to_linear_rgba("#9FBBD1")
    else:
        # Luna menor creciente gris-celeste pálido
        elems[0].position = 0.28
        elems[0].color = hex_to_linear_rgba("#8DA4B8")
        elems[1].position = 0.76
        elems[1].color = hex_to_linear_rgba("#EBF3FA")

    # Borde atmosférico sutil para integrar el planeta en el cielo diurno
    n_layer = nodes.new("ShaderNodeLayerWeight")
    n_layer.location = (-520, -140)
    set_input_safe(n_layer, "Blend", 0.28)

    n_rim_ramp = nodes.new("ShaderNodeValToRGB")
    n_rim_ramp.location = (-280, -140)
    r_elems = n_rim_ramp.color_ramp.elements
    r_elems[0].position = 0.15
    r_elems[0].color = hex_to_linear_rgba("#3878BA")
    r_elems[1].position = 0.85
    r_elems[1].color = hex_to_linear_rgba("#99CBF2")

    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (60, 120)
    set_input_safe(n_bsdf, "Roughness", 0.92 if is_major else 0.96)
    set_input_safe(n_bsdf, "Metallic", 0.0)
    set_input_safe(n_bsdf, "Specular IOR Level", 0.15)
    # Emisión celeste muy suave para que el lado en sombra no se vea negro en cielo diurno
    set_input_safe(n_bsdf, "Emission Strength", 0.22 if is_major else 0.18)

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (360, 120)

    link_safe(links, n_texcoord, "Object", n_mapping, "Vector")
    link_safe(links, n_mapping, "Vector", n_noise, "Vector")
    link_safe(links, n_noise, "Fac", n_ramp, "Fac")
    link_safe(links, n_ramp, "Color", n_bsdf, "Base Color")

    link_safe(links, n_layer, "Facing", n_rim_ramp, "Fac")
    link_safe(links, n_rim_ramp, "Color", n_bsdf, "Emission Color")

    link_safe(links, n_bsdf, "BSDF", n_out, "Surface")
    return mat


def create_planets(col):
    """Crea el gran planeta celeste-grisáceo y la luna menor creciente."""
    # Gran planeta en media luna (78, 210, 102), R = 36
    planet_major = create_uv_sphere_object(
        name="Planeta_Utopia_Mayor",
        radius=36.0,
        location=Vector((78.0, 210.0, 102.0)),
        segments=64,
        rings=32,
        col=col,
    )
    planet_major.rotation_euler = Euler((0.12, -0.18, 0.4), "XYZ")
    mat_major = create_planet_material("Mat_Planeta_Mayor", is_major=True)
    planet_major.data.materials.append(mat_major)

    # Luna menor creciente a su izquierda (38, 205, 80), R = 7.5
    moon_minor = create_uv_sphere_object(
        name="Luna_Utopia_Menor",
        radius=7.5,
        location=Vector((38.0, 205.0, 80.0)),
        segments=48,
        rings=24,
        col=col,
    )
    mat_minor = create_planet_material("Mat_Luna_Menor", is_major=False)
    moon_minor.data.materials.append(mat_minor)

    return planet_major, moon_minor


# =============================================================================
# 4. NUBES LUMINOSAS, RESPLANDOR SOLAR Y BRUMA SUAVE DEL VALLE
# =============================================================================

def create_cloud_material(name: str = "Mat_Nube_Luminosa"):
    """Material translúcido luminoso para bancos de nubes en el horizonte."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    configure_alpha_blend_material(mat)

    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_texcoord = nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-860, 0)

    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.location = (-620, 80)
    set_input_safe(n_noise, "Scale", 1.8)
    set_input_safe(n_noise, "Detail", 5.0)
    set_input_safe(n_noise, "Roughness", 0.6)

    n_layer = nodes.new("ShaderNodeLayerWeight")
    n_layer.location = (-620, -160)
    set_input_safe(n_layer, "Blend", 0.42)

    # Suavizar bordes con Facing (transparente en siluetas, suave en el centro)
    n_inv = nodes.new("ShaderNodeMath")
    n_inv.operation = "SUBTRACT"
    n_inv.use_clamp = True
    n_inv.location = (-400, -160)
    set_input_safe(n_inv, 0, 1.0)

    n_mul_alpha = nodes.new("ShaderNodeMath")
    n_mul_alpha.operation = "MULTIPLY"
    n_mul_alpha.use_clamp = True
    n_mul_alpha.location = (-180, -80)

    n_scale_alpha = nodes.new("ShaderNodeMath")
    n_scale_alpha.operation = "MULTIPLY"
    n_scale_alpha.use_clamp = True
    n_scale_alpha.location = (20, -80)
    set_input_safe(n_scale_alpha, 1, 0.58)

    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (240, 120)
    set_input_safe(n_bsdf, "Base Color", hex_to_linear_rgba("#FFF7EB"))
    set_input_safe(n_bsdf, "Roughness", 0.95)
    set_input_safe(n_bsdf, "Specular IOR Level", 0.05)
    set_input_safe(n_bsdf, "Emission Color", hex_to_linear_rgba("#FFEBD0"))
    set_input_safe(n_bsdf, "Emission Strength", 0.28)

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (540, 120)

    link_safe(links, n_texcoord, "Object", n_noise, "Vector")
    link_safe(links, n_layer, "Facing", n_inv, 1)
    link_safe(links, n_noise, "Fac", n_mul_alpha, 0)
    link_safe(links, n_inv, "Value", n_mul_alpha, 1)
    link_safe(links, n_mul_alpha, "Value", n_scale_alpha, 0)
    link_safe(links, n_scale_alpha, "Value", n_bsdf, "Alpha")
    link_safe(links, n_bsdf, "BSDF", n_out, "Surface")

    return mat


def create_horizon_clouds(col):
    """
    Crea 8 bancos de nubes suaves translúcidas bajas en el horizonte
    (Y = 90..150, Z = 20..42), distribuidos orgánicamente en el encuadre panorámico.
    """
    mat_cloud = create_cloud_material("Mat_Nube_Luminosa")
    rng = random.Random(505)

    # (x, y, z, scale_x, scale_y, scale_z, num_puffs)
    cloud_specs = [
        (-88.0, 112.0, 24.0, 22.0, 8.5, 4.2, 6),
        (-54.0, 132.0, 31.0, 26.0, 9.5, 4.8, 7),
        (-22.0, 102.0, 21.5, 19.0, 7.5, 3.6, 5),
        (8.0, 144.0, 38.0, 28.0, 10.0, 5.2, 7),
        (36.0, 118.0, 27.0, 21.0, 8.0, 4.0, 6),
        (68.0, 138.0, 34.5, 24.0, 9.0, 4.6, 6),
        (96.0, 108.0, 25.0, 20.0, 8.0, 3.9, 5),
        (-70.0, 94.0, 41.0, 18.0, 7.0, 3.4, 5),
    ]

    created = []
    for idx, (cx, cy, cz, sx, sy, sz, puffs) in enumerate(cloud_specs, start=1):
        name = f"Nube_Horizonte_{idx:02d}"
        remove_existing_object_in_collection(name, col)

        mesh = bpy.data.meshes.new(f"{name}_Mesh")
        bm = bmesh.new()

        for p in range(puffs):
            t = (p / max(1, puffs - 1)) - 0.5
            px = t * sx * 1.15 + rng.uniform(-2.5, 2.5)
            py = rng.uniform(-sy * 0.35, sy * 0.35)
            pz = (1.0 - abs(t) * 1.3) * sz * 0.45 + rng.uniform(-0.8, 0.8)

            rx = sx * rng.uniform(0.28, 0.44)
            ry = sy * rng.uniform(0.45, 0.72)
            rz = sz * rng.uniform(0.55, 0.95)

            mat_xform = Matrix.Translation((px, py, pz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
            bmesh.ops.create_icosphere(
                bm,
                subdivisions=2,
                radius=1.0,
                matrix=mat_xform,
            )

        # Deformación orgánica suave en la base plana típica de nubes de amanecer
        for v in bm.verts:
            if v.co.z < 0.0:
                v.co.z *= 0.45
            wobble = 0.35 * math.sin(v.co.x * 0.25 + idx) * math.cos(v.co.y * 0.25)
            v.co.z += wobble

        bm.to_mesh(mesh)
        bm.free()
        set_smooth_shading(mesh)

        obj = bpy.data.objects.new(name, mesh)
        obj.location = Vector((cx, cy, cz))
        set_no_shadow(obj)
        obj.data.materials.append(mat_cloud)
        link_object_to_collection(obj, col)
        created.append(obj)

    return created


def create_solar_glow(col):
    """
    Crea un resplandor solar aditivo suave en el horizonte izquierdo (-110, 75, 22),
    orientado hacia Camera_Hero para potenciar el contraluz dorado de la Lámina 5.
    """
    glow_name = "Resplandor_Solar_Horizonte"
    remove_existing_object_in_collection(glow_name, col)

    mat_name = "Mat_Resplandor_Solar_Aditivo"
    existing_mat = bpy.data.materials.get(mat_name)
    if existing_mat is not None:
        bpy.data.materials.remove(existing_mat, do_unlink=True)

    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    configure_alpha_blend_material(mat)

    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_texcoord = nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-860, 0)

    # Centrar coordenadas UV/Generated en [-1, 1] para gradiente esférico radial
    n_mapping = nodes.new("ShaderNodeMapping")
    n_mapping.location = (-660, 0)
    set_input_safe(n_mapping, "Location", (-1.0, -1.0, 0.0))
    set_input_safe(n_mapping, "Scale", (2.0, 2.0, 1.0))

    n_grad = nodes.new("ShaderNodeTexGradient")
    n_grad.gradient_type = "QUADRATIC_SPHERE"
    n_grad.location = (-440, 0)

    n_ramp = nodes.new("ShaderNodeValToRGB")
    n_ramp.location = (-220, 80)
    n_ramp.color_ramp.interpolation = "EASE"
    elems = n_ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = (0.0, 0.0, 0.0, 1.0)
    elems[1].position = 0.92
    elems[1].color = hex_to_linear_rgba("#FFF5DC")
    e_mid = elems.new(0.45)
    e_mid.color = hex_to_linear_rgba("#FFE2B3")

    n_emit = nodes.new("ShaderNodeEmission")
    n_emit.location = (60, 120)
    set_input_safe(n_emit, "Strength", 2.4)

    n_transp = nodes.new("ShaderNodeBsdfTransparent")
    n_transp.location = (60, -60)

    # Add Shader (Transparent + Emission) genera brillo aditivo puro sin oscurecer el cielo
    n_add = nodes.new("ShaderNodeAddShader")
    n_add.location = (280, 60)

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (480, 60)

    link_safe(links, n_texcoord, "Generated", n_mapping, "Vector")
    link_safe(links, n_mapping, "Vector", n_grad, "Vector")
    link_safe(links, n_grad, "Fac", n_ramp, "Fac")
    link_safe(links, n_ramp, "Color", n_emit, "Color")
    link_safe(links, n_transp, "BSDF", n_add, 0)
    link_safe(links, n_emit, "Emission", n_add, 1)
    link_safe(links, n_add, "Shader", n_out, "Surface")

    # Plano billboard amplio orientado hacia la cámara hero
    mesh = bpy.data.meshes.new(f"{glow_name}_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=48.0)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(glow_name, mesh)
    glow_pos = Vector((-110.0, 75.0, 22.0))
    obj.location = glow_pos
    # La normal +Z del plano apunta hacia Camera_Hero
    direction_to_cam = (CAMERA_LOCATION - glow_pos).normalized()
    obj.rotation_euler = direction_to_cam.to_track_quat("Z", "Y").to_euler("XYZ")
    set_no_shadow(obj)
    obj.data.materials.append(mat)
    link_object_to_collection(obj, col)
    return obj


def create_valley_mist(col):
    """Crea capas sutiles de bruma luminosa flotando sobre el valle del río."""
    mat_name = "Mat_Bruma_Valle"
    existing_mat = bpy.data.materials.get(mat_name)
    if existing_mat is not None:
        bpy.data.materials.remove(existing_mat, do_unlink=True)

    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    configure_alpha_blend_material(mat)

    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_texcoord = nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-860, 0)

    n_mapping = nodes.new("ShaderNodeMapping")
    n_mapping.location = (-660, -80)
    set_input_safe(n_mapping, "Location", (-1.0, -1.0, 0.0))
    set_input_safe(n_mapping, "Scale", (2.0, 2.0, 1.0))

    n_grad = nodes.new("ShaderNodeTexGradient")
    n_grad.gradient_type = "QUADRATIC_SPHERE"
    n_grad.location = (-440, -80)

    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.location = (-440, 140)
    set_input_safe(n_noise, "Scale", 3.5)
    set_input_safe(n_noise, "Detail", 4.0)

    n_mul1 = nodes.new("ShaderNodeMath")
    n_mul1.operation = "MULTIPLY"
    n_mul1.use_clamp = True
    n_mul1.location = (-200, 20)

    n_mul2 = nodes.new("ShaderNodeMath")
    n_mul2.operation = "MULTIPLY"
    n_mul2.use_clamp = True
    n_mul2.location = (0, 20)
    set_input_safe(n_mul2, 1, 0.14)

    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (220, 120)
    set_input_safe(n_bsdf, "Base Color", hex_to_linear_rgba("#E8F2FA"))
    set_input_safe(n_bsdf, "Roughness", 1.0)
    set_input_safe(n_bsdf, "Specular IOR Level", 0.0)
    set_input_safe(n_bsdf, "Emission Color", hex_to_linear_rgba("#FFF0D8"))
    set_input_safe(n_bsdf, "Emission Strength", 0.22)

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (520, 120)

    link_safe(links, n_texcoord, "Generated", n_noise, "Vector")
    link_safe(links, n_texcoord, "Generated", n_mapping, "Vector")
    link_safe(links, n_mapping, "Vector", n_grad, "Vector")
    link_safe(links, n_noise, "Fac", n_mul1, 0)
    link_safe(links, n_grad, "Fac", n_mul1, 1)
    link_safe(links, n_mul1, "Value", n_mul2, 0)
    link_safe(links, n_mul2, "Value", n_bsdf, "Alpha")
    link_safe(links, n_bsdf, "BSDF", n_out, "Surface")

    mist_layers = [
        ("Bruma_Valle_01", Vector((-8.0, 48.0, 4.5)), (95.0, 38.0, 1.0)),
        ("Bruma_Valle_02", Vector((14.0, 86.0, 7.5)), (125.0, 48.0, 1.0)),
        ("Bruma_Valle_03", Vector((-16.0, 122.0, 11.5)), (150.0, 56.0, 1.0)),
    ]

    created = []
    for name, loc, scale in mist_layers:
        remove_existing_object_in_collection(name, col)
        mesh = bpy.data.meshes.new(f"{name}_Mesh")
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=1.0)
        bm.to_mesh(mesh)
        bm.free()

        obj = bpy.data.objects.new(name, mesh)
        obj.location = loc
        obj.scale = scale
        set_no_shadow(obj)
        obj.data.materials.append(mat)
        link_object_to_collection(obj, col)
        created.append(obj)

    return created


# =============================================================================
# 5. GUARDADO .BLEND Y EXPORTACIÓN .GLB
# =============================================================================

def ensure_object_mode():
    """Asegura que el contexto esté en OBJECT mode antes de seleccionar/exportar."""
    active = bpy.context.view_layer.objects.active
    if active is not None and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except RuntimeError:
            pass


def export_objects_to_glb(filepath: str, objects: list):
    """Exporta una lista concreta de objetos a formato GLB de forma segura."""
    ensure_object_mode()

    prev_selected = [obj for obj in bpy.context.scene.objects if obj.select_get()]
    prev_active = bpy.context.view_layer.objects.active

    try:
        for obj in bpy.context.scene.objects:
            obj.select_set(False)

        exportable = [
            obj for obj in objects
            if obj.name in bpy.context.view_layer.objects
            and obj.type not in ("CAMERA", "LIGHT")
        ]
        if not exportable:
            print(f"[utopia_05_cielo_render] AVISO: sin objetos exportables para {filepath}")
            return False

        for obj in exportable:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = exportable[0]

        export_kwargs = {
            "filepath": filepath,
            "export_format": "GLB",
            "use_selection": True,
            "export_apply": True,
            "export_cameras": False,
            "export_lights": False,
        }
        try:
            bpy.ops.export_scene.gltf(**export_kwargs)
        except TypeError:
            # Fallback mínimo si alguna bandera opcional cambia de firma
            bpy.ops.export_scene.gltf(
                filepath=filepath,
                export_format="GLB",
                use_selection=True,
            )
        print(f"[utopia_05_cielo_render] Exportado GLB: {filepath} ({len(exportable)} objetos)")
        return True
    finally:
        for obj in bpy.context.scene.objects:
            obj.select_set(False)
        for obj in prev_selected:
            if obj.name in bpy.context.scene.objects:
                obj.select_set(True)
        bpy.context.view_layer.objects.active = prev_active


def save_and_export_all(scene):
    """Guarda el .blend completo y exporta los tres archivos .glb requeridos."""
    os.makedirs(EXPORT_DIR, exist_ok=True)

    # 1. Guardar escena completa .blend
    blend_path = os.path.join(EXPORT_DIR, BLEND_FILENAME)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[utopia_05_cielo_render] Escena guardada en: {blend_path}")

    # 2. Exportar utopia_ciudad.glb (escena completa sin cámaras ni luces)
    ciudad_objs = [
        obj for obj in scene.objects
        if obj.type not in ("CAMERA", "LIGHT")
    ]
    export_objects_to_glb(os.path.join(EXPORT_DIR, GLB_CIUDAD), ciudad_objs)

    # 3. Exportar utopia_cupula_colonia.glb (COL_Cupulas)
    col_cupulas = bpy.data.collections.get(COL_CUPULAS_NAME)
    if col_cupulas is not None:
        export_objects_to_glb(
            os.path.join(EXPORT_DIR, GLB_CUPULA),
            list(col_cupulas.all_objects),
        )
    else:
        print(f"[utopia_05_cielo_render] AVISO: colección '{COL_CUPULAS_NAME}' no encontrada.")

    # 4. Exportar utopia_nave_templado.glb (COL_Naves)
    col_naves = bpy.data.collections.get(COL_NAVES_NAME)
    if col_naves is not None:
        export_objects_to_glb(
            os.path.join(EXPORT_DIR, GLB_NAVE),
            list(col_naves.all_objects),
        )
    else:
        print(f"[utopia_05_cielo_render] AVISO: colección '{COL_NAVES_NAME}' no encontrada.")


# =============================================================================
# PUNTO DE ENTRADA PRINCIPAL
# =============================================================================

def main():
    scene = bpy.context.scene
    col = get_or_create_collection(COLLECTION_NAME)

    configure_render_settings(scene)
    create_hero_camera(scene, col)
    create_lighting(col)
    build_world_shader(scene)
    create_planets(col)
    create_horizon_clouds(col)
    create_solar_glow(col)
    create_valley_mist(col)
    save_and_export_all(scene)

    print("[utopia_05_cielo_render] Cielo, planetas, cámara hero y exportación completados.")


if __name__ == "__main__":
    main()
