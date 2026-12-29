"""Empaqueta texturas del trozo: plantas (color+alfa), suelo (color+altura / normal+rugosidad), fachada y nubes.
Uso: python 04_texturas.py carpeta_descargas atlas_hojas.png carpeta_salida
Fuentes: Poly Haven (CC0). Las nubes se extraen de sunflowers_puresky."""
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
PH, ATLAS, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
def save(a, n, q=86): Image.fromarray(a).save(f'{OUT}/{n}.webp', quality=q, method=5, exact=True)
def load(p, s=None, m='RGB'):
    im = Image.open(p).convert(m); return np.array(im.resize((s, s), Image.LANCZOS) if s else im)
def dilate(rgb, al):
    ix = ndimage.distance_transform_edt(al < 128, return_distances=False, return_indices=True); return np.dstack([rgb[ix[0], ix[1]], al])
save(np.array(Image.open(ATLAS)), 'hojas', 88)
for a in ['fern_02', 'weed_plant_02', 'grass_medium_01', 'grass_bermuda_01', 'shrub_sorrel_01', 'anthurium_botany_01', 'dandelion_01']:
    s = 512 if a in ('shrub_sorrel_01', 'dandelion_01', 'grass_bermuda_01') else 1024
    save(dilate(load(f'{PH}/m/{a}/textures/{a}_diff_1k.jpg', s), load(f'{PH}/m/{a}/alpha.png', s, 'L')), a)
for a in ['rock_moss_set_01', 'rock_moss_set_02']:
    save(load(f'{PH}/m/{a}/textures/{a}_diff_1k.jpg'), a); save(load(f'{PH}/m/{a}/textures/{a}_nor_gl_1k.jpg'), a + '_n')
for a, n in (('leafy_grass', 'hierba'), ('forrest_ground_01', 'musgo'), ('ganges_river_pebbles', 'guijarros'), ('rocks_ground_02', 'grava'), ('bark_willow', 'corteza')):
    d, h = load(f'{PH}/t/{a}_diff.jpg', 1024), load(f'{PH}/t/{a}_disp.jpg', 1024, 'L'); nr, r = load(f'{PH}/t/{a}_nor.jpg', 1024), load(f'{PH}/t/{a}_rough.jpg', 1024, 'L')
    h = h.astype('f'); h = ((h - np.percentile(h, 1)) / (np.percentile(h, 99) - np.percentile(h, 1))).clip(0.004, 1) * 255
    save(np.dstack([d, h.astype('u1')]), n, 84); nr[..., 2] = r; save(nr, n + '_n', 88)

# fachada: 8 ventanas de 1,25 x 3 m con interiores cálidos distintos (RGB) y máscara de cristal (A)
R = random.Random(2); W, H = 2048, 512; im = Image.new('RGB', (W, H)); em = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im); e = ImageDraw.Draw(em)
for k in range(8):
    x0 = k * W // 8; x1 = x0 + W // 8; lit = R.random() < .6; b = R.uniform(.55, 1) if lit else R.uniform(.12, .3)
    for y in range(H):
        t = y / H; c = (np.array([150, 118, 82]) * (1.1 - .75 * t) * b + np.array([18, 26, 28])).clip(0, 255).astype(int); d.line([(x0, y), (x1, y)], fill=tuple(c)); e.line([(x0, y), (x1, y)], fill=int((210 * max(0, 1 - 1.5 * t) + 30) * b * lit))
    d.rectangle([x0, 0, x1, 26], fill=(196, 186, 170)); d.rectangle([x0, H - 40, x1, H], fill=(78, 70, 60))
    for _ in range(R.randint(1, 3)):          # mobiliario y plantas a contraluz
        w = R.randint(30, 90); xx = R.randint(x0, x1 - w); hh = R.randint(60, 170); d.rounded_rectangle([xx, H - 40 - hh, xx + w, H - 40], 10, fill=tuple(int(v * b) for v in R.choice([(70, 58, 44), (52, 74, 40), (98, 88, 76), (44, 60, 34)])))
    if R.random() < .45:                        # cortina
        w = R.randint(40, 110); xx = x0 if R.random() < .5 else x1 - w
        for q in range(w): v = 168 + int(26 * math.sin(q * .5)); d.line([(xx + q, 26), (xx + q, H - 40)], fill=(int(v * (.5 + b / 2)), int(v * .95 * (.5 + b / 2)), int(v * .86 * (.5 + b / 2))))
    for q in range(3): d.ellipse([x0 + 40 + q * 80, 32, x0 + 62 + q * 80, 42], fill=(255, 226, 176) if lit else (90, 84, 76)); e.ellipse([x0 + 40 + q * 80, 32, x0 + 62 + q * 80, 42], fill=255 if lit else 0)
im = im.filter(ImageFilter.GaussianBlur(3)); em = em.filter(ImageFilter.GaussianBlur(5)); d = ImageDraw.Draw(im); e = ImageDraw.Draw(em)
for k in range(9): x = k * W // 8; d.rectangle([x - 5, 0, x + 5, H], fill=(206, 204, 198)); e.rectangle([x - 5, 0, x + 5, H], fill=0)
save(np.array(im), 'fachada'); save(np.array(em), 'fachada_e')

# nubes: luminancia (R), blancura del borde/densidad (A). Panorama de 0 a 62 grados de elevación
import bpy
i = bpy.data.images.load(f'{PH}/h/sunflowers_puresky_4k.hdr'); w, h = i.size; a = np.empty(w * h * 4, 'f'); i.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1, :, :3]
a = a[int(h * (90 - 62) / 180):h // 2]; lum = a @ np.array([.3, .5, .2]); rb = a[..., 0] / np.maximum(a[..., 2], 1e-4)
base = ndimage.minimum_filter(ndimage.gaussian_filter(rb, 6), 161); base = ndimage.gaussian_filter(base, 90)
m = ((rb - base) / np.maximum(.88 - base, .12)).clip(0, 1); m = m * m * (3 - 2 * m)
loc = ndimage.gaussian_filter(lum, 120, mode='wrap'); L = lum / np.maximum(loc, 1e-3); L = (L * .52).clip(0, 1) ** .9
full = np.dstack([L, m])
# se descarta la zona del sol original (u .42-.68) y se hace que el resto repita sin costura
i0, n = int(.705 * w), int(.66 * w); ov = 320; idx = (i0 + np.arange(n + ov)) % w; t = full[:, idx]
k = np.linspace(0, 1, ov)[None, :, None]; t[:, :ov] = t[:, :ov] * k + t[:, n:n + ov] * (1 - k); t = t[:, :n]
f = np.linspace(0, 1, t.shape[0])[:, None]; t[..., 1] *= np.clip(f / .16, 0, 1)
t = np.array(Image.fromarray((t[..., 0] * 255).astype('u1')).resize((3072, 768), Image.LANCZOS)), np.array(Image.fromarray((t[..., 1] * 255).astype('u1')).resize((3072, 768), Image.LANCZOS))
save(np.dstack([t[0]] * 3 + [t[1]]), 'nubes', 90)
