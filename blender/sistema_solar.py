"""Genera sistema_solar.blend: Sol, 8 planetas, Luna, Plutón, anillos de Saturno y cinturón de asteroides,
con texturas procedurales (PNG sin costuras), rotación propia y órbitas animadas. Exporta también un GLB
por planeta para el juego three.js.

Uso:  python sistema_solar.py <carpeta_salida> [--render] [--anim]
Requiere el módulo bpy (Blender 4.x/5.x como módulo de Python) y numpy.
"""
import math, os, sys
import numpy as np
import bpy

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "salida")
TEX = os.path.join(OUT, "texturas")
GLB = os.path.join(OUT, "glb")
for d in (OUT, TEX, GLB):
    os.makedirs(d, exist_ok=True)
FRAMES = 240  # 10 s a 24 fps, igual que la animación de la ciudad utopía
W, H = 1024, 512

# ---------- texturas: ruido 3D sobre la esfera, así no hay costura en la longitud 180° ----------
lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
lat = np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi
LON, LAT = np.meshgrid(lon, lat)
P = np.stack([np.cos(LAT) * np.cos(LON), np.cos(LAT) * np.sin(LON), np.sin(LAT)], -1)


def fbm(seed, octaves=6, freq=2.0, warp=0.0):
    """Suma de ondas con direcciones aleatorias en 3D: ruido fractal continuo en la esfera, rango ~[0,1]."""
    rng = np.random.default_rng(seed)
    p = P
    if warp:
        p = p + warp * np.stack([fbm(seed + i + 101, 3, 1.5) - 0.5 for i in range(3)], -1)
    out = np.zeros((H, W))
    amp, f, total = 1.0, freq, 0.0
    for _ in range(octaves):
        for _ in range(6):
            k = rng.normal(size=3)
            k /= np.linalg.norm(k)
            out += amp * np.sin(f * (p @ k) * 3.0 + rng.uniform(0, 6.283))
            total += amp
        amp *= 0.5
        f *= 2.0
    return (out / total) * 1.8 + 0.5


def ramp(v, stops):
    """Mapa de color: stops = [(pos, (r,g,b)), ...]."""
    xs = [s[0] for s in stops]
    return np.stack([np.interp(v, xs, [s[1][c] for s in stops]) for c in range(3)], -1)


def craters(img, seed, n, rmax):
    rng = np.random.default_rng(seed)
    for _ in range(n):
        c = rng.normal(size=3)
        c /= np.linalg.norm(c)
        r = rng.uniform(0.01, rmax) * (rng.random() ** 2 + 0.2)
        d = np.arccos(np.clip(P @ c, -1, 1)) / r
        rim = np.exp(-((d - 1) ** 2) * 18) * 0.12
        bowl = np.where(d < 1, -0.10 * (1 - d * d), 0)
        img = img + (rim + bowl)[..., None]
    return img


def bands(seed, n, turb, warp=0.6):
    t = fbm(seed, 4, 2.0, warp)
    return np.sin((LAT * n + (t - 0.5) * turb)) * 0.5 + 0.5


def spot(lat0, lon0, rx, ry):
    dl = (LON - lon0 + np.pi) % (2 * np.pi) - np.pi
    return np.exp(-((dl / rx) ** 2 + ((LAT - lat0) / ry) ** 2))


def save(name, rgb, alpha=None):
    rgb = np.clip(rgb, 0, 1)
    h, w = rgb.shape[:2]
    a = np.ones((h, w)) if alpha is None else np.clip(alpha, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    img.pixels.foreach_set(np.concatenate([rgb, a[..., None]], -1)[::-1].astype(np.float32).ravel())
    img.filepath_raw = os.path.join(TEX, name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def tex_sol():
    n = fbm(1, 6, 3.0, 0.8)
    return ramp(n, [(0, (0.9, 0.25, 0.02)), (0.5, (1.0, 0.6, 0.1)), (1, (1.0, 0.95, 0.6))])


def tex_mercurio():
    n = fbm(2, 6, 2.5)
    return craters(ramp(n, [(0, (0.33, 0.31, 0.29)), (1, (0.62, 0.59, 0.55))]), 2, 160, 0.18)


def tex_venus():
    n = fbm(3, 5, 1.5, 1.2) * 0.6 + bands(3, 5, 6) * 0.4
    return ramp(n, [(0, (0.72, 0.52, 0.25)), (0.6, (0.88, 0.74, 0.48)), (1, (0.98, 0.9, 0.7))])


def tierra_tierra():
    return fbm(4, 7, 1.6, 0.5)


def tex_tierra():
    n = tierra_tierra()
    land = n > 0.5
    hum = fbm(44, 4, 2.0)
    lat = np.abs(LAT)[..., None]
    mar = ramp(n, [(0, (0.01, 0.05, 0.2)), (0.5, (0.05, 0.25, 0.5))])
    suelo = ramp(hum, [(0, (0.62, 0.5, 0.3)), (0.45, (0.42, 0.42, 0.18)), (0.6, (0.12, 0.35, 0.1)), (1, (0.05, 0.25, 0.07))])
    suelo = np.where(lat < 0.45, suelo, suelo * 0.8 + 0.1)
    img = np.where(land[..., None], suelo, mar)
    hielo = (np.abs(LAT) + (fbm(45, 3, 2) - 0.5) * 0.2) > 1.22
    return np.where(hielo[..., None], 0.95, img)


def tex_nubes():
    n = fbm(5, 6, 2.2, 1.0)
    return np.ones((H, W, 3)), np.clip((n - 0.56) * 2.5, 0, 0.8)


def tex_luna():
    n = fbm(6, 6, 1.2)
    mares = ramp(n, [(0, (0.28, 0.28, 0.29)), (0.48, (0.33, 0.33, 0.34)), (0.56, (0.6, 0.6, 0.59)), (1, (0.72, 0.71, 0.69))])
    return craters(mares, 6, 120, 0.15)


def tex_marte():
    n = fbm(7, 7, 2.0, 0.4)
    img = ramp(n, [(0, (0.35, 0.13, 0.06)), (0.5, (0.69, 0.3, 0.13)), (1, (0.85, 0.55, 0.33))])
    img = craters(img, 7, 60, 0.1)
    cap = (np.abs(LAT) + (fbm(77, 3, 3) - 0.5) * 0.15) > 1.33
    return np.where(cap[..., None], 0.93, img)


def tex_jupiter():
    b = bands(8, 12, 2, 0.9) * 0.85 + fbm(8, 5, 4, 0.6) * 0.15
    img = ramp(b, [(0, (0.55, 0.38, 0.25)), (0.4, (0.8, 0.66, 0.5)), (0.7, (0.93, 0.88, 0.8)), (1, (0.75, 0.55, 0.38))])
    s = spot(-0.38, 0.8, 0.28, 0.12)[..., None]  # Gran Mancha Roja
    return img * (1 - s) + s * np.array([0.72, 0.28, 0.15])


def tex_saturno():
    b = bands(9, 18, 1.5, 0.4) * 0.8 + fbm(9, 4, 3) * 0.2
    return ramp(b, [(0, (0.72, 0.6, 0.4)), (0.5, (0.88, 0.79, 0.6)), (1, (0.95, 0.9, 0.76))])


def tex_urano():
    b = bands(10, 6, 0.6, 0.2) * 0.25 + 0.6
    return ramp(b, [(0, (0.45, 0.75, 0.8)), (1, (0.7, 0.92, 0.94))])


def tex_neptuno():
    b = bands(11, 9, 2, 0.6) * 0.6 + fbm(11, 4, 3) * 0.4
    img = ramp(b, [(0, (0.08, 0.18, 0.55)), (0.6, (0.2, 0.38, 0.85)), (1, (0.55, 0.7, 0.95))])
    s = spot(-0.35, -1.0, 0.22, 0.1)[..., None]  # Gran Mancha Oscura
    return img * (1 - s * 0.7) + s * 0.7 * np.array([0.03, 0.07, 0.25])


def tex_pluton():
    n = fbm(12, 6, 2.0)
    img = ramp(n, [(0, (0.35, 0.22, 0.15)), (0.5, (0.62, 0.48, 0.36)), (1, (0.82, 0.72, 0.6))])
    s = np.clip(spot(0.25, 0.3, 0.45, 0.4) * 1.6, 0, 1)[..., None]  # Tombaugh Regio, el "corazón"
    return img * (1 - s) + s * np.array([0.93, 0.9, 0.86])


def tex_anillos():
    """Textura 1D radial (de borde interior a exterior) con la división de Cassini."""
    r = np.linspace(0, 1, 1024)
    rng = np.random.default_rng(13)
    fine = sum(np.sin(r * f + rng.uniform(0, 6)) for f in rng.uniform(40, 400, 30)) / 30
    a = np.clip(0.55 + fine * 0.6, 0, 1)
    a *= np.where((r > 0.62) & (r < 0.67), 0.05, 1)  # división de Cassini
    a *= np.clip(r * 6, 0, 1) * np.clip((1 - r) * 12, 0, 1)
    col = ramp(r + fine * 0.2, [(0, (0.55, 0.48, 0.38)), (0.6, (0.85, 0.77, 0.62)), (1, (0.7, 0.62, 0.5))])
    return np.repeat(col[None], 8, 0), np.repeat(a[None], 8, 0)


# ---------- escena ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.frame_start, sc.frame_end = 1, FRAMES
sc.render.fps = 24

# nombre, textura, radio, distancia, días de traslación (relativos), horas de rotación, inclinación del eje (°)
PLANETAS = [
    ("Mercurio", tex_mercurio, 0.38, 6.0, 88, 1408, 0.0),
    ("Venus", tex_venus, 0.95, 8.5, 225, -5832, 177.4),
    ("Tierra", tex_tierra, 1.0, 11.5, 365, 24, 23.4),
    ("Marte", tex_marte, 0.53, 14.5, 687, 24.6, 25.2),
    ("Jupiter", tex_jupiter, 3.2, 24.0, 4333, 9.9, 3.1),
    ("Saturno", tex_saturno, 2.7, 33.0, 10759, 10.7, 26.7),
    ("Urano", tex_urano, 1.7, 40.0, 30687, -17.2, 97.8),
    ("Neptuno", tex_neptuno, 1.65, 46.0, 60190, 16.1, 28.3),
    ("Pluton", tex_pluton, 0.25, 51.0, 90560, -153, 122.5),
]


def material(name, img, emission=0.0, alpha=None, rough=0.85):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    if emission:
        nt.links.new(t.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission
    if alpha is not None:
        nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
        m.surface_render_method = "BLENDED"  # EEVEE; Cycles usa el alfa directamente
    return m


def esfera(name, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r)
    o = bpy.context.object
    o.name = name
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def lineal(obj):
    """Interpolación lineal para que el giro sea constante y el bucle no se note."""
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    fcs = getattr(ad.action, "fcurves", None)
    if fcs is None:  # Blender 5: las curvas viven en capas/canales
        fcs = [fc for l in ad.action.layers for s in l.strips for cb in s.channelbags for fc in cb.fcurves]
    for fc in fcs:
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"


def girar(obj, eje, vueltas):
    # Vueltas enteras (con signo) para que la pose en el fotograma 241 sea igual a la del 1 y el bucle no salte.
    vueltas = math.copysign(max(1, round(abs(vueltas))), vueltas)
    obj.rotation_mode = "XYZ"
    r0 = list(obj.rotation_euler)
    obj.keyframe_insert("rotation_euler", frame=1)
    r0[eje] += 2 * math.pi * vueltas
    obj.rotation_euler = r0
    obj.keyframe_insert("rotation_euler", frame=FRAMES + 1)
    lineal(obj)


def vueltas_orbita(dias):
    # Velocidad relativa comprimida: Mercurio da 4 vueltas en el bucle de 10 s.
    # Limitación: girar() exige vueltas enteras (mín. 1) para que el bucle cierre, así que
    # Marte, Júpiter, Saturno, Urano, Neptuno y Plutón dan 1 vuelta cada 10 s, no su velocidad real.
    return 4 * (88 / dias) ** 0.5


def vueltas_giro(horas):
    s = 1 if horas > 0 else -1
    return s * max(0.25, min(4.0, 3.0 * (10 / abs(horas)) ** 0.35))


# Sol
sol = esfera("Sol", 3.6, material("Sol", save("sol", tex_sol()), emission=2.5))
girar(sol, 2, 0.15)
sol.visible_shadow = False  # la luz puntual está dentro del Sol: que no la tape
bpy.ops.object.light_add(type="POINT", location=(0, 0, 0))
luz = bpy.context.object
luz.name = "Luz_Sol"
luz.data.energy = 400000
# Caída lineal en vez de cuadrática para que Urano, Neptuno y Plutón no queden negros.
luz.data.use_nodes = True
ln = luz.data.node_tree
fall = ln.nodes.new("ShaderNodeLightFalloff")
fall.inputs["Strength"].default_value = 0.012
ln.links.new(fall.outputs["Linear"], ln.nodes["Emission"].inputs["Strength"])
luz.data.shadow_soft_size = 3.6
luz.data.use_shadow = True

objs = {}
for nombre, fn, r, dist, dias, horas, tilt in PLANETAS:
    piv = bpy.data.objects.new(f"Orbita_{nombre}", None)
    sc.collection.objects.link(piv)
    piv.rotation_euler[2] = (sum(map(ord, nombre)) % 628) / 100  # estable entre ejecuciones (hash() cambia por proceso)  # posición inicial distinta para cada uno
    girar(piv, 2, vueltas_orbita(dias))
    eje = bpy.data.objects.new(f"Eje_{nombre}", None)  # sostiene la inclinación sin heredar el giro orbital
    sc.collection.objects.link(eje)
    eje.parent = piv
    eje.location = (dist, 0, 0)
    eje.rotation_euler[0] = math.radians(tilt if abs(tilt) < 90 else tilt - 180)
    p = esfera(nombre, r, material(nombre, save(nombre.lower(), fn())))
    p.parent = eje
    girar(p, 2, vueltas_giro(horas))
    objs[nombre] = (p, eje)
    # órbita dibujada (círculo fino, solo para render)
    bpy.ops.curve.primitive_bezier_circle_add(radius=dist)
    c = bpy.context.object
    c.name = f"Trayectoria_{nombre}"
    c.data.bevel_depth = 0.02
    c.data.resolution_u = 64
    mc = bpy.data.materials.new(f"Trayectoria_{nombre}")
    mc.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.4, 0.55, 0.9, 1)
    mc.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.2
    mc.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0, 0, 0, 1)
    c.data.materials.append(mc)

# Tierra: nubes y atmósfera
tierra, eje_t = objs["Tierra"]
rgb, a = tex_nubes()
nubes = esfera("Tierra_Nubes", 1.02, material("Nubes", save("tierra_nubes", rgb, a), alpha=True))
nubes.parent = eje_t
girar(nubes, 2, vueltas_giro(24) * 1.15)
atm = esfera("Tierra_Atmosfera", 1.06, bpy.data.materials.new("Atmosfera"))
ma = atm.data.materials[0]
nt = ma.node_tree
nt.nodes.remove(nt.nodes["Principled BSDF"])
vol = nt.nodes.new("ShaderNodeVolumePrincipled")
vol.inputs["Color"].default_value = (0.3, 0.55, 1.0, 1)
vol.inputs["Density"].default_value = 0.6
nt.links.new(vol.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
atm.parent = eje_t

# Luna orbitando la Tierra
piv_l = bpy.data.objects.new("Orbita_Luna", None)
sc.collection.objects.link(piv_l)
piv_l.parent = eje_t
piv_l.rotation_euler[2] = 1.3  # que no empiece eclipsada detrás de la Tierra
girar(piv_l, 2, 1.0)
luna = esfera("Luna", 0.27, material("Luna", save("luna", tex_luna())))
luna.parent = piv_l
luna.location = (2.0, 0, 0)

# Saturno: anillos (disco con UV radial)
sat, eje_s = objs["Saturno"]
rgb, a = tex_anillos()
bpy.ops.mesh.primitive_circle_add(vertices=256, radius=6.0, fill_type="NOTHING")
ani = bpy.context.object
ani.name = "Saturno_Anillos"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.extrude_region_move()
bpy.ops.transform.resize(value=(0.58, 0.58, 0.58))  # interior = 3.5
bpy.ops.object.mode_set(mode="OBJECT")
uv = ani.data.uv_layers[0] if ani.data.uv_layers else ani.data.uv_layers.new()  # el círculo ya trae un UVMap
rin, rout = 3.48, 6.0
for loop in ani.data.loops:
    v = ani.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = ((math.hypot(v.x, v.y) - rin) / (rout - rin), 0.5)
ani.data.materials.append(material("Anillos", save("saturno_anillos", rgb, a), alpha=True, rough=0.9))
ani.parent = eje_s

# Urano: anillos tenues
bpy.ops.mesh.primitive_torus_add(major_radius=3.0, minor_radius=0.015)
ur = bpy.context.object
ur.name = "Urano_Anillos"
ur.scale[2] = 0.1
ur.parent = objs["Urano"][1]

# Cinturón de asteroides entre Marte y Júpiter (instancias de una roca deformada)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.08)
roca = bpy.context.object
roca.name = "Asteroide_Base"
rng = np.random.default_rng(14)
for v in roca.data.vertices:
    v.co *= rng.uniform(0.7, 1.3)
mr = bpy.data.materials.new("Asteroide")
mr.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.14, 0.12, 1)
roca.data.materials.append(mr)
roca.hide_render = roca.hide_viewport = True
cint = bpy.data.objects.new("Cinturon_Asteroides", None)
sc.collection.objects.link(cint)
girar(cint, 2, 0.12)
for i in range(450):
    ang, rad = rng.uniform(0, 2 * math.pi), rng.normal(17.6, 0.7)
    o = bpy.data.objects.new(f"Asteroide_{i:03d}", roca.data)
    sc.collection.objects.link(o)
    o.parent = cint
    o.location = (rad * math.cos(ang), rad * math.sin(ang), rng.normal(0, 0.25))
    o.rotation_euler = tuple(rng.uniform(0, 6.28, 3))
    o.scale = (rng.uniform(0.4, 2.2),) * 3

# Fondo de estrellas
w = bpy.data.worlds.new("Espacio")
sc.world = w
wn = w.node_tree
bg = wn.nodes["Background"]
vor = wn.nodes.new("ShaderNodeTexVoronoi")
vor.feature = "F1"
vor.inputs["Scale"].default_value = 400
mrp = wn.nodes.new("ShaderNodeMapRange")
mrp.inputs["From Min"].default_value = 0.0
mrp.inputs["From Max"].default_value = 0.05
mrp.inputs["To Min"].default_value = 6.0
mrp.inputs["To Max"].default_value = 0.0
mrp.clamp = True
wn.links.new(vor.outputs["Distance"], mrp.inputs["Value"])
wn.links.new(mrp.outputs["Result"], bg.inputs["Strength"])
bg.inputs["Color"].default_value = (0.8, 0.85, 1.0, 1)

# Cámara: plano general que se acerca despacio y gira alrededor del sistema
tgt = bpy.data.objects.new("Camara_Objetivo", None)
sc.collection.objects.link(tgt)
rig = bpy.data.objects.new("Camara_Rig", None)
sc.collection.objects.link(rig)
girar(rig, 2, 0.12)
bpy.ops.object.camera_add(location=(0, -72, 34))
cam = bpy.context.object
cam.parent = rig
cam.data.lens = 30
cam.data.clip_end = 1000
k = cam.constraints.new("TRACK_TO")
k.target = tgt
sc.camera = cam
cam.keyframe_insert("location", frame=1)
cam.location = (0, -52, 20)
cam.keyframe_insert("location", frame=FRAMES)

r = sc.render
r.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 24
sc.cycles.use_denoising = True
r.resolution_x, r.resolution_y = 1280, 720
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"

# Los empties (Eje_, Orbita_, cámara, cinturón) dibujan cruces de ejes en el visor: se ocultan.
# Siguen en la jerarquía, así que el giro y las posiciones no cambian (comprobado fotograma a fotograma).
for o in bpy.data.objects:
    if o.type == "EMPTY":
        o.hide_viewport = o.hide_render = True
bpy.ops.file.pack_all()  # texturas dentro del .blend para que se abra en cualquier equipo
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "sistema_solar.blend"))
print("BLEND", os.path.join(OUT, "sistema_solar.blend"))

# GLB por planeta (malla + textura + su giro) para cargarlo en three.js con GLTFLoader
for nombre in ["Sol", "Luna"] + [p[0] for p in PLANETAS]:
    bpy.ops.object.select_all(action="DESELECT")
    o = bpy.data.objects[nombre]
    o.select_set(True)
    if nombre == "Saturno":
        bpy.data.objects["Saturno_Anillos"].select_set(True)
    if nombre == "Urano":
        bpy.data.objects["Urano_Anillos"].select_set(True)
    if nombre == "Tierra":
        bpy.data.objects["Tierra_Nubes"].select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(GLB, nombre.lower() + ".glb"), use_selection=True,
                              export_format="GLB", export_animations=True, export_image_format="AUTO")  # AUTO conserva el PNG con alfa en nubes y anillos

if "--render" in sys.argv:
    sc.frame_set(60)
    r.filepath = os.path.join(OUT, "sistema_solar_render.png")
    bpy.ops.render.render(write_still=True)
if "--anim" in sys.argv:
    sc.cycles.samples = 12
    r.resolution_percentage = 75
    r.filepath = os.path.join(OUT, "frames", "f_")
    bpy.ops.render.render(animation=True)
# Los retratos van al final porque recolocan la cámara.
if "--retratos" in sys.argv:
    # Primer plano de cada cuerpo para revisar texturas; se monta en una hoja con ffmpeg.
    sc.frame_set(1)
    os.makedirs(os.path.join(OUT, "retratos"), exist_ok=True)
    cam.parent = None
    cam.constraints.clear()
    cam.animation_data_clear()  # si no, los keyframes de la toma general pisan la posición
    r.resolution_x = r.resolution_y = 512
    for o in bpy.data.objects:
        if o.name.startswith("Trayectoria_"):
            o.hide_render = True
    for i, nombre in enumerate(["Sol", "Mercurio", "Venus", "Tierra", "Luna", "Marte", "Jupiter", "Saturno", "Urano", "Neptuno", "Pluton"]):
        o = bpy.data.objects[nombre]
        c = o.matrix_world.translation.copy()
        rad = max(o.dimensions) / 2 * (2.4 if nombre == "Saturno" else 1.0)
        d = c.normalized() if c.length > 0.1 else c.__class__((1, 0, 0))
        side = d.cross(c.__class__((0, 0, 1))).normalized()
        cam.location = c - d * rad * 2.2 + side * rad * 2.2 + c.__class__((0, 0, rad * 1.2))  # luz de 3/4
        cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 50
        r.filepath = os.path.join(OUT, "retratos", f"{i:02d}_{nombre.lower()}.png")
        bpy.ops.render.render(write_still=True)
