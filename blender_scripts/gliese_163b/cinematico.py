"""Gliese 163 b - capa cinematográfica: nubes y humo volumétricos + rayos de luz (bpy 5.0).

Se aplica encima de cualquier .blend de la escena; no modifica terreno, cámara ni luces existentes.
Uso: python cinematico.py --blend in.blend --pasos nubes[,humo][,rayos] --png out.png [--guardar out.blend]
"""
import argparse, math, os, sys
import bpy
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True); ap.add_argument("--pasos", default="nubes,humo,rayos")
ap.add_argument("--png"); ap.add_argument("--guardar")
ap.add_argument("--samples", type=int, default=64); ap.add_argument("--ancho", type=int, default=960)
A = ap.parse_args(sys.argv[1:])
HAZ, SEMILLA, ALCANCE, FUERZA = 4.5, 4.3, .75, 1.5e-4   # finura, dibujo, alcance angular y fuerza de los rayos
PASOS = A.pasos.split(",")
assert set(PASOS) <= {"nubes", "humo", "rayos"}, PASOS
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(A.blend))
sc = bpy.context.scene
assert "05_CINEMATICO" not in bpy.data.collections, "la capa ya está aplicada en este archivo"
COL = bpy.data.collections.new("05_CINEMATICO"); sc.collection.children.link(COL)
KEY = bpy.data.objects["KEY_Gliese163"]

class G:
    """Atajo para escribir densidades como fórmulas de nodos."""
    def __init__(s, mat): s.t = mat.node_tree; s.n = s.t.nodes; s.n.clear()
    def m(s, op, *a, clamp=False):
        x = s.n.new("ShaderNodeMath"); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate(a):
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: s.t.links.new(v, x.inputs[i])
        return x.outputs[0]
    def xyz(s):
        c = s.n.new("ShaderNodeTexCoord"); p = s.n.new("ShaderNodeSeparateXYZ")
        s.t.links.new(c.outputs["Object"], p.inputs[0]); return p.outputs
    def noise(s, x, y, z, detail=6, rough=.55, dist=0.0):
        c = s.n.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)): s.t.links.new(v, c.inputs[i])
        n = s.n.new("ShaderNodeTexNoise"); s.t.links.new(c.outputs[0], n.inputs["Vector"])
        n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough; n.inputs["Distortion"].default_value = dist
        return n.outputs[0]
    def paso(s, v, a, b):
        r = s.n.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"; s.t.links.new(v, r.inputs[0])
        r.inputs[1].default_value = a; r.inputs[2].default_value = b; return r.outputs[0]
    def volumen(s, dens, color, aniso, emis=None, ecol=(1, .10, .012, 1)):
        v = s.n.new("ShaderNodeVolumePrincipled"); o = s.n.new("ShaderNodeOutputMaterial")
        v.inputs["Color"].default_value = color; v.inputs["Anisotropy"].default_value = aniso
        if isinstance(dens, (int, float)): v.inputs["Density"].default_value = dens
        else: s.t.links.new(dens, v.inputs["Density"])
        if emis is not None:
            s.t.links.new(emis, v.inputs["Emission Strength"]); v.inputs["Emission Color"].default_value = ecol
        s.t.links.new(v.outputs[0], o.inputs["Volume"]); return v

def caja(nombre, lo, hi, origen=(0, 0, 0)):
    vs = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(vs, [], [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
    o = bpy.data.objects.new(nombre, me); o.location = origen; COL.objects.link(o)
    mat = bpy.data.materials.new("M_" + nombre); mat.use_nodes = True; me.materials.append(mat)
    return o, G(mat)

def excluir(luz, objs):
    """Estos objetos no dan sombra a esa luz."""
    c = luz.light_linking.blocker_collection
    if c is None:
        c = bpy.data.collections.new("SIN_SOMBRA_" + luz.name); luz.light_linking.blocker_collection = c
    for o in objs:
        if o.name not in c.objects: c.objects.link(o)
    for e in c.collection_objects: e.light_linking.link_state = "EXCLUDE"

# Un único volumen para todo: con cajas superpuestas, Cycles dejaba rectángulos oscuros en el cielo
AIRE, g = caja("VOL_Aire", (-9000, 900, -180), (9000, 17000, 2560))
X, Y, Z = g.xyz(); DENS, EMIS = [], []   # DENS: (densidad, color)
def suma(vs):
    t = vs[0]
    for v in vs[1:]: t = g.m("ADD", t, v)
    return t

if "nubes" in PASOS:
    # Manto de nubes: base irregular, bancos alargados y huecos por los que se ve la estrella
    x, y, z = X, Y, g.m("SUBTRACT", Z, 1050)
    big = g.noise(g.m("DIVIDE", x, 1500), g.m("DIVIDE", y, 2100), g.m("DIVIDE", z, 800), 8, .62, .25)
    perfil = g.m("MULTIPLY", g.m("MULTIPLY", g.paso(z, 0, 450), g.paso(y, 2500, 2900)), g.m("SUBTRACT", 1.0, g.paso(z, 1100, 1500)))
    # Claro en dirección a la estrella (azimut -6 grados desde la cámara) para que se vea el disco
    lado = g.m("ABSOLUTE", g.m("ADD", g.m("DIVIDE", x, y), .105))
    claro = g.m("MULTIPLY", g.m("SUBTRACT", 1.0, g.paso(lado, .10, .27)), .15)
    d = g.paso(g.m("SUBTRACT", g.m("ADD", big, g.m("MULTIPLY", perfil, .16)), claro), .61, .76)
    DENS.append((g.m("MULTIPLY", g.m("MULTIPLY", d, perfil), .0050), (.86, .72, .66)))
    # Columnas de humo de los volcanes: nacen en el cráter, se abren y las inclina el viento
    for nom, h, r0, viento in (("BLK_Volcano_Hero", 1500, 150, .45), ("BLK_Volcano_Left", 1200, 120, .40),
                               ("BLK_Volcano_Far", 900, 110, .45), ("LAVA_Crater_04", 620, 70, .40)):
        if "humo" not in PASOS: break   # la fase 4 trae su propio humo
        if nom.startswith("LAVA_") and nom not in bpy.data.objects: continue   # solo existe desde la fase 3 v002
        v = bpy.data.objects.get(nom) or bpy.data.objects[nom.replace("BLK_", "TER_")]   # fase 1 o fase 2
        pts = [v.matrix_world @ p.co for p in v.data.vertices]; top = max(p.z for p in pts)
        crat = [p for p in pts if p.z > top - 60]; c = sum(crat, Vector()) / len(crat)
        dx = viento * h
        x, y, z = g.m("SUBTRACT", X, c.x), g.m("SUBTRACT", Y, c.y), g.m("SUBTRACT", Z, top - 70)
        px = g.m("SUBTRACT", x, g.m("MULTIPLY", g.m("POWER", g.m("DIVIDE", g.m("MAXIMUM", z, 0), h), 1.5), dx))
        r = g.m("SQRT", g.m("ADD", g.m("MULTIPLY", px, px), g.m("MULTIPLY", y, y)))
        rel = g.m("DIVIDE", r, g.m("ADD", g.m("MULTIPLY", g.m("MAXIMUM", z, 0), .36), r0 * .6))
        n = g.noise(g.m("DIVIDE", px, 170), g.m("DIVIDE", y, 170), g.m("DIVIDE", z, 210), 7, .6, .5)
        d = g.paso(g.m("ADD", g.m("SUBTRACT", 1.0, rel), g.m("MULTIPLY", g.m("SUBTRACT", n, .5), 2.6)), .15, .75)
        d = g.m("MULTIPLY", d, g.m("MULTIPLY", g.paso(z, 0, 25), g.m("SUBTRACT", 1.0, g.paso(z, h * .55, h))))
        luz = g.m("MULTIPLY", d, g.m("MULTIPLY", g.m("SUBTRACT", 1.0, g.paso(z, 40, 230)), .0022))
        DENS.append((g.m("MULTIPLY", d, .030), (.34, .27, .25))); EMIS.append(luz)

    # Las nubes no oscurecen el terreno: KEY las ignora y un sol gemelo, solo para volumen, les da su propia sombra
    KEY.visible_volume_scatter = bpy.data.objects["FILL_Sky"].visible_volume_scatter = False
    kn = bpy.data.objects.new("KEY_Nubes", KEY.data.copy()); kn.data.energy *= .35; kn.rotation_euler = KEY.rotation_euler
    kn.data.color = (1, .27, .12); COL.objects.link(kn)
    kn.visible_diffuse = kn.visible_glossy = kn.visible_transmission = False
    for luz in [o for o in sc.objects if o.type == "LIGHT" and o is not kn]: excluir(luz, [AIRE])
    c = bpy.data.collections.new("SOLO_KEY_Nubes"); kn.light_linking.receiver_collection = c
    c.objects.link(AIRE)

if "rayos" in PASOS:
    # Haces paralelos a la dirección de la estrella: en perspectiva se abren en abanico desde el disco.
    # shortcut: es bruma que emite, no luz dispersada; los volcanes no recortan los haces. Cambiar si la cámara se aleja del eje.
    cam = sc.camera.location; az, el = math.radians(-6), math.radians(4.5)
    eje = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    lat = eje.cross(Vector((0, 0, 1))).normalized(); ver = lat.cross(eje)
    x, y, z = X, Y, Z
    def comp(v): return g.m("ADD", g.m("ADD", g.m("MULTIPLY", x, v.x), g.m("MULTIPLY", y, v.y)),
                            g.m("ADD", g.m("MULTIPLY", z, v.z), -cam.dot(v)))
    a, b, t = comp(lat), comp(ver), comp(eje)
    r = g.m("SQRT", g.m("ADD", g.m("ADD", g.m("MULTIPLY", a, a), g.m("MULTIPLY", b, b)), 1.0))
    rho = g.m("DIVIDE", r, t)
    haz = g.paso(g.noise(g.m("MULTIPLY", g.m("DIVIDE", a, r), HAZ), g.m("MULTIPLY", g.m("DIVIDE", b, r), HAZ),
                         g.m("ADD", g.m("MULTIPLY", t, 1 / 9000), SEMILLA), 2, .5), .44, .68)
    caida = g.m("POWER", g.m("SUBTRACT", 1.0, g.paso(rho, .02, ALCANCE)), 1.3)
    entra = g.m("MULTIPLY", g.paso(rho, .02, .20), g.m("SUBTRACT", 1.0, g.paso(g.m("DIVIDE", b, r), -.05, .25)))
    zona = g.m("MULTIPLY", g.m("SUBTRACT", 1.0, g.paso(z, 950, 1050)), g.m("SUBTRACT", 1.0, g.paso(y, 10000, 10300)))
    EMIS.append(g.m("MULTIPLY", g.m("MULTIPLY", haz, g.m("MULTIPLY", g.m("MULTIPLY", caida, entra), zona)), FUERZA))

# Color medio ponderado por densidad
v = g.volumen(suma([d for d, _ in DENS]) if DENS else 0.0, (1, 1, 1, 1), .45, suma(EMIS), (1, .18, .06, 1))
if DENS:
    tot = g.m("ADD", suma([d for d, _ in DENS]), 1e-9); cc = g.n.new("ShaderNodeCombineColor")
    for i in range(3): g.t.links.new(g.m("DIVIDE", suma([g.m("MULTIPLY", d, col[i]) for d, col in DENS]), tot), cc.inputs[i])
    g.t.links.new(cc.outputs[0], v.inputs["Color"])
AIRE.visible_diffuse = AIRE.visible_glossy = False

sc.cycles.volume_bounces = 2; sc.cycles.transparent_max_bounces = 32
if A.guardar: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.guardar))
if A.png:
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = A.samples; sc.cycles.use_denoising = True
    sc.render.resolution_x = A.ancho; sc.render.resolution_y = A.ancho * 9 // 16; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"; sc.render.filepath = os.path.abspath(A.png)
    bpy.ops.render.render(write_still=True)
