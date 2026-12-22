import bpy
import bmesh
import math
import os
import random
from mathutils import Matrix, Vector

# ==============================================================================
# UTOPIA 06 (FAST BMESH EDITION):
# CIUDAD COMPLETA + CLIMA ORBITAL GLIESE 667 C c + ANIMACIONES 240f
# Uses pure bmesh + bpy.data.objects.new (zero bpy.ops depsgraph stalls)
# ==============================================================================

random.seed(667)

if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.material_override = None


def get_or_create_collection(name):
    if name in bpy.data.collections:
        col = bpy.data.collections[name]
        for obj in list(col.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        return col
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def get_or_make_pbr_mat(name, base_color, roughness=0.35, metallic=0.1,
                        emission_color=None, emission_strength=0.0,
                        alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = base_color
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if 'Transmission Weight' in bsdf.inputs and transmission > 0:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if emission_color is not None and emission_strength > 0:
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = emission_color
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = emission_strength
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    if alpha < 0.99 and hasattr(mat, 'blend_method'):
        mat.blend_method = 'BLEND'
    return mat


def make_mesh_obj(name, col, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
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


def bm_sphere(radius=1.0, u_segs=20, v_segs=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius)
    return bm


def bm_icosphere(radius=1.0, subdivs=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivs, radius=radius)
    return bm


def bm_cone(r1=1.0, r2=0.8, depth=2.0, segs=16):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    return bm


def bm_torus(major_r=1.0, minor_r=0.12, maj_segs=20, min_segs=8):
    bm = bmesh.new()
    rings = []
    for i in range(maj_segs):
        a = (i / float(maj_segs)) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(min_segs):
            b = (j / float(min_segs)) * math.pi * 2.0
            r = major_r + math.cos(b) * minor_r
            z = math.sin(b) * minor_r
            ring.append(bm.verts.new((r * ca, r * sa, z)))
        rings.append(ring)
    for i in range(maj_segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % maj_segs]
        for j in range(min_segs):
            jn = (j + 1) % min_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    return bm


# ==============================================================================
# 1. MATERIALES REALISTAS
# ==============================================================================
mat_pearl = get_or_make_pbr_mat("Mat_Utopia_Perla_Ciudad", (0.93, 0.95, 0.96, 1.0), roughness=0.28, metallic=0.08)
mat_silver = get_or_make_pbr_mat("Mat_Utopia_Plata_Rib", (0.78, 0.84, 0.89, 1.0), roughness=0.20, metallic=0.82)
mat_gold = get_or_make_pbr_mat("Mat_Utopia_Oro_Solar", (0.94, 0.75, 0.34, 1.0), roughness=0.22, metallic=0.88,
                               emission_color=(0.95, 0.65, 0.20, 1.0), emission_strength=0.18)
mat_glass = get_or_make_pbr_mat("Mat_Utopia_Vidrio_Galeria", (0.62, 0.88, 0.96, 1.0), roughness=0.08, metallic=0.15,
                                alpha=0.45, transmission=0.62)
mat_warm_glow = get_or_make_pbr_mat("Mat_Utopia_Luz_Calida_Int", (1.0, 0.86, 0.56, 1.0), roughness=0.25,
                                    emission_color=(1.0, 0.76, 0.38, 1.0), emission_strength=3.6)
mat_cyan_glow = get_or_make_pbr_mat("Mat_Utopia_Luz_Cian", (0.52, 0.95, 1.0, 1.0), roughness=0.2,
                                    emission_color=(0.35, 0.88, 1.0, 1.0), emission_strength=3.2)
mat_roof_green = get_or_make_pbr_mat("Mat_Utopia_Techo_Verde", (0.24, 0.52, 0.22, 1.0), roughness=0.78, metallic=0.0)
mat_cloud_clima = get_or_make_pbr_mat("Mat_Clima_Nube_Gliese", (0.98, 0.95, 0.91, 1.0), roughness=0.92,
                                      emission_color=(1.0, 0.90, 0.78, 1.0), emission_strength=0.35, alpha=0.78)
mat_mist_clima = get_or_make_pbr_mat("Mat_Clima_Bruma_Valle", (0.90, 0.96, 0.98, 1.0), roughness=0.95,
                                     emission_color=(0.95, 0.92, 0.84, 1.0), emission_strength=0.25, alpha=0.30)
mat_sun_c = get_or_make_pbr_mat("Mat_Sol_Gliese667C", (1.0, 0.72, 0.44, 1.0), roughness=0.1,
                                emission_color=(1.0, 0.68, 0.36, 1.0), emission_strength=14.0)
mat_sun_ab = get_or_make_pbr_mat("Mat_Sol_Gliese667AB", (1.0, 0.80, 0.52, 1.0), roughness=0.1,
                                 emission_color=(1.0, 0.78, 0.46, 1.0), emission_strength=11.0)


# ==============================================================================
# 2. CLIMA ORBITAL DE GLIESE 667 C c (SISTEMA TRIPLE M1.5V + K3V/K5V)
# ==============================================================================
col_clima = get_or_create_collection("COL_Clima_Gliese667Cc")

sun_obj = bpy.data.objects.get("Sol_Utopia")
if sun_obj and sun_obj.type == 'LIGHT':
    sun_obj.data.energy = 7.4
    sun_obj.data.color = (1.0, 0.82, 0.62)
    sun_obj.data.angle = math.radians(3.4)
    sun_obj.rotation_euler = (math.radians(52), math.radians(-14), math.radians(-38))

ab_ldata = bpy.data.lights.new("Luz_Binaria_Gliese667AB_Data", type='SUN')
ab_ldata.energy = 1.65
ab_ldata.color = (1.0, 0.76, 0.50)
ab_ldata.angle = math.radians(1.2)
sun_ab_light = bpy.data.objects.new("Luz_Binaria_Gliese667AB", ab_ldata)
sun_ab_light.location = (-40, 20, 60)
sun_ab_light.rotation_euler = (math.radians(46), math.radians(22), math.radians(42))
col_clima.objects.link(sun_ab_light)

make_mesh_obj("Estrella_Gliese667C_Primaria", col_clima, bm_sphere(11.5, 24, 16), mat_sun_c, loc=(-95.0, 210.0, 96.0))
make_mesh_obj("Estrella_Gliese667A_Companera", col_clima, bm_sphere(3.6, 18, 12), mat_sun_ab, loc=(-18.0, 225.0, 112.0))
make_mesh_obj("Estrella_Gliese667B_Companera", col_clima, bm_sphere(2.7, 16, 10), mat_sun_ab, loc=(-8.0, 225.0, 117.0))

world = bpy.context.scene.world
if world and world.use_nodes:
    nt = world.node_tree
    nt.nodes.clear()
    out_w = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = 1.25
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    elts = ramp.color_ramp.elements
    elts[0].position = 0.0
    elts[0].color = (0.98, 0.84, 0.68, 1.0)
    elts[1].position = 0.16
    elts[1].color = (0.70, 0.87, 0.96, 1.0)
    e2 = ramp.color_ramp.elements.new(0.45)
    e2.color = (0.30, 0.62, 0.90, 1.0)
    e3 = ramp.color_ramp.elements.new(0.85)
    e3.color = (0.14, 0.36, 0.72, 1.0)
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out_w.inputs['Surface'])

animated_clouds = []
for cname, cloc, cscale in [
    ("Nube_Alisio_01", (-55, 65, 34), (16, 6.5, 2.6)),
    ("Nube_Alisio_02", (-10, 95, 40), (20, 7.5, 3.0)),
    ("Nube_Alisio_03", (42, 78, 36), (18, 7.0, 2.8)),
    ("Nube_Alisio_04", (78, 110, 44), (22, 8.5, 3.4)),
    ("Nube_Alisio_05", (-72, 125, 46), (24, 9.0, 3.2)),
    ("Nube_Alisio_06", (15, 145, 50), (26, 9.5, 3.6)),
]:
    co = make_mesh_obj(cname, col_clima, bm_icosphere(1.0, 2), mat_cloud_clima, loc=cloc, scale=cscale)
    animated_clouds.append((co, cloc))

animated_mists = []
for mname, mloc, mscale in [
    ("Bruma_Alisio_01", (-36, -12, 3.2), (11, 6, 1.6)),
    ("Bruma_Alisio_02", (-24, 18, 2.8), (13, 7, 1.5)),
    ("Bruma_Alisio_03", (-10, 46, 3.4), (15, 8, 1.8)),
    ("Bruma_Alisio_04", (22, 38, 3.6), (12, 7, 1.5)),
]:
    mo = make_mesh_obj(mname, col_clima, bm_icosphere(1.0, 2), mat_mist_clima, loc=mloc, scale=mscale)
    animated_mists.append((mo, mloc))


# ==============================================================================
# 3. CIUDAD COMPLETA (COL_Ciudad_Completa_Utopia)
# ==============================================================================
col_city = get_or_create_collection("COL_Ciudad_Completa_Utopia")

urban_towers = [
    (-22, 68, 2.2, 2.6, 16.5), (-15, 76, 2.4, 3.0, 21.0), (-8, 84, 2.5, 2.8, 19.0),
    (4, 72, 2.3, 2.7, 17.5), (12, 82, 2.6, 3.1, 22.0), (19, 74, 2.4, 2.5, 16.0),
    (26, 66, 2.8, 2.4, 15.0), (32, 58, 3.2, 2.2, 13.5), (-28, 56, 2.6, 2.3, 14.0),
    (-18, 54, 2.0, 2.4, 15.5), (14, 52, 2.4, 2.2, 14.5), (24, 46, 3.0, 2.1, 13.0),
    (38, 42, 4.4, 2.0, 12.5), (44, 30, 5.2, 1.9, 11.5), (18, 36, 2.6, 2.1, 12.0),
    (-12, 92, 3.2, 2.5, 18.0), (6, 96, 3.5, 2.6, 19.5), (28, 86, 4.0, 2.3, 16.5),
]
for idx, (tx, ty, tz, tr, th) in enumerate(urban_towers, 1):
    make_mesh_obj(f"Torre_Urbana_{idx:02d}_Base", col_city, bm_cone(tr, tr * 0.72, th * 0.55, 16),
                  mat_pearl, loc=(tx, ty, tz + th * 0.275))
    make_mesh_obj(f"Torre_Urbana_{idx:02d}_Vidrio", col_city, bm_cone(tr * 0.70, tr * 0.44, th * 0.45, 16),
                  mat_glass, loc=(tx, ty, tz + th * 0.775))
    make_mesh_obj(f"Torre_Urbana_{idx:02d}_Jardin", col_city, bm_torus(tr * 0.78, 0.16, 18, 8),
                  mat_roof_green, loc=(tx, ty, tz + th * 0.55))
    make_mesh_obj(f"Torre_Urbana_{idx:02d}_Luz", col_city, bm_torus(tr * 0.48, 0.10, 16, 6),
                  mat_warm_glow if idx % 2 == 0 else mat_cyan_glow, loc=(tx, ty, tz + th * 0.96))
    make_mesh_obj(f"Torre_Urbana_{idx:02d}_Aguja", col_city, bm_cone(tr * 0.36, 0.04, th * 0.24, 12),
                  mat_silver, loc=(tx, ty, tz + th * 1.12))

# 6 Skybridges
for sidx, (p1, p2) in enumerate([
    ((-15, 76, 14.0), (-8, 84, 15.0)),
    ((-8, 84, 13.5), (4, 72, 13.0)),
    ((4, 72, 14.5), (12, 82, 15.5)),
    ((12, 82, 13.0), (19, 74, 12.5)),
    ((-22, 68, 11.5), (-18, 54, 11.0)),
    ((19, 74, 11.0), (26, 66, 10.5)),
], 1):
    cd = bpy.data.curves.new(f"Skybridge_{sidx:02d}_Curve", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = 0.42
    cd.bevel_resolution = 4
    sp = cd.splines.new('BEZIER')
    sp.bezier_points.add(1)
    sp.bezier_points[0].co = p1
    sp.bezier_points[1].co = p2
    mid = ((p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, max(p1[2], p2[2]) + 1.8)
    sp.bezier_points[0].handle_right = mid
    sp.bezier_points[0].handle_left = p1
    sp.bezier_points[1].handle_left = mid
    sp.bezier_points[1].handle_right = p2
    sb = bpy.data.objects.new(f"Skybridge_{sidx:02d}", cd)
    sb.data.materials.append(mat_glass)
    col_city.objects.link(sb)

# 8 Terrazas de Vidrio Curvas
for gidx, (gx, gy, gz, grot, glen, grad) in enumerate([
    (22, -26, 5.2, 0.45, 11.0, 2.6),
    (34, -18, 6.4, 0.72, 10.5, 2.4),
    (42, -4, 7.2, 1.05, 11.5, 2.5),
    (38, 12, 6.8, 1.38, 10.0, 2.3),
    (28, 28, 5.5, 1.65, 9.5, 2.2),
    (16, -34, 4.4, 0.25, 10.0, 2.3),
    (-8, -36, 3.6, -0.35, 9.0, 2.1),
    (48, -24, 8.2, 0.65, 9.5, 2.2),
], 1):
    make_mesh_obj(f"Terraza_Base_{gidx:02d}", col_city, bm_cone(1.0, 1.0, 0.9, 18), mat_pearl,
                  loc=(gx, gy, gz), rot=(0, 0, grot), scale=(glen * 0.52, grad * 1.15, 1.0))
    make_mesh_obj(f"Terraza_Vidrio_{gidx:02d}", col_city, bm_sphere(1.0, 18, 10), mat_glass,
                  loc=(gx, gy, gz + 0.55), rot=(0, 0, grot), scale=(glen * 0.46, grad * 0.95, grad * 0.72))
    make_mesh_obj(f"Terraza_Luz_{gidx:02d}", col_city, bm_cone(0.45, 0.45, glen * 0.72, 10), mat_warm_glow,
                  loc=(gx, gy, gz + 0.9), rot=(0, math.pi * 0.5, grot))

# 4 Muelles Fluviales Luminosos
for pidx, (px, py, pz, prot) in enumerate([
    (-12, -20, 0.7, 0.35), (8, -14, 0.7, -0.40), (-6, 8, 0.7, 0.25), (12, 18, 0.7, -0.55)
], 1):
    make_mesh_obj(f"Muelle_Fluvial_{pidx:02d}", col_city, bm_cone(2.6, 2.6, 0.45, 18), mat_pearl,
                  loc=(px, py, pz), rot=(0, 0, prot), scale=(1.5, 0.85, 1.0))
    make_mesh_obj(f"Muelle_Luz_{pidx:02d}", col_city, bm_torus(2.5, 0.10, 18, 8), mat_cyan_glow,
                  loc=(px, py, pz + 0.24), rot=(0, 0, prot), scale=(1.5, 0.85, 1.0))

# 2 Lanzaderas Autónomas
def build_shuttle(name, loc):
    hull = make_mesh_obj(name, col_city, bm_sphere(1.0, 16, 10), mat_pearl, loc=loc, scale=(1.1, 3.2, 0.62))
    cockpit = make_mesh_obj(f"{name}_Cockpit", col_city, bm_sphere(0.42, 12, 8), mat_glass,
                            loc=(0, 0.35, 0.45), scale=(0.75, 1.1, 0.55))
    cockpit.parent = hull
    thruster = make_mesh_obj(f"{name}_Estela", col_city, bm_cone(0.36, 0.02, 2.4, 10), mat_cyan_glow,
                             loc=(0, -1.65, 0), rot=(math.pi * 0.5, 0, 0))
    thruster.parent = hull
    return hull

shuttle_a = build_shuttle("Lanzadera_Utopia_A", (-30, 10, 26))
shuttle_b = build_shuttle("Lanzadera_Utopia_B", (25, 35, 32))


# ==============================================================================
# 4. ANIMACIONES EN LÍNEA DE TIEMPO (Frames 1..240, 24 FPS)
# ==============================================================================
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 240
scene.render.fps = 24
scene.frame_set(1)

def animate_orbit_flight(obj, cx, cy, cz, rx, ry, rz, phase=0.0):
    for i in range(17):
        fr = int(1 + (i / 16.0) * 239)
        ang = phase + (i / 16.0) * math.pi * 2.0
        x = cx + math.cos(ang) * rx
        y = cy + math.sin(ang) * ry
        z = cz + math.sin(ang * 2.0) * rz
        yaw = math.atan2(math.cos(ang) * ry, -math.sin(ang) * rx) - math.pi * 0.5
        bank = math.sin(ang * 2.0) * 0.28
        obj.location = (x, y, z)
        obj.rotation_euler = (0.04, bank, yaw)
        obj.keyframe_insert(data_path='location', frame=fr)
        obj.keyframe_insert(data_path='rotation_euler', frame=fr)

animate_orbit_flight(shuttle_a, 2.0, 22.0, 26.5, 42.0, 34.0, 3.2, phase=0.0)
animate_orbit_flight(shuttle_b, 8.0, 36.0, 33.5, 36.0, 44.0, 4.0, phase=math.pi)

for co, cloc in animated_clouds:
    co.location = cloc
    co.keyframe_insert(data_path='location', frame=1)
    co.location = (cloc[0] + 10.0, cloc[1] + 2.5, cloc[2] + 0.8)
    co.keyframe_insert(data_path='location', frame=120)
    co.location = cloc
    co.keyframe_insert(data_path='location', frame=240)

for mo, mloc in animated_mists:
    mo.location = mloc
    mo.keyframe_insert(data_path='location', frame=1)
    mo.location = (mloc[0] + 4.5, mloc[1] + 2.0, mloc[2] + 0.9)
    mo.keyframe_insert(data_path='location', frame=120)
    mo.location = mloc
    mo.keyframe_insert(data_path='location', frame=240)

boat_idx = 0
for obj in bpy.data.objects:
    if "Barca" in obj.name and obj.type == 'MESH':
        b0 = obj.location.copy()
        d = 1.0 if boat_idx % 2 == 0 else -1.0
        for i in range(9):
            fr = int(1 + (i / 8.0) * 239)
            t = (i / 8.0) * math.pi * 2.0
            obj.location = (b0.x + math.sin(t) * 1.6 * d, b0.y + math.sin(t) * 8.5 * d, b0.z + math.sin(t * 3.0) * 0.08)
            obj.keyframe_insert(data_path='location', frame=fr)
        boat_idx += 1
    elif "Ascensor_Capsula" in obj.name:
        z0 = obj.location.z
        obj.location.z = z0
        obj.keyframe_insert(data_path='location', index=2, frame=1)
        obj.location.z = z0 + 48.0
        obj.keyframe_insert(data_path='location', index=2, frame=120)
        obj.location.z = z0
        obj.keyframe_insert(data_path='location', index=2, frame=240)
    elif "Planeta_Utopia_Mayor" in obj.name or "Luna_Utopia_Menor" in obj.name:
        obj.rotation_euler.z = 0.0
        obj.keyframe_insert(data_path='rotation_euler', index=2, frame=1)
        obj.rotation_euler.z = math.radians(30.0)
        obj.keyframe_insert(data_path='rotation_euler', index=2, frame=240)

scene.frame_set(1)

for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        for sp in area.spaces:
            if sp.type == 'VIEW_3D':
                sp.region_3d.view_perspective = 'CAMERA'
                sp.shading.type = 'MATERIAL'
                sp.shading.use_scene_lights = True
                sp.shading.use_scene_world = True

out_dir = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\utopia"
blend_path = os.path.join(out_dir, "ciudad_utopia_solarpunk.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print("UTOPIA_FULL_CLIMATE_ANIM_SAVED_OK frames=1..240")
