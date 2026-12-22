"""Genera assets/monumentos/civilizaciones_modulares.glb: tres monumentos de baja resolución (círculo megalítico,
zigurat y observatorio) que comparten un material de piedra, con el pivote en la base (0, 0, 0) y las propiedades
"era" y "tipo", que en three.js llegan como mesh.userData.

Uso:  blender --background --python blender/generar_monumentos_glb.py
      python blender/generar_monumentos_glb.py   (con el módulo bpy)
"""
import math, os, tempfile
import numpy as np
import bpy, bmesh

SALIDA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                      "assets", "monumentos", "civilizaciones_modulares.glb")
N = 256  # lado de las texturas
UV_ESCALA = 1.5  # repeticiones de la textura por unidad


# ---------- material: el exportador glTF ignora los nodos Noise/ColorRamp/Bump, así que se hornean a imagen ----------
def ruido_repetible(seed=7, octavas=6):
    """Suma de ondas de frecuencia entera: la textura se repite sin costura. Rango [0,1]."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:N, 0:N] / N * 2 * np.pi
    out = np.zeros((N, N))
    for o in range(octavas):
        for _ in range(8):
            kx, ky = rng.integers(-(2 ** (o + 1)), 2 ** (o + 1) + 1, size=2)
            out += 0.6 ** o * np.sin(kx * x + ky * y + rng.uniform(0, 2 * np.pi))
    return (out - out.min()) / (out.max() - out.min())


def imagen(nombre, rgb, carpeta, espacio="sRGB"):
    img = bpy.data.images.new(nombre, N, N)
    img.colorspace_settings.name = espacio
    img.pixels.foreach_set(np.dstack([rgb, np.ones((N, N))]).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(carpeta, nombre + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def material_piedra(carpeta):
    h = ruido_repetible()
    t = np.clip((h - 0.25) / (0.78 - 0.25), 0, 1)[..., None]
    lineal = (1 - t) * np.array([0.42, 0.33, 0.22]) + t * np.array([0.76, 0.65, 0.48])  # arenisca oscura a piedra clara
    color = 1.055 * lineal ** (1 / 2.4) - 0.055  # los píxeles de la imagen van en sRGB
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.5
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.5
    normal = np.dstack([-dx, -dy, np.ones((N, N))])
    normal = normal / np.linalg.norm(normal, axis=2, keepdims=True) * 0.5 + 0.5

    mat = bpy.data.materials.new("TrimSheet_Civilizaciones_PBR")
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Metallic"].default_value = 0.15
    tc = nt.nodes.new("ShaderNodeTexImage")
    tc.image = imagen("piedra_color", color, carpeta)
    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = imagen("piedra_normal", normal, carpeta, "Non-Color")
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


# ---------- geometría ----------
def caja(bm, cx, cy, z0, ancho, fondo, alto):
    """Caja apoyada en z0."""
    for v in bmesh.ops.create_cube(bm, size=1.0)["verts"]:
        v.co = (v.co.x * ancho + cx, v.co.y * fondo + cy, (v.co.z + 0.5) * alto + z0)


def crear_objeto(nombre, bm, mat, era, tipo):
    uv = bm.loops.layers.uv.new("UVMap")
    bm.normal_update()
    for f in bm.faces:  # proyección cúbica: cada cara usa los dos ejes perpendiculares a su normal
        eje = max(range(3), key=lambda i: abs(f.normal[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][eje]
        for l in f.loops:
            l[uv].uv = (l.vert.co[a] * UV_ESCALA, l.vert.co[b] * UV_ESCALA)
    z = min(v.co.z for v in bm.verts)
    assert abs(z) < 1e-6, f"{nombre}: la base está en z={z}, no en 0"
    malla = bpy.data.meshes.new(nombre)
    bm.to_mesh(malla)
    bm.free()
    malla.materials.append(mat)
    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    obj["era"], obj["tipo"] = era, tipo


def monolito(mat, piedras=6, radio=0.45):
    """Era 1: círculo megalítico."""
    bm = bmesh.new()
    for i in range(piedras):
        ang = 2 * math.pi * i / piedras
        caja(bm, math.cos(ang) * radio, math.sin(ang) * radio, 0, 0.14, 0.10, 0.65)
    crear_objeto("Era1_Monolito", bm, mat, 1, "neolitico")


def zigurat(mat, niveles=4, base=1.2, alto=0.22):
    """Eras 2 y 3: pirámide escalonada."""
    bm = bmesh.new()
    for n in range(niveles):
        lado = base * (1 - n * 0.21)
        caja(bm, 0, 0, n * alto, lado, lado, alto)
    crear_objeto("Era2_Zigurat", bm, mat, 2, "monumental")


def observatorio(mat):
    """Era 4: basamento circular con la esfera celeste apoyada encima."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.65, radius2=0.50, depth=0.35)
    for v in bm.verts:
        v.co.z += 0.175
    for v in bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.26)["verts"]:
        v.co.z += 0.56  # hundida 5 cm en el basamento para que no flote
    crear_objeto("Era4_Observatorio", bm, mat, 4, "astronomico")


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        mat = material_piedra(tmp)
        monolito(mat)
        zigurat(mat)
        observatorio(mat)
        # Sin Draco: three.min.js no incluye DRACOLoader y GLTFLoader rechazaría el archivo.
        bpy.ops.export_scene.gltf(filepath=SALIDA, export_format="GLB", export_yup=True, export_extras=True,
                                  export_image_format="JPEG", export_animations=False)
    print("GLB exportado en", SALIDA)
