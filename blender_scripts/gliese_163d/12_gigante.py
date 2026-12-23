"""gigante.webp: atmósfera del gigante gaseoso del cielo de Gliese 163 d (equirectangular, 2048x1024).

Bandas de color arrastradas por un fluido: chorros este-oeste alternos, remolinos de ruido rotacional y una
gran mancha ovalada. Solo numpy y Pillow. Ejecutar: python 12_gigante.py [salida.webp]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

W, H = 2048, 1024
rng = np.random.default_rng(163)


def ruido(nx, ny):
    """Ruido suave periódico en x con nx por ny celdas, -1..1."""
    g = rng.uniform(-1, 1, (ny + 3, nx))
    x = np.arange(W) / W * nx
    y = np.arange(H) / H * ny
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, (y - yi)[:, None]
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    f = lambda j: g[np.ix_(yi + j, xi % nx)] * (1 - fx) + g[np.ix_(yi + j, (xi + 1) % nx)] * fx
    return f(0) * (1 - fy) + f(1) * fy


def muestra(a, x, y):
    """Lectura bilineal, periódica en x."""
    y = np.clip(y, 0, H - 1.001)
    x = x % W
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = (x - xi)[..., None], (y - yi)[..., None]
    x1 = (xi + 1) % W
    return (a[yi, xi % W] * (1 - fx) + a[yi, x1] * fx) * (1 - fy) + (a[yi + 1, xi % W] * (1 - fx) + a[yi + 1, x1] * fx) * fy


Y, X = np.mgrid[:H, :W].astype(float)
v = Y / H
# paradas de color por latitud (sRGB): crema, ocre, óxido y gris azulado
P = [(0, 128, 134, 142), (.10, 158, 156, 152), (.17, 205, 194, 176), (.23, 172, 140, 108), (.27, 216, 203, 182), (.33, 232, 222, 204),
     (.375, 176, 122, 80), (.405, 205, 160, 116), (.44, 158, 104, 68), (.47, 226, 212, 190), (.53, 240, 232, 216), (.575, 214, 190, 158),
     (.61, 164, 112, 76), (.65, 200, 164, 128), (.69, 178, 146, 118), (.73, 222, 208, 188), (.79, 184, 164, 144), (.85, 200, 192, 180), (.92, 150, 150, 152), (1, 120, 128, 138)]
P = np.array(P, float)
vb = v + .006 * ruido(9, 14) + .003 * ruido(26, 40)
img = np.stack([np.interp(vb, P[:, 0], P[:, k]) for k in (1, 2, 3)], -1)
img *= (1 + .10 * ruido(5, 90) + .07 * ruido(8, 220))[..., None]  # vetas finas

# mancha: óvalo cálido con anillos, en la parte visible (longitud 0,25..0,75)
cx, cy, rx, ry = .565 * W, .665 * H, 105., 50.
e = np.hypot((X - cx) / rx, (Y - cy) / ry)
m = np.clip(1.25 - e, 0, 1)[..., None] ** .6
img = img * (1 - m) + (np.array([190, 128, 92.]) * (1 + .12 * np.cos(e * 15)[..., None])) * m
borde = np.exp(-((e - 1.22) / .12) ** 2)[..., None] * .7
img = img * (1 - borde) + np.array([238, 226, 206.]) * borde

# velocidad: rotacional de una función de corriente (sin divergencia) y giro de la mancha
psi = np.zeros((H, W))
for nx, ny, a in ((12, 20, 30.), (26, 38, 17.), (56, 74, 8.), (120, 140, 3.2)):
    psi += a * ruido(nx, ny)
borde_banda = np.abs(np.gradient(np.interp(v[:, 0], P[:, 0], P[:, 1])))
borde_banda = np.convolve(borde_banda, np.ones(31) / 31, "same")
psi *= (.35 + 1.1 * borde_banda / borde_banda.max())[:, None]  # la turbulencia vive en el borde de las bandas
psi *= np.clip((e - 1.05) / .8, 0, 1)
vy, vx = np.gradient(psi)
U, V = vy, -vx
chorro = 1.1 * np.sin(v * np.pi * 15) * np.clip((e - 1.2) / 1.2, 0, 1)  # rodea la mancha sin rasgarla
giro = .03 * np.clip(1.9 - e, 0, 1)  # radianes por paso, a lo largo de la elipse
U = U + chorro - giro * (Y - cy) * rx / ry
V = V + giro * (X - cx) * ry / rx

for paso in range(70):  # advección semilagrangiana
    img = muestra(img, X - U * 1.0, Y - V * 1.0)
    if paso % 10 == 9:  # color fresco para que las bandas no se laven
        img *= (1 + .035 * ruido(40, 260))[..., None]

out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(3, 90, 0))
ruta = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "blender", "gliese_163d", "gigante.webp")
out.save(ruta, quality=86)
print("OK", ruta, os.path.getsize(ruta) // 1024, "KB")
