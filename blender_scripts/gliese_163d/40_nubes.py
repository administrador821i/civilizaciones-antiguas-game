"""Nubes fotográficas para el cielo de Gliese 163 d y la luna del cielo (512 px, disco).

Fuente: Poly Haven (CC0) kloofendal_48d_partly_cloudy_puresky, JPG tonemapped 8k.
Cúmulos bien definidos y cerca del horizonte; el resto del cielo es azul limpio.

Salida:
  assets/blender/gliese_163d/nubes.webp  banda 4096x512, azimut 0..360 (cerrada), elevación 0..45 grados, con alfa
  assets/blender/gliese_163d/luna.webp   disco lunar 512x512 renderizado con Cycles, sin alfa (la cara en sombra va fundida en el azul)

La luna sale de assets/planetas/luna.glb: su textura da mares y tierras altas; los cráteres son relieve procedural.

Ejecutar (la caché de la fuente va a ./ph, o a NUBES_CACHE). Necesita el python de Blender (bpy) por la luna:
  SCR/bl/v/bin/python -I /home/user/civilizaciones-antiguas-game/blender_scripts/gliese_163d/40_nubes.py
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SALIDA = os.path.join(RAIZ, "assets", "blender", "gliese_163d")
ID = "kloofendal_48d_partly_cloudy_puresky"
CACHE = os.environ.get("NUBES_CACHE", os.path.join(os.getcwd(), "ph"))
ANCHO, ALTO = 4096, 512          # azimut 360 grados, elevación 0..45 grados
ELEV_TOPE = 45.0                 # por encima de 35 grados el sol satura la foto: no hay nubes útiles
CALIDAD_NUBES = 68
SEMILLA_LUNA = 163


def descargar():
    """Baja la fuente solo si falta; escribe a un .part para no dejar un JPG a medias."""
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, ID + ".jpg")
    if os.path.exists(ruta):
        return ruta
    meta = json.loads(subprocess.run(["curl", "-s", "-f", "-m", "40", "https://api.polyhaven.com/files/" + ID],
                                     capture_output=True, check=True).stdout)
    parte = ruta + ".part"
    subprocess.run(["curl", "-s", "-f", "-m", "300", "-o", parte, meta["tonemapped"]["url"]], check=True)
    os.replace(parte, ruta)
    return ruta


def suavizar(x, r):
    """Desenfoque de caja de radio r: en azimut (eje 1) envolvente circular, en altura (eje 0) replicado."""
    h = sum(np.roll(x, k, axis=1) for k in range(-r, r + 1)) / (2 * r + 1)
    p = np.pad(h, ((r, r),) + ((0, 0),) * (h.ndim - 1), mode="edge")
    return sum(p[k:k + h.shape[0]] for k in range(2 * r + 1)) / (2 * r + 1)


def suavizar_filas(x, r):
    """Igual que suavizar pero para vectores por fila (eje 0) sin envolvente en azimut."""
    p = np.pad(x, ((r, r),) + ((0, 0),) * (x.ndim - 1), mode="edge")
    return sum(p[k:k + x.shape[0]] for k in range(2 * r + 1)) / (2 * r + 1)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def banda(ruta):
    """Recorta las filas de 45 grados a horizonte y reduce a 4096x512 (caja exacta 2x en X y 4x en Y)."""
    im = Image.open(ruta).convert("RGB")
    W, H = im.size
    recorte = im.crop((0, H // 4, W, H // 2))          # fila superior = 45 grados, inferior = horizonte
    recorte = recorte.resize((ANCHO, ALTO), Image.BOX)
    return np.asarray(recorte, dtype=np.float32) / 255.0


def nubes_y_color(rgb):
    """Alfa por saturación frente al azul de fondo de cada altura; color sin el fondo (des-premultiplicado)."""
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    # fondo: saturación del cielo despejado por fila (el 90 % más saturado), suavizada en altura
    sat_fondo = suavizar_filas(np.percentile(sat, 90, axis=1)[:, None], 7)[:, 0]
    sat_fondo = np.maximum(sat_fondo, 0.15)
    a = np.clip(1.0 - sat / sat_fondo[:, None], 0.0, 1.0)
    a = smoothstep(0.08, 0.92, a)
    elev = np.linspace(ELEV_TOPE, 0.0, ALTO)
    a *= (1.0 - smoothstep(35.0, ELEV_TOPE, elev))[:, None]
    # color de fondo por fila: media de los píxeles despejados (los más saturados)
    despejado = (sat >= sat_fondo[:, None] * 0.95).astype(np.float32)
    n = np.maximum(despejado.sum(1), 1.0)
    fondo = suavizar_filas((rgb * despejado[..., None]).sum(1) / n[:, None], 7)
    # color de nube por fila: media de los píxeles casi opacos (sirve donde la nube es fina)
    opaco = (a > 0.85).astype(np.float32)
    m = np.maximum(opaco.sum(1), 1.0)
    nube_media = suavizar_filas((rgb * opaco[..., None]).sum(1) / m[:, None], 7)
    nube_media = np.where((opaco.sum(1) > 4)[:, None], nube_media, np.array([0.95, 0.95, 0.97], np.float32))
    # des-premultiplicado: obs = a*nube + (1-a)*fondo. Donde a es bajo el cociente es ruido: se usa la nube media
    ai = np.maximum(a, 0.02)[..., None]
    c = (rgb - (1.0 - a[..., None]) * fondo[:, None, :]) / ai
    c = np.where(a[..., None] < 0.3, nube_media[:, None, :], c)
    c = suavizar(np.clip(c, 0.0, 1.0), 1)
    a = suavizar(a, 1)
    return np.clip(c, 0.0, 1.0), np.clip(a, 0.0, 1.0)


def guardar_nubes(c, a, ruta):
    rgba = np.dstack([c, a])
    im = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA")
    im.save(ruta, "WEBP", quality=CALIDAD_NUBES, method=6, alpha_quality=80)


# ---------- luna ----------
# Mares y tierras altas vienen de la textura de assets/planetas/luna.glb, difuminada para quitar sus anillos dibujados.
# Los cráteres son relieve procedural (muchos pequeños, pocos grandes); Cycles los muestra con luz rasante.
LUNA_TAM = 512
LUNA_RES = 2048                      # albedo y relieve 2048x1024, equirectangulares como la textura del glb
LUNA_CRATERES = 2600
LUNA_SOL = (0.85, 0.40, 0.22)        # luz rasante en la vista de la luna: x derecha, y arriba, z hacia el espectador
LUNA_SOL_FUERZA = 2.6
LUNA_CIELO = (0.36, 0.52, 0.68)      # luz de relleno azul: la cara en sombra se funde con el cielo
LUNA_CIELO_FUERZA = 0.22
LUNA_RELIEVE = 0.9                   # con más fuerza los cráteres se leen como contorno dibujado


def envolver_media(x, r, eje):
    """Media móvil de radio r en un eje; np.roll mantiene la textura sin costura en u."""
    return sum(np.roll(x, k, axis=eje) for k in range(-r, r + 1)) / (2 * r + 1)


def ruido_valor(rng, celdas_y, alto, ancho):
    """Ruido de valor suave centrado en 0, envuelto en u (dos celdas en x por cada una en y)."""
    nx, ny = 2 * celdas_y, celdas_y
    g = rng.random((ny + 1, nx + 1)).astype(np.float32)
    g[:, nx] = g[:, 0]
    yy, xx = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    gx, gy = xx / ancho * nx, yy / alto * ny
    i, j = np.floor(gx).astype(int), np.floor(gy).astype(int)
    fx, fy = gx - i, gy - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = g[j, i] * (1 - fx) + g[j, i + 1] * fx
    b = g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx
    return a * (1 - fy) + b * fy - 0.5


def relieve_luna(textura):
    """Albedo y altura (0..1) de la luna. textura: gris uint8 de luna.glb, primera fila arriba."""
    rng = np.random.default_rng(SEMILLA_LUNA)
    alto, ancho = LUNA_RES // 2, LUNA_RES
    base = np.asarray(Image.fromarray(textura).resize((ancho, alto), Image.BILINEAR), np.float32) / 255.0
    mapa = base
    for _ in range(2):                                   # desenfoque fuerte: los anillos del glb desaparecen
        mapa = envolver_media(envolver_media(mapa, 10, 1), 10, 0)
    # mares suaves y tierras altas claras; poco contraste para que no queden manchas
    alb = 0.70 + (mapa - mapa.mean()) * 1.0 + 0.07 * ruido_valor(rng, 64, alto, ancho) + 0.05 * ruido_valor(rng, 256, alto, ancho)
    yy, xx = np.mgrid[0:alto, 0:ancho]
    hgt = np.zeros((alto, ancho), np.float32)
    dam = np.zeros((alto, ancho), np.float32)
    for k in range(LUNA_CRATERES):
        # radio en grados con cola tipo D^-1.8: casi todos bajo 1 grado, unos pocos de 9 a 15
        rd = 9 + 6 * rng.random() if k < 14 else min(0.30 / rng.random() ** (1 / 1.8), 9.0)
        rr = np.radians(rd)
        clat = np.arcsin(rng.uniform(-0.95, 0.95))
        clon = rng.uniform(-np.pi, np.pi)
        dy = int(np.ceil(rr * 1.35 / (np.pi / alto))) + 2
        dx = int(np.ceil(rr * 1.35 / (2 * np.pi / ancho) / max(np.cos(clat), 0.15))) + 2
        py = int((0.5 - clat / np.pi) * alto)
        px = int((clon / (2 * np.pi) + 0.5) * ancho - 0.5)
        ys = np.arange(max(py - dy, 0), min(py + dy + 1, alto))
        xs = np.arange(px - dx, px + dx + 1) % ancho
        la = (0.5 - (ys + 0.5) / alto) * np.pi
        lo = ((xs + 0.5) / ancho - 0.5) * 2 * np.pi
        LA, LO = np.meshgrid(la, lo, indexing="ij")
        c = np.sin(LA) * np.sin(clat) + np.cos(LA) * np.cos(clat) * np.cos(LO - clon)
        d = np.arccos(np.clip(c, -1, 1)) / rr
        dentro = d < 1.0
        prof = np.where(dentro, -0.06 * (1 - d * d) * (0.6 + 0.4 * rd / 9), 0).astype(np.float32)
        prof += 0.018 * np.exp(-((d - 1.0) / 0.35) ** 2)                 # borde suave: sin contorno duro
        if rd > 3.0:
            prof += 0.05 * np.exp(-(d / 0.22) ** 2) * (rd / 9)          # pico central en los grandes
        cuerpo = np.ix_(ys, xs)
        hgt[cuerpo] += prof
        # sin escalones en d = 1: un corte brusco en el relieve o en el albedo se ve como anillo dibujado
        dam[cuerpo] += -0.10 * np.clip((0.95 - d) / 0.10, 0, 1) + 0.06 * np.exp(-((d - 1.0) / 0.12) ** 2)
    altura = hgt + 0.012 * ruido_valor(rng, 128, alto, ancho)
    altura = (altura - altura.min()) / (altura.max() - altura.min())
    return np.clip(alb + dam, 0.0, 1.0), altura


def renderizar_luna(carpeta):
    """Renderiza la esfera de luna.glb con Cycles: ortográfica, luz rasante y cielo azul como relleno. Devuelve la ruta del PNG."""
    import math
    import bpy
    from mathutils import Vector
    os.makedirs(carpeta, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, "assets", "planetas", "luna.glb"))
    esfera = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    material = esfera.material_slots[0].material
    imagen = next(n.image for n in material.node_tree.nodes if n.type == "TEX_IMAGE" and n.image)
    ruta_glb = os.path.join(carpeta, "textura_glb.png")
    imagen.filepath_raw = ruta_glb
    imagen.file_format = "PNG"
    imagen.save()
    textura = np.asarray(Image.open(ruta_glb).convert("RGB"))[..., 0]
    alb, alt = relieve_luna(textura)
    ruta_alb = os.path.join(carpeta, "albedo.png")
    ruta_alt = os.path.join(carpeta, "relieve.png")
    Image.fromarray((alb * 255 + 0.5).astype(np.uint8), "L").save(ruta_alb)
    alt16 = Image.new("I;16", (LUNA_RES, LUNA_RES // 2))
    alt16.frombytes((alt * 65535 + 0.5).astype("<u2").tobytes())
    alt16.save(ruta_alt)
    # esfera de radio 1 para que el disco llene el encuadre ortográfico de 2 unidades
    r = max(esfera.dimensions) / 2
    esfera.location = (0, 0, 0)
    esfera.rotation_mode = "XYZ"                        # el glb viene en cuaterniones y si no la rotación se ignora
    esfera.rotation_euler = (math.radians(90), 0, 0)     # el polo fuera del disco: sin estrías radiales en el polo
    esfera.scale = (1 / r,) * 3
    bpy.ops.object.select_all(action="DESELECT")
    esfera.select_set(True)
    bpy.context.view_layer.objects.active = esfera
    bpy.ops.object.shade_smooth()
    material.use_nodes = True
    nt = material.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for n in list(nt.nodes):
        if n.type == "TEX_IMAGE":
            nt.nodes.remove(n)
    ta = nt.nodes.new("ShaderNodeTexImage")
    ta.image = bpy.data.images.load(ruta_alb)
    ta.image.colorspace_settings.name = "sRGB"
    th = nt.nodes.new("ShaderNodeTexImage")
    th.image = bpy.data.images.load(ruta_alt)
    th.image.colorspace_settings.name = "Non-Color"
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = LUNA_RELIEVE
    bm.inputs["Distance"].default_value = 0.02
    nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(th.outputs["Color"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.95
    bsdf.inputs["Specular IOR Level"].default_value = 0.15
    cam_datos = bpy.data.cameras.new("camara")
    cam_datos.type = "ORTHO"
    cam_datos.ortho_scale = 2.0
    cam = bpy.data.objects.new("camara", cam_datos)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (0, 0, 10)                            # mira a -Z, con +Y arriba y +X a la derecha, como la shader
    bpy.context.scene.camera = cam
    sol_datos = bpy.data.lights.new("sol", "SUN")
    sol_datos.energy = LUNA_SOL_FUERZA
    sol_datos.angle = math.radians(0.5)
    sol = bpy.data.objects.new("sol", sol_datos)
    bpy.context.scene.collection.objects.link(sol)
    sol.rotation_mode = "QUATERNION"
    sol.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(LUNA_SOL).normalized())
    mundo = bpy.data.worlds.new("cielo")
    bpy.context.scene.world = mundo
    mundo.use_nodes = True
    fondo = mundo.node_tree.nodes["Background"]
    fondo.inputs["Color"].default_value = (*LUNA_CIELO, 1.0)
    fondo.inputs["Strength"].default_value = LUNA_CIELO_FUERZA
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 96
    sc.cycles.use_denoising = True
    sc.render.resolution_x = LUNA_TAM
    sc.render.resolution_y = LUNA_TAM
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    ruta_render = os.path.join(carpeta, "render.png")
    sc.render.filepath = ruta_render
    bpy.ops.render.render(write_still=True)
    return ruta_render


def solo_luna():
    """Regenera solo luna.webp: deja nubes.webp (ya aprobado) intacto."""
    os.makedirs(SALIDA, exist_ok=True)
    ruta_luna = os.path.join(SALIDA, "luna.webp")
    Image.open(renderizar_luna(os.path.join(CACHE, "luna"))).convert("RGB").save(ruta_luna, "WEBP", quality=90, method=6)
    print("luna:", ruta_luna, os.path.getsize(ruta_luna), "bytes")
    return 0


def main():
    if "--solo-luna" in sys.argv:
        return solo_luna()
    os.makedirs(SALIDA, exist_ok=True)
    rgb = banda(descargar())
    c, a = nubes_y_color(rgb)
    # comprobación de costura: el salto entre el primer y el último azimut debe parecerse a un salto vecino
    salto_borde = np.abs(a[:, 0] - a[:, -1]).mean()
    salto_vecino = np.abs(a[:, 1:] - a[:, :-1]).mean()
    assert salto_borde < 3 * salto_vecino + 0.01, "costura en azimut"
    ruta_nubes = os.path.join(SALIDA, "nubes.webp")
    guardar_nubes(c, a, ruta_nubes)
    ruta_luna = os.path.join(SALIDA, "luna.webp")
    Image.open(renderizar_luna(os.path.join(CACHE, "luna"))).convert("RGB").save(ruta_luna, "WEBP", quality=90, method=6)
    print("nubes:", ruta_nubes, os.path.getsize(ruta_nubes), "bytes")
    print("luna:", ruta_luna, os.path.getsize(ruta_luna), "bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
