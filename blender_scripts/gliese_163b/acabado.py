"""Acabado de color sobre un render: halo en luces, contraste suave, viñeta leve y grano fino. Uso: acabado.py in.png out.png [sin_halo]
sin_halo: desde la fase 5 el compositor de Blender ya pone el halo."""
import sys
import numpy as np
from PIL import Image, ImageFilter
im = Image.open(sys.argv[1]).convert("RGB"); w, h = im.size
a = np.asarray(im, np.float32) / 255
luces = Image.fromarray((np.clip((a - .72) / .28, 0, 1) * a * 255).astype(np.uint8))
halo = sum(np.asarray(luces.filter(ImageFilter.GaussianBlur(w * s)), np.float32) / 255 for s in (.006, .02, .05)) / 3
if "sin_halo" not in sys.argv[3:]: a = 1 - (1 - a) * (1 - .45 * halo)
a = a + .10 * (a * a * (3 - 2 * a) - a)                       # curva en S suave
l = a.mean(2, keepdims=True); a += (l - a) * .10 * (1 - l)     # menos saturación en sombras, como la lámina
a = a * 1.10
y, x = np.mgrid[0:h, 0:w]; r = np.hypot((x / w - .5) * 2, (y / h - .5) * 2)
a *= (1 - .16 * np.clip((r - .55) / .86, 0, 1) ** 2)[..., None]
a += np.random.default_rng(163).normal(0, .007, (h, w, 1))
Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[2])
