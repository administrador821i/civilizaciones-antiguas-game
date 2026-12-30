"""Acrópolis de Atenas con el acabado de la receta render-planeta-cinematico.
Uso: PH=ph python atenas.py SALIDA [--pasos 0,1,..9] [--camaras A,B] [--ancho 960] [--muestras 64] [--blend escena.blend]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import argparse
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import comun as c
from comun import trs, poner, caja, instancia

ap = argparse.ArgumentParser(); ap.add_argument("salida"); ap.add_argument("--pasos", default="9"); ap.add_argument("--camaras", default="A,B,C")
ap.add_argument("--ancho", type=int, default=960); ap.add_argument("--muestras", type=int, default=64); ap.add_argument("--blend")
A = ap.parse_args(); azar = random.Random(447)
c.iniciar(); neutro = c.cielo_neutro()

SITIOS = {"par": (24, -16, -.06), "pro": (-38, 2, 0), "ere": (14, 26, 0), "ath": (-10, 2, math.pi)}
base = {k: c.importar(f"athens/{f}_lod0.glb", *SITIOS[k]) for k, f in
        {"par": "partenon_atenas", "pro": "propileos_atenas", "ere": "erecteion_cariatides", "ath": "atenea_promacos"}.items()}
T = {k: trs(x, -z, 0, g) for k, (x, z, g) in SITIOS.items()}
suelo0 = poner(caja((-900, -900, -1), (900, 900, -.02)), "0_base", "suelo_base"); suelo0["solo_base"] = True

# ---------- materiales ----------
marmol = c.muro("marmol_pentelico", "eee3cd", "marble_cliff_04", 5, .3, sillar=(1.25, .52), junta=.007, var=.06, aspereza=.5, relieve_m=.012, suciedad=.3, bisel=.04, color_suciedad="a5875c")
marmol_col = c.muro("marmol_tambores", "f0e6d2", "marble_cliff_04", 5, .28, sillar=(60, 1.35), junta=.006, var=.05, aspereza=.5, relieve_m=.008, suciedad=.3, desgaste=0, color_suciedad="a5875c")
marmol_fig = c.muro("marmol_figuras", "f3ead8", "marble_cliff_04", 3, .2, aspereza=.42, relieve_m=.004, suciedad=.25, desgaste=0, color_suciedad="a5875c")
azul = c.muro("azul_egipcio", "2b5fa3", "marble_cliff_04", 3, .3, aspereza=.55, relieve_m=.004, desgaste=.6, bisel=.02)
rojo = c.muro("rojo_cinabrio", "a23a2a", "marble_cliff_04", 3, .3, aspereza=.6, relieve_m=.004, desgaste=.5, bisel=.02)
oro = c.muro("oro", "d9a441", None, metal=1, aspereza=.28, suciedad=.25, bisel=.02, color_suciedad="7a5520")
bronce = c.muro("bronce", "a8763a", None, metal=1, aspereza=.36, suciedad=.6, desgaste=.5, color_suciedad="3f6b5c")
teja = c.muro("teja", "b5623f", "clay_floor_001", 4, .5, sillar=(.9, .75), junta=.02, var=.2, aspereza=.8, relieve_m=.01, bisel=.03)
eleusis = c.muro("piedra_eleusis", "4a4f5c", "marble_cliff_04", 3, .3, aspereza=.55, bisel=.02)
losa = c.muro("losa_via", "d8ccb4", "sandstone_cracks", 4, .4, sillar=(1.7, 1.1), junta=.014, var=.12, aspereza=.7, relieve_m=.015)
cal = c.muro("cal", "e6dac2", "clay_floor_001", 5, .5, aspereza=.85, suciedad=.5)
MAT = {"Mat_Pentelic_Marble": marmol, "Mat_Greek_Gold": oro, "Mat_Athena_Bronze": bronce, "Mat_Caryatid_Peplos": marmol_fig, "Mat_Egyptian_Blue": azul,
       "Mat_Eleusinian_Stone": eleusis, "Mat_Greek_Roof": teja, "Mat_Pediment_Blue": azul, "Mat_Parthenon_Frieze": marmol, "Mat_Greek_Coffer": marmol}

# ---------- 1. Roca: la meseta como SDF ----------
def roca_acropolis():
    paso = .7; a = (-128, -84, -36)
    P = c.rejilla(a, (112, 78, 2), paso); x, y, z = P
    d2 = ((np.abs((x + 1) / 80) ** 2.7 + np.abs((y + 3) / 53) ** 2.7) ** (1 / 2.7) - 1) * 53
    prof = np.clip(-z, 0, 40)
    bulto = c.ruido((x, y, z * .45), 34, 4, 3) * 5.5 + c.ruido((x, y, z * .25), 9, 3, 5) * 1.9
    estratos = 1.5 * np.abs(((z + c.ruido(P, 40, 2, 9) * 2.5) / 5.5) % 1 - .5)
    d = d2 - prof * .2 - np.maximum(prof - 21, 0) * 1.4 + (bulto + estratos) * np.clip(prof / 5, 0, 1)
    arriba = z + .04 + .05 * (1 + c.ruido((x, y, 0 * z), 5, 3, 7)) + np.clip(d2 + 7, 0, 7) ** 2 * .035
    d = np.maximum(d * .8, arriba)
    # rampa de subida a los Propileos
    t = np.clip((-52 - x) / 62, 0, 1); rampa = np.maximum(np.maximum(np.abs(y + 2) - 6.5 - prof * .16, z + .05 + t * 27), np.maximum(x + 50, -118 - x))
    d = c.s_union(d, rampa * .9, 1.2)
    # mella detrás para que la malla cierre por abajo
    return c.sdf_malla(np.maximum(d, a[2] + 1 - z), a, paso, "roca_acropolis")


def mat_roca(nombre, claro, cima, verde="7d7a45", escala=.16, k=1):
    m = c.Nodos(nombre); g = m.n("NewGeometry"); pos = g.outputs["Position"]; nz = m.n("SeparateXYZ", {0: g.outputs["Normal"]}).outputs[2]
    r1 = m.mezcla(m.n("TexNoise", {"Vector": pos, "Scale": .06, "Detail": 3.}).outputs[0], m.imagen("marble_cliff_01", "diff", pos, 13 * k, True), m.imagen("marble_cliff_04", "diff", pos, 17 * k, True))
    r1 = m.mezcla(.55, r1, c.lineal(claro), "MULTIPLY")
    tierra = m.mezcla(.7, m.imagen("sandstone_cracks", "diff", pos, 6 * k, True), c.lineal(cima), "MULTIPLY")
    seca = m.mezcla(m.rampa(m.n("TexNoise", {"Vector": pos, "Scale": escala, "Detail": 8., "Roughness": .7}).outputs[0], .45, .62), tierra, c.lineal(verde))
    pl = m.rampa(nz, .72, .93)
    m.une(m.mezcla(pl, r1, seca), m.b.inputs["Base Color"]); m.b.inputs["Roughness"].default_value = .88
    h = m.mat_("MULTIPLY", m.imagen("marble_cliff_01", "disp", pos, 13 * k), .9 * k); h2 = m.mat_("MULTIPLY", m.imagen("sandstone_cracks", "disp", pos, 6 * k), .12 * k)
    m.une(m.n("Bump", {"Strength": .9, "Distance": 1., "Height": m.n("Mix", {0: pl, 2: h, 3: h2}).outputs[0]}), m.b.inputs["Normal"])
    return m.mat


roca = poner(roca_acropolis(), "1_roca", "Roca_Acropolis", mat=mat_roca("roca_caliza", "e8d9bd", "d6c39a"))
arbol_roca = BVHTree.FromPolygons([v.co for v in roca.data.vertices], [p.vertices for p in roca.data.polygons])

ax = np.concatenate([-np.geomspace(4200, 60, 90), np.linspace(-55, 55, 30), np.geomspace(60, 4200, 90)]); X, Y = np.meshgrid(ax, ax, indexing="ij"); R = np.hypot(X, Y)
Z = -31 + c.ruido((X, Y, X * 0), 380, 4, 21) * 7 * np.clip(R / 400, .15, 1) + np.clip((R - 1300) / 2300, 0, 1) ** 1.3 * (60 + 45 * c.ruido((X, Y, X * 0), 1500, 5, 22)) * np.clip(1.15 + np.cos(np.arctan2(Y, X) - .3), .1, 2)
n = len(ax); idx = np.arange(n * n).reshape(n, n); fs = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
valle = poner(c.malla("valle", np.stack([X, Y, Z], -1).reshape(-1, 3), fs), "1_roca", "Valle", mat=mat_roca("tierra_valle", "a9a585", "b5a672", "5f6b38", .021, 14))
arbol_valle = BVHTree.FromPolygons([v.co for v in valle.data.vertices], [p.vertices for p in valle.data.polygons])


def apoyo(x, y, arbol=None, desde=400):
    for b in ([arbol] if arbol else [arbol_roca, arbol_valle]):
        p, nn, _, _ = b.ray_cast(Vector((x, y, desde)), Vector((0, 0, -1)))
        if p: return p, nn
    return None, None

# ---------- 2. Arquitectura ----------
Q = "2_arquitectura"
f_dorico, f_jonico = c.fuste(20, 0, "fuste_dorico"), c.fuste(24, .22, "fuste_jonico")
for f in (f_dorico, f_jonico): f.materials.append(marmol_col)
fig = {p: c.figura("fig_" + p, p) for p in ("calma", "porta")}; atenea = c.figura("atenea", "promacos", True, .0115)
SALTAR = ("Car_Gown", "Car_Torso", "Car_Head", "Car_Belt", "Par_PedFig", "Ath_Robe", "Ath_Torso", "Ath_Neck", "Ath_Head", "Ath_Helmet", "Ath_Arm", "Ath_Belt", "Ath_Aegis", "Par_AcroPeak", "Prop_NorthWing_Roof", "Prop_SouthWing_Roof", "Ere_Roof")
for k, obs in base.items():
    inv = T[k].inverted()
    for o in obs:
        if o.name.startswith(SALTAR): continue
        if "_Shaft" in o.name and "_Col_" in o.name or "Ion" in o.name and "_Shaft" in o.name:
            mn, mx = c.limites(o); r = (mx[0] - mn[0]) / 2
            poner(f_jonico if "Ion" in o.name else f_dorico, Q, "Fuste_" + o.name, Matrix.LocRotScale(Vector(((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2])), None, Vector((r, r, mx[2] - mn[2]))))
            continue
        me = o.data.copy(); q = poner(me, Q, "Cine_" + o.name)
        if o.name.startswith("Prop_SideWall"):  # el muro tapaba las columnas: se retrae para dejar los dos porticos libres
            for v in me.vertices: v.co.x = min(max(v.co.x, SITIOS["pro"][0] - 3.6), SITIOS["pro"][0] + 3.6)
        for i, m in enumerate(me.materials): me.materials[i] = MAT.get(m.name.split(".")[0], marmol)
        if o.name.startswith("Ath_Spear"): q.location = T[k].to_3x3() @ Vector((.42, -.42, 0))
        if len(me.polygons) < 40:
            b = q.modifiers.new("canto", "BEVEL"); b.width, b.segments = .035, 2


def caja_en(k, a, b, mat, bisel=.015, nombre="pieza"):
    return poner(caja(a, b, bisel), Q, nombre, T[k], mat)


def repetir(malla_, k, puntos, mat):
    """Misma pieza en muchos sitios, unida en una malla: (x, y, z, giro, escala)."""
    malla_.materials.clear(); malla_.materials.append(mat)
    for x, y, z, g, s in puntos: poner(malla_, Q, malla_.name, T[k] @ trs(x, y, z, g, s))


def friso_dorico(k, x0, x1, y0, y1, z0, z1, paso, metopas):
    """Triglifos azules y metopas rojas con relieve, con mútulos y gotas bajo la cornisa."""
    alto = z1 - z0
    tri = c.malla("triglifo", *sumar([((-.3 + .21 * i, -.09, 0), (-.3 + .21 * i + .17, .05, alto - .1)) for i in range(3)] + [((-.33, -.1, alto - .1), (.33, .05, alto))]), False)
    mut = c.malla("mutulo", *sumar([((-.3, -.45, 0), (.3, 0, .07))] + [((-.24 + .13 * i, -.4 + .16 * j, -.05), (-.18 + .13 * i, -.34 + .16 * j, 0)) for i in range(4) for j in range(3)]), False)
    panel = c.malla("metopa", *sumar([((-.38 * paso / 1.5, -.02, .04), (.38 * paso / 1.5, .02, alto - .12))]), False)
    T1, P1, M1, F1 = [], [], [], []
    for (a, b, fijo, g, eje) in ((x0, x1, y0, 0, 0), (x0, x1, y1, math.pi, 0), (y0, y1, x1, math.pi / 2, 1), (y0, y1, x0, -math.pi / 2, 1)):
        n = round((b - a) / paso); h = (b - a) / n
        for i in range(n + 1):
            u = a + h * i; q = (u, fijo) if eje == 0 else (fijo, u)
            T1.append((*q, z0, g, 1)); P1.append((*q, z1, g, 1))
            if i < n:
                u += h / 2; q = (u, fijo) if eje == 0 else (fijo, u); M1.append((*q, z0, g, 1)); P1.append((*q, z1, g, 1))
                if metopas:
                    dx, dy = math.sin(g), -math.cos(g)
                    for s in (-1, 1):
                        e = (alto - .2) / 1.85 * azar.uniform(.86, 1)
                        F1.append((q[0] + math.cos(g) * s * .2 + dx * .03, q[1] + math.sin(g) * s * .2 + dy * .03, z0 + .06, g + (0 if s < 0 else math.pi) + azar.uniform(-.5, .5), (e, e, e)))
    repetir(tri, k, T1, azul); repetir(panel, k, M1, rojo); repetir(mut, k, P1, azul)
    for m_ in (0, 1): repetir(fig[("calma", "porta")[m_]], k, F1[m_::2], marmol_fig)


def sumar(cajas):
    vs, fs = [], []
    for a, b in cajas:
        n = len(vs); vs += [(x, y, z) for z in (a[2], b[2]) for y in (a[1], b[1]) for x in (a[0], b[0])]
        fs += [tuple(n + i for i in f) for f in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
    return vs, fs


friso_dorico("par", -24.1, 24.1, -10.9, 10.9, 11.2, 12.6, 1.5, True)
friso_dorico("pro", -7.2, 7.2, -10.8, 10.8, 9.1, 10.4, 1.44, False)
# cubierta de tejas: cobijas, antefijas y sima
def cubierta(k, x0, x1, y_alero, z_alero, z_cumbre, paso=.75):
    largo = math.hypot(y_alero, z_cumbre - z_alero); inc = math.atan2(z_cumbre - z_alero, y_alero)
    perfil = [(math.cos(a) * .11, math.sin(a) * .1) for a in np.linspace(0, math.pi, 7)]
    vs, fs = [], []
    for j in range(int(largo / .8) + 1):
        t0, t1 = j * .8, min(largo, j * .8 + .84)
        for t, e in ((t0, 1.12), (t1, .94)): vs += [(x * e, -t, z * e + (.02 if e > 1 else 0)) for x, z in perfil]
        n = j * 14; fs += [(n + i, n + i + 1, n + 8 + i, n + 7 + i) for i in range(6)]
    cob = c.malla("cobija", vs, fs); cob.materials.append(teja)
    ante = c.torno([(.05, 0), (.16, .08), (.2, .24), (.14, .38), (.02, .46)], 10, nombre="antefija"); ante.materials.append(rojo)
    for i in range(int((x1 - x0) / paso) + 1):
        x = x0 + i * paso
        for s in (-1, 1):
            poner(cob, Q, "Cobija", T[k] @ Matrix.Translation((x, 0, z_cumbre + .02)) @ Matrix.Rotation(0 if s < 0 else math.pi, 4, "Z") @ Matrix.Rotation(inc, 4, "X"))
            poner(ante, Q, "Antefija", T[k] @ trs(x, s * (y_alero + .02), z_alero + .05, 0, (1, .4, 1)))
    caja_en(k, (x0, -.16, z_cumbre), (x1, .16, z_cumbre + .2), teja, .05, "Cumbrera")


def frontis(k, x0, x1, y, z0, z1):
    """Tejado a dos aguas con timpano, para las piezas que solo tenian una losa plana."""
    e = .35
    poner(c.malla("faldones", [(x0, -y, z0), (x1, -y, z0), (x1, 0, z1), (x0, 0, z1), (x0, y, z0), (x1, y, z0)], [(0, 1, 2, 3), (3, 2, 5, 4)], False), Q, "Faldones", T[k], teja)
    for x in (x0 + e, x1 - e): poner(c.malla("timpano", [(x, -y + e, z0), (x, y - e, z0), (x, 0, z1 - .15)], [(0, 1, 2)], False), Q, "Timpano", T[k], azul)
    ang = math.atan2(z1 - z0, y); l = math.hypot(y, z1 - z0)
    for x in (x0, x1):
        for s in (-1, 1): poner(caja((-.18, 0, -.26), (.18, l, .05), .03), Q, "Cornisa_inclinada", T[k] @ Matrix.Translation((x, s * y, z0)) @ Matrix.Rotation(math.pi if s > 0 else 0, 4, "Z") @ Matrix.Rotation(ang, 4, "X"), marmol)
    caja_en(k, (x0 - .15, -y - .15, z0 - .3), (x1 + .15, y + .15, z0 + .02), marmol, .05, "Cornisa"); cubierta(k, x0 + .1, x1 - .1, y, z0, z1)


T["ala_n"], T["ala_s"] = T["pro"] @ trs(-9.7, 15.1, 0), T["pro"] @ trs(-9.7, -15.1, 0)
frontis("pro", -7.4, 7.4, 11.0, 10.7, 13.2); frontis("ere", -10.9, 10.9, 6.2, 8.95, 10.5)
for k, s in (("ala_n", 1), ("ala_s", -1)):
    frontis(k, -4.4, 4.4, 4.6, 8.5, 9.9)
    caja_en(k, (-4.05, -4.25, 1.4), (4.05, 4.25, 2.3), marmol, .04, "Ortostato"); caja_en(k, (-4.0, -4.2, 7.3), (4.0, 4.2, 8.2), azul, .03, "Friso_ala")
    for x in (-2.6, 0, 2.6): poner(f_dorico, Q, "Fuste_ala", T[k] @ trs(x, -s * 4.3, 1.4, 0, (.42, .42, 5.6))); caja_en(k, (x - .6, -s * 4.3 - .6, 7.0), (x + .6, -s * 4.3 + .6, 7.3), marmol, .05, "Abaco_ala")
    caja_en(k, (-4.3, min(-s * 5.0, -s * 3.9), 7.3), (4.3, max(-s * 5.0, -s * 3.9), 8.25), marmol, .04, "Arquitrabe_ala"); caja_en(k, (-3.4, -s * 4.12 - .03, 1.5), (3.4, -s * 4.12 + .03, 6.9), eleusis, .01, "Fondo_ala")
    caja_en(k, (-4.4, min(-s * 5.2, -s * 4), 0), (4.4, max(-s * 5.2, -s * 4), 1.4), marmol, .04, "Podio_ala")
    for y in (-2.2, 0, 2.2): caja_en(k, (-3.98, y - .55, 3.6), (-3.88, y + .55, 5.6), eleusis, .02, "Ventana")
    for y0 in (-4.2, 3.6): caja_en(k, (-4.12, y0, 1.4), (-3.8, y0 + .6, 7.3), marmol, .03, "Anta")
for s in (-1, 1): caja_en("pro", (-3.75, s * 3.4 - .25, 1.0), (3.75, s * 3.4 + .25, 8.6), marmol, .04, "Jamba_pro")
for x in (-24.35, 24.35):
    for s in (-1, 1): poner(caja((-.3, 0, -.3), (.3, math.hypot(11.5, 3.45), .12), .04), Q, "Cornisa_inclinada", T["par"] @ Matrix.Translation((x, s * 11.5, 13.15)) @ Matrix.Rotation(math.pi if s > 0 else 0, 4, "Z") @ Matrix.Rotation(math.atan2(3.45, 11.5), 4, "X"), marmol)
# muralla que corona la roca, abierta en la rampa de los Propileos
muro_roca = c.muro("muralla", "d9c7a4", "marble_cliff_04", 4, .5, sillar=(1.9, .75), junta=.02, var=.16, aspereza=.85, relieve_m=.03, suciedad=.6)
borde = [(-1 + 76.5 * np.sign(math.cos(t)) * abs(math.cos(t)) ** (2 / 2.7), -3 + 50 * np.sign(math.sin(t)) * abs(math.sin(t)) ** (2 / 2.7)) for t in np.linspace(0, 2 * math.pi, 181)]
for (x0, y0), (x1, y1) in zip(borde, borde[1:]):
    if x0 < -50 and abs(y0 + 2) < 8.5: continue
    l = math.hypot(x1 - x0, y1 - y0); poner(caja((-.02, -.55, -4), (l + .02, .55, 1.5 + .25 * azar.random()), .05), Q, "Muralla", trs(x0, y0, 0, math.atan2(y1 - y0, x1 - x0)), muro_roca)
cubierta("par", -23.8, 23.8, 11.2, 13.1, 16.5)
# frontones: composición triangular de figuras exentas
for lado in (-1, 1):
    for i, y in enumerate(np.linspace(-8.6, 8.6, 15)):
        h = (3.05 * (1 - abs(y) / 11.2)) * .93
        if h < .5: continue
        poner(fig["porta" if i % 3 == 1 else "calma"], Q, "Fronton", T["par"] @ trs(lado * 24.15, y, 13.12, (0 if lado > 0 else math.pi) + azar.uniform(-.7, .7) - .3 * np.sign(y) * lado, h / 1.86), marmol_fig if i != 7 else None)
    for z0, z1 in ((13.1, 13.32),): caja_en("par", (lado * 24.1 - .5, -11.3, z0 - .05), (lado * 24.1 + .5, 11.3, z0 + .03), rojo, .01, "Geison")
    poner(fig["porta"], Q, "Acrotera", T["par"] @ trs(lado * 24.0, 0, 16.6, 0 if lado > 0 else math.pi, 1.25))
# puertas de bronce con paneles, ortostatos y friso jónico de la cella
for lado in (-1, 1):
    x = lado * 17.7
    for i in range(2):
        for j in range(4): caja_en("par", (x - .1, -2.1 + i * 2.2, 1.8 + j * 1.6), (x + .1, -.1 + i * 2.2, 3.2 + j * 1.6), bronce, .06, "Panel")
    for a, b in (((x - .3, -2.95, 1.5), (x + .3, -2.4, 8.6)), ((x - .3, 2.4, 1.5), (x + .3, 2.95, 8.6)), ((x - .35, -3.2, 8.2), (x + .35, 3.2, 8.9))): caja_en("par", a, b, marmol, .04, "Jamba")
caja_en("par", (-17.62, -7.32, 1.5), (17.62, 7.32, 2.6), marmol, .04, "Ortostatos")
caja_en("par", (-17.6, -7.3, 9.0), (17.6, 7.3, 9.9), azul, .03, "Friso_cella")
repetir(fig["calma"], "par", [(x, s * 7.32, 9.03, azar.uniform(0, 6), .46) for x in np.arange(-17.2, 17.4, .55) for s in (-1, 1)] + [(s * 17.62, y, 9.03, azar.uniform(0, 6), .46) for y in np.arange(-7, 7.2, .55) for s in (-1, 1)], marmol_fig)
caja_en("par", (-23.9, -10.7, 10.32), (23.9, 10.7, 10.5), marmol, .02, "Techo_peristilo")
# Erecteion: friso de figuras blancas sobre piedra oscura, cubierta y cariátides
repetir(fig["porta"], "ere", [(x, s * 5.84, 7.28, azar.uniform(0, 6), .5) for x in np.arange(-10.1, 10.2, .85) for s in (-1, 1)] + [(s * 10.54, y, 7.28, azar.uniform(0, 6), .5) for y in np.arange(-5.4, 5.5, .85) for s in (-1, 1)], marmol_fig)
for o in base["ere"]:
    if o.name.startswith("Car_Gown"):
        mn, mx = c.limites(o); e = (5.24 - mn[2]) / 1.84
        poner(fig["calma"], Q, "Cariatide", trs((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2], -math.pi / 2, (e * .92, e * .92, e)))
# Atenea Prómacos
poner(atenea, Q, "Atenea_Promacos", T["ath"] @ trs(0, 0, 3.0, 0, 4.15), bronce)
poner(c.torno([(1.9, 0), (1.92, .12), (1.7, .2), (1.2, .42), (.4, .55), (.05, .6)], 48, nombre="escudo"), Q, "Escudo_Umbo", T["ath"] @ Matrix.Translation((.45, 1.55, 5.15)) @ Matrix.Rotation(math.pi / 2, 4, "Y"), oro)
for k, (a, b) in {"par": ((-25.7, -12.5, -1.5), (25.7, 12.5, .06)), "pro": ((-14.4, -19.8, -1.5), (7.4, 19.8, .06)), "ere": ((-11.2, -9.9, -1.5), (11.2, 6.6, .06)), "ath": ((-3, -3, -1.5), (3, 3, .06))}.items(): caja_en(k, a, b, marmol, .04, "Euthynteria")
poner(caja((-31, -7, -.6), (42, 3, .02), .03), Q, "Via_Sacra", mat=losa)
rp = c.malla("rampa", [(-51, -7, .02), (-51, 3, .02), (-113, 3, -26.6), (-113, -7, -26.6)], [(0, 1, 2, 3)][::1], False); poner(rp, Q, "Via_Rampa", mat=losa)
for s in (-1, 1):
    b = poner(caja((-31.2, -.35, -.9), (31.2, .35, .9), .06), Q, "Pretil", Matrix.Translation((-82, -2 + s * 5.4, -13.0)) @ Matrix.Rotation(-math.atan2(26.6, 62), 4, "Y"), marmol)
    b.scale.x = math.hypot(26.6, 62) / 62

# ---------- 3. Vegetación ----------
V = "3_vegetacion"
olivo = c.planta("island_tree_02", None, 5.6); mata = c.planta("shrub_02", (.5, .6, .8), 1.1, 0); mata2 = c.planta("shrub_02", (.48, .5, .9), 1.5, 1)  # shortcut: island_tree_02 CC0 en lugar de olivo real (Poly Haven no tiene olivo); mata = c.planta("shrub_02", (.5, .6, .8), 1.1, 0); mata2 = c.planta("shrub_02", (.48, .5, .9), 1.5, 1)
hierbas = []
for i, (x, y) in enumerate((("8f8a4c", "b9a765"), ("6f7a3c", "a09a55"), ("c2ae72", "a89455"))):
    o = poner(c.mata_hierba(i), V, "mata"); o.data.materials.append(c.hoja_mat(f"hierba{i}", x, y)); hierbas.append(c.proto([o], f"hierba{i}"))
pedrusco = c.planta("boulder_01", (.5, .5, 1.5), .9)
ZONAS = [(-1.8, 49.8, 1.5, 31), (-53, -29, -23, 19.5), (2, 26, -37, -18.5), (-14, -6, -6, 2), (-120, 43, -8, 4)]
libre = lambda x, y, m=0: not any(a - m < x < b + m and p - m < y < q + m for a, b, p, q in ZONAS)
for i, (x, z, e) in enumerate([(-2, 26, 1.05), (32, 28, .95), (44, 14, 1.1), (52, -4, 1), (48, -32, 1.08), (14, -36, .96), (-12, -32, 1.12), (-26, -24, .92), (-24, 24, 1.02), (-50, -16, 1.06), (-50, 20, .98), (28, 38, 1.05)]):
    p, _ = apoyo(x, -z); y = -z
    if p: instancia(olivo, V, trs(x, y, p.z - .1, i * .85, e))
puestos = 0
for _ in range(60000):
    if puestos == 11000: break
    x, y = azar.uniform(-98, 98), azar.uniform(-72, 68)
    if not libre(x, y, 1): continue
    p, nn = apoyo(x, y, arbol_roca)
    if not p or nn.z < .55 or p.z < -30: continue
    puestos += 1; t = azar.random()
    instancia(azar.choice(hierbas) if t < .95 else mata if t < .97 else mata2 if t < .985 else pedrusco, V, trs(x, y, p.z - .05, azar.uniform(0, 6.28), azar.uniform(.6, 1.5) * (1 if t < .985 else .6)))
for _ in range(2600):  # hierba tupida junto a la camara a pie de via
    x, y = azar.uniform(-32, 25), azar.uniform(-28, -7.6)
    if libre(x, y, .3): instancia(azar.choice(hierbas), V, trs(x, y, apoyo(x, y, arbol_roca)[0].z - .03, azar.uniform(0, 6.28), azar.uniform(.5, 1.1)))
casas = []
for v in range(4):
    w, l, h = 5 + v, 7 + 1.5 * v, 3.2 + (v % 2) * 2.6
    cu = poner(caja((-w / 2, -l / 2, -2), (w / 2, l / 2, h), .05), Q, "casa", mat=cal)
    te = poner(c.malla("tejado", [(-w / 2 - .4, -l / 2 - .4, h), (w / 2 + .4, -l / 2 - .4, h), (0, -l / 2 - .4, h + w * .24), (-w / 2 - .4, l / 2 + .4, h), (w / 2 + .4, l / 2 + .4, h), (0, l / 2 + .4, h + w * .24)], [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], False), Q, "tejado", mat=teja)
    hu = [poner(caja((w / 2 - .05, y - .4, z), (w / 2 + .02, y + .4, z + 1.1)), Q, "hueco", mat=rojo if v % 2 else azul) for y in np.arange(-l / 2 + 1.2, l / 2 - .8, 2.2) for z in ((1.1, 3.9) if v % 2 else (1.1,))]
    casas.append(c.proto([cu, te] + hu, f"casa{v}"))
puestos = 0; ocup = set()
for _ in range(20000):
    if puestos == 2600: break
    r, a = 92 + 620 * azar.random() ** 1.25, azar.uniform(0, 6.283); x, y = r * math.cos(a), r * math.sin(a)
    if arbol_roca.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))[0] or (x < -80 and abs(y + 2) < 11): continue
    k = (int(x // 9.5), int(y // 9.5))
    if k in ocup: continue
    ocup.add(k); p, _ = apoyo(x, y, arbol_valle); puestos += 1; g = .35 * math.sin(x / 170) + azar.choice((0, 1.571)) + azar.uniform(-.08, .08)
    if azar.random() < .72: instancia(azar.choice(casas), Q, trs(x, y, p.z, g))
    else: instancia(olivo, V, trs(x, y, p.z - .1, a * 9, azar.uniform(.8, 1.5)))

# ---------- 4. Vida ----------
G = "4_vida"
COLORES = ("f1e9d6", "e9dcc0", "c99a4e", "8e3b2e", "3d5f8f", "d9cdb5", "7a8060")
gente = c.gentio(COLORES); telas = [bpy.data.materials["tela" + h] for h in COLORES]
cantaro = c.planta("ceramic_vase_02", None, .36); barro = c.muro("barro", "a8552f", "clay_floor_001", 1, .4, aspereza=.6, relieve_m=.002, suciedad=.3, desgaste=0)
def persona(x, y, z, g):
    e, i = azar.uniform(.9, 1.0), azar.randrange(len(gente)); poner(gente[i], G, "Persona", trs(x, y, z, g, e))
    if i % 2: instancia(cantaro, G, trs(x, y, z + 1.8 * e, g))
for i in range(70):
    x = azar.uniform(-30, 40); y = azar.gauss(-2, 2.6)
    if abs(x + 10) < 3.4 and abs(y + 2) < 3.4: continue
    p, _ = apoyo(x, y); persona(x, y, max(p.z, .02), (0 if x < -12 else azar.choice((0, math.pi))) + azar.uniform(-.8, .8))
for i in range(26): x = azar.uniform(-108, -54); persona(x, azar.uniform(-6, 2), .02 + (x + 51) * 26.6 / 62, azar.uniform(-.5, .5))
for i in range(22): persona(*(T["par"] @ Vector((-24.9 + azar.uniform(0, .9) + azar.choice((0, 3.6)), azar.uniform(-9, 9), 0)))[:2], 1.5 if False else 1.52, azar.uniform(0, 6))
tripode = c.torno([(.5, 0), (.42, .1), (.16, .25), (.13, 1.1), (.2, 1.3), (.55, 1.55), (.6, 1.78), (.52, 1.75), (.3, 1.6)], 20, nombre="tripode")
fuegos = [c.fuego(1.0, i) for i in range(3)]
for x, z in ((-22, -4.8), (-22, 8.8), (-12, -4.8), (-12, 8.8), (6, -4.8), (6, 8.8)):
    y = -z; h = max(apoyo(x, y)[0].z, 0); poner(tripode, G, "Tripode", trs(x, y, h), bronce); poner(fuegos[int(x + y) % 3], G, "Fuego", trs(x, y, h + 1.6, x))
    l = bpy.data.lights.new("luz_fuego", "POINT"); l.energy, l.color, l.shadow_soft_size = 160, (1, .55, .22), .3; poner(l, G, "Luz_fuego", trs(x, y, h + 2.3))
anfora = c.planta("ceramic_vase_02", None, .75)
for v in (cantaro, anfora):
    for o in v.objects: o.data.materials.clear(); o.data.materials.append(barro)
for x, y in ((-5.4, -4.6), (-5.2, -5.1), (-6.0, -5.2), (-14.6, .8), (-15.2, .5), (-4.4, 3.6), (.6, 3.9), (1.1, 4.2)): instancia(anfora, G, trs(x, y, max(apoyo(x, y)[0].z, .02), x))
def tela(ancho, alto):
    u, v = np.linspace(0, 1, 26), np.linspace(0, 1, 30); U, W = np.meshgrid(u, v, indexing="ij"); s = W * .28 * np.sin(U * 9 + W * 5) + W * W * .5
    i = np.arange(U.size).reshape(U.shape); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    return c.malla("estandarte", np.stack([s, (U - .5) * ancho, -W * alto], -1).reshape(-1, 3), f)
est = tela(1.3, 4.6)
for i, x in enumerate(np.arange(-2.5, 40, 8.5)):
    for y in (-8.6, 4.6):
        if abs(x + 10) < 5 or not (libre(x, y) or y < -8): continue
        h = apoyo(x, y)[0].z; poner(c.torno([(.07, 0), (.06, 7.2), (.13, 7.3), (.02, 7.6)], 10, nombre="mastil"), G, "Mastil", trs(x, y, h), oro)
        poner(caja((-.04, -.8, 6.75), (.04, .8, 6.85)), G, "Verga", trs(x, y, h), oro); q = poner(est.copy(), G, "Estandarte", trs(x, y, h + 6.8)); q.data.materials.append(telas[3 + i % 2])

# ---------- 6 a 8. Luz, nubes y aire ----------
c.cielo(168, 13, 5.2, "ffc98a", .16, .7); mundo = bpy.data.worlds["cielo"]
c.volumen("Nubes", (500, -4200, 620), (6500, 4200, 1100), "7_nubes", .006, "ffffff", .5, (1000, .6, .13, 2.2))
c.volumen("Bruma", (-1600, -1600, -60), (2600, 2600, 90), "8_rayos", .00016, "e9eef5", .6)
p0, p1 = T["par"] @ Vector((-22.9, -10, 0)), T["par"] @ Vector((-17.75, 10, 0))
c.volumen("Incienso", (min(p0.x, p1.x), min(p0.y, p1.y), 1.55), (max(p0.x, p1.x), max(p0.y, p1.y), 10.2), "8_rayos", .045, "ffeed8", .6)

c.camara("A", (-150, -66, 15), (-6, -1, 2), 38, 135, 2.0)
pb = T["par"] @ Vector((-18.9, 9.6, 3.1)); qb = T["par"] @ Vector((-20.6, -8, 4.9)); c.camara("B", pb, qb, 24, 9, 2.8)
c.camara("C", (-27, -12.5, 1.75), (6, 6, 7.2), 26, 24, 2.8)
bpy.context.scene["receta"] = "render-planeta-cinematico: 1 SDF, 2 arquitectura, 3 vegetacion, 4 vida, 6 luz, 7 nubes, 8 rayos, 9 acabado (5 no aplica: sin agua)"
if A.blend:
    bpy.context.scene.camera = bpy.data.objects["A"]; bpy.context.scene.world = mundo; bpy.data.collections["0_base"].hide_render = True
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend), compress=True)
HORA = {"A": (212, 17), "B": (224, 24), "C": (208, 15)}  # azimut y altura del Sol en cada plano
for cam in A.camaras.split(","):
    c.mover_sol(*HORA[cam])
    for p in map(int, A.pasos.split(",")):
        c.render(cam, p, f"{A.salida}/atenas_{cam}_paso{p}.png", A.ancho, A.muestras, {"A": .1, "B": -.65, "C": .3}[cam], neutro, mundo)
