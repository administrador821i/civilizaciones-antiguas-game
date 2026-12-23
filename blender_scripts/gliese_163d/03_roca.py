"""Rocas nevadas y acantilado: geometría fotogramétrica de Poly Haven (CC0), decimada y escalada.
Uso: python 03_roca.py [nombre ...]   (sin argumentos genera todos)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
L = import_module('00_lib')
from mathutils import Vector, noise

def nieve_roca(p, n):
    """La nieve se acumula en caras hacia arriba, con borde irregular."""
    return L.suave(.35, .8, n.y) * (.85 + .15 * noise.noise(Vector((p.x * 1.3, p.y * 1.3, p.z * 1.3))))

ROCAS = {  # nombre: (activo Poly Haven, altura máxima en m, triángulos)
    'roca_a': ('namaqualand_boulder_04', 4.8, 2400),
    'roca_b': ('namaqualand_boulder_05', 3.4, 2000),
    'roca_c': ('boulder_01', 2.3, 1500),
    'roca_d': ('coast_rocks_03', 1.5, 1200),
}

def roca(nombre, asset, altura, tris):
    L.escena_nueva()
    o = L.importar_ph(asset, altura)
    L.remallar(o, altura / 45, 0)          # topología limpia: la decimación directa no baja de 26k tris
    o.data.materials.clear(); o.data.materials.append(L.material('roca'))
    L.decimar(o, tris)
    L.construir(nombre, [o], {'roca': .12}, tris + 100, nieve=nieve_roca, ao_kw=dict(radio=2.5, rayos=32, suelo=.15))
    return L.verificar(nombre)

def acantilado():
    L.escena_nueva()
    o = L.importar_ph('coastal_cliff_01', 30.0, por_alto=True)
    L.remallar(o, .35, 0)
    L.recortar_x(o, 30.0)                  # franja central de 30 m (el modelo original es un macizo de 266 m)
    L.centrar_base(o)
    o.data.materials.clear(); o.data.materials.append(L.material('roca'))
    L.decimar(o, 9500)
    L.construir('acantilado_roca', [o], {'roca': .12}, 9600, nieve=lambda p, n: L.suave(.5, .95, n.y) * .9, ao_kw=dict(radio=6.0, rayos=28, suelo=.2))
    return L.verificar('acantilado_roca')

if __name__ == '__main__':
    for n in (sys.argv[1:] or ['roca_a', 'roca_b', 'roca_c', 'roca_d', 'acantilado_roca']):
        if n == 'acantilado_roca': acantilado()
        else: roca(n, *ROCAS[n])
