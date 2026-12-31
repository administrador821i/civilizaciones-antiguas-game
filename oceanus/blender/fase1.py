import bpy, math, os
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))

# Limpiar escena
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
sc.unit_settings.system = 'METRIC'
sc.unit_settings.scale_length = 1.0
sc.use_gravity = True
sc.gravity = (0.0, 0.0, -8.33)

# Colecciones 01 a 06
names = ["01_ENVIRONMENT_OCEAN","02_MODULAR_ARCHITECTURE","03_SUBSEA_INFRASTRUCTURE",
         "04_RIGGED_ASSETS","05_VEHICLES","06_LIGHTING_AND_VOLUMETRICS"]
cols = {}
for n in names:
    c = bpy.data.collections.new(n)
    sc.collection.children.link(c)
    cols[n] = c

def to(col, obj):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    col.objects.link(obj)

# Océano: plano con modificador Ocean (Res 24, Scale 1.2, Choppiness 1.8, viento 14 m/s)
bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
ocean_plane = bpy.context.active_object
ocean_plane.name = "Oceano_Superficie"
to(cols["01_ENVIRONMENT_OCEAN"], ocean_plane)
mod = ocean_plane.modifiers.new("Ocean", 'OCEAN')
mod.geometry_mode = 'GENERATE'
mod.resolution = 24
mod.spatial_size = 200   # m
mod.wave_scale = 1.2
mod.choppiness = 1.8
mod.wind_velocity = 14.0

# Dominio Mantaflow (parámetros de viscosidad y densidad como referencia en el objeto)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -20))
dom = bpy.context.active_object
dom.name = "Dominio_Fluidos"
dom.scale = (60, 60, 30)
to(cols["01_ENVIRONMENT_OCEAN"], dom)
fm = dom.modifiers.new("Fluidos", 'FLUID')
fm.fluid_type = 'DOMAIN'
fm.domain_settings.domain_type = 'LIQUID'
fm.domain_settings.use_flip_particles = True
# Viscosidad cinemática nativa de Mantaflow: 1.02e-6 m²/s (≈ 1.05 mPa·s / 1028 kg/m³)
fm.domain_settings.use_viscosity = True
fm.domain_settings.viscosity_base = 1.02
fm.domain_settings.viscosity_exponent = 6
fm.domain_settings.use_diffusion = True
dom["densidad_kg_m3"] = 1028

# Cámara y luz K2V (solo para el preview de comprobación)
bpy.ops.object.camera_add(location=(0, -60, 6), rotation=(math.radians(84), 0, 0))
cam = bpy.context.active_object
sc.camera = cam
to(cols["06_LIGHTING_AND_VOLUMETRICS"], cam)
bpy.ops.object.light_add(type='SUN', location=(0, 0, 50))
sun = bpy.context.active_object
sun.data.color = (1.0, 0.72, 0.42)  # ámbar K2V aprox
sun.data.energy = 4.0
to(cols["06_LIGHTING_AND_VOLUMETRICS"], sun)

# Render de comprobación rápido
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 16
sc.render.resolution_x = 960
sc.render.resolution_y = 540
sc.render.image_settings.file_format = 'PNG'
sc.render.filepath = f"{OUT}/fase1_check.png"
bpy.ops.render.render(write_still=True)

bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/sagitario_a_oceanus_fase1_v001.blend")
print("GRAVEDAD", tuple(sc.gravity), "FPS", sc.render.fps, "COLS", [c.name for c in sc.collection.children])
print("MODS", [m.type for m in ocean_plane.modifiers], [m.type for m in dom.modifiers])
