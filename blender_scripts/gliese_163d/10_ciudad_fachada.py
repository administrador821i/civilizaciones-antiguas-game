"""Textura de fachada de cristal para torres y bloques de Gliese 163 d (mosaico 1024, 1 repetición = 6 m).
Rejilla fina: 6 columnas x 8 hiladas de paños de cristal azul grisáceo con reflejo, montantes blancos finos
y una variación leve de color por paño. Solo ~5 % de los paños van encendidos, en luz cálida tenue (es de día).
Salidas en assets/blender/gliese_163d/: fachada.webp (color; alfa = altura), fachada_n.webp (normal OpenGL en RGB,
rugosidad en B), fachada_e.webp (emisión).
Uso: python3 10_ciudad_fachada.py [carpeta_salida]   (requiere numpy y PIL del sistema)"""
import os, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'blender', 'gliese_163d')
N = 1024; COLUMNAS = 6; HILADAS = 8; ENCENDIDOS = .05
rng = np.random.default_rng(7)

col = np.zeros((N, N, 3), np.float32); alt = np.full((N, N), .2, np.float32)
rough = np.full((N, N), .14, np.float32); emi = np.zeros((N, N, 3), np.float32)
xs = np.linspace(0, N, COLUMNAS + 1).astype(int); ys = np.linspace(0, N, HILADAS + 1).astype(int)
MONTANTE = 7; TRAVESANO = 6
for h in range(HILADAS):
    y0, y1 = ys[h], ys[h + 1]
    for c in range(COLUMNAS):
        x0, x1 = xs[c], xs[c + 1]
        var = rng.uniform(-5, 5)                        # variación por panel
        g = np.linspace(0, 1, y1 - y0)[:, None]
        # cristal azul grisáceo: más claro arriba (reflejo del cielo) y más oscuro abajo; sin verde
        arriba = np.array([146, 166, 184], np.float32) + var; abajo = np.array([98, 118, 138], np.float32) + var
        col[y0:y1, x0:x1] = (arriba * (1 - g) + abajo * g)[:, None, :]
        # reflejo diagonal: banda más clara en el tercio izquierdo de cada paño
        an = x1 - x0
        col[y0:y1, x0 + an // 5:x0 + an // 3] += 14
        rough[y0:y1, x0:x1] = .12
        alt[y0:y1, x0:x1] = .2
        if rng.random() < ENCENDIDOS:
            emi[y0 + 8:y1 - 8, x0 + 8:x1 - 8] = np.array([255, 198, 134], np.float32) * .42    # luz cálida tenue, sin rosa
# montantes verticales blancos (línea fina) y travesaños horizontales algo más claros
for c in range(COLUMNAS + 1):
    x = min(xs[c], N - 1)
    col[:, max(0, x - MONTANTE // 2):x + MONTANTE // 2 + 1] = (238, 242, 246)
    alt[:, max(0, x - MONTANTE // 2):x + MONTANTE // 2 + 1] = .95
    rough[:, max(0, x - MONTANTE // 2):x + MONTANTE // 2 + 1] = .45
for h in range(HILADAS + 1):
    y = min(ys[h], N - 1)
    col[max(0, y - TRAVESANO // 2):y + TRAVESANO // 2 + 1, :] = (226, 232, 238)
    alt[max(0, y - TRAVESANO // 2):y + TRAVESANO // 2 + 1, :] = .9
    rough[max(0, y - TRAVESANO // 2):y + TRAVESANO // 2 + 1, :] = .45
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
