"""Barrio de Gliese 163 d (ronda 3): manzana compacta de 12 edificios blancos de 1 a 5 plantas con azoteas, calles
nevadas y un muelle de hormigón, sobre una plataforma de 26 x 26 m. Origen en el centro, y = 0 en el suelo.
Los edificios son volúmenes de panel con vanos de cristal (fachada) por planta y azotea con jardín o unidades de aire.
Uso: blender -b --python 10_ciudad_barrio.py -- [carpeta_salida]"""
import os, sys, math, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)

PLANTA = 3.5          # altura de planta (m)
ZOCALO = .6           # cota de la plataforma de hormigón


def edificio(P, x, z, w, d, plantas, techo):
    """volumen de panel de w x d con esquinas redondeadas, vanos de cristal por planta y azotea"""
    H = ZOCALO + plantas * PLANTA
    poli = [(x + px, z + pz) for px, pz in P.rect_redondeado(w / 2, d / 2, .8, seg=2)]
    E._prisma_cerrado(P, 'panel', poli, ZOCALO, H)
    # vanos: una banda de cristal por planta en las cuatro fachadas, retranqueada 6 cm del muro
    for k in range(plantas):
        y0 = ZOCALO + k * PLANTA + .7; y1 = y0 + 2.1
        for sx in (-1, 1):
            xf = x + sx * (w / 2 + .06)
            E._malla_cerrada(P, 'fachada', [[(xf, y0, z - d / 2 + 1.0), (xf, y0, z + d / 2 - 1.0)],
                                           [(xf, y1, z - d / 2 + 1.0), (xf, y1, z + d / 2 - 1.0)]], (x, (y0 + y1) / 2, z))
        for sz in (-1, 1):
            zf = z + sz * (d / 2 + .06)
            E._malla_cerrada(P, 'fachada', [[(x - w / 2 + 1.0, y0, zf), (x + w / 2 - 1.0, y0, zf)],
                                           [(x - w / 2 + 1.0, y1, zf), (x + w / 2 - 1.0, y1, zf)]], (x, (y0 + y1) / 2, z))
    # azotea: jardín (atlas de hojas) o unidades de aire
    if techo == 'jardin':
        verde = [(x + px, z + pz) for px, pz in P.rect_redondeado(w / 2 - 1.0, d / 2 - 1.0, .5, seg=2)]
        E._prisma_cerrado(P, 'jardin', verde, H, H + .12)
    elif techo == 'aire':
        P.caja('metal', (x - w * .2, H + .9, z + d * .15), (1.8, 1.6, 1.6))
        P.cilindro('metal', (x + w * .25, H, z - d * .2), .5, 1.2, n=8)


def barrio():
    P = L.Pieza('barrio', flexmax=20.0)
    # plataforma de hormigón de 26 x 26 m con esquinas redondeadas, enterrada 1.5 m en el hielo
    E._prisma_cerrado(P, 'hormigon', P.rect_redondeado(13.0, 13.0, 1.6, seg=3), -1.5, ZOCALO)
    # manzana 3 x 3 con calles de 3 m; plantas de 1 a 5 y azoteas variadas
    celdas = [(-8.5, -8.5, 5.0, 4.6, 5, 'jardin'), (0.0, -8.5, 4.6, 4.8, 3, 'aire'), (8.5, -8.5, 5.2, 4.4, 2, 'aire'),
              (-8.5, 0.0, 4.4, 5.0, 1, 'jardin'), (0.0, 0.0, 5.0, 5.2, 4, 'aire'), (8.5, 0.0, 4.8, 4.6, 3, 'jardin'),
              (-8.5, 8.5, 4.6, 5.0, 2, 'aire'), (0.0, 8.5, 5.2, 4.8, 5, 'jardin'), (8.5, 8.5, 4.6, 4.8, 1, 'aire')]
    for x, z, w, d, n, t in celdas:
        edificio(P, x, z, w, d, n, t)
    # tres casetas de una planta en las calles
    for x, z, n in ((4.25, 4.25, 1), (-4.25, -4.25, 1), (4.25, -4.25, 2)):
        edificio(P, x, z, 2.4, 2.2, n, 'aire')
    # muelle: tablero de hormigón de 2.9 m que sale de la plataforma y dos pilotes de metal oscuro
    E._prisma_cerrado(P, 'hormigon', [(12.6, -3.0), (15.5, -3.0), (15.5, 3.0), (12.6, 3.0)], .2, ZOCALO)
    for z in (-2.6, 2.6):
        for x in (13.2, 15.0):
            P.cilindro('metal_osc', (x, -2.2, z), .18, 2.4, n=6, tapa=False)
    return P


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'barrio': barrio}, argv)
