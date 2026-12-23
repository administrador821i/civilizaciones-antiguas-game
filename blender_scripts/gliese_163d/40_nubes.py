"""Nubes fotográficas para el cielo de Gliese 163 d y una luna horneada de 256 px.

Fuente: Poly Haven (CC0) kloofendal_48d_partly_cloudy_puresky, JPG tonemapped 8k.
Cúmulos bien definidos y cerca del horizonte; el resto del cielo es azul limpio.

Salida:
  assets/blender/gliese_163d/nubes.webp  banda 4096x512, azimut 0..360 (cerrada), elevación 0..45 grados, con alfa
  assets/blender/gliese_163d/luna.webp   albedo lunar 256x256 (cráteres y mares), sin alfa

Ejecutar (la caché de la fuente va a ./ph, o a NUBES_CACHE):
  SCR/bl/v/bin/python -I /home/user/civilizaciones-antiguas-game/blender_scripts/gliese_163d/40_nubes.py
Solo usa numpy y PIL: no hace falta Blender.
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


def luna(n=256, semilla=SEMILLA_LUNA):
    """Albedo lunar: mares oscuros por ruido de baja frecuencia y cráteres con borde iluminado y fondo sombreado."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    x = (x + 0.5) / n * 2 - 1
    y = (y + 0.5) / n * 2 - 1
    r = np.sqrt(x * x + y * y)

    def ruido(celdas):  # cuadrícula aleatoria interpolada en suave
        g = rng.random((celdas + 1, celdas + 1)).astype(np.float32)
        gx = (x + 1) / 2 * celdas
        gy = (y + 1) / 2 * celdas
        i = np.clip(np.floor(gx).astype(int), 0, celdas - 1)
        j = np.clip(np.floor(gy).astype(int), 0, celdas - 1)
        fx, fy = smoothstep(0, 1, gx - i), smoothstep(0, 1, gy - j)
        arriba = g[j, i] * (1 - fx) + g[j, i + 1] * fx
        abajo = g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx
        return arriba * (1 - fy) + abajo * fy

    alb = 0.60 + 0.07 * ruido(3) + 0.03 * ruido(9)
    mar = 0.5 * ruido(4) + 0.3 * ruido(8) + 0.2 * ruido(16)
    alb = alb * (1 - 0.55 * smoothstep(0.50, 0.58, mar))            # mares oscuros irregulares
    for _ in range(4):                                                  # mares grandes y redondeados
        cx, cy = rng.uniform(-0.5, 0.5, 2)
        rad = rng.uniform(0.22, 0.34)
        d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / rad
        alb = alb * (1 - 0.45 * (1 - smoothstep(0.7, 1.0, d)))
    # cráteres: radios con distribución tipo potencia, pocos grandes y muchos pequeños
    for _ in range(70):
        cx, cy = rng.uniform(-0.92, 0.92, 2)
        rad = 0.025 + 0.16 * rng.random() ** 3
        d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / rad
        dentro = 1 - smoothstep(0.82, 1.0, d)
        borde = np.exp(-((d - 1.0) / 0.12) ** 2)
        alb = alb + 0.10 * borde - 0.12 * dentro * (1 - borde) * (d < 1.0)
        if rad > 0.11:                                                  # pico central en los grandes
            alb = alb + 0.07 * np.exp(-(d / 0.18) ** 2)
    alb = np.where(r > 1.0, 0.0, np.clip(alb, 0.0, 1.0))
    return (np.dstack([alb, alb, alb]) * 255 + 0.5).astype(np.uint8)


def main():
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
    Image.fromarray(luna(), "RGB").save(ruta_luna, "WEBP", quality=90, method=6)
    print("nubes:", ruta_nubes, os.path.getsize(ruta_nubes), "bytes")
    print("luna:", ruta_luna, os.path.getsize(ruta_luna), "bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
