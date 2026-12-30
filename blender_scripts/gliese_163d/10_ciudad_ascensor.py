"""Ascensor espacial de Gliese 163 d según la lámina: tablero circular sobre ocho patas en arco, seis contrafuertes anchos
de curva cóncava que se cierran en un fuste, núcleo de cristal con raíles, anillos y mástiles. Alto 390 m a escala 1.
Uso: blender -b --python 10_ciudad_ascensor.py -- [carpeta_salida]"""
import os, sys, math, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)
TAU = math.tau
ALTO = 390.0


def radio_fuste(y):
    """radio exterior de las seis pilastras: arranca en 13 m sobre el tablero, cae en curva cóncava y se afina hasta la punta"""
    if y < 70: return 3.9 + 9.3 * max(0.0, 1 - (y - 8.0) / 62.0) ** 2.7
    return 3.9 - 1.9 * ((y - 70) / (ALTO - 70)) ** .8


def ascensor():
    P = L.Pieza('ascensor', flexmax=ALTO); N = 6
    # tablero sobre el agua: losa de borde en bisel, con planta técnica acristalada debajo
    P.lathe('panel', [(12.0, 6.3), (20.5, 6.6), (22.6, 7.3), (22.8, 7.9), (22.0, 8.2), (0.01, 8.3)], n=72)
    P.lathe('metal_osc', [(20.6, 6.55), (12.0, 6.2)], n=72)
    P.lathe('fachada', [(12.6, -1.0), (12.2, 6.4)], n=60)
    for y in (1.2, 3.4): P.lathe('panel', [(12.5, y), (13.3, y), (13.3, y + .4), (12.4, y + .4)], n=60)
    for k in range(24):
        a = k / 24 * TAU; P.caja('panel', (math.cos(a) * 12.8, 2.6, math.sin(a) * 12.8), (.7, 7.4, .5), -a)
    # ocho patas en arco: cada una baja del borde del tablero al agua; entre patas, el intradós curvo
    for k in range(8):
        a = (k + .5) / 8 * TAU
        P.pala('panel', [(27.6, -1.8, 3.6, 4.2), (26.6, .0, 3.3, 3.6), (25.0, 2.2, 3.1, 3.0), (23.6, 4.4, 3.3, 3.0), (22.7, 6.2, 4.4, 4.6), (22.4, 7.4, 6.0, 7.0)], a, n=2)
        P.caja('hormigon', (math.cos(a) * 26.0, -.4, math.sin(a) * 26.0), (6.0, 1.6, 5.2), -a)
        b = k / 8 * TAU; arco = []                                               # arco entre patas, bajo el borde
        for i in range(11):
            u = i / 10; t = a - TAU / 8 + TAU / 8 * u; arco.append((math.cos(t) * 22.3, 3.0 + 3.7 * math.sin(math.pi * u) ** .55, math.sin(t) * 22.3))
        P.tubo('panel', arco, .55, n=5)
    # cubierta: barandilla, pabellones y mástiles
    P.tubo('metal', [(22.2 * math.cos(k / 72 * TAU), 9.1, 22.2 * math.sin(k / 72 * TAU)) for k in range(73)], .07, n=3)
    for k in range(16):
        a = (k + .3) / 16 * TAU; r = 18.4 + 1.6 * (k % 3); h = 1.2 + .7 * (k % 2)
        P.caja('panel', (math.cos(a) * r, 8.3 + h / 2, math.sin(a) * r), (2.6, h, 3.4), -a); P.caja('fachada', (math.cos(a) * (r + 1.32), 8.3 + h * .55, math.sin(a) * (r + 1.32)), (.06, h * .5, 2.8), -a)
    for k in range(8):
        a = (k + .12) / 8 * TAU; h = (7.5, 5.0, 6.2)[k % 3]
        P.tubo('metal', [(math.cos(a) * 21.4, 8.0, math.sin(a) * 21.4), (math.cos(a) * 21.4, 8.2 + h, math.sin(a) * 21.4)], .16, n=4)
    # seis pilastras anchas de curva cóncava: abajo separadas, arriba casi un fuste cerrado
    ys = [7.0, 9, 11, 13, 15.5, 18, 21, 25, 30, 36, 43, 51, 60, 70, 90, 120, 160, 210, 270, 330, ALTO]
    for k in range(N):
        a = (k + .5) / N * TAU
        P.pala('panel', [(radio_fuste(y), y, max(1.5, radio_fuste(y) * .62) if y > 30 else 2.5 + 1.0 * (1 - (y - 7) / 23), .8 + 2.4 * max(0, 1 - (y - 7) / 45)) for y in ys], a, n=2)
        # nervio exterior: una línea en relieve que recorre la pilastra
        P.pala('metal', [(radio_fuste(y) + .22, y, .5, .5) for y in ys], a)
        # segunda hoja interior, más estrecha: en la lámina cada contrafuerte es doble y deja ver el hueco
        P.pala('panel', [(radio_fuste(y) * .74 + .3, y, 1.5, .8) for y in ys if y < 62], a + .30, n=1)
    # núcleo de cristal con cuatro raíles de cabinas
    P.lathe('fachada', [(5.6, 8.0), (4.4, 16), (3.6, 28), (3.2, 45), (3.0, 70)] + [(radio_fuste(y) * .80, y) for y in ys if y > 70], n=24)
    for k in range(N):
        a = k / N * TAU; P.pala('metal', [(5.9, 8, .7, .5), (4.7, 16, .7, .5), (3.95, 28, .7, .5), (3.55, 45, .65, .5), (3.4, 70, .6, .5)] + [(radio_fuste(y) * .92, y, .5, .4) for y in ys if y > 70], a)
    # anillos: dos plantas técnicas abajo y uno cada 30 m arriba
    for y in [14, 22, 34, 50, 66] + list(range(92, int(ALTO) - 10, 26)):
        r = radio_fuste(y) * (.80 if y < 40 else 1) + .25
        P.lathe('panel' if y > 60 else 'metal', [(r - .9, y - .1), (r, y), (r, y + .7), (r - .9, y + .8)], n=36)
    for k in range(3):                                                             # miradores en voladizo entre contrafuertes
        a = (k * 2 + .5) / N * TAU; r = radio_fuste(20) + .4
        P.caja('metal', (math.cos(a) * r, 20.4, math.sin(a) * r), (2.4, .5, 3.6), -a)
    for alt, a in ((104, .3), (170, 2.1), (236, 3.9), (320, 5.4)):                 # cabinas con luces azules
        r = radio_fuste(alt) + .9; cx, cz = math.cos(a) * r, math.sin(a) * r
        P.caja('metal', (cx, alt, cz), (1.8, 2.4, 1.8), ang=-a); P.caja('luz_azul', (cx, alt - 1.3, cz), (1.6, .14, 1.6), ang=-a)
    P.disco('panel', (0, ALTO, 0), 2.1, n=24, up=True); P.esfera('luz_azul', (0, ALTO + .8, 0), .45, sub=1)
    return P


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'ascensor': ascensor}, argv)
