"""Genera assets/texturas/ (color, relieve y rugosidad de la Tierra real) desde imágenes de la NASA.

Uso: python blender/texturas_tierra.py CARPETA
CARPETA contiene earth-blue-marble.jpg, earth-topology.png y earth-water.png
(npm pack three-globe -> package/example/img).
"""
import shutil
import sys

import numpy as np
from PIL import Image

origen, salida = sys.argv[1], "assets/texturas"
shutil.copyfile(f"{origen}/earth-blue-marble.jpg", f"{salida}/tierra_color.jpg")

# Relieve: gradiente de la topografía. La longitud da la vuelta en ±180°; la latitud no.
h = np.asarray(Image.open(f"{origen}/earth-topology.png").convert("L"), dtype=np.float32) / 255.0
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
dy = np.gradient(h, axis=0)
n = np.dstack([-dx * 14, dy * 14, np.ones_like(h)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(f"{salida}/tierra_normal.webp", quality=90)

# Rugosidad (canal G): océano pulido, tierra mate.
agua = Image.open(f"{origen}/earth-water.png").convert("L").resize((2048, 1024), Image.LANCZOS)
a = np.asarray(agua, dtype=np.float32) / 255.0
r = ((0.95 * (1 - a) + 0.38 * a) * 255).astype(np.uint8)
Image.fromarray(np.dstack([r, r, r])).save(f"{salida}/tierra_rugosidad.webp", quality=85)
