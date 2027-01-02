# Maqueta de superficie sobre el agua de Oceanus (Sagitario A).
# Sin cables, fauna ni montañas flotantes: ver GUIA_SUPERFICIE.md.
# Ejecutar: <venv>/bin/python maqueta_superficie.py   (bpy 5.0.1, Cycles CPU)
# Geometría alineada con oceanus/blender/fase2.py (habitat, torres, cúpulas). Nivel del mar: z = 0.
import bpy, math, os
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
sc.unit_settings.system = 'METRIC'
sc.unit_settings.scale_length = 1.0
sc.use_gravity = True
sc.gravity = (0.0, 0.0, -8.33)

COLS = {}
for n in ["01_SUPERFICIE_MAR", "02_ISLAS", "03_HABITAT", "04_TORRES_MAREOMOTRICES", "05_LUZ_Y_CAMARA"]:
    c = bpy.data.collections.new(n)
    sc.collection.children.link(c)
    COLS[n] = c

def to(col, obj):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    col.objects.link(obj)

def mat(name, rgba, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m

def shade(obj, m):
    obj.data.materials.clear()
    obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.use_smooth = True

m_agua = mat("M_Agua_Oceanus", (0.02, 0.12, 0.16, 1), rough=0.05)
m_roca = mat("M_Roca_Isla", (0.42, 0.36, 0.30, 1), rough=0.9)
m_titan = mat("M_Titanio_Blanco", (0.85, 0.87, 0.9, 1), metal=0.6, rough=0.25)
m_dome = mat("M_Policristal_Cupula", (0.2, 0.55, 0.6, 1), rough=0.05)
m_rotor = mat("M_Rotor_Mareomotriz", (0.7, 0.72, 0.75, 1), metal=0.7, rough=0.3)
m_fuelle = mat("M_Fuelle", (0.1, 0.12, 0.13, 1), rough=0.8)

# 01. Superficie: plano con modificador Ocean (misma config que fase1)
bpy.ops.mesh.primitive_plane_add(size=1400, location=(0, 0, 0))
sea = bpy.context.active_object
sea.name = "Oceano_Superficie"
to(COLS["01_SUPERFICIE_MAR"], sea)
mod = sea.modifiers.new("Ocean", 'OCEAN')
mod.geometry_mode = 'GENERATE'
mod.resolution = 24
mod.spatial_size = 600
mod.wave_scale = 1.2
mod.choppiness = 1.8
mod.wind_velocity = 14.0
shade(sea, m_agua)

# 02. Islas pequeñas (regla de fase 2: islas, no 0 % tierra). Roca procedural, 40 m de eslora.
def isla(name, loc, sx, sy, sz):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    tex = bpy.data.textures.new(name + "_Ruido", 'CLOUDS')
    tex.noise_scale = 0.35
    d = o.modifiers.new("Relieve", 'DISPLACE')
    d.texture = tex
    d.strength = 3.0
    d.mid_level = 0.3
    shade(o, m_roca)
    to(COLS["02_ISLAS"], o)
    return o

isla("Isla_Roca_Principal", (-70, 40, 0), 20, 16, 5)
isla("Isla_Roca_Secundaria", (55, -60, 0), 11, 9, 3)

# 03. Habitat modular (fase2): anillo 55 m de diámetro, torre central, 6 cúpulas, tubos con fuelles
hab = []
bpy.ops.mesh.primitive_torus_add(major_radius=17.5, minor_radius=10.0, location=(0, 0, 4))
anillo = bpy.context.active_object
anillo.name = "Habitat_Anillo"
anillo.scale = (1.0, 1.0, 0.8)
bpy.ops.object.transform_apply(scale=True)
shade(anillo, m_titan)
to(COLS["03_HABITAT"], anillo)

bpy.ops.mesh.primitive_cylinder_add(radius=6.0, depth=30.0, location=(0, 0, 4))
torre = bpy.context.active_object
torre.name = "Habitat_Torre_Central"
shade(torre, m_titan)
to(COLS["03_HABITAT"], torre)

bpy.ops.mesh.primitive_uv_sphere_add(radius=6.0, location=(0, 0, 19.5))
cupula_c = bpy.context.active_object
cupula_c.name = "Cupula_Policristal_Central"
cupula_c.scale = (1.0, 1.0, 0.45)
bpy.ops.object.transform_apply(scale=True)
shade(cupula_c, m_dome)
to(COLS["03_HABITAT"], cupula_c)

for i in range(6):
    a = i * math.tau / 6
    bpy.ops.mesh.primitive_uv_sphere_add(radius=3.0, location=(17.5 * math.cos(a), 17.5 * math.sin(a), 13.5))
    cu = bpy.context.active_object
    cu.name = f"Cupula_{i+1}"
    cu.scale = (1, 1, 0.5)
    bpy.ops.object.transform_apply(scale=True)
    shade(cu, m_dome)
    to(COLS["03_HABITAT"], cu)

for i in range(4):
    a = math.pi / 4 + 2 * math.pi * i / 4
    p0 = Vector((17.5 * math.cos(a), 17.5 * math.sin(a), 0.0))
    p1 = Vector((30.0 * math.cos(a), 30.0 * math.sin(a), 0.0))
    bpy.ops.mesh.primitive_cylinder_add(radius=1.25, depth=(p1 - p0).length, location=(p0 + p1) / 2)
    tubo = bpy.context.active_object
    tubo.name = f"Tubo_Transito_{i+1:02d}"
    tubo.rotation_euler = (0, math.pi / 2, math.atan2(p1.y - p0.y, p1.x - p0.x))
    bpy.ops.object.transform_apply(rotation=True)
    shade(tubo, m_titan)
    to(COLS["03_HABITAT"], tubo)
    for k in (0.33, 0.66):
        bpy.ops.mesh.primitive_torus_add(major_radius=1.4, minor_radius=0.25, location=p0 + (p1 - p0) * k)
        f = bpy.context.active_object
        f.name = f"Fuelle_{i+1:02d}_{int(k*100)}"
        f.rotation_euler = (0, math.pi / 2, math.atan2(p1.y - p0.y, p1.x - p0.x))
        shade(f, m_fuelle)
        to(COLS["03_HABITAT"], f)

# 04. Dos torres mareomotrices a 60 m del habitat; rotor vertical de 16.5 m de radio
for i, sx in enumerate((-60.0, 60.0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=2.0, depth=38.0, location=(sx, 0, -2.0))
    t = bpy.context.active_object
    t.name = f"Torre_Mareomotriz_{i+1:02d}"
    shade(t, m_titan)
    to(COLS["04_TORRES_MAREOMOTRICES"], t)
    bpy.ops.mesh.primitive_torus_add(major_radius=16.5, minor_radius=0.9, location=(sx, 0, 14.0))
    r = bpy.context.active_object
    r.name = f"Rotor_Mareomotriz_{i+1:02d}"
    r.rotation_euler = (0, math.pi / 2, 0)
    shade(r, m_rotor)
    to(COLS["04_TORRES_MAREOMOTRICES"], r)

# 05. Luz y cámara (sin volúmenes dentro del encuadre: oscurecen toda la escena)
bpy.ops.object.light_add(type='SUN', location=(0, 0, 50))
sol = bpy.context.active_object
sol.rotation_euler = (math.radians(55), 0, math.radians(35))
sol.data.color = (1.0, 0.72, 0.42)
sol.data.energy = 4.0
to(COLS["05_LUZ_Y_CAMARA"], sol)

bpy.ops.object.camera_add(location=(0, -260, 110), rotation=(math.radians(67), 0, 0))
cam = bpy.context.active_object
sc.camera = cam
to(COLS["05_LUZ_Y_CAMARA"], cam)

world = bpy.data.worlds.new("Cielo_K2V")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.38, 0.25, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8

# Render de comprobación
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 32
sc.render.resolution_x = 960
sc.render.resolution_y = 540
sc.render.image_settings.file_format = 'PNG'
sc.render.filepath = os.path.join(OUT, "maqueta_superficie_check.png")
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "maqueta_superficie_v001.blend"))
print("OK", sc.render.filepath)
