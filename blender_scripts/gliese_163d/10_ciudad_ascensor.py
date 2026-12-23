"""Ascensor espacial de Gliese 163 d (segunda vuelta): base r 26 con 8 nervios en curva cóncava que se funden en un
fuste a y = 110 m (r 5); fuste de cuatro pilastras de panel con celosía X de metal, anillos cada 40 m, núcleo de cristal
`fachada` que se afina hasta r 2 a 700 m. Arcos entre nervios a ras de suelo, anillo-plataforma con pabellones y cabinas.
Uso: blender -b --python 10_ciudad_ascensor.py -- [carpeta_salida]"""
import os, sys, math, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)
TAU = math.tau
ALTO = 700.0
Y_FUSTE = 110.0


def radio_fuste(y):
    """r = 5 en y = 110 m y se afina hasta 2 m en la punta"""
    t = min(1.0, max(0.0, (y - Y_FUSTE) / (ALTO - Y_FUSTE)))
    return 5.0 - 3.0 * t ** .8


def ascensor():
    P = L.Pieza('ascensor', flexmax=ALTO)
    n8 = 8

    # base de hormigón (r 26) y anillo de panel
    E.loft_perfiles(P, 'hormigon', [(-1.5, E.superelipse(26.0, 26.0, p=2, n=72)), (1.0, E.superelipse(26.0, 26.0, p=2, n=72))])
    E.loft_perfiles(P, 'panel', [(1.0, E.superelipse(26.0, 26.0, p=2, n=72)), (1.6, E.superelipse(25.6, 25.6, p=2, n=72))])
    E.loft_perfiles(P, 'metal_osc', [(1.6, E.superelipse(25.0, 25.0, p=2, n=72)), (1.9, E.superelipse(25.0, 25.0, p=2, n=72))])

    # ocho nervios en curva cóncava: arrancan en r 26 y suben hasta fundirse en el fuste a y = 110
    for k in range(n8):
        a = k / n8 * TAU + .2; pts = []
        for i in range(41):
            s = i / 40
            r = 5.0 + 21.0 * (1 - s) ** 2.2
            y = 2.0 + (Y_FUSTE - 2.0) * s ** 1.7
            ang = a + .04 * math.sin(s * 3)
            pts.append((math.cos(ang) * r, y, math.sin(ang) * r))
        P.tubo('panel', pts, lambda t: 2.3 * (1 - t) ** 1.4 + .9, n=8)   # contrafuerte: 2.3 m en la base, 0.9 m arriba

    # arcos a ras de suelo entre nervios consecutivos, con pabellón de acceso en cada hueco
    for k in range(n8):
        a0 = k / n8 * TAU + .2; a1 = (k + 1) / n8 * TAU + .2
        pts = []
        for i in range(13):
            u = i / 12; ang = a0 + (a1 - a0) * u
            pts.append((math.cos(ang) * 17.5, 1.5 + 5.5 * math.sin(math.pi * u) ** .8, math.sin(ang) * 17.5))
        P.tubo('panel', pts, .7, n=6)
        am = (a0 + a1) / 2
        P.caja('panel', (math.cos(am) * 22.0, 2.4, math.sin(am) * 22.0), (3.4, 2.6, 3.4), ang=-am)
        P.caja('ventana', (math.cos(am) * 22.0 + math.cos(am) * 1.72, 2.2, math.sin(am) * 22.0 + math.sin(am) * 1.72), (.12, 1.6, 2.6), ang=-am)
        P.caja('metal', (math.cos(am) * 22.0, 4.2, math.sin(am) * 22.0), (3.8, .2, 3.8), ang=-am)

    # cuatro pilastras de panel del fuste, con celosía X de metal entre ellas
    pil = []
    for k in range(4):
        a = k * TAU / 4 + TAU / 8; pts = []
        for i in range(61):
            y = Y_FUSTE + (ALTO - Y_FUSTE) * i / 60
            r = radio_fuste(y) * .82
            pts.append((math.cos(a) * r, y, math.sin(a) * r))
        pil.append(pts)
        P.tubo('panel', pts, lambda t: .62 - .3 * t, n=6)
    def punto(kk, yy):
        a = kk * TAU / 4 + TAU / 8; r = radio_fuste(yy) * .82
        return (math.cos(a) * r, yy, math.sin(a) * r)
    for y in range(int(Y_FUSTE), int(ALTO) - 20, 20):
        for k in range(4):
            k2 = (k + 1) % 4
            P.tubo('metal', [punto(k, y), punto(k2, y + 20)], .09, n=4)
            P.tubo('metal', [punto(k2, y), punto(k, y + 20)], .09, n=4)
    # anillos cada 40 m
    for y in range(int(Y_FUSTE) + 20, int(ALTO) - 10, 40):
        r = radio_fuste(y)
        E.loft_perfiles(P, 'panel', [(y, E.superelipse(r + .35, r + .35, p=2, n=32)), (y + .55, E.superelipse(r + .35, r + .35, p=2, n=32))])
    # núcleo de cristal que se afina entre las pilastras (fachada)
    filas = []
    for i in range(0, 60):
        y = Y_FUSTE + (ALTO - Y_FUSTE) * i / 59
        r = radio_fuste(y) * .6
        filas.append([(math.cos(j / 16 * TAU) * r, y, math.sin(j / 16 * TAU) * r) for j in range(17)])
    P.grid('fachada', filas)
    # collar de unión y estación superior
    E.loft_perfiles(P, 'metal_osc', [(Y_FUSTE - .4, E.superelipse(5.6, 5.6, p=2, n=32)), (Y_FUSTE + .4, E.superelipse(5.6, 5.6, p=2, n=32))])
    P.disco('panel', (0, ALTO - 1.0, 0), 2.4, n=24, up=True)
    P.esfera('luz_azul', (0, ALTO + .8, 0), .45, sub=1)
    P.tubo('metal', [(0, ALTO - 1.0, 0), (0, ALTO + .8, 0)], .07, n=5)
    # cabinas con luces azules sobre el fuste
    for alt, a in ((230, .3), (380, 2.1), (520, 3.9), (640, 5.4)):
        r = radio_fuste(alt) * .82 + 1.6
        cx, cz = math.cos(a) * r, math.sin(a) * r
        P.caja('metal', (cx, alt, cz), (2.6, 2.6, 2.6), ang=a)
        P.caja('ventana', (cx + math.cos(a) * 1.31, alt + .2, cz + math.sin(a) * 1.31), (.1, 1.5, 2.2), ang=a)
        P.caja('luz_azul', (cx, alt - 1.4, cz), (2.2, .16, 2.2), ang=a)
    # anillo-plataforma a 14 m entre el fuste y los contrafuertes, con barandilla
    P.lathe('panel', [(6.0, 14.0), (17.0, 14.0), (17.0, 14.9), (6.0, 14.9)], n=72)
    P.tubo('metal', [(17.0 * math.cos(k / 48 * TAU), 15.9, 17.0 * math.sin(k / 48 * TAU)) for k in range(49)], .08, n=4)
    # ventisquero continuo en anillo pegado a la base (abierto por el acceso)
    n = 48; pts = [(math.cos(k / n * TAU) * 27.5, math.sin(k / n * TAU) * 27.5) for k in range(n)]
    P.ventisquero(pts, 3.2, 1.0, semilla=77, sgn=-1.0, cerrado=True, M=4)
    return P


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'ascensor': ascensor}, argv)
