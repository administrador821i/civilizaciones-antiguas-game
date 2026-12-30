"""Fauna nativa de Gliese 163 d segun la lamina "Xenobiologia y fauna" (25 dic 2026):
Kryo-Estrider gigante, Deslizador de ventisca, Taladrador subterraneo, Tripodopodo de escarcha, Cryo-sifido.

Ejecutar: <blender python> blender_scripts/gliese_163d/24_fauna_gliese.py [-- <carpeta> [especie...]]
Por cada especie: gliesfauna_<especie>.glb (LOD0, ~5000 tris, color horneado) y _lod1.glb (~500 tris).
Sin esqueleto: son estaticas; el movimiento lo pone el juego (desplazamiento y oscilacion).
Reutiliza el campo de distancia, la malla, el horneado y la exportacion de 23_gliesanos.py.
Medidas en metros, Y arriba, +Z hacia delante.
"""
import importlib.util
import math
import os
import sys

import bpy
import numpy as np

_D = os.path.dirname(os.path.abspath(__file__))


def _carga(nombre, fichero):
    s = importlib.util.spec_from_file_location(nombre, os.path.join(_D, fichero))
    m = importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


G = _carga("g23", "23_gliesanos.py")
H = G.H
seg, eli, caja, une, quita, hoja, sim, liso = G.seg, G.eli, G.caja, G.une, G.quita, G.hoja, G.sim, G.liso
SALIDA = os.path.join(H.DIR_SALIDA)

ACERO, CAPA, CIAN, OSC, MEMB, PALIDO = (.30, .36, .42), (.52, .60, .66), (.05, .75, .95), (.11, .14, .18), (.60, .72, .82), (.76, .80, .84)


def _lim(*pts, m=.12):
    a = np.array(pts, float)
    return tuple(a.min(0) - m), tuple(a.max(0) + m)


def estrider_cuerpo(P):
    Q = sim(P)
    d = une(.08, eli(P, (0, .95, 0), (.52, .40, 1.25)), eli(P, (0, .72, 1.30), (.38, .30, .42)))
    for k in range(-4, 5):
        d = une(.03, d, eli(P, (0, 1.20 - .03 * abs(k), k * .27), (.44 - .03 * abs(k), .12, .17)))
    d = une(.04, d, eli(P, (0, .95, -1.25), (.30, .30, .30)))
    d = une(.03, d, hoja(Q, (.10, .82, 1.45), (.36, .64, 1.95), .06, .05, (0, 1, 0)))  # mandibulas de hielo
    return d


def estrider_pata(s, z0):
    def f(P):
        hip, knee, foot = (s * .42, .95, z0), (s * .98, .55, z0 + .05), (s * 1.12, .02, z0 + .12)
        return une(.03, seg(P, hip, knee, .09, .06), seg(P, knee, foot, .06, .03), seg(P, foot, (foot[0], -.02, foot[2] + .07), .03, .005))
    return f


def estrider_organos(P):
    return np.minimum(eli(P, (.46, .98, .5), (.07, .07, .07)), np.minimum(eli(P, (-.46, .98, .5), (.07, .07, .07)), eli(P, (0, 1.22, 1.16), (.05, .05, .05))))


def fauna():
    """especie -> (partes [(campo, lo, hi, paso, tris, color)])"""
    E = {}
    e_cuerpo = [(estrider_cuerpo, *_lim((0, 0, -1.4), (0, 1.5, 1.9), (.7, .4, 1.2), m=.1), .012, 3600, liso(CAPA, 0, .18, 40))]
    e_patas = [(estrider_pata(s, z), *_lim((s * .4, 0, z - .2), (s * 1.2, 1.05, z + .3), m=.08), .010, 420, liso(ACERO, 0, .2, 30))
               for s in (1, -1) for z in (-.9, 0, .9)]
    e_org = [(estrider_organos, *_lim((-.6, .9, .4), (.6, 1.3, 1.25), m=.05), .008, 160, liso(CIAN, 1.0))]
    E["kryo_estrider"] = e_cuerpo + e_patas + e_org

    def ventisca_cuerpo(P):
        Q = sim(P)
        d = une(.05, eli(P, (0, 1.6, 0), (.20, .20, .85)), eli(P, (0, 1.62, .85), (.18, .17, .26)))
        d = une(.03, d, hoja(Q, (.10, 1.62, -.2), (.9, 1.62, -1.0), .09, .03, (0, 1, 0)))
        return d

    def ventisca_ala(P):
        Q = sim(P)
        d = hoja(Q, (.18, 1.66, .30), (1.95, 1.95, -.40), .45, .018, (0, 1, .3))
        d = np.minimum(d, hoja(Q, (.20, 1.60, -.20), (1.40, 1.55, -1.00), .30, .016, (0, 1, -.2)))
        return d

    def ventisca_filamentos(P):
        Q = sim(P); d = 9
        for i in range(4):
            z = .4 - i * .45
            d = np.minimum(d, hoja(Q, (.25, 1.55, z), (1.1 + .2 * i, 1.35, z - .9), .025, .012, (0, 1, 0)))
        return d

    def ventisca_sacos(P):
        return np.minimum(eli(P, (0, 1.42, .1), (.14, .08, .22)), eli(P, (0, 1.80, -.2), (.10, .12, .14)))

    E["deslizador_ventisca"] = [
        (ventisca_cuerpo, *_lim((-.3, 1.3, -1.1), (.3, 1.9, 1.2)), .010, 2400, liso(PALIDO, 0, .15, 50)),
        (ventisca_ala, *_lim((0, 1.3, -1.2), (2.1, 2.2, .6), m=.05), .008, 1400, liso(MEMB, 0, .1, 25)),
        (ventisca_filamentos, *_lim((0, 1.2, -2.2), (1.7, 1.9, .5), m=.05), .010, 500, liso(MEMB, 0, .1, 25)),
        (ventisca_sacos, *_lim((-.2, 1.2, -.5), (.2, 2.0, .4)), .008, 240, liso(CIAN, 1.0)),
    ]

    def taladrador_cuerpo(P):
        Q = sim(P); d = 9
        n = 16
        for i in range(n):
            t = i / (n - 1); z = -2.2 + 3.9 * t
            r = .23 - .10 * t
            d = np.minimum(d, eli(Q, (0, .26 + .03 * math.sin(i * .7), z), (r, r * .92, .16)))
        d = une(.02, d, eli(P, (0, .28, 1.78), (.27, .23, .30)))
        return d

    def taladrador_mandibulas(P):
        Q = sim(P)
        return une(.01, hoja(Q, (.15, .24, 2.00), (.40, .14, 2.42), .09, .05, (0, 1, 0)), hoja(Q, (.10, .30, 2.02), (.22, .38, 2.36), .05, .03, (0, 1, 0)))

    def taladrador_placas(P):
        Q = sim(P); d = 9
        for i in range(10):
            z = -1.9 + i * .38
            d = np.minimum(d, hoja(Q, (.02, .42, z), (.08, .60, z + .05), .07, .02, (1, 0, 0)))
        return d

    E["taladrador_subterraneo"] = [
        (taladrador_cuerpo, *_lim((-.35, 0, -2.5), (.35, .6, 2.1)), .012, 3800, liso(CAPA, 0, .2, 35)),
        (taladrador_mandibulas, *_lim((-.6, 0, 1.8), (.6, .6, 2.6)), .008, 420, liso(PALIDO, 0, .1, 40)),
        (taladrador_placas, *_lim((-.2, .3, -2.1), (.2, .8, 1.5)), .008, 300, liso(OSC, 0, .1, 40)),
        (lambda P: eli(P, (0, .30, -2.27), (.07, .07, .07)), *_lim((-.2, .1, -2.5), (.2, .5, -2.0)), .008, 120, liso(CIAN, 1.0)),
    ]

    def tripo_cuerpo(P):
        Q = sim(P)
        d = une(.06, eli(P, (0, .88, 0), (.42, .30, .60)), eli(P, (0, .82, .62), (.26, .22, .28)))
        for i in range(6):
            z = -.45 + i * .18
            d = une(.02, d, hoja(Q, (.10, 1.05, z), (.14, 1.42 - .04 * i, z - .06), .08, .04, (1, 0, 0)))
        return d

    def tripo_pata(th):
        hip = (.30 * math.cos(th), .86, .30 * math.sin(th))
        knee = (.95 * math.cos(th), .92, .95 * math.sin(th))
        foot = (1.05 * math.cos(th), .02, 1.05 * math.sin(th))
        return lambda P: une(.02, seg(P, hip, knee, .07, .045), seg(P, knee, foot, .045, .02))

    def tripo_sensores(P):
        Q = sim(P)
        d = seg(Q, (.14, 1.00, .50), (.22, 1.45, .62), .03, .02)
        return np.minimum(d, eli(Q, (.30, 1.56, .82), (.04, .04, .04)))

    E["tripodopodo_escarcha"] = [
        (tripo_cuerpo, *_lim((-.5, .4, -.9), (.5, 1.6, .8)), .012, 3000, liso(CAPA, 0, .18, 35)),
    ] + [(tripo_pata(math.radians(a)), *_lim((-1.2, 0, -1.2), (1.2, 1.0, 1.2), m=.0), .009, 380,
          liso(ACERO, 0, .15, 30)) for a in (90, 210, 330)] + [
        (tripo_sensores, *_lim((0, .9, .4), (.4, 1.7, .9)), .007, 160, liso(CIAN, 1.0)),
    ]

    def cryo_cuerpo(P):
        Q = sim(P)
        d = une(.05, eli(P, (0, .30, 0), (.42, .20, .40)), eli(P, (0, .34, .34), (.24, .16, .18)))
        for i in range(5):
            z = -.22 + i * .12
            d = une(.015, d, hoja(Q, (.18, .44, z), (.24, .60, z - .02), .05, .025, (0, 0, 1)))
        return d

    def cryo_ojos(P):
        Q = sim(P)
        return np.minimum(eli(Q, (.10, .40, .36), (.05, .05, .05)), eli(Q, (.20, .39, .26), (.035, .035, .035)))

    def cryo_patas(P):
        Q = sim(P); d = 9
        for z in (-.15, 0, .15, .30):
            d = np.minimum(d, une(.02, seg(Q, (.34, .26, z), (.66, .04, z + .04), .038, .018), seg(Q, (.66, .04, z + .04), (.70, .01, z + .04), .018, .008)))
        return d

    def cryo_pinzas(P):
        Q = sim(P)
        d = une(.02, seg(Q, (.30, .30, .26), (.56, .34, .62), .05, .04), seg(Q, (.56, .34, .62), (.62, .30, .92), .04, .03))
        d = une(.01, d, hoja(Q, (.60, .32, .90), (.72, .28, 1.02), .07, .02, (0, 1, 0)), hoja(Q, (.60, .30, .92), (.70, .26, 1.00), .05, .02, (0, 1, 0)))
        return d

    E["cryo_sifido"] = [
        (cryo_cuerpo, *_lim((-.5, 0, -.5), (.5, .6, .6)), .010, 2400, liso(CAPA, 0, .2, 30)),
        (cryo_ojos, *_lim((-.2, .3, .2), (.2, .5, .45)), .006, 120, liso(CIAN, 1.0)),
        (cryo_patas, *_lim((-.8, 0, -.3), (.8, .35, .5), m=.02), .007, 520, liso(ACERO, 0, .2, 30)),
        (cryo_pinzas, *_lim((-.9, .2, .2), (.9, .5, 1.1), m=.05), .008, 320, liso(PALIDO, 0, .12, 40)),
    ]
    return E


def criatura(nombre, partes, carpeta):
    """LOD0 horneado y LOD1 estatico; mismo flujo que los habitantes."""
    H.limpiar()
    altas, bajas, lejos = [], [], []
    for i, p in enumerate(partes):
        V, C = G.malla_sdf(p)
        if not C:
            raise RuntimeError(f"{nombre}: la parte {i} sale vacia")
        o = G.objeto(f"p{i}", V, C)
        me, me1 = G.reducir(o, p[4]), G.reducir(o, max(8, p[4] * .085))
        for lista, m in ((bajas, me), (lejos, me1)):
            q = bpy.data.objects.new("b", m); bpy.context.scene.collection.objects.link(q); lista.append(q)
        G.pintar(lejos[-1], p[5]); G.pintar(o, p[5]); altas.append(o)
    alta, baja, l1 = G.unir(altas, "alta"), G.unir(bajas, "gliesfauna_" + nombre), G.unir(lejos, f"gliesfauna_{nombre}_lod1")
    l1.data.color_attributes.remove(l1.data.color_attributes["Brillo"]); l1.data.materials.append(H.material_color("fauna_lejos", .6))
    bpy.context.view_layer.objects.active = baja; bpy.ops.object.select_all(action="DESELECT"); baja.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode="OBJECT")
    l1.hide_render = True
    G.hornear(alta, baja, nombre); bpy.data.objects.remove(alta)
    G.exportar(os.path.join(carpeta, f"gliesfauna_{nombre}.glb"), [baja], False)
    G.exportar(os.path.join(carpeta, f"gliesfauna_{nombre}_lod1.glb"), [l1], False)
    print(f"[{nombre}] triangulos {H.tris_de([baja])} / lejos {H.tris_de([l1])}", flush=True)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    carpeta = a[0] if a else SALIDA
    os.makedirs(carpeta, exist_ok=True)
    E = fauna()
    for nombre in (a[1:] or list(E)):
        criatura(nombre, E[nombre], carpeta)
