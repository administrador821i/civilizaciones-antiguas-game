import bpy
import bmesh
import math
import os
import random
from mathutils import Matrix

# ==============================================================================
# PILOTO LA ATLÁNTIDA — PIPELINE UNIFICADO DE LOS 4 MÉTODOS (BLENDER -> GLB LOD)
# 1. Keanu Visuals:   Bloques de color (azul/naranja/verde/turquesa/morado) +
#                     cámara continua sin cortes (frames 1..300)
# 2. Simon Zhang:     1 módulo columna+arco -> Array circular (24x, r=18 m) sin
#                     huecos + estatua central + agua reflectante + sol entrando
# 3. Tiarnan:         Listo para Poly Haven PBR (mármol, caliza, musgo, HDRI)
# 4. Extraordinary3D: Vegetación en 3 capas pegada al suelo (varios verdes),
#                     musgo solo en zona húmeda y exportación GLB LOD0 + LOD1
# ==============================================================================

random.seed(11420)

if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

# Limpiar escena actual para generar el piloto limpio de La Atlántida
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 300
scene.render.fps = 24


def make_col(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(col)
    return col


def make_mat(name, color, roughness=0.45, metallic=0.0, alpha=1.0,
             emission=None, emission_str=0.0, coat=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if 'Coat Weight' in bsdf.inputs and coat > 0:
        bsdf.inputs['Coat Weight'].default_value = coat
    if emission and emission_str > 0:
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = emission
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = emission_str
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    if alpha < 0.99 and hasattr(mat, 'blend_method'):
        mat.blend_method = 'BLEND'
    return mat


def make_obj(name, col, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


# ==============================================================================
# MATERIALES: PALETA KEANU (BLOQUES) + PALETA FOTORREALISTA (SIMON + EXTRAORDINARY3D)
# ==============================================================================
mat_k_struct = make_mat("Keanu_Azul_Estructura", (0.145, 0.388, 0.922, 1.0), roughness=0.55)
mat_k_roof = make_mat("Keanu_Naranja_TechoOro", (0.918, 0.345, 0.047, 1.0), roughness=0.45)
mat_k_veg = make_mat("Keanu_Verde_Vegetacion", (0.086, 0.639, 0.290, 1.0), roughness=0.75)
mat_k_water = make_mat("Keanu_Turquesa_Agua", (0.024, 0.714, 0.831, 1.0), roughness=0.12)
mat_k_accent = make_mat("Keanu_Morado_Acentos", (0.576, 0.200, 0.918, 1.0), roughness=0.35)

# Materiales finales PBR (reemplazables 1:1 con mapas 4K de Poly Haven vía Tiarnan)
mat_marble = make_mat("Atl_Marmol_PBR", (0.86, 0.84, 0.79, 1.0), roughness=0.32, metallic=0.04, coat=0.25)
mat_stone_wet = make_mat("Atl_Piedra_Humeda_Musgo", (0.24, 0.32, 0.21, 1.0), roughness=0.48, metallic=0.02, coat=0.35)
mat_orichalcum = make_mat("Atl_Oricalco_Oro", (0.88, 0.63, 0.24, 1.0), roughness=0.22, metallic=0.92)
mat_bronze_statue = make_mat("Atl_Bronce_Poseidon", (0.34, 0.44, 0.36, 1.0), roughness=0.30, metallic=0.82)
mat_water_flood = make_mat("Atl_Agua_Inundada_Simon", (0.04, 0.24, 0.22, 1.0), roughness=0.04, metallic=0.05, alpha=0.86, coat=1.0)
mat_greens = [
    make_mat("Atl_Verde_Musgo", (0.12, 0.28, 0.08, 1.0), roughness=0.84),
    make_mat("Atl_Verde_Hiedra", (0.08, 0.24, 0.07, 1.0), roughness=0.72),
    make_mat("Atl_Verde_Arbusto", (0.16, 0.35, 0.10, 1.0), roughness=0.78),
    make_mat("Atl_Verde_Cipres", (0.06, 0.19, 0.08, 1.0), roughness=0.82),
]

col_keanu = make_col("COL_01_Bloques_Keanu")
col_simon = make_col("COL_02_Templo_SimonZhang")
col_extra = make_col("COL_03_Vegetacion_Extraordinary3D")
col_cam = make_col("COL_04_Camara_Continua_Luz")


# ==============================================================================
# FASE 1 (KEANU): BLOQUES DE COLOR PARA VALIDAR PROPORCIONES ANTES DEL DETALLE
# ==============================================================================
def build_keanu_blockout():
    # Plataforma circular central (r = 21 m)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=21.5, radius2=20.8, depth=2.4)
    make_obj("Blk_Estilobato_Central", col_keanu, bm, mat_k_struct, loc=(0, 0, 1.2))

    # Anillo de columnata simplificado (r = 18 m)
    bm2 = bmesh.new()
    bmesh.ops.create_cone(bm2, cap_ends=True, segments=48, radius1=19.0, radius2=19.0, depth=1.6)
    make_obj("Blk_Entablamento_Anillo", col_keanu, bm2, mat_k_roof, loc=(0, 0, 11.4))

    # Volumen estatua central
    bm3 = bmesh.new()
    bmesh.ops.create_cone(bm3, cap_ends=True, segments=16, radius1=2.4, radius2=1.4, depth=9.5)
    make_obj("Blk_Estatua_Central", col_keanu, bm3, mat_k_accent, loc=(0, 0, 7.1))

    # Agua interior inundada
    bm4 = bmesh.new()
    bmesh.ops.create_circle(bm4, cap_ends=True, segments=64, radius=48.0)
    make_obj("Blk_Agua_Nivel", col_keanu, bm4, mat_k_water, loc=(0, 0, 2.75))

    # Ocultar bloqueout en render final (visible en Outliner para alternar/comparar)
    col_keanu.hide_viewport = True
    col_keanu.hide_render = True


build_keanu_blockout()


# ==============================================================================
# FASE 2 (SIMON ZHANG): 1 COLUMNA + 1 ARCO -> ARRAY CIRCULAR (24x, RADIO 18 m)
# ==============================================================================
NUM_COLS = 24
COL_RADIUS = 18.0
ARC_SPAN = (2.0 * math.pi * COL_RADIUS) / NUM_COLS  # ~4.712 m (cierra sin huecos!)

# Estilóbato escalonado de 3 gradas con base húmeda musgosa
for idx, (rad, h, z0, mt) in enumerate([
    (22.2, 1.1, 0.55, mat_stone_wet),
    (20.9, 0.85, 1.52, mat_stone_wet),
    (19.6, 0.70, 2.30, mat_marble),
]):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=72, radius1=rad, radius2=rad - 0.15, depth=h)
    make_obj(f"Templo_Grada_0{idx+1}", col_simon, bm, mt, loc=(0, 0, z0))

# Empty central para el modificador ARRAY circular exacto (360° / 24 = 15°)
axis_empty = bpy.data.objects.new("Empty_Array_Circular_24", None)
axis_empty.location = (0, 0, 0)
axis_empty.rotation_euler = (0, 0, (2.0 * math.pi) / NUM_COLS)
col_simon.objects.link(axis_empty)

# Construir UN SOLO módulo maestro (Basa + Fuste estriado + Capitel + Arco + Entablamento)
bm_mod = bmesh.new()

# 1) Basa moldurada en X = COL_RADIUS
bmesh.ops.create_cube(bm_mod, size=1.0, matrix=Matrix.Translation((COL_RADIUS, 0, 2.90)) @
                      Matrix.Diagonal((1.65, 1.65, 0.50, 1.0)))
bmesh.ops.create_cone(bm_mod, cap_ends=True, segments=20, radius1=0.76, radius2=0.62, depth=0.45,
                      matrix=Matrix.Translation((COL_RADIUS, 0, 3.35)))

# 2) Fuste clásico estriado (20 lados, leve éntasis, h = 7.4 m)
bmesh.ops.create_cone(bm_mod, cap_ends=True, segments=20, radius1=0.58, radius2=0.50, depth=7.4,
                      matrix=Matrix.Translation((COL_RADIUS, 0, 7.25)))

# 3) Capitel escalonado (equino + ábaco)
bmesh.ops.create_cone(bm_mod, cap_ends=True, segments=20, radius1=0.52, radius2=0.78, depth=0.55,
                      matrix=Matrix.Translation((COL_RADIUS, 0, 11.22)))
bmesh.ops.create_cube(bm_mod, size=1.0, matrix=Matrix.Translation((COL_RADIUS, 0, 11.68)) @
                      Matrix.Diagonal((1.68, 1.68, 0.36, 1.0)))

# 4) Arco de medio punto + enjutas conectando con la siguiente columna (cierre sin huecos)
arch_segs = 10
arch_r = ARC_SPAN * 0.50
for s in range(arch_segs):
    a0 = math.pi * (s / float(arch_segs))
    a1 = math.pi * ((s + 1) / float(arch_segs))
    am = 0.5 * (a0 + a1)
    # Posicionar a lo largo de la tangente (eje Y) desde y = 0 hasta y = ARC_SPAN
    cy = arch_r - math.cos(am) * (arch_r * 0.88)
    cz = 11.86 + math.sin(am) * (arch_r * 0.72)
    seg_len = (math.pi * arch_r) / arch_segs + 0.14
    rot_x = am - math.pi * 0.5
    m_v = (Matrix.Translation((COL_RADIUS, cy, cz)) @
           Matrix.Rotation(rot_x, 4, 'X') @
           Matrix.Diagonal((1.35, seg_len, 0.62, 1.0)))
    bmesh.ops.create_cube(bm_mod, size=1.0, matrix=m_v)

# 5) Entablamento superior continuo cubriendo el segmento exacto (cierra el anillo completo!)
m_ent = (Matrix.Translation((COL_RADIUS, arch_r, 13.85)) @
         Matrix.Diagonal((1.85, ARC_SPAN + 0.25, 1.15, 1.0)))
bmesh.ops.create_cube(bm_mod, size=1.0, matrix=m_ent)

col_mod_obj = make_obj("Modulo_Columna_Arco_Array24", col_simon, bm_mod, mat_marble)

# Aplicar Modificador ARRAY con Object Offset -> 24 columnas cerradas en círculo exacto!
arr = col_mod_obj.modifiers.new(name="Array_Circular_24", type='ARRAY')
arr.count = NUM_COLS
arr.use_relative_offset = False
arr.use_object_offset = True
arr.offset_object = axis_empty

# Anillo de cornisa dorada de Oricalco coronando la columnata
bm_corn = bmesh.new()
bmesh.ops.create_cone(bm_corn, cap_ends=False, segments=72, radius1=COL_RADIUS + 0.96, radius2=COL_RADIUS + 1.08, depth=0.45)
make_obj("Cornisa_Oricalco_Superior", col_simon, bm_corn, mat_orichalcum, loc=(0, 0, 14.55))

# ==============================================================================
# ESTATUA CENTRAL MONUMENTAL DE POSEIDÓN (Podio + Escultura + Tridente)
# ==============================================================================
bm_ped = bmesh.new()
bmesh.ops.create_cone(bm_ped, cap_ends=True, segments=32, radius1=4.4, radius2=3.6, depth=2.6)
make_obj("Podio_Central_Poseidon", col_simon, bm_ped, mat_marble, loc=(0, 0, 3.8))

bm_st = bmesh.new()
# Torso/túnica clásica esculpida + hombros + cabeza + brazos alzados
bmesh.ops.create_cone(bm_st, cap_ends=True, segments=20, radius1=1.45, radius2=0.92, depth=4.4,
                      matrix=Matrix.Translation((0, 0, 7.2)))
bmesh.ops.create_uvsphere(bm_st, u_segments=18, v_segments=12, radius=1.15,
                          matrix=Matrix.Translation((0, 0, 9.6)) @
                          Matrix.Diagonal((1.25, 0.78, 0.85, 1.0)))
bmesh.ops.create_uvsphere(bm_st, u_segments=16, v_segments=12, radius=0.62,
                          matrix=Matrix.Translation((0, 0, 10.95)))
make_obj("Estatua_Central_Poseidon", col_simon, bm_st, mat_bronze_statue)

bm_tri = bmesh.new()
bmesh.ops.create_cone(bm_tri, cap_ends=True, segments=10, radius1=0.09, radius2=0.07, depth=8.2,
                      matrix=Matrix.Translation((1.45, 0.15, 9.1)))
bmesh.ops.create_cube(bm_tri, size=1.0,
                      matrix=Matrix.Translation((1.45, 0.15, 13.1)) @
                      Matrix.Diagonal((1.35, 0.16, 0.16, 1.0)))
for tx in (-0.62, 0.0, 0.62):
    bmesh.ops.create_cone(bm_tri, cap_ends=True, segments=8, radius1=0.08, radius2=0.01, depth=1.35,
                          matrix=Matrix.Translation((1.45 + tx, 0.15, 13.8)))
make_obj("Tridente_Oricalco_Poseidon", col_simon, bm_tri, mat_orichalcum)

# ==============================================================================
# AGUA VERDE TURBIA REFLECTANTE INUNDANDO EL TEMPLO (Nivel plano z = 2.82 m)
# ==============================================================================
bm_w = bmesh.new()
bmesh.ops.create_circle(bm_w, cap_ends=True, segments=96, radius=95.0)
make_obj("Agua_Templo_Inundado_Reflectante", col_simon, bm_w, mat_water_flood, loc=(0, 0, 2.82))


# ==============================================================================
# FASE 4 (EXTRAORDINARY3D): VEGETACIÓN EN 3 CAPAS PEGADA AL SUELO + HIEDRA
# ==============================================================================
# 1) Capa Musgo Húmedo (solo en la base húmeda de columnas cerca del agua z=2.85)
for i in range(NUM_COLS):
    ang = (i / float(NUM_COLS)) * math.pi * 2.0
    cx = math.cos(ang) * COL_RADIUS
    cy = math.sin(ang) * COL_RADIUS
    bm_m = bmesh.new()
    bmesh.ops.create_icosphere(bm_m, subdivisions=2, radius=0.95)
    make_obj(f"Musgo_Base_Col_{i:02d}", col_extra, bm_m, mat_greens[0],
             loc=(cx, cy, 2.88), scale=(1.15, 1.15, 0.36))
    # 2) Hiedra trepadora pegada a columnas alternas (sin flotar!)
    if i % 2 == 0:
        for k in range(5):
            va = ang + k * 0.04
            vz = 3.2 + k * 1.65
            vx = math.cos(va) * (COL_RADIUS - 0.56)
            vy = math.sin(va) * (COL_RADIUS - 0.56)
            bm_iv = bmesh.new()
            bmesh.ops.create_icosphere(bm_iv, subdivisions=2, radius=0.42 + random.random() * 0.22)
            make_obj(f"Hiedra_Col_{i:02d}_{k}", col_extra, bm_iv, mat_greens[1 + (k % 2)],
                     loc=(vx, vy, vz), scale=(0.65, 1.1, 1.35))

# 3) Anillo exterior de islas con 3 capas (suelo musgoso + arbustos + cipreses en varios verdes)
for t_idx in range(28):
    ang = (t_idx / 28.0) * math.pi * 2.0
    if abs(math.sin(ang)) < 0.14:  # mantener canal sur/norte despejado para la cámara!
        continue
    r_isl = 30.0 + (t_idx % 3) * 4.2
    ix, iy = math.cos(ang) * r_isl, math.sin(ang) * r_isl
    # Montículo isla tocando el fondo del agua
    bm_is = bmesh.new()
    bmesh.ops.create_icosphere(bm_is, subdivisions=2, radius=3.4)
    make_obj(f"Isla_Vegetal_{t_idx:02d}", col_extra, bm_is, mat_stone_wet,
             loc=(ix, iy, 2.2), scale=(1.3, 1.1, 0.42))
    # Arbusto capa media (pegado al montículo z = 3.25)
    bm_sh = bmesh.new()
    bmesh.ops.create_icosphere(bm_sh, subdivisions=2, radius=1.15)
    make_obj(f"Arbusto_{t_idx:02d}", col_extra, bm_sh, mat_greens[2],
             loc=(ix + 0.8, iy - 0.5, 3.25), scale=(1.2, 1.0, 0.75))
    # Ciprés capa alta (nace del suelo z = 3.2, altura variada)
    h_cy = 5.5 + (t_idx % 4) * 1.4
    bm_cy = bmesh.new()
    bmesh.ops.create_cone(bm_cy, cap_ends=True, segments=12, radius1=1.25, radius2=0.12, depth=h_cy)
    make_obj(f"Cipres_{t_idx:02d}", col_extra, bm_cy, mat_greens[3 if t_idx % 2 == 0 else 1],
             loc=(ix - 0.4, iy + 0.4, 3.2 + h_cy * 0.5))


# ==============================================================================
# FASE 5: SOL ENTRANDO ENTRE COLUMNAS + CÁMARA CONTINUA SIN CORTES (300 FRAMES)
# ==============================================================================
# Luz solar baja entrando en ángulo rasante entre las 24 columnas (estilo Simon Zhang)
sun_d = bpy.data.lights.new("Sol_Atlantida_Data", type='SUN')
sun_d.energy = 4.2
sun_d.color = (1.0, 0.86, 0.65)
sun_d.angle = math.radians(1.8)
sun_o = bpy.data.objects.new("Sol_Atlantida", sun_d)
sun_o.rotation_euler = (math.radians(68), math.radians(12), math.radians(-36))
col_cam.objects.link(sun_o)

# Mundo Sky Texture Nishita (físicamente correcto)
world = scene.world or bpy.data.worlds.new("Mundo_Atlantida")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
out_w = nt.nodes.new('ShaderNodeOutputWorld')
bg_w = nt.nodes.new('ShaderNodeBackground')
bg_w.inputs['Strength'].default_value = 0.85
sky_n = nt.nodes.new('ShaderNodeTexSky')
sky_n.sky_type = 'NISHITA'
sky_n.sun_elevation = math.radians(22)
sky_n.sun_rotation = math.radians(36)
nt.links.new(sky_n.outputs['Color'], bg_w.inputs['Color'])
nt.links.new(bg_w.outputs['Background'], out_w.inputs['Surface'])

# Cámara continua sin cortes (entrar bajo -> cruzar entre columnas -> rodear estatua -> subir)
cam_d = bpy.data.cameras.new("Cam_Vuelo_Continuo_Data")
cam_d.lens = 24.0
cam_o = bpy.data.objects.new("Cam_Vuelo_Continuo", cam_d)
col_cam.objects.link(cam_o)
scene.camera = cam_o

target_empty = bpy.data.objects.new("Cam_Target_Poseidon", None)
target_empty.location = (0, 0, 7.2)
col_cam.objects.link(target_empty)

track = cam_o.constraints.new(type='TRACK_TO')
track.target = target_empty
track.track_axis = 'TRACK_NEGATIVE_Z'
track.up_axis = 'UP_Y'

# Keyframes de ruta continua (pasa limpio por el hueco entre columnas en ángulo 7.5°, nunca choca!)
gap_ang = math.radians(7.5)
keyframes = [
    (1,   (math.cos(gap_ang) * 42.0, math.sin(gap_ang) * 42.0, 4.4)),
    (80,  (math.cos(gap_ang) * 24.0, math.sin(gap_ang) * 24.0, 4.6)),
    (135, (math.cos(gap_ang) * 12.5, math.sin(gap_ang) * 12.5, 5.2)),
    (200, (-10.5, 9.5, 7.8)),
    (255, (-22.0, -18.0, 22.0)),
    (300, (0.0, -48.0, 34.0)),
]
for fr, pos in keyframes:
    cam_o.location = pos
    cam_o.keyframe_insert(data_path='location', frame=fr)

scene.frame_set(1)

# ==============================================================================
# GUARDAR .BLEND Y EXPORTAR GLB CON LOD0 (ALTA) + LOD1 (DECIMADO LIGERO)
# ==============================================================================
out_dir = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\atlantida"
os.makedirs(out_dir, exist_ok=True)
blend_path = os.path.join(out_dir, "atlantida_piloto_4metodos.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

def export_lod(filepath, decimate_ratio=None):
    bpy.ops.object.select_all(action='DESELECT')
    added_mods = []
    for col in (col_simon, col_extra):
        for obj in col.objects:
            if obj.type == 'MESH' and not obj.hide_viewport:
                obj.select_set(True)
                if decimate_ratio is not None and len(obj.data.polygons) > 80:
                    dm = obj.modifiers.new(name="__TMP_LOD1", type='DECIMATE')
                    dm.ratio = decimate_ratio
                    added_mods.append((obj, dm))
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_materials='EXPORT',
        export_yup=True
    )
    for obj, dm in added_mods:
        obj.modifiers.remove(dm)

lod0_path = os.path.join(out_dir, "atlantida_templo_lod0.glb")
lod1_path = os.path.join(out_dir, "atlantida_templo_lod1.glb")
export_lod(lod0_path, decimate_ratio=None)
export_lod(lod1_path, decimate_ratio=0.35)

print(f"ATLANTIDA_PILOTO_BLENDER_OK lod0_kb={os.path.getsize(lod0_path)//1024} lod1_kb={os.path.getsize(lod1_path)//1024}")
