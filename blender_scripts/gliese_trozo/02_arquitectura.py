"""Arquitectura del trozo de Gliese 667 C c: 3 torres árbol, 3 bloques aterrazados, cúpula geodésica y puente.
Se modela en coordenadas del juego (Y arriba) y se exporta a GLB con AO por vértice (COLOR_0).
Los puntos de plantado (jardineras, cornisas, jardín interior) salen en anclas.json.
Uso: python 02_arquitectura.py carpeta_salida [pieza ...]"""
import bpy, sys, math, random, json, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = sys.argv[1]; ONLY = sys.argv[2:]
MATS = ['blanco', 'fachada', 'metal', 'piedra', 'tierra', 'vidrio', 'luz']
T = math.tau

class Piece:
    def __init__(s, name): s.name = name; s.v = []; s.uv = []; s.f = []; s.m = []; s.anch = []
    def quadgrid(s, P, mat, uv=None, closed=False, flip=False):
        """P: rejilla [i][j] de puntos; uv en metros"""
        n, k = len(P), len(P[0]); b = len(s.v); mi = MATS.index(mat)
        for i in range(n):
            for j in range(k):
                s.v.append(P[i][j]); s.uv.append(uv[i][j] if uv else (0, 0))
        for i in range(n - 1):
            for j in range(k - 1):
                q = (b + i * k + j, b + i * k + j + 1, b + (i + 1) * k + j + 1, b + (i + 1) * k + j)
                s.f.append(q[::-1] if flip else q); s.m.append(mi)
    def lathe(s, prof, mat, rf=lambda a: 1.0, cx=0, cz=0, n=72, a0=0, a1=T, flip=False):
        """prof: [(r,y)] de dentro/abajo a fuera/arriba; rf deforma el radio por ángulo"""
        P, U = [], []; L = 0
        for i, (r, y) in enumerate(prof):
            if i: L += math.hypot(r - prof[i - 1][0], y - prof[i - 1][1])
            row, ur = [], []
            for j in range(n + 1):
                a = a0 + (a1 - a0) * j / n; R = r * rf(a)
                row.append((cx + math.cos(a) * R, y, cz + math.sin(a) * R)); ur.append((a * max(1, prof[len(prof) // 2][0]), L))
            P.append(row); U.append(ur)
        s.quadgrid(P, mat, U, flip=not flip)
    def tube(s, pts, rad, mat, n=8, cap=True):
        P, U = [], []; m = len(pts); L = 0
        pts = [Vector(p) for p in pts]; up = Vector((0, 1, 0)); u = None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]).normalized()
            if u is None:
                u = d.cross(up); u = u.normalized() if u.length > .05 else Vector((1, 0, 0))
            u = (u - d * u.dot(d)).normalized(); w = d.cross(u); r = rad(i / (m - 1)) if callable(rad) else rad
            if i: L += (p - pts[i - 1]).length
            P.append([tuple(p + (u * math.cos(k / n * T) + w * math.sin(k / n * T)) * r) for k in range(n + 1)])
            U.append([(k / n * T * r, L) for k in range(n + 1)])
        s.quadgrid(P, mat, U)
    def box(s, c, sz, mat, ang=0.0):
        x, y, z = sz[0] / 2, sz[1] / 2, sz[2] / 2; ca, sa = math.cos(ang), math.sin(ang)
        def w(px, py, pz): return (c[0] + px * ca - pz * sa, c[1] + py, c[2] + px * sa + pz * ca)
        for ax in (((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 1, 0), (0, 0, -1)), ((0, 0, 1), (0, 1, 0), (-1, 0, 0)),
                   ((0, 0, -1), (0, 1, 0), (1, 0, 0)), ((1, 0, 0), (0, 0, -1), (0, 1, 0)), ((1, 0, 0), (0, 0, 1), (0, -1, 0))):
            a, b_, nn = ax; P, U = [], []
            for i in (-1, 1):
                r, q = [], []
                for j in (-1, 1):
                    p = [a[k] * j * (x, y, z)[k] + b_[k] * i * (x, y, z)[k] + nn[k] * (x, y, z)[k] for k in range(3)]
                    r.append(w(*p)); q.append((j * sum(abs(a[k]) * (x, y, z)[k] for k in range(3)), i * sum(abs(b_[k]) * (x, y, z)[k] for k in range(3))))
                P.append(r); U.append(q)
            s.quadgrid(P, mat, U)
    def anchor(s, kind, p, sc=1.0, ang=0.0): s.anch.append([kind, *[round(float(q), 3) for q in p], round(sc, 3), round(ang, 3)])

    def export(s):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        V = np.array(s.v, 'f8'); B = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)
        bvh = BVHTree.FromPolygons([Vector(b) for b in B], [f for f, m in zip(s.f, s.m) if MATS[m] != 'vidrio'])
        # normales por vértice (ponderadas por área) para el muestreo de AO
        N = np.zeros_like(B)
        for f in s.f:
            a, b, c, d = (B[i] for i in (*f, f[-1])[:4]); nn = np.cross(c - a, d - b)
            for i in f: N[i] += nn
        ln = np.linalg.norm(N, axis=1); ln[ln == 0] = 1; N /= ln[:, None]
        R = np.random.default_rng(3); D = R.normal(size=(28, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
        ao = np.ones(len(B))
        for i, (p, n) in enumerate(zip(B, N)):
            o = Vector(p + n * .03); h = 0.0; w = 0.0
            for d in D:
                q = n * 1.02 + d; q /= np.linalg.norm(q)
                hit = bvh.ray_cast(o, Vector(q), 5.0); w += 1
                if hit[0] is not None: h += 1 - (hit[3] / 5.0) ** .7
                elif q[2] < 0 and p[2] + q[2] * 5 < 0: h += .5
            ao[i] = max(.12, 1 - h / w * 1.05)
        for mi, mn in enumerate(MATS):
            fs = [f for f, m in zip(s.f, s.m) if m == mi]
            if not fs: continue
            used = sorted({i for f in fs for i in f}); mp = {u: k for k, u in enumerate(used)}
            me = bpy.data.meshes.new(mn); me.from_pydata([tuple(B[u]) for u in used], [], [tuple(mp[i] for i in f) for f in fs])
            uv = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', li)
            uv.data.foreach_set('uv', np.array([s.uv[used[i]] for i in li], 'f').ravel())
            c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            c.data.foreach_set('color', np.array([[ao[u]] * 3 + [1] for u in used], 'f').ravel())
            for p in me.polygons: p.use_smooth = mn not in ('vidrio',)
            if mn != 'vidrio':
                me.set_sharp_from_angle(angle=math.radians(38))
            mt = bpy.data.materials.new(mn); mt.use_nodes = True; nt = mt.node_tree
            vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; nt.links.new(vc.outputs[0], nt.nodes['Principled BSDF'].inputs[0])
            me.materials.append(mt); o = bpy.data.objects.new(s.name + '__' + mn, me); bpy.context.scene.collection.objects.link(o)
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/{s.name}.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
        json.dump(s.anch, open(f'{OUT}/{s.name}.json', 'w'), separators=(',', ':'))
        print('PIEZA', s.name, len(s.v), 'verts', len(s.f) * 2, 'tris', len(s.anch), 'anclas')

def terraza(P, y, r, rf, cx, cz, h, R, inset, dens=1.0, top=False, trees=0.0, n=72):
    """un piso: losa con canto redondeado, jardinera, fachada acristalada retranqueada, montantes y barandilla"""
    t = .34
    P.lathe([(r * .3, y - t), (r - .5, y - t), (r - .12, y - t * .85), (r, y - t * .4), (r, y + .02), (r - .05, y + .12), (r - .16, y + .14), (r - .22, y + .05)], 'blanco', rf, cx, cz, n)
    P.lathe([(r - .22, y + .05), (r - .95, y + .05)], 'tierra', rf, cx, cz, n)
    P.lathe([(r - .95, y + .05), (r - .95, y + .30), (r - 1.05, y + .30), (r - 1.05, y)], 'blanco', rf, cx, cz, n)
    P.lathe([(r - 1.05, y), (r * .3 if not top else 0.0, y)], 'piedra', rf, cx, cz, n)
    if not top:
        w = r - inset
        P.lathe([(w, y), (w, y + h - t)], 'fachada', rf, cx, cz, n)
        k = max(10, int(T * w / 1.25))
        for i in range(k):
            a = i / k * T; q = w * rf(a) + .05
            P.box((cx + math.cos(a) * q, y + (h - t) / 2, cz + math.sin(a) * q), (.13, h - t, .07), 'blanco', a)
    k = int(T * r / .62 * dens); ph = R.random() * 9
    for i in range(k):
        a = (i + R.random() * .7) / k * T
        bunch = .55 + .45 * math.sin(a * 3 + ph) * math.sin(a * 5 + ph * 2)
        if R.random() > .5 + bunch * .6: continue
        q = (r - R.uniform(.35, .8)) * rf(a); p = (cx + math.cos(a) * q, y + .02, cz + math.sin(a) * q)
        P.anchor(0, p, R.uniform(.55, .95) * (.75 + bunch * .55), a)
        if R.random() < .62:
            e = (r - .02) * rf(a); P.anchor(1, (cx + math.cos(a) * e, y + .16, cz + math.sin(a) * e), R.uniform(.55, 1.25) * (.6 + bunch * .6), a)
        if R.random() < trees: P.anchor(2, p, R.uniform(.22, .34), a)

def torre(name, H, r0, r1, floors, seed, twist, lobes, amp, strut_r):
    P = Piece(name); R = random.Random(seed)
    ys = [0.55]; g = 1.0
    hs = [1.22 - .5 * i / floors for i in range(floors)]; k = (H * .86) / sum(hs)
    for h in hs: ys.append(ys[-1] + h * k)
    P.lathe([(r0 + 2.2, -.8), (r0 + 2.2, .18), (r0 + 2.0, .28), (r0 + .9, .28), (r0 + .9, .52), (0, .52)], 'piedra', n=72)
    for i in range(floors):
        t = i / (floors - 1); base = r1 + (r0 - r1) * (1 - t) ** 1.25
        r = base * (1 + (.16 if i % 3 == 1 else -.03 if i % 3 == 0 else .07)) + (.0 if i else .3)
        ph = twist * i
        rf = lambda a, ph=ph: 1 + amp * math.cos(lobes * (a - ph))
        terraza(P, ys[i], r, rf, 0, 0, ys[i + 1] - ys[i], R, min(1.7, r * .36), 1.0, i == floors - 1, .05 if t < .8 else 0, 60 if r > 5 else 44)
    # costillas exteriores trenzadas que nacen del suelo y abrazan la torre hasta la aguja
    top = ys[floors - 1]
    for s_ in range(5):
        for dr in (1,) if s_ % 2 else (1, -1):
            pts = []; a0 = s_ / 5 * T + .3
            for j in range(40):
                t = j / 39; y = -.6 + (top + 3.2) * t
                base = r1 + (r0 - r1) * (1 - t) ** 1.25
                rr = base * 1.20 + strut_r * (1 - t) ** 3.2 + .25
                a = a0 + dr * t * 1.35; pts.append((math.cos(a) * rr, y, math.sin(a) * rr))
            P.tube(pts, lambda t: .42 * (1 - t) + .13, 'blanco', 8)
            for j in range(5, 34, 2):
                if R.random() < .5: P.anchor(0, pts[j], R.uniform(.35, .65), a0)
    # aguja: láminas de cristal y metal
    for s_ in range(6):
        a = s_ / 6 * T; hh = H - top - 1 if s_ % 2 == 0 else (H - top) * .62
        pts = [(math.cos(a + t * .5) * r1 * .75 * (1 - t) ** .8, top + hh * t, math.sin(a + t * .5) * r1 * .75 * (1 - t) ** .8) for t in [i / 10 for i in range(11)]]
        P.tube(pts, lambda t: .16 * (1 - t) + .03, 'metal', 6)
        w = [((x * .55), y, z * .55) for x, y, z in pts]
        P.quadgrid([[p, q] for p, q in zip(pts, w)], 'vidrio', [[(0, i), (1, i)] for i in range(11)])
    P.tube([(0, top, 0), (0, H + 1.5, 0)], lambda t: .22 * (1 - t) + .03, 'metal', 8)
    for i in range(46):
        a = R.random() * T; q = (r0 + R.uniform(1.0, 2.1)); P.anchor(4 if i % 3 == 0 else 0, (math.cos(a) * q, .25, math.sin(a) * q), R.uniform(.7, 1.2), a)
    return P

def bloque(name, floors, r, seed, squash):
    P = Piece(name); R = random.Random(seed); h = 3.05; y = .5
    P.lathe([(r + 1.4, -.8), (r + 1.4, .15), (r + 1.2, .26), (r + .5, .26), (r + .5, .48), (0, .48)], 'piedra', n=80)
    for i in range(floors + 1):
        a0 = R.random() * T; off = .55 if i else 0
        rr = r * (1.0 + (.10 if i % 2 else -.06)) * (1 - .035 * i) * (.92 if i == floors else 1)
        ph = R.random() * T; rf = lambda a, ph=ph: 1 + squash * math.cos(2 * (a - ph)) + .02 * math.cos(3 * a + ph)
        terraza(P, y, rr, rf, math.cos(a0) * off, math.sin(a0) * off, h, R, 1.75, 1.05, i == floors, .035 if i < floors else .10, 80)
        if i == floors:
            for _ in range(70):
                a = R.random() * T; q = math.sqrt(R.random()) * (rr - 1.4); P.anchor(R.choice([0, 0, 4, 2]) if _ > 9 else 2, (math.cos(a) * q, y, math.sin(a) * q), 1, a)
                P.anch[-1][4] = R.uniform(.28, .46) if P.anch[-1][0] == 2 else R.uniform(.7, 1.15)
        y += h
    for i in range(60):
        a = R.random() * T; q = r + R.uniform(.7, 1.3); P.anchor(4 if i % 2 else 0, (math.cos(a) * q, .24, math.sin(a) * q), R.uniform(.7, 1.15), a)
    return P

def cupula():
    P = Piece('cupula'); R = random.Random(9); RD = 9.0; Y0 = .9
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    keep = [f for f in bm.faces if f.calc_center_median().z > .02]; pos = {}
    def pt(v):
        if v.index not in pos:
            q = v.co.normalized(); z = q.z
            edge = any(f not in ks for f in v.link_faces)
            if edge: z = 0; l = math.hypot(q.x, q.y); q = Vector((q.x / l, q.y / l, 0))
            pos[v.index] = (q.x * RD, Y0 + z * RD * .98, q.y * RD)
        return pos[v.index]
    ks = set(keep)
    portal = lambda p: p[2] > RD * .8 and abs(p[0]) < 1.5 and p[1] < Y0 + 2.7
    edges = set()
    for f in keep:
        p = [pt(v) for v in f.verts]; c = tuple(sum(q[k] for q in p) / 3 for k in range(3))
        if portal(c): continue
        b = len(P.v); P.v += [p[0], p[1], p[2]]; P.uv += [(0, 0)] * 3
        n = (Vector(p[1]) - Vector(p[0])).cross(Vector(p[2]) - Vector(p[0]))
        fc = (b, b + 1, b + 2) if n.dot(Vector(c) - Vector((0, Y0, 0))) > 0 else (b, b + 2, b + 1)
        P.f.append(fc); P.m.append(MATS.index('vidrio'))
        for e in f.edges: edges.add(e)
    for e in edges:
        a, b = pt(e.verts[0]), pt(e.verts[1]); P.tube([a, b], .058, 'blanco', 6)
        P.tube([tuple(Vector(a) * .992 + Vector((0, .007, 0))), tuple(Vector(b) * .992 + Vector((0, .007, 0)))], .03, 'metal', 5)
    # zócalo escalonado, jardinera perimetral y anillo de luz
    P.lathe([(11.1, -.8), (11.1, .12), (10.95, .2), (10.2, .2), (10.2, .42), (10.1, .48), (9.55, .48), (9.45, .92), (9.3, Y0 + .1), (8.8, Y0 + .1), (8.75, .5)], 'blanco', n=96)
    P.lathe([(8.75, .52), (6.8, .58), (3.5, .85), (0, 1.05)], 'tierra', n=64)
    P.lathe([(9.47, .62), (9.47, .70)], 'luz', n=96)
    # portal
    P.tube([(math.cos(a) * 1.7, .5 + math.sin(a) * 3.0, RD + .15) for a in [i / 20 * math.pi for i in range(21)]], .16, 'blanco', 8)
    for k in range(3): P.box((0, .15 + k * .16, 11.1 - k * .4), (3.2, .3, .9), 'piedra')
    for x in range(5): P.box((0, .62 + x * .05, 8.0 - x * 1.1), (1.9, .1, 1.0), 'piedra')
    # jardín interior: árboles al centro, matas y helechos alrededor
    for a, q, sc in [(.4, 1.6, .60), (2.4, 3.2, .52), (4.3, 3.6, .56), (5.6, 4.6, .42), (3.3, 5.4, .36), (.9, 5.2, .40), (1.9, 6.0, .33), (5.0, 6.2, .33)]:
        P.anchor(2, (math.cos(a) * q, .72, math.sin(a) * q), sc, a)
    for i in range(210):
        a = R.random() * T; q = math.sqrt(R.random()) * 8.2; x, z = math.cos(a) * q, math.sin(a) * q
        if abs(x) < 1.1 and z > 1.5: continue
        P.anchor([0, 3, 4, 0][i % 4], (x, .55 + .5 * (1 - q / 8.7), z), R.uniform(.6, 1.15), a)
    for i in range(120):
        a = R.random() * T; q = R.uniform(9.75, 10.7)
        if math.sin(a) > .9 and abs(math.cos(a) * q) < 2: continue
        P.anchor(0 if i % 3 else 4, (math.cos(a) * q, .3, math.sin(a) * q), R.uniform(.45, .8), a)
    return P

# --- puente: eje Z local, de z=-L/2 a +L/2 ---
L, HD, HA, W = 31.0, 3.3, 8.6, 5.0
deck = lambda u: HD * (1 - u * u) if abs(u) <= 1 else 0.0           # u en [-1,1]
arch = lambda u: -.2 + (HA + .2) * max(0, 1 - abs(u) ** 2.15) ** .86
def puente():
    P = Piece('puente'); R = random.Random(4); NS = 62
    # escalones tallados: huella de medio metro con tabica
    for i in range(NS):
        u = -1 + 2 * (i + .5) / NS; z = u * L / 2; y = max(deck(-1 + 2 * i / NS), deck(-1 + 2 * (i + 1) / NS))
        wd = W + 1.7 * abs(u) ** 5
        P.box((0, y - .11, z), (wd, .24, L / NS + .06), 'piedra')
    # vigas curvas inferiores y costillas
    for x in (-W / 2 + .1, 0, W / 2 - .1):
        P.tube([(x, deck(u) - .55 - .35 * (1 - u * u), u * L / 2) for u in [-1 + i / 20 for i in range(41)]], .30 if x else .38, 'blanco', 10)
    for i in range(1, 20):
        u = -1 + i / 10; P.box((0, deck(u) - .42 - .3 * (1 - u * u), u * L / 2), (W, .22, .26), 'blanco')
    U = [-1 + i / 36 for i in range(73)]
    for sx in (-1, 1):
        lean = lambda u: sx * (W / 2 + .35 + 1.0 * (1 - u * u) + 1.1 * abs(u) ** 6)
        A = [(lean(u), arch(u), u * L / 2) for u in U]
        P.tube(A, lambda t: .34 + .24 * abs(2 * t - 1) ** 3, 'blanco', 14)
        P.tube([(lean(u) - sx * .36, arch(u) - .12, u * L / 2) for u in U[3:-3]], .05, 'metal', 6)
        # zanca con jardinera
        ed = lambda u: sx * (W / 2 + .12 + .85 * abs(u) ** 5)
        for o, h0, h1 in ((0, -.35, .34), (.62, -.35, .34)):
            P.quadgrid([[(ed(u) + sx * o, deck(u) + h, u * L / 2) for u in U] for h in (h0, h1)], 'blanco', [[(u * L / 2, h) for u in U] for h in (h0, h1)], flip=(sx * (1 if o else -1)) < 0)
        P.quadgrid([[(ed(u) + sx * o, deck(u) + .24, u * L / 2) for u in U] for o in (0, .62)], 'tierra', None, flip=sx > 0)
        P.quadgrid([[(ed(u) + sx * o, deck(u) - .35, u * L / 2) for u in U] for o in (0, .62)], 'blanco', None, flip=sx < 0)
        # paneles de cristal entre la zanca y el arco, con montantes finos
        ku = [-.90 + i * .12 for i in range(16)]
        lo = lambda u: Vector((ed(u) + sx * .3, deck(u) + .34, u * L / 2)); hi = lambda u: Vector((lean(u) - sx * .05, arch(u) - .3, u * L / 2))
        for i in range(15):
            u0, u1 = ku[i] + .006, ku[i + 1] - .006
            P.quadgrid([[tuple(lo(u0).lerp(hi(u0), t)), tuple(lo(u1).lerp(hi(u1), t))] for t in (0, .33, .66, 1)], 'vidrio', [[(0, t), (1, t)] for t in (0, .33, .66, 1)])
        for u in ku: P.tube([tuple(lo(u)), tuple(hi(u))], .05, 'metal', 6)
        # pasamanos
        rl = [(ed(u) - sx * .10, deck(u) + 1.05, u * L / 2) for u in U]; P.tube(rl, .05, 'metal', 8)
        for i in range(0, 73, 4): P.tube([(rl[i][0], deck(U[i]) + .1, rl[i][2]), rl[i]], .028, 'metal', 5)
        # vegetación: jardinera continua, cascadas hacia el agua y enredadera sobre el arco
        for i in range(150):
            u = R.uniform(-.98, .98); g = .5 + .5 * math.sin(u * 9 + sx) * math.sin(u * 17)
            if R.random() > .35 + g: continue
            P.anchor(0, (ed(u) + sx * .32, deck(u) + .22, u * L / 2), R.uniform(.42, .78) * (.75 + .5 * g), R.random() * T)
            if R.random() < .75: P.anchor(1, (ed(u) + sx * .66, deck(u) + .34, u * L / 2), R.uniform(.6, 1.35) * (.6 + .6 * g), 0 if sx > 0 else math.pi)
        for c, w_ in ((-.72, .16), (-.18, .13), (.34, .15), (.80, .12), (.58, .06)):
            for i in range(26):
                u = min(.97, max(-.97, R.gauss(c, w_ * .55))); a = R.random() * T
                P.anchor(5, (lean(u) + math.cos(a) * .3, arch(u) + math.sin(a) * .3, u * L / 2), R.uniform(.35, .68), R.random() * T)
                if i % 4 == 0: P.anchor(1, (lean(u) + sx * .3, arch(u), u * L / 2), R.uniform(.5, 1.1), 0 if sx > 0 else math.pi)
    # estribos de piedra que apoyan en cada orilla
    for sz in (-1, 1):
        P.box((0, -.62, sz * (L / 2 - .2)), (W + 3.2, 1.3, 2.6), 'piedra'); P.box((0, -.1, sz * (L / 2 + .9)), (W + 2.2, .22, 1.6), 'piedra')
        for sx in (-1, 1):
            for i in range(9): P.anchor(4 if i % 2 else 0, (sx * (W / 2 + 1.9 + R.random() * 1.2), .0, sz * (L / 2 - R.uniform(-1.2, 1.4))), R.uniform(.55, 1.0), R.random() * T)
    return P

os.makedirs(OUT, exist_ok=True)
PIECES = {
    'torre_a': lambda: torre('torre_a', 48, 7.4, 2.3, 13, 1, .22, 3, .05, 4.6),
    'torre_b': lambda: torre('torre_b', 37, 5.6, 1.8, 11, 2, .45, 2, .11, 3.2),
    'torre_c': lambda: torre('torre_c', 43, 6.6, 1.9, 10, 3, .30, 5, .06, 3.8),
    'bloque_a': lambda: bloque('bloque_a', 5, 7.0, 11, .05), 'bloque_b': lambda: bloque('bloque_b', 4, 7.6, 12, .09),
    'bloque_c': lambda: bloque('bloque_c', 3, 6.6, 13, .12), 'cupula': cupula, 'puente': puente}
for k, f in PIECES.items():
    if not ONLY or k in ONLY: f().export()
