"""Texturas de los interiores (Coliseo y pirámide) en assets/interiores/*.webp.

Uso: python3 blender_scripts/interiores/texturas.py
Ladrillo, arena, madera y travertino: Poly Haven (CC0). Granito de Asuán y caliza
lisa se generan aquí, sin juntas: las juntas las pone la geometría, sillar a sillar.
"""
import io
import json
import os
import urllib.request

import numpy as np
from PIL import Image

SALIDA = os.path.join(os.path.dirname(__file__), "..", "..", "assets", "interiores")
POLY = {"ladrillo": "castle_brick_07", "arena": "aerial_beach_01", "madera": "wood_planks", "travertino": "sandstone_blocks_08"}
N = 1024


def baja(url):
    pet = urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"})
    with urllib.request.urlopen(pet, timeout=60) as r:
        return r.read()


def guarda(nombre, img, lado=N, q=82):
    img.convert("RGB").resize((lado, lado), Image.LANCZOS).save(os.path.join(SALIDA, nombre + ".webp"), quality=q)


def ruido(rng, exp, lo=1, hi=N):
    """Ruido que casa por los bordes: espectro 1/f^exp entre las frecuencias lo y hi."""
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
    amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1) ** -exp, 0)
    r = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * amp).real
    return (r - r.mean()) / r.std()


def normal(alt, fuerza):
    dx = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * fuerza
    dy = (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * fuerza
    n = np.dstack([-dx, dy, np.ones_like(alt)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))


def rgb(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def granito(rng):
    grano = ruido(rng, 0.4, 24, 150)
    otro = ruido(rng, 0.4, 24, 150)
    fino = ruido(rng, 0.2, 100, 400)
    nube = ruido(rng, 1.6, 1, 12)
    c = np.ones((N, N, 3)) * [0.62, 0.47, 0.42]             # feldespato rosa
    c[grano > 0.55] = [0.66, 0.62, 0.59]                    # cuarzo
    c[otro > 1.05] = [0.19, 0.17, 0.165]                    # biotita
    c *= (1 + 0.10 * fino + 0.07 * nube)[..., None]
    guarda("granito", rgb(c))
    guarda("granito_n", normal(0.5 * fino + 0.8 * nube + 0.25 * grano, 0.10))


def caliza(rng):
    nube, media, fino = ruido(rng, 1.8, 1, 10), ruido(rng, 1.2, 8, 90), ruido(rng, 0.3, 90, 420)
    cincel = np.roll(ruido(rng, 0.8, 6, 200), 0)
    cincel = np.mean([np.roll(cincel, (k, k // 3), (0, 1)) for k in range(26)], axis=0)  # marcas de cincel, en diagonal
    cincel /= cincel.std()
    poro = np.clip(ruido(rng, 0.5, 40, 200) - 2.0, 0, 1)
    c = np.ones((N, N, 3)) * [0.74, 0.65, 0.51]
    c *= (1 + 0.055 * nube + 0.05 * media + 0.04 * fino + 0.03 * cincel)[..., None]
    c *= (1 - 0.6 * poro)[..., None]
    c[..., 2] *= 1 - 0.04 * nube
    guarda("caliza", rgb(c))
    guarda("caliza_n", normal(0.9 * media + 0.5 * fino + 0.9 * cincel - 5 * poro, 0.16))


if __name__ == "__main__":
    os.makedirs(SALIDA, exist_ok=True)
    rng = np.random.default_rng(7)
    granito(rng)
    caliza(rng)
    for nombre, fuente in POLY.items():
        if os.path.exists(os.path.join(SALIDA, nombre + ".webp")):
            continue
        f = json.loads(baja(f"https://api.polyhaven.com/files/{fuente}"))
        guarda(nombre, Image.open(io.BytesIO(baja(f["Diffuse"]["1k"]["jpg"]["url"]))))
        guarda(nombre + "_n", Image.open(io.BytesIO(baja(f["nor_gl"]["1k"]["jpg"]["url"]))))
