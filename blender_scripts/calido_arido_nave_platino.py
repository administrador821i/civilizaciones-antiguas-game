import bpy
import bmesh
import math
import os
import tempfile
import numpy as np
from mathutils import Vector

OUT_DIR = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\calido_arido"
os.makedirs(OUT_DIR, exist_ok=True)

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_laminated_platinum_tex(name, size=512):
    """Brushed laminated metallic platinum-silver hull texture with crisp panel seams & rivets."""
    arr = np.zeros((size, size, 4), dtype=np.float32)
    y = np.linspace(0, 1, size)[:, None]
    x = np.linspace(0, 1, size)[None, :]

    # Fine horizontal brushed aluminum/platinum grain
    rng = np.random.default_rng(42)
    brush = rng.normal(0.0, 0.018, (size, 1)) + rng.normal(0.0, 0.008, (size, size))
    # Subtle laminated metallic bands (alternating brushed platinum sheen)
    band = ((np.floor(y * 8) + np.floor(x * 4)) % 2) * 0.055
    base = np.clip(0.82 + band + brush, 0.62, 0.96)

    # Crisp dark panel seams (laminated armor plating)
    seam_h = (np.abs((y * 8) - np.round(y * 8)) < 0.018)
    seam_v = (np.abs((x * 4) - np.round(x * 4)) < 0.014)
    seam = seam_h | seam_v
    base = np.where(seam, base * 0.42, base)

    # Cool platinum-silver tint (slightly bluish-silver)
    arr[:, :, 0] = np.clip(base * 0.96, 0, 1)
    arr[:, :, 1] = np.clip(base * 0.98, 0, 1)
    arr[:, :, 2] = np.clip(base * 1.03, 0, 1)
    arr[:, :, 3] = 1.0

    tmp = os.path.join(tempfile.gettempdir(), f"{name}.png")
    img = bpy.data.images.new(name, width=size, height=size, alpha=True)
    img.pixels.foreach_set(arr.ravel())
    img.filepath_raw = tmp
    img.file_format = 'PNG'
    img.save()
    img.reload()
    img.pack()
    return img

def make_mat(name, base_col, metallic=0.82, roughness=0.22, tex_img=None, emission=None, emit_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*base_col, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = 0.35 if metallic > 0.5 else 0.0
    if tex_img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = tex_img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if emission is not None and emit_str > 0:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emit_str
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def add_loft(bm, sections, cap=True):
    rings = []
    for pts in sections:
        rings.append([bm.verts.new(Vector(p)) for p in pts])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        n = len(r0)
        for j in range(n):
            jn = (j + 1) % n
            try:
                bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            except ValueError:
                pass
    if cap and len(rings) >= 2:
        for ring, rev in ((rings[0], True), (rings[-1], False)):
            c = sum((v.co for v in ring), Vector()) / len(ring)
            cv = bm.verts.new(c)
            n = len(ring)
            for j in range(n):
                jn = (j + 1) % n
                try:
                    bm.faces.new((cv, ring[jn], ring[j]) if rev else (cv, ring[j], ring[jn]))
                except ValueError:
                    pass

def build_box_mesh(name, size, loc, mat, rot=(0, 0, 0), bevel=0.08):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh); bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc; obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj

def build_platinum_ship():
    clear_scene()
    plat_tex = make_laminated_platinum_tex("Platinum_Laminated_Hull", 512)

    # Laminated platinum-silver armor, polished chrome ribs, dark titanium frame, smoked canopy, cyan thrusters
    mat_plat = make_mat("Hull_Platinum", (0.86, 0.89, 0.94), metallic=0.80, roughness=0.22, tex_img=plat_tex)
    mat_chrome = make_mat("Trim_Chrome", (0.92, 0.94, 0.98), metallic=0.90, roughness=0.14)
    mat_dark = make_mat("Chassis_Titanium", (0.22, 0.25, 0.30), metallic=0.65, roughness=0.38)
    mat_amber = make_mat("Accent_Amber", (0.88, 0.44, 0.16), metallic=0.45, roughness=0.30)
    mat_glass = make_mat("Canopy_SmokedGlass", (0.14, 0.22, 0.30), metallic=0.20, roughness=0.08)
    mat_engine = make_mat("Engine_CyanGlow", (0.65, 0.90, 1.0), metallic=0.1, roughness=0.15, emission=(0.55, 0.88, 1.0), emit_str=4.5)

    objs = []

    # 1) Main Sleek Laminated Fuselage (L = 22.0m along +Y nose -> -Y tail, W = 5.4m, H = 3.2m)
    bm = bmesh.new()
    # Cross-section profile (8 pts octagon beveled) lofted from tail (-10.5) to sleek nose (+11.5)
    stations = [
        (-10.2, 2.2, 1.15, 0.3),
        (-7.0,  2.8, 1.55, 0.5),
        (-2.0,  3.1, 1.72, 0.6),
        ( 3.5,  2.5, 1.48, 0.5),
        ( 7.8,  1.6, 0.95, 0.35),
        (11.2,  0.65, 0.42, 0.15),
    ]
    secs = []
    for y, wx, hz, zc in stations:
        pts = [
            (-wx, y, zc - hz * 0.25),
            (-wx * 0.62, y, zc - hz * 0.85),
            ( wx * 0.62, y, zc - hz * 0.85),
            ( wx, y, zc - hz * 0.25),
            ( wx * 0.82, y, zc + hz * 0.55),
            ( wx * 0.38, y, zc + hz),
            (-wx * 0.38, y, zc + hz),
            (-wx * 0.82, y, zc + hz * 0.55),
        ]
        secs.append(pts)
    add_loft(bm, secs, cap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Box-project UVs cleanly
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            co = loop.vert.co
            if abs(n.z) >= max(abs(n.x), abs(n.y)):
                loop[uv].uv = (co.x * 0.14, co.y * 0.14)
            else:
                loop[uv].uv = (co.y * 0.14, co.z * 0.22)
    mesh = bpy.data.meshes.new("Ship_Fuselage_Mesh")
    bm.to_mesh(mesh); bm.free()
    fuse = bpy.data.objects.new("Ship_Fuselage", mesh)
    fuse.data.materials.append(mat_plat)
    bpy.context.collection.objects.link(fuse)
    objs.append(fuse)

    # 2) Swept Laminated Delta Wings (wingspan 18.5m total: x = +-9.25)
    for side in (-1.0, 1.0):
        bm_w = bmesh.new()
        w_secs = [
            (side * 2.2, -7.8, 0.4, 7.6, 0.48),
            (side * 5.6, -6.4, 0.3, 5.2, 0.34),
            (side * 9.25, -4.8, 0.15, 2.4, 0.16),
        ]
        w_rings = []
        for x, yc, zc, chord, th in w_secs:
            w_rings.append([
                (x, yc - chord * 0.45, zc - th * 0.4),
                (x, yc + chord * 0.55, zc),
                (x, yc - chord * 0.45, zc + th * 0.6),
                (x, yc - chord * 0.62, zc + th * 0.1),
            ])
        add_loft(bm_w, w_rings, cap=True)
        bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
        uv = bm_w.loops.layers.uv.verify()
        for f in bm_w.faces:
            for loop in f.loops:
                loop[uv].uv = (loop.vert.co.x * 0.16, loop.vert.co.y * 0.16)
        wm = bpy.data.meshes.new(f"Wing_{side}_Mesh")
        bm_w.to_mesh(wm); bm_w.free()
        wobj = bpy.data.objects.new(f"Ship_Wing_{'L' if side < 0 else 'R'}", wm)
        wobj.data.materials.append(mat_plat)
        bpy.context.collection.objects.link(wobj)
        objs.append(wobj)

        # Chrome laminated leading-edge armor plates + side intake nacelles
        objs.append(build_box_mesh(f"Chrome_Plate_{side}", (3.4, 0.55, 0.22), (side * 5.0, -2.5, 0.52), mat_chrome, rot=(0, 0, side * -0.32), bevel=0.04))
        objs.append(build_box_mesh(f"Intake_{side}", (1.35, 5.8, 1.05), (side * 3.1, -1.5, 0.45), mat_dark, bevel=0.10))
        objs.append(build_box_mesh(f"Accent_{side}", (1.42, 0.9, 0.35), (side * 3.1, 1.1, 0.65), mat_amber, bevel=0.04))

    # 3) Laminated Spine Dorsal Ribs (Platinum/Chrome layered plates)
    for idx, yp in enumerate([-6.5, -4.0, -1.5, 1.0]):
        objs.append(build_box_mesh(f"Dorsal_Laminate_{idx}", (2.4 - idx * 0.2, 1.8, 0.24), (0, yp, 2.28 - idx * 0.06), mat_chrome, bevel=0.05))

    # 4) Smoked Glass Fighter Canopy
    bm_c = bmesh.new()
    bmesh.ops.create_uvsphere(bm_c, u_segments=20, v_segments=12, radius=1.0)
    for v in bm_c.verts:
        v.co.x *= 1.18
        v.co.y *= 3.4
        v.co.z = max(0.0, v.co.z * 0.95)
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    cm = bpy.data.meshes.new("Canopy_Mesh")
    bm_c.to_mesh(cm); bm_c.free()
    canopy = bpy.data.objects.new("Ship_Canopy", cm)
    canopy.location = (0, 3.8, 1.55)
    canopy.data.materials.append(mat_glass)
    bpy.context.collection.objects.link(canopy)
    objs.append(canopy)

    # 5) Twin Rear Thruster Nozzles + Cool Cyan Plasma Glow
    for side in (-1.0, 1.0):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.92, depth=2.6, location=(side * 1.45, -10.4, 0.55), rotation=(math.pi / 2, 0, 0))
        noz = bpy.context.active_object
        noz.name = f"Thruster_Nozzle_{side}"
        noz.data.materials.append(mat_dark)
        objs.append(noz)

        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.68, depth=0.35, location=(side * 1.45, -11.6, 0.55), rotation=(math.pi / 2, 0, 0))
        glow = bpy.context.active_object
        glow.name = f"Thruster_Glow_{side}"
        glow.data.materials.append(mat_engine)
        objs.append(glow)

    # Set smooth shading on curved parts
    for o in objs:
        for p in o.data.polygons:
            p.use_smooth = True

    # Export LOD0
    bpy.ops.object.select_all(action='SELECT')
    lod0 = os.path.join(OUT_DIR, "nave_calido_arido_lod0.glb")
    bpy.ops.export_scene.gltf(filepath=lod0, export_format='GLB', use_selection=True, export_materials='EXPORT', export_yup=True)

    # Export LOD1 (decimated)
    for o in objs:
        if len(o.data.polygons) > 60:
            mod = o.modifiers.new("Dec", 'DECIMATE')
            mod.ratio = 0.45
    lod1 = os.path.join(OUT_DIR, "nave_calido_arido_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=lod1, export_format='GLB', use_selection=True, export_materials='EXPORT', export_yup=True)

    print(f"PLATINUM_SHIP_OK lod0_kb={os.path.getsize(lod0)/1024:.1f} lod1_kb={os.path.getsize(lod1)/1024:.1f}")

if __name__ == "__main__":
    build_platinum_ship()
