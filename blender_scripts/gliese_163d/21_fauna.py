"""Fauna polar de Gliese 163 d: buey_lanudo, zorro_artico y ave_polar (.glb).

Ejecutar: <blender python> blender_scripts/gliese_163d/21_fauna.py
Medidas en metros. Convencion del diseno: z = eje largo (morro en +Z), y = arriba.
En Blender se mapea (x, y, z) -> (x, -z, y) y el exportador glTF deja morro en +Z.

Cuerpo: tubo de anillos elipticos de 20 lados interpolado con Catmull-Rom a 40 anillos;
patas como tubos. Union por remesh voxel, suavizado y decimado. Sin cambios en cuerpo,
esqueleto ni clips (Walk, Flap).
Buey: faldon de 64 columnas (a lo largo del cuerpo) x 8 filas (lomo, flanco, falda, flanco,
lomo) con mechones radiales en 3 escalas y borde a 0.35 m; tarjetas de fibra en el borde y
la barba; melena de cuello y flequillo con el mismo sistema de fibras; cuernos conicos.
Zorro: cola en huso, pecho y mejillas con volumen, orejas sobre la cabeza, patas mas gruesas,
tarjetas de fibra en cola y pecho.
Ave: raiz del ala en el costado del cuerpo, alas con curvatura, primarias separadas y puntas
oscuras, coberteras fuera del dorso.
COLOR_0: R = G = B = oclusion ambiental por vertice en [0.55, 1] (gris, sin tinte). Sin Draco.
Velocidad del paso (Walk): v = Lg * 4A / T (m/s): buey 0.633, zorro 0.793.
"""
import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, kdtree
from mathutils.bvhtree import BVHTree

DIR_SALIDA = "/home/user/civilizaciones-antiguas-game/assets/blender/gliese_163d"
FPS = 24


def B(x, y, z):
    """Coordenadas del diseno (x lateral, y arriba, z morro) -> Blender (Z arriba)."""
    return Vector((x, -z, y))


def bv(p):
    return B(float(p[0]), float(p[1]), float(p[2]))


def limpiar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


def nuevo_objeto(nombre, datos):
    ob = bpy.data.objects.new(nombre, datos)
    bpy.context.collection.objects.link(ob)
    return ob


def seleccionar_solo(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def limpiar_degenerados(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def tris_de(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def decimar(ob, objetivo):
    n = tris_de(ob)
    if n > objetivo:
        seleccionar_solo(ob)
        mod = ob.modifiers.new("Dec", "DECIMATE")
        mod.ratio = objetivo / n
        bpy.ops.object.modifier_apply(modifier=mod.name)
    limpiar_degenerados(ob)


def suavizar(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def catmull(puntos, n):
    """Interpolacion Catmull-Rom uniforme de tuplas numericas a n muestras."""
    m = len(puntos)
    P = [np.array(p, float) for p in puntos]
    salida = []
    for k in range(n):
        t = k / (n - 1) * (m - 1)
        i = min(int(t), m - 2)
        u = t - i
        p0 = P[max(i - 1, 0)]
        p1 = P[i]
        p2 = P[i + 1]
        p3 = P[min(i + 2, m - 1)]
        q = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
                   + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)
        salida.append(q)
    return salida


def loft(bm, anillos, seg=20):
    """anillos: (centro Vector, radio_lado, radio_vertical). Une anillos consecutivos."""
    mallas = []
    anillos = [(Vector(c), rx, ry) for c, rx, ry in anillos]
    n = len(anillos)
    for i, (c, rx, ry) in enumerate(anillos):
        a, b = anillos[max(i - 1, 0)][0], anillos[min(i + 1, n - 1)][0]
        eje = b - a
        eje = eje.normalized() if eje.length > 1e-6 else Vector((0, 0, 1))
        up = Vector((0, 0, 1)) if abs(eje.z) < 0.9 else Vector((0, 1, 0))
        lado = eje.cross(up).normalized()
        vert = eje.cross(lado).normalized()
        anillo = []
        for k in range(seg):
            t = 2.0 * math.pi * k / seg
            anillo.append(bm.verts.new(c + lado * (max(rx, 1e-4) * math.cos(t)) + vert * (max(ry, 1e-4) * math.sin(t))))
        mallas.append(anillo)
    for i in range(n - 1):
        A, Bb = mallas[i], mallas[i + 1]
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((A[k], A[j], Bb[j], Bb[k]))
    bm.faces.new(list(reversed(mallas[0])))
    bm.faces.new(mallas[-1])


def fusionar(nombre, lofts, vox, objetivo):
    """Une lofts en una malla, remalla por voxel, suaviza 2 pasadas y decima."""
    bm = bmesh.new()
    for g in lofts:
        g(bm)
    me = bpy.data.meshes.new(nombre + "_bruto")
    bm.to_mesh(me)
    bm.free()
    ob = nuevo_objeto(nombre, me)
    seleccionar_solo(ob)
    rem = ob.modifiers.new("Remalla", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = vox
    rem.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier=rem.name)
    sua = ob.modifiers.new("Suavizado", "SMOOTH")
    sua.factor = 0.5
    sua.iterations = 2
    bpy.ops.object.modifier_apply(modifier=sua.name)
    decimar(ob, objetivo)
    suavizar(ob)
    return ob


def material_plano(nombre, color, rug=0.5, doble=False):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Roughness"].default_value = rug
    if doble:
        m.use_backface_culling = False
    return m


def textura_piel(nombre, base, semilla, n=512, grad=None):
    """Piel con pelo corto: hebras finas y normal de esas hebras (cuerpo del buey).
    grad: lista (v, (r, g, b)) con el color por altura v (0 abajo); si es None, color fijo 'base'."""
    rng = np.random.default_rng(semilla)
    ruido = rng.random((n, n))
    acc = np.zeros((n, n))
    for sft in range(-3, 4):  # promedio en ambos ejes: mota isotropica, sin vetas
        acc += np.roll(ruido, sft, axis=0) + np.roll(ruido, sft, axis=1)
    acc /= 14.0
    h = (acc - acc.min()) / (acc.max() - acc.min() + 1e-9)
    datos = np.zeros((n, n, 4), np.float32)
    if grad is None:
        col = np.broadcast_to(np.array(base, float)[None, None, :], (n, n, 3))
    else:
        # la imagen se invierte al guardarla (fila 0 = v 1): la fila r del arreglo es v = (n - 1 - r) / n
        vfila = (n - 1 - np.arange(n)) / n
        pos = np.array([p for p, _ in grad], float)
        cols = np.array([c for _, c in grad], float)
        fila = np.stack([np.interp(vfila, pos, cols[:, k]) for k in range(3)], -1)
        col = np.broadcast_to(fila[:, None, :], (n, n, 3))
    datos[..., :3] = col * (0.82 + 0.18 * h[..., None])
    datos[..., 3] = 1.0
    img = bpy.data.images.new(nombre + "_color", n, n, alpha=False)
    img.pixels.foreach_set(datos[::-1].ravel())
    img.pack()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx, ny, nz = -gx * 2.5, -gy * 2.5, np.ones_like(h)
    m = np.sqrt(nx * nx + ny * ny + nz * nz)
    nor = np.zeros((n, n, 4), np.float32)
    nor[..., 0] = nx / m * 0.5 + 0.5
    nor[..., 1] = ny / m * 0.5 + 0.5
    nor[..., 2] = nz / m * 0.5 + 0.5
    nor[..., 3] = 1.0
    inorm = bpy.data.images.new(nombre + "_normal", n, n, alpha=False)
    inorm.pixels.foreach_set(nor[::-1].ravel())
    inorm.pack()
    inorm.colorspace_settings.name = "Non-Color"
    return img, inorm


def textura_fibras(nombre, semilla, grad, n=512, fibras=150, anchura=(0.0015, 0.004), fuerza=0.6, contraste=0.22,
                   oscilacion=(0.001, 0.008), variacion=0.15):
    """Color y normal de fibras VERTICALES: las hebras varian en u y son constantes en v.
    Fila de pixel = v (0 abajo). grad: lista (v, (r, g, b)) con el degradado por altura.
    oscilacion: ondulacion de cada hebra; con valores pequeños no aparecen vetas de madera."""
    rng = np.random.default_rng(semilla)
    g = np.arange(n) / n
    uu = np.broadcast_to(g[None, :], (n, n))
    vv = np.broadcast_to(g[:, None], (n, n))
    h = np.zeros((n, n))
    for _ in range(fibras):
        x0 = rng.uniform(0, 1)
        amp = rng.uniform(*oscilacion)
        fr = rng.uniform(0.5, 3.0)
        ph = rng.uniform(0, 2 * np.pi)
        w = rng.uniform(*anchura)
        dx = uu - x0 - amp * np.sin(vv * fr * 2 * np.pi + ph)
        dx = dx - np.round(dx)
        h = np.maximum(h, np.exp(-(dx / w) ** 2) * rng.uniform(0.5, 1.0))
    pos = np.array([p for p, _ in grad], float)
    cols = np.array([c for _, c in grad], float)
    base = np.stack([np.interp(vv, pos, cols[:, k]) for k in range(3)], -1)
    tinte = (1.0 - variacion + variacion * rng.random(n))[None, :, None]
    col = np.clip(base * (1.0 - contraste + contraste * h[..., None]) * tinte, 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx, ny, nz = -gx * fuerza, -gy * fuerza * 0.2, np.ones_like(h)
    m = np.sqrt(nx * nx + ny * ny + nz * nz)
    nor = np.stack([nx / m * 0.5 + 0.5, ny / m * 0.5 + 0.5, nz / m * 0.5 + 0.5, np.ones_like(h)], -1)
    datos = np.concatenate([col, np.ones((n, n, 1))], -1).astype(np.float32)
    img = bpy.data.images.new(nombre + "_color", n, n, alpha=False)
    img.pixels.foreach_set(datos.ravel())
    img.pack()
    inorm = bpy.data.images.new(nombre + "_normal", n, n, alpha=False)
    inorm.pixels.foreach_set(nor.astype(np.float32).ravel())
    inorm.pack()
    inorm.colorspace_settings.name = "Non-Color"
    return img, inorm


def textura_mechon(semilla, n=256, hebras=44):
    """Tarjeta de fibra: u cruza la tarjeta (una hebra por banda), v va de la punta (0) a la base (1).
    Alfa recortado: cada hebra cubre una fraccion de la tarjeta desde la base."""
    rng = np.random.default_rng(semilla)
    g = np.arange(n) / n
    uu = np.broadcast_to(g[None, :], (n, n))
    vv = np.broadcast_to(g[:, None], (n, n))
    idx = np.floor(uu * hebras).astype(int)
    frac = uu * hebras - idx
    largo = rng.uniform(0.35, 1.0, hebras)
    cubre = (frac > 0.18) & (frac < 0.82)
    presente = cubre & (vv >= 1.0 - largo[idx])
    base_c = np.array([0.90, 0.87, 0.80])
    punta_c = np.array([0.36, 0.32, 0.29])
    col = punta_c * (1 - vv[..., None]) + base_c * vv[..., None]
    col = col * (0.9 + 0.1 * rng.random(hebras)[idx][..., None])
    datos = np.concatenate([np.clip(col, 0, 1), presente[..., None].astype(float)], -1).astype(np.float32)
    img = bpy.data.images.new("mechon_fibra", n, n, alpha=True)
    img.pixels.foreach_set(datos.ravel())
    img.pack()
    return img


def material_fibra(nombre, img_col, img_nor, rug=0.85, fuerza_normal=0.4):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rug
    tc = nt.nodes.new("ShaderNodeTexImage")
    tc.image = img_col
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = img_nor
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = fuerza_normal
    nt.links.new(tc.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def material_tarjeta(nombre, imagen, color_base=None):
    """Tarjeta de pelo: alfa recortado, doble cara. Con color_base fija el color (sin textura)."""
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.9
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = imagen
    if color_base is None:
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*color_base, 1.0)
    nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    m.surface_render_method = "DITHERED"
    for attr, val in (("blend_method", "CLIP"), ("alpha_threshold", 0.5)):
        try:
            setattr(m, attr, val)
        except (AttributeError, TypeError):
            pass
    return m


def esqueleto(nombre, huesos):
    ad = bpy.data.armatures.new(nombre + "_arm")
    ao = nuevo_objeto(nombre + "_rig", ad)
    seleccionar_solo(ao)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = ad.edit_bones
    for n, h, t, p in huesos:
        b = eb.new(n)
        b.head = Vector(h)
        b.tail = Vector(t)
        if p:
            b.parent = eb[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ao


def pose(arm, hueso, frame, rot=None, loc=None):
    pb = arm.pose.bones[hueso]
    pb.rotation_mode = "XYZ"
    if rot is not None:
        pb.rotation_euler = (rot[0], rot[1] if len(rot) > 1 else 0.0, rot[2] if len(rot) > 2 else 0.0)
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    if loc is not None:
        pb.location = loc
        pb.keyframe_insert(data_path="location", frame=frame)


def accion_nueva(arm, nombre):
    arm.animation_data_create()
    arm.animation_data.action = None
    act = bpy.data.actions.new(nombre)
    act.use_fake_user = True
    arm.animation_data.action = act
    return act


def pegar_a_hueso(ob, arm, hueso, pos_mundo):
    ob.parent = arm
    ob.parent_type = "BONE"
    ob.parent_bone = hueso
    ob.matrix_world = Matrix.Translation(pos_mundo)


def esfera(nombre, centro, radio, mat):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=9, radius=radio, calc_uvs=False)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = nuevo_objeto(nombre, me)
    suavizar(ob)
    return ob


def triangulo(u):
    return (-1.0 + 4.0 * u) if u < 0.5 else (3.0 - 4.0 * u)


# ----- Piezas de pelo: hojas (faldon, melena) y tarjetas -----

def copiar_pesos(ob, cuerpo):
    """Copia los pesos del cuerpo por vertice mas cercano (KDTree en reposo)."""
    kd = kdtree.KDTree(len(cuerpo.data.vertices))
    for i, v in enumerate(cuerpo.data.vertices):
        kd.insert(v.co, i)
    kd.balance()
    for g in cuerpo.vertex_groups:
        if g.name not in ob.vertex_groups:
            ob.vertex_groups.new(name=g.name)
    for v in ob.data.vertices:
        _, idx, _ = kd.find(v.co)
        for gw in cuerpo.data.vertices[idx].groups:
            ob.vertex_groups[cuerpo.vertex_groups[gw.group].name].add([v.index], gw.weight, "REPLACE")


def vincular(ob, arm):
    ob.parent = arm
    m = ob.modifiers.new("Armadura", "ARMATURE")
    m.object = arm


def perfil_seccion(cuerpo_pts):
    Z = np.array([p[0] for p in cuerpo_pts])
    Y = np.array([p[1] for p in cuerpo_pts])
    A = np.array([p[2] for p in cuerpo_pts])
    Bb = np.array([p[3] for p in cuerpo_pts])
    return lambda z: (float(np.interp(z, Z, Y)), float(np.interp(z, Z, A)), float(np.interp(z, Z, Bb)))


def hoja_fibra(nombre, pts, nor, mat, cuerpo, arm, vfun=None):
    """Hoja de pelo: pts[k][i] en diseno (k = a lo largo, i = filas), normales de diseno.
    UV: u = k (a lo largo); v = vfun(k, i) o, por defecto, i (fila) normalizado.
    vfun permite v por altura (degradado del faldon) en vez de por fila."""
    K, I = len(pts), len(pts[0])
    if vfun is None:
        vfun = lambda k, i: i / (I - 1)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    V = [[bm.verts.new(bv(pts[k][i])) for i in range(I)] for k in range(K)]
    for k in range(K - 1):
        for i in range(I - 1):
            f = bm.faces.new((V[k][i], V[k][i + 1], V[k + 1][i + 1], V[k + 1][i]))
            us = [(k / (K - 1), vfun(k, i)), (k / (K - 1), vfun(k, i + 1)),
                  ((k + 1) / (K - 1), vfun(k + 1, i + 1)), ((k + 1) / (K - 1), vfun(k + 1, i))]
            for loop, q in zip(f.loops, us):
                loop[uv].uv = q
    normales = [bv(nor[k][i]).normalized() for k in range(K) for i in range(I)]
    me = bpy.data.meshes.new(nombre + "_m")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices(normales)
    ob = nuevo_objeto(nombre, me)
    copiar_pesos(ob, cuerpo)
    vincular(ob, arm)
    return ob


def tarjetas_fibra(nombre, cartas, mat, cuerpo, arm):
    """cartas: lista de (base, tangente, direccion, largo, ancho, normal), en diseno.
    La tarjeta es un cuadrilatero (base ancha, punta estrecha). La normal se copia del faldon."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    normales = []
    for base, tan, arr, largo, ancho, nrm in cartas:
        base = Vector(base)
        tan = Vector(tan).normalized()
        arr = Vector(arr).normalized()
        p0 = base - tan * ancho * 0.5
        p1 = base + tan * ancho * 0.5
        p2 = p1 + arr * largo
        p3 = p0 + arr * largo
        vs = [bm.verts.new(bv(p)) for p in (p0, p1, p2, p3)]
        f = bm.faces.new(vs)
        for loop, q in zip(f.loops, [(0, 1), (1, 1), (1, 0), (0, 0)]):
            loop[uv].uv = q
        n = bv(Vector(nrm).normalized()).normalized()
        normales += [n, n, n, n]
    me = bpy.data.meshes.new(nombre + "_m")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices(normales)
    ob = nuevo_objeto(nombre, me)
    copiar_pesos(ob, cuerpo)
    vincular(ob, arm)
    return ob


def faldon_pts(sec, z0, z1, ns, rng, H=0.35, cierre=(0.55, 0.92)):
    """Faldon del buey: ns estaciones a lo largo x 8 filas en U.
    Filas: lomo izq, flanco izq, esquina, vientre izq, vientre der, esquina, flanco, lomo der.
    El lomo nace 5 cm dentro del costado (bajo la capa de pelo crema del cuerpo), asi no hay
    borde superior recortado. Entre cierre[0] y cierre[1] el faldon se cierra hacia el cuerpo
    por delante (bajo el cuello), sin hueco abierto. Mechones radiales en 3 escalas (2-7 cm);
    borde inferior irregular (puntas) a 0.35 m."""
    zs = np.linspace(z0, z1, ns)
    r1 = rng.uniform(-1, 1, ns // 8 + 2)
    r2 = rng.uniform(-1, 1, ns // 4 + 2)
    r3 = rng.uniform(-1, 1, ns)
    pts, nor = [], []
    for k, z in enumerate(zs):
        yc, a, b = sec(z)
        d = 0.04 * r1[k // 8] + 0.02 * r2[k // 4] + 0.012 * r3[k]
        q = min(1.0, max(0.0, 0.5 + 0.3 * r1[k // 8] + 0.2 * r3[k]))
        Hk = H + 0.09 * (1.0 - q * q)
        Wb = a + 0.035
        filas = [
            (-(a - 0.05), yc + 0.02, 0.0, (-1, 0, 0)),
            (-(a + 0.012), yc - 0.45 * (yc - Hk), 0.5, (-1, -0.1, 0)),
            (-0.92 * Wb, Hk + 0.03, 0.9, (-0.7, -0.7, 0)),
            (-0.5 * Wb, Hk, 1.0, (0, -1, 0)),
            (0.5 * Wb, Hk, 1.0, (0, -1, 0)),
            (0.92 * Wb, Hk + 0.03, 0.9, (0.7, -0.7, 0)),
            (a + 0.012, yc - 0.45 * (yc - Hk), 0.5, (1, -0.1, 0)),
            (a - 0.05, yc + 0.02, 0.0, (1, 0, 0)),
        ]
        tau = float(min(1.0, max(0.0, (z - cierre[0]) / (cierre[1] - cierre[0]))))
        fp, fn = [], []
        for x, y, w, n in filas:
            sx = 1.0 if x >= 0 else -1.0
            px = x + sx * d * w * 0.8
            # cierre frontal: los puntos se recogen hacia el interior del cuerpo
            fp.append((px * (1.0 - tau), y * (1.0 - tau) + (yc - 0.03) * tau, z))
            fn.append(Vector(n).normalized())
        pts.append(fp)
        nor.append(fn)
    return pts, nor


def melena_pts(sec, z0, z1, ns, rng, caida=0.30, margen=0.04):
    """Melena: ns estaciones x 8 filas sobre la cresta; cae 'caida' m por los flancos.
    margen: cuanto se hunde la cresta bajo la superficie del cuerpo (evita que flote)."""
    zs = np.linspace(z0, z1, ns)
    r1 = rng.uniform(-1, 1, ns // 4 + 2)
    r3 = rng.uniform(-1, 1, ns)
    pts, nor = [], []
    for k, z in enumerate(zs):
        yc, a, b = sec(z)
        d = 0.04 * r1[k // 4] + 0.015 * r3[k]
        fp, fn = [], []
        for i in range(8):
            phi = math.pi * (0.12 + 0.76 * i / 7)
            s, c = math.sin(phi), math.cos(phi)
            w = i / 7.0
            x = (a - 0.01 + d * w) * c
            y = yc + (b - margen) * s
            drop = caida * (0.3 + 0.7 * (1 - s))
            fp.append((x * (1 + 0.15 * (1 - s)), y - drop * w, z))
            fn.append(Vector((c, s, 0.0)).normalized())
        pts.append(fp)
        nor.append(fn)
    return pts, nor


def tarjetas_borde_buey(pts, nor, rng, cartas):
    """Tarjetas de fibra en el borde inferior (vientre y esquinas), una capa por cara."""
    for k in range(len(pts)):
        z = pts[k][0][2]
        fila = pts[k]
        Wb = abs(fila[4][0]) / 0.5
        for x_off in (-0.25 * Wb, 0.25 * Wb):
            base = (x_off, fila[3][1] + 0.012, z)
            cartas.append((base, (0, 0, 1), (0, -1, 0.0), rng.uniform(0.05, 0.11), 0.034, nor[k][3]))
        for i in (2, 5):
            base = (fila[i][0], fila[i][1] + 0.01, z)
            cartas.append((base, (0, 0, 1), (0, -1, 0.0), rng.uniform(0.05, 0.10), 0.034, nor[k][i]))


# ----- Medidas del diseno (x, y, z) o (z, y, semiancho, semialto) segun el caso -----
BUEY_CUERPO = [  # (z, y_centro, semiancho, semialto); z negativo = grupa, z positivo = hocico
    (-1.02, 1.02, .10, .14), (-.95, 1.02, .26, .30), (-.75, 1.03, .37, .42), (-.45, 1.04, .41, .45),
    (-.1, 1.04, .43, .47), (.2, 1.10, .43, .50), (.45, 1.17, .40, .50), (.65, 1.17, .34, .44),
    (.82, 1.10, .27, .34), (.96, 1.03, .22, .26), (1.08, .97, .20, .23), (1.18, .90, .18, .20),
    (1.27, .82, .165, .17), (1.34, .74, .16, .14), (1.39, .68, .15, .12), (1.42, .64, .12, .09),
    (1.44, .62, .06, .06)]
# pezuñas: el anillo final esta a y = 0.035 con radio vertical 0.035 -> apoyo plano en y = 0
BUEY_PATA_DEL = [(.95, .48, .15, .20), (.75, .50, .12, .16), (.55, .50, .085, .10), (.42, .50, .075, .085),
                 (.28, .50, .055, .06), (.14, .50, .055, .065), (.08, .52, .07, .085), (.035, .54, .08, .035)]
BUEY_PATA_TRA = [(.95, -.68, .17, .26), (.75, -.66, .14, .20), (.58, -.74, .09, .12), (.46, -.82, .07, .085),
                 (.30, -.78, .055, .06), (.14, -.74, .055, .065), (.08, -.72, .07, .085), (.035, -.70, .08, .035)]
BUEY_CUERNO = [(.09, 1.12, 1.16), (.19, 1.10, 1.15), (.27, 1.00, 1.18), (.31, .90, 1.25), (.35, .90, 1.34), (.38, .99, 1.42)]
# orejas pequeñas, laterales, a media altura de la cabeza
BUEY_OREJA = [(.17, .95, 1.10, .035), (.20, .96, 1.10, .028), (.23, .95, 1.09, .014)]

# Zorro: cuerpo 5 cm mas bajo (compacto); hocico alargado que acaba en la nariz.
ZORRO_CUERPO = [
    (-.24, .31, .03, .035), (-.22, .31, .075, .08), (-.12, .315, .09, .095), (0, .31, .085, .09),
    (.12, .315, .09, .10), (.20, .34, .095, .105), (.27, .38, .08, .085), (.33, .43, .07, .07),
    (.39, .46, .075, .07), (.44, .45, .06, .05), (.49, .44, .042, .04), (.54, .43, .030, .03),
    (.58, .425, .024, .024), (.61, .42, .018, .018)]
# Patas largas y finas, todas blancas (lamina definitiva): pata del (y, z, rx, ry); ultimo anillo en y = 0.
ZORRO_PATA_DEL = [(.34, .16, .054, .072), (.25, .15, .036, .046), (.17, .155, .026, .031), (.08, .155, .020, .023),
                  (.03, .16, .024, .030), (0, .175, .028, .042)]
ZORRO_PATA_TRA = [(.36, -.16, .072, .102), (.27, -.14, .054, .072), (.19, -.20, .026, .036), (.14, -.23, .022, .026),
                  (.06, -.21, .019, .022), (.025, -.20, .024, .030), (0, -.185, .028, .042)]
# Cola muy larga y tupida que cuelga hacia atras y abajo: raiz gruesa en la grupa.
ZORRO_COLA = [(-.20, .33, .085), (-.30, .32, .105), (-.42, .31, .11), (-.55, .30, .11), (-.66, .28, .10),
              (-.77, .26, .085), (-.86, .245, .06), (-.93, .235, .035)]
# Orejas triangulares erguidas y grandes; base hundida 1.5 cm en el craneo; (x, y, z, radio lateral, grosor).
ZORRO_OREJA = [(.035, .50, .36, .040, .014), (.045, .56, .35, .030, .011), (.050, .625, .34, .008, .005)]


def cuadrupedo(nombre, cfg):
    limpiar_escena()
    # Cuerpo: anillos (centro, semiancho X, semialto Y) con Catmull-Rom a 40
    cuerpo_pts = catmull([(z, y, a, b) for z, y, a, b in cfg["cuerpo"]], 40)
    anillos_cuerpo = [(B(0, p[1], p[0]), p[2], p[3]) for p in cuerpo_pts]
    lofts = [lambda bm: loft(bm, anillos_cuerpo, 20)]
    if cfg.get("cola"):
        cola_pts = catmull([(z, y, r, r) for z, y, r in cfg["cola"]], 12)
        anillos_cola = [(B(0, p[1], p[0]), p[2], p[3]) for p in cola_pts]
        lofts.append(lambda bm: loft(bm, anillos_cola, 12))
    # patas: (y, z, rx, rz) con centro en x = +-xp
    for lado, sg in (("i", -1), ("d", 1)):
        for nom, datos, xp in (("del", cfg["pata_del"], cfg["xp_del"]), ("tra", cfg["pata_tra"], cfg["xp_tra"])):
            anillos = catmull([(y, z, rx, rz) for y, z, rx, rz in datos], 16)
            an = [(B(sg * xp, p[0], p[1]), p[2], p[3]) for p in anillos]
            lofts.append((lambda bm, an=an: loft(bm, an, 12)))
    cuerpo = fusionar(nombre + "_cuerpo", lofts, cfg["vox"], cfg["tris_cuerpo"])
    cuerpo.name = nombre + "_cuerpo"

    lg = cfg["lg"]
    huesos = [
        ("raiz", (0, 0, 0), (0, 0, 0.2), None),
        ("espina", B(0, 1.05, -0.6), B(0, 1.05, 0.4), "raiz"),
        ("cuello", B(0, 1.02, 0.9), B(0, 0.86, 1.30), "espina"),
        ("cabeza", B(0, 0.88, 1.30), B(0, 0.70, 1.50), "cuello"),
    ]
    zl = {"del": cfg["z_del"], "tra": cfg["z_tra"]}
    for nom in ("del", "tra"):
        for lado, sg in (("i", -1), ("d", 1)):
            xp = cfg["xp_" + nom]
            hx = sg * xp
            huesos.append((f"{nom}_{lado}_a", B(hx, lg, zl[nom]), B(hx, lg * 0.5, zl[nom]), "raiz"))
            huesos.append((f"{nom}_{lado}_b", B(hx, lg * 0.5, zl[nom]), B(hx, 0.10, zl[nom]), f"{nom}_{lado}_a"))
            huesos.append((f"{nom}_{lado}_p", B(hx, 0.10, zl[nom]), B(hx, 0.0, zl[nom] - 0.1), f"{nom}_{lado}_b"))
    arm = esqueleto(nombre, huesos)

    # piel del cuerpo: UN solo material. El degradado por altura va en la textura (pezuñas oscuras
    # abajo, color de piel desde 0.15 m): sin cambiar de material por cara, asi no hay dientes de sierra.
    base_piel = cfg["piel"]
    neg = (0.10, 0.08, 0.07)
    alto = cfg["alto_ref"]
    if cfg.get("fibra"):
        grad_piel = [(0.0, base_piel), (1.0, base_piel)]  # zorro blanco: patas y todo el cuerpo blancos
    elif cfg.get("escarcha"):
        # buey pardo (#4A3A2E) con el lomo escarchado y pezuñas oscuras
        escarcha = (0.86, 0.90, 0.92)
        grad_piel = [(0.0, neg), (0.07 / alto, neg), (0.25 / alto, base_piel), (1.30 / alto, base_piel),
                     (1.50 / alto, escarcha), (1.0, escarcha)]
    else:
        grad_piel = [(0.0, neg), (0.07 / alto, neg), (0.15 / alto, base_piel), (1.0, base_piel)]
    if cfg.get("fibra"):
        # blanco calido uniforme con fibras finas; oscilacion minima para no formar vetas de madera
        img_c, img_n = textura_fibras(nombre + "_piel", cfg["semilla"] + 1, grad_piel,
                                      fibras=420, anchura=(0.0006, 0.0015), fuerza=0.12, contraste=0.04,
                                      oscilacion=(0.0002, 0.0010), variacion=0.02)
        mat_piel = material_fibra(nombre + "_piel", img_c, img_n, 0.85, fuerza_normal=0.05)
    else:
        img_piel, img_nor = textura_piel(nombre, base_piel, cfg["semilla"] + 1, grad=grad_piel)
        mat_piel = bpy.data.materials.new(nombre + "_piel")
        mat_piel.use_nodes = True
        nt0 = mat_piel.node_tree
        b0 = nt0.nodes["Principled BSDF"]
        b0.inputs["Roughness"].default_value = 0.8
        tpiel = nt0.nodes.new("ShaderNodeTexImage")
        tpiel.image = img_piel
        tnor = nt0.nodes.new("ShaderNodeTexImage")
        tnor.image = img_nor
        nmap = nt0.nodes.new("ShaderNodeNormalMap")
        nt0.links.new(tpiel.outputs["Color"], b0.inputs["Base Color"])
        nt0.links.new(tnor.outputs["Color"], nmap.inputs["Color"])
        nt0.links.new(nmap.outputs["Normal"], b0.inputs["Normal"])
    cuerpo.data.materials.clear()
    cuerpo.data.materials.append(mat_piel)
    me_c = cuerpo.data
    capa_uv = me_c.uv_layers.new(name="UVMap")
    # v = altura (Blender z) normalizada: la textura de color es un degradado en v
    if cfg.get("uv_cilindrica"):
        # proyeccion cilindrica alrededor del eje del cuerpo: las fibras recorren la longitud y no
        # se estiran en los flancos; la costura queda bajo el vientre
        centro_de = perfil_seccion(cuerpo_pts)
        for loop in me_c.loops:
            co = me_c.vertices[loop.vertex_index].co
            yc_loc = centro_de(-co.y)[0]
            ang = math.atan2(-co.x, -(co.z - yc_loc))
            capa_uv.data[loop.index].uv = ((ang / (2 * math.pi)) % 1.0, min(1.0, co.z / alto))
    else:
        for loop in me_c.loops:
            co = me_c.vertices[loop.vertex_index].co
            capa_uv.data[loop.index].uv = (co.x * 1.2 + 0.5, min(1.0, co.z / alto))
    seleccionar_solo(cuerpo)
    cuerpo.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    seleccionar_solo(cuerpo)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    suavizar(cuerpo)

    objetos = [cuerpo, arm]
    rng = np.random.default_rng(cfg["semilla"] + 100)
    sec = perfil_seccion(cuerpo_pts)

    if cfg.get("faldon"):
        # faldon: 64 columnas a lo largo x 8 filas; borde a 0.35 m con puntas.
        # v de la textura = altura (1 en el lomo, 0 en el borde): mitad superior crema, abajo pardo.
        img_c, img_n = textura_fibras(nombre + "_faldon", cfg["semilla"] + 7,
                                      [(0.0, (0.18, 0.14, 0.11)), (0.5, (0.29, 0.227, 0.18)), (1.0, (0.36, 0.29, 0.23))],
                                      fibras=170, anchura=(0.0018, 0.0045), contraste=0.16)
        mat_fal = material_fibra(nombre + "_faldon", img_c, img_n, 0.9)
        pts, nor = faldon_pts(sec, -0.92, 0.92, 64, rng)
        alto = lambda k, i: float(min(1.0, max(0.0, (pts[k][i][1] - 0.35) / (1.04 - 0.35))))
        fal = hoja_fibra(nombre + "_faldon", pts, nor, mat_fal, cuerpo, arm, vfun=alto)
        objetos.append(fal)
        cartas = []
        tarjetas_borde_buey(pts, nor, rng, cartas)
        mat_tar = material_tarjeta(nombre + "_faldon_pelo", textura_mechon(cfg["semilla"] + 9))
        objetos.append(tarjetas_fibra(nombre + "_faldon_pelo", cartas, mat_tar, cuerpo, arm))

    if cfg.get("melena"):
        # melena solo de cuello y frente (sin placa sobre la cruz): cresta pegada al cuerpo
        z0, z1, caida, margen = cfg.get("melena_cfg", (0.80, 1.30, 0.22, 0.03))
        pts, nor = melena_pts(sec, z0, z1, 16, rng, caida=caida, margen=margen)
        # sin faldon, la melena del zorro lleva color liso: la textura de fibras dibujaria vetas
        if cfg.get("faldon"):
            objetos.append(hoja_fibra(nombre + "_melena", pts, nor, mat_fal, cuerpo, arm))
        else:
            altura = lambda k, i: float(min(1.0, max(0.0, pts[k][i][1] / cfg["alto_ref"])))
            objetos.append(hoja_fibra(nombre + "_melena", pts, nor, mat_piel, cuerpo, arm, vfun=altura))

    if cfg.get("barba"):
        # barba: 3 filas de 6 tarjetas bajo la mandibula, dos capas
        cartas = []
        for zb in (1.26, 1.33, 1.40):
            yc, a, b = sec(zb)
            yb = yc - b * 0.9
            for x in np.linspace(-0.085, 0.085, 6):
                for dz in (0.0, 0.012):
                    cartas.append(((x, yb, zb + dz), (1, 0, 0), (0, -1, 0.2), rng.uniform(0.11, 0.15), 0.03,
                                   (0, -1, 0.4)))
        objetos.append(tarjetas_fibra(nombre + "_barba", cartas, mat_tar, cuerpo, arm))

    if cfg.get("flequillo"):
        cartas = []
        for zf in (1.10, 1.18):
            yc, a, b = sec(zf)
            yt = yc + b * 0.92
            for x in np.linspace(-0.12, 0.12, 8):
                cartas.append(((x, yt, zf), (1, 0, 0), (0, -1, 0.5), rng.uniform(0.09, 0.12), 0.03, (0, 0.7, 0.6)))
        objetos.append(tarjetas_fibra(nombre + "_flequillo", cartas, mat_tar, cuerpo, arm))

    if cfg.get("pelo_cola"):
        # cola tupida: tarjetas sobre el huso (cuatro lados), punta hacia atras
        cola_pts = catmull([(z, y, r, r) for z, y, r in cfg["cola"]], 12)
        cartas = []
        for j in range(0, len(cola_pts), 2):
            z, y, r, _ = cola_pts[j]
            for th in (0.0, math.pi / 2, math.pi, 3 * math.pi / 2):
                d = Vector((math.cos(th), math.sin(th), 0.0))
                base = Vector((d.x * r * 0.9, y + d.y * r * 0.9, z))
                arr = d * 0.2 + Vector((0, 0, -1)) * 0.8
                cartas.append((base, (0, 0, 1), arr, 0.06, 0.045, d))
        mat_tar_z = material_tarjeta(nombre + "_pelo", textura_mechon(cfg["semilla"] + 9))
        objetos.append(tarjetas_fibra(nombre + "_pelo_cola", cartas, mat_tar_z, cuerpo, arm))

    if cfg.get("pelo_pecho"):
        # pelo de pecho y garganta: tarjetas que caen del vientre y del cuello, dos capas
        mat_pecho = material_tarjeta(nombre + "_pecho", textura_mechon(cfg["semilla"] + 9), color_base=cfg["piel"])
        cartas = []
        for zp in cfg["pelo_pecho"]:
            yc, a, b = sec(zp)
            yb = yc - b * 0.9
            for x in np.linspace(-0.07, 0.07, 6):
                for dz in (0.0, 0.015):
                    cartas.append(((x, yb, zp + dz), (1, 0, 0), (0, -1, 0.3), rng.uniform(0.07, 0.10), 0.03, (0, -1, 0.4)))
        objetos.append(tarjetas_fibra(nombre + "_pecho_pelo", cartas, mat_pecho, cuerpo, arm))

    if cfg.get("cuernos"):
        mat_cuerno = material_plano(nombre + "_cuerno", (0.90, 0.86, 0.74), 0.45)
        mat_punta = material_plano(nombre + "_punta", (0.05, 0.04, 0.04), 0.5)
        ruta = catmull(BUEY_CUERNO, 14)
        for sx in (-1, 1):
            radios = [0.062 * (1 - t / 13) + 0.012 * (t / 13) for t in range(14)]
            anillos = [(B(sx * p[0], p[1], p[2]), r, r) for p, r in zip(ruta, radios)]
            for tramo, mat_t, nom in ((anillos[:10], mat_cuerno, "hueso"), (anillos[9:], mat_punta, "punta")):
                bmc = bmesh.new()
                loft(bmc, tramo, 10)
                mc = bpy.data.meshes.new(f"{nombre}_cuerno_{nom}_m")
                bmc.to_mesh(mc)
                bmc.free()
                mc.materials.append(mat_t)
                ob = nuevo_objeto(f"{nombre}_cuerno{'I' if sx < 0 else 'D'}_{nom}", mc)
                suavizar(ob)
                pegar_a_hueso(ob, arm, "cabeza", Vector((0, 0, 0)))
                objetos.append(ob)

    mat_ojo = bpy.data.materials.new(nombre + "_ojo")
    mat_ojo.use_nodes = True
    mat_ojo.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*cfg.get("ojo_color", (0.01, 0.01, 0.012)), 1)
    mat_ojo.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.08
    mat_neg = material_plano(nombre + "_trufa", (0.02, 0.02, 0.022), 0.3)
    for sx in (-1, 1):
        o = esfera(f"{nombre}_ojo{sx}", (0, 0, 0), cfg["ojo_r"], mat_ojo)
        pegar_a_hueso(o, arm, "cabeza", B(sx * cfg["ojo_x"], cfg["ojo_y"], cfg["ojo_z"]))
        objetos.append(o)
    nariz = esfera(nombre + "_trufa", (0, 0, 0), cfg["nariz_r"], mat_neg)
    pegar_a_hueso(nariz, arm, "cabeza", B(0, cfg["nariz_y"], cfg["nariz_z"]))
    objetos.append(nariz)
    if cfg.get("orejas"):
        # fila: (x, y, z, radio lateral[, radio de grosor]); la cara medial (interior) va en rosado oscuro
        mat_or = material_plano(nombre + "_oreja", cfg["piel"], 0.8)
        mat_int = material_plano(nombre + "_oreja_int", cfg.get("oreja_int_color", (0.52, 0.30, 0.31)), 0.7)
        for sx in (-1, 1):
            an = []
            for fila in cfg["orejas"]:
                x, y, z, rx = fila[:4]
                ry = fila[4] if len(fila) > 4 else rx * 0.8
                an.append((B(sx * x, y, z), rx, ry))
            bmo = bmesh.new()
            loft(bmo, an, 12)
            mo = bpy.data.meshes.new(nombre + "_oreja_m")
            bmo.to_mesh(mo)
            bmo.free()
            mo.materials.append(mat_or)
            mo.materials.append(mat_int)
            mo.update()
            for p in mo.polygons:
                p.material_index = 1 if (cfg.get("oreja_int") and p.normal.x * sx < -0.4) else 0
            ob = nuevo_objeto(f"{nombre}_oreja{sx}", mo)
            suavizar(ob)
            pegar_a_hueso(ob, arm, "cabeza", Vector((0, 0, 0)))
            objetos.append(ob)

    # Clips
    N = int(round(cfg["T"] * FPS))
    accion_nueva(arm, "Walk")
    A = cfg["A"]
    fases = {"del_i": 0.25, "del_d": 0.75, "tra_i": 0.0, "tra_d": 0.5}
    for f in range(1, N + 2):
        u = ((f - 1) / N) % 1.0
        pose(arm, "raiz", f, loc=(0, 0, lg * (1 - math.cos(A)) * 0.5))
        pose(arm, "espina", f, rot=(0.03 * math.sin(4 * math.pi * u), 0, 0))
        pose(arm, "cabeza", f, rot=(0.02 * math.sin(4 * math.pi * u), 0, 0))
        for nom, ph in fases.items():
            up = (u + ph) % 1.0
            th = A * triangulo(up)
            sw = math.sin(math.pi * (up - 0.5) * 2.0) if up >= 0.5 else 0.0
            flex = -0.35 * sw
            pose(arm, nom[:3] + "_" + nom[-1] + "_a", f, rot=(th, 0, 0))
            pose(arm, nom[:3] + "_" + nom[-1] + "_b", f, rot=(flex, 0, 0))
            pose(arm, nom[:3] + "_" + nom[-1] + "_p", f, rot=(-(th + flex), 0, 0))
    act_walk = arm.animation_data.action
    if cfg.get("grazing"):
        accion_nueva(arm, "Graze")
        NG = 48
        for f in range(1, NG + 2):
            u = ((f - 1) / NG) % 1.0
            pose(arm, "cuello", f, rot=(0.45 + 0.05 * math.sin(4 * math.pi * u), 0, 0))
            pose(arm, "cabeza", f, rot=(0.35 + 0.05 * math.sin(4 * math.pi * u + 0.5), 0, 0))
        arm.animation_data.action = act_walk
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = N + 1
    v_paso = lg * 4.0 * A / cfg["T"]
    return objetos, v_paso


CFG_BUEY = dict(
    cuerpo=BUEY_CUERPO, cola=None, pata_del=BUEY_PATA_DEL, pata_tra=BUEY_PATA_TRA,
    xp_del=0.22, xp_tra=0.24, z_del=0.50, z_tra=-0.74,
    lg=0.95, A=0.25, T=1.5, vox=0.018, tris_cuerpo=3000, alto_ref=1.8,
    piel=(0.29, 0.227, 0.18), escarcha=True, semilla=11,
    cuernos=True, grazing=True, orejas=BUEY_OREJA, faldon=True, melena=True, barba=True,
    flequillo=True, fibra=False,
    ojo_x=0.15, ojo_y=0.93, ojo_z=1.24, ojo_r=0.022, nariz_y=0.63, nariz_z=1.42, nariz_r=0.05,
)
CFG_ZORRO = dict(
    cuerpo=ZORRO_CUERPO, cola=ZORRO_COLA, pata_del=ZORRO_PATA_DEL, pata_tra=ZORRO_PATA_TRA,
    xp_del=0.05, xp_tra=0.055, z_del=0.16, z_tra=-0.16,
    lg=0.34, A=0.35, T=0.6, vox=0.015, tris_cuerpo=2600, alto_ref=0.75,
    piel=(0.95, 0.93, 0.89), semilla=23, fibra=True, uv_cilindrica=True, pelo_cola=False,
    pelo_pecho=(0.10, 0.18, 0.26, 0.34, 0.42, 0.50),
    cuernos=False, grazing=False, orejas=ZORRO_OREJA, oreja_int=True, oreja_int_color=(0.22, 0.22, 0.24), ojo_color=(0.85, 0.55, 0.12), faldon=False,
    melena=True, melena_cfg=(0.18, 0.44, 0.07, -0.02),  # margen negativo: 1.2 cm fuera del cuerpo, sin z-fighting
    ojo_x=0.05, ojo_y=0.46, ojo_z=0.42, ojo_r=0.011,
    # nariz: esfera incrustada a la mitad en la punta del hocico (z = 0.60)
    nariz_y=0.42, nariz_z=0.60, nariz_r=0.013,
)


# ----- Ave polar: criatura voladora blanca-azulada (lamina definitiva): (z, y, semiancho, semialto) -----
# Morro en +z. Longitud total 1.6 m (cola z = -0.72 .. pico z = 0.90); envergadura 2.8 m.
AVE_CUERPO = [  # criatura de la lamina: pecho ancho, cabeza grande y alta, cuello marcado, cola larga
    (-0.62, 0.98, .05, .05), (-0.50, 1.00, .10, .09), (-0.30, 1.04, .17, .16), (-0.10, 1.09, .22, .20),
    (0.08, 1.14, .23, .21), (0.24, 1.18, .20, .19), (0.36, 1.23, .17, .17), (0.46, 1.30, .17, .16),
    (0.56, 1.36, .19, .18), (0.66, 1.40, .18, .17), (0.74, 1.38, .14, .13), (0.80, 1.33, .10, .10)]
# pico de rapaz: corto y muy curvado hacia abajo (la lamina no tiene pico de paloma)
AVE_PICO = [(.78, 1.34, .07, .06), (.86, 1.31, .06, .05), (.92, 1.25, .04, .035), (.96, 1.17, .014, .012)]
AVE_RAIZ = 0.12   # raiz del ala: hundida dentro del costado (sin hueco)
AVE_ENV = 1.40    # semienvergadura: envergadura 2.8 m
AVE_NS, AVE_NC = 12, 5  # celdas del ala: 12 a lo largo, 5 en la cuerda


def ala_punto(sg, t, s):
    """Punto de diseno del ala. t: 0 raiz .. 1 punta; s: 0 borde de ataque .. 1 borde de fuga."""
    x = sg * (AVE_RAIZ + (AVE_ENV - AVE_RAIZ) * t)
    zle = 0.24 - 0.24 * t ** 1.1
    zte = zle - (0.62 - 0.42 * t ** 0.9)   # cuerda: 0.62 en la raiz, 0.20 en la punta
    z = zle + (zte - zle) * s
    y = 1.14 + 0.12 * t ** 1.3 + 0.04 * (1.0 - s) * (1.0 - 0.4 * t)   # diedro y curvatura
    y += 0.10 * max(0.0, t - 0.4) ** 2 * (1.0 + 0.5 * (1.0 - s))      # mano curvada hacia arriba
    return Vector((x, y, z))


def textura_pluma(semilla):
    """Tarjeta de pluma con alfa: silueta de pluma (ancha en la punta, raquis central).
    Color blanco marfil con sombra leve hacia el raquis; sin patron de barbas."""
    n = 256
    rng = np.random.default_rng(semilla)
    yy, xx = np.mgrid[0:n, 0:n] / n
    ancho = 0.46 * np.clip(1.0 - yy, 0, 1) ** 0.6
    alfa = ((np.abs(xx - 0.5) < ancho)).astype(np.float32)
    alfa = np.maximum(alfa, ((np.abs(xx - 0.5) < 0.008) & (yy < 0.98)).astype(np.float32))
    sombra = 0.94 + 0.06 * np.clip(np.abs(xx - 0.5) / 0.46, 0, 1)
    ruido = 0.99 + 0.01 * rng.random((n, n))
    datos = np.zeros((n, n, 4), np.float32)
    datos[..., :3] = (sombra * ruido)[..., None] * np.array([0.97, 0.97, 0.95])
    datos[..., 3] = np.clip(alfa, 0, 1)
    img = bpy.data.images.new("pluma_textura", n, n, alpha=True)
    img.pixels.foreach_set(datos[::-1].ravel())
    img.pack()
    return img


def textura_fleco(semilla):
    """Fleco de plumas con alfa: una tarjeta por ala. u recorre el borde de fuga (9 plumas por ala);
    v = 0 en la raiz (dentro de la membrana), 1 en la punta. Puntas redondeadas separadas por ranuras."""
    n = 256
    rng = np.random.default_rng(semilla)
    yy, xx = np.mgrid[0:n, 0:n] / n
    v = 1.0 - yy  # fila 0 de datos = fila superior de la imagen (ver textura_pluma)
    f = (xx * 9.0) % 1.0
    punta = 0.62 + 0.38 * (1.0 - np.abs(2.0 * f - 1.0)) ** 0.5
    alfa = ((v < 0.45) | (v < punta)).astype(np.float32)
    sombra = 0.93 + 0.07 * v
    ruido = 0.99 + 0.01 * rng.random((n, n))
    datos = np.zeros((n, n, 4), np.float32)
    datos[..., :3] = (sombra * ruido)[..., None] * np.array([0.97, 0.97, 0.95])
    datos[..., 3] = alfa
    img = bpy.data.images.new("fleco_textura", n, n, alpha=True)
    img.pixels.foreach_set(datos[::-1].ravel())
    img.pack()
    return img


def cola_ave(mat):
    """Abanico de cola: tarjeta plana de 6 x 6 celdas que se abre y cae hacia atras. Va rigida al torso."""
    base = B(0, 1.05, -0.45)
    NX, NZ = 6, 6
    bm = bmesh.new()
    V = {}
    for j in range(NZ + 1):
        t = j / NZ
        hw = 0.05 + 0.26 * t ** 0.8              # semiancho: se abre hacia la punta
        yy = 1.05 - 0.14 * t ** 1.5              # la punta cae
        zz = -0.45 - 0.62 * t
        for i in range(NX + 1):
            x = -hw + 2 * hw * i / NX
            V[(i, j)] = bm.verts.new(B(x, yy, zz) - base)
    for j in range(NZ):
        for i in range(NX):
            bm.faces.new((V[(i, j)], V[(i + 1, j)], V[(i + 1, j + 1)], V[(i, j + 1)]))
    me = bpy.data.meshes.new("ave_polar_cola")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return nuevo_objeto("ave_polar_cola", me)


def ave_polar():
    limpiar_escena()
    cuerpo_pts = catmull(AVE_CUERPO, 26)
    anillos = [(B(0, p[1], p[0]), p[2], p[3]) for p in cuerpo_pts]
    lofts = [lambda bm: loft(bm, anillos, 14)]
    for sg in (-1, 1):  # patas recogidas con garras de tres dedos
        pata = [(B(sg * .12, 1.00, 0.02), .035, .035), (B(sg * .12, .90, .03), .024, .024),
                (B(sg * .12, .82, .05), .016, .016)]
        lofts.append(lambda bm, t=pata: loft(bm, t, 8))
        for dx in (-0.02, 0.0, 0.02):
            garra = [(B(sg * .12 + dx, .82, .05), .012, .012), (B(sg * .12 + dx * 1.5, .78, .10), .003, .003)]
            lofts.append(lambda bm, t=garra: loft(bm, t, 6))
    cuerpo = fusionar("ave_polar_cuerpo", lofts, 0.012, 1500)   # presupuesto de la fauna: ave < 3000 tris en total
    cuerpo.name = "ave_polar_cuerpo"
    # pico ganchudo: tramo de la cabeza suavizado con Catmull-Rom
    pico_an = [(B(0, p[1], p[0]), p[2], p[3]) for p in catmull(AVE_PICO, 6)]
    bm = bmesh.new()
    loft(bm, pico_an, 6)
    pico_me = bpy.data.meshes.new("ave_pico")
    bm.to_mesh(pico_me)
    bm.free()
    pico = nuevo_objeto("ave_pico", pico_me)
    suavizar(pico)

    huesos = [
        ("raiz", (0, 0, 0), (0, 0, 0.2), None),
        ("torso", B(0, 1.10, 0.1), B(0, 1.10, -0.4), "raiz"),
        ("cuello", B(0, 1.22, 0.4), B(0, 1.38, 0.6), "torso"),
        ("cabeza", B(0, 1.30, 0.6), B(0, 1.42, 0.85), "cuello"),
    ]
    # brazo, antebrazo y mano: mismos nombres y cadena; longitud ajustada a la envergadura nueva
    for sg, nom in ((1, "d"), (-1, "i")):
        huesos += [
            (f"brazo_{nom}", B(sg * 0.12, 1.12, 0.0), B(sg * 0.55, 1.18, 0.0), "torso"),
            (f"antebrazo_{nom}", B(sg * 0.55, 1.18, 0.0), B(sg * 1.00, 1.28, 0.0), f"brazo_{nom}"),
            (f"mano_{nom}", B(sg * 1.00, 1.28, 0.0), B(sg * AVE_ENV, 1.36, 0.0), f"antebrazo_{nom}"),
        ]
    arm = esqueleto("ave_polar", huesos)
    seleccionar_solo(cuerpo)
    cuerpo.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    seleccionar_solo(cuerpo)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)

    # ala: una sola superficie por lado, 12 x 5 celdas, raiz hundida en el costado
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.verify()
    ver = {}
    for sg, nom in ((1, "d"), (-1, "i")):
        for i in range(AVE_NS + 1):
            for j in range(AVE_NC + 1):
                ver[(nom, i, j)] = bm.verts.new(B(*ala_punto(sg, i / AVE_NS, j / AVE_NC)))
        for i in range(AVE_NS):
            for j in range(AVE_NC):
                f = bm.faces.new((ver[(nom, i, j)], ver[(nom, i, j + 1)],
                                  ver[(nom, i + 1, j + 1)], ver[(nom, i + 1, j)]))
                uvs = [(i / AVE_NS, j / AVE_NC), (i / AVE_NS, (j + 1) / AVE_NC),
                       ((i + 1) / AVE_NS, (j + 1) / AVE_NC), ((i + 1) / AVE_NS, j / AVE_NC)]
                for loop, uvv in zip(f.loops, uvs):
                    loop[uvl].uv = uvv
    me = bpy.data.meshes.new("ave_polar_alas")
    bm.to_mesh(me)
    bm.free()
    alas = nuevo_objeto("ave_polar_alas", me)
    for nom in ("d", "i"):
        for hueso in (f"brazo_{nom}", f"antebrazo_{nom}", f"mano_{nom}"):
            alas.vertex_groups.new(name=hueso)
    t1 = (0.55 - AVE_RAIZ) / (AVE_ENV - AVE_RAIZ)   # limite brazo / antebrazo
    t2 = (1.00 - AVE_RAIZ) / (AVE_ENV - AVE_RAIZ)   # limite antebrazo / mano
    for v in me.vertices:
        t = min(1.0, max(0.0, (abs(v.co.x) - AVE_RAIZ) / (AVE_ENV - AVE_RAIZ)))
        wb = min(1.0, max(0.0, (t1 + 0.08 - t) / 0.16))
        wm = min(1.0, max(0.0, (t - (t2 - 0.08)) / 0.16))
        wa = 1.0 - wb - wm
        nom = "d" if v.co.x > 0 else "i"
        for hueso, w in ((f"brazo_{nom}", wb), (f"antebrazo_{nom}", wa), (f"mano_{nom}", wm)):
            if w > 1e-4:
                alas.vertex_groups[hueso].add([v.index], w, "REPLACE")

    # cinco dedos marcados: cuatro varillas desde la muñeca hasta el borde de ataque (rigidas, a la mano)
    dedos = []
    for sg, nom in ((1, "d"), (-1, "i")):
        muneca = ala_punto(sg, 0.45, 0.0)
        for t_fin in (0.56, 0.68, 0.80, 0.91, 1.0):
            fin = ala_punto(sg, t_fin, 0.0) + Vector((0, 0.02, 0))
            medio = (muneca + fin) * 0.5 + Vector((0, 0.03, 0))
            bmd = bmesh.new()
            loft(bmd, [(B(*muneca), .022, .022), (B(*medio), .016, .016), (B(*fin), .007, .007)], 6)
            mdd = bpy.data.meshes.new(f"ave_dedo_{nom}_m")
            bmd.to_mesh(mdd)
            bmd.free()
            mdd.materials.append(material_plano("ave_dedo", (0.55, 0.55, 0.58), 0.5))
            od = nuevo_objeto(f"ave_dedo_{nom}_{t_fin}", mdd)
            suavizar(od)
            pegar_a_hueso(od, arm, f"mano_{nom}", Vector((0, 0, 0)))
            dedos.append(od)

    # fleco de plumas: una tarjeta continua por ala en el borde de fuga (alfa con puntas redondeadas);
    # puntas gris azulado en la mitad exterior. Sin tiras sueltas.
    tex_fleco = textura_fleco(7)
    mat_fleco = material_tarjeta("fleco_blanco", tex_fleco)
    mat_fleco_punta = material_tarjeta("fleco_punta", tex_fleco, color_base=(0.50, 0.59, 0.69))
    bmf = bmesh.new()
    uvf = bmf.loops.layers.uv.verify()
    NF = 36
    for sg in (1, -1):
        cols = []
        for i in range(NF + 1):
            t = i / NF
            hacia_atras = Vector((sg * 0.05, -0.15, -1.0)).normalized()
            pin = ala_punto(sg, t, 0.97)
            pout = ala_punto(sg, t, 1.0) + hacia_atras * (0.08 + 0.24 * t ** 1.2)
            cols.append((bmf.verts.new(B(*pin)), bmf.verts.new(B(*pout)), t))
        for i in range(NF):
            a, b = cols[i], cols[i + 1]
            f = bmf.faces.new((a[0], a[1], b[1], b[0]))
            f.material_index = 1 if (i + 0.5) / NF > 0.78 else 0
            for loop, uvv in zip(f.loops, [(a[2], 0.0), (a[2], 1.0), (b[2], 1.0), (b[2], 0.0)]):
                loop[uvf].uv = uvv
    me_f = bpy.data.meshes.new("ave_polar_fleco_m")
    bmf.to_mesh(me_f)
    bmf.free()
    me_f.materials.append(mat_fleco)
    me_f.materials.append(mat_fleco_punta)
    fleco = nuevo_objeto("ave_polar_fleco", me_f)
    for nom in ("d", "i"):
        for hueso in (f"brazo_{nom}", f"antebrazo_{nom}", f"mano_{nom}"):
            fleco.vertex_groups.new(name=hueso)
    for v in me_f.vertices:
        t = min(1.0, max(0.0, (abs(v.co.x) - AVE_RAIZ) / (AVE_ENV - AVE_RAIZ)))
        wb = min(1.0, max(0.0, (t1 + 0.08 - t) / 0.16))
        wm = min(1.0, max(0.0, (t - (t2 - 0.08)) / 0.16))
        wa = 1.0 - wb - wm
        nom = "d" if v.co.x > 0 else "i"
        for hueso, w in ((f"brazo_{nom}", wb), (f"antebrazo_{nom}", wa), (f"mano_{nom}", wm)):
            if w > 1e-4:
                fleco.vertex_groups[hueso].add([v.index], w, "REPLACE")

    tex_pluma = textura_pluma(7)
    mat_pluma = material_tarjeta("pluma_blanca", tex_pluma)

    def pluma(bm_, uvp_, p0, p1, ancho_v):
        """Tarjeta entre p0 y p1 (diseno) con anchura en la direccion ancho_v."""
        w = Vector(ancho_v) * 0.5
        q = [p0 - w, p1 - w * 0.6, p1 + w * 0.6, p0 + w]
        vs = [bm_.verts.new(B(*v)) for v in q]
        f = bm_.faces.new(vs)
        for loop, uvv in zip(f.loops, [(0, 0), (0, 1), (1, 1), (1, 0)]):
            loop[uvp_].uv = uvv
        return vs

    grupos_c = []  # (vertices, grupo de huesos)
    bmc = bmesh.new()
    uvc = bmc.loops.layers.uv.verify()
    # cola en abanico corto y ancho: cinco tarjetas solapadas que nacen de la grupa
    for a in np.linspace(-0.45, 0.45, 5):
        radial = Vector((math.sin(a), -0.2, -math.cos(a))).normalized()
        p0 = Vector((0.0, 1.12, -0.34))
        p1 = p0 + radial * 0.36
        tang = Vector((math.cos(a), 0.0, math.sin(a))) * 0.21
        grupos_c.append((pluma(bmc, uvc, p0, p1, tang), "torso"))
    # cresta de plumas erguidas en la cabeza
    for j in range(4):
        p0 = Vector((0.0, 1.36, 0.54 - 0.05 * j))
        p1 = Vector((0.0, 1.56 - 0.03 * j, 0.40 - 0.06 * j))
        grupos_c.append((pluma(bmc, uvc, p0, p1, (0.05, 0, 0)), "cabeza"))

    def montar(bm_, grupos, nombre_obj, material):
        # tarjetas planas: la normal de cada una apunta hacia arriba (si no, se ven oscuras)
        bm_.normal_update()
        for f in bm_.faces:
            if f.normal.z < 0:
                f.normal_flip()
        bm_.normal_update()
        me_p = bpy.data.meshes.new(nombre_obj + "_m")
        bm_.to_mesh(me_p)
        bm_.free()
        me_p.materials.append(material)
        ob_p = nuevo_objeto(nombre_obj, me_p)
        for nb in {g for _, g in grupos}:
            ob_p.vertex_groups.new(name=nb)
        idx = 0
        for vs, nb in grupos:
            for _ in vs:
                ob_p.vertex_groups[nb].add([idx], 1.0, "REPLACE")
                idx += 1
        return ob_p

    plumas = montar(bmc, grupos_c, "ave_polar_plumas", mat_pluma)
    for ob in (alas, fleco, plumas):
        ob.parent = arm
        m = ob.modifiers.new("Armadura", "ARMATURE")
        m.object = arm
    alas.data.materials.append(material_plano("ala_membrana", (0.80, 0.85, 0.92), 0.8, doble=True))

    cuerpo.data.materials.clear()
    cuerpo.data.materials.append(material_plano("plumaje_cuerpo", (0.88, 0.92, 0.97), 0.55))
    pico.data.materials.append(material_plano("pico_ganchudo", (0.40, 0.42, 0.46), 0.35))
    pegar_a_hueso(pico, arm, "cabeza", Vector((0, 0, 0)))
    mat_ojo = material_plano("ave_ojo", (0.85, 0.55, 0.12), 0.2)
    cola = cola_ave(cuerpo.data.materials[0])
    pegar_a_hueso(cola, arm, "torso", B(0, 1.05, -0.45))
    objetos = [cuerpo, pico, alas, fleco, plumas, cola, arm] + dedos
    for sx in (-1, 1):
        o = esfera(f"ave_ojo{sx}", (0, 0, 0), 0.02, mat_ojo)
        pegar_a_hueso(o, arm, "cabeza", B(sx * 0.11, 1.32, 0.66))
        objetos.append(o)

    arm.animation_data_create()
    N = 36
    accion_nueva(arm, "Flap")
    for f in range(1, N + 2):
        u = ((f - 1) / N) % 1.0
        for sg, nom in ((1, "d"), (-1, "i")):
            pose(arm, f"brazo_{nom}", f, rot=(0, 0.55 * math.sin(2 * math.pi * u) * sg, 0))
            pose(arm, f"antebrazo_{nom}", f, rot=(0, 0.25 * math.sin(2 * math.pi * u - 0.8) * sg, 0))
            pose(arm, f"mano_{nom}", f, rot=(0, 0.30 * math.sin(2 * math.pi * u - 1.4) * sg, 0))
        pose(arm, "torso", f, loc=(0, 0, 0.02 * math.sin(4 * math.pi * u)))
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = N + 1
    # malla sobrante (Icosphere sin material) que no pertenece al ave: se descarta antes de exportar
    for ob in list(bpy.data.objects):
        if ob.type == 'MESH' and ob not in objetos:
            bpy.data.objects.remove(ob, do_unlink=True)
    return objetos


def aplicar_ao(objetos):
    """COLOR_0: R = oclusion ambiental por vertice (rayos en el hemisferio de la normal, en reposo)."""
    mallas = [o for o in objetos if o.type == "MESH"]
    verts, caras = [], []
    for o in mallas:
        M = o.matrix_world
        base = len(verts)
        verts += [M @ v.co for v in o.data.vertices]
        caras += [tuple(base + i for i in p.vertices) for p in o.data.polygons]
    bvh = BVHTree.FromPolygons(verts, caras)
    rng = np.random.default_rng(3)
    D = rng.normal(size=(24, 3))
    D /= np.linalg.norm(D, axis=1)[:, None]
    for o in mallas:
        me = o.data
        Mr = o.matrix_world.to_3x3()
        acc = np.zeros((len(me.vertices), 3))
        for lp in me.loops:
            acc[lp.vertex_index] += np.array(me.corner_normals[lp.index].vector)
        ao = np.ones(len(me.vertices))
        for vi, v in enumerate(me.vertices):
            p = o.matrix_world @ v.co
            nl = np.linalg.norm(acc[vi])
            n = (Mr @ Vector(acc[vi] / nl if nl > 1e-9 else v.normal)).normalized()
            hit = 0.0
            for d in D:
                dv = Vector(d)
                if dv.dot(n) < 0:
                    dv = -dv
                loc, _, _, dist = bvh.ray_cast(p + n * 0.01, dv, 0.8)
                if loc is not None:
                    hit += 1.0 - dist / 0.8
            ao[vi] = max(0.12, 1.0 - 0.9 * hit / len(D))
        for c in list(me.color_attributes):
            if c.name == "Col_AO":
                me.color_attributes.remove(c)
        # gris: R = G = B = AO en [0.55, 1]; sin tinte, el color sale de la textura
        g = 0.55 + 0.45 * ao
        cols = np.stack([g, g, g, np.ones_like(g)], 1).astype(np.float32)
        ca = me.color_attributes.new("Col_AO", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", cols.ravel())
        me.color_attributes.active_color = ca


def exportar(ruta, objetos):
    os.makedirs(DIR_SALIDA, exist_ok=True)
    aplicar_ao([o for o in objetos if o.type == "MESH"])
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objetos:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.export_scene.gltf(
        filepath=ruta, export_format="GLB", use_selection=True,
        export_yup=True, export_apply=False, export_image_format="WEBP",
        export_materials="EXPORT", export_vertex_color="ACTIVE",
        export_draco_mesh_compression_enable=False, export_cameras=False, export_lights=False,
        export_animations=True, export_animation_mode="ACTIONS", export_skins=True,
    )


def principal():
    os.makedirs(DIR_SALIDA, exist_ok=True)
    ruta = lambda n: os.path.join(DIR_SALIDA, n + ".glb")
    objs, v = cuadrupedo("buey_lanudo", CFG_BUEY)
    print("buey_lanudo paso m/s:", round(v, 3))
    exportar(ruta("buey_lanudo"), objs)
    objs, v = cuadrupedo("zorro_artico", CFG_ZORRO)
    print("zorro_artico paso m/s:", round(v, 3))
    exportar(ruta("zorro_artico"), objs)
    objs = ave_polar()
    exportar(ruta("ave_polar"), objs)
    print("OK fauna ->", DIR_SALIDA)


if __name__ == "__main__":
    principal()
