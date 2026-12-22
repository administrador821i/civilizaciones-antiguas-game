# -*- coding: utf-8 -*-
"""
Ciudad Utopía Solarpunk — Módulo 01: Terreno, Acantilados, Río Turquesa,
Cascadas y Rocas Templado-Fresco (Láminas 1, 2, 5 y 6).

Compatible con Blender 5.3.1 (escala 1:10).
Sistema de coordenadas compartido:
  - Z = 0.0: nivel del río turquesa
  - Cámara principal (referencia): (-42, -78, 18) mirando hacia (8, 40, 8)
  - Colecciones creadas: COL_Terreno, COL_Agua, COL_Rocas
"""

import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, noise


# =============================================================================
# UTILIDADES GENERALES Y COMPATIBILIDAD BLENDER 5.3
# =============================================================================

def hex_to_linear_rgba(hex_str, alpha=1.0):
    """Convierte un color hexadecimal sRGB (#RRGGBB) a RGBA lineal para Blender."""
    s = hex_str.lstrip("#")
    r_s = int(s[0:2], 16) / 255.0
    g_s = int(s[2:4], 16) / 255.0
    b_s = int(s[4:6], 16) / 255.0

    def srgb_to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (srgb_to_lin(r_s), srgb_to_lin(g_s), srgb_to_lin(b_s), alpha)


def set_socket(node, names, value):
    """Asigna valor a un socket de entrada comprobando su existencia."""
    if isinstance(names, str):
        names = (names,)
    for name in names:
        if name in node.inputs:
            node.inputs[name].default_value = value
            return True
    return False


def get_input(node, names):
    """Obtiene un socket de entrada por lista de nombres candidatos."""
    if isinstance(names, str):
        names = (names,)
    for name in names:
        if name in node.inputs:
            return node.inputs[name]
    return None


def get_output(node, names):
    """Obtiene un socket de salida por lista de nombres candidatos."""
    if isinstance(names, str):
        names = (names,)
    for name in names:
        if name in node.outputs:
            return node.outputs[name]
    return None


def make_mix_rgba(nodes, blend_type="MIX", clamp_factor=True):
    """Crea un ShaderNodeMix configurado en RGBA y devuelve (node, fac, A, B, result)."""
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = blend_type
    mix.clamp_factor = clamp_factor

    fac_in = next((i for i in mix.inputs if i.type == "VALUE"), mix.inputs[0])
    rgba_ins = [i for i in mix.inputs if i.type == "RGBA"]
    rgba_out = next((o for o in mix.outputs if o.type == "RGBA"), mix.outputs[2])
    return mix, fac_in, rgba_ins[0], rgba_ins[1], rgba_out


def make_mix_float(nodes, clamp_factor=True):
    """Crea un ShaderNodeMix configurado en FLOAT y devuelve (node, fac, A, B, result)."""
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "FLOAT"
    mix.clamp_factor = clamp_factor

    val_ins = [i for i in mix.inputs if i.type == "VALUE"]
    val_out = next((o for o in mix.outputs if o.type == "VALUE"), mix.outputs[0])
    return mix, val_ins[0], val_ins[1], val_ins[2], val_out


def smoothstep(edge0, edge1, x):
    """Interpolación hermite suave entre edge0 y edge1."""
    if edge0 == edge1:
        return 0.0 if x < edge0 else 1.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def fbm2(x, y, octaves=4, lacunarity=2.05, gain=0.5, seed=0.0):
    """Ruido fractal (fBm) 2D usando mathutils.noise.noise (estable en todas las versiones)."""
    total = 0.0
    amp = 0.5
    freq = 1.0
    norm = 0.0
    for i in range(octaves):
        p = Vector((x * freq + seed * 17.3 + i * 3.1, y * freq - seed * 11.7 + i * 5.7, seed * 0.7))
        total += amp * noise.noise(p)
        norm += amp
        freq *= lacunarity
        amp *= gain
    return total / norm if norm > 0.0 else 0.0


def ridged_fbm2(x, y, octaves=4, lacunarity=2.1, gain=0.5, seed=0.0):
    """Ruido ridged multifractal 2D para crestas montañosas y fracturas de acantilado."""
    total = 0.0
    amp = 0.5
    freq = 1.0
    norm = 0.0
    for i in range(octaves):
        p = Vector((x * freq + seed * 13.1 + i * 7.3, y * freq + seed * 19.4 - i * 4.1, seed * 1.1))
        n = 1.0 - abs(noise.noise(p))
        total += amp * (n * n)
        norm += amp
        freq *= lacunarity
        amp *= gain
    return total / norm if norm > 0.0 else 0.0


def set_smooth_shading(mesh):
    """Activa sombreado suave en todos los polígonos sin depender de bpy.ops."""
    if len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


# =============================================================================
# 1. LIMPIEZA DE ESCENA Y COLECCIONES
# =============================================================================

def clear_scene_and_create_collections():
    """Limpia objetos, colecciones y bloques huérfanos; crea COL_Terreno, COL_Agua, COL_Rocas."""
    scene = bpy.context.scene

    # Eliminar todos los objetos existentes
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    # Eliminar colecciones hijas de la colección raíz
    for col in list(scene.collection.children):
        scene.collection.children.unlink(col)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)

    # Purgar bloques de datos huérfanos (mallas, materiales, curvas, etc.)
    for data_block in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.curves,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.images,
        bpy.data.node_groups,
    ):
        for item in list(data_block):
            if item.users == 0:
                data_block.remove(item)

    col_terreno = bpy.data.collections.new("COL_Terreno")
    col_agua = bpy.data.collections.new("COL_Agua")
    col_rocas = bpy.data.collections.new("COL_Rocas")

    scene.collection.children.link(col_terreno)
    scene.collection.children.link(col_agua)
    scene.collection.children.link(col_rocas)

    return col_terreno, col_agua, col_rocas


def link_object(obj, collection):
    """Vincula un objeto exclusivamente a la colección indicada."""
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)


# =============================================================================
# 2. FUNCIÓN TOPOGRÁFICA DEL VALLE UTOPÍA (COMPARTIDA PARA TERRENO, AGUA Y ROCAS)
# =============================================================================

# Puntos de control del cauce sinuoso: (-25,-80) -> (-10,-25) -> (0,15) -> (10,95)
RIVER_CTRL_PTS = [
    (-135.0, -35.0),
    (-80.0, -25.0),
    (-25.0, -10.0),
    (15.0, 0.0),
    (95.0, 10.0),
    (155.0, 16.0),
]


def river_center_x(y):
    """Devuelve la coordenada X del eje del río para una Y dada usando Catmull-Rom."""
    pts = RIVER_CTRL_PTS
    if y <= pts[0][0]:
        return pts[0][1]
    if y >= pts[-1][0]:
        return pts[-1][1]

    # Localizar segmento
    idx = 0
    for i in range(len(pts) - 1):
        if pts[i][0] <= y <= pts[i + 1][0]:
            idx = i
            break

    y1, x1 = pts[idx]
    y2, x2 = pts[idx + 1]
    t = (y - y1) / (y2 - y1)

    # Tangentes Catmull-Rom en función de Y
    if idx == 0:
        m1 = (x2 - x1) / (y2 - y1)
    else:
        y0, x0 = pts[idx - 1]
        m1 = (x2 - x0) / (y2 - y0)

    if idx + 1 == len(pts) - 1:
        m2 = (x2 - x1) / (y2 - y1)
    else:
        y3, x3 = pts[idx + 2]
        m2 = (x3 - x1) / (y3 - y1)

    dy = y2 - y1
    t2 = t * t
    t3 = t2 * t
    h00 = 2.0 * t3 - 3.0 * t2 + 1.0
    h10 = t3 - 2.0 * t2 + t
    h01 = -2.0 * t3 + 3.0 * t2
    h11 = t3 - t2

    base_x = h00 * x1 + h10 * dy * m1 + h01 * x2 + h11 * dy * m2
    # Ligera sinuosidad natural adicional
    meander = 1.8 * math.sin(y * 0.055 + 0.6)
    return base_x + meander


def river_half_width(y):
    """Semiancho del río (ancho total 14–26 unidades), más amplio en la cuenca central."""
    central_basin = math.exp(-((y - 10.0) / 48.0) ** 2)
    south_flare = math.exp(-((y + 70.0) / 40.0) ** 2) * 0.35
    w_var = 0.8 * math.sin(y * 0.08) + 0.5 * math.cos(y * 0.13)
    half_w = 8.2 + 4.4 * central_basin + 1.8 * south_flare + w_var
    return clamp(half_w, 7.0, 13.0)


def terrace_height(h, step=2.1, strength=0.48):
    """Aplica aterrazado orgánico suave para las colinas verdes del Este."""
    if h <= 0.5:
        return h
    scaled = h / step
    base = math.floor(scaled)
    frac = scaled - base
    # Transición suave entre peldaños para evitar escalones artificiales
    s = smoothstep(0.18, 0.82, frac)
    terraced = (base + s) * step
    return h * (1.0 - strength) + terraced * strength


def eval_terrain_height(x, y):
    """
    Calcula la elevación Z del valle en (x, y) combinando:
      1. Cauce sinuoso del río (Z < -1.6)
      2. Acantilados abruptos al Oeste (X = -75..-34, Y = -35..+45, Z = +14..+22)
      3. Colinas aterrazadas verdes al Este (X = +22..+75, Y = -55..+35, Z = +6..+14)
      4. Mirador musgoso en primer plano Suroeste (X = -50..-28, Y = -85..-60, Z = +12..+16)
      5. Cordillera montañosa lejana al Norte (Y = +95..+145, Z = +18..+45)
    """
    rx = river_center_x(y)
    rw = river_half_width(y)
    dx_river = x - rx
    abs_dx = abs(dx_river)

    # Relieve base suave de fondo de valle
    n_macro = fbm2(x * 0.015, y * 0.015, octaves=4, seed=1.2)
    n_mid = fbm2(x * 0.045, y * 0.045, octaves=3, seed=4.7)
    n_detail = fbm2(x * 0.12, y * 0.12, octaves=2, seed=9.3)
    n_ridge = ridged_fbm2(x * 0.022, y * 0.022, octaves=4, seed=2.8)

    # Altura base del valle (suave elevación alejándose del río)
    h = 1.4 + 0.045 * max(0.0, abs_dx - rw) + 1.8 * n_macro + 0.55 * n_mid

    # -------------------------------------------------------------------------
    # A) ACANTILADOS ABRUPTOS AL OESTE (X = -75..-34, Y = -35..+45, Z = +14..+22)
    # -------------------------------------------------------------------------
    # Pared escarpada subiendo desde X ≈ -32..-39 hacia el Oeste
    cliff_edge_x = -34.5 + 2.4 * math.sin(y * 0.095) + 1.8 * fbm2(x * 0.05, y * 0.05, octaves=2, seed=3.1)
    west_rise = smoothstep(cliff_edge_x + 5.5, cliff_edge_x - 6.5, x)
    # Envolvente en Y centrada en -35..+45, con continuación natural al norte/oeste
    cliff_y_mask = smoothstep(-58.0, -32.0, y) * (1.0 - 0.35 * smoothstep(45.0, 88.0, y))
    west_plateau_h = 15.8 + 4.8 * n_ridge + 2.2 * n_macro + 0.7 * n_detail
    # Estratos horizontales sutiles en la pared vertical del acantilado
    strata = 0.55 * math.sin(west_rise * math.pi * 5.0 + n_mid * 2.5) * (west_rise * (1.0 - west_rise) * 4.0)
    # Borde exterior oeste más alto para enmarcar el valle
    far_west_boost = smoothstep(-72.0, -135.0, x) * (8.0 + 7.0 * n_ridge)
    h_west_cliff = (west_plateau_h + strata) * west_rise * cliff_y_mask + far_west_boost

    # -------------------------------------------------------------------------
    # B) COLINAS ATERRAZADAS VERDES AL ESTE (X = +22..+75, Y = -55..+35, Z = +6..+14)
    # -------------------------------------------------------------------------
    east_rise = smoothstep(rx + rw + 2.0, 56.0, x)
    east_y_mask = smoothstep(-95.0, -52.0, y) * (1.0 - 0.25 * smoothstep(38.0, 88.0, y))
    east_raw = (7.2 + 5.4 * smoothstep(22.0, 75.0, x) + 2.8 * n_macro + 1.1 * n_mid) * east_rise * east_y_mask
    h_east_hills = terrace_height(east_raw, step=2.1, strength=0.52)
    # Colinas lejanas al Este para cerrar el horizonte derecho
    far_east_boost = smoothstep(72.0, 140.0, x) * (6.5 + 8.5 * n_ridge)

    # -------------------------------------------------------------------------
    # C) MIRADOR MUSGOSO EN PRIMER PLANO SUROESTE (X = -50..-28, Y = -85..-60, Z = +12..+16)
    # -------------------------------------------------------------------------
    # Promontorio natural desde donde observa la cámara (-42, -78, 18)
    dx_mir = (x - (-39.0)) / 18.5
    dy_mir = (y - (-72.5)) / 18.0
    r_mir = math.sqrt(dx_mir * dx_mir + dy_mir * dy_mir)
    mir_mask = 1.0 - smoothstep(0.45, 1.35, r_mir)
    # Meseta suave alrededor de Z = 13.2..15.2 (garantizando Z < 16.0 bajo la cámara en Z = 18)
    mir_target = 13.8 + 1.4 * n_macro + 0.45 * n_mid + 0.2 * n_detail
    # Aplanar ligeramente la zona exacta de la cámara (-42, -78) para vista limpia
    cam_dist = math.hypot(x - (-42.0), y - (-78.0))
    cam_pad = 1.0 - smoothstep(2.0, 9.0, cam_dist)
    mir_target = mir_target * (1.0 - 0.55 * cam_pad) + 14.2 * (0.55 * cam_pad)

    # -------------------------------------------------------------------------
    # D) CORDILLERA MONTAÑOSA LEJANA AL NORTE (Y = +95..+145, Z = +18..+45)
    # -------------------------------------------------------------------------
    north_mask = smoothstep(72.0, 128.0, y)
    # Garganta del río atravesando la cordillera alrededor de rx (X ≈ 10..16)
    gorge_factor = 0.28 + 0.72 * smoothstep(10.0, 42.0, abs_dx)
    north_peaks = (
        16.0
        + 26.0 * ridged_fbm2(x * 0.018, y * 0.018, octaves=5, seed=7.4)
        + 7.5 * fbm2(x * 0.032, y * 0.032, octaves=3, seed=5.2)
    )
    h_north_mtns = north_peaks * north_mask * gorge_factor

    # Combinar características topográficas
    h = max(h, h_west_cliff)
    h = max(h, h_east_hills + far_east_boost)
    h = h * (1.0 - mir_mask) + max(h, mir_target) * mir_mask
    h = max(h, h_north_mtns)

    # Ligero relieve natural al sur para no dejar bordes planos
    south_edge = smoothstep(-90.0, -135.0, y) * smoothstep(rw + 4.0, rw + 30.0, abs_dx)
    h += south_edge * (4.5 + 3.0 * n_macro)

    # -------------------------------------------------------------------------
    # E) EXCAVACIÓN DEL CAUCE DEL RÍO (Z < -1.6 en el canal)
    #    + LAGOON DE CAÍDA DE CASCADAS AL PIE DEL ACANTILADO OESTE
    # -------------------------------------------------------------------------
    # Extender una ensenada/laguna turquesa hasta X ≈ -32.5 al pie de las 5 cascadas (Y = -36..+18)
    wf_y_mask = smoothstep(-44.0, -34.0, y) * (1.0 - smoothstep(16.0, 26.0, y))
    eff_west_edge = (rx - rw) * (1.0 - wf_y_mask) + min(rx - rw, -31.5) * wf_y_mask
    eff_east_edge = rx + rw

    if x < eff_west_edge:
        dist_outside = eff_west_edge - x
        bank_span = 4.2 * (1.0 - 0.35 * wf_y_mask)
    elif x > eff_east_edge:
        dist_outside = x - eff_east_edge
        bank_span = 6.5
    else:
        dist_outside = 0.0
        bank_span = 5.0

    river_t = smoothstep(0.0, bank_span, dist_outside)
    # Profundidad del lecho bajo Z = -1.6 en todo el canal y poza de cascadas
    center_norm = clamp(abs_dx / max(rw, 1.0), 0.0, 1.0)
    river_bed_z = -2.45 + 0.35 * n_mid - 0.35 * (1.0 - center_norm)

    # Mezclar suavemente el cauce con las orillas
    h = river_bed_z * (1.0 - river_t) + h * river_t

    # Garantizar cauce claramente sumergido en el canal central
    if dist_outside == 0.0:
        h = min(h, -1.75 + 0.15 * n_detail)

    return h


# =============================================================================
# 3. MATERIALES PBR (BLENDER 5.3 SAFE)
# =============================================================================

def create_mat_valle_verde():
    """
    Mat_Valle_Verde: BSDF_PRINCIPLED con máscara por pendiente (Normal.Z) y altura:
      - Hierba verde luminosa (#3A5F2E / #6FA44C) en pendientes suaves
      - Roca gris húmeda (#4E5A5C / #7A837E) en acantilados verticales
      - Piedra húmeda oscura en orillas/lecho del río
      - Bump procedural de ruido multiescala
    """
    mat = bpy.data.materials.new("Mat_Valle_Verde")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (950, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (620, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Geometría (Posición y Normal en mundo)
    geom = nodes.new("ShaderNodeNewGeometry")
    geom.location = (-950, 120)

    sep_norm = nodes.new("ShaderNodeSeparateXYZ")
    sep_norm.location = (-720, 260)
    links.new(geom.outputs["Normal"], sep_norm.inputs["Vector"])

    sep_pos = nodes.new("ShaderNodeSeparateXYZ")
    sep_pos.location = (-720, 40)
    links.new(geom.outputs["Position"], sep_pos.inputs["Vector"])

    # Ruidos procedurales en coordenadas de mundo
    noise_macro = nodes.new("ShaderNodeTexNoise")
    noise_macro.location = (-720, -200)
    set_socket(noise_macro, "Scale", 0.055)
    set_socket(noise_macro, "Detail", 6.0)
    set_socket(noise_macro, "Roughness", 0.58)
    links.new(geom.outputs["Position"], noise_macro.inputs["Vector"])

    noise_detail = nodes.new("ShaderNodeTexNoise")
    noise_detail.location = (-720, -440)
    set_socket(noise_detail, "Scale", 0.42)
    set_socket(noise_detail, "Detail", 8.0)
    set_socket(noise_detail, "Roughness", 0.65)
    links.new(geom.outputs["Position"], noise_detail.inputs["Vector"])

    # Perturbar Normal.Z con ruido para transición orgánica entre roca y hierba
    math_perturb = nodes.new("ShaderNodeMath")
    math_perturb.operation = "MULTIPLY_ADD"
    math_perturb.location = (-460, 260)
    math_perturb.inputs[1].default_value = 0.16
    links.new(noise_macro.outputs["Fac"], math_perturb.inputs[0])
    links.new(sep_norm.outputs["Z"], math_perturb.inputs[2])

    # Rampa de pendiente: 0 = acantilado vertical (roca), 1 = pendiente suave (hierba)
    ramp_slope = nodes.new("ShaderNodeValToRGB")
    ramp_slope.location = (-240, 280)
    ramp_slope.color_ramp.elements[0].position = 0.72
    ramp_slope.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_slope.color_ramp.elements[1].position = 0.87
    ramp_slope.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    links.new(math_perturb.outputs["Value"], ramp_slope.inputs["Fac"])

    # Máscara de altura: orilla/lecho bajo Z = 0.55 sin hierba
    ramp_height = nodes.new("ShaderNodeValToRGB")
    ramp_height.location = (-240, 40)
    ramp_height.color_ramp.elements[0].position = 0.0
    ramp_height.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_height.color_ramp.elements[1].position = 1.0
    ramp_height.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    map_h = nodes.new("ShaderNodeMapRange")
    map_h.location = (-460, 40)
    map_h.clamp = True
    set_socket(map_h, "From Min", 0.15)
    set_socket(map_h, "From Max", 1.35)
    set_socket(map_h, "To Min", 0.0)
    set_socket(map_h, "To Max", 1.0)
    links.new(sep_pos.outputs["Z"], map_h.inputs["Value"])
    links.new(map_h.outputs["Result"], ramp_height.inputs["Fac"])

    # Máscara final de hierba = pendiente * altura_sobre_agua
    mask_grass = nodes.new("ShaderNodeMath")
    mask_grass.operation = "MULTIPLY"
    mask_grass.location = (20, 220)
    links.new(ramp_slope.outputs["Color"], mask_grass.inputs[0])
    links.new(ramp_height.outputs["Color"], mask_grass.inputs[1])

    # Color de hierba (#3A5F2E oscuro a #6FA44C luminoso)
    mix_grass, g_fac, g_a, g_b, g_out = make_mix_rgba(nodes)
    mix_grass.location = (20, -20)
    g_a.default_value = hex_to_linear_rgba("#3A5F2E")
    g_b.default_value = hex_to_linear_rgba("#6FA44C")
    links.new(noise_macro.outputs["Fac"], g_fac)

    # Color de roca húmeda (#4E5A5C oscuro a #7A837E claro)
    mix_rock, r_fac, r_a, r_b, r_out = make_mix_rgba(nodes)
    mix_rock.location = (20, -240)
    r_a.default_value = hex_to_linear_rgba("#4E5A5C")
    r_b.default_value = hex_to_linear_rgba("#7A837E")
    links.new(noise_detail.outputs["Fac"], r_fac)

    # Mezclar roca y hierba según máscara
    mix_col, c_fac, c_a, c_b, c_out = make_mix_rgba(nodes)
    mix_col.location = (300, 80)
    links.new(mask_grass.outputs["Value"], c_fac)
    links.new(r_out, c_a)
    links.new(g_out, c_b)
    links.new(c_out, get_input(bsdf, "Base Color"))

    # Rugosidad: roca húmeda 0.54, hierba 0.80
    mix_rough, ro_fac, ro_a, ro_b, ro_out = make_mix_float(nodes)
    mix_rough.location = (300, -140)
    ro_a.default_value = 0.54
    ro_b.default_value = 0.80
    links.new(mask_grass.outputs["Value"], ro_fac)
    links.new(ro_out, get_input(bsdf, "Roughness"))

    # Bump procedural combinando macro + detalle
    bump_mix = nodes.new("ShaderNodeMath")
    bump_mix.operation = "MULTIPLY_ADD"
    bump_mix.location = (60, -440)
    bump_mix.inputs[1].default_value = 0.65
    links.new(noise_detail.outputs["Fac"], bump_mix.inputs[0])
    links.new(noise_macro.outputs["Fac"], bump_mix.inputs[2])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (340, -380)
    set_socket(bump, "Strength", 0.35)
    set_socket(bump, "Distance", 0.25)
    links.new(bump_mix.outputs["Value"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], get_input(bsdf, "Normal"))

    return mat


def create_mat_agua_turquesa():
    """
    Mat_Agua_Turquesa:
      - #2FB6A7 / #7CE0EE
      - Roughness 0.06, IOR 1.333, Transmission Weight 0.72
      - ShaderNodeTexNoise -> Bump suave
    """
    mat = bpy.data.materials.new("Mat_Agua_Turquesa")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (420, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_socket(bsdf, "Roughness", 0.06)
    set_socket(bsdf, "IOR", 1.333)
    set_socket(bsdf, ("Transmission Weight", "Transmission"), 0.72)
    set_socket(bsdf, ("Coat Weight", "Clearcoat"), 0.25)
    set_socket(bsdf, ("Coat Roughness", "Clearcoat Roughness"), 0.04)

    # Coordenadas y flujo del río
    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-720, -100)

    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-500, -100)
    # Ondas ligeramente estiradas en X para simular corriente longitudinal en Y
    set_socket(mapping, "Scale", (1.6, 0.75, 1.0))
    links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

    # Ruido para variación de color turquesa
    noise_col = nodes.new("ShaderNodeTexNoise")
    noise_col.location = (-260, 120)
    set_socket(noise_col, "Scale", 0.14)
    set_socket(noise_col, "Detail", 4.0)
    set_socket(noise_col, "Roughness", 0.5)
    links.new(mapping.outputs["Vector"], noise_col.inputs["Vector"])

    layer_w = nodes.new("ShaderNodeLayerWeight")
    layer_w.location = (-260, 320)
    set_socket(layer_w, "Blend", 0.25)

    mix_fac = nodes.new("ShaderNodeMath")
    mix_fac.operation = "MULTIPLY_ADD"
    mix_fac.location = (-40, 220)
    mix_fac.inputs[1].default_value = 0.55
    links.new(noise_col.outputs["Fac"], mix_fac.inputs[0])
    links.new(layer_w.outputs["Facing"], mix_fac.inputs[2])

    mix_col, c_fac, c_a, c_b, c_out = make_mix_rgba(nodes)
    mix_col.location = (160, 140)
    c_a.default_value = hex_to_linear_rgba("#2FB6A7")
    c_b.default_value = hex_to_linear_rgba("#7CE0EE")
    links.new(mix_fac.outputs["Value"], c_fac)
    links.new(c_out, get_input(bsdf, "Base Color"))

    # Ruido fino para ondas suaves -> Bump
    noise_wave = nodes.new("ShaderNodeTexNoise")
    noise_wave.location = (-260, -180)
    set_socket(noise_wave, "Scale", 1.35)
    set_socket(noise_wave, "Detail", 6.0)
    set_socket(noise_wave, "Roughness", 0.52)
    links.new(mapping.outputs["Vector"], noise_wave.inputs["Vector"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (140, -180)
    set_socket(bump, "Strength", 0.07)
    set_socket(bump, "Distance", 0.08)
    links.new(noise_wave.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], get_input(bsdf, "Normal"))

    return mat


def create_mat_cascada_espuma():
    """
    Mat_Cascada_Espuma: cortinas translúcidas blancas/turquesa con vetas verticales
    y emisivo suave para las 5 cascadas múltiples.
    """
    mat = bpy.data.materials.new("Mat_Cascada_Espuma")
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"

    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (420, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_socket(bsdf, "Roughness", 0.22)
    set_socket(bsdf, "IOR", 1.333)
    set_socket(bsdf, ("Transmission Weight", "Transmission"), 0.35)
    set_socket(bsdf, ("Emission Color", "Emission"), hex_to_linear_rgba("#C8F6FA"))
    set_socket(bsdf, "Emission Strength", 0.42)

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-740, 0)

    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-520, 0)
    # Estirar verticalmente para vetas de caída de agua
    set_socket(mapping, "Scale", (3.2, 3.2, 0.35))
    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])

    noise_streak = nodes.new("ShaderNodeTexNoise")
    noise_streak.location = (-280, 60)
    set_socket(noise_streak, "Scale", 4.5)
    set_socket(noise_streak, "Detail", 7.0)
    set_socket(noise_streak, "Roughness", 0.6)
    links.new(mapping.outputs["Vector"], noise_streak.inputs["Vector"])

    # Rampa de espuma blanca vs agua turquesa
    ramp_col = nodes.new("ShaderNodeValToRGB")
    ramp_col.location = (-40, 140)
    ramp_col.color_ramp.elements[0].position = 0.28
    ramp_col.color_ramp.elements[0].color = hex_to_linear_rgba("#7CE0EE")
    ramp_col.color_ramp.elements[1].position = 0.68
    ramp_col.color_ramp.elements[1].color = hex_to_linear_rgba("#F2FDFF")
    links.new(noise_streak.outputs["Fac"], ramp_col.inputs["Fac"])
    links.new(ramp_col.outputs["Color"], get_input(bsdf, "Base Color"))

    # Alpha translúcido con vetas
    ramp_alpha = nodes.new("ShaderNodeValToRGB")
    ramp_alpha.location = (-40, -100)
    ramp_alpha.color_ramp.elements[0].position = 0.20
    ramp_alpha.color_ramp.elements[0].color = (0.38, 0.38, 0.38, 1.0)
    ramp_alpha.color_ramp.elements[1].position = 0.72
    ramp_alpha.color_ramp.elements[1].color = (0.90, 0.90, 0.90, 1.0)
    links.new(noise_streak.outputs["Fac"], ramp_alpha.inputs["Fac"])
    links.new(ramp_alpha.outputs["Color"], get_input(bsdf, "Alpha"))

    bump = nodes.new("ShaderNodeBump")
    bump.location = (180, -240)
    set_socket(bump, "Strength", 0.14)
    set_socket(bump, "Distance", 0.1)
    links.new(noise_streak.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], get_input(bsdf, "Normal"))

    return mat


def create_mat_espuma_niebla():
    """Mat_Espuma_Niebla: nubes suaves de espuma y bruma en la base de cada cascada."""
    mat = bpy.data.materials.new("Mat_Espuma_Niebla")
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"

    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (700, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (380, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_socket(bsdf, "Base Color", hex_to_linear_rgba("#EFFCFE"))
    set_socket(bsdf, "Roughness", 0.85)
    set_socket(bsdf, ("Emission Color", "Emission"), hex_to_linear_rgba("#DCF8FC"))
    set_socket(bsdf, "Emission Strength", 0.30)

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-560, -80)

    noise_mist = nodes.new("ShaderNodeTexNoise")
    noise_mist.location = (-340, -80)
    set_socket(noise_mist, "Scale", 2.4)
    set_socket(noise_mist, "Detail", 5.0)
    set_socket(noise_mist, "Roughness", 0.65)
    links.new(tex_coord.outputs["Object"], noise_mist.inputs["Vector"])

    layer_w = nodes.new("ShaderNodeLayerWeight")
    layer_w.location = (-340, 140)
    set_socket(layer_w, "Blend", 0.45)

    # Invertir Facing para que los bordes de la nube sean más transparentes
    inv_f = nodes.new("ShaderNodeMath")
    inv_f.operation = "SUBTRACT"
    inv_f.location = (-120, 140)
    inv_f.inputs[0].default_value = 1.0
    links.new(layer_w.outputs["Facing"], inv_f.inputs[1])

    mult_a = nodes.new("ShaderNodeMath")
    mult_a.operation = "MULTIPLY"
    mult_a.location = (100, 40)
    links.new(inv_f.outputs["Value"], mult_a.inputs[0])
    links.new(noise_mist.outputs["Fac"], mult_a.inputs[1])

    ramp_a = nodes.new("ShaderNodeValToRGB")
    ramp_a.location = (120, -140)
    ramp_a.color_ramp.elements[0].position = 0.08
    ramp_a.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1.0)
    ramp_a.color_ramp.elements[1].position = 0.65
    ramp_a.color_ramp.elements[1].color = (0.72, 0.72, 0.72, 1.0)
    links.new(mult_a.outputs["Value"], ramp_a.inputs["Fac"])
    links.new(ramp_a.outputs["Color"], get_input(bsdf, "Alpha"))

    return mat


def create_mat_roca_musgo():
    """
    Mat_Roca_Musgo (Lámina 6 - Templado-Fresco):
      - Normal.Z -> musgo (#3A5F2E / #6FA44C) en caras superiores
      - Piedra húmeda (#7A837E / #4E5A5C) en laterales y base
      - Roughness 0.72 + bump de ruido rocoso
    """
    mat = bpy.data.materials.new("Mat_Roca_Musgo")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (860, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (540, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    set_socket(bsdf, "Roughness", 0.72)

    geom = nodes.new("ShaderNodeNewGeometry")
    geom.location = (-840, 120)

    sep_n = nodes.new("ShaderNodeSeparateXYZ")
    sep_n.location = (-600, 220)
    links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])

    noise_stone = nodes.new("ShaderNodeTexNoise")
    noise_stone.location = (-600, -40)
    set_socket(noise_stone, "Scale", 1.8)
    set_socket(noise_stone, "Detail", 8.0)
    set_socket(noise_stone, "Roughness", 0.68)
    links.new(geom.outputs["Position"], noise_stone.inputs["Vector"])

    noise_moss = nodes.new("ShaderNodeTexNoise")
    noise_moss.location = (-600, -280)
    set_socket(noise_moss, "Scale", 3.6)
    set_socket(noise_moss, "Detail", 6.0)
    set_socket(noise_moss, "Roughness", 0.62)
    links.new(geom.outputs["Position"], noise_moss.inputs["Vector"])

    # Perturbar Normal.Z para borde orgánico del musgo
    moss_perturb = nodes.new("ShaderNodeMath")
    moss_perturb.operation = "MULTIPLY_ADD"
    moss_perturb.location = (-360, 200)
    moss_perturb.inputs[1].default_value = 0.25
    links.new(noise_moss.outputs["Fac"], moss_perturb.inputs[0])
    links.new(sep_n.outputs["Z"], moss_perturb.inputs[2])

    ramp_moss = nodes.new("ShaderNodeValToRGB")
    ramp_moss.location = (-140, 220)
    ramp_moss.color_ramp.elements[0].position = 0.56
    ramp_moss.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_moss.color_ramp.elements[1].position = 0.78
    ramp_moss.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    links.new(moss_perturb.outputs["Value"], ramp_moss.inputs["Fac"])

    # Color piedra húmeda (#4E5A5C / #7A837E)
    mix_stone, s_fac, s_a, s_b, s_out = make_mix_rgba(nodes)
    mix_stone.location = (-100, -20)
    s_a.default_value = hex_to_linear_rgba("#4E5A5C")
    s_b.default_value = hex_to_linear_rgba("#7A837E")
    links.new(noise_stone.outputs["Fac"], s_fac)

    # Color musgo (#3A5F2E / #6FA44C)
    mix_moss, m_fac, m_a, m_b, m_out = make_mix_rgba(nodes)
    mix_moss.location = (-100, -240)
    m_a.default_value = hex_to_linear_rgba("#3A5F2E")
    m_b.default_value = hex_to_linear_rgba("#6FA44C")
    links.new(noise_moss.outputs["Fac"], m_fac)

    # Mezcla piedra + musgo arriba
    mix_final, f_fac, f_a, f_b, f_out = make_mix_rgba(nodes)
    mix_final.location = (220, 80)
    links.new(ramp_moss.outputs["Color"], f_fac)
    links.new(s_out, f_a)
    links.new(m_out, f_b)
    links.new(f_out, get_input(bsdf, "Base Color"))

    # Bump rocoso
    bump = nodes.new("ShaderNodeBump")
    bump.location = (240, -220)
    set_socket(bump, "Strength", 0.42)
    set_socket(bump, "Distance", 0.14)
    links.new(noise_stone.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], get_input(bsdf, "Normal"))

    return mat


def create_mat_vegetacion_roca():
    """Material auxiliar para pequeños brotes/musgo en el Afloramiento con vegetación."""
    mat = bpy.data.materials.new("Mat_Vegetacion_Afloramiento")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (560, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (240, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_socket(bsdf, "Roughness", 0.68)
    set_socket(bsdf, ("Subsurface Weight", "Subsurface"), 0.15)

    geom = nodes.new("ShaderNodeNewGeometry")
    geom.location = (-460, 0)
    n_tex = nodes.new("ShaderNodeTexNoise")
    n_tex.location = (-240, 0)
    set_socket(n_tex, "Scale", 4.5)
    set_socket(n_tex, "Detail", 5.0)
    links.new(geom.outputs["Position"], n_tex.inputs["Vector"])

    mix_v, v_fac, v_a, v_b, v_out = make_mix_rgba(nodes)
    mix_v.location = (0, 40)
    v_a.default_value = hex_to_linear_rgba("#3A5F2E")
    v_b.default_value = hex_to_linear_rgba("#6FA44C")
    links.new(n_tex.outputs["Fac"], v_fac)
    links.new(v_out, get_input(bsdf, "Base Color"))

    return mat


# =============================================================================
# 4. CONSTRUCCIÓN DEL TERRENO DEL VALLE (COL_Terreno)
# =============================================================================

def build_valley_terrain(col_terreno, mat_valle):
    """
    Crea la malla subdividida 320 x 240 centrada en (0, 10, 0)
    cubriendo X=[-160, +160] y Y=[-135, +155], esculpida con bmesh + mathutils.noise.
    """
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=320, y_segments=240, size=1.0)

    # Normalizar coordenadas del grid de forma segura independientemente de la versión
    max_x = max(abs(v.co.x) for v in bm.verts) or 1.0
    max_y = max(abs(v.co.y) for v in bm.verts) or 1.0

    half_span_x = 160.0  # X: -160 .. +160 (320 unidades)
    half_span_y = 145.0  # Y: -135 .. +155 (290 unidades, centrado en Y = 10)
    center_y = 10.0

    for v in bm.verts:
        wx = (v.co.x / max_x) * half_span_x
        wy = center_y + (v.co.y / max_y) * half_span_y
        wz = eval_terrain_height(wx, wy)
        v.co.x = wx
        v.co.y = wy - center_y  # Coordenada local; el objeto se ubica en (0, 10, 0)
        v.co.z = wz

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Terreno_Valle_Utopia_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    set_smooth_shading(mesh)

    obj = bpy.data.objects.new("Terreno_Valle_Utopia", mesh)
    obj.location = (0.0, center_y, 0.0)
    obj.data.materials.append(mat_valle)
    link_object(obj, col_terreno)
    return obj


# =============================================================================
# 5. RÍO TURQUESA Y 5 CASCADAS MÚLTIPLES (COL_Agua)
# =============================================================================

def build_river_surface(col_agua, mat_agua):
    """Plano de agua turquesa en Z = 0.0 cubriendo el cauce del valle."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=90, y_segments=140, size=1.0)

    max_x = max(abs(v.co.x) for v in bm.verts) or 1.0
    max_y = max(abs(v.co.y) for v in bm.verts) or 1.0

    half_x = 95.0
    half_y = 145.0
    center_y = 10.0

    for v in bm.verts:
        wx = (v.co.x / max_x) * half_x
        wy = center_y + (v.co.y / max_y) * half_y
        # Micro-ondulación casi imperceptible en geometría para reflejos vivos
        ripple = 0.03 * math.sin(wx * 0.45 + wy * 0.25) * math.cos(wy * 0.32)
        v.co.x = wx
        v.co.y = wy - center_y
        v.co.z = ripple

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Rio_Turquesa_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    set_smooth_shading(mesh)

    obj = bpy.data.objects.new("Rio_Turquesa_Superficie", mesh)
    obj.location = (0.0, center_y, 0.0)
    obj.data.materials.append(mat_agua)
    link_object(obj, col_agua)
    return obj


def build_waterfall_curtain(name, y_center, x_top, z_top, x_bottom, width, seed, col_agua, mat_cascada):
    """
    Crea una cortina curva parabólica con estrías de caída de agua desde
    el acantilado Oeste hasta el río (Z = -0.35).
    """
    bm = bmesh.new()
    cols = 18
    rows = 28

    verts_grid = []
    for r in range(rows + 1):
        t = r / rows  # 0 = borde superior del acantilado, 1 = entrada al río
        # Trayectoria parabólica natural de caída libre
        x_arc = x_top + (x_bottom - x_top) * (t ** 0.68)
        z_arc = z_top * (1.0 - (t ** 1.75)) - 0.35 * t
        # La cortina se ensancha levemente al caer
        cur_w = width * (0.85 + 0.38 * t)

        row_verts = []
        for c in range(cols + 1):
            u = (c / cols) - 0.5  # -0.5 .. +0.5
            y_pos = y_center + u * cur_w
            # Curvatura convexa frontal y estrías verticales orgánicas
            bow = 0.65 * (1.0 - 4.0 * u * u) * math.sin(t * math.pi)
            flute = 0.22 * math.sin(u * 26.0 + seed) * (0.3 + 0.7 * t)
            turb = 0.28 * fbm2(u * 4.5 + seed, t * 3.5, octaves=2, seed=seed)
            v = bm.verts.new((x_arc + bow + flute + turb, y_pos, z_arc))
            row_verts.append(v)
        verts_grid.append(row_verts)

    for r in range(rows):
        for c in range(cols):
            v00 = verts_grid[r][c]
            v01 = verts_grid[r][c + 1]
            v11 = verts_grid[r + 1][c + 1]
            v10 = verts_grid[r + 1][c]
            bm.faces.new((v00, v01, v11, v10))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    set_smooth_shading(mesh)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_cascada)
    link_object(obj, col_agua)
    return obj


def build_waterfall_mist_cloud(name, x_base, y_base, width, seed, col_agua, mat_espuma):
    """Crea nubes de espuma y bruma orgánica en la base de la cascada (Z = 0.3)."""
    rng = random.Random(int(seed * 1000))
    bm = bmesh.new()

    # Nubes volumétricas de bruma
    num_puffs = 7
    for i in range(num_puffs):
        angle = (i / num_puffs) * math.tau + rng.uniform(-0.3, 0.3)
        dist = rng.uniform(0.2, width * 0.65)
        px = x_base + math.cos(angle) * dist * 0.75 + rng.uniform(0.0, 1.4)
        py = y_base + math.sin(angle) * dist
        pz = 0.3 + rng.uniform(-0.08, 0.75)

        rx = rng.uniform(0.9, 1.85)
        ry = rng.uniform(1.0, 2.15)
        rz = rng.uniform(0.45, 0.95)

        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in res["verts"]:
            n = fbm2(v.co.x * 1.4 + seed + i, v.co.y * 1.4 - i, octaves=2, seed=seed)
            scale_n = 1.0 + 0.28 * n
            v.co.x = v.co.x * rx * scale_n + px
            v.co.y = v.co.y * ry * scale_n + py
            v.co.z = v.co.z * rz * scale_n + pz

    # Anillo plano de espuma superficial sobre el agua (Z = 0.06)
    ring_res = bmesh.ops.create_circle(bm, cap_ends=True, radius=width * 0.95, segments=20)
    for v in ring_res["verts"]:
        ang = math.atan2(v.co.y, v.co.x)
        r_mod = 1.0 + 0.22 * math.sin(ang * 5.0 + seed)
        v.co.x = v.co.x * 0.85 * r_mod + x_base + 0.6
        v.co.y = v.co.y * 1.25 * r_mod + y_base
        v.co.z = 0.06

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    set_smooth_shading(mesh)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_espuma)
    link_object(obj, col_agua)
    return obj


def build_all_waterfalls(col_agua, mat_cascada, mat_espuma):
    """Construye las 5 cascadas múltiples cayendo desde los acantilados Oeste (X=-40..-32, Y=-35..+15)."""
    # (nombre, y_center, x_top, width, seed)
    specs = [
        ("Cascada_01", -31.0, -39.5, 2.8, 11.1),
        ("Cascada_02", -19.5, -38.5, 3.6, 22.3),
        ("Cascada_03", -8.0,  -37.5, 2.4, 33.7),
        ("Cascada_04", 3.5,   -38.0, 3.2, 44.5),
        ("Cascada_05", 13.5,  -39.0, 2.6, 55.9),
    ]

    created = []
    for name, y_c, x_top, width, seed in specs:
        # Ajustar z_top a la altura real del acantilado en ese punto (clamp 14..18)
        z_cliff = eval_terrain_height(x_top - 2.0, y_c)
        z_top = clamp(z_cliff, 13.5, 17.5)
        x_bottom = x_top + 7.2

        curtain = build_waterfall_curtain(
            name=name,
            y_center=y_c,
            x_top=x_top,
            z_top=z_top,
            x_bottom=x_bottom,
            width=width,
            seed=seed,
            col_agua=col_agua,
            mat_cascada=mat_cascada,
        )
        mist = build_waterfall_mist_cloud(
            name=f"Espuma_{name}",
            x_base=x_bottom,
            y_base=y_c,
            width=width,
            seed=seed + 0.5,
            col_agua=col_agua,
            mat_espuma=mat_espuma,
        )
        created.append((curtain, mist))

    return created


# =============================================================================
# 6. LAS 6 ROCAS TEMPLADO-FRESCO (LÁMINA 6) — COL_Rocas
# =============================================================================

def _deform_rock_verts(verts, scale_xyz, noise_scale, noise_amp, ridge_amp=0.0, flatten_bottom=True, seed=0.0):
    """Deforma una esfera de vértices bmesh para esculpir una roca orgánica."""
    sx, sy, sz = scale_xyz
    for v in verts:
        p = v.co.copy()
        n1 = fbm2(p.x * noise_scale + seed, p.y * noise_scale - seed, octaves=3, seed=seed + p.z * 0.8)
        n2 = noise.noise(Vector((p.x * noise_scale * 2.1 + seed, p.y * noise_scale * 2.1, p.z * noise_scale * 2.1)))
        disp = 1.0 + noise_amp * (0.65 * n1 + 0.35 * n2)
        if ridge_amp > 0.0:
            r = 1.0 - abs(noise.noise(Vector((p.x * 1.9 + seed, p.y * 1.9, p.z * 1.9))))
            disp += ridge_amp * (r * r - 0.35)

        v.co.x = p.x * sx * disp
        v.co.y = p.y * sy * disp
        v.co.z = p.z * sz * disp
        if flatten_bottom and v.co.z < -sz * 0.45:
            v.co.z = -sz * 0.45 + (v.co.z + sz * 0.45) * 0.28


def make_rock_mesh_01_boldo_suave(mat_roca):
    """Variante 1 (Lámina 6): Boldo suave — canto rodado grande, redondeado y erosionado."""
    bm = bmesh.new()
    res = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    _deform_rock_verts(res["verts"], (1.45, 1.15, 0.88), noise_scale=1.1, noise_amp=0.14, ridge_amp=0.0, seed=1.1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Roca_01_Boldo_Suave_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    return mesh


def make_rock_mesh_02_grupo_apilado(mat_roca):
    """Variante 2 (Lámina 6): Grupo apilado — 4 bloques estratificados apoyados entre sí."""
    bm = bmesh.new()
    pieces = [
        # (offset, scale, rot_euler, seed)
        ((0.0, 0.0, 0.0),      (1.55, 1.25, 0.72), (0.05, -0.06, 0.2),  2.1),
        ((-0.45, 0.35, 0.72),  (1.05, 0.92, 0.58), (-0.08, 0.10, 0.9),  2.7),
        ((0.52, -0.22, 0.58),  (0.95, 0.85, 0.52), (0.12, -0.09, -0.5), 3.3),
        ((-0.05, 0.12, 1.24),  (0.72, 0.62, 0.42), (-0.04, 0.05, 1.4),  3.9),
    ]
    for offset, scale, rot, seed in pieces:
        res = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        _deform_rock_verts(res["verts"], scale, noise_scale=1.6, noise_amp=0.22, ridge_amp=0.12, seed=seed)
        mat_xform = Matrix.Translation(offset) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat_xform, verts=res["verts"])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roca_02_Grupo_Apilado_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    return mesh


def make_rock_mesh_03_bloque_fisura(mat_roca):
    """Variante 3 (Lámina 6): Bloque con fisura — monolito granítico partido por una grieta diagonal."""
    bm = bmesh.new()
    res = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    _deform_rock_verts(res["verts"], (1.60, 1.25, 1.20), noise_scale=1.7, noise_amp=0.20, ridge_amp=0.18, seed=4.5)

    # Tallar fisura diagonal profunda a lo largo del plano (0.78*x + 0.35*y - 0.25*z = 0.08)
    for v in bm.verts:
        plane_d = abs(0.78 * v.co.x + 0.35 * v.co.y - 0.22 * v.co.z - 0.06)
        if plane_d < 0.36 and v.co.z > -0.55:
            cleft = (1.0 - smoothstep(0.0, 0.36, plane_d))
            # Hundir vértices hacia el interior creando una grieta nítida
            v.co.x *= (1.0 - 0.32 * cleft)
            v.co.y *= (1.0 - 0.28 * cleft)
            v.co.z -= 0.52 * cleft

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roca_03_Bloque_Fisura_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    return mesh


def make_rock_mesh_04_penasco_alargado(mat_roca):
    """Variante 4 (Lámina 6): Peñasco alargado — aguja/risco escarpado e inclinado."""
    bm = bmesh.new()
    res = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    _deform_rock_verts(res["verts"], (0.95, 0.80, 2.15), noise_scale=1.9, noise_amp=0.24, ridge_amp=0.28, seed=5.8)

    # Afilar ligeramente la cima e inclinar el peñasco
    for v in bm.verts:
        t_up = clamp((v.co.z + 1.5) / 3.6, 0.0, 1.0)
        taper = 1.15 - 0.45 * (t_up ** 1.4)
        v.co.x = v.co.x * taper + 0.42 * (t_up ** 1.3)
        v.co.y = v.co.y * taper - 0.18 * t_up

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roca_04_Penasco_Alargado_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    return mesh


def make_rock_mesh_05_roca_cascada(mat_roca, mat_cascada):
    """
    Variante 5 (Lámina 6): Roca con cascada — gran bloque escalonado con canal
    y pequeña cortina de agua blanca/turquesa cayendo por su costado (2 slots de material).
    """
    bm = bmesh.new()

    # Cuerpo principal de la roca (material slot 0)
    res_main = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    _deform_rock_verts(res_main["verts"], (1.75, 1.45, 1.35), noise_scale=1.5, noise_amp=0.20, ridge_amp=0.14, seed=6.4)
    # Esculpir repisa superior y canal de agua en el lado +X
    for v in res_main["verts"]:
        if v.co.z > 0.65:
            v.co.z = 0.65 + (v.co.z - 0.65) * 0.35
        if v.co.x > 0.4 and abs(v.co.y) < 0.55:
            groove = 1.0 - smoothstep(0.0, 0.55, abs(v.co.y))
            v.co.x -= 0.18 * groove

    # Mini cascada cayendo por el frente +X (material slot 1)
    cols = 10
    rows = 14
    w_grid = []
    for r in range(rows + 1):
        t = r / rows
        wx = 1.12 + 0.68 * (t ** 0.75)
        wz = 0.88 * (1.0 - t ** 1.6) - 0.62 * t
        row_v = []
        for c in range(cols + 1):
            u = (c / cols) - 0.5
            wy = u * (0.68 + 0.25 * t)
            rip = 0.06 * math.sin(u * 18.0 + t * 5.0)
            row_v.append(bm.verts.new((wx + rip, wy, wz)))
        w_grid.append(row_v)

    for r in range(rows):
        for c in range(cols):
            f = bm.faces.new((w_grid[r][c], w_grid[r][c + 1], w_grid[r + 1][c + 1], w_grid[r + 1][c]))
            f.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roca_05_Roca_Cascada_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    mesh.materials.append(mat_cascada)
    return mesh


def make_rock_mesh_06_afloramiento_vegetacion(mat_roca, mat_veg):
    """
    Variante 6 (Lámina 6): Afloramiento con vegetación — lecho rocoso bajo y fracturado
    con cojines de musgo/brotes verdes en sus grietas (2 slots de material).
    """
    bm = bmesh.new()

    # Tres losas de afloramiento entrelazadas (slot 0)
    slabs = [
        ((0.0, 0.0, 0.0),      (2.10, 1.45, 0.62), (0.04, 0.05, 0.1),  7.1),
        ((-0.85, 0.55, 0.18),  (1.25, 0.95, 0.52), (-0.06, 0.08, 0.7), 7.7),
        ((0.92, -0.42, 0.12),  (1.15, 0.88, 0.45), (0.07, -0.05, -0.4), 8.2),
    ]
    for offset, scale, rot, seed in slabs:
        res = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        _deform_rock_verts(res["verts"], scale, noise_scale=1.8, noise_amp=0.22, ridge_amp=0.16, seed=seed)
        mat_xform = Matrix.Translation(offset) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat_xform, verts=res["verts"])

    # Cojines de vegetación y matas orgánicas en las hendiduras (slot 1)
    tufts = [
        ((-0.35, 0.25, 0.54), (0.48, 0.40, 0.28), 9.1),
        ((0.42, -0.18, 0.48), (0.42, 0.36, 0.24), 9.5),
        ((-0.95, 0.45, 0.58), (0.35, 0.32, 0.26), 9.9),
        ((0.10, 0.58, 0.44),  (0.38, 0.30, 0.22), 10.3),
        ((0.85, -0.35, 0.46), (0.34, 0.28, 0.20), 10.7),
    ]
    for offset, scale, seed in tufts:
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        _deform_rock_verts(res["verts"], scale, noise_scale=2.8, noise_amp=0.30, ridge_amp=0.0, flatten_bottom=False, seed=seed)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(offset), verts=res["verts"])
        vert_set = set(res["verts"])
        for f in bm.faces:
            if all(v in vert_set for v in f.verts):
                f.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Roca_06_Afloramiento_Vegetacion_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth_shading(mesh)
    mesh.materials.append(mat_roca)
    mesh.materials.append(mat_veg)
    return mesh


def place_rock_instance(name, mesh, x, y, scale, rot_z, sink_ratio, col_rocas, z_override=None):
    """Instancia una roca asentándola sobre la elevación real del terreno (sin flotar)."""
    obj = bpy.data.objects.new(name, mesh)
    ground_z = eval_terrain_height(x, y) if z_override is None else z_override
    # Hundir ligeramente para integración orgánica con el terreno
    obj.location = (x, y, ground_z + (0.35 - sink_ratio) * scale)
    obj.rotation_euler = (0.0, 0.0, rot_z)
    obj.scale = (scale, scale, scale)
    link_object(obj, col_rocas)
    return obj


def build_and_place_all_rocks(col_rocas, mat_roca, mat_cascada, mat_veg):
    """
    Crea las 6 variantes de rocas Templado-Fresco (Lámina 6) y las distribuye
    en el mirador Suroeste (-38..-22, -68..-52) y a lo largo de las orillas del río.
    """
    meshes = {
        "boldo":       make_rock_mesh_01_boldo_suave(mat_roca),
        "apilado":     make_rock_mesh_02_grupo_apilado(mat_roca),
        "fisura":      make_rock_mesh_03_bloque_fisura(mat_roca),
        "penasco":     make_rock_mesh_04_penasco_alargado(mat_roca),
        "cascada":     make_rock_mesh_05_roca_cascada(mat_roca, mat_cascada),
        "afloramiento": make_rock_mesh_06_afloramiento_vegetacion(mat_roca, mat_veg),
    }

    # 1) Conjunto principal en el Mirador Suroeste (X = -38..-22, Y = -68..-52)
    #    Incluye las 6 variantes claramente visibles en primer plano
    mirador_placements = [
        ("Roca_Mirador_01_Boldo_Suave",          "boldo",        -35.5, -64.0, 1.35, 0.40, 0.45),
        ("Roca_Mirador_02_Grupo_Apilado",        "apilado",      -30.5, -62.5, 1.40, 1.15, 0.40),
        ("Roca_Mirador_03_Bloque_Fisura",        "fisura",       -26.0, -58.5, 1.50, 2.10, 0.45),
        ("Roca_Mirador_04_Penasco_Alargado",     "penasco",      -37.0, -56.0, 1.30, 0.75, 0.50),
        ("Roca_Mirador_05_Roca_Cascada",         "cascada",      -24.0, -53.5, 1.25, -0.35, 0.45),
        ("Roca_Mirador_06_Afloramiento_Veg",     "afloramiento", -33.0, -67.0, 1.55, 0.20, 0.42),
        # Rocas complementarias en el borde del mirador
        ("Roca_Mirador_07_Boldo",                "boldo",        -28.5, -66.0, 0.95, 1.80, 0.45),
        ("Roca_Mirador_08_Afloramiento",         "afloramiento", -36.5, -60.5, 1.15, -1.10, 0.42),
    ]

    for name, key, x, y, sc, rz, sink in mirador_placements:
        place_rock_instance(name, meshes[key], x, y, sc, rz, sink, col_rocas)

    # 2) Rocas en las orillas del río y base de las cascadas Oeste
    riverbank_placements = [
        # Base de cascadas (orilla Oeste)
        ("Roca_Orilla_Oeste_01_Cascada",      "cascada",      -28.5, -32.0, 1.85, 0.15, 0.50, 0.15),
        ("Roca_Orilla_Oeste_02_Fisura",       "fisura",       -26.0, -21.0, 2.10, 0.85, 0.55, 0.25),
        ("Roca_Orilla_Oeste_03_Apilado",      "apilado",      -25.5, -9.5,  1.90, 1.40, 0.50, 0.20),
        ("Roca_Orilla_Oeste_04_Penasco",      "penasco",      -26.5, 2.0,   1.80, 0.30, 0.55, 0.35),
        ("Roca_Orilla_Oeste_05_Cascada",      "cascada",      -27.5, 14.5,  1.95, -0.20, 0.50, 0.20),
        ("Roca_Orilla_Oeste_06_Boldo",        "boldo",        -20.0, -42.0, 1.60, 2.40, 0.50, 0.10),
        ("Roca_Orilla_Oeste_07_Afloramiento", "afloramiento", -16.5, 26.0,  2.20, 0.60, 0.48, 0.30),
        # Orilla Este (pie de las colinas aterrazadas)
        ("Roca_Orilla_Este_01_Boldo",         "boldo",        -6.0,  -55.0, 1.55, 0.90, 0.48, 0.15),
        ("Roca_Orilla_Este_02_Afloramiento",  "afloramiento",  3.5,  -30.0, 1.95, 2.15, 0.45, 0.25),
        ("Roca_Orilla_Este_03_Apilado",       "apilado",       9.5,  -12.0, 1.75, -0.80, 0.48, 0.20),
        ("Roca_Orilla_Este_04_Fisura",        "fisura",       14.5,   8.0,  1.85, 1.65, 0.50, 0.25),
        ("Roca_Orilla_Este_05_Boldo",         "boldo",        16.0,  28.0,  1.65, 0.45, 0.48, 0.20),
        ("Roca_Orilla_Este_06_Penasco",       "penasco",      19.5,  52.0,  2.15, -1.30, 0.55, 0.45),
        ("Roca_Orilla_Este_07_Afloramiento",  "afloramiento", 21.0,  74.0,  2.30, 1.10, 0.45, 0.50),
    ]

    for name, key, x, y, sc, rz, sink, z_ov in riverbank_placements:
        ground_z = max(eval_terrain_height(x, y), z_ov)
        place_rock_instance(name, meshes[key], x, y, sc, rz, sink, col_rocas, z_override=ground_z)


# =============================================================================
# PUNTO DE ENTRADA PRINCIPAL
# =============================================================================

def main():
    col_terreno, col_agua, col_rocas = clear_scene_and_create_collections()

    # Crear materiales PBR
    mat_valle = create_mat_valle_verde()
    mat_agua = create_mat_agua_turquesa()
    mat_cascada = create_mat_cascada_espuma()
    mat_espuma = create_mat_espuma_niebla()
    mat_roca = create_mat_roca_musgo()
    mat_veg = create_mat_vegetacion_roca()

    # Construir geometría del valle, río, cascadas y rocas
    build_valley_terrain(col_terreno, mat_valle)
    build_river_surface(col_agua, mat_agua)
    build_all_waterfalls(col_agua, mat_cascada, mat_espuma)
    build_and_place_all_rocks(col_rocas, mat_roca, mat_cascada, mat_veg)

    # Asegurar actualización del grafo de dependencias
    bpy.context.view_layer.update()
    print("[Utopia 01] Terreno, río turquesa, 5 cascadas y 6 variantes de rocas generados correctamente.")


if __name__ == "__main__":
    main()
