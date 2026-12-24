"""Banda de nubes volumétricas de Gliese 163 d (sustituye a la foto de 40_nubes.py).

Cúmulos hechos de esferas con la base plana y el borde comido por ruido 3D, recorridos rayo a rayo con sombra
propia hacia el sol del planeta. La disposición sigue la lámina: banco denso a la izquierda del norte y cúmulos
sueltos bajos a la derecha; el resto del horizonte lleva nubes repartidas.

Salida: assets/blender/gliese_163d/nubes.webp, 4096x512, azimut 0..360 (cerrada), elevación 45..0 grados;
gris = luz de la nube (0 sombra, 1 sol), alfa = opacidad.
Uso: SCR/bl/v/bin/python 42_nubes_volumen.py [salida.webp] [ancho]     (necesita numba)
"""
import math
import os
import sys

import numpy as np
from numba import njit, prange
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, "..", "..", "assets", "blender", "gliese_163d", "nubes.webp")
ANCHO = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
ALTO = ANCHO // 8
GIRO = 0.294                       # el sombreador lee la banda en azimut/2pi + 0.294 (azimut 0 = norte, positivo al este)
SOL = np.array([0.80, 0.52, 0.30]); SOL /= np.linalg.norm(SOL)
rng = np.random.default_rng(163)


def nube(az, dist, base, ancho, alto, n):
    """esferas de un cúmulo: az en grados, resto en km; más altas hacia el centro"""
    a = math.radians(az); c = np.array([math.sin(a) * dist, 0.0, -math.cos(a) * dist]); t = np.array([math.cos(a), 0.0, math.sin(a)]); r = np.array([math.sin(a), 0, -math.cos(a)])
    out = []
    for _ in range(n):
        u = rng.normal() * 0.42; u = max(-1, min(1, u)); cima = (1 - abs(u) ** 1.5) * alto
        h = rng.random() ** 1.3 * cima; R = alto * rng.uniform(0.17, 0.33) * (1.15 - 0.55 * h / alto)
        p = c + t * u * ancho / 2 + r * rng.normal() * ancho * 0.10
        out.append((p[0], base + h + R * 0.35, p[2], R, base))
    return out


ESF = []
# banco de la izquierda, de tres filas en profundidad; el horizonte de la lámina queda claro entre las nubes y el mar
for az, d, b, w, h, n in [(-31, 15, .85, 6.0, 1.7, 60), (-24, 17, .80, 6.5, 1.5, 60), (-37, 13, .9, 5.0, 1.9, 60), (-17, 20, .75, 6.0, 1.15, 46), (-44, 14, .9, 6.0, 1.7, 56), (-10, 25, .7, 5.0, .85, 34),
                          (-29, 11, 1.55, 3.0, .7, 24), (-52, 15, .8, 6.0, 1.6, 50), (-62, 17, .8, 6.0, 1.4, 44),
                          # derecha: cúmulo mayor, otro cortado por el borde y pequeños a lo lejos
                          (16, 21, .70, 4.6, 1.45, 46), (20.5, 23, .65, 5.0, 1.15, 40), (28, 18, .75, 5.0, 1.35, 46), (33, 17, .75, 5.0, 1.5, 48), (5, 28, .6, 3.6, .85, 26), (9.5, 30, .6, 4.0, .7, 24), (41, 18, .8, 6.0, 1.4, 44), (24, 27, .6, 6.0, .7, 26)]:
    ESF += nube(az, d, b, w, h, n)
az = 58.0
while az < 285:
    ESF += nube(az, rng.uniform(13, 26), rng.uniform(.65, 1.0), rng.uniform(3.5, 7), rng.uniform(.7, 1.8), 40); az += rng.uniform(7, 17)
ESF = np.array(ESF)


@njit(cache=False)
def h3(i, j, k):
    n = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791); n = (n ^ (n >> 13)) * 1274126177 & 0x7fffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


@njit
def ru(x, y, z):
    i, j, k = math.floor(x), math.floor(y), math.floor(z); f, g, h = x - i, y - j, z - k
    f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h); s = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                s += h3(int(i) + a, int(j) + b, int(k) + c) * (f if a else 1 - f) * (g if b else 1 - g) * (h if c else 1 - h)
    return s


@njit
def burbuja(x, y, z):
    """ruido doblado: lóbulos redondos de coliflor (1 en el centro del lóbulo)"""
    a, w, s = 0.0, 0.5, 0.0
    for _ in range(6):
        a += w * (1 - abs(2 * ru(x, y, z) - 1)); s += w; w *= .56; x = x * 2.07 + 7.1; y = y * 2.07 + 3.3; z = z * 2.07 + 1.7
    return a / s


@njit
def densidad(x, y, z, E, idx, n):
    m = -9.0
    for q in range(n):
        e = E[idx[q]]; dx, dy, dz = x - e[0], y - e[1], z - e[2]; d = 1 - math.sqrt(dx * dx + dy * dy + dz * dz) / e[3]
        if d > -.8 and y > e[4] - .08:
            d += min(0.0, (y - e[4]) * 2.0 + .8 * (ru(x * 1.3, 0.0, z * 1.3) - .5))              # base plana
            m = max(m, d) if m < -1 else m + max(0.0, d - m) + .10 * max(0.0, .5 - abs(d - m)) ** 2
    if m < -.8: return 0.0
    wx, wz = .22 * (ru(x * 2.3, y * 2.3, z * 2.3) - .5), .22 * (ru(x * 2.3 + 9, y * 2.3, z * 2.3) - .5)   # deshace las esferas
    v = .75 * m + 1.75 * (burbuja((x + wx) * 1.9, y * 2.1, (z + wz) * 1.9) - .60)
    return max(0.0, min(1.0, v * 1.5))


@njit(parallel=True)
def pintar(W, H, E, S, giro):
    out = np.zeros((H, W, 2), np.float32); N = E.shape[0]
    for px in prange(W):
        a = (px + .5) / W - giro; a = (a - math.floor(a)) * 2 * math.pi
        if a > math.pi: a -= 2 * math.pi
        dx, dz = math.sin(a), -math.cos(a); idx = np.zeros(N, np.int64); n = 0; t0, t1 = 1e9, 0.0
        for q in range(N):       # esferas que toca el plano vertical de esta columna
            al = E[q, 0] * dx + E[q, 2] * dz; pe = abs(E[q, 0] * dz - E[q, 2] * dx); R = E[q, 3] * 1.9
            if al > 0 and pe < R + 1.2: idx[n] = q; n += 1
            if al > 0 and pe < R: t0 = min(t0, al - R); t1 = max(t1, al + R)
        if t1 <= 0: continue
        for py in range(H):
            el = (1 - (py + .5) / H) * math.pi / 4; ta = math.tan(el)
            if t1 * ta < .45 or t0 * ta > 3.6: continue
            T, L, paso, t = 1.0, 0.0, .085, t0 + .085 * h3(px, py, 5)
            while t < t1 and T > .015:
                y = t * ta
                if y < .5 or y > 3.8: t += paso; continue
                x, z = dx * t, dz * t; d = densidad(x, y, z, E, idx, n)
                if d <= 0: t += paso; continue
                o = 0.0; s = .05
                for k in range(6): o += densidad(x + S[0] * s, y + S[1] * s, z + S[2] * s, E, idx, n) * s * .62; s *= 1.6
                sol = .72 * math.exp(-o * 4.6) + .28 * math.exp(-o * 1.0)        # dispersión simple más un término blando
                amb = .20 + .30 * max(0.0, min(1.0, (y - .7) / 1.4))
                da = 1 - math.exp(-d * paso * 9.0); L += T * da * min(1.0, amb + .74 * sol); T *= 1 - da; t += paso
            out[py, px, 0] = L / max(1 - T, 1e-4); out[py, px, 1] = 1 - T
    return out


R = pintar(ANCHO, ALTO, ESF, SOL, GIRO)
lum, alfa = R[..., 0], R[..., 1]
# el color de los píxeles vacíos se toma de la nube más cercana en la fila: sin él, el filtrado deja un cerco oscuro
lleno = np.where(alfa > .05, lum, np.nan); med = np.nanmean(lleno)
lum = np.where(alfa > .02, lum, med)
im = np.dstack([lum] * 3 + [alfa]); im = Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8), "RGBA")
im.save(SALIDA, "WEBP", quality=82, method=6, alpha_quality=90, exact=True)
print("nubes", SALIDA, os.path.getsize(SALIDA) // 1024, "KB, esferas", len(ESF), "cobertura", round(float((alfa > .5).mean()), 3))
