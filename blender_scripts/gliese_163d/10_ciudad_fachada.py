"""Textura de fachada de cristal para torres y bloques de Gliese 163 d (mosaico 1024, 14.4 m x 14.4 m).
4 plantas x 12 vanos: cristal azul acero con degradado leve por vano, parteluces blancos finos, antepecho
blanco entre plantas y ~30 % de vanos encendidos en cálido (solo en el mapa de emisión).
Salidas en assets/blender/gliese_163d/: fachada.webp (color; alfa = altura), fachada_n.webp (normal OpenGL en RGB,
rugosidad en B), fachada_e.webp (emisión).
Uso: python3 10_ciudad_fachada.py [carpeta_salida]   (requiere numpy y PIL del sistema)"""
import os, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'blender', 'gliese_163d')
N = 1024; PLANTAS = 4; VANOS = 12
rng = np.random.default_rng(7)

col = np.zeros((N, N, 3), np.float32); alt = np.full((N, N), .3, np.float32)
rough = np.full((N, N), .15, np.float32); emi = np.zeros((N, N, 3), np.float32)
xs = np.linspace(0, N, VANOS + 1).astype(int); ys = np.linspace(0, N, PLANTAS + 1).astype(int)
for p in range(PLANTAS):
    y0, y1 = ys[p], ys[p + 1]
    for v in range(VANOS):
        x0, x1 = xs[v], xs[v + 1]
        var = rng.uniform(-7, 7)
        g = np.linspace(0, 1, y1 - y0)[:, None]
        top = np.array([38, 66, 92], np.float32) + var; bot = np.array([72, 102, 126], np.float32) + var
        col[y0:y1, x0:x1] = (top * (1 - g) + bot * g)[:, None, :]
        # reflejo diagonal leve por vano
        dg = np.linspace(0, 1, x1 - x0)[None, :]
        col[y0:y1, x0:x1] += (dg * 10)[..., None]
        emi_on = rng.random() < .30
        if emi_on:
            calido = np.array([255, 178, 96], np.float32) * rng.uniform(.55, 1.0)
            emi[y0 + 14:y1 - 16, x0 + 5:x1 - 5] = calido
            col[y0 + 14:y1 - 16, x0 + 5:x1 - 5] *= .55
    # antepecho blanco en la base de cada planta y parteluces verticales finos
    col[y0:y0 + 14, :] = (235, 239, 243); alt[y0:y0 + 14, :] = .75; rough[y0:y0 + 14, :] = .6
    for v in range(VANOS):
        x = xs[v]
        col[y0:y1, max(0, x - 2):x + 2] = (240, 244, 248); alt[y0:y1, max(0, x - 2):x + 2] = .95; rough[y0:y1, max(0, x - 2):x + 2] = .4
    # línea de forjado (canto) arriba de cada planta
    col[y0:y0 + 4, :] = (226, 232, 238); alt[y0:y0 + 4, :] = .9
# el mosaico tiene que cerrar: las juntas de los bordes coinciden con la misma línea
emi = np.clip(emi, 0, 255)

def guardar_rgba(arr, ruta, alfa=None):
    a = np.clip(arr, 0, 255).astype(np.uint8)
    if alfa is None: img = Image.fromarray(a, 'RGB')
    else: img = Image.fromarray(np.dstack([a, np.clip(alfa * 255, 0, 255).astype(np.uint8)]), 'RGBA')
    img.save(ruta, 'WEBP', quality=92, method=6)

# normal a partir de la altura (convención OpenGL: +Y arriba), rugosidad en B
gy, gx = np.gradient(alt)
k = 6.0
nx = -gx * k; ny = gy * k; nz = np.ones_like(alt)
ln = np.sqrt(nx * nx + ny * ny + nz * nz); nx /= ln; ny /= ln; nz /= ln
normal = np.dstack([(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, rough * 255])

os.makedirs(OUT, exist_ok=True)
guardar_rgba(col, os.path.join(OUT, 'fachada.webp'), alt)
guardar_rgba(normal, os.path.join(OUT, 'fachada_n.webp'))
guardar_rgba(emi, os.path.join(OUT, 'fachada_e.webp'))
print('fachada escrita en', os.path.abspath(OUT))
