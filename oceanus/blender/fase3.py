import bpy, math, os
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=f"{OUT}/sagitario_a_oceanus_fase2_v002.blend")
sc = bpy.context.scene
bio_col = bpy.data.collections["04_RIGGED_ASSETS"]

def to(col, obj):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    col.objects.link(obj)

def mat(name, rgba, emit=None, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = emit
        b.inputs["Emission Strength"].default_value = 2.5
    return m

m_skin = mat("M_Piel_Anfibio", (0.35, 0.62, 0.7, 1), rough=0.45)
m_glow = mat("M_Fotoforos_Cian", (0.0, 0.1, 0.12, 1), emit=(0.0, 0.9, 1.0, 1), rough=0.3)
m_fauna = mat("M_Fauna_Pelagica", (0.25, 0.45, 0.5, 1), rough=0.5)
m_fauna2 = mat("M_Fauna_Abisal", (0.5, 0.42, 0.3, 1), rough=0.7)

def part(name, loc, kind, scale=(1, 1, 1), rot=(0, 0, 0), size=1.0, depth=1.0, mt=None):
    if kind == "ellipsoid":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=size, location=loc, segments=24, ring_count=16)
    elif kind == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(radius=size, depth=depth, location=loc)
    elif kind == "plane":
        bpy.ops.mesh.primitive_plane_add(size=size, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    if mt:
        o.data.materials.clear()
        o.data.materials.append(mt)
    for p in o.data.polygons:
        p.use_smooth = True
    to(bio_col, o)
    return o

# 1. Habitante anfibio, 1.95 m, pose A simplificada (sin rig todavía)
base = Vector((-8.0, -10.0, 3.0))
hab_parts = [
    ("ellipsoid", "Habitante_Torso", (0, 0, 1.15), (0.22, 0.17, 0.42), 0.25, m_skin),
    ("ellipsoid", "Habitante_Cabeza", (0, 0, 1.72), (0.11, 0.1, 0.13), 0.12, m_skin),
    ("cylinder", "Habitante_Pierna_I", (-0.12, 0, 0.5), None, 0.07, m_skin, 0.95),
    ("cylinder", "Habitante_Pierna_D", (0.12, 0, 0.5), None, 0.07, m_skin, 0.95),
    ("cylinder", "Habitante_Brazo_I", (-0.3, 0, 1.2), None, 0.05, m_skin, 0.75),
    ("cylinder", "Habitante_Brazo_D", (0.3, 0, 1.2), None, 0.05, m_skin, 0.75),
    ("ellipsoid", "Habitante_Aleta_Dorsal", (0, -0.12, 1.45), (0.02, 0.2, 0.22), 0.2, m_glow),
    ("ellipsoid", "Habitante_Fotoforos_Pecho", (0, -0.17, 1.2), (0.03, 0.03, 0.03), 0.03, m_glow),
]
for item in hab_parts:
    if item[0] == "cylinder":
        _, name, loc, _, rad, mt, depth = item
        part(name, base + Vector(loc), kind="cylinder", size=rad, depth=depth, mt=mt)
    else:
        _, name, loc, scale, rad, mt = item
        part(name, base + Vector(loc), kind="ellipsoid", scale=scale, size=rad, mt=mt)

# 2. Fauna nativa: formas simplificadas a escala real de la guía
fauna = [
    ("Leviatan_Filtrador_28m", (-60, 25, -25), (14, 4.2, 3.2), m_fauna),
    ("Cefalopodo_Agil_4_5m", (30, -35, -18), (2.2, 0.9, 0.9), m_fauna),
    ("Raya_Acorazada_3_2m", (55, 12, -30), (1.6, 1.6, 0.28), m_fauna2),
    ("Excavador_Extremofilo_1_8m", (-22, -40, -34), (0.9, 0.7, 0.6), m_fauna2),
]
for name, loc, scale, mt in fauna:
    part(name, Vector(loc), kind="ellipsoid", scale=scale, size=1.0, mt=mt)

# Tentáculos del cefalópodo (8 cilindros finos)
for i in range(8):
    a = 2 * math.pi * i / 8
    part(f"Cefalopodo_Tentaculo_{i+1}", Vector((28.0, -35 + 0.6 * math.cos(a), -18 + 0.6 * math.sin(a))),
         kind="cylinder", size=0.08, depth=2.6, rot=(0, math.pi / 2, 0), mt=m_fauna)

# Render de comprobación: cámara cerca del habitante y de la fauna
cam = bpy.data.objects.get("Camera")
cam.location = (-8, -22, 4.6)
cam.rotation_euler = (math.radians(90), 0, 0)
cam.data.lens = 50
world = bpy.data.worlds.new("Mundo_Oceanus")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.05, 0.12, 0.15, 1.0)
bg.inputs[1].default_value = 1.0
bpy.ops.object.light_add(type='POINT', location=(-8, -16, 6))
pl = bpy.context.active_object
pl.name = "Luz_Fotoforos_Habitante"
pl.data.energy = 600
pl.data.color = (0.0, 0.9, 1.0)
to(bpy.data.collections["06_LIGHTING_AND_VOLUMETRICS"], pl)
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 16
sc.render.resolution_x = 960
sc.render.resolution_y = 540
sc.render.filepath = f"{OUT}/fase3_check.png"
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/sagitario_a_oceanus_fase3_v003.blend")
print("FASE3 OK", len(bio_col.objects))
