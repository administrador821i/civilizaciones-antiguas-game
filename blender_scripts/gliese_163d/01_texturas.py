"""Texturas del mundo frío (Gliese 163 d): nieve, roca, hielo, corteza, panel, hormigón, metal y metal_osc.
Uso: python 01_texturas.py carpeta_trabajo carpeta_salida
Fuentes: Poly Haven (CC0, descarga con curl) y hielo procedural periódico (ruido FFT + Worley en toro).
Salida por material: <nombre>.webp (RGB color, ALFA = altura 0..1) y <nombre>_n.webp (R,G = normal OpenGL, B = rugosidad).
1024 px, mosaico perfecto (todas las fuentes son repetibles)."""
import sys, os, json, subprocess
import numpy as np
from PIL import Image

WORK, OUT = sys.argv[1], sys.argv[2]
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
N = 1024

def ph_mapa(asset, clave):
    """Descarga (si falta) el mapa `clave` de Poly Haven a 1k y devuelve su ruta local."""
    info = json.loads(subprocess.run(['curl', '-s', '-f', '-m', '60', f'https://api.polyhaven.com/files/{asset}'], capture_output=True, check=True).stdout)
    d = info[clave]['1k']; fmt = 'jpg' if 'jpg' in d else 'png'
    ruta = os.path.join(WORK, f'{asset}_{clave}.{fmt}')
    if not os.path.exists(ruta): subprocess.run(['curl', '-s', '-f', '-m', '200', '-o', ruta, d[fmt]['url']], check=True)
    return ruta

def cargar(ruta, gris=False):
    im = Image.open(ruta).convert('L' if gris else 'RGB')
    if im.size != (N, N): im = im.resize((N, N), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.

def mapas(asset):
    """Devuelve (color, altura, normal_xy, rugosidad) de un activo Poly Haven (ARM: AO=R, Rough=G)."""
    info = json.loads(subprocess.run(['curl', '-s', '-f', '-m', '60', f'https://api.polyhaven.com/files/{asset}'], capture_output=True, check=True).stdout)
    col = cargar(ph_mapa(asset, 'Diffuse'))
    nor = cargar(ph_mapa(asset, 'nor_gl'))
    clave_h = 'Displacement' if 'Displacement' in info else 'Bump'
    h = cargar(ph_mapa(asset, clave_h), True)
    if 'arm' in info: rug = cargar(ph_mapa(asset, 'arm'))[..., 1]
    else: rug = cargar(ph_mapa(asset, 'Rough'), True)
    lo, hi = np.percentile(h, 1), np.percentile(h, 99)
    h = ((h - lo) / max(hi - lo, 1e-4)).clip(0, 1)
    return col, h, nor[..., :2], rug

def ruido(corte, semilla):
    """Ruido gaussiano filtrado en frecuencia: periódico por construcción (sin costuras)."""
    r = np.random.default_rng(semilla).standard_normal((N, N))
    k = np.fft.fftfreq(N) * N
    K2 = k[None, :] ** 2 + k[:, None] ** 2
    o = np.real(np.fft.ifft2(np.fft.fft2(r) * np.exp(-K2 / (2 * corte * corte))))
    return (o - o.mean()) / (o.std() + 1e-6)

def fbm(corte, semilla, octavas=3):
    s, amp, tot = 0, 1.0, 0
    for i in range(octavas):
        s = s + amp * ruido(corte * 2 ** i, semilla + i); tot += amp; amp *= 0.5
    return s / tot

def worley(n_puntos, semilla):
    """Distancia al punto más cercano con toro (copias 3x3 del punto): burbujas periódicas."""
    p = np.random.default_rng(semilla).random((n_puntos, 2))
    y, x = (np.indices((N, N)) + .5) / N
    d = np.full((N, N), 9.0, np.float32)
    for px, py in p:
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                dd = np.hypot(x - (px + ox), y - (py + oy)); d = np.minimum(d, dd)
    return d

def normal_de_altura(h, fuerza):
    """Normal OpenGL (R,G) desde altura por diferencias periódicas (np.roll)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * N * fuerza
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * N * fuerza
    gy = -gy   # fila 0 arriba: 'arriba' = +Y en convención OpenGL
    n = np.dstack([-gx, -gy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n[..., :2]

def guardar(nombre, col, h, nxy, rug):
    rgba = np.dstack([col.clip(0, 1), h.clip(0, 1)])
    Image.fromarray((rgba * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/{nombre}.webp', quality=88, method=6, exact=True)
    if nxy.min() < 0: nxy = nxy * .5 + .5   # los mapas de Poly Haven ya vienen en 0..1: codificarlos otra vez inclinaba todas las normales 32 grados
    rgb = np.dstack([nxy, rug.clip(0, 1)])
    Image.fromarray((rgb * 255 + .5).astype(np.uint8), 'RGB').save(f'{OUT}/{nombre}_n.webp', quality=90, method=6)
    print(f'{nombre}: media color {col.mean(axis=(0, 1)).round(3)}, rugosidad media {rug.mean():.2f}')

# ---- nieve: snow_field_aerial, aclarada a blanco limpio con ondas de viento
c, h, nx, r = mapas('snow_field_aerial')
c = 1 - (1 - c) * 0.30; c = c * np.array([0.97, 0.99, 1.0]); c = c.clip(0, 1)
guardar('nieve', c, h, nx, r * .6 + .2)

# ---- roca: rock_face_03 oscurecida a gris azulado
c, h, nx, r = mapas('rock_face_03')
lum = c.mean(-1, keepdims=True); c = (c * .7 + lum * .3) * np.array([0.50, 0.56, 0.66])
guardar('roca', c.clip(0, 1), h, nx, r)

# ---- corteza: bark_brown_02 tal cual, algo más fría
c, h, nx, r = mapas('bark_brown_02')
guardar('corteza', (c * np.array([0.96, 0.98, 1.0])).clip(0, 1), h, nx, r)

# ---- panel: concrete_panels blanco composite con juntas
c, h, nx, r = mapas('concrete_panels')
c = 1 - (1 - c) * .25
j = np.zeros((N, N), np.float32); t = 4
for k in range(0, N, N // 4):
    j[k:k + t, :] = 1; j[:, k:k + t] = 1
c = c * (1 - .35 * j[..., None]) * np.array([0.97, 0.98, 1.0])
h = h * (1 - .5 * j)
guardar('panel', c.clip(0, 1), h, nx, np.maximum(r * .6 + .15, j * .4))

# ---- hormigón: concrete_wall_001 gris frío
c, h, nx, r = mapas('concrete_wall_001')
c = c * np.array([0.92, 0.96, 1.0]) * 0.95
guardar('hormigon', c.clip(0, 1), h, nx, r)

# ---- metal: metal_plate tal cual
c, h, nx, r = mapas('metal_plate')
guardar('metal', c, h, nx, r)

# ---- metal_osc: blue_metal_plate hacia azul marino
c, h, nx, r = mapas('blue_metal_plate')
c = c * np.array([0.42, 0.52, 0.72])
guardar('metal_osc', c.clip(0, 1), h, nx, r)

# ---- hielo glaciar procedural, celeste -> azul, con vetas, grietas y burbujas (periódico)
fb = fbm(3, 11, 4)
t = np.clip(.5 + .28 * fb, 0, 1)[..., None]
celeste = np.array([.74, .89, .97]); azul = np.array([.30, .54, .76])
c = azul * (1 - t) + celeste * t
vet = np.clip((1 - np.abs(ruido(5, 21)) - .93) * 5, 0, 1)                    # vetas claras finas
grieta = np.clip((.030 - np.abs(ruido(9, 33))) * 40, 0, 1) * np.clip(.2 + .9 * ruido(14, 77), 0, 1)   # grietas oscuras, solo en zonas
d = worley(420, 45); burbuja = np.clip((.011 - d) / .004, 0, 1)              # burbujas
c = c * (1 - .6 * grieta[..., None]) + np.array([.04, .62, .70]) * (.55 * grieta[..., None]) + np.array([.92, .97, 1.0]) * (.22 * vet[..., None])
c = c * (1 - .15 * burbuja[..., None]) + np.array([.80, .93, 1.0]) * (.18 * burbuja[..., None])
c = c * np.array([.98, 1.0, 1.0])
h = .5 + .06 * fb - .25 * grieta + .12 * np.sqrt(np.clip(1 - (d / .011) ** 2, 0, 1)) * burbuja
h = ((h - h.min()) / (h.max() - h.min())).astype(np.float32)
rug = .10 + .05 * np.clip(.5 + .5 * ruido(4, 57), 0, 1) + .25 * grieta
guardar('hielo', c.clip(0, 1), h, normal_de_altura(h, 1.2), rug)
