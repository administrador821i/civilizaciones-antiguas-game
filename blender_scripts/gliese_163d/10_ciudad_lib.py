"""Librería común de la ciudad polar de Gliese 163 d (cúpulas, torres, bloques, ascensor...).

Convenciones del SPEC: metros, Y arriba, origen en el centro de la base (y=0 suelo), mirando a +Z.
Cada pieza se acumula por material (nombres exactos del contrato) y se exporta a GLB sin Draco:
- UV: proyección de caja en metros * escala del material (1 unidad = 1 repetición).
- COLOR_0: R = oclusión ambiental horneada (Cycles-like, rayos BVH a vértices),
           G = flexibilidad al viento (solo vegetación, 0 rígido .. 1 punta),
           B = nieve acumulada (caras hacia arriba, menos en huecos oscuros).
- Un objeto (malla) por material y por modelo.
Método de 02_arquitectura.py (gliese_trozo), adaptado a material por malla y a COLOR_0.B.
"""
import bpy, bmesh, math, random, json, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MATS = ['nieve', 'roca', 'hielo', 'panel', 'metal', 'metal_osc', 'hormigon', 'vidrio',
        'ventana', 'luz', 'luz_azul', 'jardin', 'conifera', 'corteza', 'escarcha', 'fachada', 'naranja', 'selva', 'agua_dulce']
# 1 repetición de fachada = 6 m (torres, bloques y barrio)
UVM = {'fachada': 1 / 6, 'nieve': .25, 'roca': .12, 'hielo': .10, 'panel': .20, 'metal': .5, 'metal_osc': .5,
       'hormigon': .25, 'jardin': .3, 'conifera': .3, 'corteza': .5, 'escarcha': .3}
VEG = ('jardin', 'conifera', 'escarcha')
TAU = math.tau
# 'caja' (proyección por eje dominante) o 'constante' (escala de textura igual en muros y cubiertas)
UV_MODO = 'constante'   # las piezas de la ciudad usan la misma escala en muros y cubiertas


def ico(sub):
    """icosfera unitaria: (verts, caras) con subdivisión por punto medio normalizado"""
    t = (1 + 5 ** .5) / 2
    V = [Vector(p).normalized() for p in [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t),
                                         (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6),
         (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        cache = {}; NF = []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                V.append(((V[a] + V[b]) * .5).normalized()); cache[k] = len(V) - 1
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            NF += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = NF
    return [tuple(v) for v in V], F


def to_bl(p):
    """Y-up del SPEC -> coordenadas Blender (Z-up) que el exportador convierte a Y-up sin girar"""
    return (p[0], -p[2], p[1])


class Pieza:
    def __init__(s, name, flexmax=1.0):
        s.name = name; s.flexmax = flexmax
        s.t = {m: [] for m in MATS}   # triángulos por material: lista de (p0,p1,p2) en Y-up

    # ---- primitivas ----
    def tri(s, m, a, b, c):
        s.t[m].append((tuple(a), tuple(b), tuple(c)))

    def quad(s, m, a, b, c, d):
        s.tri(m, a, b, c); s.tri(m, a, c, d)

    def grid(s, m, P):
        """rejilla de puntos P[i][j] (i fila) -> dos triángulos por celda"""
        for i in range(len(P) - 1):
            for j in range(len(P[0]) - 1):
                s.quad(m, P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j])

    def lathe(s, m, prof, n=40, cx=0.0, cz=0.0, rf=None, a0=0.0, a1=TAU):
        """superficie de revolución; prof = [(r, y)] de abajo a arriba"""
        P = []
        for r, y in prof:
            row = []
            for j in range(n + 1):
                a = a0 + (a1 - a0) * j / n; R = r * (rf(a) if rf else 1.0)
                row.append((cx + math.cos(a) * R, y, cz + math.sin(a) * R))
            P.append(row)
        s.grid(m, P)

    def disco(s, m, c, r, n=32, up=True):
        cen = (c[0], c[1], c[2]); ring = [(c[0] + math.cos(a / n * TAU) * r, c[1], c[2] + math.sin(a / n * TAU) * r) for a in range(n)]
        for k in range(n):
            a, b = ring[k], ring[(k + 1) % n]
            s.tri(m, cen, b, a) if up else s.tri(m, cen, a, b)

    def cilindro(s, m, c, r, h, n=12, tapa=True):
        s.lathe(m, [(r, c[1]), (r, c[1] + h)], n, c[0], c[2])
        if tapa:
            s.disco(m, (c[0], c[1] + h, c[2]), r, n, True); s.disco(m, (c[0], c[1], c[2]), r, n, False)

    def tubo(s, m, pts, rad, n=6, tapa=True):
        """tubo a lo largo de una polilínea con marco de transporte paralelo; rad(t) o número"""
        pts = [Vector(p) for p in pts]; k = len(pts); up = Vector((0, 1, 0)); u = None; R = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, k - 1)] - pts[max(i - 1, 0)]).normalized()
            if u is None:
                u = d.cross(up)
                if u.length < .05: u = d.cross(Vector((1, 0, 0)))
                u = u.normalized()
            u = (u - d * u.dot(d)).normalized(); w = d.cross(u)
            r = rad(i / (k - 1)) if callable(rad) else rad
            R.append([tuple(p + (u * math.cos(q / n * TAU) + w * math.sin(q / n * TAU)) * r) for q in range(n + 1)])
        s.grid(m, R)

    def pala(s, m, perfil, az, n=1):
        """contrafuerte de sección rectangular en el acimut az: perfil = [(r exterior, y, ancho, grosor)] de abajo arriba"""
        d, t = (math.cos(az), math.sin(az)), (-math.sin(az), math.cos(az)); E, I = [], []
        for r, y, w, g in perfil:
            fila = lambda q: [(d[0] * q + t[0] * w * (j / n - .5), y, d[1] * q + t[1] * w * (j / n - .5)) for j in range(n + 1)]
            E.append(fila(r)); I.append(fila(r - g))
        s.grid(m, E); s.grid(m, [f[::-1] for f in I])
        s.grid(m, [[i[0], e[0]] for i, e in zip(I, E)]); s.grid(m, [[e[-1], i[-1]] for i, e in zip(I, E)])
        s.quad(m, E[-1][0], E[-1][-1], I[-1][-1], I[-1][0])

    def caja(s, m, c, sz, ang=0.0):
        """caja orientada en Y (rotación alrededor de Y)"""
        hx, hy, hz = sz[0] / 2, sz[1] / 2, sz[2] / 2; ca, sa = math.cos(ang), math.sin(ang)

        def w(x, y, z): return (c[0] + x * ca + z * sa, c[1] + y, c[2] - x * sa + z * ca)
        v = [w(x, y, z) for x in (-hx, hx) for y in (-hy, hy) for z in (-hz, hz)]
        idx = lambda i, j, k: i * 4 + j * 2 + k
        F = [((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)),
             ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), ((0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)),
             ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)), ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1))]
        for q in F:
            p = [v[idx(*e)] for e in q]; s.quad(m, *p)

    def prisma(s, m, poligono, y0, y1):
        """prisma de contorno poligonal (convexo) con tapas"""
        n = len(poligono)
        for k in range(n):
            a, b = poligono[k], poligono[(k + 1) % n]
            s.quad(m, (a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]))
        c = (sum(p[0] for p in poligono) / n, sum(p[1] for p in poligono) / n)
        for k in range(1, n - 1):
            s.tri(m, (poligono[0][0], y1, poligono[0][1]), (poligono[k][0], y1, poligono[k][1]), (poligono[k + 1][0], y1, poligono[k + 1][1]))
            s.tri(m, (poligono[0][0], y0, poligono[0][1]), (poligono[k + 1][0], y0, poligono[k + 1][1]), (poligono[k][0], y0, poligono[k][1]))

    def rect_redondeado(s, a, b, r, seg=4):
        """contorno de rectángulo con esquinas redondeadas (lista de (x,z)) entre (-a,-b) y (a,b)"""
        P = []
        for cx, cz, a0 in ((a - r, b - r, 0), (-a + r, b - r, 90), (-a + r, -b + r, 180), (a - r, -b + r, 270)):
            for k in range(seg + 1):
                t = math.radians(a0 + 90 * k / seg); P.append((cx + math.cos(t) * r, cz + math.sin(t) * r))
        return P

    def tejado_dos_aguas(s, m, x0, x1, z0, z1, y0, h):
        """tejado a dos aguas con cumbrera a lo largo de X; faldones entre z0 y z1 a altura y0 + h"""
        zc = (z0 + z1) / 2
        s.quad(m, (x0, y0, z0), (x1, y0, z0), (x1, y0 + h, zc), (x0, y0 + h, zc))
        s.quad(m, (x0, y0 + h, zc), (x1, y0 + h, zc), (x1, y0, z1), (x0, y0, z1))
        s.tri(m, (x0, y0, z0), (x0, y0 + h, zc), (x0, y0, z1))
        s.tri(m, (x1, y0, z0), (x1, y0, z1), (x1, y0 + h, zc))

    def esfera(s, m, c, r, sub=2, sc=(1, 1, 1)):
        V, F = ico(sub)
        P = [(c[0] + v[0] * r * sc[0], c[1] + v[1] * r * sc[1], c[2] + v[2] * r * sc[2]) for v in V]
        for a, b, cc in F: s.tri(m, P[a], P[b], P[cc])

    def monton_nieve(s, c, rx, rz, h, n=14, sub=0):
        """montón de nieve (semielipsoide con borde irregular)"""
        prof = []
        for k in range(1, 6):
            t = k / 6; prof.append((rx * math.sqrt(max(0, 1 - t * t)), h * t))
        ruido = random.Random(int(c[0] * 97 + c[2] * 13) & 0xffff)
        pl = [(0, 0)]
        P = []
        for i, (r, y) in enumerate([(rx, 0.0)] + prof + [(0.0, h)]):
            row = []
            for j in range(n + 1):
                a = j / n * TAU; k = 1 + .18 * math.sin(3 * a + i) + .1 * ruido.uniform(-1, 1)
                row.append((c[0] + math.cos(a) * r * k, c[1] + y, c[2] + math.sin(a) * r * rz / rx * k))
            P.append(row)
        s.grid('nieve', P)

    def ventisquero(s, pts, ancho, alto, semilla=1, sgn=1.0, cerrado=True, M=5):
        """talud de nieve continuo pegado al muro: en el borde (u=0) mide alto*ruido, y muere a ras de suelo
        a 'ancho' m hacia fuera (sgn=+1 normal izquierda, -1 derecha). pts: polilínea (x, z) sin repetir el primero."""
        rnd = random.Random(semilla); n = len(pts)
        r0 = [rnd.uniform(.55, 1.2) for _ in range(n)]
        r0 = [(r0[i - 1] + 2 * r0[i] + r0[(i + 1) % n]) / 4 if cerrado or 0 < i < n - 1 else r0[i] for i in range(n)]
        r1 = [rnd.uniform(.85, 1.15) for _ in range(n)]
        cols = []
        for i in range(n):
            a = pts[(i - 1) % n] if cerrado or i > 0 else pts[i]; b = pts[(i + 1) % n] if cerrado or i < n - 1 else pts[i]
            tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1.0
            cols.append((-tz / l * sgn, tx / l * sgn))
        idx = list(range(n)) + ([0] if cerrado else [])
        filas = []
        for k in range(M + 1):
            u = k / M; fila = []
            for i in idx:
                nx, nz = cols[i]; d = ancho * u * (.85 + .3 * r0[i] * (1 - u))
                y = 0.0 if k == M else alto * r0[i] * r1[i] * (1 - u) ** 1.6
                fila.append((pts[i][0] + nx * d, y, pts[i][1] + nz * d))
            filas.append(fila)
        s.grid('nieve', filas)

    def loft_x(s, m, xs, seccion):
        """sección cerrada en el plano YZ (seccion(x) -> [(y, z)], último punto = primero) barrida a lo largo de X"""
        filas = []
        for x in xs:
            pts = seccion(x)
            filas.append([(x, y, z) for y, z in pts])
        s.grid(m, filas)

    def rueda_z(s, m, c, r, w, n=14):
        """rueda de oruga con eje en Z: cilindro de radio r y ancho w centrado en c"""
        ring = [(c[0] + math.cos(k / n * TAU) * r, c[1] + math.sin(k / n * TAU) * r) for k in range(n)]
        z0, z1 = c[2] - w / 2, c[2] + w / 2
        for k in range(n):
            a, b = ring[k], ring[(k + 1) % n]
            s.quad(m, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1))
            s.tri(m, (c[0], c[1], z1), (a[0], a[1], z1), (b[0], b[1], z1))
            s.tri(m, (c[0], c[1], z0), (b[0], b[1], z0), (a[0], a[1], z0))

    def tubo_cerrado(s, m, pts, rad, n=6):
        """tubo a lo largo de un bucle cerrado (pts sin repetir el primero)"""
        s.tubo(m, list(pts) + [pts[0], pts[1]], rad, n=n, tapa=False)


# ---------- exportación ----------

def _limpia():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _uv_constante(p, n, sc):
    """cubiertas casi horizontales: planar XY; muros y pendientes: distancia horizontal y altura (Z de Blender)"""
    if abs(n[2]) >= .9: return (p[0] * sc, p[1] * sc)
    l = math.hypot(n[0], n[1]) or 1.0
    hx, hy = -n[1] / l, n[0] / l
    return ((p[0] * hx + p[1] * hy) * sc, p[2] * sc)


def exporta(pieza, out_dir, rayos=24, semilla=3):
    """Escribe out_dir/<name>.glb con materiales por nombre, UV de caja y COLOR_0 (AO, flex, nieve)."""
    _limpia()
    R = np.random.default_rng(semilla)
    D = R.normal(size=(rayos, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    # BVH global (sin vidrio) para la oclusión
    tv, tf = [], []
    for m in MATS:
        if m == 'vidrio': continue
        for a, b, c in pieza.t[m]:
            k = len(tv); tv += [to_bl(a), to_bl(b), to_bl(c)]; tf.append((k, k + 1, k + 2))
    bvh = BVHTree.FromPolygons([Vector(v) for v in tv], tf) if tf else None
    total = 0
    for mi, mn in enumerate(MATS):
        tris = pieza.t[mn]
        if not tris: continue
        vid = {}; co = []; faces = []
        for t in tris:
            idx = []
            for p in t:
                bp = to_bl(p); key = tuple(round(x, 4) for x in bp)
                if key not in vid: vid[key] = len(co); co.append(bp)
                idx.append(vid[key])
            if len(set(idx)) == 3: faces.append(idx)
        me = bpy.data.meshes.new(mn); me.from_pydata(co, [], faces); me.update()
        # el orden de los triángulos no es coherente (lathe, grid y tubo salen hacia dentro): se recalculan
        # las normales hacia fuera; sin esto las cubiertas y el cristal se ven negros y los muros invertidos
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        # normales por vértice (área ponderada) y UV
        N = np.zeros((len(co), 3))
        uv = me.uv_layers.new(name='UVMap')
        sc = UVM.get(mn, .25)
        for poly in me.polygons:
            n = poly.normal; ax = max(range(3), key=lambda i: abs(n[i])); a_, b_ = [i for i in range(3) if i != ax]
            for li, vi in zip(range(poly.loop_start, poly.loop_start + poly.loop_total), poly.vertices):
                c_ = me.vertices[vi].co
                if UV_MODO != 'constante':
                    uv.data[li].uv = (c_[a_] * sc, c_[b_] * sc)
                N[vi] += np.array(n) * poly.area
        ln = np.linalg.norm(N, axis=1); ln[ln == 0] = 1; N /= ln[:, None]
        if UV_MODO == 'constante':
            # UV según la normal media del vértice: las caras que lo comparten coinciden y el exportador no duplica vértices
            for poly in me.polygons:
                for li, vi in zip(range(poly.loop_start, poly.loop_start + poly.loop_total), poly.vertices):
                    # la fachada usa la normal de la cara: con la media del vértice la retícula se inclina en las esquinas
                    nrm = poly.normal if mn == 'fachada' else N[vi]
                    uv.data[li].uv = _uv_constante(me.vertices[vi].co, nrm, sc)
        colores = np.zeros((len(co), 4)); colores[:, 3] = 1
        for vi, (p, n) in enumerate(zip(co, N)):
            ao = 1.0; hit = 0.0
            if bvh is not None and mn not in ('luz', 'luz_azul', 'vidrio', 'ventana'):
                o = Vector(p) + Vector(n) * .03
                for d in D:
                    q = d + n * .9; q /= np.linalg.norm(q)
                    loc, nn, ix, dist = bvh.ray_cast(o, Vector(q), 4.0)
                    if loc is not None: hit += 1 - (dist / 4.0) ** .8 * .95
                ao = max(.15, 1 - hit / rayos * 1.1)
            elif mn in ('luz', 'luz_azul', 'ventana', 'vidrio'):
                ao = 1.0
            # nieve: caras hacia arriba; menos en huecos oscuros
            if mn == 'nieve': nieve = 1.0
            else:
                nieve = min(1, max(0, (n[2] - .42) / .4)) * (.35 + .65 * ao) if mn not in ('vidrio', 'luz', 'luz_azul', 'ventana', 'selva', 'agua_dulce') else 0.0
            if mn in VEG:
                flex = min(1, max(0, p[2] / pieza.flexmax)) ** 1.2
            else:
                flex = 0.0
            # la nieve de tejados y montones no se oscurece por los equipos cercanos (salía negra en el juego)
            if mn == 'nieve': ao = max(ao, .7)
            colores[vi, :3] = (ao, flex, nieve)
        # nota: en Blender Z es la altura (n[2] = y de SPEC)
        if mn == 'jardin': colores[:, 0] *= .9    # el jardín debe verse verde vivo: la oclusión no lo apaga (antes .55)
        c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        c.data.foreach_set('color', colores.astype('f4').ravel())
        for p in me.polygons: p.use_smooth = mn not in ('ventana', 'luz', 'luz_azul')
        me.set_sharp_from_angle(angle=math.radians(38))
        mt = bpy.data.materials.new(mn); mt.use_nodes = True; mt.use_backface_culling = False; nt = mt.node_tree
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        nt.links.new(vc.outputs[0], nt.nodes['Principled BSDF'].inputs[0])
        me.materials.append(mt)
        o = bpy.data.objects.new(pieza.name + '__' + mn, me); bpy.context.scene.collection.objects.link(o)
        total += sum(len(p.vertices) - 2 for p in me.polygons)
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, pieza.name + '.glb'), export_format='GLB', export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True)
    ruta = os.path.join(out_dir, pieza.name + '.glb')
    print(f'PIEZA {pieza.name}: {total} triangulos, {os.path.getsize(ruta)/1024:.0f} KB')
    return total


def ejecuta(construcciones, argv):
    """argv: carpeta_salida [pieza ...]; construcciones: dict nombre -> función sin argumentos"""
    out = argv[0] if argv else os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'blender', 'gliese_163d')
    only = argv[1:]
    for k, f in construcciones.items():
        if not only or k in only:
            exporta(f(), out)
