"""Reabre los GLB de la ciudad y comprueba triángulos, altura, base, materiales, UV y COLOR_0 frente al SPEC.
Uso: blender -b --python 10_ciudad_verifica.py -- carpeta_glb"""
import bpy, sys, os

DIR = sys.argv[sys.argv.index('--') + 1]
# nombre: (triángulos máximos, altura esperada en m o None)
PRESUPUESTO = {
    'cupula_grande': (22000, None), 'cupula': (22000, None),
    'torre_a': (22000, 96), 'torre_b': (22000, 74), 'torre_c': (22000, 58),
    'bloque_a': (10000, 24), 'bloque_b': (10000, 16),
    'ascensor': (18000, 700), 'torre_control': (8000, 42),
    'modulo_a': (8000, None), 'modulo_b': (8000, None), 'pasarela': (2500, None),
    'trinchera': (14000, None), 'torre_ventilacion': (8000, 60), 'estacion_orugas': (14000, None),
    'puente': (8000, None), 'plataforma': (4000, 0.6), 'barrio': (12000, None),
    # mundo frío: componentes de 11_ciudad_frio.py (alturas de la lámina; límite de tamaño 350 KB)
    'faro': (9000, 18.0), 'puente_arco': (9000, None), 'bloque_habitacional': (8000, 12.0),
    'cupula_refugio': (9000, 8.5), 'farola_hielo': (1500, 2.5), 'oruga': (4000, None)}
NUEVOS = {'faro', 'puente_arco', 'bloque_habitacional', 'cupula_refugio', 'farola_hielo', 'oruga'}
TAM_MAX = 350 * 1024
MATS_OK = {'nieve', 'roca', 'hielo', 'panel', 'metal', 'metal_osc', 'hormigon', 'vidrio', 'ventana', 'luz',
           'luz_azul', 'jardin', 'conifera', 'corteza', 'escarcha', 'fachada'}
fallos = []
total = 0
# texturas de los materiales: webp no vacío (un archivo a 0 bytes rompe los renders)
for base in ('fachada', 'nieve', 'panel', 'metal', 'metal_osc', 'hormigon', 'roca', 'hielo', 'corteza', 'jardin'):
    for sufijo in (('',) if base == 'jardin' else ('', '_n')):   # el atlas jardin no lleva normal
        ruta_t = os.path.join(DIR, base + sufijo + '.webp')
        if not os.path.exists(ruta_t) or os.path.getsize(ruta_t) == 0:
            fallos.append(f'textura vacía o falta: {base}{sufijo}.webp')
for extra in ('fachada_e.webp',):
    if not os.path.exists(os.path.join(DIR, extra)) or os.path.getsize(os.path.join(DIR, extra)) == 0:
        fallos.append(f'textura vacía o falta: {extra}')
for nombre, (maxtri, alto) in PRESUPUESTO.items():
    ruta = os.path.join(DIR, nombre + '.glb')
    if not os.path.exists(ruta):
        fallos.append(f'{nombre}: falta el GLB'); continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ruta)
    tri = 0; zmin = 1e9; zmax = -1e9; mats = set(); ok_uv = True; ok_col = True
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        me = o.data
        tri += sum(len(p.vertices) - 2 for p in me.polygons)
        for v in me.vertices:
            w = o.matrix_world @ v.co
            zmin = min(zmin, w.z); zmax = max(zmax, w.z)
        for sl in o.material_slots:
            if sl.material: mats.add(sl.material.name.split('.')[0])
        if not me.uv_layers: ok_uv = False
        if not me.color_attributes: ok_col = False
    alto_real = zmax                                  # altura sobre el suelo (y=0); las bases bajan a -1.5
    total += os.path.getsize(ruta)
    raros = mats - MATS_OK
    print(f'{nombre:18s} tri={tri:6d}/{maxtri:<6d} alto={alto_real:7.1f} base={zmin:6.2f} uv={ok_uv} color0={ok_col} mats={sorted(mats)}')
    if tri > maxtri: fallos.append(f'{nombre}: {tri} triangulos > {maxtri}')
    if alto is not None and abs(alto_real - alto) > max(1.0, .03 * alto):
        fallos.append(f'{nombre}: altura {alto_real:.1f} m, SPEC {alto} m')
    if raros: fallos.append(f'{nombre}: materiales fuera del contrato {sorted(raros)}')
    if not ok_uv or not ok_col: fallos.append(f'{nombre}: falta UV o COLOR_0')
    # sin imágenes ni Draco en el GLB (cabecera JSON)
    import json, struct
    with open(ruta, 'rb') as fh:
        _, _, _ = struct.unpack('<4sII', fh.read(12)); lon = struct.unpack('<I', fh.read(4))[0]; fh.read(4)
        js = json.loads(fh.read(lon).decode('utf-8'))
    if 'images' in js or any('draco' in e for e in js.get('extensionsUsed', [])):
        fallos.append(f'{nombre}: lleva imágenes o Draco')
    if nombre in NUEVOS and os.path.getsize(ruta) > TAM_MAX:
        fallos.append(f'{nombre}: {os.path.getsize(ruta)/1024:.0f} KB > 350 KB')
    if nombre in NUEVOS and zmin < -2.0: fallos.append(f'{nombre}: base bajo y=-2 ({zmin:.2f})')
print(f'TOTAL GLB {total/1024/1024:.2f} MB')
print('FALLOS:' if fallos else 'SIN FALLOS DE PRESUPUESTO', *fallos, sep='\n  ')
