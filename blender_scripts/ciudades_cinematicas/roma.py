"""Roma Imperial con el acabado de la receta render-planeta-cinematico. Primera toma (A), para revisar antes de las demás.
Uso: PH=ph python roma.py SALIDA [--pasos 0,9] [--ancho 960] [--muestras 64]"""
import sys, os, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import comun as c

ap = argparse.ArgumentParser(); ap.add_argument("salida"); ap.add_argument("--pasos", default="0,9")
ap.add_argument("--ancho", type=int, default=960); ap.add_argument("--muestras", type=int, default=64)
A = ap.parse_args()
c.iniciar(); neutro = c.cielo_neutro()

# modelo del juego en su sitio; la cámara se coloca según su caja
obs = c.importar("rome/coliseo_roma_lod0.glb", 0, 0)
for o in obs: c.poner(o.data.copy(), "2_arquitectura", "Cine_" + o.name)  # render oculta 0_base desde el paso 2
p = [v.co for o in obs for v in o.data.vertices]
mn = Vector((min(v.x for v in p), min(v.y for v in p), min(v.z for v in p))); mx = Vector((max(v.x for v in p), max(v.y for v in p), max(v.z for v in p)))
ctr = (mn + mx) / 2; d = max(mx - mn) * 1.3
c.camara("A", ctr + Vector((-d, -d * .9, d * .35)), ctr + Vector((0, 0, (mx.z - mn.z) * .3)), 35, None, 2.0)

c.cielo(212, 17, 5.2, "ffc98a", .16, .7); mundo = bpy.data.worlds["cielo"]; c.mover_sol(212, 17)
for paso in map(int, A.pasos.split(",")):
    c.render("A", paso, f"{A.salida}/roma_A_paso{paso}.png", A.ancho, A.muestras, .1, neutro, mundo)
