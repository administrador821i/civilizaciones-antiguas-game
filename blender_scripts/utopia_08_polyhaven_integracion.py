import bpy
import math
import os
import random

# ==============================================================================
# UTOPIA 08: INTEGRACIÓN REAL POLY HAVEN (HDRI 2K + PBR TERRENO + ÁRBOLES/ROCAS)
# ==============================================================================

random.seed(66708)

if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.material_override = None

scene = bpy.context.scene


def get_or_create_col(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        scene.collection.children.link(col)
    return col


def move_to_col(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


col_ph = get_or_create_col("COL_PolyHaven_Realismo")
# Remove any previously generated scattered PH instances (keep source prototypes!)
for obj in list(col_ph.objects):
    if obj.name.startswith("PH_Inst_"):
        bpy.data.objects.remove(obj, do_unlink=True)


# ------------------------------------------------------------------------------
# 1. TERRENO CON TEXTURAS REALES POLY HAVEN (aerial_rocks_04 + leafy_grass)
#    Mezcla física por pendiente (Geometry.Normal.Z) + Box Projection sin cortes
# ------------------------------------------------------------------------------
terrain_obj = bpy.data.objects.get("Terreno_Valle_Utopia")
img_rock_diff = bpy.data.images.get("aerial_rocks_04_Diffuse")
img_rock_rough = bpy.data.images.get("aerial_rocks_04_Rough")
img_rock_nor = bpy.data.images.get("aerial_rocks_04_nor_gl")

img_grass_diff = bpy.data.images.get("leafy_grass_Diffuse")
img_grass_rough = bpy.data.images.get("leafy_grass_Rough")
img_grass_nor = bpy.data.images.get("leafy_grass_nor_gl")

if terrain_obj and img_rock_diff and img_grass_diff:
    mat_ph = bpy.data.materials.get("Mat_Terreno_PolyHaven_HD") or bpy.data.materials.new("Mat_Terreno_PolyHaven_HD")
    mat_ph.use_nodes = True
    nt = mat_ph.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    sep_n = nt.nodes.new('ShaderNodeSeparateXYZ')
    tc = nt.nodes.new('ShaderNodeTexCoord')

    # Slope mask: steep < 0.72 -> rocky cliff, flat > 0.85 -> lush meadow
    slope_ramp = nt.nodes.new('ShaderNodeValToRGB')
    slope_ramp.color_ramp.elements[0].position = 0.66
    slope_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    slope_ramp.color_ramp.elements[1].position = 0.86
    slope_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    # Rock Mapping (box projection, ~18m tiling for crisp cliff detail)
    mp_rock = nt.nodes.new('ShaderNodeMapping')
    mp_rock.inputs['Scale'].default_value = (0.045, 0.045, 0.045)

    # Grass Mapping (box projection, ~8m tiling for natural meadow detail)
    mp_grass = nt.nodes.new('ShaderNodeMapping')
    mp_grass.inputs['Scale'].default_value = (0.12, 0.12, 0.12)

    def make_tex_node(img, is_color=True):
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = img
        tn.projection = 'BOX'
        tn.projection_blend = 0.25
        if not is_color and img:
            try:
                img.colorspace_settings.name = 'Non-Color'
            except Exception:
                pass
        return tn

    t_r_diff = make_tex_node(img_rock_diff, True)
    t_r_rough = make_tex_node(img_rock_rough, False) if img_rock_rough else None
    t_r_nor = make_tex_node(img_rock_nor, False) if img_rock_nor else None

    t_g_diff = make_tex_node(img_grass_diff, True)
    t_g_rough = make_tex_node(img_grass_rough, False) if img_grass_rough else None
    t_g_nor = make_tex_node(img_grass_nor, False) if img_grass_nor else None

    # Macro color variation so the 320m valley never looks tiled
    macro_noise = nt.nodes.new('ShaderNodeTexNoise')
    macro_noise.inputs['Scale'].default_value = 0.035
    macro_noise.inputs['Detail'].default_value = 5.0

    # Slight lush emerald boost on grass diffuse for Solarpunk vibrancy
    hsv_grass = nt.nodes.new('ShaderNodeHueSaturation')
    hsv_grass.inputs['Saturation'].default_value = 1.25
    hsv_grass.inputs['Value'].default_value = 1.05

    mix_col = nt.nodes.new('ShaderNodeMix')
    mix_col.data_type = 'RGBA'

    mix_rough = nt.nodes.new('ShaderNodeMix')
    mix_rough.data_type = 'FLOAT'
    mix_rough.inputs['A'].default_value = 0.65
    mix_rough.inputs['B'].default_value = 0.85

    mix_nor_rgb = nt.nodes.new('ShaderNodeMix')
    mix_nor_rgb.data_type = 'RGBA'
    nor_map = nt.nodes.new('ShaderNodeNormalMap')
    nor_map.inputs['Strength'].default_value = 1.15

    nt.links.new(geom.outputs['Normal'], sep_n.inputs['Vector'])
    nt.links.new(sep_n.outputs['Z'], slope_ramp.inputs['Fac'])

    nt.links.new(tc.outputs['Object'], mp_rock.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], mp_grass.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], macro_noise.inputs['Vector'])

    nt.links.new(mp_rock.outputs['Vector'], t_r_diff.inputs['Vector'])
    nt.links.new(mp_grass.outputs['Vector'], t_g_diff.inputs['Vector'])
    nt.links.new(t_g_diff.outputs['Color'], hsv_grass.inputs['Color'])

    nt.links.new(slope_ramp.outputs['Color'], mix_col.inputs['Factor'])
    nt.links.new(t_r_diff.outputs['Color'], mix_col.inputs['A'])
    nt.links.new(hsv_grass.outputs['Color'], mix_col.inputs['B'])
    nt.links.new(mix_col.outputs['Result'], bsdf.inputs['Base Color'])

    nt.links.new(slope_ramp.outputs['Color'], mix_rough.inputs['Factor'])
    if t_r_rough:
        nt.links.new(mp_rock.outputs['Vector'], t_r_rough.inputs['Vector'])
        nt.links.new(t_r_rough.outputs['Color'], mix_rough.inputs['A'])
    if t_g_rough:
        nt.links.new(mp_grass.outputs['Vector'], t_g_rough.inputs['Vector'])
        nt.links.new(t_g_rough.outputs['Color'], mix_rough.inputs['B'])
    nt.links.new(mix_rough.outputs['Result'], bsdf.inputs['Roughness'])

    if t_r_nor and t_g_nor:
        nt.links.new(mp_rock.outputs['Vector'], t_r_nor.inputs['Vector'])
        nt.links.new(mp_grass.outputs['Vector'], t_g_nor.inputs['Vector'])
        nt.links.new(slope_ramp.outputs['Color'], mix_nor_rgb.inputs['Factor'])
        nt.links.new(t_r_nor.outputs['Color'], mix_nor_rgb.inputs['A'])
        nt.links.new(t_g_nor.outputs['Color'], mix_nor_rgb.inputs['B'])
        nt.links.new(mix_nor_rgb.outputs['Result'], nor_map.inputs['Color'])
        nt.links.new(nor_map.outputs['Normal'], bsdf.inputs['Normal'])

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    terrain_obj.data.materials.clear()
    terrain_obj.data.materials.append(mat_ph)

# También aplicar textura real aerial_rocks_04 a las rocas antiguas del mirador
mat_ar = bpy.data.materials.get("aerial_rocks_04")
if mat_ar:
    for obj in bpy.data.objects:
        if obj.type == 'MESH' and obj.name.startswith("Roca_Mirador_"):
            obj.data.materials.clear()
            obj.data.materials.append(mat_ar)


# ------------------------------------------------------------------------------
# 2. REEMPLAZAR ÁRBOLES PROCEDURALES POR ÁRBOLES ESCANEADOS POLY HAVEN (island_tree_01)
# ------------------------------------------------------------------------------
tree_proto = bpy.data.objects.get("island_tree_01_LOD0")
replaced_trees = 0
if tree_proto and tree_proto.type == 'MESH':
    # Esconder prototipo original en (0,0,0) fuera del río
    move_to_col(tree_proto, col_ph)
    tree_proto.location = (0, 0, -50)
    tree_proto.hide_viewport = True
    tree_proto.hide_render = True

    old_trees = [o for o in bpy.data.objects
                 if o.type == 'MESH' and o.name.startswith("Arbol_Paraguas") and "Proto" not in o.name and not o.hide_viewport]
    for idx, ot in enumerate(old_trees):
        inst = bpy.data.objects.new(f"PH_Inst_Tree_{idx:03d}", tree_proto.data)
        inst.location = (ot.location.x, ot.location.y, ot.location.z - 0.15)
        sc = (1.35 + random.random() * 0.85) * max(0.7, min(1.4, ot.scale.z))
        inst.scale = (sc, sc, sc * (0.88 + random.random() * 0.24))
        inst.rotation_euler = (
            (random.random() - 0.5) * 0.08,
            (random.random() - 0.5) * 0.08,
            random.random() * math.pi * 2.0,
        )
        col_ph.objects.link(inst)
        # Ocultar el árbol antiguo de burbujas
        ot.hide_viewport = True
        ot.hide_render = True
        replaced_trees += 1


# ------------------------------------------------------------------------------
# 3. ACANTILADO OESTE REAL ESCANEADO (mountainside_LOD0) JUNTO A LAS CASCADAS
# ------------------------------------------------------------------------------
mtn_proto = bpy.data.objects.get("mountainside_LOD0")
placed_cliffs = 0
if mtn_proto and mtn_proto.type == 'MESH':
    move_to_col(mtn_proto, col_ph)
    mtn_proto.location = (0, 0, -60)
    mtn_proto.hide_viewport = True
    mtn_proto.hide_render = True

    cliff_placements = [
        ((-50.0, -24.0, 2.5), (0, 0, math.radians(-18)), (2.4, 2.2, 2.3)),
        ((-52.0, -6.0, 3.0),  (0, 0, math.radians(-8)),  (2.6, 2.4, 2.5)),
        ((-50.0, 14.0, 3.2),  (0, 0, math.radians(12)),  (2.5, 2.3, 2.4)),
        ((-46.0, 34.0, 2.8),  (0, 0, math.radians(22)),  (2.4, 2.2, 2.2)),
        ((-56.0, -44.0, 4.5), (0, 0, math.radians(-30)), (2.6, 2.4, 2.4)),
    ]
    for cidx, (cloc, crot, csc) in enumerate(cliff_placements, 1):
        ci = bpy.data.objects.new(f"PH_Inst_Cliff_{cidx:02d}", mtn_proto.data)
        ci.location = cloc
        ci.rotation_euler = crot
        ci.scale = csc
        col_ph.objects.link(ci)
        placed_cliffs += 1


# ------------------------------------------------------------------------------
# 4. ROCAS MUSGOSAS ESCANEADAS (rock_moss_set_01_rock01..06) EN MIRADOR Y RÍO
# ------------------------------------------------------------------------------
rock_protos = [bpy.data.objects.get(f"rock_moss_set_01_rock0{i}") for i in range(1, 7)]
rock_protos = [r for r in rock_protos if r and r.type == 'MESH']
placed_rocks = 0
if rock_protos:
    for r in rock_protos:
        move_to_col(r, col_ph)
        r.location = (0, 0, -55)
        r.hide_viewport = True
        r.hide_render = True

    rock_spots = [
        (-36, -61, 12.6, 1.8), (-31, -58, 10.2, 2.1), (-25, -52, 6.5, 1.9),
        (-38, -22, 0.8, 2.2), (-36, -8, 0.7, 2.5), (-35, 6, 0.7, 2.4),
        (-34, 18, 0.8, 2.2), (-22, -26, 0.6, 1.6), (12, -24, 0.8, 1.8),
        (20, -8, 1.1, 1.9), (16, 14, 0.9, 1.7), (-18, 24, 0.7, 2.0),
    ]
    for ridx, (rx, ry, rz, rsc) in enumerate(rock_spots, 1):
        proto = rock_protos[ridx % len(rock_protos)]
        ri = bpy.data.objects.new(f"PH_Inst_Boulder_{ridx:02d}", proto.data)
        ri.location = (rx, ry, rz)
        ri.scale = (rsc, rsc * (0.85 + random.random() * 0.3), rsc * (0.8 + random.random() * 0.35))
        ri.rotation_euler = (0, 0, random.random() * math.pi * 2.0)
        col_ph.objects.link(ri)
        placed_rocks += 1


# ------------------------------------------------------------------------------
# 5. AJUSTE HDRI REAL kiara_4_mid-morning + EXPOSICIÓN + EMPAQUETADO + EXPORT GLB
# ------------------------------------------------------------------------------
world = scene.world
if world and world.use_nodes:
    nt = world.node_tree
    bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs['Strength'].default_value = 0.85
    # Rotar HDRI para que el sol cálido entre desde el cuadrante superior derecho
    mp_w = next((n for n in nt.nodes if n.type == 'MAPPING'), None)
    if mp_w:
        mp_w.inputs['Rotation'].default_value[2] = math.radians(125.0)

try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    pass
scene.view_settings.exposure = -0.35

# Guardar todo empaquetado para que las texturas Poly Haven no se pierdan al reabrir
try:
    bpy.ops.file.pack_all()
except Exception:
    pass

out_dir = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\utopia"
blend_path = os.path.join(out_dir, "ciudad_utopia_solarpunk.blend")
glb_path = os.path.join(out_dir, "utopia_ciudad.glb")

bpy.ops.wm.save_as_mainfile(filepath=blend_path)

# Exportar solo objetos visibles (sin los viejos árboles ocultos) con animaciones
bpy.ops.object.select_all(action='DESELECT')
exp_count = 0
for obj in scene.objects:
    if obj.type in ('MESH', 'CURVE') and not obj.hide_viewport:
        obj.select_set(True)
        exp_count += 1

bpy.ops.export_scene.gltf(
    filepath=glb_path,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_materials='EXPORT',
    export_animations=True,
    export_yup=True
)
size_mb = os.path.getsize(glb_path) / (1024 * 1024)
print(f"POLYHAVEN_INTEGRATION_OK trees={replaced_trees} cliffs={placed_cliffs} rocks={placed_rocks} exported={exp_count} glb_mb={size_mb:.2f}")
