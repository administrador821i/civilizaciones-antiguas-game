import bpy
import math
import os

# ==============================================================================
# UTOPIA 07: UPGRADE FOTORREALISTA PBR + AGUA/CASCADAS ANIMADAS + EXPORT GLB HD
# ==============================================================================

if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.material_override = None

scene = bpy.context.scene


def set_input(node, name, val):
    if name in node.inputs:
        node.inputs[name].default_value = val


# ------------------------------------------------------------------------------
# 1. TERRENO FOTORREALISTA PBR POR PENDIENTE (Roca basáltica húmeda + Musgo/Pasto)
# ------------------------------------------------------------------------------
terrain_obj = bpy.data.objects.get("Terreno_Valle_Utopia")
if terrain_obj and terrain_obj.type == 'MESH':
    mat_t = bpy.data.materials.get("Mat_Terreno_Utopia_PBR_HD") or bpy.data.materials.new("Mat_Terreno_Utopia_PBR_HD")
    mat_t.use_nodes = True
    nt = mat_t.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    sep_n = nt.nodes.new('ShaderNodeSeparateXYZ')
    tc = nt.nodes.new('ShaderNodeTexCoord')

    # Slope mask (Z normal: steep < 0.72 = cliff rock, flat > 0.80 = lush meadow)
    slope_ramp = nt.nodes.new('ShaderNodeValToRGB')
    slope_ramp.color_ramp.elements[0].position = 0.62
    slope_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    slope_ramp.color_ramp.elements[1].position = 0.84
    slope_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    # Multi-scale organic grass color noise
    noise_macro = nt.nodes.new('ShaderNodeTexNoise')
    noise_macro.inputs['Scale'].default_value = 0.055
    noise_macro.inputs['Detail'].default_value = 8.0
    noise_macro.inputs['Roughness'].default_value = 0.62

    noise_micro = nt.nodes.new('ShaderNodeTexNoise')
    noise_micro.inputs['Scale'].default_value = 0.45
    noise_micro.inputs['Detail'].default_value = 10.0
    noise_micro.inputs['Roughness'].default_value = 0.68

    grass_ramp = nt.nodes.new('ShaderNodeValToRGB')
    grass_ramp.color_ramp.elements[0].position = 0.25
    grass_ramp.color_ramp.elements[0].color = (0.045, 0.165, 0.032, 1.0)  # Deep rainforest emerald
    grass_ramp.color_ramp.elements[1].position = 0.78
    grass_ramp.color_ramp.elements[1].color = (0.185, 0.365, 0.072, 1.0)  # Sunlit golden-green meadow

    rock_ramp = nt.nodes.new('ShaderNodeValToRGB')
    rock_ramp.color_ramp.elements[0].position = 0.22
    rock_ramp.color_ramp.elements[0].color = (0.055, 0.062, 0.065, 1.0)   # Wet dark cliff basalt
    rock_ramp.color_ramp.elements[1].position = 0.78
    rock_ramp.color_ramp.elements[1].color = (0.19, 0.20, 0.185, 1.0)     # Weathered mossy granite

    mix_col = nt.nodes.new('ShaderNodeMix')
    mix_col.data_type = 'RGBA'

    # Roughness variation (rock slightly damp/specular, grass matte)
    mix_rough = nt.nodes.new('ShaderNodeMix')
    mix_rough.data_type = 'FLOAT'
    mix_rough.inputs['A'].default_value = 0.48
    mix_rough.inputs['B'].default_value = 0.86

    # Strong multi-scale rock/meadow bump
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.55
    bump.inputs['Distance'].default_value = 0.35

    nt.links.new(geom.outputs['Normal'], sep_n.inputs['Vector'])
    nt.links.new(sep_n.outputs['Z'], slope_ramp.inputs['Fac'])
    nt.links.new(tc.outputs['Object'], noise_macro.inputs['Vector'])
    nt.links.new(tc.outputs['Object'], noise_micro.inputs['Vector'])
    nt.links.new(noise_macro.outputs['Fac'], grass_ramp.inputs['Fac'])
    nt.links.new(noise_micro.outputs['Fac'], rock_ramp.inputs['Fac'])
    nt.links.new(slope_ramp.outputs['Color'], mix_col.inputs['Factor'])
    nt.links.new(rock_ramp.outputs['Color'], mix_col.inputs['A'])
    nt.links.new(grass_ramp.outputs['Color'], mix_col.inputs['B'])
    nt.links.new(slope_ramp.outputs['Color'], mix_rough.inputs['Factor'])
    nt.links.new(noise_micro.outputs['Fac'], bump.inputs['Height'])

    nt.links.new(mix_col.outputs['Result'], bsdf.inputs['Base Color'])
    nt.links.new(mix_rough.outputs['Result'], bsdf.inputs['Roughness'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    terrain_obj.data.materials.clear()
    terrain_obj.data.materials.append(mat_t)
    for p in terrain_obj.data.polygons:
        p.use_smooth = True


# ------------------------------------------------------------------------------
# 2. AGUA TURQUESA CRISTALINA REALISTA CON OLAS ANIMADAS (Frames 1..240)
# ------------------------------------------------------------------------------
river_obj = bpy.data.objects.get("Rio_Turquesa_Superficie")
if river_obj and river_obj.type == 'MESH':
    mat_w = bpy.data.materials.get("Mat_Agua_Turquesa") or bpy.data.materials.new("Mat_Agua_Turquesa")
    mat_w.use_nodes = True
    nt = mat_w.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    noise_w1 = nt.nodes.new('ShaderNodeTexNoise')
    noise_w1.inputs['Scale'].default_value = 0.35
    noise_w1.inputs['Detail'].default_value = 8.0
    noise_w1.inputs['Roughness'].default_value = 0.55

    water_ramp = nt.nodes.new('ShaderNodeValToRGB')
    water_ramp.color_ramp.elements[0].position = 0.25
    water_ramp.color_ramp.elements[0].color = (0.015, 0.24, 0.30, 1.0)
    water_ramp.color_ramp.elements[1].position = 0.80
    water_ramp.color_ramp.elements[1].color = (0.09, 0.62, 0.60, 1.0)

    bump_w = nt.nodes.new('ShaderNodeBump')
    bump_w.inputs['Strength'].default_value = 0.22
    bump_w.inputs['Distance'].default_value = 0.12

    set_input(bsdf, 'Roughness', 0.045)
    set_input(bsdf, 'IOR', 1.333)
    set_input(bsdf, 'Transmission Weight', 0.35)
    set_input(bsdf, 'Coat Weight', 1.0)
    set_input(bsdf, 'Coat Roughness', 0.02)
    set_input(bsdf, 'Alpha', 0.90)

    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], noise_w1.inputs['Vector'])
    nt.links.new(noise_w1.outputs['Fac'], water_ramp.inputs['Fac'])
    nt.links.new(water_ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(noise_w1.outputs['Fac'], bump_w.inputs['Height'])
    nt.links.new(bump_w.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # Animar desplazamiento continuo del agua (1..240)
    mp.inputs['Location'].default_value = (0.0, 0.0, 0.0)
    mp.inputs['Location'].keyframe_insert(data_path='default_value', index=1, frame=1)
    mp.inputs['Location'].default_value = (0.0, -6.0, 0.0)
    mp.inputs['Location'].keyframe_insert(data_path='default_value', index=1, frame=240)

    river_obj.data.materials.clear()
    river_obj.data.materials.append(mat_w)


# ------------------------------------------------------------------------------
# 3. CASCADAS ANIMADAS CON ESPUMA REALISTA (Frames 1..240)
# ------------------------------------------------------------------------------
mat_wf = bpy.data.materials.get("Mat_Cascada_HD") or bpy.data.materials.new("Mat_Cascada_HD")
mat_wf.use_nodes = True
nt = mat_wf.node_tree
nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial')
bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
tc = nt.nodes.new('ShaderNodeTexCoord')
mp = nt.nodes.new('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (2.8, 2.8, 0.35)
n_wf = nt.nodes.new('ShaderNodeTexNoise')
n_wf.inputs['Scale'].default_value = 3.2
n_wf.inputs['Detail'].default_value = 6.0
ramp_wf = nt.nodes.new('ShaderNodeValToRGB')
ramp_wf.color_ramp.elements[0].position = 0.32
ramp_wf.color_ramp.elements[0].color = (0.18, 0.72, 0.78, 1.0)
ramp_wf.color_ramp.elements[1].position = 0.68
ramp_wf.color_ramp.elements[1].color = (0.94, 0.99, 1.0, 1.0)
bump_wf = nt.nodes.new('ShaderNodeBump')
bump_wf.inputs['Strength'].default_value = 0.35

set_input(bsdf, 'Roughness', 0.12)
set_input(bsdf, 'Emission Color', (0.78, 0.96, 1.0, 1.0))
set_input(bsdf, 'Emission Strength', 0.25)
set_input(bsdf, 'Alpha', 0.88)

nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
nt.links.new(mp.outputs['Vector'], n_wf.inputs['Vector'])
nt.links.new(n_wf.outputs['Fac'], ramp_wf.inputs['Fac'])
nt.links.new(ramp_wf.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(n_wf.outputs['Fac'], bump_wf.inputs['Height'])
nt.links.new(bump_wf.outputs['Normal'], bsdf.inputs['Normal'])
nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

mp.inputs['Location'].default_value = (0.0, 0.0, 0.0)
mp.inputs['Location'].keyframe_insert(data_path='default_value', index=2, frame=1)
mp.inputs['Location'].default_value = (0.0, 0.0, 14.0)
mp.inputs['Location'].keyframe_insert(data_path='default_value', index=2, frame=240)

for obj in bpy.data.objects:
    if obj.type == 'MESH' and obj.name.startswith("Cascada_"):
        obj.data.materials.clear()
        obj.data.materials.append(mat_wf)
        for p in obj.data.polygons:
            p.use_smooth = True


# ------------------------------------------------------------------------------
# 4. FOLLAJE ORGÁNICO PBR CON SUBSURFACE SCATTERING Y RELIEVE DE HOJAS
# ------------------------------------------------------------------------------
mat_leaf_hd = bpy.data.materials.get("Mat_Follaje_Utopia_HD") or bpy.data.materials.new("Mat_Follaje_Utopia_HD")
mat_leaf_hd.use_nodes = True
nt = mat_leaf_hd.node_tree
nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial')
bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
tc = nt.nodes.new('ShaderNodeTexCoord')
n_lf = nt.nodes.new('ShaderNodeTexNoise')
n_lf.inputs['Scale'].default_value = 3.8
n_lf.inputs['Detail'].default_value = 9.0
n_lf.inputs['Roughness'].default_value = 0.7
ramp_lf = nt.nodes.new('ShaderNodeValToRGB')
ramp_lf.color_ramp.elements[0].position = 0.25
ramp_lf.color_ramp.elements[0].color = (0.04, 0.19, 0.035, 1.0)
ramp_lf.color_ramp.elements[1].position = 0.78
ramp_lf.color_ramp.elements[1].color = (0.24, 0.44, 0.08, 1.0)
bump_lf = nt.nodes.new('ShaderNodeBump')
bump_lf.inputs['Strength'].default_value = 0.62
bump_lf.inputs['Distance'].default_value = 0.18

set_input(bsdf, 'Roughness', 0.62)
set_input(bsdf, 'Subsurface Weight', 0.28)
set_input(bsdf, 'Subsurface Scale', 0.15)

nt.links.new(tc.outputs['Object'], n_lf.inputs['Vector'])
nt.links.new(n_lf.outputs['Fac'], ramp_lf.inputs['Fac'])
nt.links.new(ramp_lf.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(n_lf.outputs['Fac'], bump_lf.inputs['Height'])
nt.links.new(bump_lf.outputs['Normal'], bsdf.inputs['Normal'])
nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Aplicar follaje HD a las copas de árboles (slot 1 o materiales de copa existentes)
for mat in list(bpy.data.materials):
    if any(k in mat.name.lower() for k in ("follaje", "copa", "hoja", "vegetacion", "arbusto")):
        if mat != mat_leaf_hd and mat.use_nodes:
            bs = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bs:
                set_input(bs, 'Roughness', 0.62)
                set_input(bs, 'Subsurface Weight', 0.25)

# ------------------------------------------------------------------------------
# 5. COLOR MANAGEMENT AGX + EEVEE NEXT REALISMO + GUARDADO Y EXPORT GLB
# ------------------------------------------------------------------------------
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    scene.view_settings.view_transform = 'Filmic'
scene.view_settings.exposure = 0.15

# Activar sombras suaves y GTAO en EEVEE si existen las propiedades
ee = scene.eevee
if hasattr(ee, 'use_gtao'):
    ee.use_gtao = True
if hasattr(ee, 'use_raytracing'):
    ee.use_raytracing = True

scene.frame_set(1)

out_dir = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\utopia"
blend_path = os.path.join(out_dir, "ciudad_utopia_solarpunk.blend")
glb_path = os.path.join(out_dir, "utopia_ciudad.glb")

bpy.ops.wm.save_as_mainfile(filepath=blend_path)

# Exportar .glb optimizado con animaciones incluidas (sin el cielo gigante que obstruya la cámara WebGL)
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
print(f"UTOPIA_PBR_HD_EXPORT_OK objects={exp_count} size_mb={size_mb:.2f}")
