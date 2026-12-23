"""Barrio de Gliese 163 d (AMPLIACIÓN 1): plataforma de hormigón de 26 x 26 m con cinco bloques biselados, dos medias lunas, dos torres de vela y muelles. Origen en el centro de la plataforma, y = 0 en el suelo.
Uso: blender -b --python 10_ciudad_barrio.py -- [carpeta_salida]"""
import os, sys, math, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(L)
_spec2 = importlib.util.spec_from_file_location('ciudad_edif', os.path.join(HERE, '10_ciudad_edificios.py'))
E = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(E)
TAU = math.tau


def contorno_rot(w, d, r, ang, cx, cz):
    """rectángulo redondeado (ancho w, fondo d) girado ang y centrado en (cx, cz), cerrado"""
    base = E.contorno_cerrado(_rr(w / 2, d / 2, r))
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + x * c - z * s, cz + x * s + z * c) for x, z in base]


def _rr(a, b, r, seg=3):
    P = []
    for cx, cz, a0 in ((a - r, b - r, 0), (-a + r, b - r, 90), (-a + r, -b + r, 180), (a - r, -b + r, 270)):
        for k in range(seg + 1):
            t = math.radians(a0 + 90 * k / seg); P.append((cx + math.cos(t) * r, cz + math.sin(t) * r))
    return P


def caja_biselada(P, x, z, w, d, h, ang, mat_muro='fachada', mat_techo='panel'):
    y0 = 0.6
    E.loft_perfiles(P, mat_muro, [(y0, contorno_rot(w, d, 1.0, ang, x, z)), (y0 + h - .3, contorno_rot(w, d, 1.0, ang, x, z))])
    E.loft_perfiles(P, mat_techo, [(y0 + h - .3, contorno_rot(w - .3, d - .3, .9, ang, x, z)), (y0 + h, contorno_rot(w - .6, d - .6, .8, ang, x, z))])
    # bandas de panel entre plantas
    fy = y0 + 3.2
    while fy < y0 + h - 1.0:
        E.loft_perfiles(P, 'panel', [(fy, contorno_rot(w + .18, d + .18, 1.1, ang, x, z)), (fy + .3, contorno_rot(w + .18, d + .18, 1.1, ang, x, z))])
        fy += 3.2
    # cubierta nevada: capa de nieve que sigue el bisel del techo
    E.loft_perfiles(P, 'nieve', [(y0 + h, contorno_rot(w - .5, d - .5, .8, ang, x, z)), (y0 + h + .25, contorno_rot(w - 1.0, d - 1.0, .6, ang, x, z))])


def pabellon(P, x, z, R, h, ang):
    """media luna acristalada: bóveda de cañón (medio cilindro) de 2R de largo con cabeceras de panel"""
    Lg = 2 * R; NS = 6; NA = 14; rows = []
    for i in range(NS + 1):
        s_ = -Lg / 2 + Lg * i / NS; fila = []
        for j in range(NA + 1):
            th = math.pi * j / NA
            u, v = math.cos(th) * R, math.sin(th) * h
            fila.append((x + math.cos(ang) * u - math.sin(ang) * s_, .6 + v, z + math.sin(ang) * u + math.cos(ang) * s_))
        rows.append(fila)
    P.grid('fachada', rows)
    for fila in (rows[0], rows[-1]):   # cabeceras de panel
        c = (sum(p[0] for p in fila) / len(fila), .6, sum(p[2] for p in fila) / len(fila))
        for j in range(NA):
            P.tri('panel', c, fila[j], fila[j + 1])


def barrio():
    P = L.Pieza('barrio', flexmax=20.0)
    # plataforma de hormigón de 26 x 26 m con esquinas redondeadas
    base = E.contorno_cerrado(_rr(13.0, 13.0, 1.6))
    E.loft_perfiles(P, 'hormigon', [(-1.5, base), (.6, base)])
    E.loft_perfiles(P, 'panel', [(.6, E.contorno_cerrado(_rr(12.6, 12.6, 1.5))), (.75, E.contorno_cerrado(_rr(12.6, 12.6, 1.5)))])
    # cinco bloques rectangulares biselados (6-14 m) con ventanas de fachada y cubierta nevada; calles de 3-4 m
    caja_biselada(P, -8.0, -8.0, 5.0, 5.0, 8.0, 0.0)     # B1
    caja_biselada(P, 0.0, -9.0, 4.0, 4.0, 12.0, 0.0)     # B2
    caja_biselada(P, 7.5, -8.0, 5.0, 4.0, 14.0, 0.0)     # B3
    caja_biselada(P, -9.0, 1.0, 4.0, 6.0, 6.0, 0.0)      # B4
    caja_biselada(P, 6.0, 2.0, 5.0, 4.0, 10.0, 0.0)      # B5
    # pasarela de panel a 6 m entre B1 y B2
    P.caja('panel', (-3.75, 6.0, -8.5), (3.5, .35, 2.0))
    P.tubo('metal', [(-5.5, 6.9, -9.5), (-2.0, 6.9, -9.5)], .05, n=3)
    P.tubo('metal', [(-5.5, 6.9, -7.5), (-2.0, 6.9, -7.5)], .05, n=3)
    # dos medias lunas acristaladas
    pabellon(P, 10.5, -2.5, 2.4, 2.6, .0)
    pabellon(P, -10.0, 9.0, 2.6, 2.8, 1.1)
    # dos cilindros (torres curvas de vela) sobre la plataforma
    E.torre_en(P, 1.2, 9.0, 10.0, 2.2, 1, 22, 5, sail=True, contrafuertes=False, corona=.12, n_ang=8, filas=24)
    E.torre_en(P, -2.5, 9.0, 7.5, 1.8, 1, -18, 6, sail=True, contrafuertes=False, corona=.08, n_ang=8, filas=20)
    # muelles: tablones de hormigón que salen de la plataforma
    for z in (-6.0, 0.0, 6.0):
        P.caja('hormigon', (13.9, .25, z), (1.8, .5, 2.2))
    # ventisquero continuo pegado al borde de la plataforma
    n = 40; pts = [(math.cos(k / n * TAU) * 13.2, math.sin(k / n * TAU) * 13.2) for k in range(n)]
    P.ventisquero(pts, 2.4, .7, semilla=41, sgn=-1.0, cerrado=True, M=4)
    return P


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    L.ejecuta({'barrio': barrio}, argv)
