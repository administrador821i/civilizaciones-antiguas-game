"""Vista previa rápida de cualquier script de Blender del repositorio, sin modificarlo (bpy 5.0).

Uso: python blender_scripts/borrador.py <script.py> [los argumentos de siempre]
Ejemplo: python blender_scripts/borrador.py blender_scripts/gliese_163b/cinematico.py --blend a.blend --png prueba.png
Autocomprobación: python blender_scripts/borrador.py --probar

Cada render sale a la mitad de ancho y alto y con pocas muestras: sirve para juzgar forma, color y encuadre.
La imagen que se entrega se hace con el script directamente. No se reducen los renders con fondo transparente
(hojas y atlas) ni los que se guardan en assets/, porque son piezas del juego. Los horneados no cambian.
"""
import os
import runpy
import sys

import bpy

MUESTRAS = 16
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def es_pieza(sc):
    ruta = os.path.abspath(bpy.path.abspath(sc.render.filepath))
    return sc.render.film_transparent or ruta.startswith(os.path.join(RAIZ, "assets") + os.sep)


def aligerar(sc):
    """Reduce la escena y devuelve cómo deshacerlo, para que un .blend guardado después conserve la calidad final."""
    r, c = sc.render, sc.cycles
    nuevo = [(r, "resolution_percentage", max(1, r.resolution_percentage // 2)),
             (c, "samples", min(c.samples, MUESTRAS)), (c, "use_adaptive_sampling", True),
             (c, "adaptive_threshold", max(c.adaptive_threshold, .1)), (c, "use_denoising", True)]
    antes = [(o, k, getattr(o, k)) for o, k, _ in nuevo]
    for o, k, v in nuevo:
        setattr(o, k, v)
    return antes


def instalar():
    original = bpy.ops.render.render

    def render(*a, **k):
        sc = bpy.data.scenes[k["scene"]] if k.get("scene") else bpy.context.scene
        if es_pieza(sc):
            return original(*a, **k)
        antes = aligerar(sc)
        try:
            return original(*a, **k)
        finally:
            for o, n, v in antes:
                setattr(o, n, v)

    class Render:
        def __getattr__(self, n):
            return render if n == "render" else getattr(ops, n)
    ops = bpy.ops.render
    bpy.ops.render = Render()


def probar():
    """Render normal a la mitad, fondo transparente entero, y la calidad final intacta después."""
    import tempfile
    sc = bpy.context.scene
    sc.render.engine, sc.cycles.samples = "CYCLES", 64
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 64, 32, 100
    with tempfile.TemporaryDirectory() as d:
        for transparente, ancho in ((False, 32), (True, 64)):
            sc.render.film_transparent = transparente
            sc.render.filepath = os.path.join(d, f"{ancho}.png")
            bpy.ops.render.render(write_still=True)
            assert bpy.data.images.load(sc.render.filepath).size[0] == ancho
            assert (sc.render.resolution_percentage, sc.cycles.samples) == (100, 64)
    print("BORRADOR OK")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    instalar()
    if sys.argv[1] == "--probar":
        sys.exit(probar())
    sys.argv = sys.argv[1:]
    sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[0])))
    runpy.run_path(sys.argv[0], run_name="__main__")
