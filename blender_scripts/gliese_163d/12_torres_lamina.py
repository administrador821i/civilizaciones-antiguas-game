"""Torres de Gliese 163 d con la forma de la lámina SCR/ref2/objetivo.png.

Receta: cuerpo de cristal en loft, placas blancas de bordes en S,
pies que se estrechan y abren hacia el suelo, corona biselada y antena.
Usa el exportador de 10_ciudad_lib.py (GLB sin Draco, COLOR_0).

Uso: SCR/bl/v/bin/python 12_torres_lamina.py -- carpeta_salida [pieza ...]
"""
import sys, os, math, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('ciudad_lib', os.path.join(HERE, '10_ciudad_lib.py'))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)

TAU = math.tau
RAD = math.radians


def lerp(a, b, u):
    return a + (b - a) * u


def suave(a, b, x):
    u = max(0.0, min(1.0, (x - a) / (b - a))); return u * u * (3 - 2 * u)


def abanico(P, m, c, anillo):
    for j in range(len(anillo) - 1):
        P.tri(m, c, anillo[j], anillo[j + 1])


class Torre:
    """Cuerpo de cristal de sección casi rectangular envuelto por placas blancas de bordes en S.
    H alto, Rb radio del cuerpo, Rf radio al que llegan los pies, asp fondo/ancho, giro en grados,
    bisel fracción de H que baja el corte inclinado de la corona hacia el acimut frente (grados)"""

    def __init__(s, nombre, H, Rb, Rf, asp=.72, giro=25, bisel=.16, frente=60, n=3.0, afina=.38, tf=.42):
        s.P = L.Pieza(nombre); s.H, s.Rb, s.Rf, s.asp, s.giro, s.bisel, s.frente, s.n, s.afina, s.tf = H, Rb, Rf, asp, giro, bisel, frente, n, afina, tf

    def radio(s, t, abre=1.0):
        """radio del loft: cuerpo que se afina y arranque abocinado por debajo de tf"""
        return s.Rb * (1 - s.afina * t) + (s.Rf - s.Rb) * abre * max(0.0, 1 - t / s.tf) ** 3.2

    def punto(s, t, ang, r, alto=1.0):
        """punto del loft en el acimut ang (grados): superelipse polar, cada vez más redonda hacia el suelo"""
        a = RAD(ang); k = suave(.0, .3, t); n = lerp(2.2, s.n, k); asp = lerp(1.0, s.asp, k)
        q = (abs(math.cos(a)) ** n + abs(math.sin(a) / asp) ** n) ** (-1 / n) * r
        g = a + RAD(s.giro) * t
        # el corte inclinado solo comprime el tercio alto: abajo los pisos quedan horizontales
        corte = s.bisel * (1 + math.cos(a - RAD(s.frente))) / 2 * suave(.45, 1.0, t)
        return (math.cos(g) * q, s.H * t * (alto - corte), math.sin(g) * q)

    def nucleo(s, N=32, niveles=18, escala=.86, alto=.95):
        F = [[s.punto(k / niveles, 360 * j / N, s.radio(k / niveles, .42) * escala, alto) for j in range(N + 1)] for k in range(niveles + 1)]
        s.P.grid('fachada', F); top = F[-1]
        abanico(s.P, "panel", (0.0, sum(p[1] for p in top) / len(top), 0.0), top)

    def placa(s, c0, ancho, fase=0.0, onda=16, amp=.18, alto=1.0, pie=.42, sep=1.0, grosor=.10, t0=0.0, t1=1.0, M=9, niveles=20):
        """placa en S. pie: fracción del ancho a ras de suelo; grosor en fracción de Rb"""
        ext, inn = [], []
        for k in range(niveles + 1):
            t = t0 + (t1 - t0) * (k / niveles) ** 1.35            # más niveles abajo, donde curva
            w = ancho * (1 + amp * math.sin(TAU * t * .8 + fase)) * lerp(pie, 1, suave(0, .22, t))
            c = c0 + onda * math.sin(TAU * t * .9 + fase) * suave(0, .3, t)
            r = s.radio(t) * sep; g = s.Rb * grosor * lerp(2.0, 1, suave(0, .25, t))
            A = [c + w * (j / M - .5) for j in range(M + 1)]
            ext.append([s.punto(t, a, r, alto) for a in A]); inn.append([s.punto(t, a, r - g, alto) for a in A])
        P = s.P; P.grid('panel', ext); P.grid('panel', inn)
        for i in range(niveles):
            for j in (0, M): P.quad('panel', ext[i][j], ext[i + 1][j], inn[i + 1][j], inn[i][j])
        for j in range(M):
            for i in (0, niveles): P.quad('panel', ext[i][j], ext[i][j + 1], inn[i][j + 1], inn[i][j])

    def cinta(s, y, r, ancho, alto, onda=0.0, veces=3, n=36):
        """anillo plano que une los pies: la galería baja que rodea la base"""
        A = [TAU * j / n for j in range(n + 1)]; Y = [y + onda * math.cos(veces * a) for a in A]
        sec = [(r, 0), (r, alto), (r - ancho, alto), (r - ancho, 0), (r, 0)]
        s.P.grid('panel', [[(math.cos(a) * q, h + d, math.sin(a) * q) for a, h in zip(A, Y)] for q, d in sec])

    def antena(s, largo, ang=None):
        p = s.punto(1.0, s.frente + 180, s.radio(1.0) * .5)
        s.P.cilindro('metal', (p[0], p[1] - 1.0, p[2]), .16, largo, n=5)


def torre_a():
    # la más alta: tres placas que se abren en pies, galería baja y cristal entre ellas
    s = Torre('torre_a', 96.0, 8.6, 18.4, asp=.74, giro=28, bisel=.13, frente=70, afina=.40)
    s.nucleo(alto=.90)
    s.placa(250, 104, .3, alto=1.03)
    s.placa(10, 84, 2.3, alto=.97)
    s.placa(130, 84, 4.4, alto=.95)
    s.placa(70, 26, 1.2, onda=9, alto=.80, sep=1.03, t1=.74, pie=1.2)       # aletas bajas entre pies
    s.placa(190, 26, 3.0, onda=9, alto=.62, sep=1.03, t1=.58, pie=1.2)
    s.placa(310, 26, 5.0, onda=9, alto=.70, sep=1.03, t1=.66, pie=1.2)
    s.cinta(4.2, 14.2, 3.2, .8, onda=1.4); s.antena(13)
    return s.P


def torre_b():
    # esbelta, dos placas y corona muy biselada
    s = Torre('torre_b', 72.0, 6.0, 11.0, asp=.66, giro=16, bisel=.15, frente=20, afina=.26, tf=.38)
    s.nucleo()
    s.placa(200, 158, .4, onda=12, alto=1.02, pie=.55, M=13)
    s.placa(20, 112, 3.4, onda=14, alto=.98, pie=.45)
    s.cinta(3.4, 8.6, 1.8, .6, onda=.9, veces=2); s.antena(8)
    return s.P


def torre_c():
    # vela ancha: una placa envuelve la espalda y otra menor cruza el frente de cristal
    s = Torre('torre_c', 56.0, 5.6, 9.8, asp=.62, giro=-14, bisel=.20, frente=90, afina=.22, tf=.40, n=3.0)
    s.nucleo()
    s.placa(270, 196, .0, onda=8, amp=.10, alto=1.03, pie=.7, M=14)
    s.placa(95, 46, 2.0, onda=26, alto=.90, pie=1.0)
    s.antena(6)
    return s.P


CONSTRUCCIONES = {'torre_a': torre_a, 'torre_b': torre_b, 'torre_c': torre_c}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:]
    L.ejecuta(CONSTRUCCIONES, argv)
