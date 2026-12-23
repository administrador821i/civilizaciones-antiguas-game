"""Rocas frías (Gliese 163 d), según la lámina 'Rocas' y 'Rocas + Nave' del dueño.
Kit: roca_a (bloque anguloso), roca_b (pico vertical), roca_c (bloque bajo), roca_d (peñasco con hielo),
roca_filo, roca_cluster, aguja_hielo (pináculo 12 m), meseta_hielo (8 m, estratos), arco_hielo (6.6 m, luz 6 m),
cluster_hielo (cristales 4 m) y carambanos (tira de 6 m).
Geometría procedural: cascos convexos (aristas vivas) unidos por vóxeles, cortes booleanos con planos
aleatorios y ruido fino. Nieve en caras superiores (COLOR_0.B). Hielo azul y carámbanos como malla aparte
con material hielo. Ver 00_lib.py para el contrato de COLOR_0 y UV.
Uso: python 06_rocas_frias.py [nombre ...]   (sin argumentos genera todas)."""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
import bpy, bmesh
from mathutils import Vector, noise


def nube(rg, c, s, n):
    """n puntos aleatorios dentro de la caja centrada en c (glTF) con semiejes s."""
    return [tuple(np.array(c) + rg.uniform(-1, 1, 3) * np.array(s)) for _ in range(n)]


def casco(pts, mat):
    """Casco convexo de puntos glTF: aristas vivas, sin bolas lisas."""
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(L.ptg(*p))) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    sueltos = [v for v in bm.verts if not v.link_faces]      # puntos interiores del conjunto
    bmesh.ops.delete(bm, geom=sueltos, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(mat + '_casco'); bm.to_mesh(me); bm.free()
    o = L.enlazar(bpy.data.objects.new(me.name, me)); o.data.materials.append(L.material(mat))
    return o


def union(cascos, vox):
    """Une cascos del mismo material en una malla cerrada por vóxeles."""
    o = L.unir(cascos)
    L.remallar(o, vox, 0)
    return o


def cortar(o, P, N, tam=10.0):
    """Quita el semiespacio más allá del plano (P, N) con una caja booleana (cara plana, arista viva)."""
    nb = Vector(L.ptg(*N)).normalized()
    cen = L.ptg(*(np.array(P) + np.array(N) * tam / 2))
    bpy.ops.mesh.primitive_cube_add(size=tam, location=cen)
    c = bpy.context.object; c.rotation_euler = nb.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('corte', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
    bpy.ops.object.modifier_apply(modifier='corte')
    bpy.data.objects.remove(c, do_unlink=True)


def fractura(o, amp, f, seed, amp2=0.0, f_y=None):
    """Ruido fino a lo largo de la normal: aristas rotas. f_y permite estratos horizontales (y más denso)."""
    fy = f_y or f
    def fn(p, n):
        d = amp * L.fractal(p.x * f, p.y * fy, p.z * f, seed, 4)
        return d + amp2 * L.fractal(p.x * f * 2.7, p.y * f * 2.7, p.z * f * 2.7, seed + 7, 3)
    L.desplazar(o, fn)


def carambano(x, y, z, r, largo):
    """Carámbano: cono de punta hacia abajo, con la base colgada del techo en (x, y, z) glTF."""
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=r, radius2=0.0, depth=largo, location=L.ptg(x, y - largo / 2, z))
    c = bpy.context.object; c.rotation_euler = (math.pi, 0, 0)
    c.data.materials.append(L.material('hielo'))
    return c


def nieve_roca(p, n):
    """La nieve se acumula en caras superiores, con borde irregular."""
    return L.suave(.35, .8, n.y) * (.85 + .15 * noise.noise(Vector((p.x * 1.3, p.y * 1.3, p.z * 1.3))))


def ensamblar(nombre, partes, tris, ao=None, nieve=nieve_roca, escala=1.0):
    """Une las partes (roca + hielo), centra la base en y=0 y exporta con el contrato común."""
    u = L.unir(partes)
    if escala != 1.0:
        for v in u.data.vertices: v.co *= escala
        u.data.update()
    L.centrar_base(u)
    L.construir(nombre, [u], {'roca': .12, 'hielo': .10}, tris, nieve=nieve, ao_kw=ao or dict(radio=2.5, rayos=24, suelo=.15))
    return L.verificar(nombre)


# ---------------------------------------------------------------- kit de rocas (lámina A-H)

def roca_a():
    """A, bloque anguloso de 1.2 m: dos bloques apilados, dos cortes en el canto superior, hielo en la base."""
    rg = np.random.default_rng(11); L.escena_nueva()
    r = union([casco(nube(rg, (0, .45, 0), (.5, .4, .38), 14), 'roca'),
               casco(nube(rg, (0, .14, 0), (.6, .14, .48), 10), 'roca')], .018)
    cortar(r, (.45, 1.0, .1), (.8, .5, -.2)); cortar(r, (-.35, 1.0, -.3), (-.4, .6, -.6))
    L.remallar(r, .018, 0); fractura(r, .03, 6.0, 3, .012)
    hielo = [casco(nube(rg, (.45, .25, .32), (.12, .1, .08), 8), 'hielo')]
    cars = [carambano(x, y, z, rg.uniform(.04, .08), rg.uniform(.2, .45)) for x, y, z in [(.42, .48, .33), (.35, .4, .36), (.5, .42, .28)]]
    return ensamblar('roca_a', [r] + hielo + cars, 2200, escala=1.12)


def roca_b():
    """B, pico vertical de 1.6 m: base ancha, fuste afilado, cortes en las caras y carámbanos en el pie."""
    rg = np.random.default_rng(12); L.escena_nueva()
    base = [(math.cos(a) * .42 * rg.uniform(.85, 1.1), .05, math.sin(a) * .36 * rg.uniform(.85, 1.1)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
    medio = nube(rg, (0, .8, 0), (.24, .2, .22), 6)
    cima = [(.03, 1.6, 0), (-.04, 1.55, .04), (.02, 1.52, -.05)]
    r = union([casco(base + medio + cima, 'roca')], .016)
    cortar(r, (.3, .9, 0), (1, .2, .3)); cortar(r, (-.25, 1.2, .1), (-1, .3, -.2))
    L.remallar(r, .016, 0); fractura(r, .028, 7.0, 5, .01)
    cars = [carambano(.31 * math.cos(a), .58, .31 * math.sin(a), rg.uniform(.03, .06), rg.uniform(.2, .5))
            for a in np.linspace(.3, 2.6, 5)]
    hielo = [casco(nube(rg, (-.28, .12, .12), (.12, .1, .14), 8), 'hielo')]
    return ensamblar('roca_b', [r] + hielo + cars, 1600)


def roca_c():
    """C, bloque bajo de 1.8 m de ancho: plancha con canto biselado y hielo azul en el borde inferior."""
    rg = np.random.default_rng(13); L.escena_nueva()
    r = union([casco(nube(rg, (0, .34, 0), (.9, .3, .55), 18), 'roca')], .02)
    cortar(r, (0, .66, 0), (.2, 1, .1)); cortar(r, (.9, .2, 0), (1, .2, 0))
    L.remallar(r, .02, 0); fractura(r, .025, 6.5, 8, .01, f_y=12.0)
    hielo = [casco(nube(rg, (0, .1, .5), (.8, .07, .1), 10), 'hielo'), casco(nube(rg, (.6, .1, -.3), (.2, .1, .1), 6), 'hielo')]
    cars = [carambano(x, .32, z, rg.uniform(.03, .05), rg.uniform(.15, .3)) for x, z in [(.6, .35), (.7, .3), (-.4, .42)]]
    return ensamblar('roca_c', [r] + hielo + cars, 1000)


def roca_d():
    """D, peñasco de 1.4 m con hielo: casco de roca redondeado y capa de hielo azul sobre la mitad superior."""
    rg = np.random.default_rng(14); L.escena_nueva()
    dirs = rg.normal(size=(22, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
    pts = [tuple(d * .65 * rg.uniform(.85, 1.0)) for d in dirs]
    r = union([casco(pts, 'roca')], .016)
    cortar(r, (.4, .3, .3), (1, .3, .4)); cortar(r, (-.3, .2, -.4), (-.5, -.5, -.8))
    L.remallar(r, .016, 0); fractura(r, .025, 8.0, 9, .008)
    dirs2 = rg.normal(size=(20, 3)); dirs2[:, 1] = np.abs(dirs2[:, 1]) + .15
    dirs2 /= np.linalg.norm(dirs2, axis=1)[:, None]
    capa = casco([tuple(d * .7 * rg.uniform(.97, 1.04) + np.array((0, .1, 0))) for d in dirs2], 'hielo')
    L.remallar(capa, .02, 0); fractura(capa, .035, 9.0, 91, .012)   # costra irregular, no cristal liso
    cars = [carambano(x, .38, z, rg.uniform(.03, .06), rg.uniform(.12, .3)) for x, z in [(.45, .2), (.3, .45), (-.1, .55), (-.5, .15)]]
    return ensamblar('roca_d', [r, capa] + cars, 2000)


def roca_filo():
    """Filo helado de 1.8 m: hoja de roca inclinada, dientes en el lomo y carámbanos bajo el borde."""
    rg = np.random.default_rng(15); L.escena_nueva()
    pts, inf = [], []
    for x in np.linspace(-.9, .9, 7):
        for z in (-.09, .09):
            pts.append((x, .45 + .12 * rg.uniform(-1, 1), z + rg.uniform(-.02, .02)))
            pts.append((x, .05, z * .9))
            inf.append((x, .05, z * .9))
    th = math.radians(14); c, s = math.cos(th), math.sin(th)
    rot = lambda p: (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2])
    pts = [rot(p) for p in pts]; inf = [rot(p) for p in inf]
    y0 = min(p[1] for p in pts); pts = [(p[0], p[1] - y0 + .25, p[2]) for p in pts]
    inf = [(p[0], p[1] - y0 + .25, p[2]) for p in inf]
    r = union([casco(pts, 'roca')], .015)
    cortar(r, (-.45, .48, 0), (-.2, 1, .3)); cortar(r, (.1, .52, 0), (.2, 1, -.2)); cortar(r, (.55, .44, 0), (.4, 1, 0))
    L.remallar(r, .015, 0); fractura(r, .02, 10.0, 16, .008)
    cars = [carambano(p[0], p[1], p[2], rg.uniform(.012, .025), rg.uniform(.12, .35)) for p in inf[::2]]
    return ensamblar('roca_filo', [r] + cars, 1800)


def roca_cluster():
    """Conjunto de tres fragmentos de roca (2 m de ancho), con cortes y hielo en la cima del mayor."""
    rg = np.random.default_rng(16); L.escena_nueva()
    r = union([casco(nube(rg, (-.5, .3, 0), (.45, .3, .4), 12), 'roca'),
               casco(nube(rg, (.45, .25, .2), (.4, .27, .35), 12), 'roca'),
               casco(nube(rg, (0, .2, -.45), (.35, .26, .3), 10), 'roca')], .02)
    cortar(r, (-.5, .6, .0), (.3, 1, .2))
    L.remallar(r, .02, 0); fractura(r, .03, 6.0, 21, .012)
    hielo = [casco(nube(rg, (-.5, .6, .05), (.14, .05, .12), 6), 'hielo')]
    return ensamblar('roca_cluster', [r] + hielo, 2400)


# ---------------------------------------------------------------- formaciones de glaciar

def aguja_hielo():
    """Pináculo de 12 m: base rocosa de 4 m y muchas agujas de hielo escalonadas (aguja central de 12 m)."""
    rg = np.random.default_rng(17); L.escena_nueva()
    base = union([casco(nube(rg, (0, .7, 0), (1.9, .7, 1.5), 16), 'roca')], .06)
    L.remallar(base, .06, 0); fractura(base, .05, 3.0, 4, .02)
    agujas = []
    for i in range(11):
        a = rg.uniform(0, 2 * math.pi); rr = rg.uniform(0, 1.2) if i else 0.0
        x, z = rr * math.cos(a), rr * math.sin(a)
        yb = rg.uniform(.9, 1.6); ht = 12.0 if i == 0 else rg.uniform(4.5, 9.5)
        rs = .6 if i == 0 else rg.uniform(.3, .6)
        anillo = [(x + rs * math.cos(t) * rg.uniform(.8, 1.0), yb, z + rs * math.sin(t) * rg.uniform(.8, 1.0)) for t in np.linspace(0, 2 * math.pi, 6, endpoint=False)]
        agujas.append(casco(anillo + [(x + rg.uniform(-.1, .1), ht, z + rg.uniform(-.1, .1))], 'hielo'))
    hielo = union(agujas, .05)
    fractura(hielo, .025, 7.0, 44, .01)
    return ensamblar('aguja_hielo', [base, hielo], 2400, ao=dict(radio=6.0, rayos=20, suelo=.2))


def meseta_hielo():
    """Meseta de 8 m: estratos en terraza (cinco capas que se escalonan), nieve en la cima y bloques de hielo al pie."""
    rg = np.random.default_rng(18); L.escena_nueva()
    capas = [(0, 1.6, 4.0), (1.5, 3.3, 3.5), (3.2, 5.0, 3.1), (4.9, 6.9, 3.5), (6.8, 8.0, 3.9)]
    cascos = []
    for y0, y1, r in capas:
        pts = []
        for a in np.linspace(0, 2 * math.pi, 8, endpoint=False):
            rr = r * rg.uniform(.9, 1.04); pts += [(rr * math.cos(a), y0, rr * math.sin(a)), (rr * math.cos(a), y1, rr * math.sin(a))]
        cascos.append(casco(pts, 'roca'))
    r_ = union(cascos, .1)
    fractura(r_, .09, 1.4, 31, .02, f_y=9.0)
    hielo = [casco(nube(rg, (3.2 * math.cos(a), .4, 3.2 * math.sin(a)), (.4, .3, .4), 8), 'hielo') for a in (.5, 2.4)]
    cars = [carambano(3.4 * math.cos(a), 6.85, 3.4 * math.sin(a), rg.uniform(.05, .09), rg.uniform(.4, .9)) for a in np.linspace(.2, 5.8, 7)]
    return ensamblar('meseta_hielo', [r_] + hielo + cars, 2000)


def arco_hielo():
    """Arco natural de 6.6 m de alto y 6 m de luz de paso: barrido de una sección rectangular por una semielipse."""
    rg = np.random.default_rng(19); L.escena_nueva()
    ai, bi, ao_, bo, zt, N = 3.0, 4.6, 4.0, 6.6, 1.8, 40
    V, F = [], []
    for k in range(N + 1):
        t = math.pi * k / N
        xo, yo = -ao_ * math.cos(t), bo * math.sin(t); xi, yi = -ai * math.cos(t), bi * math.sin(t)
        V += [(xo, yo, zt), (xo, yo, -zt), (xi, yi, -zt), (xi, yi, zt)]        # Of, Ob, Ib, If
    for k in range(N):
        o0, o1 = 4 * k, 4 * k + 4
        F += [(o0, o0 + 1, o1 + 1, o1), (o0 + 2, o0 + 3, o1 + 3, o1 + 2),       # exterior y interior
              (o0, o0 + 3, o1 + 3, o1), (o0 + 1, o0 + 2, o1 + 2, o1 + 1)]        # frente y fondo
    F += [(0, 3, 2, 1), (4 * N, 4 * N + 1, 4 * N + 2, 4 * N + 3)]                 # tapas en los pies
    arco = L.malla_glTF('arco', V, F, 'roca')
    L.remallar(arco, .12, 0); fractura(arco, .15, 1.6, 33, .03)
    hielo = []
    for x in np.linspace(-2.6, 2.6, 13):
        yc = bi * math.sqrt(max(0.0, 1 - (x / ai) ** 2))
        if yc > .8: hielo.append(carambano(x, yc - .02, rg.uniform(-1.4, 1.4), rg.uniform(.05, .12), rg.uniform(.5, 1.3)))
    return ensamblar('arco_hielo', [arco] + hielo, 2000)


def cluster_hielo():
    """Racimo de cristales grandes de hielo (4 m): nueve prismas hexagonales con punta, sobre una base rocosa."""
    rg = np.random.default_rng(20); L.escena_nueva()
    cristales = []
    for i in range(9):
        cx, cz = rg.uniform(-1.1, 1.1), rg.uniform(-1.1, 1.1); r = rg.uniform(.22, .45)
        h = 4.0 if i == 0 else rg.uniform(1.4, 3.2); rot = rg.uniform(0, 1)
        pts = [(cx + r * math.cos(rot + k * math.pi / 3), .05, cz + r * math.sin(rot + k * math.pi / 3)) for k in range(6)]
        pts += [(cx + r * .9 * math.cos(rot + k * math.pi / 3), h, cz + r * .9 * math.sin(rot + k * math.pi / 3)) for k in range(6)]
        pts += [(cx + rg.uniform(-.15, .15), h + r * 2.2, cz + rg.uniform(-.15, .15))]
        cristales.append(casco(pts, 'hielo'))
    cr = union(cristales, .03)
    base = union([casco(nube(rg, (0, .1, 0), (1.5, .12, 1.5), 10), 'roca')], .05)
    return ensamblar('cluster_hielo', [cr, base], 2400, ao=dict(radio=3.0, rayos=20, suelo=.25))


def carambanos():
    """Tira de 6 m: repisa de roca apoyada en dos pilares y carámbanos colgados de su borde inferior."""
    rg = np.random.default_rng(21); L.escena_nueva()
    repisa = union([casco(nube(rg, (0, 2.9, 0), (3.0, .45, .55), 14), 'roca'),
                    casco(nube(rg, (-2.4, 1.2, 0), (.5, 1.2, .4), 8), 'roca'),
                    casco(nube(rg, (2.4, 1.2, 0), (.5, 1.2, .4), 8), 'roca')], .05)
    fractura(repisa, .04, 5.0, 23, .01)
    cars = []
    for x in np.linspace(-2.9, 2.9, 36):
        cars.append(carambano(x + rg.uniform(-.05, .05), 2.42, rg.uniform(-.35, .35), rg.uniform(.05, .13), rg.uniform(.3, 1.5)))
    return ensamblar('carambanos', [repisa] + cars, 2000, nieve=lambda p, n: .3 * L.suave(.5, .9, n.y))


ORDEN = {
    'roca_a': roca_a, 'roca_b': roca_b, 'roca_c': roca_c, 'roca_d': roca_d,
    'roca_filo': roca_filo, 'roca_cluster': roca_cluster, 'aguja_hielo': aguja_hielo,
    'meseta_hielo': meseta_hielo, 'arco_hielo': arco_hielo, 'cluster_hielo': cluster_hielo,
    'carambanos': carambanos,
}

if __name__ == '__main__':
    for n in (sys.argv[1:] or list(ORDEN)):
        ORDEN[n]()
