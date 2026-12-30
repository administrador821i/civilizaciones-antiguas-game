"""Babilonia con el acabado de la receta render-planeta-cinematico.
Uso: PH=ph python babilonia.py SALIDA [--pasos 0,1,..9] [--camaras A,B,C] [--ancho 960] [--muestras 64] [--blend escena.blend]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import argparse
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
import comun as c
from comun import trs, poner, caja, instancia

ap = argparse.ArgumentParser(); ap.add_argument("salida"); ap.add_argument("--pasos", default="9"); ap.add_argument("--camaras", default="A,B,C")
ap.add_argument("--ancho", type=int, default=960); ap.add_argument("--muestras", type=int, default=64); ap.add_argument("--blend")
A = ap.parse_args(); azar = random.Random(604)
c.iniciar(); neutro = c.cielo_neutro()
SITIOS = {"puerta": (0, 52, 0), "zig": (0, -26, 0), "jar": (42, 8, 0)}
base = {k: c.importar(f"babylon/{f}_lod0.glb", *SITIOS[k]) for k, f in {"puerta": "ishtar_gate", "zig": "ziggurat_etemenanki", "jar": "hanging_gardens"}.items()}
T = {k: trs(x, -z, 0, g) for k, (x, z, g) in SITIOS.items()}; T["mundo"] = Matrix(); T["palacio"] = trs(-42, -8, 0)
# en el paso 0 la base lleva los colores planos que pone mod_babylon.js
JUEGO = {n: c.liso("juego_" + n, h, .6) for n, h in {"Oro": "f4c84a", "Azul": "1f5fb0", "Agua": "1eb4c4", "Follaje": "329442", "Ladrillo": "dcb886", "Terracota": "dcb886"}.items()}
Q, V, G, W = "2_arquitectura", "3_vegetacion", "4_vida", "5_agua"
nuevos = {}
for k, obs in base.items():
    for o in obs: nuevos[o.name] = poner(o.data.copy(), Q, "Cine_" + o.name)
    for o in obs: o.data.materials[0] = next(m for n, m in JUEGO.items() if n in o.data.materials[0].name)
for a, b, h in (((-5.8, -89, -.1), (5.8, -3, .02), "Ladrillo"), ((-900, -900, -1), (900, 900, -.08), "Ladrillo"), ((66, -95, -.07), (90, 95, 0), "Agua"), ((31, -32, -.07), (53, -22, .05), "Agua"), ((-56, -19, 0), (-28, 3, 10), "Ladrillo"), ((-8.5, -43, 0), (-7.1, -17, 5.2), "Azul"), ((7.1, -43, 0), (8.5, -17, 5.2), "Azul")):
    poner(caja(a, b), "0_base", "base_js", mat=JUEGO[h])["solo_base"] = True

# ---------- materiales ----------
ocre = c.muro("ladrillo_ocre", "c99a62", "clay_block_wall", 4, .35, sillar=(.62, .2), junta=.018, var=.2, aspereza=.85, relieve_m=.012, suciedad=.55, bisel=.05, color_suciedad="8a6238")
terra = c.muro("ladrillo_rojizo", "a9653c", "clay_block_wall", 4, .35, sillar=(.62, .2), junta=.018, var=.22, aspereza=.85, relieve_m=.012, suciedad=.5, bisel=.05, color_suciedad="6b3f24")
azul = c.muro("ladrillo_vidriado", "1b4f9e", "sandstone_blocks_04", 3, .25, sillar=(.5, .16), junta=.01, var=.34, aspereza=.36, relieve_m=.006, suciedad=.3, desgaste=.5, bisel=.03, barniz=.55, color_suciedad="0b2346")
oro_v = c.muro("vidriado_amarillo", "d99a2b", "sandstone_blocks_04", 2, .25, sillar=(.5, .16), junta=.006, var=.2, aspereza=.36, relieve_m=.004, suciedad=.3, desgaste=.2, barniz=.5)
crema_v = c.muro("vidriado_crema", "e9dcbb", "sandstone_blocks_04", 2, .25, sillar=(.5, .16), junta=.006, var=.14, aspereza=.36, relieve_m=.004, suciedad=.3, desgaste=.2, barniz=.5)
oro = c.muro("oro", "dba544", None, metal=1, aspereza=.3, suciedad=.3, bisel=.03, color_suciedad="7a5520")
adobe = c.muro("adobe", "cfa878", "clay_floor_001", 5, .5, aspereza=.92, relieve_m=.03, suciedad=.5, bisel=.09, color_suciedad="96704a")
encalado = c.muro("adobe_claro", "e2cda6", "clay_floor_001", 5, .45, aspereza=.92, relieve_m=.03, suciedad=.6, bisel=.09, color_suciedad="a67f52")
losa = c.muro("losa_procesional", "dccdb0", "white_sandstone_bricks", 5, .3, sillar=(1.05, 1.05), junta=.014, var=.16, aspereza=.65, relieve_m=.012, suciedad=.4)
breccia = c.muro("losa_roja", "a45a43", "sandstone_cracks", 4, .4, sillar=(.7, .7), junta=.014, var=.18, aspereza=.7, relieve_m=.01)
madera = c.muro("cedro", "6b4527", None, sillar=(4, .3), junta=.012, var=.25, aspereza=.7, suciedad=.4)
sombra = c.liso("hueco", "1d130c", .95)
MAT = {"Ladrillo": ocre, "Terracota": terra, "Azul": azul, "Oro": oro}
for n, o in nuevos.items():
    if "Follaje" in n or "Agua" in n: bpy.data.objects.remove(o); continue
    o.data.materials[0] = oro_v if "Ishtar_Oro" in n else next(m for k, m in MAT.items() if k in o.data.materials[0].name)
# los toros de cajas se cambian por relieves moldeados: se quitan solo esas piezas de la copia
o = nuevos["Ishtar_Oro_LOD0"]
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); vistos, fuera = set(), []
for v in bm.verts:
    if v in vistos: continue
    pila, isla = [v], [v]; vistos.add(v)
    while pila:
        for e in pila.pop().link_edges:
            for u in e.verts:
                if u not in vistos: vistos.add(u); pila.append(u); isla.append(u)
    p = np.array([q.co[:] for q in isla]); d = p.max(0) - p.min(0); m = (p.max(0) + p.min(0)) / 2
    if d[1] < .35 and abs(abs(m[1] + 52) - 4.5) < .15: fuera += isla
bmesh.ops.delete(bm, geom=fuera, context="VERTS"); bm.to_mesh(o.data); bm.free()

# ---------- 1. Terreno: llanura del Eufrates con el cauce excavado ----------
def tierra(nombre, x0, x1):
    xs = np.unique(np.concatenate([np.linspace(max(x0, -300), min(x1, 380), 160), np.linspace(x0, x1, 80)]))
    ys = np.unique(np.concatenate([np.linspace(-300, 300, 160), np.linspace(-5000, 5000, 100)])); X, Y = np.meshgrid(xs, ys, indexing="ij"); R = np.hypot(X, Y)
    Z = -.06 + np.clip((R - 330) / 500, 0, 1) * (1.5 + 2.5 * c.ruido((X, Y, X * 0), 420, 4, 5)) * np.clip((np.abs(X - 78) - 14) / 120, 0, 1); i = np.arange(X.size).reshape(X.shape)
    return poner(c.malla(nombre, np.stack([X, Y, Z], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)), "1_roca", nombre, mat=mat_tierra)


m = c.Nodos("tierra_aluvial"); pos = m.n("NewGeometry").outputs["Position"]; xyz = m.n("SeparateXYZ", {0: pos})
seco = m.mezcla(.6, m.imagen("dry_ground_rocks", "diff", pos, 5, True), c.lineal("d9b583"), "MULTIPLY"); arena = m.mezcla(.5, m.imagen("dense_sand", "diff", pos, 4, True), c.lineal("d8b07c"), "MULTIPLY")
r = m.n("TexNoise", {"Vector": pos, "Scale": .12, "Detail": 8., "Roughness": .65}).outputs[0]; suelo = m.mezcla(m.rampa(r, .42, .6), seco, arena)
campo = m.n("TexVoronoi", {"Vector": m.n("VectorMath", {0: pos, 1: (.013, .021, 0)}, operation="MULTIPLY").outputs[0], "Scale": 1.}, distance="CHEBYCHEV", voronoi_dimensions="2D").outputs["Color"]
cb = m.n("SeparateColor", {0: campo}).outputs[0]; verde = m.mezcla(m.mat_("GREATER_THAN", cb, .55), m.mezcla(cb, c.lineal("5d7230"), c.lineal("93994a")), c.lineal("b99b5e"))
lejos = m.rampa(m.n("VectorMath", {0: pos}, operation="LENGTH").outputs["Value"], 290, 380); rio = m.mat_("SUBTRACT", 1., m.rampa(m.mat_("ABSOLUTE", m.mat_("SUBTRACT", xyz.outputs[0], 78)), 900, 1500))
m.une(m.mezcla(m.mat_("MULTIPLY", lejos, rio), suelo, verde), m.b.inputs["Base Color"]); m.b.inputs["Roughness"].default_value = .92
m.une(m.n("Bump", {"Strength": .9, "Distance": 1., "Height": m.mat_("MULTIPLY", m.imagen("dry_ground_rocks", "disp", pos, 5), .12)}), m.b.inputs["Normal"]); mat_tierra = m.mat
tierra("Llanura_oeste", -5000, 65); tierra("Llanura_este", 91, 5000)
poner(caja((60, -5000, -3.2), (96, 5000, -3)), "1_roca", "Lecho", mat=mat_tierra)

# ---------- 2. Arquitectura ----------
def caja_en(k, a, b, mat, bisel=.03, nombre="pieza"): return poner(caja(a, b, bisel), Q, nombre, T[k], mat)


def unir(cajas, nombre):
    vs, fs = [], []
    for a, b in cajas:
        n = len(vs); vs += [(x, y, z) for z in (a[2], b[2]) for y in (a[1], b[1]) for x in (a[0], b[0])]
        fs += [tuple(n + i for i in f) for f in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
    return c.malla(nombre, vs, fs, False)


mer = {n: unir([((-.55 + .16 * i, -.24, .32 * i), (.55 - .16 * i, .24, .32 * (i + 1))) for i in range(3)], "almena") for n in ("ocre", "azul", "terra", "adobe")}
for n, mm in (("ocre", ocre), ("azul", azul), ("terra", terra), ("adobe", adobe)): mer[n].materials.append(mm)


def almenas(k, x0, y0, x1, y1, z, cual="ocre", e=1., paso=1.5):
    """Almenas escalonadas sobre los cuatro bordes de un rectangulo."""
    for (ax, ay, bx, by, g) in ((x0, y0, x1, y0, 0), (x0, y1, x1, y1, 0), (x0, y0, x0, y1, math.pi / 2), (x1, y0, x1, y1, math.pi / 2)):
        l = abs(bx - ax) + abs(by - ay); n = max(1, round(l / (paso * e)))
        for i in range(n + (g == 0)):
            t = i / n if g == 0 else (i + .5) / n; poner(mer[cual], Q, "Almena", T[k] @ trs(ax + (bx - ax) * t, ay + (by - ay) * t, z, g, e))


pet = [((.3 - .1 * (i % 2)) * math.cos(i * math.pi / 8), (.3 - .1 * (i % 2)) * math.sin(i * math.pi / 8)) for i in range(16)]
roseta = c.malla("roseta", [(0, -.07, 0)] + [(x, -.02, z) for x, z in pet] + [(.1 * math.cos(a), -.085, .1 * math.sin(a)) for a in np.linspace(0, 6.283, 10, endpoint=False)], [(0, i, i % 16 + 1) for i in range(1, 17)] + [tuple(range(17, 27))], False)
roseta.materials.append(crema_v); roseta.materials.append(oro_v); roseta.polygons[-1].material_index = 1
FIG = {(a, n): None for a in c.ANIMALES for n in (0, 1)}
for a in c.ANIMALES:
    me = c.relieve(a)
    for n, mm in ((0, crema_v), (1, oro_v)): FIG[a, n] = me.copy(); FIG[a, n].materials.append(mm)


def fila(k, x0, y0, x1, y1, z, que, e=1., paso=2.7, mira=1, tono=0):
    """Fila de relieves sobre una cara; la normal exterior queda a la derecha de (x0,y0)->(x1,y1)."""
    l = math.hypot(x1 - x0, y1 - y0); g = math.atan2(y1 - y0, x1 - x0); n = max(1, int(l / paso))
    for i in range(n):
        t = (i + .5) / n; me = roseta if que == "roseta" else FIG[que, (i + tono) % 2]
        poner(me, Q, "Relieve", T[k] @ trs(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z, g) @ Matrix.Diagonal((e * mira, e, e, 1)))


# Puerta: toros y dragones en filas, por las dos caras y los costados del paso
for giro in (0, math.pi):
    T["cara"] = T["puerta"] @ Matrix.Rotation(giro, 4, "Z")
    for lado in (-1, 1):
        a, b = sorted((lado * 3.4, lado * 11.0))
        for j, (z, q) in enumerate(((1.35, "toro"), (4.15, "dragon"), (6.05, "toro"), (8.75, "dragon"), (10.55, "toro"), (13.15, "dragon"))):
            fila("cara", a + .1, -4.405, b - .1, -4.405, z, q, .98, 2.4, -lado, j)
        for z in (.75, 3.05, 7.8, 12.2, 15.2): fila("cara", a, -4.41, b, -4.41, z, "roseta", .75, .62)
        for j, z in enumerate((1.35, 4.15, 6.05)): fila("cara", lado * 14.21, -3.0 if lado > 0 else 2.0, lado * 14.21, 2.0 if lado > 0 else -3.0, z, "toro", .95, 2.4, 1, j)
    for lado in (-1, 1):
        a, b = sorted((lado * 11.15, lado * 14.15))
        for j, z in enumerate((1.35, 4.15, 6.05, 8.75)): fila("cara", a, -3.31 if giro == 0 else -2.31, b, -3.31 if giro == 0 else -2.31, z, "leon", .98, 2.4, -lado, j)
        for z in (.75, 3.05, 7.8, 10.8): fila("cara", a, -3.31 if giro == 0 else -2.31, b, -3.31 if giro == 0 else -2.31, z, "roseta", .75, .62)
    fila("cara", -3.3, -3.81, 3.3, -3.81, 11.3, "toro", 1., 3.2, 1); fila("cara", -3.4, -3.81, 3.4, -3.81, 13.4, "roseta", .8, .65); fila("cara", -3.4, -3.81, 3.4, -3.81, 10.6, "roseta", .8, .65)
    for s in (-1, 1): caja_en("cara", (s * 3.425 - .125, -3.9, 0), (s * 3.425 + .125, -3.75, 7.2), oro_v, .03, "Jamba")
for s in (-1, 1):  # hojas de cedro abiertas con clavos de bronce
    caja_en("puerta", (s * 3.3 - .12, -.2, .1), (s * 3.3 + .12, 2.9, 7.0), madera, .03, "Hoja")
    for z in (1.2, 3.4, 5.6): caja_en("puerta", (s * 3.3 - .17, -.2, z), (s * 3.3 + .17, 2.95, z + .28), oro, .02, "Fleje")
# Muros azules de la via con leones
for s in (-1, 1):
    caja_en("mundo", (s * 7.8 - .7, -43, 0), (s * 7.8 + .7, -17, 5.2), azul, .04, "Muro_via")
    caja_en("mundo", (s * 7.8 - .78, -43.08, 4.72), (s * 7.8 + .78, -16.92, 5.02), oro_v, .03, "Banda"); caja_en("mundo", (s * 7.8 - .8, -43.1, 0), (s * 7.8 + .8, -16.9, .55), ocre, .04, "Zocalo")
    almenas("mundo", s * 7.8, -42.4, s * 7.8, -17.6, 5.2, "azul", .85)
    for cara in (-1, 1):
        x = s * 7.8 + cara * .705; y0, y1 = (-42.8, -17.2) if cara > 0 else (-17.2, -42.8)
        fila("mundo", x, y0, x, y1, 1.5, "leon", 1.15, 3.2, -cara); fila("mundo", x, y0, x, y1, 1.05, "roseta", .75, .7); fila("mundo", x, y0, x, y1, 4.1, "roseta", .75, .7)
# Via Procesional: caliza en el centro y breccia roja a los lados
poner(caja((-3.9, -260, -.4), (3.9, -3, .03), .02), Q, "Via", mat=losa)
for s in (-1, 1): poner(caja((min(s * 3.9, s * 5.8), -260, -.4), (max(s * 3.9, s * 5.8), -3, .02), .02), Q, "Via_borde", mat=breccia)
# Muralla de la ciudad a ambos lados de la puerta
for x0, x1 in ((-240, -14.1), (14.1, 62)):
    caja_en("mundo", (x0, -54.6, 0), (x1, -49.4, 9.6), ocre, .06, "Muralla"); almenas("mundo", x0 + .5, -54.3, x1 - .5, -49.7, 9.6)
    for x in np.arange(x0 + 9 if x0 > 0 else x0 + 4, x1 - 4, 21):
        caja_en("mundo", (x - 3.6, -56.4, 0), (x + 3.6, -48.2, 12.8), ocre, .06, "Torre"); almenas("mundo", x - 3.3, -56.1, x + 3.3, -48.5, 12.8)
        caja_en("mundo", (x - 3.68, -56.48, 11.4), (x + 3.68, -48.12, 11.9), azul, .03, "Banda_torre")
        for dx in (-1.4, 1.4): caja_en("mundo", (x + dx - .18, -56.44, 6), (x + dx + .18, -56.3, 7.6), sombra, .01, "Saetera")
# Zigurat: peldaños de tamaño humano sobre el nucleo de la escalera, almenas y puerta del santuario
esc = [((-2.75, -8.4 - .227 * (i + 1), 34.4 - .272 * (i + 1) - .5), (2.75, -8.4 - .227 * i + .02, 34.4 - .272 * (i + 1))) for i in range(125)]
poner(unir([(a, b) for a, b in esc if b[2] > 0], "Peldaños"), Q, "Peldaños", T["zig"], losa)
for h, z, q in ((26, 8.5, "ocre"), (22, 15.3, "terra"), (18.25, 21.1, "ocre"), (14.75, 26.3, "terra"), (11.5, 30.9, "ocre"), (8.6, 35.1, "terra")): almenas("zig", -h + .3, -h + .3, h - .3, h - .3, z, q, .8, 1.7)
caja_en("zig", (-1.5, -6.3, 35.1), (1.5, -6.0, 39), sombra, .02, "Puerta_santuario")
for a, b in (((-2.1, -6.4, 35.1), (-1.5, -5.9, 39.6)), ((1.5, -6.4, 35.1), (2.1, -5.9, 39.6)), ((-2.1, -6.4, 39), (2.1, -5.9, 39.6))): caja_en("zig", a, b, oro, .04, "Marco")
for z in (36.0, 40.2): fila("zig", -6.1, -6.12, 6.1, -6.12, z, "roseta", .9, .8)
cuerno = c.torno([(.42, 0), (.4, .6), (.3, 1.3), (.16, 2.0), (.02, 2.5)], 12, nombre="cuerno"); cuerno.materials.append(oro)
for x in (-5.4, 5.4):
    for y in (-5.4, 5.4): poner(cuerno, Q, "Cuerno", T["zig"] @ trs(x, y, 42.3))
# Palacio
caja_en("palacio", (-14, -11, 0), (14, 11, 10), ocre, .06, "Palacio"); almenas("palacio", -13.7, -10.7, 13.7, 10.7, 10)
caja_en("palacio", (-14.1, -11.1, 8.7), (14.1, 11.1, 9.5), azul, .03, "Friso_palacio"); caja_en("palacio", (-14.15, -11.15, 0), (14.15, 11.15, .9), terra, .04, "Zocalo_palacio")
for y, s in ((-11, -1), (11, 1)):
    for x in np.arange(-12.6, 13, 2.8): caja_en("palacio", (x - .45, min(y, y + s * .35), .9), (x + .45, max(y, y + s * .35), 8.7), ocre, .04, "Contrafuerte")
for x, s in ((-14, -1), (14, 1)):
    for y in np.arange(-9.6, 10, 2.4): caja_en("palacio", (min(x, x + s * .35), y - .42, .9), (max(x, x + s * .35), y + .42, 8.7), ocre, .04, "Contrafuerte")
caja_en("palacio", (13.9, -2, 0), (14.5, 2, 6.4), azul, .04, "Portada"); caja_en("palacio", (14.3, -1.2, 0), (14.56, 1.2, 4.6), madera, .02, "Puerta_palacio"); fila("palacio", 14.51, -2, 14.51, 2, 5.2, "roseta", .8, .6)
fila("palacio", -14, -11.12, 14, -11.12, 9.1, "roseta", .8, .9); fila("palacio", 14.12, -11, 14.12, 11, 9.1, "roseta", .8, .9)
# Jardines: arcadas abovedadas entre los pilares y petos
def arco(w, h, mat_hueco):
    t = np.linspace(0, math.pi, 13); per = [(w / 2, 0)] + [(w / 2 * math.cos(a), h - w / 2 + w / 2 * math.sin(a)) for a in t] + [(-w / 2, 0)]; ext = [(x * 1.22 if abs(x) > 1e-6 else x, z if z == 0 else z + .22 * math.sin(math.atan2(max(0, z - h + w / 2), abs(x) + 1e-6)) * w / 2) for x, z in per]
    n = len(per); vs = [(x, -.02, z) for x, z in per] + [(x, -.16, z) for x, z in per] + [(x, -.16, z) for x, z in ext] + [(x, 0, z) for x, z in ext]
    fs = [tuple(range(n))[::-1]] + [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(3) for i in range(n - 1)]
    me = c.malla("arco", vs, fs, False); me.materials.append(mat_hueco); me.materials.append(ocre)
    for p in me.polygons[1:]: p.material_index = 1
    return me


NIV = ((15.4, 12.4, 0, 4.7, 16, 13), (11.9, 9.4, 4.7, 9.05, 12.5, 10), (8.65, 6.65, 9.05, 13.2, 9.25, 7.25), (5.4, 4.15, 13.2, 17.2, 6, 4.75))  # muro x,y; base; piso; vuelo x,y
for i, (mx, my, z0, z1, vx, vy) in enumerate(NIV):
    ar = arco(2.3 if i < 3 else 1.7, 3.3 if i < 3 else 2.9, sombra); nx = (6, 4, 6, 4)[i]
    for j in range(nx):
        x = -mx + (2 * mx) * (j + .5) / nx
        for s in (-1, 1): poner(ar, Q, "Arco", T["jar"] @ trs(x, s * my, z0 + .02, 0 if s < 0 else math.pi))
    for j in range(max(2, nx - 2)):
        y = -my + 2 * my * (j + .5) / max(2, nx - 2)
        for s in (-1, 1): poner(ar, Q, "Arco", T["jar"] @ trs(s * mx, y, z0 + .02, s * math.pi / 2))
    for s in (-1, 1):  # peto con hueco para la cascada
        for a, b in ((-vx, -1.35), (1.35, vx)): caja_en("jar", (a, s * vy - (.35 if s > 0 else 0), z1), (b, s * vy + (0 if s > 0 else .35), z1 + .55), ocre, .04, "Peto")
        for a, b in ((-vy, -1.2), (1.2, vy)): caja_en("jar", (s * vx - (.35 if s > 0 else 0), a, z1), (s * vx + (0 if s > 0 else .35), b, z1 + .55), ocre, .04, "Peto")
# Muelle del canal y ciudad de adobe
for x, s in ((65, 1), (91, -1)):
    poner(caja((min(x, x + s * 1.2), -1200, -3.1), (max(x, x + s * 1.2), 1200, .35), .05), Q, "Muelle", mat=ocre)
casas = []
for v in range(6):
    w, l, h = (6, 7.5, 9, 6.5, 8, 11)[v], (7, 9, 7.5, 6, 11, 8)[v], (3.6, 6.4, 4, 7.4, 6.6, 3.8)[v]; mm = adobe if v % 2 else encalado; ob = [poner(caja((-w / 2, -l / 2, -.6), (w / 2, l / 2, h), .08), Q, "casa", mat=mm)]
    for a, b in (((-w / 2, -l / 2, h), (w / 2, -l / 2 + .3, h + .7)), ((-w / 2, l / 2 - .3, h), (w / 2, l / 2, h + .7)), ((-w / 2, -l / 2, h), (-w / 2 + .3, l / 2, h + .7)), ((w / 2 - .3, -l / 2, h), (w / 2, l / 2, h + .7))): ob.append(poner(caja(a, b, .06), Q, "peto", mat=mm))
    if v in (0, 2, 5): ob.append(poner(caja((-w / 2 + .3, 0, h), (w / 2 - 1.5, l / 2 - .3, h + 2.7), .08), Q, "azotea", mat=mm))
    hu = [((x - .32, s * l / 2 - .03, z), (x + .32, s * l / 2 + .03, z + .8)) for s in (-1, 1) for x in np.arange(-w / 2 + 1.3, w / 2 - .8, 2.1) for z in ((2.2, 4.9) if h > 5 else (2.2,))] + [((w / 2 - .03, y - .3, z), (w / 2 + .03, y + .3, z + .75)) for y in np.arange(-l / 2 + 1.2, l / 2 - .8, 2.3) for z in ((2.2, 4.9) if h > 5 else (2.2,))]
    ob.append(poner(unir(hu, "huecos"), Q, "huecos", mat=sombra)); ob.append(poner(caja((-.5, -l / 2 - .05, 0), (.5, -l / 2 + .02, 2.1)), Q, "puerta", mat=madera))
    ob.append(poner(unir([((x - .07, -l / 2 - .45, h - .45), (x + .07, l / 2 + .45, h - .31)) for x in np.arange(-w / 2 + .5, w / 2, .95)], "vigas"), Q, "vigas", mat=madera)); casas.append((c.proto(ob, f"casa{v}"), w, l))
OCUPADO = [(-10, 10, -400, -2), (-31, 31, -14, 56), (22, 62, -36, 8), (-62, -22, -24, 8), (63, 93, -2000, 2000), (-242, 64, -60, -46)]
casa_en = []
for gx in np.arange(-300, 330, 11.5):
    for gy in np.arange(-190, 330, 12.5):
        x, y = gx + azar.uniform(-1.4, 1.4), gy + azar.uniform(-1.4, 1.4); r = math.hypot(x, y - 40)
        if azar.random() < .13 + max(0, (r - 170) / 170) or any(a - 5.5 < x < b + 5.5 and p - 6 < y < q + 6 for a, b, p, q in OCUPADO) or (y < -60 and azar.random() < .62): continue
        k, w, l = azar.choice(casas); instancia(k, Q, trs(x, y, 0, azar.choice((0, math.pi / 2, math.pi, -math.pi / 2)) + azar.uniform(-.04, .04), (1, 1, azar.uniform(.9, 1.2)))); casa_en.append((x, y))

# ---------- 3. Vegetacion ----------
hoja_p, tronco_m = c.hoja_mat("palma", "5c7a34", "8b9447"), c.muro("tronco", "7a5c3e", None, sillar=(.3, .16), junta=.04, var=.35, aspereza=.95, suciedad=.4)
palmas = []
for i, h in enumerate((8.5, 10.5, 7, 3.2)):
    t, f = c.palmera(h, i); palmas.append(c.proto([poner(t, V, "tronco", mat=tronco_m), poner(f, V, "palmas", mat=hoja_p)], f"palmera{i}"))
arbol = c.planta("jacaranda_tree", None, 4.2, hoja="4f7a35"); helecho = c.planta("fern_02", (.5, 1.1, 1.3), .8, 0); mata = c.planta("shrub_04", (.5, 1.1, 1.2), 1.3); flor = c.planta("periwinkle_plant", (.5, 1.2, 1.2), .6); arbusto = c.planta("shrub_02", (.5, 1.1, 1.2), 1.4, 1)
hied = [c.proto([poner(c.hiedra(2.6, 1.2, i), V, "hiedra", mat=c.hoja_mat(f"hiedra{i}", *(("3f6a2c", "6d9340"), ("35602c", "557f36"), ("5b7f35", "89a24a"))[i]))], f"hiedra{i}") for i in range(3)]
junco = [c.proto([poner(c.mata_hierba(i, 60, 1.9, .5), V, "junco", mat=c.hoja_mat(f"junco{i}", "7d8a45", "b3a45e"))], f"junco{i}") for i in range(2)]
def en_jardin(col, x, y, z, g=0, s=1): instancia(col, V, T["jar"] @ trs(x, y, z, g, s))
for i, (mx, my, z0, z1, vx, vy) in enumerate(NIV):
    dentro = NIV[i + 1][0:2] if i < 3 else (3.6, 2.6)
    for s in (-1, 1):
        for x in np.arange(-vx + .6, vx - .4, .95):
            if abs(x) > 1.7 and azar.random() < .86: en_jardin(azar.choice(hied), x, s * vy + s * .02, z1 + .55, 0 if s < 0 else math.pi, azar.uniform(.7, 1.35))
        for y in np.arange(-vy + .6, vy - .4, .95):
            if abs(y) > 1.6 and azar.random() < .86: en_jardin(azar.choice(hied), s * vx + s * .02, y, z1 + .55, s * math.pi / 2, azar.uniform(.7, 1.35))
    for _ in range((150, 110, 80, 40)[i]):
        x, y = azar.uniform(-vx + .7, vx - .7), azar.uniform(-vy + .7, vy - .7)
        if abs(x) < dentro[0] + .5 and abs(y) < dentro[1] + .5 or (abs(x) < 1.8 and y < 0) or (abs(y) < 1.7 and x < 0): continue
        en_jardin(azar.choice((helecho, helecho, mata, flor, flor, arbusto)), x, y, z1 - .02, azar.uniform(0, 6.28), azar.uniform(.7, 1.3))
    n = (16, 12, 9, 0)[i]
    for j in range(n):
        a = 2 * math.pi * (j + .3) / n; ex, ey = (vx + dentro[0]) / 2, (vy + dentro[1]) / 2; k = 1 / max(abs(math.cos(a)), abs(math.sin(a))); x, y = ex * math.cos(a) * k, ey * math.sin(a) * k
        if (abs(x) < 2.6 and y < 0) or (abs(y) < 2.4 and x < 0): continue
        en_jardin(arbol if j % 3 else palmas[3], x, y, z1 - .05, a * 5, azar.uniform(.75, 1.1))
for x, y in ((-4.8, 0), (4.8, 0), (0, 3.4)): en_jardin(palmas[3], x, y, 17.15, x, 1.25)
for x, z in [(s * 12, z) for s in (-1, 1) for z in (24, 38, 64)] + [(62, z) for z in range(-24, 49, 12)] + [(28, 28), (56, 28), (-24, -4), (-24, 20)]: instancia(azar.choice(palmas[:3]), V, trs(x, -z, -.05, x + z, azar.uniform(.9, 1.1)))
for _ in range(900):
    x, y = (azar.choice((azar.gauss(56, 7), azar.gauss(103, 9))), azar.uniform(-420, 420)) if azar.random() < .45 else (azar.uniform(-420, 420), azar.uniform(-420, 420))
    if any(a - 1 < x < b + 1 and p - 1 < y < q + 1 for a, b, p, q in OCUPADO) or any(abs(x - u) < 5.5 and abs(y - v) < 6 for u, v in casa_en): continue
    instancia(azar.choice(palmas[:3]), V, trs(x, y, -.1 if math.hypot(x, y) < 330 else .8, x * 3, azar.uniform(.8, 1.25)))
for _ in range(420): y = azar.uniform(-260, 260); s = azar.choice((-1, 1)); instancia(azar.choice(junco), V, trs(78 + s * azar.uniform(10.6, 11.6), y, -1.1, y, azar.uniform(.8, 1.3)))
for s in (-1, 1):  # setos y flores al pie de los muros
    for y in np.arange(-86, -58, 1.3): instancia(azar.choice((mata, helecho, arbusto)), V, trs(s * azar.uniform(7.2, 8.6), y, 0, y * 7, azar.uniform(.8, 1.4)))
for x in np.arange(29.5, 55, 1.1):
    for y in (-33.4, -20.6):
        if not (y > -22 and abs(x - 42) < 2.6): instancia(azar.choice((mata, helecho, arbusto, flor)), V, trs(x, y, 0, x * 5, azar.uniform(.8, 1.4)))

hierbas = [c.proto([poner(c.mata_hierba(i), V, "mata", mat=c.hoja_mat(f"hierba{i}", a, b))], f"hierba{i}") for i, (a, b) in enumerate((("6f8a3c", "9aa650"), ("a89c5a", "c2ae72")))]
for _ in range(5200):
    x, y = (azar.uniform(20, 62), azar.uniform(-46, -16)) if azar.random() < .6 else (azar.choice((-1, 1)) * azar.uniform(6.2, 16), azar.uniform(-120, -57))
    if not (30 < x < 54 and -33 < y < -21): instancia(azar.choice(hierbas), V, trs(x, y, -.05, x * 9, azar.uniform(.4, 1)))

# ---------- 4. Vida ----------
gente = c.gentio(("d9c39a", "8e2f2a", "2f5f8c", "c98a35", "6f7a3c", "efe3c8", "7a3f5c")); cantaro = c.planta("ceramic_vase_02", None, .36); jarron = c.planta("ceramic_vase_02", None, .8)
barro = c.muro("barro", "a8552f", "clay_floor_001", 1, .4, aspereza=.6, relieve_m=.002, suciedad=.3, desgaste=0)
for v in (cantaro, jarron):
    for o in v.objects: o.data.materials.clear(); o.data.materials.append(barro)
OJOS = ((-29, -122), (31, -40.5), (-.9, -79))  # nadie pegado a las camaras
def persona(x, y, z, g):
    if any(math.hypot(x - u, y - v) < 5 for u, v in OJOS): return
    e, i = azar.uniform(.9, 1.0), azar.randrange(len(gente)); poner(gente[i], G, "Persona", trs(x, y, z, g, e))
    if i % 2: instancia(cantaro, G, trs(x, y, z + 1.8 * e, g))
for _ in range(120):
    x, y = azar.gauss(0, 2.4), azar.uniform(-118, -5)
    if abs(x) < 5.4 and not -58 < y < -46: persona(x, y, .03, (1 if y < -58 else azar.choice((1, -1))) * math.pi / 2 + azar.uniform(-.5, .5))
for _ in range(7): persona(azar.uniform(-2.2, 2.2), azar.uniform(-57, -47), .1, math.pi / 2)
for _ in range(22): persona(azar.choice((azar.uniform(28, 33), azar.uniform(45, 56))), azar.choice((azar.uniform(-36, -34.6), azar.uniform(-19.6, -16.5))) if azar.random() < .8 else -35, .0, azar.uniform(0, 6))
for i in range(0, 125, 9): persona(azar.uniform(-2, 2), 26 - 8.4 - .227 * i - .1, 34.4 - .272 * (i + 1), -math.pi / 2)
bronce = c.muro("bronce", "9a6a33", None, metal=1, aspereza=.38, suciedad=.6, color_suciedad="3f5a4c")
pebetero = c.torno([(.55, 0), (.5, .12), (.16, .3), (.13, 1.2), (.22, 1.35), (.55, 1.6), (.6, 1.8), (.5, 1.76), (.3, 1.62)], 20, nombre="pebetero"); fuegos = [c.fuego(1., i) for i in range(3)]
for i, (x, y) in enumerate([(s * 4.9, y) for y in (-60, -72, -84, -45, -30, -15) for s in (-1, 1)] + [(36, -19.4), (48, -19.4)]):
    poner(pebetero, G, "Pebetero", trs(x, y, .02), bronce); poner(fuegos[i % 3], G, "Fuego", trs(x, y, 1.66, i)); l = bpy.data.lights.new("luz_fuego", "POINT"); l.energy, l.color, l.shadow_soft_size = 180, (1, .55, .22), .3; poner(l, G, "Luz_fuego", trs(x, y, 2.4))
def toldo(w, l):
    u, v = np.linspace(-.5, .5, 12), np.linspace(-.5, .5, 12); X, Y = np.meshgrid(u, v, indexing="ij"); Z = 2.45 - .35 * (X + .5) - .22 * np.cos(X * math.pi) * np.cos(Y * math.pi); i = np.arange(144).reshape(12, 12)
    return c.malla("toldo", np.stack([X * w, Y * l, Z], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4))
lonas = [c.liso("lona" + h, h, .9) for h in ("b0452f", "e4cf9d", "2f5f8c", "c98a35")]; td = toldo(3.2, 3.6)
for s in (-1, 1):
    for i, y in enumerate(np.arange(-116, -62, 6.2)):
        x = s * 11.2; t = poner(td.copy(), G, "Toldo", trs(x, y, 0, 0 if s < 0 else math.pi)); t.data.materials.append(lonas[(i + (s > 0)) % 4])
        for dx, dy in ((-1.55, -1.7), (1.55, -1.7), (-1.55, 1.7), (1.55, 1.7)): poner(c.torno([(.05, 0), (.045, 2.75 if dx * -s < 0 else 2.4)], 8, nombre="poste"), G, "Poste", trs(x + dx, y + dy, 0), madera)
        poner(caja((-.6, -1.4, 0), (.6, 1.4, .85), .03), G, "Mostrador", trs(x, y, 0), madera)
        for j in range(5): instancia(jarron if j < 2 else cantaro, G, trs(x + azar.uniform(-.4, .4), y - 1.1 + j * .5, .85, j)) if j >= 2 else instancia(jarron, G, trs(x + s * 1.2, y - 1 + j * 2, 0, j))
quffa = c.torno([(.2, -.35), (1.0, -.3), (1.45, .1), (1.5, .55), (1.4, .58), (1.32, .15), (.9, -.15), (.2, -.2)], 28, nombre="quffa")
for x, y in ((71, -58), (83, -34), (74, -6), (85, 22), (70, 48), (80, -84), (76, 90)): poner(quffa, G, "Barca", trs(x, y, -.95), madera); persona(x, y, -1.12, y); persona(x + .6, y + .3, -1.12, y + 2)

# ---------- 5. Agua con mapa de flujo ----------
rio_m, caida, poza = c.agua("agua_rio", "2c5a52", .16, (.55, .22, 1), ola=.10), c.agua("agua_cascada", "9cc9d4", .9, (3.4, .55, 1), espuma=.6, ola=.06), c.agua("agua_poza", "2f8a88", .5, (1.6, 1.6, 1), ola=.05, hondo=.5)
poner(c.lamina(66, 90, -1500, 1500, -1.0, 6, corriente=(0, -3)), W, "Canal", mat=rio_m)
def poza_en(x0, x1, y0, y1, z, golpes, alto=.4):
    for a, b in (((x0 - .3, y0 - .3), (x1 + .3, y0)), ((x0 - .3, y1), (x1 + .3, y1 + .3)), ((x0 - .3, y0), (x0, y1)), ((x1, y0), (x1 + .3, y1))): poner(caja((*a, z - .1), (*b, z + alto), .04), W, "Brocal", mat=losa)
    poner(c.lamina(x0, x1, y0, y1, z + alto - .14, 40, golpes), W, "Poza", mat=poza)
ox, oy = 42, -8
for i, (mx, my, z0, z1, vx, vy) in enumerate(NIV):
    abajo = NIV[i - 1][3] if i else 0; h = z1 - abajo
    poner(c.cascada(2.4, h - .3, .7, i), W, "Cascada", T["jar"] @ trs(0, -vy, z1 + .1), caida); poner(c.cascada(2.0, h - .3, .7, i + 9), W, "Cascada", T["jar"] @ trs(-vx, 0, z1 + .1, -math.pi / 2), caida)
    if i: poza_en(ox - 1.5, ox + 1.5, oy - NIV[i - 1][5] + .1, oy - vy - .05, abajo, [(ox, oy - vy - .75)], .35); poza_en(ox - NIV[i - 1][4] + .1, ox - vx - .05, oy - 1.3, oy + 1.3, abajo, [(ox - vx - .75, oy)], .35)
poza_en(ox - 2.6, ox + 2.6, oy - 14.2 - 2, oy - 13.05, 0, [(ox, oy - 13.8)], .5); poza_en(ox - 19.2, ox - 16.05, oy - 2.4, oy + 2.4, 0, [(ox - 16.8, oy)], .5); poza_en(31, 53, -32, -22, 0, [(42, -23)], .5)
niebla = c.Nodos("rocio"); niebla.t.nodes.remove(niebla.b); d = niebla.n("VectorMath", {0: niebla.n("TexCoord").outputs["Object"]}, operation="LENGTH").outputs["Value"]
niebla.une(niebla.n("VolumePrincipled", {"Color": (1, 1, 1, 1), "Anisotropy": .5, "Density": niebla.mat_("MULTIPLY", niebla.mat_("SUBTRACT", 1., niebla.rampa(d, .1, 1)), .5)}), niebla.sal.inputs["Volume"])
for i, (mx, my, z0, z1, vx, vy) in enumerate(NIV):
    z = NIV[i - 1][3] if i else .3; me = c.torno([(.02, -1), (.7, -.7), (1, 0), (.7, .7), (.02, 1)], 16, nombre="rocio"); poner(me, W, "Rocio", T["jar"] @ trs(0, -vy - .8, z + .4, 0, (1.6, 1.1, 1.1)), niebla.mat); poner(me, W, "Rocio", T["jar"] @ trs(-vx - .8, 0, z + .4, 0, (1.1, 1.5, 1.1)))

# ---------- 6 a 8. Luz, nubes y aire ----------
c.cielo(215, 16, 5.4, "ffc58a", .17, .7); mundo = bpy.data.worlds["cielo"]
c.volumen("Nubes", (-4200, 500, 640), (4200, 7500, 1150), "7_nubes", .0055, "ffffff", .5, (1100, .625, .13, 2.2))
c.volumen("Bruma", (-1800, -1800, -4), (1800, 2600, 70), "8_rayos", .0003, "f6e6d0", .6)
c.volumen("Polvo_via", (-14, -100, 0), (14, -10, 13), "8_rayos", .0022, "ffe6c4", .6); c.volumen("Vapor_jardin", (24, -36, 0), (61, -20.5, 9), "8_rayos", .006, "fff2df", .6)
c.camara("A", (-29, -122, 19), (6, -22, 12.5), 34, 95, 2.4); c.camara("B", (31, -40.5, 1.9), (43.5, -12, 7.6), 24, 25, 2.8); c.camara("C", (-.9, -79, 1.75), (.3, -52, 7.0), 24, 24, 2.8)
bpy.context.scene["receta"] = "render-planeta-cinematico: 1 terreno y cauce, 2 arquitectura, 3 vegetacion, 4 vida, 5 mapas de flujo, 6 luz, 7 nubes, 8 rayos, 9 acabado"
if A.blend:
    bpy.context.scene.camera = bpy.data.objects["A"]; bpy.context.scene.world = mundo; bpy.data.collections["0_base"].hide_render = True
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend), compress=True)
HORA = {"A": (222, 17), "B": (203, 27), "C": (232, 30)}
for cam in A.camaras.split(","):
    c.mover_sol(*HORA[cam])
    for p in map(int, A.pasos.split(",")):
        c.render(cam, p, f"{A.salida}/babilonia_{cam}_paso{p}.png", A.ancho, A.muestras, {"A": .2, "B": .4, "C": .4}[cam], neutro, mundo)
