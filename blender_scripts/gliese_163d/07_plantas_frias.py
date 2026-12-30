"""Plantas frías (Gliese 163 d).
Técnica: las ramas no se pintan; se hornean. Un fir_sapling de Poly Haven (CC0, agujas reales con su
máscara de ramilla) se recorta en cuñas cenitales, se le añade un volumen de nieve sobre las caras que miran
arriba y se renderiza en Cycles (cámara ortográfica, luz plana, fondo transparente).
- conifera.webp (1024, alfa): fila superior = 4 ramas de abeto (256 px cada una, punta arriba, ancha abajo);
  debajo, 3 renders laterales de los propios árboles (LOD1) con el mismo color que sus tarjetas.
- escarcha.webp (4x4 celdas de 256): celdas 0..7 = ramillas escarchadas (blancas) horneadas; 8..15 = flores de algodón.
- abeto_a/b/c: pisos de tarjetas en abanico (cada una lleva una rama horneada), copa cónica, aguja superior
  y cono interior oscuro. LOD1: 2 planos cruzados + 3 faldones con el render lateral.
- matorral_a/b: 9 tarjetas cruzadas de ramillas escarchadas (celdas 0-1 del atlas escarcha).
- arbol_desnudo: tronco con la base abierta y ramas finas con escarcha blanca.
Requiere red (Poly Haven) la primera vez. El orquestador del horneado (atlas + GLB) está en el informe de la ronda 3.
Uso de los GLB: python 07_plantas_frias.py [nombre ... | escarcha]"""
import sys, os, math, json, subprocess
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
V = import_module('05_vegetacion')      # Malla (acumulador de tarjetas con UV de atlas) y tronco
A = import_module('04_atlas')           # flor_algodon, dilatar y R
import bpy, bmesh
from mathutils import Vector
from PIL import Image

TMP = L.WORK + '/plantas_r5'; os.makedirs(TMP, exist_ok=True)
RES_HOJA = 512            # render de cada cuña; se reduce a la mitad para el atlas (antialias)
SPR = 256                 # px de cada rama en conifera.webp (fila superior)
ATLAS_W = ATLAS_H = 1024
LOD_W, LOD_H, LOD_Y = 336, 600, 424      # región lateral de cada abeto (proporción ancho/alto ~ 0.56)
LOD_X = [0, 336, 672]


# ---------------------------------------------------------------- fuentes de agujas (Poly Haven, CC0)

def _png_ph(asset, nombre, res='1k'):
    """Descarga (si falta) un mapa PNG de Poly Haven: aquí, la máscara de ramillas (alfa de las agujas)."""
    ruta = os.path.join(L.WORK, 'ph', asset, f'{nombre}_{res}.png')
    if not os.path.exists(ruta):
        info = json.loads(subprocess.run(['curl', '-s', '-f', '-m', '60', f'https://api.polyhaven.com/files/{asset}'],
                                         capture_output=True, check=True).stdout)
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
        subprocess.run(['curl', '-s', '-f', '-m', '200', '-o', ruta, info[nombre][res]['png']['url']], check=True)
    return ruta


def _alfa_ponerla(mats, ruta_alfa):
    """Conecta la máscara de ramillas al Alpha del BSDF (sin ella las agujas salen como tablas opacas)."""
    img = bpy.data.images.load(ruta_alfa); img.colorspace_settings.name = 'Non-Color'
    for m in mats:
        nt = m.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img
        nt.links.new(tex.outputs[0], bsdf.inputs['Alpha']); m.surface_render_method = 'DITHERED'


def _material_color(nombre, color, alfa_ruta=None):
    """Material de render de color plano (luz uniforme), con alfa opcional de la máscara."""
    m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*color, 1); bsdf.inputs['Roughness'].default_value = .55
    bsdf.inputs['Specular IOR Level'].default_value = .15
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    if alfa_ruta:
        _alfa_ponerla([m], alfa_ruta)
    return m


def _material_emision(nombre, color, fuerza, alfa_ruta=None):
    """Material blanco de nieve y escarcha: emisión plana (el color no depende de la luz del horneado)."""
    m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1); bsdf.inputs['Specular IOR Level'].default_value = 0
    bsdf.inputs['Emission Color'].default_value = (*color, 1); bsdf.inputs['Emission Strength'].default_value = fuerza
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    if alfa_ruta:
        _alfa_ponerla([m], alfa_ruta)
    return m


def _cuña(o, bisectriz, delta, R):
    """Conserva las caras cuyo centro cae en el sector de ancho `delta` (plano XY) y radio <= R.
    bisectriz = -pi/2 deja la punta del sector hacia arriba en la celda del atlas."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    fuera = []
    for f in bm.faces:
        c = f.calc_center_median()
        d = (math.atan2(c.y, c.x) - bisectriz + math.pi) % (2 * math.pi) - math.pi
        if abs(d) > delta / 2 or math.hypot(c.x, c.y) > R: fuera.append(f)
    bmesh.ops.delete(bm, geom=fuera, context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()


def _nieve_volumen(o, ruta_alfa, grosor=.010, subida=.012):
    """Volumen de nieve sobre la cuña: copia de las caras casi horizontales, elevada y abultada con ruido y
    con grosor. Las agujas de abajo asoman por el borde porque la máscara recorta la nieve."""
    cp = o.copy(); cp.data = o.data.copy(); bpy.context.collection.objects.link(cp)
    bm = bmesh.new(); bm.from_mesh(cp.data)
    # nieve a parches: solo las caras casi horizontales y las zonas de ruido altas; el verde asoma entre ellas
    fuera = [f for f in bm.faces if abs(f.normal.z) < .7 or L.ruido(f.calc_center_median().x * 9, f.calc_center_median().y * 9, 3.1) < -.25]
    bmesh.ops.delete(bm, geom=fuera, context='FACES')
    for v in bm.verts:
        v.co.z += subida + .006 * L.ruido(v.co.x * 14, v.co.y * 14, v.co.z * 14)
    bm.to_mesh(cp.data); bm.free(); cp.data.update()
    cp.data.materials.clear()
    cp.data.materials.append(_material_emision('nieve_cuña', (.95, .97, 1.0), .9, ruta_alfa))
    sol = cp.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = grosor; sol.offset = 0
    bpy.context.view_layer.objects.active = cp
    dg = bpy.context.evaluated_depsgraph_get()
    cp.data = bpy.data.meshes.new_from_object(cp.evaluated_get(dg))
    cp.modifiers.clear()
    return cp


def _escena_cuña(fuentes, bis, delta, R, escarchada):
    """Escena con cuñas de varios fir_sapling superpuestos (cada uno con su giro): la densidad de la copa
    sale de la suma; con uno solo la cuña queda demasiado clara y el interior se ve a través."""
    from mathutils import Matrix
    L.escena_nueva()
    bpy.ops.import_scene.gltf(filepath=L.ph_gltf('fir_sapling', '1k'))
    alfa = _png_ph('fir_sapling', 'twigs_alpha')
    todos = {x.name: x for x in bpy.context.scene.objects if x.type == 'MESH'}
    usados = {f[0] for f in fuentes}
    for nombre, x in list(todos.items()):
        if nombre not in usados: bpy.data.objects.remove(x, do_unlink=True)
    objs = []
    for nombre, giro in fuentes:
        src = todos[nombre]
        o = src.copy(); o.data = src.data.copy(); bpy.context.collection.objects.link(o)
        o.data.transform(src.matrix_world); o.matrix_world = Matrix()
        xs = [v.co.x for v in o.data.vertices]; ys = [v.co.y for v in o.data.vertices]
        cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
        rot = Matrix.Rotation(giro, 4, 'Z')
        for v in o.data.vertices: v.co = rot @ Vector((v.co.x - cx, v.co.y - cy, v.co.z))
        _cuña(o, bis, delta, R)
        objs.append(o)
    mats = list({m for o in objs for m in o.data.materials if m})
    for x in list(todos.values()):
        if x.name in usados: bpy.data.objects.remove(x, do_unlink=True)
    if escarchada:                                   # ramillas escarchadas: todo blanco, con la forma de la aguja
        for o in objs:
            o.data.materials.clear(); o.data.materials.append(_material_emision('escarcha_blanca', (.86, .91, .97), .85, alfa))
        return objs
    _alfa_ponerla(mats, alfa)
    return objs + [_nieve_volumen(o, alfa) for o in objs]


def _render_cenital(objs, S, salida_png, res=RES_HOJA, muestras=40, luz=.5):
    """Cámara ortográfica cenital. El origen queda a 0,02 S bajo el borde superior (la punta arriba)."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = muestras
    sc.render.resolution_x = res; sc.render.resolution_y = res; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    w = bpy.data.worlds.new('luz_plana'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = luz       # luz uniforme: sin sombras duras (fuerza fijada a ojo)
    bpy.ops.object.camera_add(location=(0, -.48 * S, 5), rotation=(0, 0, 0)); cam = bpy.context.object
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = S; sc.camera = cam
    sc.render.filepath = salida_png
    bpy.ops.render.render(write_still=True)


def _reducir_rgba(ruta, n_alto, n_ancho, factor=2):
    """Lee un render RGBA y lo reduce `factor` veces con promedio premultiplicado (bordes limpios)."""
    im = np.asarray(Image.open(ruta).convert('RGBA')).astype(np.float32) / 255.
    a = im[..., 3:4]; pm = im[..., :3] * a
    h, w = n_alto // factor, n_ancho // factor
    pm = pm.reshape(h, factor, w, factor, 3).mean(axis=(1, 3)); aa = a.reshape(h, factor, w, factor, 1).mean(axis=(1, 3))
    return np.dstack([pm / np.maximum(aa, 1e-6), aa[..., 0]])


def cuña_render(fuentes, bis, delta, R, escarchada, salida_png):
    """Hornea una cuña a 256 px: punta arriba, sector de ancho delta (radianes), radio R (m).
    fuentes: lista de (sapling, giro) que se superponen."""
    _render_cenital(_escena_cuña(fuentes, bis, delta, R, escarchada), 1.2 * R, salida_png)
    return _reducir_rgba(salida_png, RES_HOJA, RES_HOJA)


# ---------------------------------------------------------------- atlas conifera (4 ramas + LOD)

# Cada rama: saplings superpuestos (nombre, giro en rad) y ancho del sector en grados
RAMAS_ABETO = [
    ([('fir_sapling_a', 0.0), ('fir_sapling_b', 1.1), ('fir_sapling_c', -0.7)], 70),
    ([('fir_sapling_b', 0.0), ('fir_sapling_c', 0.9), ('fir_sapling_a', 2.0)], 66),
    ([('fir_sapling_c', 0.0), ('fir_sapling_a', 1.4), ('fir_sapling_b', -1.2)], 76),
    ([('fir_sapling_a', 0.5), ('fir_sapling_b', -0.4), ('fir_sapling_c', 2.6)], 60),
]


def _dilatar_color(img):
    """Extiende el color fuera del alfa (sin halo oscuro al filtrar en mip)."""
    return np.dstack([A.dilatar(img[..., :3].copy(), img[..., 3]), img[..., 3]])


def ramas_abeto(salida_png):
    """Fila superior de conifera: 4 cuñas de fir_sapling horneadas. Devuelve el atlas RGBA (float)."""
    atl = np.zeros((ATLAS_H, ATLAS_W, 4), np.float32)
    for k, (fuentes, grados) in enumerate(RAMAS_ABETO):
        im = cuña_render(fuentes, -math.pi / 2, math.radians(grados), .46, False, f'{TMP}/rama_{k}.png')
        atl[0:SPR, k * SPR:(k + 1) * SPR] = im
        print('RAMA', k, grados, 'cobertura', round(float((im[..., 3] > .5).mean()), 3))
    atl = _dilatar_color(atl)
    Image.fromarray((atl * 255 + .5).astype(np.uint8), 'RGBA').save(f'{TMP}/conifera_pre.png')
    Image.fromarray((np.flipud(atl) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{TMP}/conifera_pre_bl.png')
    return atl


def _malla_copa_y_tronco(H, T, P, Rmax, rg):
    """Tronco, copa (pisos de abanicos + aguja superior) y cono interior. Coordenadas glTF. Devuelve (tr, cr, inte, top)."""
    tr = V.Malla(); V.tronco(tr, H * .3, .3 * H / 12 + .12, .04, 8, 3)
    cr = V.Malla(); inte = V.Malla()
    f0 = .5 / T
    H0 = (Rmax * (1 - .8 * f0) + .25) / .6          # alto del abanico inferior: su falda llega casi al suelo
    y_fin = .97 * H; y_0 = H0 * (1 + .16) + .15     # 0,16 H0 = caída de los extremos: que la falda no quede bajo el suelo
    paso = (y_fin - y_0) / max(1, T - 1)
    for k in range(T):
        f = (k + .5) / T
        r = Rmax * (1 - .8 * f) + .25
        Hk = r / .6
        y_top = y_0 + k * paso
        for p in range(P):
            a = math.pi * p / P + k * .7 + rg.uniform(-.15, .15)
            t = Vector((math.cos(a), 0, math.sin(a)))
            _tarjeta_abanico(cr, (0, y_top, 0), t, Hk * rg.uniform(.97, 1.03), r * rg.uniform(.97, 1.03), int(rg.integers(0, 4)))
    for a in (0, math.pi / 2):                       # aguja vertical: dos abanicos estrechos que acaban en punta
        _tarjeta_abanico(cr, (0, y_fin + .55, 0), Vector((math.cos(a), 0, math.sin(a))), 1.1, .14, int(rg.integers(0, 4)))
    V_tubo(inte, [(0, .6, 0), (0, .8 * H, 0)], [.34 * Rmax, .05], 6)      # cono oscuro: tapa el hueco del tronco sin formar una falda
    top = max(v[1] for v in cr.v)
    return tr, cr, inte, top


def _tarjeta_abanico(M, cima, t, H, Wc, celda_x, nu=2, nv=3, caida=.16):
    """Tarjeta en abanico: el vértice superior (cima) es la punta del sprite; la base ancha queda abajo.
    t = dirección horizontal que pasa por el tronco. Proporción UV = proporción de la cuña (Wc = .6 H)."""
    u0, u1 = celda_x / 4, (celda_x + 1) / 4
    va = .02 * SPR / ATLAS_H; vb = .853 * SPR / ATLAS_H      # la cuña ocupa el 2 % superior .. 85 % de su celda
    def punto(s, f):
        p = Vector(cima) + t * (s * Wc * f)
        p.y = cima[1] - f * H - caida * H * f * f * abs(s)
        return tuple(p)
    us = lambda s: u0 + (u1 - u0) * (s + 1) / 2
    vf = lambda f: va + (vb - va) * f
    for j in range(nv):
        f0, f1 = j / nv, (j + 1) / nv
        for i in range(nu):
            s0, s1 = -1 + 2 * i / nu, -1 + 2 * (i + 1) / nu
            M.tri_o_quad([punto(s0, f0), punto(s1, f0), punto(s1, f1), punto(s0, f1)],
                         [(us(s0), vf(f0)), (us(s1), vf(f0)), (us(s1), vf(f1)), (us(s0), vf(f1))])


def V_tubo(M, pts, radios, n):
    """Tubo de n lados siguiendo una polilínea (ramas, conos). La UV de caja se asigna en construir()."""
    tubo(M, pts, radios, n)


def render_lateral(tr, cr, inte, top, salida_png, atlas_pre):
    """Render ortográfico lateral del propio árbol con emisión plana: mismo color que sus tarjetas.
    Devuelve el sprite LOD (LOD_H x LOD_W x 4) para la región k del atlas."""
    L.escena_nueva()
    objs = [tr.objeto('tronco', 'corteza'), cr.objeto('copa', 'conifera'), inte.objeto('interior', 'corteza')]
    emi = bpy.data.images.load(f'{TMP}/conifera_pre_bl.png')     # Blender pone v=0 abajo: la copia va volteada
    m_hoja = bpy.data.materials.new('lat_hoja'); m_hoja.use_nodes = True; nt = m_hoja.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = emi
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1); bsdf.inputs['Specular IOR Level'].default_value = 0
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha']); nt.links.new(bsdf.outputs[0], out.inputs[0])
    m_hoja.surface_render_method = 'DITHERED'
    m_tronco = bpy.data.materials.new('lat_corteza'); m_tronco.use_nodes = True; nt = m_tronco.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1); bsdf.inputs['Specular IOR Level'].default_value = 0
    bsdf.inputs['Emission Color'].default_value = (.42, .36, .31, 1); bsdf.inputs['Emission Strength'].default_value = 1
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    m_oscuro = bpy.data.materials.new('lat_interior'); m_oscuro.use_nodes = True; nt = m_oscuro.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1); bsdf.inputs['Specular IOR Level'].default_value = 0
    bsdf.inputs['Emission Color'].default_value = (.05, .08, .07, 1); bsdf.inputs['Emission Strength'].default_value = 1
    nt.links.new(bsdf.outputs[0], out.inputs[0])                     # cono interior: oscuro, como en el juego
    for o, m in zip(objs, (m_tronco, m_hoja, m_oscuro)):
        o.data.materials.clear(); o.data.materials.append(m)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16; sc.cycles.use_denoising = False
    sc.render.resolution_x = LOD_W * 2; sc.render.resolution_y = LOD_H * 2; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    # cámara lateral: el alto del encuadre es el del árbol (punta incluida) y el ancho la proporción LOD
    bpy.ops.object.camera_add(location=(0, -40, top / 2), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = top * 1.0; sc.camera = cam
    w = bpy.data.worlds.new('negro'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    sc.render.filepath = salida_png
    bpy.ops.render.render(write_still=True)
    return _reducir_rgba(salida_png, LOD_H * 2, LOD_W * 2)


def componer_conifera(atl, sprites, salida_webp):
    """Pega los 3 renders laterales LOD bajo la fila de ramas y escribe conifera.webp (1024, alfa)."""
    for k, red in enumerate(sprites):
        atl[LOD_Y:LOD_Y + LOD_H, LOD_X[k]:LOD_X[k] + LOD_W] = red
    atl = _dilatar_color(atl)
    Image.fromarray((np.clip(atl, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(salida_webp, quality=90, method=6)
    print('ATLAS conifera', salida_webp)


# ---------------------------------------------------------------- escarcha (4x4 celdas de 256)

def atlas_escarcha():
    """escarcha.webp: celdas 0..7 ramillas escarchadas (cuñas blancas de fir_sapling); 8..15 flores de algodón."""
    grados = [60, 56, 64, 50, 58, 62, 54, 60]
    celdas = [cuña_render([('fir_sapling_a', .3 * k), ('fir_sapling_b', 1.0 + k), ('fir_sapling_c', -.6 * k)], -math.pi / 2,
                          math.radians(grados[k]), .46, True, f'{TMP}/escarcha_{k}.png') for k in range(8)]
    celdas += [A.flor_algodon(100 + k) for k in range(8)]
    guardar_atlas(celdas, 'escarcha.webp')


def guardar_atlas(celdas, salida):
    """Atlas 4x4 de 256 px con alfa; el color bajo alfa cero se rellena con un tono neutro (sin rectángulo negro)."""
    R = A.R
    M = np.zeros((4 * R, 4 * R, 4), np.float32)
    for k, c in enumerate(celdas[:16]):
        i, j = k % 4, k // 4
        M[j * R:(j + 1) * R, i * R:(i + 1) * R] = c
    rgb = A.dilatar(M[..., :3], M[..., 3])
    vacio = M[..., 3] < .02
    rgb[vacio] = (.78, .84, .92)
    alfa = np.clip((M[..., 3] - .02) / .35, 0, 1)                 # agujas finas: cobertura algo más densa
    img = np.dstack([rgb, alfa])
    Image.fromarray((img * 255 + .5).astype(np.uint8), 'RGBA').save(f'{L.OUT}/{salida}', quality=90, method=6)
    print('ATLAS', salida, 'opacidad media', round(float(alfa.mean()), 3))


# ---------------------------------------------------------------- piezas comunes

def tubo(M, pts, radios, n=5):
    """Tubo de n lados siguiendo una polilínea (ramas y tronco). UV de caja se asigna después."""
    anillos = []
    for k, p in enumerate(pts):
        d = (Vector(pts[min(k + 1, len(pts) - 1)]) - Vector(pts[max(k - 1, 0)])).normalized()
        perp = d.cross(Vector((0, 0, 1))) if abs(d.z) < .9 else d.cross(Vector((1, 0, 0)))
        perp = perp.normalized(); perp2 = d.cross(perp).normalized()
        anillos.append([tuple(Vector(p) + (perp * math.cos(2 * math.pi * q / n) + perp2 * math.sin(2 * math.pi * q / n)) * radios[k]) for q in range(n)])
    base = len(M.v)
    for an in anillos: M.v.extend(an)
    for s in range(len(anillos) - 1):
        for q in range(n):
            a = base + s * n + q; b = base + s * n + (q + 1) % n
            c = base + (s + 1) * n + (q + 1) % n; e = base + (s + 1) * n + q
            M.f.append((a, b, c, e)); M.uv.append([(0, 0)] * 4)


def normales_follaje(o, mezcla=.5):
    """Normales por vértice hacia fuera y arriba: las tarjetas de follaje reciben luz del cielo y no salen negras."""
    me = o.data; ns = []
    for v in me.vertices:
        p = L.gltf_de(v.co); r = Vector((p.x, 0, p.z))
        r = r.normalized() if r.length > 1e-6 else Vector((0, 0, 1))
        n = (r * mezcla + Vector((0, 1, 0)) * (1 - mezcla)).normalized()
        ns.append(tuple(L.ptg(*n)))
    me.normals_split_custom_set_from_vertices(ns)
    return o


def nieve_planta(p, n):
    """Nieve gruesa en superficies con normal hacia arriba (ramas y copa)."""
    return .35 + .5 * L.suave(.1, .7, n.y)


def tarjeta(M, base, t, w, hgt, celda, vt, vb, nu=2, nv=3, curva=.12, caida=.2):
    """Tarjeta de rama (atlas escarcha, 4x4): rejilla nu x nv con la base en `base`, ancho +-w a lo largo de t."""
    up = Vector((0, 1, 0))
    def punto(i, j):
        s = -1 + 2 * i / nu; f = j / nv
        p = Vector(base) + t * (s * w * (1 - .35 * f) + curva * hgt * f * f) + up * (f * hgt) - up * (caida * .5 * hgt * f * f * abs(s))
        return tuple(p)
    for j in range(nv):
        va = vb + (vt - vb) * (j / nv); vbb = vb + (vt - vb) * ((j + 1) / nv)
        for i in range(nu):
            pts = [punto(i, j), punto(i + 1, j), punto(i + 1, j + 1), punto(i, j + 1)]
            M.celda(pts, celda, w0=i / nu, w1=(i + 1) / nu, v0=va, v1=vbb)


# ---------------------------------------------------------------- abetos

def abeto(nombre, H, T, P, Rmax, seed, tris=2500):
    """Abeto con copa en pisos de abanicos. H: altura del tronco y de la copa (m)."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr, cr, inte, top = _malla_copa_y_tronco(H, T, P, Rmax, rg)
    tr_obj = tr.objeto('tronco', 'corteza')
    cr_obj = cr.objeto('copa', 'conifera'); cr_obj.data.materials[0].use_backface_culling = False
    normales_follaje(cr_obj, .55)
    inte_obj = inte.objeto('interior', 'corteza')
    return L.construir(nombre, [tr_obj, cr_obj, inte_obj], {'corteza': .5}, tris, nieve=nieve_planta,
                       flex=lambda p, n: min(1, max(0, (p.y - .1 * H) / (.9 * H))),
                       ao_kw=dict(radio=4.0, rayos=24, fuerza=.45, suelo=.6))


def abeto_lod(nombre, top, k, tris=350):
    """LOD1: 2 planos cruzados con el render lateral (región k del atlas) y 3 faldones con su franja baja."""
    L.escena_nueva(); M = V.Malla()
    u0, u1 = LOD_X[k] / ATLAS_W, (LOD_X[k] + LOD_W) / ATLAS_W
    v0, v1 = LOD_Y / ATLAS_H, 1.0
    half = .5 * (LOD_W / LOD_H) * top                 # ancho del render = proporción del árbol
    def plano(a, alto, vtop):
        t = Vector((math.cos(a), 0, math.sin(a)))
        for j in range(2):
            f0, f1 = j / 2, (j + 1) / 2
            pts = [tuple(t * (s * half) + Vector((0, f * alto, 0))) for s, f in ((-1, f0), (1, f0), (1, f1), (-1, f1))]
            uvs = [(u0 + (u1 - u0) * (s + 1) / 2, v1 - (v1 - vtop) * f) for s, f in ((-1, f0), (1, f0), (1, f1), (-1, f1))]
            M.tri_o_quad(pts, uvs)
    plano(0, top, v0)
    plano(math.pi / 2, top, v0)
    for a in (0.0, 2.094, 4.189):                       # faldones: la franja baja del render lateral
        plano(a + .4, .45 * top, v0 + .55 * (v1 - v0))
    o = M.objeto(nombre, 'conifera'); o.data.materials[0].use_backface_culling = False
    normales_follaje(o, .55)
    return L.construir(nombre, [o], {}, tris, ao_kw=dict(radio=4.0, rayos=12, fuerza=.3, suelo=.7))


# ---------------------------------------------------------------- árbol desnudo

def arbol_desnudo(nombre, seed, lod=False):
    """Árbol de 6,5 m: tronco con la base abierta (raíces ensanchadas, sin punta), ramas finas con escarcha blanca."""
    rg = np.random.default_rng(seed); L.escena_nueva()
    tr = V.Malla(); fr = V.Malla()
    S = 6 if lod else 12
    pts_t = []; rad_t = []
    for s in range(S + 1):
        y = 4.6 * s / S
        pts_t.append((.16 * math.sin(y * 1.1) + .06 * math.sin(y * 3.1), y, .12 * math.cos(y * .9)))
        rad_t.append(.27 * (1 - .5 * y / 6.5) * (1 + .08 * math.sin(y * 4.0)) + .12 * math.exp(-y / .35))
    tubo(tr, pts_t, rad_t, 8 if lod else 14)      # más lados: el tronco de cerca no se ve facetado
    def rama(p, d, lng, r, prof):
        q = Vector(p) + Vector(d) * lng
        medio = Vector(p) + Vector(d) * lng * .5 + Vector((rg.normal(0, .05), 0, rg.normal(0, .05)))
        if not lod or prof >= 1: tubo(tr, [tuple(p), tuple(medio), tuple(q)], [r, r * .8, r * .6], 5)
        if not lod and prof >= 2:                    # escarcha blanca sobre las ramas gruesas
            a = rg.uniform(0, 2 * math.pi); t = Vector((math.cos(a), 0, math.sin(a)))
            tarjeta(fr, tuple(medio), t, .3, .5, int(rg.integers(0, 8)), .05, .95, 2, 2)
        if prof <= 0 or (lod and prof <= 1):
            for _ in range(2 if not lod else 1):
                a = rg.uniform(0, 2 * math.pi); t = Vector((math.cos(a), 0, math.sin(a)))
                tarjeta(fr, tuple(q), t, .18, .4, int(rg.integers(0, 8)), .05, .95, 2, 2)
            return
        for _ in range(2 if lod else 3):            # más ramas finas en las puntas (sin pasar del presupuesto)
            dd = Vector(d) + Vector((rg.normal(0, .45), abs(rg.normal(0, .3)) + .15, rg.normal(0, .45))); dd.normalize()
            rama(q, dd, lng * rg.uniform(.6, .8), r * .62, prof - 1)
    for k in range(5 if not lod else 3):
        a = 2 * math.pi * k / 5 + rg.uniform(-.3, .3)
        d = Vector((math.cos(a) * .7, .75, math.sin(a) * .7)).normalized()
        rama((0, 3.2 + .3 * k, 0), d, 2.0, .18, 2 if lod else 3)
    ys = [p[1] for p in tr.v + fr.v]; k6 = 6.5 / (max(ys) - min(ys)); y0 = min(ys)
    tr.v = [(x * k6, (y - y0) * k6, z * k6) for x, y, z in tr.v]; fr.v = [(x * k6, (y - y0) * k6, z * k6) for x, y, z in fr.v]
    tr_obj = tr.objeto('corteza', 'corteza')
    fr_obj = fr.objeto('escarcha', 'escarcha'); fr_obj.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [tr_obj, fr_obj], {'corteza': .5}, 100 if lod else 2600,
                       nieve=lambda p, n: .15 + .75 * L.suave(.3, .9, n.y), ao_kw=dict(radio=2.0, rayos=20))


# ---------------------------------------------------------------- matorral escarchado

def matorral(nombre, alto, n, seed, tris=290):
    """Arbusto bajo: n tarjetas cruzadas (0 a 180 grados, pasan por el centro) de ramillas escarchadas, en las
    celdas 0-1 del atlas escarcha. Cada tarjeta es una cuña con la punta arriba."""
    rg = np.random.default_rng(seed); L.escena_nueva(); M = V.Malla()
    for g in range(n):
        a = math.pi * g / n + rg.uniform(-.08, .08)
        t = Vector((math.cos(a), 0, math.sin(a)))
        H = alto * rg.uniform(.9, 1.05)
        _tarjeta_matorral(M, t, H, int(rg.integers(0, 2)))   # 9-10 tarjetas cruzadas, cada una con su cuña
    o = M.objeto(nombre, 'escarcha'); o.data.materials[0].use_backface_culling = False
    normales_follaje(o, .7)
    return L.construir(nombre, [o], {}, tris, ao_kw=dict(radio=1.0, rayos=16, fuerza=.5, suelo=.65))


def _tarjeta_matorral(M, t, H, celda, nu=2, nv=3):
    """Cuña de escarcha: base ancha en el suelo, punta arriba (la celda del atlas tiene la punta en su borde superior)."""
    Wc = .65 * H; i, j = celda % 4, celda // 4
    va, vb = .02, .85                                 # punta .. base ancha dentro de la celda
    us = lambda sv: (i + (sv + 1) / 2) / 4
    vf = lambda f: (j + vb + (va - vb) * f) / 4     # f = 0 suelo, f = 1 punta
    def punto(sv, f):
        p = t * (sv * Wc * (1 - .7 * f)); p.y = f * H
        return tuple(p)
    for jj in range(nv):
        f0, f1 = jj / nv, (jj + 1) / nv
        for ii in range(nu):
            s0, s1 = -1 + 2 * ii / nu, -1 + 2 * (ii + 1) / nu
            M.tri_o_quad([punto(s0, f0), punto(s1, f0), punto(s1, f1), punto(s0, f1)],
                         [(us(s0), vf(f0)), (us(s1), vf(f0)), (us(s1), vf(f1)), (us(s0), vf(f1))])


# ---------------------------------------------------------------- flor

def flor(nombre):
    """Mata de 0,4 m con flores de algodón blancas (celdas 8..15 del atlas escarcha)."""
    rg = np.random.default_rng(31); L.escena_nueva(); M = V.Malla()
    for g in range(9):
        cx, cz = rg.uniform(-.14, .14), rg.uniform(-.14, .14); h = rg.uniform(.22, .4); w = h * .9
        celda = int(rg.integers(8, 16))
        for p in range(3):
            a = math.pi * p / 3 + rg.uniform(-.2, .2); t = Vector((math.cos(a), 0, math.sin(a))) * w / 2
            M.celda([(cx - t.x, 0, cz - t.z), (cx + t.x, 0, cz + t.z), (cx + t.x * .5, h, cz + t.z * .5), (cx - t.x * .5, h, cz - t.z * .5)], celda)
    o = M.objeto(nombre, 'escarcha'); o.data.materials[0].use_backface_culling = False
    return L.construir(nombre, [o], {}, 300, ao_kw=dict(radio=.5, rayos=12, fuerza=.4, suelo=.7))


def farola_hielo(nombre='farola_hielo'):
    """Farola delgada de 3,2 m: poste de metal gris, cabezal pequeño de luz cálida y algo de nieve.
    Sustituye al obelisco azul de 11_ciudad_frio.py (que no se usa para este GLB)."""
    L.escena_nueva(); P = V.Malla()
    tubo(P, [(0, 0, 0), (0, .95, 0), (0, 3.0, 0)], [.085, .05, .034], 8)     # fuste cónico
    poste = P.objeto('poste', 'panel')                                       # gris claro (la textura metal sale casi negra)
    base = V.Malla(); tubo(base, [(0, 0, 0), (0, .22, 0)], [.17, .15], 8)     # peana
    peana = base.objeto('peana', 'panel')
    # radios (semiejes) de las esferas: cabezal de luz cálida, casquete de nieve y montón de nieve en la peana
    luz = L.primitiva('ico', 'luz', (0, 3.07, 0), size=(.11, .07, .11), sub=2)
    nie = L.primitiva('ico', 'nieve', (.01, 3.15, 0), size=(.16, .035, .16), sub=2)
    nie2 = L.primitiva('ico', 'nieve', (.03, .2, -.02), size=(.14, .05, .13), sub=2)
    partes = [poste, peana, luz, nie, nie2]
    return L.construir(nombre, partes, {'panel': .2, 'nieve': .25}, 300, ao_kw=dict(radio=1.5, rayos=16, fuerza=.5, suelo=.6),
                       nieve=lambda p, n: .15 + .8 * L.suave(.5, .95, n.y))


# altura total de cada abeto (la punta incluida) y parámetros; el LOD usa la misma altura
ABETOS = {'abeto_a': (11.5, 12, 9, 3.2, 41), 'abeto_b': (9.5, 11, 8, 2.6, 42), 'abeto_c': (7.0, 9, 7, 1.9, 43)}


def top_abeto(nombre):
    """Altura real de la copa (punta incluida) del abeto, con la misma semilla que el GLB."""
    H, T, P, Rmax, seed = ABETOS[nombre]
    rg = np.random.default_rng(seed)
    return _malla_copa_y_tronco(H, T, P, Rmax, rg)[3]


ORDEN = {
    'farola_hielo': lambda: farola_hielo('farola_hielo'),
    'abeto_a': lambda: abeto('abeto_a', *ABETOS['abeto_a'][:4], ABETOS['abeto_a'][4], tris=2500),
    'abeto_b': lambda: abeto('abeto_b', *ABETOS['abeto_b'][:4], ABETOS['abeto_b'][4], tris=2500),
    'abeto_c': lambda: abeto('abeto_c', *ABETOS['abeto_c'][:4], ABETOS['abeto_c'][4], tris=2500),
    'abeto_a_lod1': lambda: abeto_lod('abeto_a_lod1', top_abeto('abeto_a'), 0, tris=350),
    'abeto_b_lod1': lambda: abeto_lod('abeto_b_lod1', top_abeto('abeto_b'), 1, tris=350),
    'abeto_c_lod1': lambda: abeto_lod('abeto_c_lod1', top_abeto('abeto_c'), 2, tris=350),
    'arbol_desnudo': lambda: arbol_desnudo('arbol_desnudo', 17),
    'arbol_desnudo_lod1': lambda: arbol_desnudo('arbol_desnudo_lod1', 17, lod=True),
    'matorral_a': lambda: matorral('matorral_a', 1.2, 10, 5),
    'matorral_b': lambda: matorral('matorral_b', .8, 10, 6),
    'flor_algodon': lambda: flor('flor_algodon'),
}


def hornear_atlas_conifera():
    """conifera.webp: 4 ramas horneadas (fila superior) y el render lateral de cada abeto (LOD1, abajo)."""
    atl = ramas_abeto(f'{TMP}/conifera_pre.png')
    sprites = []
    for k, nombre in enumerate(('abeto_a', 'abeto_b', 'abeto_c')):
        H, T, P, Rmax, seed = ABETOS[nombre]
        tr, cr, inte, top = _malla_copa_y_tronco(H, T, P, Rmax, np.random.default_rng(seed))
        sprites.append(render_lateral(tr, cr, inte, top, f'{TMP}/lod_{k}.png', None))
        print('LATERAL', nombre, 'altura', round(top, 2))
    componer_conifera(atl, sprites, f'{L.OUT}/conifera.webp')


if __name__ == '__main__':
    args = sys.argv[1:]
    solo_atlas = bool(args) and all(a in ('atlas', 'escarcha') for a in args)
    if 'atlas' in args:                              # conifera.webp (ramas + LOD)
        hornear_atlas_conifera()
    if 'escarcha' in args:                           # escarcha.webp (ramillas + flores)
        atlas_escarcha()
    args = [a for a in args if a not in ('atlas', 'escarcha')]
    for n in ([] if solo_atlas else (args or list(ORDEN))):
        ORDEN[n]()
        L.verificar(n)
