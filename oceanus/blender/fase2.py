import bpy, math, os
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=f"{OUT}/sagitario_a_oceanus_fase1_v001.blend")
sc = bpy.context.scene
cols = {c.name: c for c in bpy.data.collections}
hab_col = cols["02_MODULAR_ARCHITECTURE"]
sub_col = cols["03_SUBSEA_INFRASTRUCTURE"]

def to(col, obj):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    col.objects.link(obj)

def mat(name, rgba, metal=0.0, rough=0.4, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = emit
        b.inputs["Emission Strength"].default_value = 3.0
    return m

m_titan = mat("M_Titanio_Blanco", (0.85, 0.87, 0.9, 1), metal=0.6, rough=0.25)
m_dome = mat("M_Policristal_Cupula", (0.2, 0.55, 0.6, 1), metal=0.1, rough=0.05)
m_cable = mat("M_Cable_Tension", (0.05, 0.08, 0.1, 1), metal=0.8, rough=0.4)
m_rotor = mat("M_Rotor_Mareomotriz", (0.7, 0.72, 0.75, 1), metal=0.7, rough=0.3)
m_fuelle = mat("M_Fuelle", (0.1, 0.12, 0.13, 1), rough=0.8)

def shade(obj, m):
    obj.data.materials.clear()
    obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.use_smooth = True

# 1. Módulo habitacional toroidal: diámetro exterior 55 m. Anillo + torre central => altura total 30 m
bpy.ops.mesh.primitive_torus_add(major_radius=17.5, minor_radius=10.0, location=(0, 0, 4))
hab = bpy.context.active_object
hab.name = "Habitat_Toroidal_55m"
hab.scale = (1.0, 1.0, 0.8)
bpy.ops.object.transform_apply(scale=True)
shade(hab, m_titan)
to(hab_col, hab)
bpy.ops.mesh.primitive_cylinder_add(radius=6.0, depth=30.0, location=(0, 0, 4))
tower = bpy.context.active_object
tower.name = "Habitat_Torre_Central"
shade(tower, m_titan)
to(hab_col, tower)
bpy.ops.mesh.primitive_uv_sphere_add(radius=6.0, location=(0, 0, 19.5))
dome = bpy.context.active_object
dome.name = "Cupula_Policristal_Central"
dome.scale = (1.0, 1.0, 0.45)
bpy.ops.object.transform_apply(scale=True)
shade(dome, m_dome)
to(hab_col, dome)

# 2. Seis cúpulas pequeñas en el anillo (instancias por duplicado de datos enlazados)
for i in range(6):
    a = 2 * math.pi * i / 6
    bpy.ops.mesh.primitive_uv_sphere_add(radius=3.0, location=(17.5 * math.cos(a), 17.5 * math.sin(a), 13.5))
    d = bpy.context.active_object
    d.name = f"Cupula_Anillo_{i+1:02d}"
    d.scale = (1, 1, 0.5)
    bpy.ops.object.transform_apply(scale=True)
    shade(d, m_dome)
    to(hab_col, d)

# 3. Cuatro tubos articulados con fuelles entre módulos (anillo a anillo, en el plano)
for i in range(4):
    a = math.pi / 4 + 2 * math.pi * i / 4
    p0 = Vector((17.5 * math.cos(a), 17.5 * math.sin(a), 0.0))
    p1 = Vector((30.0 * math.cos(a), 30.0 * math.sin(a), 0.0))
    mid = (p0 + p1) / 2
    bpy.ops.mesh.primitive_cylinder_add(radius=1.25, depth=(p1 - p0).length, location=mid)
    t = bpy.context.active_object
    t.name = f"Tubo_Transito_{i+1:02d}"
    t.rotation_euler = (0, math.pi / 2, math.atan2(p1.y - p0.y, p1.x - p0.x))
    bpy.ops.object.transform_apply(rotation=True)
    shade(t, m_titan)
    to(hab_col, t)
    for k in (0.33, 0.66):
        bpy.ops.mesh.primitive_torus_add(major_radius=1.4, minor_radius=0.25,
                                         location=p0 + (p1 - p0) * k)
        f = bpy.context.active_object
        f.name = f"Fuelle_{i+1:02d}_{int(k*100)}"
        f.rotation_euler = (0, math.pi / 2, math.atan2(p1.y - p0.y, p1.x - p0.x))
        shade(f, m_fuelle)
        to(hab_col, f)

# 4. Cables de tensión profunda: 80 m, anclados bajo el habitat (recorte de la memoria del proyecto)
for i in range(4):
    a = math.pi / 4 + 2 * math.pi * i / 4 + math.pi / 8
    x, y = 12.0 * math.cos(a), 12.0 * math.sin(a)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=80.0, location=(x, y, -40.0 + 1.0))
    c = bpy.context.active_object
    c.name = f"Cable_TensionLeg_{i+1:02d}"
    shade(c, m_cable)
    to(sub_col, c)

# 5. Dos torres mareomotrices, rotor de 16.5 m de radio, a 60 m del habitat
for i, sx in enumerate((-60.0, 60.0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=2.0, depth=38.0, location=(sx, 0, -2.0))
    pole = bpy.context.active_object
    pole.name = f"Torre_Mareomotriz_{i+1:02d}"
    shade(pole, m_titan)
    to(sub_col, pole)
    bpy.ops.mesh.primitive_torus_add(major_radius=16.5, minor_radius=0.9, location=(sx, 0, 14.0))
    rot = bpy.context.active_object
    rot.name = f"Rotor_Mareomotriz_{i+1:02d}"
    rot.rotation_euler = (0, math.pi / 2, 0)
    shade(rot, m_rotor)
    to(sub_col, rot)

# Render de comprobación desde lejos
cam = bpy.data.objects.get("Camera")
cam.location = (0, -150, 45)
cam.rotation_euler = (math.radians(78), 0, 0)
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 16
sc.render.resolution_x = 960
sc.render.resolution_y = 540
sc.render.filepath = f"{OUT}/fase2_check.png"
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/sagitario_a_oceanus_fase2_v002.blend")
print("FASE2 OK", len(hab_col.objects), len(sub_col.objects))
