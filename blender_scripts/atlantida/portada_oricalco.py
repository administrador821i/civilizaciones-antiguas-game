"""Portada de oricalco de la Atlántida: dos torres de sillar con zócalo y cornisa, dintel de
oricalco con friso y remaches, hojas de puerta con paneles y bisagras, braseros y muro de plata curvo.
Exporta GLB ligero (texturas WebP embebidas, sin Draco). Ejecutar con bpy (Blender 5.x):
  blender_env/bin/python -c "import sys,runpy; sys.argv=['x','--','salida.glb']; runpy.run_path('portada_oricalco.py', run_name='__main__')"
Origen: centro del paso, suelo en z = 0 de Blender (y en glTF). El paso va a lo largo del eje y de Blender; el lado norte del juego es el +y.
"""
import bpy, math, sys
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "puerta_oricalco_lod0.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(nombre, color, metal=0.0, rugo=0.6):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rugo
    return m


def img_nueva(nombre, rgba, no_color=False):
    h, w = rgba.shape[:2]
    im = bpy.data.images.new(nombre, w, h, alpha=True)
    im.pixels.foreach_set(rgba.astype(np.float32).ravel())
    im.pack()
    if no_color:
        im.colorspace_settings.name = "Non-Color"
    return im


def material_textura(nombre, rgba_a=None, rgba_n=None, color=(0.5, 0.5, 0.5), metal=0.0, rugo=0.8, fuerza_normal=1.5):
    """Material con albedo y normal map horneados a imagen (glTF no exporta nodos procedurales)."""
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rugo
    if rgba_a is not None:
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = img_nueva(nombre + "_alb", rgba_a)
        nt.links.new(ta.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*color, 1.0)
    if rgba_n is not None:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img_nueva(nombre + "_nrm", rgba_n, no_color=True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = fuerza_normal
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def sillar_imgs(w=512, h=512, filas=4, cols=3, seed=7):
    """Sillares: bloques con variación de tono, juntas oscuras y normal map desde la altura."""
    rng = np.random.default_rng(seed)
    alto = np.ones((h, w), np.float32)
    alb = np.zeros((h, w, 3), np.float32)
    xs = np.arange(w) / w
    for f in range(filas):
        y0, y1 = f / filas, (f + 1) / filas
        off = 0.5 * (f % 2) / cols
        for c in range(cols + 1):
            x0 = (c / cols + off) % 1.0
            tono = 0.56 + rng.uniform(-0.05, 0.05)
            ymask = np.zeros(h, bool)
            ymask[int(y0 * h):int(y1 * h)] = True
            xmask = ((xs - x0) % 1.0) < (1.0 / cols)
            m = np.outer(ymask, xmask)
            alb[m] = (tono * 0.96, tono * 0.9, tono * 0.82)
    for f in range(filas + 1):                       # juntas horizontales
        yy = min(int(f / filas * h), h - 1)
        alb[max(yy - 2, 0):yy + 2] *= 0.45
        alto[max(yy - 2, 0):yy + 2] = 0.0
    for c in range(cols * 2 + 1):                    # juntas verticales
        xx = int(c / (cols * 2) * w) % w
        alb[:, max(xx - 2, 0):xx + 2] *= 0.5
        alto[:, max(xx - 2, 0):xx + 2] = 0.0
    alb = np.clip(alb + rng.normal(0, 0.02, alb.shape).astype(np.float32), 0, 1)
    gy, gx = np.gradient(alto)
    n = np.dstack([-gx * 4, gy * 4, np.ones_like(alto)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.dstack([alb, np.ones_like(alto)]), np.dstack([n * 0.5 + 0.5, np.ones_like(alto)])


def patina_img(w=256, h=256, seed=3):
    rng = np.random.default_rng(seed)
    r = rng.random((h, w)).astype(np.float32)
    for _ in range(6):                               # manchas grandes de patina
        r = (r + np.roll(r, 1, 0) + np.roll(r, -1, 0) + np.roll(r, 1, 1) + np.roll(r, -1, 1)) / 5
    mask = np.clip((r - r.mean()) * 3 + 0.25, 0, 1)[..., None]
    cobre = np.array([0.72, 0.42, 0.22], np.float32)
    verde = np.array([0.36, 0.60, 0.50], np.float32)
    return np.dstack([cobre * (1 - mask) + verde * mask, np.ones((h, w), np.float32)])


_sa, _sn = sillar_imgs()
M_SILLAR = material_textura("sillar", _sa, _sn, rugo=0.85, fuerza_normal=1.5)
M_ORICALCO = material_textura("oricalco", patina_img(), None, metal=1.0, rugo=0.34)
M_PLATA = mat("plata_estano", (0.50, 0.53, 0.57), 1.0, 0.32)
M_MADERA = mat("madera", (0.35, 0.22, 0.12), 0.0, 0.7)


def caja(nombre, centro, tam, m, bisel=0.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centro)
    o = bpy.context.active_object
    o.name = nombre
    o.scale = tam
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    mod = o.modifiers.new("Bisel", "BEVEL")
    mod.width = bisel
    mod.segments = 2
    return o


def losa(nombre, a, b, alto, grosor, m):
    """Prisma entre los puntos a y b (x, y) sobre el suelo, con altura y grosor. Sin rotaciones."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy)
    nx, ny = -dy / L * grosor / 2, dx / L * grosor / 2
    p = [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)]
    v = [(x, y, 0) for x, y in p] + [(x, y, alto) for x, y in p]
    f = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(v, [], f)
    me.update()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o


piezas = []

# Torres gemelas: zócalo, fuste de sillar y cornisa con remate de oricalco
for x in (-8.8, 8.8):
    piezas.append(caja("zocalo", (x, 0, 0.6), (3.4, 11.0, 1.2), M_SILLAR))
    piezas.append(caja("torre", (x, 0, 4.6), (2.8, 10.4, 6.8), M_SILLAR))
    piezas.append(caja("cornisa", (x, 0, 8.3), (3.5, 11.2, 0.6), M_SILLAR))
    piezas.append(caja("remate", (x, 0, 8.9), (3.0, 10.6, 0.5), M_ORICALCO))

# Dintel de oricalco con friso en relieve y remaches
piezas.append(caja("dintel", (0, 0, 7.2), (15.0, 1.6, 1.2), M_ORICALCO))
for i in range(-6, 7):
    alto_b = 0.9 if i % 2 == 0 else 0.6
    piezas.append(caja("friso", (i * 1.1, 0.95, 7.2), (0.62, 0.22, alto_b), M_ORICALCO, 0.03))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=(i * 1.1 + 0.55, 1.08, 7.2))
    r = bpy.context.active_object
    r.name = "remache"
    r.data.materials.append(M_ORICALCO)
    piezas.append(r)


# Hojas de puerta abiertas: losa de oricalco con paneles en relieve y bisagras, girada hacia el paso
def hoja(lado):
    ang = math.radians(-28 * lado)
    cx, cy, cz = lado * 3.9, 0.0, 2.9
    ca, sa = math.cos(ang), math.sin(ang)

    def en_mundo(dx, dy):
        return (cx + dx * ca - dy * sa, cy + dx * sa + dy * ca)

    partes = []
    base = caja("hoja", (cx, cy, cz), (0.35, 3.2, 5.6), M_ORICALCO, 0.03)
    base.rotation_euler = (0, 0, ang)
    partes.append(base)
    for dy in (-0.8, 0.8):
        for dz in (-1.35, 1.35):
            x, y = en_mundo(0.2, dy)
            p = caja("panel", (x, y, cz + dz), (0.14, 1.3, 2.0), M_ORICALCO, 0.04)
            p.rotation_euler = (0, 0, ang)
            partes.append(p)
    for dz in (-2.0, 0.0, 2.0):
        x, y = en_mundo(0.0, -1.62)
        bis = caja("bisagra", (x, y, cz + dz), (0.2, 0.18, 0.7), M_PLATA, 0.02)
        bis.rotation_euler = (0, 0, ang)
        partes.append(bis)
    return partes


for lado in (-1, 1):
    piezas.extend(hoja(lado))

# Braseros a cada lado del paso
for x in (-5.4, 5.4):
    piezas.append(caja("pie", (x, 2.6, 1.0), (0.5, 0.5, 2.0), M_MADERA))
    bpy.ops.mesh.primitive_cylinder_add(radius=0.6, depth=0.5, location=(x, 2.6, 2.3))
    c = bpy.context.active_object
    c.name = "brasero"
    c.data.materials.append(M_ORICALCO)
    piezas.append(c)


# Muro de plata curvo a cada lado: arranca de las torres y se curva (y = -3 + 0.02·x²)
def yx(x):
    return -3.0 + 0.02 * x * x


for lado in (-1, 1):
    xs = [lado * (10.5 + i * 2.2) for i in range(6)]
    for x0, x1 in zip(xs[:-1], xs[1:]):
        piezas.append(losa("muro_plata", (x0, yx(x0)), (x1, yx(x1)), 4.4, 0.6, M_PLATA))

# Unir todo en una malla
bpy.ops.object.select_all(action="DESELECT")
for o in piezas:
    o.select_set(True)
bpy.context.view_layer.objects.active = piezas[0]
bpy.ops.object.join()
portada = bpy.context.active_object
portada.name = "puerta_oricalco"

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=False,
                          export_apply=True, export_image_format="WEBP",
                          export_draco_mesh_compression_enable=False)
print("exportado", OUT)
