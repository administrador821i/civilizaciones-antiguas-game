"""Efectos volumétricos en bucle para el juego: densidad OpenVDB horneada en Cycles a un atlas de celdas.
Uso: python generar.py <efecto> <carpeta_salida> [muestras]   (efectos: ver EFECTOS)
Efecto 'bruma': bruma de agua al pie de una cascada, 32 fotogramas en bucle perfecto, vista de frente."""
import bpy, sys, os, math, tempfile, glob, time
import numpy as np
from PIL import Image
from mathutils import Vector
sys.path[:0] = glob.glob(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(bpy.__file__)))), 'python/lib/python*/site-packages'))
import openvdb as vdb  # viene dentro de Blender

def paso(a, b, x):  # 0 en a, 1 en b, transición suave (smoothstep; también vale con b < a)
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def valor(g, c):  # ruido de valor periódico: la celosía g da la vuelta con módulo; c = coordenadas en celdas
    P = g.shape; i = [np.floor(x) for x in c]; s = [paso(0, 1, x - k) for x, k in zip(c, i)]; plano = g.ravel(); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for z in (0, 1):
                ix, iy, iz = [(k + d).astype(np.int64) % n for k, d, n in zip(i, (a, b, z), P)]
                w = (s[0] if a else 1 - s[0]) * (s[1] if b else 1 - s[1]) * (s[2] if z else 1 - s[2])
                o = o + plano[(ix * P[1] + iy) * P[2] + iz] * w
    return o

# Octavas del FBM: (celdas en X, Y, Z; periodo de la celosía en Z; periodos enteros por bucle; amplitud).
# Cada octava sube en Z n*pz celdas en el bucle, así el fotograma 32 coincide con el 0.
# Peso bajo en las octavas graves (0 y 1): que no quede una masa única, sino muchos penachos medianos.
OCTAVAS = [(3, 2, 3, 3, 1, .5), (6, 4, 6, 6, 1, .3), (12, 8, 12, 6, 2, .6), (24, 12, 24, 8, 2, .45), (48, 24, 40, 8, 2, .35)]
# Deformación de dominio periódica, en tres niveles: (celdas x, y, z; periodo Z; periodos por bucle), amplitud en fracción de caja.
DEFORMA = [((2, 2, 2, 2, 1), .16), ((4, 4, 4, 4, 2), .10), ((6, 6, 6, 6, 3), .05)]
RG = np.random.default_rng(20260)  # semilla fija: el efecto sale igual en cada ejecución
LAT_OCT = [RG.random((fx, fy, pz)) for fx, fy, fz, pz, n, a in OCTAVAS]
LAT_DEF = [[RG.random((fx, fy, pz)) for _ in range(3)] for (fx, fy, fz, pz, n), a in DEFORMA]
LAT_BASE = RG.random((6, 2, 2))  # altura de la base modulada en X; periodo 2 en la fase
LAT_ANCHO = [RG.random((6, 2, 2)), RG.random((6, 2, 2))]  # ancho de cada lateral por altura; periodo 2 en la fase

def densidad_bruma(fase, rejilla):  # fase en [0, 1); la caja es X -1..1, Y -.5..5, Z 0..1.5
    NX, NY, NZ = rejilla
    u, v, w = np.broadcast_arrays((np.arange(NX) + .5)[:, None, None] / NX, (np.arange(NY) + .5)[None, :, None] / NY, (np.arange(NZ) + .5)[None, None, :] / NZ)
    dx = dy = dz = 0
    for ((fx, fy, fz, pz, n), a), (lx, ly, lz) in zip(DEFORMA, LAT_DEF):
        c = (u * fx, v * fy, w * fz - fase * n * pz)
        dx = dx + a * (2 * valor(lx, c) - 1); dy = dy + a * (2 * valor(ly, c) - 1); dz = dz + a * (2 * valor(lz, c) - 1)
    F = 0; S = 0
    for (fx, fy, fz, pz, n, a), L in zip(OCTAVAS, LAT_OCT):
        F = F + a * valor(L, ((u + dx) * fx, (v + dy) * fy, (w + dz) * fz - fase * n * pz)); S += a
    Fn = np.clip((F / S - .30) / .40, 0, 1)  # FBM normalizado, aprox 0..1; el umbral de este ruido pone el borde
    X, Y, h = 2 * u - 1, v - .5, w
    ancho = [.34 * (1 + .25 * (2 * valor(L, (h * 6, v * 2, np.full(u.shape, 2 * fase))) - 1)) for L in LAT_ANCHO]  # cada lateral irregular
    gx = np.exp(-(X / np.where(X < 0, ancho[0], ancho[1])) ** 2)  # campana en X, sin paredes
    hz = np.where(h < .18, 1.0, np.exp(-(h - .18) / .16))  # máximo al 15-20 % de la altura, caída exponencial hacia arriba
    thr = .20 + .32 * h  # más arriba solo sobreviven los penachos más densos: se deshacen
    pres = paso(thr, thr + .30, Fn)
    dm = np.exp(-(Y / .24) ** 2)  # grosor de la bruma en profundidad
    nb = valor(LAT_BASE, (u * 6, v * 2, np.full(u.shape, 2 * fase)))  # altura de la base modulada por ruido en X
    fb = paso(0, .15 * (.5 + .6 * nb), h) ** 2  # base: desvanece en el 15 % inferior, altura variable
    env = paso(.88, .78, np.abs(X)) * paso(.94, .78, h)  # cero antes de los bordes laterales y superior (6 %)
    return (pres * gx * hz * dm * fb * env).astype('f')

EFECTOS = {
    'bruma': {'densidad': densidad_bruma, 'celda': (256, 192), 'columnas': 8, 'filas': 4, 'rejilla': (112, 56, 84),
              'densidad_material': 20.0, 'muestras': 64, 'energia': 3.0},
}

def alto_caja(celda):  # altura del cartel en unidades de ancho 2: 2*alto/ancho (4:3 -> 1.5)
    return 2 * celda[1] / celda[0]

def escribir_vdb(dens, rejilla, ruta, celda):
    NX, NY, NZ = rejilla; H = alto_caja(celda); vx, vy, vz = 2 / NX, 1 / NY, H / NZ
    g = vdb.FloatGrid(); g.copyFromArray(dens); g.name = 'density'; g.gridClass = vdb.GridClass.FOG_VOLUME
    g.transform = vdb.createLinearTransform([[vx, 0, 0, 0], [0, vy, 0, 0], [0, 0, vz, 0], [-1 + vx / 2, -.5 + vy / 2, vz / 2, 1]])
    vdb.write(ruta, g)

def preparar(E, muestras, nombre):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = muestras; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.volume_bounces = 4; c.max_bounces = 6; c.volume_step_rate = 1.0
    sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = E['celda']; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
    im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '32'; im.color_mode = 'RGBA'; im.exr_codec = 'ZIP'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = 2.0; cam.location = (0, -5, alto_caja(E['celda']) / 2); cam.rotation_euler = (math.radians(90), 0, 0)
    m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); s = nt.nodes.new('ShaderNodeVolumePrincipled')
    s.inputs['Density'].default_value = E['densidad_material']; s.inputs['Anisotropy'].default_value = .2; s.inputs['Color'].default_value = (1, 1, 1, 1)
    nt.links.new(s.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs['Volume'])
    # Soles puros; la dirección es hacia donde viaja la luz. Lote A: desde +X, +Z y -Y. Lote B: desde -X, -Z y +Y.
    luces = {'A': [], 'B': []}
    for lote, color, d in [('A', (1, 0, 0), (-1, 0, 0)), ('A', (0, 1, 0), (0, 0, -1)), ('A', (0, 0, 1), (0, 1, 0)),
                           ('B', (1, 0, 0), (1, 0, 0)), ('B', (0, 1, 0), (0, 0, 1)), ('B', (0, 0, 1), (0, -1, 0))]:
        L = bpy.data.lights.new(f'sol{lote}{len(luces[lote])}', 'SUN'); L.color = color; L.angle = .02; L.energy = 0
        o = bpy.data.objects.new(L.name, L); sc.collection.objects.link(o)
        o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
        assert (o.rotation_euler.to_matrix() @ Vector((0, 0, -1)) - Vector(d)).length < 1e-4, 'sol mal orientado'
        luces[lote].append(o)
    return sc, m, luces

def leer_exr(ruta):  # devuelve (alto, ancho, 4) premultiplicado, con la fila 0 arriba
    im = bpy.data.images.load(ruta); w, h = im.size; buf = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(buf); bpy.data.images.remove(im)
    return buf.reshape(h, w, 4)[::-1].copy()

def atlas(frames, E, canales):
    CW, CH = E['celda']; cols = E['columnas']; filas = E['filas']; out = np.zeros((filas * CH, cols * CW, canales), 'f')
    for f, x in enumerate(frames):
        r, k = divmod(f, cols); out[r * CH:(r + 1) * CH, k * CW:(k + 1) * CW] = x
    return out

def main():
    nombre, OUT = sys.argv[1], sys.argv[2]; E = EFECTOS[nombre]
    MU = int(sys.argv[3]) if len(sys.argv) > 3 else E['muestras']
    TMP = tempfile.mkdtemp(); NF = E['columnas'] * E['filas']; CW, CH = E['celda']
    sc, mat, luces = preparar(E, MU, nombre); A, B = [], []
    for f in range(NF):
        t0 = time.time(); ruta = f'{TMP}/d{f:02d}.vdb'
        escribir_vdb(E['densidad'](f / NF, E['rejilla']), E['rejilla'], ruta, E['celda'])
        vol = bpy.data.volumes.new(f'd{f:02d}'); vol.filepath = ruta; vol.materials.append(mat)
        o = bpy.data.objects.new(vol.name, vol); sc.collection.objects.link(o)
        for lote, lista in (('A', A), ('B', B)):
            for L in luces['A'] + luces['B']:
                L.data.energy = E['energia'] if L.name.startswith('sol' + lote) else 0
            sc.render.filepath = f'{TMP}/{lote}{f:02d}.exr'; bpy.ops.render.render(write_still=True)
            lista.append(leer_exr(sc.render.filepath))
        bpy.data.objects.remove(o); bpy.data.volumes.remove(vol)
        print(f'FOTOGRAMA {f} {time.time() - t0:.1f}s', flush=True)
    Ar, Br = np.stack(A), np.stack(B)
    P = np.percentile(np.concatenate([Ar[..., :3].ravel(), Br[..., :3].ravel()]), 99.8)  # un factor para todo el efecto
    print('percentil 99.8 =', P, 'max rgb-alfa A =', float((Ar[..., :3] - Ar[..., 3:]).max()), flush=True)
    enc = lambda x: np.round(np.sqrt(np.clip(x / P, 0, 1)) * 255).astype('u1')
    alfa = np.round(np.clip(Ar[..., 3], 0, 1) * 255).astype('u1')
    rgba_a = np.concatenate([enc(Ar[..., :3]), alfa[..., None]], axis=-1); rgb_b = enc(Br[..., :3])
    rgba_a = atlas([x for x in rgba_a], E, 4).astype('u1'); rgb_b = atlas([x for x in rgb_b], E, 3).astype('u1')
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(rgba_a, 'RGBA').save(f'{OUT}/{nombre}_a.webp', quality=86, method=6, exact=True, alpha_quality=60)  # alfa lineal: 60 basta y pesa menos
    Image.fromarray(rgb_b, 'RGB').save(f'{OUT}/{nombre}_b.webp', quality=86, method=6, exact=True)
    # Autocomprobación sobre los ficheros ya escritos
    al = np.asarray(Image.open(f'{OUT}/{nombre}_a.webp').convert('RGBA'))[..., 3].astype('f') / 255
    cel = [al[(f // E['columnas']) * CH:(f // E['columnas'] + 1) * CH, (f % E['columnas']) * CW:(f % E['columnas'] + 1) * CW] for f in range(NF)]
    cons = np.mean([np.abs(cel[i + 1] - cel[i]).mean() for i in range(NF - 1)]); cierre = np.abs(cel[NF - 1] - cel[0]).mean()
    borde = max(max(c[0].max(), c[-1].max(), c[:, 0].max(), c[:, -1].max()) for c in cel)
    print(f'ASSERT bucle: dif31-0={cierre:.5f} consecutivos={cons:.5f} ratio={cierre / cons:.3f}')
    print(f'ASSERT borde: alfa maxima en el borde de celda={borde:.5f}')
    lados = max(max(c[:, :int(CW * .08)].mean(), c[:, CW - int(CW * .08):].mean(), c[:int(CH * .08)].mean()) for c in cel)
    print(f'ASSERT franjas 8 %: alfa media maxima en laterales y arriba={lados:.5f}')
    assert lados < .03, 'los laterales o la parte superior no mueren antes del recorte'
    assert cierre <= 1.5 * cons, 'el bucle da un salto'
    assert borde < .02, 'la densidad no llega a cero en el borde'

if __name__ == '__main__':
    main()
