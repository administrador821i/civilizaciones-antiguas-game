"""Gliese 163 b: mapas aéreos para la bajada del juego, hechos desde altura.f32 y lava.glb.

Uso: python mapas_juego.py <carpeta_de_assets>
Salida: mapa.webp (toda la región) y mapa_ciudad.webp (zona de lava, más detalle).
Sin Blender: sólo numpy y PIL. Sombreado de relieve y lava dibujada por triángulos.
"""
import json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw

CARPETA = sys.argv[1]


def leer_triangulos_glb(ruta):
    """Devuelve (N,3,3) triángulos en coordenadas del juego (ya en Y arriba)."""
    b = open(ruta, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin0 = 20 + n + 8
    buf = b[bin0:]
    tris = []

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        ncomp = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        tipo = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        ancho = np.dtype(tipo).itemsize * ncomp
        paso = v.get("byteStride", ancho)
        base = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        filas = np.ndarray((a["count"], ancho), dtype=np.uint8, buffer=buf, offset=base,
                           strides=(paso, 1))
        return filas.copy().view(tipo).reshape(a["count"], ncomp)

    for m in j["meshes"]:
        for p in m["primitives"]:
            P = acc(p["attributes"]["POSITION"]).astype(np.float64)
            I = acc(p["indices"]).reshape(-1, 3) if "indices" in p else np.arange(len(P)).reshape(-1, 3)
            tris.append(P[I])
    return np.concatenate(tris)


def main():
    meta = json.load(open(os.path.join(CARPETA, "altura.json")))
    H = np.fromfile(os.path.join(CARPETA, "altura.f32"), dtype="<f4").reshape(meta["nz"], meta["nx"])
    nz, nx, c = meta["nz"], meta["nx"], meta["celda"]
    x0, z0 = meta["xmin"], meta["zmin"]
    # sombreado: luz rasante desde el noroeste, relieve en metros
    gz, gx = np.gradient(H, c)
    luz = np.array([-0.55, 0.35, 0.76]); luz /= np.linalg.norm(luz)
    nrm = np.stack([-gx, np.ones_like(H), -gz], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    sombra = np.clip(nrm @ luz, 0, 1)
    # color por altura: cañón oscuro, mesetas de ceniza gris pardo
    t = np.clip((H - meta["ymin"]) / (meta["ymax"] - meta["ymin"]), 0, 1)[..., None]
    bajo = np.array([38, 26, 24]); alto = np.array([150, 128, 116])
    rgb = (bajo + (alto - bajo) * t) * (0.25 + 0.95 * sombra[..., None])
    base = np.clip(rgb, 0, 255).astype(np.uint8)

    # lava: triángulos proyectados sobre la rejilla (x, z) y dibujados en brasa
    T = leer_triangulos_glb(os.path.join(CARPETA, "lava.glb"))
    S = 4  # píxeles por celda en el mapa general
    img = Image.fromarray(base).resize((nx * S, nz * S), Image.BILINEAR)
    d = ImageDraw.Draw(img, "RGBA")

    def px(x, z):
        return ((x - x0) / c * S, (z - z0) / c * S)

    centros = []
    for tri in T:
        pts = [px(p[0], p[2]) for p in tri]
        cx, cz = tri[:, 0].mean(), tri[:, 2].mean()
        if x0 <= cx <= -x0 and z0 <= cz <= 0:
            centros.append((cx, cz))
            d.polygon(pts, fill=(255, 92, 24, 235), outline=(255, 170, 60, 255))
    img.save(os.path.join(CARPETA, "mapa.webp"), quality=86)

    # mapa de la zona: 64x128 celdas alrededor del centro de la lava, a 8 píxeles por celda
    if centros:
        cx, cz = np.mean(centros, axis=0)
    else:
        cx, cz = 0.0, -2048.0
    i0 = int(np.clip((cx - x0) / c - 32, 0, nx - 64)); j0 = int(np.clip((cz - z0) / c - 64, 0, nz - 128))
    recorte = img.crop((i0 * S, j0 * S, (i0 + 64) * S, (j0 + 128) * S))
    recorte.resize((64 * 8, 128 * 8), Image.BICUBIC).save(os.path.join(CARPETA, "mapa_ciudad.webp"), quality=86)
    print("OK mapa", img.size, "ciudad centro", round(cx), round(cz), "triángulos lava", len(centros))


if __name__ == "__main__":
    main()
