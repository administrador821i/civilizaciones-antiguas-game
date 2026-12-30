"""Piezas compartidas de atenas.py y babilonia.py: importar la ciudad del juego, materiales, SDF, figuras, luz y render.
Las posiciones son las de js/civ_modulos (three x,y,z = Blender x,z,-y); la base importada no se modifica."""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from skimage.measure import marching_cubes

AQUI = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(AQUI))
PH = os.environ.get("PH", os.path.join(os.getcwd(), "ph"))
CAPAS = ["0_base", "1_roca", "2_arquitectura", "3_vegetacion", "4_vida", "5_agua", "6_luz", "7_nubes", "8_rayos"]


def iniciar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system, s.render.fps, s.gravity = "METRIC", 24, (0, 0, -9.81)
    for n in CAPAS + ["prototipos"]:
        s.collection.children.link(bpy.data.collections.new(n))
    s.view_layers[0].layer_collection.children["prototipos"].exclude = True


def lineal(h):
    h = h.lstrip("#")
    return tuple(((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1,)


def poner(datos, capa, nombre=None, m=None, mat=None):
    o = bpy.data.objects.new(nombre or (datos.name if datos else "vacio"), datos)
    bpy.data.collections[capa].objects.link(o)
    if m is not None:
        o.matrix_world = m
    if mat:
        o.data.materials.clear(); o.data.materials.append(mat)
    return o


def trs(x, y, z, rz=0, s=1):
    e = s if isinstance(s, (tuple, list)) else (s, s, s)
    return Matrix.LocRotScale(Vector((x, y, z)), Matrix.Rotation(rz, 3, "Z").to_quaternion(), Vector(e))


def importar(glb, x, z, giro=0):
    """Modelo del juego en su sitio, en la capa 0_base."""
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, "assets/blender", glb))
    bpy.context.view_layer.update()
    sitio, salida = trs(x, -z, 0, giro), []
    for o in [o for o in bpy.data.objects if o not in antes]:
        if o.type == "MESH":
            m = sitio @ o.matrix_world
            o.parent = None
            for c in list(o.users_collection): c.objects.unlink(o)
            bpy.data.collections["0_base"].objects.link(o)
            o.data.transform(m); o.matrix_world = Matrix()
            salida.append(o)
    for o in [o for o in bpy.data.objects if o not in antes and o.type != "MESH"]:
        bpy.data.objects.remove(o)
    return salida


def limites(o):
    p = np.array([v.co[:] for v in o.data.vertices])
    return p.min(0), p.max(0)


# ---------- mallas ----------
def malla(nombre, vs, fs, suave=True):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(map(float, v)) for v in vs], [], [tuple(map(int, f)) for f in fs]); me.update()
    if suave:
        me.shade_smooth()
    return me


def caja(a, b, bisel=0, nombre="caja"):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    a, b = Vector(a), Vector(b)
    for v in bm.verts:
        v.co = Vector((a[i] + (b[i] - a[i]) * (v.co[i] + .5) for i in range(3)))
    if bisel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bisel, segments=2, affect="EDGES", profile=.6)
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    return me


def torno(perfil, n=32, radio_ang=None, nombre="torno"):
    """perfil: [(r, z)]. radio_ang(ang, z01) multiplica el radio."""
    vs, fs, k = [], [], len(perfil)
    z0, z1 = perfil[0][1], perfil[-1][1]
    for r, z in perfil:
        for i in range(n):
            a = 2 * math.pi * i / n
            q = r * (radio_ang(a, (z - z0) / (z1 - z0 or 1)) if radio_ang else 1)
            vs.append((q * math.cos(a), q * math.sin(a), z))
    for j in range(k - 1):
        for i in range(n):
            fs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    fs += [tuple(range(n))[::-1], tuple((k - 1) * n + i for i in range(n))]
    return malla(nombre, vs, fs, False)


def fuste(estrias=20, filete=.0, nombre="fuste"):
    """Fuste estriado de radio inferior 1 y alto 1, con éntasis; arista viva si filete=0 (dórico)."""
    def r(a, t):
        u = (a * estrias / (2 * math.pi)) % 1
        if filete:
            u = min(max((u - filete / 2) / (1 - filete), 0), 1)
        return 1 - .055 * math.sin(math.pi * u)
    perfil = [(1 - .2 * t - .02 * math.sin(math.pi * t) * -1, t) for t in np.linspace(0, 1, 15)]
    return torno(perfil, estrias * 8, r, nombre)


# ---------- SDF ----------
def rejilla(a, b, paso):
    ejes = [np.arange(a[i], b[i] + paso, paso, dtype=np.float32) for i in range(3)]
    return np.meshgrid(*ejes, indexing="ij")


def sdf_malla(d, a, paso, nombre):
    v, f, _, _ = marching_cubes(d, 0, spacing=(paso,) * 3)
    t = v[f]
    if np.einsum("ij,ij->i", t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() < 0:  # volumen negativo: caras hacia dentro
        f = f[:, ::-1]
    return malla(nombre, v + np.array(a), f)


def s_union(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def s_capsula(P, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a, np.float32), np.array(b, np.float32); ab = b - a
    q = [P[i] - a[i] for i in range(3)]
    t = np.clip(sum(q[i] * ab[i] for i in range(3)) / (ab @ ab), 0, 1)
    return np.sqrt(sum((q[i] - t * ab[i]) ** 2 for i in range(3))) - (ra + (rb - ra) * t)


def s_elipsoide(P, c, r):
    k = np.sqrt(sum(((P[i] - c[i]) / r[i]) ** 2 for i in range(3)))
    return (k - 1) * min(r)


def ruido(P, escala, octavas=4, semilla=0):
    """fbm de senos girados: barato, sin costuras y suficiente para roca lejana."""
    g = np.random.default_rng(semilla); s = 0; amp = 1; f = 1 / escala
    for _ in range(octavas):
        n = 0
        for _ in range(5):
            w = g.normal(size=3); w *= 2 * math.pi * f / np.linalg.norm(w)
            n = n + np.sin(P[0] * w[0] + P[1] * w[1] + P[2] * w[2] + g.uniform(0, 6.28))
        s = s + amp * n / 2.2; amp *= .5; f *= 2.07
    return s / 1.9


def figura(nombre, pose="calma", casco=False, paso=.0135):
    """Persona de 1,8 m con túnica plegada, mirando a +X. pose: calma, porta (carga en la cabeza), promacos."""
    a = (-.5, -.75, -.02); P = rejilla(a, (.55, .75, 2.35), paso); x, y, z = P
    ang = np.arctan2(y, x); r = np.hypot(x * 1.18, y)
    bajo = np.clip((1.02 - z) / 1.02, 0, 1)
    pliegue = .016 * (np.sin(ang * 17 + 1.5 * np.sin(z * 3)) + .5 * np.sin(ang * 29 + z * 2)) * (.25 + bajo)
    falda = np.maximum(r - (.175 + .085 * bajo + pliegue), np.maximum(z - 1.05, .015 - z)) * .8
    pierna = s_capsula(P, (.05, -.08, .95), (.12, -.09, .5), .10, .085)
    d = s_union(falda, pierna, .08)
    torso = s_union(s_elipsoide(P, (0, 0, 1.2), (.135, .185, .27)), s_capsula(P, (-.01, -.15, 1.43), (-.01, .15, 1.43), .068), .09)
    torso = torso - .5 * pliegue
    d = s_union(d, torso, .05)
    d = s_union(d, np.maximum(r - (.205 + .7 * pliegue), np.abs(z - .97) - .055), .03)      # caída del peplo
    brazos = {"calma": [((0, -.2, 1.42), (.03, -.27, 1.12), (.17, -.23, .92)), ((0, .2, 1.42), (.02, .27, 1.13), (.2, .16, 1.08))],
              "porta": [((0, -.2, 1.43), (.05, -.36, 1.6), (.02, -.17, 1.84)), ((0, .2, 1.42), (.02, .26, 1.13), (.06, .24, .87))],
              "promacos": [((0, -.2, 1.43), (.08, -.4, 1.32), (.2, -.47, 1.55)), ((0, .2, 1.42), (.08, .35, 1.2), (.26, .42, 1.1))]}[pose]
    for h, c, m in brazos:
        b = s_union(s_capsula(P, h, c, .055, .042), s_capsula(P, c, m, .042, .03), .02)
        d = s_union(d, s_union(b, s_elipsoide(P, m, (.045, .035, .05)), .02), .025)
    cab = s_union(s_capsula(P, (0, 0, 1.45), (.01, 0, 1.6), .055), s_elipsoide(P, (.02, 0, 1.69), (.092, .075, .118)), .03)
    cab = s_union(cab, s_capsula(P, (.105, 0, 1.70), (.122, 0, 1.672), .012, .017), .015)
    pelo = s_union(s_elipsoide(P, (-.015, 0, 1.725), (.1, .088, .1)), s_elipsoide(P, (-.1, 0, 1.68), (.055, .055, .05)), .03)
    d = s_union(d, s_union(cab, pelo + .003 * np.sin(z * 160 + ang * 9), .008), .02)
    if casco:
        cs = np.maximum(s_elipsoide(P, (.01, 0, 1.76), (.125, .105, .125)), 1.735 - z)
        arco = np.hypot(np.hypot(x + .02, z - 1.76) - .2, 0); cresta = np.maximum(np.maximum(arco - .055, np.abs(y) - .018), 1.7 - z + np.clip(x, 0, 1) * 2)
        d = s_union(np.minimum(d, cs), cresta, .02)
    return sdf_malla(d, a, paso, nombre)


ANIMALES = {  # cápsulas (x0,z0,x1,z1,r0,r1) en un marco de unos 2 x 1,3
    "leon": [(-.62, .74, .3, .78, .2, .22), (.3, .8, .52, .9, .25, .24), (.6, .95, .86, .9, .15, .09), (.86, .86, .92, .84, .07, .06),
             (.35, .7, .62, .32, .12, .07), (.62, .32, .7, .04, .06, .055), (.7, .035, .82, .03, .05, .035),
             (.22, .66, .12, .32, .12, .07), (.12, .32, .02, .05, .06, .05), (.02, .035, .13, .03, .05, .035),
             (-.6, .7, -.42, .4, .17, .08), (-.42, .4, -.5, .05, .07, .05), (-.5, .035, -.38, .03, .05, .035),
             (-.66, .68, -.8, .4, .16, .08), (-.8, .4, -.94, .06, .07, .05), (-.94, .035, -.82, .03, .05, .035),
             (-.8, .82, -1.04, .72, .04, .035), (-1.04, .72, -1.12, .45, .035, .03), (-1.12, .45, -1.05, .33, .045, .06)],
    "toro": [(-.6, .8, .32, .84, .22, .25), (.2, 1.02, .42, 1.04, .12, .12), (.45, .92, .7, 1.08, .17, .12), (.7, 1.08, .92, .92, .12, .07),
             (.72, 1.18, .82, 1.36, .035, .02), (.82, 1.36, .98, 1.42, .022, .01), (.62, 1.14, .54, 1.2, .04, .02),
             (.36, .68, .44, .34, .11, .055), (.44, .34, .5, .04, .05, .045), (.2, .66, .16, .34, .1, .055), (.16, .34, .06, .04, .05, .045),
             (-.6, .72, -.48, .38, .16, .06), (-.48, .38, -.52, .04, .055, .045), (-.68, .7, -.78, .4, .15, .06), (-.78, .4, -.9, .04, .055, .045),
             (-.82, .9, -.95, .7, .035, .03), (-.95, .7, -.98, .3, .025, .05)],
    "dragon": [(-.55, .78, .3, .8, .13, .15), (.3, .84, .52, 1.12, .12, .075), (.52, 1.12, .66, 1.36, .07, .055), (.66, 1.38, .9, 1.32, .065, .035),
               (.62, 1.42, .6, 1.58, .022, .01), (.9, 1.3, 1.02, 1.26, .012, .008), (.32, .7, .5, .38, .09, .05), (.5, .38, .6, .05, .045, .045), (.6, .035, .72, .03, .045, .03),
               (.22, .7, .14, .36, .09, .05), (.14, .36, .04, .05, .045, .045), (.04, .035, .16, .03, .045, .03),
               (-.52, .72, -.36, .42, .12, .045), (-.36, .42, -.46, .06, .035, .035), (-.46, .04, -.3, .02, .04, .02),
               (-.6, .72, -.74, .42, .11, .045), (-.74, .42, -.86, .06, .035, .035), (-.86, .04, -.7, .02, .04, .02),
               (-.66, .82, -.95, 1.0, .06, .04), (-.95, 1.0, -.98, 1.3, .035, .02), (-.98, 1.3, -1.08, 1.4, .018, .01)]}


def relieve(tipo, paso=.0125):
    """Animal en bajorrelieve de ladrillo moldeado: mira a +X, sobresale hacia -Y, apoyado en z=0."""
    xs, zs = np.arange(-1.25, 1.2, paso), np.arange(-.05, 1.7, paso); X, Z = np.meshgrid(xs, zs, indexing="ij")
    alto = np.zeros_like(X)
    for x0, z0, x1, z1, r0, r1 in ANIMALES[tipo]:
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((X - x0) * dx + (Z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
        q = 1 - (np.hypot(X - x0 - t * dx, Z - z0 - t * dz) / (r0 + (r1 - r0) * t)) ** 2
        alto = np.maximum(alto, np.sqrt(np.clip(q, 0, 1)) * (.05 + .42 * (r0 + (r1 - r0) * t)))
    if tipo == "leon":      # melena
        w = np.clip(1 - np.hypot((X - .4) / .3, (Z - .86) / .34), 0, 1)
        alto += (alto > 0) * w * .05 * np.sin(np.arctan2(Z - .95, X - .7) * 26 + np.hypot(X - .7, Z - .95) * 34)
    if tipo == "dragon":    # escamas
        alto += (alto > .03) * .008 * np.sin(X * 95) * np.sin(Z * 95)
    dentro = alto > 0
    idx = np.arange(X.size).reshape(X.shape)
    celda = dentro[:-1, :-1] | dentro[1:, :-1] | dentro[1:, 1:] | dentro[:-1, 1:]
    fs = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)[celda]
    usados, inv = np.unique(fs, return_inverse=True)
    vs = np.stack([X.ravel(), -alto.ravel(), Z.ravel()], -1)[usados]
    return malla("relieve_" + tipo, vs, inv.reshape(-1, 4))


# ---------- materiales ----------
class Nodos:
    def __init__(self, nombre):
        self.mat = bpy.data.materials.new(nombre); self.mat.use_nodes = True
        self.t = self.mat.node_tree; self.b = self.t.nodes["Principled BSDF"]; self.sal = self.t.nodes["Material Output"]

    def n(self, tipo, ent=None, **props):
        x = self.t.nodes.new("ShaderNode" + tipo)
        for k, v in props.items():
            setattr(x, k, v)
        for k, v in (ent or {}).items():
            self.une(v, x.inputs[k])
        return x

    def une(self, v, ent):
        if isinstance(v, bpy.types.Node):
            v = next(s for s in v.outputs if s.enabled)
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, ent)
        else:
            ent.default_value = v

    def mat_(self, op, a, b=0., c=None):
        return self.n("Math", {0: a, 1: b, **({2: c} if c is not None else {})}, operation=op).outputs[0]

    def mezcla(self, f, a, b, modo="MIX"):
        x = self.n("Mix", data_type="RGBA", blend_type=modo)
        ent = [s for s in x.inputs if s.enabled]
        for v, s in zip((f, a, b), ent):
            self.une(v, s)
        return next(s for s in x.outputs if s.enabled)

    def rampa(self, v, a, b):
        return self.n("MapRange", {0: v, 1: a, 2: b}, interpolation_type="SMOOTHSTEP").outputs[0]

    def imagen(self, nombre, clave, vec, escala, color=False):
        im = bpy.data.images.load(f"{PH}/t/{nombre}_{clave}.jpg", check_existing=True)
        if not color:
            im.colorspace_settings.name = "Non-Color"
        m = self.n("VectorMath", {0: vec, 3: 1 / escala}, operation="SCALE").outputs[0]
        return self.n("TexImage", {0: m}, image=im, projection="BOX", projection_blend=.25).outputs[0]


def muro(nombre, color, tex=None, escala=3, peso_tex=.5, sillar=None, junta=.012, var=.12, aspereza=.7, metal=0., relieve_m=.02,
         desgaste=.35, bisel=.03, suciedad=.35, barniz=0., color_suciedad="6b5a45", local=False):
    """PBR sin UV: color + foto en caja + sillares alineados al muro + cantos gastados + chorretones."""
    m = Nodos(nombre)
    geo = m.n("NewGeometry")
    pos = m.n("TexCoord").outputs["Object"] if local else geo.outputs["Position"]
    n = m.n("SeparateXYZ", {0: geo.outputs["True Normal"]}); p = m.n("SeparateXYZ", {0: pos})
    col, alt, rug = lineal(color), 0., aspereza
    if tex:
        foto = m.imagen(tex, "diff", pos, escala, True)
        gris = m.n("RGBToBW", {0: foto}).outputs[0]
        teñida = m.mezcla(1., m.n("CombineColor", {0: m.mat_("MULTIPLY", gris, 2.1), 1: m.mat_("MULTIPLY", gris, 2.1), 2: m.mat_("MULTIPLY", gris, 2.1)}).outputs[0], col, "MULTIPLY")
        col = m.mezcla(peso_tex, col, teñida)
        alt = m.mat_("MULTIPLY", m.imagen(tex, "disp", pos, escala), relieve_m)
        rug = m.mat_("MULTIPLY_ADD", m.imagen(tex, "rough", pos, escala), .35, aspereza - .2)
    if sillar:
        lateral = m.mat_("GREATER_THAN", m.mat_("ABSOLUTE", n.outputs[0]), .7)
        techo = m.mat_("GREATER_THAN", m.mat_("ABSOLUTE", n.outputs[2]), .7)
        u = m.n("Mix", {0: lateral, 2: p.outputs[0], 3: p.outputs[1]}).outputs[0]
        v = m.n("Mix", {0: techo, 2: p.outputs[2], 3: p.outputs[1]}).outputs[0]
        br = m.n("TexBrick", {0: m.n("CombineXYZ", {0: u, 1: v}).outputs[0], "Color1": (0, 0, 0, 1), "Color2": (1, 1, 1, 1), "Mortar": (.5, .5, .5, 1),
                              "Scale": 1., "Mortar Size": junta, "Mortar Smooth": .3, "Brick Width": sillar[0], "Row Height": sillar[1]})
        col = m.n("HueSaturation", {"Hue": m.mat_("MULTIPLY_ADD", br.outputs[0], var * .12, .5 - var * .06), "Value": m.mat_("MULTIPLY_ADD", br.outputs[0], var * 2, 1 - var), "Color": col}).outputs[0]
        col = m.mezcla(m.mat_("MULTIPLY", br.outputs[1], .55), col, lineal(color_suciedad))
        alt = m.mat_("MULTIPLY_ADD", br.outputs[1], -junta * 1.2, alt)
        rug = m.mat_("MULTIPLY_ADD", br.outputs[1], .3, rug)
    if suciedad:
        est = m.n("VectorMath", {0: pos, 1: (.9, .9, .13)}, operation="MULTIPLY").outputs[0]
        ch = m.n("TexNoise", {"Vector": est, "Scale": 1.1, "Detail": 6., "Roughness": .62}).outputs[0]
        col = m.mezcla(m.mat_("MULTIPLY", m.rampa(ch, .5, .78), suciedad), col, m.mezcla(1., col, lineal(color_suciedad), "MULTIPLY"))
    if desgaste:
        bv = m.n("Bevel", {0: bisel}, samples=4).outputs[0]
        canto = m.mat_("SUBTRACT", 1., m.n("VectorMath", {0: bv, 1: geo.outputs["Normal"]}, operation="DOT_PRODUCT").outputs["Value"])
        rn = m.n("TexNoise", {"Vector": pos, "Scale": 6., "Detail": 4.}).outputs[0]
        k = m.mat_("MULTIPLY", m.mat_("MULTIPLY", m.rampa(canto, .01, .16), m.rampa(rn, .35, .6)), desgaste)
        col = m.mezcla(k, col, m.mezcla(.6, col, (1, .93, .82, 1)))
        normal = m.n("Bump", {"Strength": 1., "Distance": 1., "Height": alt, "Normal": bv}).outputs[0]
    else:
        normal = m.n("Bump", {"Strength": 1., "Distance": 1., "Height": alt}).outputs[0]
    m.une(col, m.b.inputs["Base Color"]); m.une(rug, m.b.inputs["Roughness"]); m.une(normal, m.b.inputs["Normal"])
    m.b.inputs["Metallic"].default_value = metal
    if barniz:
        m.b.inputs["Coat Weight"].default_value = barniz; m.b.inputs["Coat Roughness"].default_value = .12
    return m.mat


def liso(nombre, color, aspereza=.6, metal=0., emision=0., sss=0.):
    m = Nodos(nombre); m.b.inputs["Base Color"].default_value = lineal(color)
    m.b.inputs["Roughness"].default_value = aspereza; m.b.inputs["Metallic"].default_value = metal
    if emision:
        m.b.inputs["Emission Color"].default_value = lineal(color); m.b.inputs["Emission Strength"].default_value = emision
    if sss:
        m.b.inputs["Subsurface Weight"].default_value = sss; m.b.inputs["Subsurface Radius"].default_value = (.05, .03, .02)
    return m.mat


# ---------- modelos de Poly Haven ----------
def planta(nombre, tinte=None, alto=None, parte=None, hoja=None):
    """Colección instanciable con el modelo centrado y apoyado en z=0. parte: elige un objeto del juego."""
    antes, mats = set(bpy.data.objects), set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=f"{PH}/m/{nombre}/{nombre}.gltf"); bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o not in antes and o.type == "MESH"]
    if parte is not None:
        obs = [sorted(obs, key=lambda o: o.name)[parte]]
    p = np.concatenate([np.array([(o.matrix_world @ Vector(c))[:] for c in o.bound_box]) for o in obs]); mn, mx = p.min(0), p.max(0)
    k = (alto / (mx[2] - mn[2])) if alto else 1
    fija = Matrix.Scale(k, 4) @ Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))
    c = bpy.data.collections.new("p_" + nombre + str(parte or "")); bpy.data.collections["prototipos"].children.link(c)
    for o in obs:
        m = o.matrix_world.copy(); o.parent = None
        for u in list(o.users_collection): u.objects.unlink(o)
        c.objects.link(o); o.matrix_world = fija @ m
    for o in [o for o in bpy.data.objects if o not in antes and o not in obs]:
        bpy.data.objects.remove(o)
    for m in [m for m in bpy.data.materials if m not in mats and hoja and "leaves" in m.name]:  # color de hoja propio, conserva el recorte
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for l in list(b.inputs["Base Color"].links): m.node_tree.links.remove(l)
        b.inputs["Base Color"].default_value = lineal(hoja); b.inputs["Metallic"].default_value = 0; b.inputs["Roughness"].default_value = .5
        for l in list(b.inputs["Metallic"].links): m.node_tree.links.remove(l)
        b.inputs["Transmission Weight"].default_value = 0
    for m in [m for m in bpy.data.materials if m not in mats and tinte and not any(w in m.name for w in ("trunk", "branches", "bark"))]:
        t = m.node_tree; b = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b and b.inputs["Base Color"].links:
            o = b.inputs["Base Color"].links[0].from_socket
            h = t.nodes.new("ShaderNodeHueSaturation")
            h.inputs["Hue"].default_value, h.inputs["Saturation"].default_value, h.inputs["Value"].default_value = tinte
            t.links.new(o, h.inputs["Color"]); t.links.new(h.outputs[0], b.inputs["Base Color"])
    return c


def proto(obs, nombre):
    c = bpy.data.collections.new("p_" + nombre); bpy.data.collections["prototipos"].children.link(c)
    for o in obs:
        for u in list(o.users_collection): u.objects.unlink(o)
        c.objects.link(o)
    return c


def instancia(col, capa, m):
    o = bpy.data.objects.new("i_" + col.name, None); o.instance_type = "COLLECTION"; o.instance_collection = col
    o.empty_display_size = .2; bpy.data.collections[capa].objects.link(o); o.matrix_world = m
    return o


def palmera(alto=9., semilla=0):
    """Palmera datilera: tronco con cicatrices y palmas con folíolos."""
    g = random.Random(semilla)
    tronco = torno([(.3 - .1 * t + .025 * (i % 2), alto * t) for i, t in enumerate(np.linspace(0, 1, 60))], 14, nombre="tronco")
    vs, fs = [], []
    for k in range(46):
        az, sube, largo = k * 2.39996, .95 - 1.55 * (k / 46), g.uniform(2.9, 3.7)
        u, z, e, pts = 0, alto, sube, []
        for i in range(17):
            pts.append((u, z)); u += largo / 16 * math.cos(e); z += largo / 16 * math.sin(e); e -= .085 + .02 * (k / 46)
        ca, sa = math.cos(az), math.sin(az)
        for i, (u, z) in enumerate(pts[2:], 2):
            for h in (0, .5):
                t = (i + h) / 16; l = .62 * math.sin(math.pi * min(1, t * .86 + .13)) + .08
                for lado in (-1, 1):
                    b = len(vs); w = .022
                    for du, dl, dz in ((-w + h * .2, 0, 0), (w + h * .2, 0, 0), (l * .62 + h * .2, l, -.32 * l + g.uniform(-.06, .06))):
                        X, Y = u + du, lado * dl
                        vs.append((X * ca - Y * sa, X * sa + Y * ca, z + dz))
                    fs.append((b, b + 1, b + 2))
    copa = malla("palmas", vs, fs, False)
    return tronco, copa


def mata_hierba(semilla=0, n=70, alto=.42, radio=.32):
    """Mata de hierba con briznas curvas."""
    g = random.Random(semilla); vs, fs = [], []
    for _ in range(n):
        a, r, h = g.uniform(0, 6.283), radio * math.sqrt(g.random()), alto * g.uniform(.45, 1)
        x, y, d, cae, w = r * math.cos(a), r * math.sin(a), a + g.uniform(-.9, .9), g.uniform(.1, .6) * h, .007
        b = len(vs); px, py = -math.sin(d) * w, math.cos(d) * w
        for t in (0, .5, 1):
            q = cae * t * t; X, Y, Z = x + q * math.cos(d), y + q * math.sin(d), h * t * (1 - .25 * t)
            vs += [(X - px * (1 - t), Y - py * (1 - t), Z), (X + px * (1 - t), Y + py * (1 - t), Z)] if t < 1 else [(X, Y, Z)]
        fs += [(b, b + 1, b + 3, b + 2), (b + 2, b + 3, b + 4)]
    return malla("hierba", vs, fs, False)


def fuego(alto=1., semilla=0):
    """Lenguas de llama con color por altura."""
    g = random.Random(semilla); vs, fs = [], []
    for _ in range(9):
        a, r, h, f = g.uniform(0, 6.283), g.uniform(0, .2), alto * g.uniform(.45, 1), g.uniform(0, 6)
        n0 = len(vs)
        for j in range(12):
            t = j / 11; w = .13 * (1 - t) ** .8 * (.55 + 1.6 * t * (1 - t) * 2) + .002
            X, Y = r * math.cos(a) * (1 - .6 * t) + .07 * t * math.sin(f + 5 * t), r * math.sin(a) * (1 - .6 * t) + .07 * t * math.cos(f * 2 + 4 * t)
            vs += [(X + w * math.cos(b), Y + w * math.sin(b), h * t) for b in np.linspace(0, 6.283, 8, endpoint=False)]
        fs += [(n0 + j * 8 + i, n0 + j * 8 + (i + 1) % 8, n0 + (j + 1) * 8 + (i + 1) % 8, n0 + (j + 1) * 8 + i) for j in range(11) for i in range(8)]
    m = Nodos("llama"); z = m.n("SeparateXYZ", {0: m.n("TexCoord").outputs["Object"]}).outputs[2]
    col = m.mezcla(m.rampa(z, .05, alto * .8), (1, .62, .16, 1), (1, .13, .015, 1)); borde = m.n("LayerWeight", {0: .35}).outputs[1]
    e = m.n("Emission", {0: col, 1: 3.2}); m.une(m.n("MixShader", {0: m.mat_("MULTIPLY_ADD", borde, .8, .15), 1: e, 2: m.n("BsdfTransparent")}), m.sal.inputs[0])
    me = malla("fuego", vs, fs); me.materials.append(m.mat)
    return me


def hoja_mat(nombre, a, b):
    m = Nodos(nombre); c = m.mezcla(m.n("TexNoise", {"Vector": m.n("NewGeometry").outputs["Position"], "Scale": 1.3}).outputs[0], lineal(a), lineal(b))
    m.une(c, m.b.inputs["Base Color"]); m.b.inputs["Roughness"].default_value = .55
    tr = m.n("BsdfTranslucent", {0: c}); x = m.n("MixShader", {0: .3, 1: m.b, 2: tr}); m.une(x, m.sal.inputs[0])
    return m.mat


def gentio(telas):
    """Mallas de persona con ropa, piel y pelo; las impares llevan los brazos en alto para cargar un cantaro."""
    piel, pelo, salida = liso("piel", "a9744f", .55, sss=.15), liso("pelo", "20150f", .7), []
    fig = {p: figura("persona_" + p, p) for p in ("calma", "porta")}
    for t in telas:
        for pose in ("calma", "porta"):
            me = fig[pose].copy(); me.materials.clear()
            for m in (liso("tela" + t, t, .85), piel, pelo): me.materials.append(m)
            for p in me.polygons:
                ce = p.center
                if ce.z > 1.47 or abs(ce.y) > .235: p.material_index = 1
                if abs(ce.y) < .13 and ce.z > 1.58 and (ce.z > 1.755 or ce.x < .0): p.material_index = 2
            salida.append(me)
    return salida


def agua(nombre, color, vel, escala, espuma=0., ola=.03, hondo=.35):
    """Agua con mapa de flujo: el atributo 'flujo' (x,y por vertice) arrastra el ruido en dos fases cruzadas a 24 fps."""
    m = Nodos(nombre); uv = m.n("Attribute", attribute_name="flujo_uv").outputs["Vector"]; fl = m.n("Attribute", attribute_name="flujo").outputs["Vector"]
    capas = []
    for k in (0, .5):
        f = m.n("Value"); d = f.outputs[0].driver_add("default_value").driver; d.expression = f"(frame/24*{vel}+{k})%1"
        q = m.n("VectorMath", {0: uv, 1: m.n("VectorMath", {0: fl, 3: f.outputs[0]}, operation="SCALE").outputs[0]}, operation="SUBTRACT").outputs[0]
        capas.append((m.n("TexNoise", {"Vector": m.n("VectorMath", {0: q, 1: escala}, operation="MULTIPLY").outputs[0], "Scale": 1., "Detail": 6., "Roughness": .62}).outputs[0], f.outputs[0]))
    peso = m.mat_("ABSOLUTE", m.mat_("MULTIPLY_ADD", capas[0][1], 2, -1))
    r = m.n("Mix", {0: peso, 2: capas[0][0], 3: capas[1][0]}).outputs[0]
    m.une(m.n("Bump", {"Strength": 1., "Distance": 1., "Height": m.mat_("MULTIPLY", r, ola)}), m.b.inputs["Normal"])
    m.b.inputs["Roughness"].default_value = .06; m.b.inputs["IOR"].default_value = 1.33
    if espuma:      # lamina de cascada: hebras blancas y huecos
        bl = m.rampa(r, .5 - espuma * .2, .66); m.une(m.mezcla(bl, lineal(color), (.9, .96, 1, 1)), m.b.inputs["Base Color"])
        m.une(m.mat_("MULTIPLY_ADD", bl, .5, .12), m.b.inputs["Roughness"])
        tr = m.n("MixShader", {0: .45, 1: m.b, 2: m.n("BsdfTranslucent", {0: (.85, .93, 1, 1)})})
        m.une(m.n("MixShader", {0: m.rampa(r, .33, .5), 1: m.n("BsdfTransparent"), 2: tr}), m.sal.inputs[0])
    else:
        m.b.inputs["Base Color"].default_value = lineal(color); m.b.inputs["Transmission Weight"].default_value = hondo
    return m.mat


def con_flujo(me, uv, flujo):
    for n, v in (("flujo_uv", uv), ("flujo", flujo)):
        a = me.attributes.new(n, "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", np.asarray(v, np.float32).ravel())
    return me


def cascada(ancho, alto, vuelo=.55, semilla=0):
    """Lamina que cae desde el borde (0,0,0) hacia -Y en parabola; flujo acelerado hacia abajo."""
    nu, nv = 25, 40; g = np.random.default_rng(semilla); vs, uv, fl = [], [], []
    for j in range(nv):
        t = j / (nv - 1); z = .06 - (alto + .06) * max(0, t * 1.15 - .15) ** 1.6 / 1 ; y = .5 * (1 - min(1, t / .15)) - vuelo * max(0, t - .1) ** .7
        for i in range(nu):
            u = i / (nu - 1) - .5; ab = 1 - .12 * t
            vs.append((u * ancho * ab, y - .06 * math.sin(i * 1.7 + semilla) * t - .1 * (1 - (2 * u) ** 2) * t, z)); uv.append((u * ancho, t * alto, 0)); fl.append((0, .5 + 1.6 * t, 0))
    fs = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    return con_flujo(malla("cascada", vs, fs), uv, fl)


def lamina(x0, x1, y0, y1, z, n, golpes=(), corriente=(0, 0)):
    """Superficie de agua; golpes = puntos donde cae una cascada: ondas y flujo radial alrededor."""
    xs, ys = np.linspace(x0, x1, n), np.linspace(y0, y1, max(8, int(n * (y1 - y0) / (x1 - x0)))); X, Y = np.meshgrid(xs, ys, indexing="ij"); Z = np.full_like(X, z); F = np.zeros((*X.shape, 3)); F[..., 0], F[..., 1] = corriente
    for gx, gy in golpes:
        d = np.hypot(X - gx, Y - gy) + .05; Z += .035 * np.sin(d * 9) * np.exp(-d * .7); k = np.exp(-d * .35) * .9; F[..., 0] += (X - gx) / d * k; F[..., 1] += (Y - gy) / d * k
    i = np.arange(X.size).reshape(X.shape); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    return con_flujo(malla("agua", np.stack([X, Y, Z], -1).reshape(-1, 3), f), np.stack([X, Y, X * 0], -1), F)


def hiedra(largo=2.4, ancho=1.1, semilla=0):
    """Cortina de hiedra que cuelga desde (0,0,0) pegada a un muro que mira a -Y."""
    g = random.Random(semilla); vs, fs = [], []
    for _ in range(16):
        x, y, z, l = g.uniform(-ancho / 2, ancho / 2), g.uniform(-.1, .12), .12, largo * g.uniform(.3, 1)
        while z > -l:
            z -= .045; x += g.uniform(-.03, .03); y = -.1 - .09 * math.sin(z * 2 + x * 5) + g.uniform(-.07, .05) if z < 0 else y - .03
            e, a, b = g.uniform(.05, .095), g.uniform(-1.2, 1.2), g.uniform(-.7, .5); ux, uy = math.cos(a) * e, math.sin(a) * e; n = len(vs)
            vs += [(x - ux * .7, y - uy * .7, z), (x, y - .03, z - e * 1.2), (x + ux * .7, y + uy * .7, z), (x, y + b * e, z + e * .7)]; fs += [(n, n + 1, n + 3), (n + 1, n + 2, n + 3)]
    return malla("hiedra", vs, fs, False)


# ---------- luz, aire y render ----------
def cielo(azimut, altura, fuerza_sol, color_sol, fuerza_cielo, tamaño=.8):
    """azimut: hacia dónde está el Sol, en grados desde +X."""
    s = bpy.context.scene; w = bpy.data.worlds.new("cielo"); s.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes["Background"]
    sky = t.nodes.new("ShaderNodeTexSky"); sky.sky_type = "MULTIPLE_SCATTERING"; sky.sun_disc = False
    sky.sun_elevation, sky.sun_rotation = math.radians(altura), math.radians(90 - azimut)
    sky.aerosol_density = 2.2
    t.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = fuerza_cielo
    l = bpy.data.lights.new("Sol", "SUN"); l.energy, l.color, l.angle = fuerza_sol, lineal(color_sol)[:3], math.radians(tamaño)
    poner(l, "6_luz", "Sol"); mover_sol(azimut, altura)


def mover_sol(azimut, altura):
    """Misma tarde, otra hora: gira a la vez el Sol y el cielo."""
    a, e = math.radians(azimut), math.radians(altura)
    d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    bpy.data.objects["Sol"].rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    k = next(n for n in bpy.data.worlds["cielo"].node_tree.nodes if n.type == "TEX_SKY")
    k.sun_elevation, k.sun_rotation = e, math.radians(90 - azimut)


def cielo_neutro():
    s = bpy.context.scene; w = bpy.data.worlds.new("neutro"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .68, .9, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .8
    l = bpy.data.lights.new("Sol_neutro", "SUN"); l.energy = 3
    o = poner(l, "0_base", "Sol_neutro"); o.rotation_euler = (.85, 0, -.7)
    return w


def volumen(nombre, a, b, capa, densidad, color, anis, ruido_=None):
    """Caja de aire. ruido_=(escala, umbral, suavidad, factor_z): nubes; sin él, bruma homogénea."""
    m = Nodos(nombre); m.t.nodes.remove(m.b)
    v = m.n("VolumePrincipled", {"Color": lineal(color), "Anisotropy": anis, "Density": densidad})
    if ruido_:
        esc, umb, sua, fz = ruido_
        pos = m.n("NewGeometry").outputs["Position"]; z = m.n("SeparateXYZ", {0: pos}).outputs[2]
        q = m.n("VectorMath", {0: pos, 1: (1 / esc, 1 / esc, fz / esc)}, operation="MULTIPLY").outputs[0]
        r = m.n("TexNoise", {"Vector": q, "Scale": 1., "Detail": 7., "Roughness": .6, "Distortion": .25}).outputs[0]
        h = m.rampa(z, a[2], a[2] + (b[2] - a[2]) * .25); h2 = m.mat_("SUBTRACT", 1., m.rampa(z, a[2] + (b[2] - a[2]) * .35, b[2]))
        f = m.mat_("MULTIPLY", m.mat_("MULTIPLY", h, h2), .5)
        m.une(m.mat_("MULTIPLY", m.rampa(m.mat_("MULTIPLY_ADD", f, .3, r), umb, umb + sua), densidad), v.inputs["Density"])
    m.une(v, m.sal.inputs["Volume"])
    o = poner(caja(a, b), capa, nombre, mat=m.mat); o.visible_shadow = True
    return o


def camara(nombre, p, q, lente, foco=None, f=4.):
    c = bpy.data.cameras.new(nombre); c.lens = lente; c.clip_end = 20000
    o = bpy.data.objects.new(nombre, c); bpy.context.scene.collection.objects.link(o)
    o.location = p; o.rotation_euler = (Vector(q) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    if foco:
        c.dof.focus_distance, c.dof.aperture_fstop = foco, f
    return o


def render(cam, paso, salida, ancho=960, muestras=64, exposicion=0., neutro=None, cielo_=None):
    s = bpy.context.scene; s.camera = bpy.data.objects[cam]; r = s.render
    r.engine, s.cycles.device, s.cycles.samples, s.cycles.use_denoising = "CYCLES", "CPU", muestras, True
    s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold, s.cycles.max_bounces, s.cycles.volume_bounces = True, .03, 6, 2
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 2, 64  # shortcut: pasos fijos en CPU, quitar si hay GPU
    if hasattr(s.cycles, "volume_biased"): s.cycles.volume_biased = True  # solo Blender 5; 4.x no lo tiene
    s.cycles.transparent_max_bounces, s.cycles.sample_clamp_indirect = 12, 6
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = "AgX", "AgX - Medium High Contrast" if paso >= 9 else "None", exposicion if paso >= 6 else 0
    s.camera.data.dof.use_dof = paso >= 9
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = ancho, ancho * 9 // 16, 100, False
    s.world = cielo_ if paso >= 6 else neutro
    for i, n in enumerate(CAPAS):
        bpy.data.collections[n].hide_render = i > paso or (n == "0_base" and paso >= 2)
    for o in bpy.data.collections["0_base"].objects:
        if o.get("solo_base"): o.hide_render = paso >= 1
    bpy.data.objects["Sol_neutro"].hide_render = paso >= 6
    r.filepath = os.path.abspath(salida); os.makedirs(os.path.dirname(r.filepath), exist_ok=True); bpy.ops.render.render(write_still=True)
