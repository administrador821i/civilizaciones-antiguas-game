"""Genera assets/monumentos/civilizaciones_modulares.glb: cuatro monumentos realistas, uno por era (crómlech, zigurat,
templo clásico y observatorio), con el pivote en la base (0, 0, 0) y las propiedades "era" y "tipo", que en three.js
llegan como mesh.userData. La piedra se define con nodos procedurales y Cycles la hornea a un único atlas (color, normal
y rugosidad), porque glTF no exporta nodos procedurales. Así los cuatro comparten un solo material.

Uso:  blender --background --python blender/generar_monumentos_glb.py
      python blender/generar_monumentos_glb.py   (con el módulo bpy)
"""
import math, os
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector, noise

SALIDA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                      "assets", "monumentos", "civilizaciones_modulares.glb")
N = 2048  # lado del atlas


# ---------- piezas ----------
def caja(bm, x, y, z0, ancho, fondo, alto, talud=1.0, giro=0.0, cortes=0):
    """Caja apoyada en z0; talud < 1 estrecha la parte superior."""
    previos = len(bm.verts)
    vs = bmesh.ops.create_cube(bm, size=1.0)["verts"]
    if cortes:
        aristas = list({e for v in vs for e in v.link_edges})
        bmesh.ops.subdivide_edges(bm, edges=aristas, cuts=cortes, use_grid_fill=True)
        vs = list(bm.verts)[previos:]  # subdividir invalida las referencias devueltas por create_cube
        assert len(vs) == (cortes + 2) ** 3 - cortes ** 3
    m = Matrix.Translation((x, y, z0)) @ Matrix.Rotation(giro, 4, "Z")
    for v in vs:
        t = v.co.z + 0.5
        k = 1 + (talud - 1) * t
        v.co = m @ Vector((v.co.x * ancho * k, v.co.y * fondo * k, t * alto))
    return vs


def torno(bm, x, y, perfil, seg, estrias=0.0):
    """Sólido de revolución a partir de [(radio, z), ...]; las estrías hunden un vértice de cada dos."""
    anillos = [[bm.verts.new((x + math.cos(2 * math.pi * i / seg) * r * (1 - estrias * (i % 2)),
                              y + math.sin(2 * math.pi * i / seg) * r * (1 - estrias * (i % 2)), z))
                for i in range(seg)] for r, z in perfil]
    for a, b in zip(anillos, anillos[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(anillos[-1])


def desgastar(verts, fuerza, escala, semilla):
    """Irregularidad de la piedra; se anula en z=0 para que la base siga apoyada."""
    for v in verts:
        d = noise.noise_vector(v.co * escala + Vector((semilla * 7.3, semilla * 3.1, 0)))
        d += 0.4 * noise.noise_vector(v.co * escala * 3.1)
        v.co += d * fuerza * min(1.0, v.co.z / 0.05)


# ---------- monumentos ----------
def cromlech(bm):
    """Era 1: círculo de menhires con dinteles y un trilito central."""
    n, r = 10, 0.47
    puntos = [(math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r, 2 * math.pi * i / n) for i in range(n)]

    def piedra(x, y, z, a, b, h, giro, s, talud):
        vs = caja(bm, x, y, z, a, b, h, talud, giro, cortes=7)
        eje = Vector((x, y, 0))
        for v in vs:  # redondea la sección para que no parezca una caja
            p = Matrix.Rotation(-giro, 3, "Z") @ (Vector((v.co.x, v.co.y, 0)) - eje)
            k = 1 - 0.13 * abs(p.x / a * 2) ** 3 * abs(p.y / b * 2) ** 3
            v.co.x, v.co.y = x + (v.co.x - x) * k, y + (v.co.y - y) * k
        desgastar(vs, 0.013, 6.0, s)

    for i, (x, y, a) in enumerate(puntos):
        alto = 0.42 if i != 7 else 0.27  # un menhir roto
        piedra(x, y, 0, 0.09, 0.15, alto, a, i, 0.86)
        x2, y2, _ = puntos[(i + 1) % n]
        if i in (0, 1, 2, 4):
            piedra((x + x2) / 2, (y + y2) / 2, 0.405, 0.09, 0.31, 0.08, a + math.pi / n, i + 20, 0.95)
    for lado in (-1, 1):
        piedra(-0.08, lado * 0.105, 0, 0.09, 0.12, 0.56, 0, 40 + lado, 0.85)
    piedra(-0.08, 0, 0.545, 0.1, 0.37, 0.09, 0, 50, 0.93)
    piedra(0.2, 0.06, 0, 0.24, 0.12, 0.07, 0.5, 60, 0.9)  # piedra del altar


def zigurat(bm):
    """Era 2: terrazas con talud y contrafuertes, escalinatas y santuario, como el de Ur."""
    z, lado = 0.0, 1.2
    for alto, sig in ((0.28, 0.86), (0.2, 0.58), (0.15, 0.36)):
        desgastar(caja(bm, 0, 0, z, lado, lado, alto, 0.93, cortes=7), 0.007, 6, z * 10)
        n = round(lado / 0.13)
        for k in range(n):
            t = (k + 0.5) / n * lado - lado / 2
            for giro in range(4):
                m = Matrix.Rotation(giro * math.pi / 2, 4, "Z")
                for v in caja(bm, t * 0.96, -lado / 2 + 0.012, z, lado / n * 0.5, 0.05, alto * 0.93, 0.95):
                    v.co.y += (v.co.z - z) / alto * lado * 0.033  # sigue el talud
                    v.co = m @ v.co
        caja(bm, 0, 0, z + alto - 0.004, lado * 0.95, lado * 0.95, 0.022)  # cornisa
        z, lado = z + alto + 0.018, sig
    # santuario con puerta
    for x in (-0.085, 0.085):
        caja(bm, x, -0.1, z, 0.1, 0.05, 0.13)
    caja(bm, 0, 0.02, z, 0.27, 0.2, 0.13)
    caja(bm, 0, -0.1, z + 0.09, 0.08, 0.05, 0.04)
    caja(bm, 0, -0.005, z + 0.13, 0.3, 0.27, 0.025)
    # escalinata central hasta la segunda terraza y dos laterales pegadas al muro
    pasos = 26
    for i in range(pasos):
        h = 0.516 * (i + 1) / pasos
        y = -1.0 + 0.6 * i / pasos
        caja(bm, 0, (y - 0.3) / 2, 0, 0.17, -0.3 - y, h)
    for s in (-1, 1):
        for i in range(14):
            h = 0.298 * (i + 1) / 14
            caja(bm, s * (0.56 - 0.45 * i / 14), -0.63, 0, 0.45 / 14 + 0.001, 0.1, h)
        for i in range(6):  # pretiles
            y = -0.98 + 0.1 * i
            caja(bm, s * 0.1, y + 0.05, 0, 0.03, 0.101, 0.516 * (i + 1) / 6 + 0.02)


def templo(bm):
    """Era 3: templo clásico períptero de 6 x 11 columnas."""
    ancho, largo = 0.62, 1.16
    for i in range(3):
        caja(bm, 0, 0, i * 0.03, ancho + 0.14 - i * 0.05, largo + 0.14 - i * 0.05, 0.03, cortes=2)
    z, alto = 0.09, 0.36
    xs = [(-0.5 + i / 5) * (ancho - 0.06) for i in range(6)]
    ys = [(-0.5 + i / 10) * (largo - 0.06) for i in range(11)]
    for x in xs:
        for y in ys:
            if x in (xs[0], xs[-1]) or y in (ys[0], ys[-1]):
                torno(bm, x, y, [(0.033, z), (0.032, z + alto * 0.35), (0.026, z + alto * 0.9)], 24, 0.09)
                torno(bm, x, y, [(0.026, z + alto * 0.9), (0.029, z + alto * 0.92), (0.041, z + alto * 0.96)], 16)
                caja(bm, x, y, z + alto * 0.96, 0.084, 0.084, alto * 0.04)
    caja(bm, 0, 0, z, 0.36, 0.84, alto)  # cella
    caja(bm, 0, -0.42, z, 0.17, 0.02, 0.29)  # jambas de la puerta
    z += alto
    caja(bm, 0, 0, z, ancho, largo, 0.045)  # arquitrabe
    caja(bm, 0, 0, z + 0.045, ancho - 0.012, largo - 0.012, 0.045)  # friso
    for eje, medio, otro in ((0, ancho, largo), (1, largo, ancho)):  # triglifos
        n = 11 if eje == 0 else 21
        for i in range(n):
            t = (i / (n - 1) - 0.5) * (medio - 0.035)
            for s in (-1, 1):
                p = (t, s * (otro / 2 - 0.004)) if eje == 0 else (s * (otro / 2 - 0.004), t)
                caja(bm, *p, z + 0.047, *((0.026, 0.012) if eje == 0 else (0.012, 0.026)), 0.041)
    z += 0.09
    caja(bm, 0, 0, z, ancho + 0.05, largo + 0.05, 0.018)  # cornisa
    z += 0.018

    def prisma(semi, y0, y1, zb, h):
        a, b = [[bm.verts.new((x, y, zz)) for x, zz in ((-semi, zb), (semi, zb), (0, zb + h))] for y in (y0, y1)]
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(3):
            j = (i + 1) % 3
            bm.faces.new((a[j], a[i], b[i], b[j]))

    m = largo / 2 + 0.025
    prisma(ancho / 2 - 0.02, -m + 0.035, m - 0.035, z, 0.125)  # tímpanos
    for s in (-1, 1):  # faldones con hileras de tejas, que sobresalen del tímpano
        largo_f = math.hypot(ancho / 2 + 0.035, 0.145)
        ang = math.atan2(0.145, ancho / 2 + 0.035)
        base = Matrix.Translation((s * (ancho / 2 + 0.035) / 2, 0, z + 0.0725)) @ Matrix.Rotation(s * ang, 4, "Y")
        for v in caja(bm, 0, 0, 0, largo_f, 2 * m, 0.016):
            v.co = base @ v.co
        for i in range(30):
            for v in caja(bm, 0, (i / 29 - 0.5) * (2 * m - 0.012), 0.014, largo_f, 0.012, 0.01, 0.8):
                v.co = base @ v.co


def observatorio(bm):
    """Era 4: tambor con cúpula abierta dentro de un anillo solar elevado sobre pilares."""
    for i in range(3):
        torno(bm, 0, 0, [(0.66 - i * 0.04, i * 0.035), (0.655 - i * 0.04, i * 0.035 + 0.035)], 64)
    z = 0.105
    for i in range(16):
        a = 2 * math.pi * (i + 0.5) / 16
        x, y = math.cos(a) * 0.5, math.sin(a) * 0.5
        caja(bm, x, y, z, 0.075, 0.075, 0.03, giro=a)
        desgastar(caja(bm, x, y, z + 0.03, 0.052, 0.052, 0.25, 0.9, a, cortes=3), 0.003, 12, i)
        caja(bm, x, y, z + 0.275, 0.075, 0.07, 0.025, giro=a)
    perfil = [(0.45, z + 0.3), (0.55, z + 0.3), (0.55, z + 0.345), (0.565, z + 0.35), (0.565, z + 0.365), (0.45, z + 0.365), (0.45, z + 0.3)]
    seg = 64
    anillo = [[bm.verts.new((math.cos(2 * math.pi * i / seg) * r, math.sin(2 * math.pi * i / seg) * r, h)) for i in range(seg)]
              for r, h in perfil[:-1]]
    for a, b in zip(anillo, anillo[1:] + anillo[:1]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    torno(bm, 0, 0, [(0.31, z), (0.31, z + 0.03), (0.285, z + 0.04), (0.275, z + 0.4), (0.3, z + 0.415), (0.3, z + 0.445), (0.27, z + 0.45)], 48)
    zc, r = z + 0.45, 0.26
    # cúpula con la ranura de observación: se omiten las caras de un gajo y se cierra con un fondo oscuro y rehundido
    cols, filas = 48, 14
    rej = [[bm.verts.new((math.cos(2 * math.pi * c / cols) * math.cos(f / filas * math.pi / 2) * r,
                          math.sin(2 * math.pi * c / cols) * math.cos(f / filas * math.pi / 2) * r,
                          zc + math.sin(f / filas * math.pi / 2) * r)) for c in range(cols)] for f in range(filas)]
    cima = bm.verts.new((0, 0, zc + r))
    for c in range(cols):
        d = (c + 1) % cols
        ranura = c in (35, 36)
        for f in range(filas - 1):
            if not (ranura and 1 <= f <= 10):
                bm.faces.new((rej[f][c], rej[f][d], rej[f + 1][d], rej[f + 1][c]))
        bm.faces.new((rej[-1][c], rej[-1][d], cima))
    torno(bm, 0, 0, [(math.cos(f / 8 * 1.5) * r * 0.86, zc + math.sin(f / 8 * 1.5) * r * 0.86) for f in range(9)], 32)
    caja(bm, 0, -0.29, z, 0.13, 0.06, 0.2)  # portada
    for i in range(6):  # escalera de acceso
        caja(bm, 0, -0.75 + 0.02 * i, 0, 0.2, 0.2, 0.105 * (i + 1) / 6)


# ---------- piedra procedural (solo existe durante el horneado) ----------
def piedra(nombre, oscuro, claro, junta=None, bloque=(0.09, 0.04), rugosidad=0.85, liquen=0.0, relieve=1.0):
    mat = bpy.data.materials.new(nombre)
    mat.use_nodes = True
    nt = mat.node_tree
    L = nt.links.new

    def nodo(tipo, entradas=None, **props):
        n = nt.nodes.new("ShaderNode" + tipo)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (entradas or {}).items():
            L(v, n.inputs[k]) if isinstance(v, bpy.types.NodeSocket) else setattr(n.inputs[k], "default_value", v)
        return n

    def ruido(escala, detalle=8, vector=None):
        return nodo("TexNoise", {"Vector": vector or pos, "Scale": escala, "Detail": detalle, "Roughness": 0.62}).outputs[0]

    def op(tipo, a, b):
        return nodo("Math", {0: a, 1: b}, operation=tipo).outputs[0]

    def rango(v, a, b, c=0.0, d=1.0):
        return nodo("MapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": c, "To Max": d}).outputs[0]

    def mezcla(fac, a, b, modo="MIX"):
        n = nodo("Mix", data_type="RGBA", blend_type=modo)
        for s, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            L(v, s) if isinstance(v, bpy.types.NodeSocket) else setattr(s, "default_value", v)
        return n.outputs[2]

    tc = nodo("TexCoord")
    pos = tc.outputs["Object"]
    grande, medio, fino = ruido(4), ruido(22), ruido(140, 4)
    poros = nodo("TexVoronoi", {"Vector": pos, "Scale": 90.0}).outputs[0]
    color = mezcla(rango(op("ADD", op("MULTIPLY", grande, 0.5), op("MULTIPLY", medio, 0.5)), 0.36, 0.64), (*oscuro, 1), (*claro, 1))
    color = mezcla(rango(fino, 0.35, 0.65, 0.0, 0.35), color, (*[c * 0.55 for c in oscuro], 1))
    altura = op("ADD", op("MULTIPLY", medio, 0.7), op("MULTIPLY", fino, 0.22))
    altura = op("ADD", altura, op("MULTIPLY", rango(poros, 0.0, 0.25), 0.12))
    if junta:
        uv = nodo("UVMap", uv_map="bloques").outputs[0]
        tiembla = nodo("TexNoise", {"Vector": pos, "Scale": 25.0}).outputs[1]
        vec = nodo("VectorMath", {0: uv, 1: nodo("VectorMath", {0: tiembla, "Scale": 0.006}, operation="SCALE").outputs[0]}).outputs[0]
        lad = nodo("TexBrick", {"Vector": vec, "Color1": (0.62, 0.6, 0.58, 1), "Color2": (1.0, 1.0, 1.0, 1), "Mortar": (*junta, 1),
                                "Scale": 1.0, "Mortar Size": 0.0022, "Mortar Smooth": 0.5,
                                "Brick Width": bloque[0], "Row Height": bloque[1]})
        color = mezcla(0.75, color, lad.outputs[0], "MULTIPLY")
        altura = op("SUBTRACT", altura, op("MULTIPLY", lad.outputs[1], 0.9))
    # chorreras verticales de lluvia y suciedad cerca del suelo
    mapa = nodo("Mapping", {"Vector": pos, "Scale": (30.0, 30.0, 2.2)}).outputs[0]
    color = mezcla(rango(ruido(1.0, 5, mapa), 0.52, 0.75, 0.0, 0.45), color, (*[c * 0.4 for c in oscuro], 1))
    z = nodo("SeparateXYZ", {0: pos}).outputs[2]
    color = mezcla(op("MULTIPLY", rango(z, 0.0, 0.09, 0.6, 0.0), medio), color, (0.13, 0.09, 0.05, 1))
    if liquen:
        color = mezcla(op("MULTIPLY", rango(ruido(13), 0.56, 0.64), liquen), color, (0.36, 0.37, 0.2, 1))
    bsdf = nt.nodes["Principled BSDF"]
    L(color, bsdf.inputs["Base Color"])
    L(rango(medio, 0.3, 0.7, rugosidad - 0.12, min(1.0, rugosidad + 0.1)), bsdf.inputs["Roughness"])
    L(nodo("Bump", {"Strength": 0.7, "Distance": 0.0032 * relieve, "Height": altura}).outputs[0], bsdf.inputs["Normal"])
    return mat


def uv_bloques(bm, radial):
    """Coordenadas en metros para que las hiladas sean horizontales en cada muro (o sigan la curva si es radial)."""
    uv = bm.loops.layers.uv.new("bloques")
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            p = l.vert.co
            if abs(n.z) > 0.7:
                l[uv].uv = (p.x, p.y)
            elif radial:
                a0 = math.atan2(f.calc_center_median().y, f.calc_center_median().x)
                a = math.atan2(p.y, p.x)
                a = a0 + (a - a0 + math.pi) % (2 * math.pi) - math.pi  # sin salto en ±180°
                l[uv].uv = (a * 0.5, p.z)
            else:
                l[uv].uv = (p.y if abs(n.x) > abs(n.y) else p.x, p.z)


def crear_objeto(nombre, era, tipo, construir, mat, radial=False, bisel=0.0025):
    bm = bmesh.new()
    construir(bm)
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9 and f.calc_center_median().z < 1e-4], context="FACES")
    if bisel:  # las aristas vivas perfectas delatan el 3D: se matan todas las de más de 50°
        vivas = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle() > math.radians(50) and e.calc_length() > 0.03
                 and min(v.co.z for v in e.verts) > 1e-4]
        bmesh.ops.bevel(bm, geom=vivas, offset=bisel, segments=1, affect="EDGES", clamp_overlap=True)
        bm.normal_update()
    uv_bloques(bm, radial)
    z = min(v.co.z for v in bm.verts)
    assert abs(z) < 1e-6, f"{nombre}: la base está en z={z}, no en 0"
    malla = bpy.data.meshes.new(nombre)
    bm.to_mesh(malla)
    bm.free()
    malla.shade_smooth()
    malla.set_sharp_from_angle(angle=math.radians(38))
    malla.materials.append(mat)
    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    obj["era"], obj["tipo"] = era, tipo
    return obj


# ---------- horneado ----------
def desplegar_atlas(objs):
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers.new(name="atlas")
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin_method="FRACTION", margin=0.0012, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def hornear(objs):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.render.bake.margin = 6
    mats = {o.data.materials[0] for o in objs}
    imgs = {}
    for clave, tipo, muestras in (("color", "DIFFUSE", 8), ("ao", "AO", 48), ("normal", "NORMAL", 8), ("rugosidad", "ROUGHNESS", 4)):
        img = imgs[clave] = bpy.data.images.new("piedra_" + clave, N, N)
        if clave != "color":
            img.colorspace_settings.name = "Non-Color"
        for m in mats:
            n = m.node_tree.nodes.get("destino") or m.node_tree.nodes.new("ShaderNodeTexImage")
            n.name, n.image = "destino", img
            m.node_tree.nodes.active = n
        sc.cycles.samples = muestras
        bpy.ops.object.bake(type=tipo, pass_filter={"COLOR"} if tipo == "DIFFUSE" else set())
    # El globo no calcula sombras: la oclusión ambiental va multiplicada en el color.
    px = {k: np.empty(N * N * 4, np.float32) for k in ("color", "ao")}
    for k in px:
        imgs[k].pixels.foreach_get(px[k])
    color, ao = px["color"].reshape(-1, 4), px["ao"].reshape(-1, 4)
    color[:, :3] *= 0.4 + 0.6 * ao[:, :1]
    imgs["color"].pixels.foreach_set(color.ravel())
    for k in ("color", "normal", "rugosidad"):
        imgs[k].pack()
    return imgs


def material_final(imgs):
    mat = bpy.data.materials.new("TrimSheet_Civilizaciones_PBR")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    t = {k: nt.nodes.new("ShaderNodeTexImage") for k in ("color", "normal", "rugosidad")}
    for k, n in t.items():
        n.image = imgs[k]
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(t["color"].outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(t["normal"].outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(t["rugosidad"].outputs["Color"], bsdf.inputs["Roughness"])
    return mat


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
    granito = piedra("granito", (0.24, 0.235, 0.215), (0.52, 0.51, 0.47), liquen=0.6, relieve=1.8)
    adobe = piedra("adobe", (0.46, 0.31, 0.19), (0.72, 0.54, 0.35), (0.3, 0.22, 0.15), (0.05, 0.018), 0.92)
    marmol = piedra("marmol", (0.66, 0.6, 0.49), (0.88, 0.85, 0.77), (0.45, 0.4, 0.33), (0.16, 0.05), 0.68, relieve=0.5)
    caliza = piedra("caliza", (0.52, 0.46, 0.35), (0.8, 0.73, 0.6), (0.35, 0.3, 0.22), (0.085, 0.036), 0.85, liquen=0.25)
    objs = [
        crear_objeto("Era1_Monolito", 1, "neolitico", cromlech, granito, bisel=0),
        crear_objeto("Era2_Zigurat", 2, "monumental", zigurat, adobe),
        crear_objeto("Era3_Templo", 3, "clasico", templo, marmol),
        crear_objeto("Era4_Observatorio", 4, "astronomico", observatorio, caliza, radial=True),
    ]
    for i, o in enumerate(objs):
        o.location.x = i * 10  # separados para que la oclusión de uno no manche a otro
    desplegar_atlas(objs)
    mat = material_final(hornear(objs))
    for o in objs:
        o.location.x = 0
        o.data.uv_layers.remove(o.data.uv_layers["bloques"])
        o.data.materials[0] = mat
    # Sin Draco: three.min.js no incluye DRACOLoader y GLTFLoader rechazaría el archivo.
    bpy.ops.export_scene.gltf(filepath=SALIDA, export_format="GLB", export_yup=True, export_extras=True,
                              export_image_format="JPEG", export_image_quality=88, export_animations=False)
    print("GLB exportado en", SALIDA)
