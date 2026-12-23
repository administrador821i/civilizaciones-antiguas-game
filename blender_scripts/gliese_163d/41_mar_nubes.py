"""Mar de nubes periódico (Gliese 163 d): textura horneada 1024x1024 para el sombreador de la ciudad orbital.
Uso: SCR/bl/v/bin/python 41_mar_nubes.py [salida.webp]   (numpy + PIL; sin Blender)
Salida: assets/blender/gliese_163d/mar_nubes.webp. Canales (datos lineales, sin sRGB):
  R = densidad de nube (0 = claro donde se ve el mar, 1 = nube cerrada)
  G = luz directa con sombras propias: sol rasante desde la izquierda, marcha de sombras sobre el campo de altura
  B = oclusión ambiental en los huecos (1 = abierto, bajo = fondo de una hendidura)
Todo es periódico: el ruido se genera con FFT en un toro y las sombras y los desenfoques dan la vuelta, sin costuras.
La dirección del sol (SOL2) es la de sol·B y sol·T del sombreador en js/vuelo_planeta.js; si cambia la cámara, basta con esa constante."""
import sys, os
import numpy as np
from PIL import Image

N = 1024
SEMILLA = 163
SOL2 = np.array([-0.51, -0.86])   # sol en el plano (B, T) del sombreador: desde la izquierda del cuadro
ELEV_TAN = 0.42                    # tangente de la elevación del sol: luz rasante, sombras largas
RELIEVE = 90.0                     # altura del campo (0..1) en píxeles de sombra: fija cuánto se marcan los cúmulos
VIENTO = np.deg2rad(18)            # dirección de las fibras de viento

rng = np.random.default_rng(SEMILLA)
kx = np.fft.fftfreq(N) * N
KX, KY = np.meshgrid(kx, kx)       # [fila=y, columna=x], frecuencias en ciclos por mosaico
KR = np.hypot(KX, KY); KR[0, 0] = 1.0
XX, YY = np.meshgrid(np.arange(N, dtype=np.float64), np.arange(N, dtype=np.float64))


def ruido_red(ny, nx):
    """ruido periódico suave: rejilla aleatoria de ny x nx celdas, interpolada en Fourier hasta N x N.
    nx < ny deja las formas alargadas en x (fibras de viento)"""
    F = np.fft.fft2(rng.standard_normal((ny, nx)))
    iy = np.fft.fftfreq(ny, 1 / ny).astype(int); ix = np.fft.fftfreq(nx, 1 / nx).astype(int)
    out = np.zeros((N, N), complex)
    out[np.ix_(iy % N, ix % N)] = F
    r = np.fft.ifft2(out).real * (N * N) / (nx * ny)
    return (r - r.mean()) / (r.std() + 1e-12)


def muestrear(F, X, Y):
    """lectura bilineal periódica de F en las coordenadas (X, Y) en píxeles"""
    x0 = np.floor(X).astype(np.int64); y0 = np.floor(Y).astype(np.int64)
    fx = X - x0; fy = Y - y0
    x0 %= N; y0 %= N; x1 = (x0 + 1) % N; y1 = (y0 + 1) % N
    return (F[y0, x0] * (1 - fx) + F[y0, x1] * fx) * (1 - fy) + (F[y1, x0] * (1 - fx) + F[y1, x1] * fx) * fy


def celulas(n):
    """células grandes tipo Worley (distancia al punto más cercano, periódica): cúmulos de tamaño 1/n del mosaico"""
    d = np.full((N, N), 1e9)
    for i in range(n):
        for j in range(n):
            px = (i + rng.uniform(0.2, 0.8)) * N / n; py = (j + rng.uniform(0.2, 0.8)) * N / n
            dx = np.abs(XX - px); dx = np.minimum(dx, N - dx)
            dy = np.abs(YY - py); dy = np.minimum(dy, N - dy)
            d = np.minimum(d, np.hypot(dx, dy))
    return np.exp(-(d / (0.5 * N / n)) ** 2)  # bultos suaves: sin conos, que dibujan discos en el sombreado


def desenfocar(F, sigma):
    """desenfoque gaussiano periódico (en el dominio de Fourier)"""
    f2 = (KR / N) ** 2
    return np.fft.ifft2(np.fft.fft2(F) * np.exp(-2 * np.pi ** 2 * sigma ** 2 * f2)).real


def normalizar(F):
    lo, hi = np.percentile(F, [0.5, 99.5])
    return np.tanh(2 * (F - lo) / (hi - lo) - 1) * 0.5 + 0.5  # suave: sin plateaus


def campo_altura():
    """altura de los cúmulos: células grandes + fbm de 7 octavas, deformado por dominio con viento.
    Las octavas gruesas son billow (|ruido|, cúmulos hinchados); las finas se estiran en fibras de viento"""
    gx = ruido_red(6, 6); gy = ruido_red(6, 6)
    X = XX + 26 * gx; Y = YY + 26 * gy                       # deformación de dominio suave: no borrones
    H = 1.1 * celulas(5)
    peso = 0.5
    for i in range(7):
        base = 3 * 2 ** i
        r = ruido_red(base * (2 if 2 <= i <= 4 else 1), base)  # ny > nx: fibras largas en x (viento)
        r = muestrear(r, X, Y)
        H += (peso ** i) * (np.abs(r) if i < 3 else r)
    return normalizar(H)


def sombras(Hs):
    """sombra propia: se camina hacia el sol sobre el campo de altura; la penumbra sale de la diferencia de pendiente"""
    res = np.ones((N, N))
    for s in range(2, 121, 2):
        dx = int(round(SOL2[0] * s)); dy = int(round(SOL2[1] * s))
        Hsh = np.roll(Hs, (-dy, -dx), axis=(0, 1))
        pend = (Hsh - Hs) * RELIEVE / s
        res = np.minimum(res, np.clip(0.5 + (ELEV_TAN - pend) * 6, 0, 1))
    return res


def luz_directa(Hs):
    """sombreado lambert del relieve con el sol rasante, multiplicado por la sombra propia"""
    gy = (np.roll(Hs, -1, 0) - np.roll(Hs, 1, 0)) * 0.5 * RELIEVE
    gx = (np.roll(Hs, -1, 1) - np.roll(Hs, 1, 1)) * 0.5 * RELIEVE
    cosE = 1 / np.sqrt(1 + ELEV_TAN ** 2); sinE = ELEV_TAN * cosE
    n = np.sqrt(gx ** 2 + gy ** 2 + 1)
    lam = np.clip((-gx * SOL2[0] * cosE - gy * SOL2[1] * cosE + sinE) / n, 0, 1)
    return np.clip(0.10 + 0.90 * lam, 0, 1) * (0.30 + 0.70 * sombras(Hs))


def oclusion(Hs):
    """huecos: lo que queda por debajo de su entorno suave se oscurece"""
    cav = desenfocar(Hs, 14) - Hs
    return np.clip(1 - 6.0 * np.maximum(cav, 0) - 0.15 * np.maximum(-cav, 0), 0.25, 1)


def main():
    salida = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'blender', 'gliese_163d', 'mar_nubes.webp')
    Hs = campo_altura()
    # cobertura alta (~75 %): el umbral deja claros pequeños por donde se ve el mar
    lo, hi = np.percentile(Hs, [24, 58])
    dens = np.clip((Hs - lo) / (hi - lo), 0, 1); dens = dens * dens * (3 - 2 * dens)
    G = luz_directa(Hs); B = oclusion(Hs)
    img = np.stack([dens, G, B], -1)
    assert img.shape == (N, N, 3) and img.min() >= 0 and img.max() <= 1
    datos = (img * 255 + 0.5).astype(np.uint8)
    os.makedirs(os.path.dirname(os.path.abspath(salida)), exist_ok=True)
    Image.fromarray(datos, 'RGB').save(salida, quality=int(os.environ.get('CALIDAD', 84)), method=6)
    print('cobertura', round(float((dens > 0.5).mean()), 3), 'tamaño KB', round(os.path.getsize(salida) / 1024), salida)


if __name__ == '__main__':
    main()
