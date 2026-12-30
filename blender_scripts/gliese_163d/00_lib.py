"""Utilidades comunes de los modelos del mundo frío (Gliese 163 d).
Se trabaja en coordenadas glTF (x derecha, y arriba, z hacia el frente); ptg() lo pasa a Blender (Z arriba).
Pipeline por modelo: partes -> unir -> COLOR_0 (R=AO por vértice, G=flexibilidad, B=nieve) -> UV de caja
por material -> separar por material -> exportar GLB sin imágenes -> reimportar y verificar."""
import bpy, bmesh, math, json, os, subprocess
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

OUT = '/home/user/civilizaciones-antiguas-game/assets/blender/gliese_163d'
WORK = '/tmp/claude-0/-home-user/2b5d7e29-7588-57d4-b769-6c85d5a68bcb/scratchpad/w163'

def ptg(x, y, z): return Vector((x, -z, y))                     # glTF -> Blender
def gltf_de(v): return Vector((v.x, v.z, -v.y))                 # Blender -> glTF
def suave(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def ruido(x, y, z, s=0.0): return noise.noise(Vector((x, y, z + s)))
def fractal(x, y, z, s=0.0, oct=4): return noise.fractal(Vector((x, y, z + s)), 0.5, 2.0, oct)

def escena_nueva(): bpy.ops.wm.read_factory_settings(use_empty=True)

def enlazar(o): bpy.context.scene.collection.objects.link(o); return o

def malla_glTF(nombre, verts, caras, mat):
    """Malla desde vértices en glTF y caras (índices), con un material de nombre `mat`."""
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(ptg(*v)) for v in verts], [], caras); me.update()
    o = enlazar(bpy.data.objects.new(nombre, me)); o.data.materials.append(material(mat)); return o

def material(nombre):
    m = bpy.data.materials.get(nombre)
    return m if m else bpy.data.materials.new(nombre)

def primitiva(kind, mat, pos=(0, 0, 0), size=None, **kw):
    """Primitiva de Blender colocada en coordenadas glTF. kind: cube | ico | cone | cylinder."""
    x, y, z = pos
    if kind == 'cube': bpy.ops.mesh.primitive_cube_add(size=1, location=ptg(x, y, z))
    elif kind == 'ico': bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=kw.get('sub', 3), radius=1, location=ptg(x, y, z))
    elif kind == 'cone': bpy.ops.mesh.primitive_cone_add(vertices=kw.get('verts', 6), radius1=kw.get('r', .5), depth=kw.get('h', 2), location=ptg(x, y, z))
    o = bpy.context.object
    if size: o.scale = Vector((size[0], size[2], size[1]))   # size en glTF (x, y, z)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.clear(); o.data.materials.append(material(mat))
    return o

def remallar(o, voxel, suavizado=2):
    """Remallado por vóxeles (topología limpia y cerrada) y suavizado ligero, como en los modelos de gliese_trozo."""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('rm', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='rm')
    if suavizado:
        s = o.modifiers.new('sm', 'SMOOTH'); s.factor = .5; s.iterations = suavizado; bpy.ops.object.modifier_apply(modifier='sm')

def tris_de(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def desplazar(o, fn):
    """fn(p_glTF, n_glTF) -> metros a lo largo de la normal. Desplaza los vértices del objeto."""
    me = o.data;
    for v in me.vertices:
        v.co += v.normal * fn(gltf_de(v.co), gltf_de(v.normal))
    me.update()

def suavizar(o, it=2, f=.5):
    """Suavizado laplaciano de vértices (quita esquirlas tras desplazar, sin cambiar la topología)."""
    me = o.data; nb = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    for _ in range(it):
        co = [v.co.copy() for v in me.vertices]
        for i, v in enumerate(me.vertices):
            if nb[i]: v.co = co[i].lerp(sum((co[j] for j in nb[i]), Vector()) / len(nb[i]), f)
    me.update()

def decimar(o, tris):
    """Colapso hasta un presupuesto de triángulos."""
    t = tris_de(o)
    if t > tris:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        m = o.modifiers.new('dc', 'DECIMATE'); m.ratio = max(.02, tris / t); bpy.ops.object.modifier_apply(modifier='dc')
    o.data.update()

def recortar_x(o, ancho):
    """Conserva solo la franja |x| <= ancho/2 (quita caras fuera de la franja central)."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    fuera = [f for f in bm.faces if any(abs(gltf_de(v.co).x) > ancho / 2 for v in f.verts)]
    bmesh.ops.delete(bm, geom=fuera, context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.update()

def centrar_base(o, xz=True, base=True):
    """Mueve la malla para que el punto más bajo quede en y=0 (y el centro de la base en x,z=0)."""
    me = o.data; pts = [gltf_de(v.co) for v in me.vertices]
    cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2 if xz else 0
    cz = (max(p.z for p in pts) + min(p.z for p in pts)) / 2 if xz else 0
    dy = min(p.y for p in pts) if base else 0.0
    d = ptg(-cx, -dy, -cz)
    for v in me.vertices: v.co += d
    me.update()

def unir(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return bpy.context.object

def ao_vertices(o, radio=6.0, rayos=40, fuerza=1.0, suelo=0.12, semilla=3):
    """AO por vértice: rayos en el hemisferio de la normal; devuelve lista de valores 0..1."""
    me = o.data;
    bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    rg = np.random.default_rng(semilla)
    D = rg.normal(size=(rayos, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    out = []
    for v in me.vertices:
        p = v.co; n = v.normal; occ = 0.0; w = 0.0
        for d in D:
            dv = Vector(d)
            if dv.dot(n) < 0: dv = -dv
            w += 1
            hit, loc, nor, idx = bvh.ray_cast(p + n * 0.03, dv, radio)[:4]
            if hit is not None:
                occ += 1 - (p - hit).length / radio
        out.append(max(suelo, 1 - fuerza * occ / max(w, 1) * 1.6))
    return out

def pintar(o, ao, nieve=None, flex=None):
    """COLOR_0: R = AO, G = flexibilidad al viento, B = nieve acumulada (funciones de glTF p, n)."""
    me = o.data
    while me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    vals = []
    for i, v in enumerate(me.vertices):
        p = gltf_de(v.co); n = gltf_de(v.normal)
        b = nieve(p, n) if nieve else 0.0
        g = flex(p, n) if flex else 0.0
        vals.extend([ao[i], g, max(0, min(1, b)), 1.0])
    c.data.foreach_set('color', vals)

def uv_caja(o, escalas):  # materiales fuera de `escalas` (atlas) conservan su UV
    """Proyección de caja en metros * escala (1 unidad = una repetición). escalas: {ranura_material: m}."""
    me = o.data; uvl = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap');
    for poly in me.polygons:
        n = gltf_de(poly.normal); ax = max(range(3), key=lambda i: abs(n[i]))
        nm = me.materials[poly.material_index].name if me.materials else ''
        if nm not in escalas: continue
        s = escalas[nm]
        for li, vi in zip(poly.loop_indices, poly.vertices):
            p = gltf_de(me.vertices[vi].co)
            uv = (p.x, p.z) if ax == 1 else ((p.z, p.y) if ax == 0 else (p.x, p.y))
            uvl.data[li].uv = (uv[0] * s, uv[1] * s)

def separar_materiales(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    return [x for x in bpy.context.scene.objects if x.type == 'MESH']

def exportar(nombre, objs):
    """Exporta el conjunto a GLB (sin imágenes; materiales solo por nombre)."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{nombre}.glb', export_format='GLB', use_selection=True, export_yup=True,
                              export_vertex_color='ACTIVE', export_image_format='NONE', export_texcoords=True,
                              export_normals=True, export_materials='EXPORT', export_cameras=False, export_lights=False)

def construir(nombre, partes, uv, tris, ao_kw=None, nieve=None, flex=None, tris_por_material=None):
    """partes: lista de objetos (cada uno con su material en data.materials[0]).
    uv: {material: metros por unidad}. tris: presupuesto total. Exporta GLB y devuelve nº de triángulos."""
    u = unir(partes) if len(partes) > 1 else partes[0]
    if len(partes) > 1: u.name = nombre
    decimar(u, tris)
    ao = ao_vertices(u, **(ao_kw or {}))
    pintar(u, ao, nieve, flex)
    uv_caja(u, uv)
    objs = separar_materiales(u)
    exportar(nombre, objs)
    print(f'MODELO {nombre}: {tris_de(u)} tris (presupuesto {tris})')
    return tris_de(u)

def ph_gltf(asset, res='1k'):
    """Descarga (si falta) el glTF de un modelo de Poly Haven (CC0) con sus archivos incluidos; devuelve la ruta."""
    info = json.loads(subprocess.run(['curl', '-s', '-f', '-m', '60', f'https://api.polyhaven.com/files/{asset}'], capture_output=True, check=True).stdout)
    f = info['gltf'][res]['gltf']; d = os.path.join(WORK, 'ph', asset); ruta = os.path.join(d, f'{asset}.gltf')
    if not os.path.exists(ruta):
        os.makedirs(d, exist_ok=True); subprocess.run(['curl', '-s', '-f', '-m', '200', '-o', ruta, f['url']], check=True)
        for k, v in f['include'].items():
            p = os.path.join(d, k); os.makedirs(os.path.dirname(p), exist_ok=True)
            if not os.path.exists(p): subprocess.run(['curl', '-s', '-f', '-m', '200', '-o', p, v['url']], check=True)
    return ruta

def importar_ph(asset, altura, centrar=True, por_alto=False):
    """Importa un modelo de Poly Haven en una sola malla con transformaciones aplicadas, escalada a `altura` (m, mayor lado)."""
    bpy.ops.import_scene.gltf(filepath=ph_gltf(asset))
    objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o = unir(objs) if len(objs) > 1 else objs[0]
    for x in list(bpy.context.scene.objects):
        if x.type != 'MESH' and x.name != o.name: bpy.data.objects.remove(x, do_unlink=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    pts = [gltf_de(v.co) for v in o.data.vertices]
    ext = (max(p.y for p in pts) - min(p.y for p in pts)) if por_alto else max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))
    k = altura / ext
    for v in o.data.vertices: v.co *= k
    o.data.update()
    if centrar: centrar_base(o)
    return o

def cajas_glb(ruta):
    """Lee los accesores POSITION del GLB: límites reales en glTF (metros) por malla."""
    import struct
    with open(ruta, 'rb') as f: data = f.read()
    n = struct.unpack('<I', data[12:16])[0]; js = json.loads(data[20:20 + n])
    mn = [1e9] * 3; mx = [-1e9] * 3
    for m in js['meshes']:
        for pr in m['primitives']:
            a = js['accessors'][pr['attributes']['POSITION']]
            mn = [min(x, y) for x, y in zip(mn, a['min'])]; mx = [max(x, y) for x, y in zip(mx, a['max'])]
    return mn, mx

def verificar(nombre):
    """Reabre el GLB y comprueba materiales, UV, COLOR_0, triángulos y medidas (metros, glTF)."""
    ruta = f'{OUT}/{nombre}.glb'
    escena_nueva()
    bpy.ops.import_scene.gltf(filepath=ruta)
    tris = 0; mats = set(); uv = True; col = True
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        me = o.data; tris += tris_de(o); uv &= len(me.uv_layers) > 0; col &= len(me.color_attributes) > 0
        mats |= {m.name for m in me.materials if m}
    mn, mx = cajas_glb(ruta); d = [b - a for a, b in zip(mn, mx)]
    print(f'VERIFICA {nombre}: tris={tris} materiales={sorted(mats)} UV={uv} COLOR_0={col} '
          f'dimensiones x={d[0]:.1f} y={d[1]:.1f} z={d[2]:.1f} m, y_min={mn[1]:.2f} y_max={mx[1]:.2f}, '
          f'tamaño_glb={os.path.getsize(ruta) / 1024:.0f} KB')
    return {'tris': tris, 'mats': sorted(mats), 'uv': uv, 'col': col, 'dim': d, 'ymin': mn[1], 'ymax': mx[1]}
