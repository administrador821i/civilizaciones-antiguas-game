import sys
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
box = tuple(int(v) for v in sys.argv[3].split(','))
ref = Image.open(SRC).convert('RGB').crop(box).resize((2048, 2048), Image.LANCZOS)
a = np.asarray(ref).astype(np.float32)
mn, mx = a.min(axis=2), a.max(axis=2); mean = a.mean(axis=2)
bg = (mn > 232) | (((mx - mn) < 14) & (mean > 188))
alpha = np.where(bg, 0, 255).astype(np.uint8)
rgba = np.dstack([a.astype(np.uint8), alpha])
Image.fromarray(rgba, 'RGBA').save(OUT + '_color.png')
r, g, b = a[...,0], a[...,1], a[...,2]
strict = len(sys.argv) > 4
glow = (((b > 205) & (g > 195) & (r < 140) & (b - r > 80)) if strict else ((b > 175) & (g > 165) & (r < 200) & (b - r > 35))).astype(np.uint8) * 255
Image.fromarray(glow).save(OUT + '_glow.png')
print('TEX_OK', int((alpha==0).mean()*100), '% fondo', int((glow>0).mean()*100), '% brillo')
