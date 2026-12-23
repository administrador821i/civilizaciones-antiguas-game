"""Textura del gigante gaseoso de Gliese 163 d (cielo): bandas finas crema, gris y ocre claro, turbulencia entre bandas
y una mancha ovalada. Equirectangular 1024x512, eje polar en +Y de la textura; el shader la proyecta sobre el disco.
Uso: python 12_gigante.py [salida.webp]   (por defecto assets/blender/gliese_163d/gigante.webp)
Solo numpy y Pillow: no hace falta Blender."""
import os, sys
import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'assets', 'blender', 'gliese_163d', 'gigante.webp')
W, H = 1024, 512

def ruido(fx, fy, semilla):
    """Ruido de valor bilineal con suavizado; periódico en X (longitud) para que no haya costura."""
    g = np.random.default_rng(semilla).random((fy, fx))
    y = np.linspace(0, fy, H, endpoint=False); x = np.linspace(0, fx, W, endpoint=False)
    y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int); ty = y - y0; tx = x - x0
    sy = ty * ty * (3 - 2 * ty); sx = tx * tx * (3 - 2 * tx)
    y1 = (y0 + 1) % fy; x1 = (x0 + 1) % fx
    top = g[y0][:, x0] * (1 - sx) + g[y0][:, x1] * sx
    bot = g[y1][:, x0] * (1 - sx) + g[y1][:, x1] * sx
    return top * (1 - sy)[:, None] + bot * sy[:, None]

def fbm(fx, fy, semilla, n=3):
    a, w, tot = 0.0, 0.5, 0.0
    for i in range(n):
        a = a + w * ruido(fx * 2 ** i, fy * 2 ** i, semilla + i)
        tot += w; w *= 0.5
    return a / tot

def main():
    fila = (np.arange(H) + 0.5) / H
    col = (np.arange(W) + 0.5) / W
    lat = (0.5 - fila)[:, None] * np.pi               # -pi/2 (polo sur) .. pi/2 (polo norte)
    lon = (col * 2 * np.pi)[None, :]
    L = np.broadcast_to(lat / (np.pi / 2), (H, W))     # -1..1 a lo largo de la latitud

    # turbulencia: desplaza la latitud de cada banda con ruido de baja y media frecuencia
    alabeo = (fbm(6, 18, 11) - 0.5) * 0.10 + (fbm(14, 60, 23) - 0.5) * 0.025
    Lw = L + alabeo

    # bandas: mezcla de senos con frecuencias distintas y bandas finas moduladas por ruido
    base = 0.50 * np.sin(Lw * 9.0 + 0.3) + 0.30 * np.sin(Lw * 23.0 + 1.1) + 0.18 * np.sin(Lw * 47.0 + 2.0)
    fina = np.sin(Lw * 118.0 + 4.0 * fbm(10, 40, 37)) * 0.5 + 0.5
    banda = np.clip(0.5 + 0.5 * base, 0, 1) * 0.7 + fina * 0.3

    # paleta: crema, gris y ocre claro; contraste bajo
    crema = np.array([0.90, 0.85, 0.74]); ocre = np.array([0.78, 0.67, 0.50]); gris = np.array([0.66, 0.64, 0.60])
    t1 = np.clip((banda - 0.35) / 0.4, 0, 1)[..., None]
    t2 = np.clip(0.5 + 0.5 * np.sin(Lw * 31.0 + 2.2) * (fbm(8, 30, 51)), 0, 1)[..., None]
    img = crema * (1 - t1) + ocre * t1
    img = img * (1 - 0.35 * t2) + gris * 0.35 * t2

    # remolinos entre bandas: textura de lavado a lo largo de la longitud
    remolino = fbm(40, 60, 71) - 0.5
    img = img * (1 + 0.10 * remolino[..., None])

    # mancha ovalada, hacia el hemisferio sur, con anillos concéntricos suaves
    lon0, lat0 = 2 * np.pi * 0.18, -0.30
    dl = np.angle(np.exp(1j * (lon - lon0)))
    r = np.sqrt((dl * np.cos(lat) / 0.42) ** 2 + ((lat - lat0 * np.pi / 2) / 0.17) ** 2)
    m = np.clip(1 - (r - 0.75) / 0.35, 0, 1)
    anillos = 0.5 + 0.5 * np.sin(r * 16.0)
    marron = np.array([0.66, 0.46, 0.32]) * (0.9 + 0.1 * anillos[..., None])
    img = img * (1 - 0.8 * m[..., None]) + marron * 0.8 * m[..., None]

    img = np.clip(img, 0, 1)
    Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGB').save(SALIDA, 'WEBP', quality=86, method=6)
    print('escrito', SALIDA, os.path.getsize(SALIDA), 'bytes')

if __name__ == '__main__':
    main()
