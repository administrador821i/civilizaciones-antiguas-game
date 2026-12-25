"""Fase 3: lava sobre el .blend de fase 2.

Material M_LAVA (campo de temperatura en 4D, rampa de cuerpo negro, emision, bruma), rio principal con islas y
ramales, rios de meseta (R1, R2, L1) con cascadas que caen sobre la roca real, rio R3 con charca enfriada,
coladas de volcan visibles desde CAM_Main, labio de cráter con muesca, y grietas y vents en el primer plano
sobre las lineas de placa de fase 2 (crack_depth). Reutiliza fase1/fase2 por importacion; no las modifica.

Uso: python fase3_lava.py --in <fase2.blend> --out <dir> --samples N [--only main,canyon,cascada,fg]
                          [--quick] [--save] [--ref ref_7.jpg]
"""
import argparse
import json
import math
import os
import random
import shutil
import sys
import time

import numpy as np

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fase1_blockout_camara as f1  # noqa: E402
import fase2_terreno_pbr as t  # noqa: E402

RIVER_Y0, RIVER_Y1, RIVER_STEP = 140.0, 6800.0, 2.0
RIVER_COLS = 21
RAMP = [(0.0, "#0A0706"), (0.25, "#3A0A05"), (0.50, "#A81C04"), (0.72, "#FF5A0A"), (0.88, "#FFB43C"),
        (1.0, "#FFF4D6")]
COLL_LAVA = "02_LAVA_FASE3"
ZO_CANYON, ZO_VOLC = 400.0, 1500.0
TOP_Z = 1000.0                         # origen de los rayos de comprobación: por encima de todo el modelo
JOIN_CINDER = (425.0, 2225.0)          # cabeza de R1/R2: la colada del Cinder llega aquí
SCN = {}                               # escena y depsgraph para los rayos
GROUPS = {}                            # nombre -> lista de objetos (comprobaciones, máscara)


# ---------------------------------------------------------------- rayos y mallas
def gz(x, y, zo=ZO_CANYON):
    """Altura del terreno TER_ bajo (x, y) desde zo (None si no hay)."""
    hit = t.ter_cast(Vector((float(x), float(y), float(zo))), Vector((0.0, 0.0, -1.0)))
    return None if hit is None else float(hit[0][2])


def hit(origin, direction):
    """Primer impacto de la escena (escaneos y rocas incluidos) ignorando las mallas LAVA_:
    (punto, normal) o None. La lava no se tapa a sí misma."""
    o = Vector(origin)
    d = Vector(direction).normalized()
    for _ in range(6):
        ok, loc, nrm, _i, ob, _m = SCN["scene"].ray_cast(SCN["dg"], o, d)
        if not ok:
            return None
        if not ob.name.startswith("LAVA_"):
            return Vector(loc), Vector(nrm)
        o = Vector(loc) + d * 0.01          # 1 cm dentro de la lava: la lava puede estar a 5 cm de la roca
    return None


def ground(x, y, z0):
    h = hit((float(x), float(y), float(z0)), (0.0, 0.0, -1.0))
    return None if h is None else float(h[0].z)


def add_mesh(name, V, F, UV, AT, desired, coll, mat):
    """Malla con UV 'UVMap' (u a lo ancho en m, v a lo largo en m) y atributo de color LAVA_ATTR (N x 4):
    R = borde (0 centro, 1 orilla), G = impulso caliente (caídas), B = enfriamiento (1 caliente), A = 1.
    Orienta todas las caras hacia 'desired' (mayoría de normales)."""
    V = np.asarray(V, float)
    F = np.asarray(F, np.int64)
    UV = np.asarray(UV, float)
    AT = np.asarray(AT, float)
    p0, p1, p2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    nsum = np.cross(p1 - p0, p2 - p0).sum(axis=0)
    if np.dot(nsum, np.asarray(desired, float)) < 0.0:
        F = F[:, ::-1]
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F.tolist())
    me.update()
    uvl = me.uv_layers.new(name="UVMap")
    loopv = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get("vertex_index", loopv)
    uvl.data.foreach_set("uv", UV[loopv].ravel())
    ca = me.color_attributes.new("LAVA_ATTR", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", AT.ravel())
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def grid_faces(K, J):
    """Caras (cuadriláteros) de una rejilla K x J con índice k*J + j."""
    k, j = np.meshgrid(np.arange(K - 1), np.arange(J - 1), indexing="ij")
    a = (k * J + j).ravel()
    return np.stack([a, a + 1, a + J + 1, a + J], -1)


def fan_faces(n):
    """Abanico: centro 0 y anillo 1..n."""
    i = np.arange(1, n + 1)
    return np.stack([np.zeros(n, np.int64), i, np.roll(i, -1)], -1)


# ---------------------------------------------------------------- material M_LAVA
def mr(nt, val, lo, hi, t0, t1):
    """Map Range con recorte: lo..hi -> t0..t1."""
    n = t.node(nt, "ShaderNodeMapRange", clamp=True)
    t.link_or_set(nt, val, n.inputs["Value"])
    n.inputs["From Min"].default_value = lo
    n.inputs["From Max"].default_value = hi
    n.inputs["To Min"].default_value = t0
    n.inputs["To Max"].default_value = t1
    return n.outputs["Result"]


def build_lava_material():
    """Campo T (placas con deformación de dominio, filamentos, corriente central, caídas) -> rampa de cuerpo
    negro -> emisión. Todos los ruidos son 4D (LAVA_W_NN) y la fase 6 puede animarlos con W."""
    m, nt = t.new_mat("M_LAVA")
    N = lambda k, **a: t.node(nt, k, **a)  # noqa: E731
    M = lambda op, a, b=None: t.mth(nt, op, a, b)  # noqa: E731
    cnt = [0]

    def noi(v, det=4.0, rough=0.55, dist=0.0):
        cnt[0] += 1
        n = N("ShaderNodeTexNoise", noise_dimensions="4D", name=f"LAVA_W_{cnt[0]:02d}")
        nt.links.new(v, n.inputs["Vector"])
        n.inputs["Scale"].default_value = 1
        n.inputs["Detail"].default_value = det
        n.inputs["Roughness"].default_value = rough
        n.inputs["Distortion"].default_value = dist
        return n

    uv = N("ShaderNodeUVMap", uv_map="UVMap")
    fl = N("ShaderNodeMapping", name="LAVA_FLOW", label="LAVA_FLOW")
    nt.links.new(uv.outputs["UV"], fl.inputs["Vector"])
    P = fl.outputs["Vector"]

    def scl(v, sx, sy):
        n = N("ShaderNodeMapping")
        n.inputs["Scale"].default_value = (1 / sx, 1 / sy, 1)
        nt.links.new(v, n.inputs["Vector"])
        return n.outputs["Vector"]

    # deformación de dominio
    w = noi(scl(P, 30, 60), 2.0)
    vm = N("ShaderNodeVectorMath", operation="SUBTRACT")
    nt.links.new(w.outputs["Color"], vm.inputs[0])
    vm.inputs[1].default_value = (0.5, 0.5, 0.5)
    vs = N("ShaderNodeVectorMath", operation="MULTIPLY")
    nt.links.new(vm.outputs[0], vs.inputs[0])
    vs.inputs[1].default_value = (28, 60, 0)
    va = N("ShaderNodeVectorMath", operation="ADD")
    nt.links.new(P, va.inputs[0])
    nt.links.new(vs.outputs[0], va.inputs[1])
    Q = va.outputs[0]

    at = N("ShaderNodeAttribute", attribute_type="GEOMETRY", attribute_name="LAVA_ATTR")
    se = N("ShaderNodeSeparateColor")
    nt.links.new(at.outputs["Color"], se.inputs[0])
    edge, boost, cool = se.outputs[0], se.outputs[1], se.outputs[2]

    def ridge(v, det, d=0.0):
        return M("MULTIPLY", M("ABSOLUTE", M("SUBTRACT", noi(v, det, 0.5, d).outputs["Fac"], 0.5)), 2.0)

    lo = noi(scl(P, 45, 110), 2.0).outputs["Fac"]
    # filamentos fundidos sinuosos de anchura variable
    r1 = ridge(scl(Q, 22, 70), 5.0)
    wd = M("ADD", M("MULTIPLY", mr(nt, lo, 0.4, 0.65, 0.0, 1.0), 0.11), 0.018)
    a1 = M("DIVIDE", r1, wd)
    h1 = mr(nt, a1, 0.3, 1.0, 1.0, 0.0)
    g1 = mr(nt, a1, 0.5, 4.5, 1.0, 0.0)
    r2 = ridge(scl(Q, 7, 16), 4.0)
    mk = mr(nt, noi(scl(P, 25, 40), 2.0).outputs["Fac"], 0.45, 0.6, 0.0, 1.0)
    h2 = M("MULTIPLY", mr(nt, r2, 0.0, 0.035, 1.0, 0.0), mk)
    fine = noi(scl(Q, 3, 6), 5.0).outputs["Fac"]
    # corriente central, con balsas de costra encima
    s = M("ADD", edge, M("MULTIPLY", M("SUBTRACT", noi(scl(P, 1e4, 130), 2.0).outputs["Fac"], 0.5), 1.1))
    core = mr(nt, s, 0.05, 0.42, 1.0, 0.0)
    raft = mr(nt, noi(scl(Q, 9, 26), 5.0).outputs["Fac"], 0.47, 0.54, 1.0, 0.0)
    ch = M("MULTIPLY", core, raft)
    T = M("ADD", M("MULTIPLY", fine, 0.14), 0.06)
    for x in (M("MULTIPLY", g1, 0.36), M("MULTIPLY", h1, M("ADD", 0.62, M("MULTIPLY", fine, 0.3))),
              M("MULTIPLY", h2, 0.58), M("MULTIPLY", ch, M("ADD", 0.5, M("MULTIPLY", fine, 0.45)))):
        T = M("MAXIMUM", T, x)
    T = M("MULTIPLY", T, M("ADD", M("MULTIPLY", cool, 0.7), 0.3))
    T = M("MULTIPLY", T, mr(nt, edge, 0.82, 1.0, 1.0, 0.35))
    # caída: vetas verticales calientes
    vf = noi(scl(Q, 2.2, 45), 4.0).outputs["Fac"]
    T = M("MAXIMUM", T, M("MULTIPLY", M("MULTIPLY", boost, mr(nt, edge, 0.55, 1.0, 1.0, 0.45)),
                          mr(nt, vf, 0.35, 0.62, 0.5, 0.95)))

    rp = N("ShaderNodeValToRGB")
    e = rp.color_ramp.elements
    e[0].position = RAMP[0][0]
    e[0].color = f1.hex_lin(RAMP[0][1])
    e[1].position = RAMP[-1][0]
    e[1].color = f1.hex_lin(RAMP[-1][1])
    for p, h in RAMP[1:-1]:
        e.new(p).color = f1.hex_lin(h)
    nt.links.new(T, rp.inputs["Fac"])
    es = M("ADD", M("MULTIPLY", M("POWER", T, 2.2), 3.2), 0.02)
    b = N("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (0.012, 0.010, 0.009, 1)
    nt.links.new(rp.outputs["Color"], b.inputs["Emission Color"])
    nt.links.new(es, b.inputs["Emission Strength"])
    nt.links.new(mr(nt, T, 0.45, 0.6, 0.9, 0.35), b.inputs["Roughness"])
    bp = N("ShaderNodeBump")
    bp.inputs["Strength"].default_value = 0.8
    bp.inputs["Distance"].default_value = 2.5
    nt.links.new(M("ADD", M("MULTIPLY", mr(nt, a1, 0.0, 3.0, 0.0, 1.0), 0.6), M("MULTIPLY", fine, 0.7)),
                 bp.inputs["Height"])
    nt.links.new(bp.outputs[0], b.inputs["Normal"])
    t.haze_wrap(nt, b.outputs[0])
    return m


# ---------------------------------------------------------------- cintas, caídas y sistemas
def smooth_path(pts, step=4.0):
    """Recorrido Catmull-Rom remuestreado a 'step' metros: (N x 2, longitudes de arco)."""
    p = np.array(pts, float)
    T = np.linspace(0, len(p) - 1, 60 * len(p))
    q = np.empty((len(T), 2))
    for i, u in enumerate(T):
        k = min(int(u), len(p) - 2)
        f = u - k
        a, b, c, d = p[max(k - 1, 0)], p[k], p[k + 1], p[min(k + 2, len(p) - 1)]
        q[i] = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - 3 * c + d - a) * f ** 3)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    S = np.arange(0, s[-1], step)
    return np.c_[np.interp(S, s, q[:, 0]), np.interp(S, s, q[:, 1])], S


def ribbon(name, pts, w0, w1, z0, seed, coll, mat, cool=None, boost0=0.0, wob=1.0, lift=0.7, step=4.0, J=13,
           smooth=0, max_dz=None, boost=None):
    """Cinta de lava sobre la superficie real: muestreo por rayos desde z0, z suavizada, ancho variable,
    max_dz quita las caras con más desnivel (faldones sobre bloques). Atributos: borde, impulso caliente (boost0 en la cabeza, cae a 0 al 40 %) y enfriamiento cool(f).
    Devuelve el objeto."""
    c, S = smooth_path(pts, step)
    if smooth:                                              # quita el zigzag del gradiente (pliegues)
        c = np.stack([np.convolve(np.pad(c[:, k], smooth, mode="edge"), np.ones(2 * smooth + 1) / (2 * smooth + 1),
                                  "valid") for k in (0, 1)], 1)
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6.3, 6)
    L = S[-1]
    tg = np.gradient(c, axis=0)
    tg /= np.linalg.norm(tg, axis=1)[:, None]
    nr = np.c_[-tg[:, 1], tg[:, 0]]
    env = np.sin(np.pi * np.clip(S / L, 0, 1))
    c = c + nr * ((10 * np.sin(S / 38 + ph[0]) + 5 * np.sin(S / 17 + ph[1])) * env * wob)[:, None]
    f = S / L
    hw = (w0 + (w1 - w0) * f) / 2
    e1 = hw * (1 + 0.22 * np.sin(S / 21 + ph[2]) + 0.13 * np.sin(S / 7.3 + ph[3]))
    e2 = hw * (1 + 0.22 * np.sin(S / 24 + ph[4]) + 0.13 * np.sin(S / 6.1 + ph[5]))
    u = np.linspace(-1, 1, J)
    V = np.zeros((len(S), J, 3))
    U = np.zeros((len(S), J, 2))
    for k in range(len(S)):
        for j in range(J):
            o = u[j] * (e1[k] if u[j] < 0 else e2[k])
            x, y = c[k] + nr[k] * o
            g = ground(x, y, z0)
            V[k, j] = (x, y, np.nan if g is None else g)
            U[k, j] = (o, S[k])
    Zs = np.where(np.isnan(V[:, :, 2]), np.nanmedian(V[:, :, 2], axis=1)[:, None], V[:, :, 2])
    V[:, :, 2] = Zs + 0.05 + lift * (1 - np.abs(u) ** 4)[None]     # apoyada en la superficie más alta, sin recorte
    A = np.ones((len(S), J, 4))
    A[:, :, 0] = np.abs(u)[None, :]
    A[:, :, 1] = (boost0 * np.clip(1 - f / 0.4, 0, 1) if boost is None else boost(f))[:, None]
    A[:, :, 2] = (np.ones_like(f) if cool is None else cool(f))[:, None]
    F = grid_faces(len(S), J)
    if max_dz is not None:
        F = F[np.ptp(V[:, :, 2].ravel()[F], axis=1) < max_dz]
    return add_mesh(name, V.reshape(-1, 3), F, U.reshape(-1, 2), A.reshape(-1, 4), (0, 0, 1),
                    coll, mat)


def drape(name, p0, p1, w0, w1, seed, coll, mat):
    """Caída sobre la superficie real vista desde arriba: perfil monótono (no sube) y suavizado, sin seguir
    escalones finos. Las orillas se ciñen a la garganta (sin trepar a los bloques de al lado) y ondulan suaves."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    L = np.linalg.norm(p1 - p0)
    d = (p1 - p0) / L
    n = np.array([-d[1], d[0]])
    H = np.arange(0, L + 1, 1.5)
    J = 25
    u = np.linspace(-1, 1, J)
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6.3, 4)
    f = H / L
    hw = (w0 + (w1 - w0) * f) / 2
    C = p0 + d * H[:, None] + n * (4 * np.sin(H / 23 + ph[2]) * np.minimum(1, H / 20))[:, None]

    def blur(A, k, axis):
        return np.apply_along_axis(lambda r: np.convolve(np.pad(r, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1),
                                                         "valid"), axis, A)

    def sample(left, right):
        O = np.where(u < 0, u * left[:, None], u * right[:, None])
        XY = C[:, None] + n * O[:, :, None]
        G = np.array([[f1.FLOOR_Z if (g := ground(q[0], q[1], 70.0)) is None else g for q in row] for row in XY])
        return O, XY, np.maximum.accumulate(G[::-1], axis=0)[::-1]          # aguas abajo nunca por debajo

    O, _xy, G = sample(hw, hw)
    ok = G - G[:, J // 2:J // 2 + 1] < 7.0
    side = []
    for k_, (idx, a) in enumerate(((range(J // 2, -1, -1), ph[0]), (range(J // 2, J), ph[1]))):
        run = np.cumprod(ok[:, list(idx)], axis=1).sum(1) - 1                # anchura libre desde el centro
        lim = np.maximum(run / (J // 2), 0.3)
        lim = np.array([lim[max(0, i - 3):i + 4].min() for i in range(len(lim))])
        side.append(blur(lim, 5, 0) * hw * (0.88 + 0.1 * np.sin(H / 9 + a) + 0.06 * np.sin(H / 3.7 + 2 * a)))
    O, XY, G = sample(*side)
    Z = G
    for _ in range(4):                                                       # manto liso por encima de la roca
        Z = np.maximum(G, blur(blur(Z, 3, 0), 3, 1))
    Z = Z + 0.8 * (1 - np.abs(u) ** 4)[None] + 0.2
    V = np.concatenate([XY, Z[:, :, None]], 2)
    ds = np.r_[0, np.cumsum(np.hypot(1.5, np.abs(np.diff(Z[:, J // 2]))))]
    U = np.stack([O, np.repeat(ds[:, None], J, 1)], 2)
    A = np.ones((len(H), J, 4))
    A[:, :, 0] = np.abs(u)
    A[:, :, 1] = np.clip(np.abs(np.gradient(Z.mean(1), H)) / 0.8, 0.25, 1)[:, None]
    add_mesh(name, V.reshape(-1, 3), grid_faces(len(H), J), U.reshape(-1, 2), A.reshape(-1, 4), (0, 0, 1), coll, mat)


def system(tag, up, p1, w, wf, seed, coll, mat):
    """Río de meseta: cinta sobre la meseta, caída sobre la pared real y abanico al pie."""
    lp = up[-1]
    ribbon("LAVA_Plain_" + tag, up, w * 0.75, w, TOP_Z, seed, coll, mat)
    drape("LAVA_Cascade_" + tag, lp, p1, w, wf, seed, coll, mat)
    cy = p1[1] - 70
    cx = float(t.cx_v(np.array(cy)))
    ribbon("LAVA_Fan_" + tag, [p1, ((p1[0] + cx) / 2, p1[1] - 25), (cx, cy)], wf, wf * 1.7, TOP_Z, seed + 9,
           coll, mat, step=3.0, max_dz=5.0)


# ---------------------------------------------------------------- río principal
def river_arrays():
    y = np.arange(RIVER_Y0, RIVER_Y1 + 0.5, RIVER_STEP)
    cx = t.cx_v(y)
    hf = np.minimum(np.interp(y, t.PROF["L"][0], t.PROF["L"][1][0]),
                    np.interp(y, t.PROF["R"][0], t.PROF["R"][1][0]))
    hw_t = 30.0 + 34.0 * (0.5 + 0.5 * np.sin(2 * np.pi * y / 900.0 + 0.7)) + 4.0 * np.sin(2 * np.pi * y / 230.0 + 1.1)
    hw = np.minimum(hw_t, 0.8 * hf)
    return y, cx, hf, hw


def river_geo(mat, coll):
    """Cauce principal (60-130 m donde el suelo lo permite), 4 islas y 2 ramales que se separan y se juntan."""
    y, cx, hf, hw = river_arrays()
    u = np.linspace(-1.0, 1.0, RIVER_COLS)
    jit = 1.0 + 0.14 * np.abs(u)[None, :] ** 3 * np.sin(2 * np.pi * y[:, None] / 97.0 + 2.3 * u[None, :]
                                                          * np.cos(y[:, None] / 410.0))
    half = np.minimum(hw[:, None] * jit, 0.92 * hf[:, None])
    far = np.clip((y - 2900.0) / 900.0, 0.0, 1.0)               # a lo lejos serpentea: recto se leía como una columna
    half *= (1.0 - 0.45 * far)[:, None]
    cx = cx + far * np.clip(0.92 * hf - half.max(1), 0.0, 90.0) * np.sin(y / 230.0 + 0.8 * np.sin(y / 610.0))
    X = cx[:, None] + u[None, :] * half
    Y = np.repeat(y[:, None], RIVER_COLS, 1)
    Z = np.zeros_like(X)
    k_fl = np.clip((7000.0 - y) / 2000.0, 0.0, 1.0)
    for i in range(X.shape[0]):
        for j in range(X.shape[1]):
            g = gz(X[i, j], Y[i, j], ZO_CANYON)
            Z[i, j] = (f1.FLOOR_Z * k_fl[i] if g is None else g) + 0.35
    K, J = X.shape
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    UV = np.stack([X - cx[:, None], Y], -1).reshape(-1, 2)
    AT = np.zeros((K * J, 4))
    AT[:, 0] = np.repeat(np.abs(u)[None, :], K, 0).ravel()
    AT[:, 2] = 1.0
    AT[:, 3] = 1.0
    out = [add_mesh("LAVA_River", V, grid_faces(K, J), UV, AT, (0, 0, 1), coll, mat)]

    # islas de costra: elipses dentro del cauce (borde = 1, sin núcleo caliente)
    rng = random.Random(f1.SEED + 300)
    isl = []
    for yc in (420.0, 1150.0, 2050.0, 3900.0, 4650.0):
        if len(isl) >= 4:
            break
        i = int(np.argmin(np.abs(y - yc)))
        xc = float(cx[i]) + rng.uniform(-0.4, 0.4) * float(hw[i])
        a_, b_ = rng.uniform(7.0, 13.0), rng.uniform(0.22, 0.38) * float(hw[i])
        isl.append((xc, float(y[i]), a_, b_))
    for n_i, (xc, yc, a_, b_) in enumerate(isl):
        th = np.linspace(0, 2 * np.pi, 24, endpoint=False)
        ring = np.stack([xc + b_ * np.cos(th), yc + a_ * np.sin(th)], -1)
        zr = [gz(p[0], p[1], ZO_CANYON) for p in ring]
        zc = gz(xc, yc, ZO_CANYON)
        if zc is None or any(v is None for v in zr):
            continue
        Vi = np.vstack([[[xc, yc, zc + 0.55]], np.column_stack([ring, np.array(zr) + 0.55])])
        Ui = Vi[:, :2] - np.array([[float(np.interp(yc, y, cx)), 0.0]])
        Ui[:, 1] = Vi[:, 1]
        Ai = np.ones((Vi.shape[0], 4))
        Ai[:, 0] = 1.0
        Ai[:, 1] = 0.0
        out.append(add_mesh(f"LAVA_Island_{n_i + 1:02d}", Vi, fan_faces(24), Ui, Ai, (0, 0, 1), coll, mat))

    # ramales: cintas de 13 m que se separan del cauce y vuelven a unirse
    for n_b, (ya, yb, sg) in enumerate(((900.0, 1500.0, 1.0), (2600.0, 3300.0, -1.0))):
        yy = np.arange(ya, yb + 0.5, 2.0)
        ci = np.interp(yy, y, cx)
        hfb = np.interp(yy, y, hf)
        A_ = np.clip(np.minimum(0.85 * hfb - 9.0, 1.0 * np.interp(yy, y, hw)), 0.0, None)
        bulge = np.sin(np.pi * (yy - ya) / (yb - ya))
        cen = ci + sg * A_ * bulge
        ub = np.linspace(-1.0, 1.0, 9)
        Xb = cen[:, None] + ub[None, :] * 6.5
        Yb = np.repeat(yy[:, None], 9, 1)
        Zb = np.zeros_like(Xb)
        for i in range(Xb.shape[0]):
            for j in range(9):
                g = gz(Xb[i, j], Yb[i, j], ZO_CANYON)
                Zb[i, j] = (f1.FLOOR_Z if g is None else g) + 0.45
        Vb = np.stack([Xb, Yb, Zb], -1).reshape(-1, 3)
        Ub = np.stack([Xb - ci[:, None], Yb], -1).reshape(-1, 2)
        Ab = np.ones((Vb.shape[0], 4))
        Ab[:, 0] = np.repeat(np.abs(ub)[None, :], Xb.shape[0], 0).ravel()
        Ab[:, 1] = 0.0
        out.append(add_mesh(f"LAVA_Branch_{n_b + 1:02d}", Vb, grid_faces(Xb.shape[0], 9), Ub, Ab, (0, 0, 1),
                            coll, mat))
    GROUPS["river"] = out
    return out


# ---------------------------------------------------------------- volcanes
def flow_path(x0, y0, zmax=900.0):
    """Descenso por la pendiente real del terreno (4 m por paso) desde la muesca del cráter. Se detiene si en
    160 m no baja 5 m (el gradiente da vueltas en las llanuras)."""
    p = np.array([x0, y0], float)
    pts = [p.copy()]
    hist = []
    s = 0.0
    for _ in range(400):
        vals = [gz(p[0] + 3, p[1], ZO_VOLC), gz(p[0] - 3, p[1], ZO_VOLC),
                gz(p[0], p[1] + 3, ZO_VOLC), gz(p[0], p[1] - 3, ZO_VOLC)]
        if any(v is None for v in vals):
            break
        g = np.array([(vals[0] - vals[1]) / 6.0, (vals[2] - vals[3]) / 6.0])
        gn = float(np.linalg.norm(g))
        if gn < 0.03:
            break
        p = p - g / gn * 4.0
        s += 4.0
        pts.append(p.copy())
        if s >= zmax:
            break
        z = gz(p[0], p[1], ZO_VOLC)
        if z is None or z < f1.FLOOR_Z + 5.0:
            break
        hist.append(z)
        if len(hist) > 40 and hist[-41] - z < 5.0:
            break
    return np.array(pts)


def join_path(p0, p1, seed):
    """Colada de unión en línea recta con ondulación lateral de 8 m; la cinta sigue el suelo por rayos."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = p1 - p0
    n = np.array([-d[1], d[0]]) / np.linalg.norm(d)
    s_ = np.linspace(0.0, 1.0, 14)
    w = 8.0 * np.sin(np.pi * s_) * np.sin(2 * np.pi * 1.5 * s_ + seed)
    return p0[None, :] + s_[:, None] * d[None, :] + w[:, None] * n[None, :]


def visible(p2, cam_loc):
    """Un punto del terreno (bajo la colada) se ve desde la cámara si el primer impacto está a < 3 m de él."""
    z = gz(p2[0], p2[1], ZO_VOLC)
    if z is None:
        return False
    P = Vector((float(p2[0]), float(p2[1]), z + 0.3))
    h = hit(cam_loc, P - Vector(cam_loc))
    return h is not None and (h[0] - P).length < 3.0


def angdiff(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


def rim_notches(V, cam_loc, n):
    """Ángulos de las n muescas más bajas del borde del cráter en la cara que mira a la cámara."""
    cr = V["rim0"] * V["R"]
    ac = math.atan2(cam_loc.y - V["y"], cam_loc.x - V["x"])
    A = ac + np.radians(np.arange(-75, 76, 3))
    h = np.array([max(gz(V["x"] + r * cr * math.cos(a), V["y"] + r * cr * math.sin(a), ZO_VOLC)
                      for r in (0.5, 0.65, 0.8)) for a in A])
    picks = []
    for k in np.argsort(h):
        if all(angdiff(A[k], q) > 0.45 for q in picks):
            picks.append(float(A[k]))
        if len(picks) == n:
            break
    return picks


def volcano_plan(cam_loc, log):
    """Por volcán: coladas que nacen dentro del cráter, salen por las muescas que mira la cámara y bajan por la
    pendiente. El Cinder añade una que llega a la cabeza de R1/R2."""
    plan = []
    for vi, V in enumerate(t.VOLC[:t.N_MAIN]):
        cr = V["rim0"] * V["R"]
        picks = []
        for a in rim_notches(V, cam_loc, 4 if vi == 0 else 3):
            u = np.array([math.cos(a), math.sin(a)])
            c = np.array([V["x"], V["y"]])
            inner = [c + u * r * cr for r in np.linspace(0.35, 0.95, 8)]
            picks.append(np.vstack([inner, flow_path(*(c + u * cr))]))
        if "Cinder" in V["name"]:                       # colada de unión: desde el flanco oeste a R1/R2
            picks.append(join_path((V["x"] - 0.6 * cr, V["y"]), JOIN_CINDER, 7))
        plan.append((vi, V, picks))
        log.setdefault("volcanes", []).append(
            {"nombre": V["name"], "visibles": [round(float(np.mean([visible(p, cam_loc) for p in P[::8]])), 2)
                                               for P in picks],
             "longitudes_m": [round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())) for P in picks]})
    return plan


def fountain(name, V, seed, mat, coll):
    """Lava en ebullición dentro del cráter: domo de chorros irregulares que asoma por encima del borde. La cámara
    mira desde abajo, así que un lago plano no se vería."""
    cr = V["rim0"] * V["R"]
    rng = np.random.default_rng(seed)
    K, J = 30, 96
    r = np.linspace(0.02, 0.62, K) * cr
    th = np.linspace(0, 2 * np.pi, J, endpoint=False)
    R, TH = np.meshgrid(r, th, indexing="ij")
    X, Y = V["x"] + R * np.cos(TH), V["y"] + R * np.sin(TH)
    G = np.array([[gz(X[i, j], Y[i, j], ZO_VOLC) for j in range(J)] for i in range(K)])
    crest = float(np.percentile(G[-1], 75))                # borde casi entero: si no, los picos tapan los chorros
    H = np.zeros_like(R)                                   # haz central de chorros desiguales y gotas alrededor
    for n in range(46):
        core = n < 12
        d = (0.24 if core else 0.45) * cr * math.sqrt(rng.uniform())
        a = rng.uniform(0, 6.3)
        h = rng.uniform(0.25, 0.62) * (1 - d / (0.5 * cr)) if core else rng.uniform(0.08, 0.26)
        q = np.hypot(X - V["x"] - d * math.cos(a), Y - V["y"] - d * math.sin(a)) / (rng.uniform(0.03, 0.085) * cr)
        H = np.maximum(H, h * cr * np.exp(-q ** 1.6))
    Z = np.maximum(G + 0.3, crest - 0.10 * cr + H)
    Z[-1] = G[-1] - 1.0
    P = np.stack([X, Y, Z], -1).reshape(-1, 3)
    k, j = np.meshgrid(np.arange(K - 1), np.arange(J), indexing="ij")
    j1 = (j + 1) % J
    F = np.stack([k * J + j, (k + 1) * J + j, (k + 1) * J + j1, k * J + j1], -1).reshape(-1, 4)
    A = np.ones((K * J, 4))
    A[:, 0] = (R / r[-1] * 0.7).ravel()
    UV = np.stack([(TH * 0.3 * cr).ravel(), Z.ravel()], 1)
    return add_mesh(name, P, F, UV, A, (0, 0, 1), coll, mat)


def volcano_geo(plan, mat, coll):
    out = []
    for vi, V, picks in plan:
        cr = V["rim0"] * V["R"]
        for k, P in enumerate(picks):
            w = cr * (0.42 if k < 2 else 0.28)              # dos coladas anchas y el resto más finas
            out.append(ribbon(f"LAVA_Flow_{vi + 1:02d}_{k + 1}", P, w, 0.15 * w, ZO_VOLC, 40 + 10 * vi + k, coll, mat,
                              cool=lambda f: np.clip((1 - f) / 0.35, 0, 1), wob=0.3, smooth=6, lift=2.5,
                              boost=lambda f: np.interp(f, [0, 0.15, 0.6, 0.95], [1.0, 0.95, 0.6, 0.0])))
        out.append(fountain(f"LAVA_Crater_{vi + 1:02d}", V, 90 + vi, mat, coll))
    GROUPS["volc"] = out
    return out


# ---------------------------------------------------------------- primer plano
def seen(p, cam_loc):
    """El punto p (sobre cualquier superficie) es el primer impacto desde la cámara."""
    P = Vector(p) + Vector((0.0, 0.0, 0.1))
    h = hit(cam_loc, P - cam_loc)
    return h is not None and (h[0] - P).length < 0.8


def fg_cracks(mat, coll, log, rng, cam_loc, n_want=9):
    """Fisuras encendidas de 5-13 cm sobre la repisa (18-34 m de la cámara, z ~ 214): camino quebrado, a un solo
    nivel, a la vista de la cámara y sin cruzarse con las anteriores. Apagadas en los extremos y a trozos."""
    out, lines = [], []
    for _ in range(6000):
        if len(out) >= n_want:
            break
        q = np.array([rng.uniform(-15.0, 15.0), rng.uniform(18.0, 34.0)])
        a, line = rng.uniform(0, 2 * math.pi), []
        for _k in range(int(rng.uniform(3.0, 6.5) / 0.3)):
            line.append(q)
            a += rng.gauss(0.0, 0.22)                      # rumbo que deriva, más un quiebro lateral
            b_ = a + rng.uniform(-0.7, 0.7)
            q = q + 0.3 * np.array([math.cos(b_), math.sin(b_)])
        line = np.array(line)
        z = [ground(x, y, ZO_CANYON) for x, y in line]
        if None in z or not 205.0 < min(z) or np.ptp(z) > 1.0 or np.abs(np.diff(z)).max() > 0.25:
            continue
        if sum(seen((x, y, z_), cam_loc) for (x, y), z_ in zip(line, z)) < 0.7 * len(line):
            continue
        if any(np.hypot(*(line - o).T).min() < 1.0 for l_ in lines for o in l_):
            continue
        n0 = rng.uniform(0, 6.3)
        out.append(ribbon(f"LAVA_Crack_{len(out) + 1:02d}", line, rng.uniform(0.05, 0.08), rng.uniform(0.08, 0.13),
                          ZO_CANYON, 500 + len(out), coll, mat, cool=lambda f: np.sin(np.pi * f), wob=0.0, lift=0.01,
                          step=0.12, J=3, boost=lambda f: np.sqrt(np.sin(np.pi * np.clip(f, 0, 1)))
                          * np.clip(0.55 + 0.45 * np.sin(23 * f + n0) + 0.2 * np.sin(61 * f), 0, 1)))
        lines.append(line)
    log["grietas"] = len(out)
    GROUPS["fg"] = out[:]


def fg_vents(mat, coll, log, rng, cam_loc, n_want=2):
    """Dos focos de 1-2.5 m entre rocas, sobre la repisa (como los fuegos de primer plano de ref_7)."""
    made = []
    tries = 0
    while len(made) < n_want and tries < 3000:
        tries += 1
        x, y = rng.uniform(-14.0, 14.0), rng.uniform(19.0, 34.0)
        h = hit((x, y, TOP_Z), (0.0, 0.0, -1.0))
        if h is None or not (205.0 < h[0].z < 222.0) or h[1].z < 0.85:
            continue
        if any(math.hypot(x - mx, y - my) < 8.0 for mx, my in made):
            continue
        r = rng.uniform(0.5, 0.8)
        th = np.linspace(0, 2 * np.pi, 16, endpoint=False)
        ring = [(x + r * k_ * math.cos(a_), y + r * k_ * math.sin(a_))
                for a_, k_ in zip(th, [rng.uniform(0.35, 1.0) for _ in th])]
        zr = [ground(px, py, TOP_Z) for px, py in ring]
        if any(v is None or abs(v - h[0].z) > 0.35 for v in zr) or not seen((x, y, h[0].z), cam_loc):
            continue                                                        # todo el charco a un nivel y a la vista
        Vc = [[x, y, float(h[0].z) + 0.05]] + [[px, py, z_ + 0.05] for (px, py), z_ in zip(ring, zr)]
        Ac = [[0.0, 1.0, 1.0, 1.0]] + [[1.0, 0.45, 1.0, 1.0]] * 16
        Uc = [[0.0, 0.0]] + [[r * math.cos(a_), r * math.sin(a_)] for a_ in th]
        obj = add_mesh(f"LAVA_Vent_{len(made) + 1:02d}", np.array(Vc), fan_faces(16), np.array(Uc), np.array(Ac),
                       (0, 0, 1), coll, mat)
        made.append((x, y))
        GROUPS["fg"].append(obj)
    log["vents"] = len(made)
    return made


# ---------------------------------------------------------------- río R3 y charca
def r3_geo(mat, coll):
    """Rio R3 por la meseta derecha (25-35 m), que acaba en una charca irregular de ~60 x 40 m enfriada."""
    pts = [(560.0, 1950.0), (520.0, 1700.0), (470.0, 1500.0), (430.0, 1330.0)]
    ribbon("LAVA_River_R3", pts, 30.0, 27.0, TOP_Z, 31, coll, mat, cool=lambda f: 1.0 - 0.6 * f)
    e_ = np.array(pts[-1], float)
    dv = e_ - np.array(pts[-2], float)
    dv /= np.linalg.norm(dv)
    nv = np.array([-dv[1], dv[0]])
    C = e_ + dv * 8.0
    rng = np.random.default_rng(33)
    ph = rng.uniform(0, 6.3, 3)
    th = np.linspace(0, 2 * np.pi, 36, endpoint=False)
    rad = 1 + 0.12 * np.sin(3 * th + ph[0]) + 0.08 * np.sin(5 * th + ph[1]) + 0.05 * np.sin(9 * th + ph[2])
    lx, ly = 30.0 * rad * np.cos(th), 20.0 * rad * np.sin(th)
    ring = C[None, :] + lx[:, None] * dv[None, :] + ly[:, None] * nv[None, :]
    zr = [ground(p[0], p[1], TOP_Z) for p in ring]
    zc = ground(C[0], C[1], TOP_Z)
    assert zc is not None and all(v is not None for v in zr), "charca R3 fuera del terreno"
    Vp = np.vstack([[[C[0], C[1], zc + 0.25]], np.column_stack([ring, np.array(zr) + 0.25])])
    Ap = np.ones((37, 4))
    Ap[0, 0] = 0.0
    Ap[1:, 0] = 1.0
    Ap[:, 1] = 0.0
    Ap[:, 2] = 0.35
    Up = np.vstack([[[0.0, 0.0]], np.column_stack([lx, ly])])
    return add_mesh("LAVA_Pool_R3", Vp, fan_faces(36), Up, Ap, (0, 0, 1), coll, mat)


# ---------------------------------------------------------------- comprobaciones
def mesh_world(ob):
    me = ob.data
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    M = np.array(ob.matrix_world)
    return co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]


def normals_up_check(objs):
    """Fracción de caras con normal hacia arriba (todas las mallas de lava son alturas sobre el suelo)."""
    res = {}
    for ob in objs:
        V = mesh_world(ob)
        F = np.array([list(p.vertices) for p in ob.data.polygons])
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        n /= np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-12)
        res[ob.name] = round(float((n[:, 2] > 0).mean()), 3)
    return res


def height_check(objs):
    """Diferencia entre cada vértice y la superficie que queda justo debajo (rayo desde 0.3 m por encima del
    vértice, que ignora la propia lava), por malla. 'fuera' cuenta vértices con diferencia < -0.02 m o > 3 m;
    'enterrados' < -0.02 m."""
    res = {}
    for ob in objs:
        V = mesh_world(ob)
        ds = []
        for v in V[:: max(1, len(V) // 400)]:
            g = ground(v[0], v[1], v[2] + 0.3)
            if g is not None:
                ds.append((v[2] - g, v[0], v[1], v[2]))
        if not ds:
            continue
        d = np.array(ds)
        bad = (d[:, 0] < -0.02) | (d[:, 0] > 3.0)      # la lava va 0.05 m sobre la roca (tolerancia de 2 cm)
        res[ob.name] = {"min": round(float(d[:, 0].min()), 2), "max": round(float(d[:, 0].max()), 2),
                        "fuera": int(bad.sum()), "enterrados": int((d[:, 0] < -0.02).sum()),
                        "ejemplo": [round(float(v), 1) for v in d[np.argmax(np.abs(d[:, 0] - 0.4))]] if bad.any()
                        else None}
    return res


def protrusion(ob):
    """Cuánto sale el vértice más alto por encima de la superficie que tiene debajo (primer plano)."""
    V = mesh_world(ob)
    worst = 0.0
    for v in V:
        g = ground(v[0], v[1], v[2] + 0.3)
        if g is not None:
            worst = max(worst, float(v[2] - g))
    return round(worst, 3)


def cam_rays(cam, W, H, step):
    """Direcciones de rayo de los píxeles de CAM_Main (una de cada 'step' en x e y)."""
    cd = cam.data
    assert abs(cd.shift_x) < 1e-9 and abs(cd.shift_y) < 1e-9, "CAM_Main con desplazamiento: no soportado"
    th = math.tan(cd.angle_x / 2.0)
    tv = th * H / W
    xs = (np.arange(0, W, step) + step / 2.0) / W * 2.0 - 1.0
    ys = 1.0 - (np.arange(0, H, step) + step / 2.0) / H * 2.0
    X, Y = np.meshgrid(xs * th, ys * tv, indexing="xy")
    D = np.stack([X.ravel(), Y.ravel(), -np.ones(X.size)], 1)
    D /= np.linalg.norm(D, axis=1)[:, None]
    R = np.array(cam.matrix_world.to_3x3())
    return D @ R.T, np.array(cam.matrix_world.translation), X.size


def coverage(scene, dg, cam, W, H, step):
    """Porcentaje de píxeles de CAM_Main cuyo primer impacto es cada malla LAVA_ (rayos, sin ruido de muestreo)."""
    D, o, n = cam_rays(cam, W, H, step)
    cnt = {}
    for d in D:
        ok, _loc, _nrm, _i, ob, _m = scene.ray_cast(dg, Vector(o), Vector(d))
        if ok and ob is not None and ob.name.startswith("LAVA_"):
            cnt[ob.name] = cnt.get(ob.name, 0) + 1
    return {k: round(100.0 * v / n, 3) for k, v in cnt.items()}, round(100.0 * sum(cnt.values()) / n, 2), \
        {k: int(v * step * step) for k, v in cnt.items()}


# ---------------------------------------------------------------- render y máscara
def load_px(path):
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)


def river_mask_render(scene, path, keep_objs):
    keep = set(o.name for o in keep_objs)
    saved = {}
    for o in bpy.data.objects:
        if o.type == "MESH":
            saved[o.name] = o.hide_render
            o.hide_render = o.name not in keep
    ft = scene.render.film_transparent
    cm = scene.render.image_settings.color_mode
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    t.render_to(scene, path, 4)
    scene.render.film_transparent = ft
    scene.render.image_settings.color_mode = cm
    for o in bpy.data.objects:
        if o.name in saved:
            o.hide_render = saved[o.name]


def river_pixel_stats(main_png, mask_png):
    A = load_px(main_png)[:, :, :3]
    M = load_px(mask_png)[:, :, 3] > 0.5
    rgb = A[M]
    n = max(int(M.sum()), 1)
    white = rgb.min(1) >= 0.86
    dark = (rgb.max(1) < 0.28) & ~white
    red = (rgb.max(1) >= 0.28) & (rgb[:, 1] < 0.42 * rgb[:, 0]) & ~white
    orange = ~(white | dark | red)
    return {"pixeles_rio": int(M.sum()), "costra_oscura_pct": round(100 * dark.sum() / n, 1),
            "roja_pct": round(100 * red.sum() / n, 1), "naranja_pct": round(100 * orange.sum() / n, 1),
            "blanco_pct": round(100 * white.sum() / n, 2)}


def compose(out_p, left_p, right_p):
    A = load_px(left_p)
    B = load_px(right_p)
    H = 720

    def fit(X):
        h, w = X.shape[:2]
        ys = (np.arange(H) * h / H).astype(int)
        nw = int(round(w * H / h))
        xs = (np.arange(nw) * w / nw).astype(int)
        return X[ys][:, xs]
    A, B = fit(A), fit(B)
    gap = np.ones((H, 8, 4), np.float32)
    C = np.concatenate([A, gap, B], axis=1)
    img = bpy.data.images.new("cmp", width=C.shape[1], height=C.shape[0], alpha=True)
    img.pixels.foreach_set(C.ravel())
    img.filepath_raw = out_p
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def camera_state(cam, key, star, fill):
    return {
        "cam_loc": [round(v, 6) for v in cam.location], "cam_rot": [round(v, 6) for v in cam.rotation_euler],
        "cam_lens": round(bpy.data.cameras["CAM_Main"].lens, 6),
        "star_loc": [round(v, 6) for v in star.location],
        "key_rot": [round(v, 6) for v in key.rotation_euler], "key_energy": round(key.data.energy, 6),
        "key_color": [round(v, 6) for v in key.data.color], "key_angle": round(key.data.angle, 9),
        "fill_rot": [round(v, 6) for v in fill.rotation_euler], "fill_energy": round(fill.data.energy, 6),
        "fill_color": [round(v, 6) for v in fill.data.color],
    }


def terrain_sig():
    return {o.name: (len(o.data.vertices), round(float(sum(v.co.x + 2 * v.co.y + 3 * v.co.z
                                                          for v in o.data.vertices)), 3))
            for o in bpy.data.objects if o.name.startswith("TER_")}


# ---------------------------------------------------------------- principal
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--only", default="main,canyon,cascada,fg")
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--save", action="store_true")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--ref", default="", help="imagen de referencia (ref_7.jpg) para la lámina comparativa")
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    T0 = time.time()
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)
    want = lambda k: k in args.only.split(",")  # noqa: E731
    log = {}

    f1.CANYON_SEGS["L"] = f1.make_side_segments(random.Random(f1.SEED + 10))
    f1.CANYON_SEGS["R"] = f1.make_side_segments(random.Random(f1.SEED + 11))
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(args.inp))
    scene = bpy.context.scene
    cam = bpy.data.objects["CAM_Main"]
    key = bpy.data.objects["KEY_Gliese163"]
    fill = bpy.data.objects["FILL_Sky"]
    star = bpy.data.objects["STAR_Gliese163"]
    before = camera_state(cam, key, star, fill)
    ter_sig = terrain_sig()
    n_sc = sum(1 for o in bpy.data.objects if o.name.startswith(("SC_", "ROCK_")))

    t.build_profiles()
    t.build_layout()
    t.TER_OBJS[:] = [o for o in bpy.data.objects if o.name.startswith("TER_")]
    t.setup_render(scene, args.samples)

    guide = bpy.data.objects.get("GUIDE_LavaPath")          # cinta guía de fase 2, sustituida por LAVA_River
    if guide is not None:
        bpy.data.objects.remove(guide, do_unlink=True)
    mg = bpy.data.materials.get("M_GUIDE_Lava")
    if mg is not None and mg.users == 0:
        bpy.data.materials.remove(mg)
    coll = bpy.data.collections.get(COLL_LAVA)
    if coll is None:
        coll = bpy.data.collections.new(COLL_LAVA)
        scene.collection.children.link(coll)

    bpy.context.view_layer.update()
    SCN["scene"] = scene
    SCN["dg"] = bpy.context.evaluated_depsgraph_get()
    t0 = time.time()
    mat = build_lava_material()
    river_geo(mat, coll)
    print("RIO OK", flush=True)

    system("R1", [(420, 2250), (330, 2270), (230, 2190), (130, 2130), (40, 2110), (-30, 2145), (-62, 2185)],
           (-60, 1905), 40, 46, 1, coll, mat)
    system("R2", [(430, 2200), (330, 2090), (240, 1960), (195, 1780), (165, 1600), (140, 1450), (88, 1392)],
           (-75, 1345), 45, 40, 2, coll, mat)
    system("L1", [(-760, 3300), (-660, 3100), (-590, 2900), (-540, 2760), (-505, 2700)], (-385, 2670), 50, 50, 3,
           coll, mat)
    r3_geo(mat, coll)
    GROUPS["plain"] = [o for o in coll.objects if o.name.startswith(("LAVA_Plain", "LAVA_River_R3", "LAVA_Fan"))]
    GROUPS["cascada"] = [o for o in coll.objects if o.name.startswith("LAVA_Cascade")]
    log["t_rios_s"] = round(time.time() - t0, 1)
    print("RIOS OK", flush=True)

    t0 = time.time()
    plan = volcano_plan(Vector(cam.location), log)
    volcano_geo(plan, mat, coll)
    log["t_volcan_s"] = round(time.time() - t0, 1)
    print("VOLCANES", log["volcanes"], flush=True)

    t0 = time.time()
    rng = random.Random(f1.SEED + 400 + args.seed)
    fg_cracks(mat, coll, log, rng, Vector(cam.location))
    fg_vents(mat, coll, log, rng, Vector(cam.location))
    log["t_primer_plano_s"] = round(time.time() - t0, 1)
    print("PRIMER PLANO", log["grietas"], "grietas", log["vents"], "vents", flush=True)

    # comprobaciones
    bpy.context.view_layer.update()
    SCN["dg"] = bpy.context.evaluated_depsgraph_get()
    lava = [o for o in coll.objects]
    log["n_objetos_lava"] = len(lava)
    log["normales_arriba"] = normals_up_check(lava)
    log["altura_rio_y_meseta"] = height_check(GROUPS["river"][:1] + GROUPS["plain"])
    log["altura_cascadas"] = height_check(GROUPS["cascada"])
    # ríos y mesetas: 0.05-3 m sobre el suelo; cascadas: caen por el vacío del cañón, sólo cuenta que no entren en roca
    log["fuera_total"] = (sum(v["fuera"] for v in log["altura_rio_y_meseta"].values())
                          + sum(v["enterrados"] for v in log["altura_cascadas"].values()))
    log["primer_plano_sobresale_m"] = {o.name: protrusion(o) for o in GROUPS["fg"]}
    log["primer_plano_altura_m"] = {o.name: round(float(np.ptp(mesh_world(o)[:, 2])), 2) for o in GROUPS["fg"]}
    cov, tot, px = coverage(scene, SCN["dg"], cam, 1280, 720, 4)
    log["cobertura_camara_pct"] = cov
    log["cobertura_total_pct"] = tot
    log["cascadas_pixeles"] = {k: px.get(k, 0) for k in ("LAVA_Cascade_R1", "LAVA_Cascade_R2", "LAVA_Cascade_L1")}
    log["camara_luces_iguales"] = before == camera_state(cam, key, star, fill)
    log["terreno_sin_cambios"] = terrain_sig() == ter_sig
    log["sc_rock_count"] = [n_sc, sum(1 for o in bpy.data.objects if o.name.startswith(("SC_", "ROCK_")))]

    if args.save:
        tex_out = os.path.join(out, "texturas")
        os.makedirs(tex_out, exist_ok=True)
        src_tex = os.path.join(os.path.dirname(os.path.abspath(args.inp)), "texturas")
        for fn in os.listdir(src_tex):
            shutil.copy2(os.path.join(src_tex, fn), os.path.join(tex_out, fn))
        for im in bpy.data.images:
            if im.source == "FILE":
                im.filepath = "//texturas/" + os.path.basename(im.filepath)
        blend_path = os.path.join(out, "gliese_163b_fase3_v002.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path, relative_remap=False)
        log["blend_MB"] = round(os.path.getsize(blend_path) / 1e6, 1)
        assert log["blend_MB"] < 250.0, "blend demasiado grande"
        tex_ok = [im.filepath.startswith("//texturas/") and
                  os.path.exists(os.path.join(out, "texturas", os.path.basename(im.filepath)))
                  for im in bpy.data.images if im.source == "FILE"]
        log["texturas_relativas_ok"] = [sum(tex_ok), len(tex_ok)]
        assert tex_ok and all(tex_ok), "texturas no relativas o ausentes"
        print("BLEND GUARDADO", blend_path, log["blend_MB"], "MB", flush=True)

    # renders
    scene.camera = cam
    if want("main"):
        t.render_to(scene, os.path.join(out, "f3_main.png"), args.samples)
        if not args.quick:
            mask = os.path.join(out, "_mask_rio.png")
            river_mask_render(scene, mask, GROUPS["river"])
            log["pixeles_rio"] = river_pixel_stats(os.path.join(out, "f3_main.png"), mask)
            os.remove(mask)
        if args.ref and os.path.exists(args.ref):
            compose(os.path.join(out, "cmp_lamina7.png"), args.ref, os.path.join(out, "f3_main.png"))
    tmp_data = bpy.data.cameras.new("TMP_Detail_Cam")
    tmp_data.lens = 35.0
    tmp_data.sensor_width = 36.0
    tmp_data.clip_end = 60000.0
    tmp = bpy.data.objects.new("TMP_Detail_Cam", tmp_data)
    scene.collection.objects.link(tmp)
    scene.camera = tmp
    det = max(16, args.samples // 2)
    if want("canyon"):
        tmp.location = (float(t.cx_v(np.array(560.0))) - 15.0, 560.0, -40.0)
        tgt = Vector((float(t.cx_v(np.array(900.0))), 1400.0, -90.0))
        tmp.rotation_euler = (tgt - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
        t.render_to(scene, os.path.join(out, "f3_detail_canyon.png"), det)
    if want("fg"):
        tmp_data.lens = 30.0
        tmp.location = (0.0, 4.0, 217.0)
        tgt = Vector((0.0, 300.0, 217.0 - 296.0 * math.tan(math.radians(17.0))))
        tmp.rotation_euler = (tgt - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
        t.render_to(scene, os.path.join(out, "f3_detail_fg.png"), det)
        tmp_data.lens = 35.0
    if want("cascada"):
        ob = bpy.data.objects["LAVA_Cascade_R1"]
        V = mesh_world(ob)
        ym = float(V[:, 1].mean())
        mid = Vector(V[len(V) // 2])
        tmp.location = (float(t.cx_v(np.array(ym - 280.0))), ym - 280.0, -95.0)
        tmp.rotation_euler = (mid - tmp.location).normalized().to_track_quat("-Z", "Y").to_euler()
        t.render_to(scene, os.path.join(out, "f3_detail_cascada.png"), det)
    scene.camera = cam
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.cameras.remove(tmp_data)
    log["tiempo_total_s"] = round(time.time() - T0, 1)

    with open(os.path.join(out, "fase3_checks.json"), "w", encoding="utf-8") as fh:
        json.dump(log, fh, ensure_ascii=False, indent=1, default=str)
    print("FASE3 JSON " + json.dumps(log, ensure_ascii=False, default=str), flush=True)
    assert log["camara_luces_iguales"], "cámara, estrella, KEY o FILL distintos de fase 2"
    assert log["terreno_sin_cambios"], "el terreno de fase 2 ha cambiado"
    assert log["fuera_total"] == 0, "cintas flotando o enterradas"
    # coladas y grietas: sus pliegues en curvas se miden y se informan (no se fuerzan)
    assert min(v for k, v in log["normales_arriba"].items() if not k.startswith(("LAVA_Flow", "LAVA_Crack"))) > 0.98, \
        "normales invertidas"
    assert max(log["primer_plano_sobresale_m"].values()) <= 0.3, "lava del primer plano sobresale más de 0.3 m"
    assert all(h <= 1.5 for h in log["primer_plano_altura_m"].values()), "grieta o foco con más de 1.5 m de desnivel"
    assert 6 <= log["grietas"] <= 10 and log["vents"] == 2, "grietas o vents insuficientes"
    assert all(v >= 150 for v in log["cascadas_pixeles"].values()), "cascada con menos de 150 píxeles"


if __name__ == "__main__":
    main()
