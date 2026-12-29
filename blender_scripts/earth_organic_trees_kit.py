"""
Earth Civilizations Organic Trees Kit (Blender 5.3 Headless, 0 credits)
Replaces all primitive/cone tree GLBs across Earth civilizations with realistic organic multi-branch
trunks + irregular multi-cluster foliage canopies + bark/leaf variation (LOD0 + LOD1):
  1. rome/cipres_roma_lod0/1.glb          (Mediterranean Cypress - multi-tier asymmetric clusters)
  2. athens/olivo_acropolis_lod0/1.glb    (Gnarled Greek Olive tree - twisted trunk + silvery-green crown)
  3. tenochtitlan/sauce_ahuejote_lod0/1.glb (Mexican Ahuejote willow - slender columnar clusters)
  4. chichen/selva_maya_arbol_lod0/1.glb  (Maya Ceiba jungle giant - buttress roots + broad canopy)
  5. angkor/angkor_palmera_lod0/1.glb     (Cambodian Sugar Palm - curved ringed trunk + 12 arched fronds)
  6. changan/sauce_bambu_tang_lod0/1.glb  (Tang Weeping Willow / Blossom - graceful arched branches + leaves)
"""
import os, math, random
import bpy
import bmesh
from mathutils import Vector

ASSETS_ROOT = r"G:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets"
BLENDER_OUT = os.path.join(ASSETS_ROOT, "blender")
TEX_WEB = os.path.join(ASSETS_ROOT, "textures", "pbr_real")
BARK_NRM = os.path.join(TEX_WEB, "boulder01_normal.png")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_bark_mat(name, rgb=(0.34, 0.24, 0.16)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88
    bsdf.inputs["Metallic"].default_value = 0.02
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_n = nt.nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(BARK_NRM, check_existing=False)
    img_n.colorspace_settings.name = "Non-Color"
    img_n.reload(); img_n.pack()
    tex_n.image = img_n
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.65
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_leaf_mat(name, rgb, rough=0.74):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def add_curved_branch(name, pts, radii, segs, mat):
    """Create an organic tapered curved trunk or branch from 3D control points."""
    bm = bmesh.new()
    rings = []
    for idx, (pt, r) in enumerate(zip(pts, radii)):
        p = Vector(pt)
        if idx < len(pts) - 1:
            t = (Vector(pts[idx + 1]) - p).normalized()
        else:
            t = (p - Vector(pts[idx - 1])).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        ring = []
        for s in range(segs):
            a = (s / float(segs)) * math.pi * 2.0
            co = p + (u * math.cos(a) + v * math.sin(a)) * r
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def add_organic_cluster(name, loc, radius, scale_xyz, mat, seed=1):
    """Irregular displaced icosphere foliage cluster (organic silhouette, zero geometric cones)."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=radius, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    rng = random.Random(seed)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        p = v.co
        n = math.sin(p.x * 3.1 + seed) * math.cos(p.y * 2.9 - seed * 0.7) * math.sin(p.z * 3.4 + seed * 1.3)
        disp = 1.0 + n * 0.24 + (rng.random() - 0.5) * 0.12
        v.co = Vector((p.x * scale_xyz[0] * disp, p.y * scale_xyz[1] * disp, p.z * scale_xyz[2] * disp))
    bm.to_mesh(ob.data); bm.free()
    for poly in ob.data.polygons:
        poly.use_smooth = True
    ob.data.materials.append(mat)
    return ob


def export_lod(civ, base_name, ratio=0.35):
    out_dir = os.path.join(BLENDER_OUT, civ)
    os.makedirs(out_dir, exist_ok=True)
    p0 = os.path.join(out_dir, f"{base_name}_lod0.glb")
    p1 = os.path.join(out_dir, f"{base_name}_lod1.glb")
    bpy.ops.export_scene.gltf(filepath=p0, export_format="GLB", export_apply=True, export_materials="EXPORT")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and len(o.data.polygons) > 24:
            m = o.modifiers.new("LOD1", "DECIMATE")
            m.ratio = ratio
    bpy.ops.export_scene.gltf(filepath=p1, export_format="GLB", export_apply=True, export_materials="EXPORT")
    print(f"EXPORTED TREE: {civ}/{base_name} -> {os.path.getsize(p0)//1024}KB / {os.path.getsize(p1)//1024}KB")


# ===========================================================================
# 1. ROME: CIPRES MEDITERRANEO ORGANICO (Multi-tier sculpted foliage clusters)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Cyp_Bark", (0.34, 0.24, 0.17))
leaf_dark = make_leaf_mat("Cyp_Dark", (0.14, 0.28, 0.14))
leaf_mid = make_leaf_mat("Cyp_Mid", (0.19, 0.36, 0.17))
leaf_hi = make_leaf_mat("Cyp_Hi", (0.25, 0.43, 0.20))

add_curved_branch("Trunk", [(0, 0, -0.25), (0.04, 0, 1.4), (-0.03, 0.04, 3.8), (0.02, -0.02, 7.2)], [0.24, 0.18, 0.12, 0.04], 8, bark)
tiers = [
    (1.8, 0.92, 1.25), (2.8, 0.96, 1.30), (3.8, 0.88, 1.32),
    (4.8, 0.78, 1.32), (5.8, 0.66, 1.30), (6.7, 0.50, 1.28),
    (7.5, 0.36, 1.25), (8.2, 0.22, 1.20)
]
mats = [leaf_dark, leaf_mid, leaf_hi]
for i, (z, r, sy) in enumerate(tiers):
    for j in range(3 if i < 6 else 1):
        a = i * 1.7 + j * 2.09
        off = 0.22 * r if i < 6 else 0.0
        add_organic_cluster(f"CypCl_{i}_{j}", (math.cos(a) * off, math.sin(a) * off, z), r * 0.78, (0.95, 0.95, sy), mats[(i + j) % 3], seed=10 + i * 7 + j)
export_lod("rome", "cipres_roma")


# ===========================================================================
# 2. ATHENS: OLIVO DE LA ACROPOLIS (Gnarled trunk + wide silvery-green canopy)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Olv_Bark", (0.38, 0.33, 0.26))
olv_a = make_leaf_mat("Olv_SilverGreen", (0.31, 0.44, 0.27))
olv_b = make_leaf_mat("Olv_DeepGreen", (0.22, 0.36, 0.20))

add_curved_branch("TrunkMain", [(0, 0, -0.25), (0.12, -0.08, 1.1), (-0.06, 0.10, 2.3)], [0.42, 0.30, 0.22], 9, bark)
branches = [
    [(-0.06, 0.10, 2.1), (0.95, 0.65, 3.1), (1.75, 1.05, 3.8)],
    [(-0.06, 0.10, 2.1), (-1.05, 0.55, 3.2), (-1.85, 0.85, 3.9)],
    [(-0.06, 0.10, 2.1), (0.15, -1.05, 3.0), (0.35, -1.85, 3.7)],
    [(-0.06, 0.10, 2.2), (-0.45, -0.75, 3.4), (-0.85, -1.25, 4.3)],
]
for bi, pts in enumerate(branches):
    add_curved_branch(f"Branch_{bi}", pts, [0.18, 0.12, 0.06], 7, bark)
    tip = pts[-1]
    add_organic_cluster(f"OlvLeafA_{bi}", (tip[0], tip[1], tip[2] + 0.35), 1.25, (1.35, 1.25, 0.72), olv_a if bi % 2 == 0 else olv_b, seed=40 + bi * 5)
add_organic_cluster("OlvCrownTop", (0, 0, 4.45), 1.45, (1.40, 1.35, 0.70), olv_a, seed=99)
export_lod("athens", "olivo_acropolis")


# ===========================================================================
# 3. TENOCHTITLAN: SAUCE AHUEJOTE (Slender organic lakeside willow)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Ahu_Bark", (0.32, 0.24, 0.16))
leaf_a = make_leaf_mat("Ahu_GreenA", (0.20, 0.42, 0.19))
leaf_b = make_leaf_mat("Ahu_GreenB", (0.27, 0.50, 0.22))

add_curved_branch("Trunk", [(0, 0, -0.25), (0.06, 0.04, 1.8), (-0.04, -0.05, 4.5), (0.02, 0.03, 7.6)], [0.22, 0.17, 0.11, 0.04], 8, bark)
for i in range(9):
    z = 2.0 + i * 0.72
    r = 0.85 * math.sin((i + 1) / 10.0 * math.pi) + 0.25
    for j in range(2):
        a = i * 2.1 + j * 3.14
        add_organic_cluster(f"AhuCl_{i}_{j}", (math.cos(a) * r * 0.38, math.sin(a) * r * 0.38, z), r * 0.72, (0.9, 0.9, 1.35), leaf_a if (i + j) % 2 == 0 else leaf_b, seed=120 + i * 9 + j)
export_lod("tenochtitlan", "sauce_ahuejote")


# ===========================================================================
# 4. CHICHEN ITZA: CEIBA MAYA (Tropical giant with buttress roots + broad canopy)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Ceiba_Bark", (0.36, 0.31, 0.25))
leaf_a = make_leaf_mat("Ceiba_Deep", (0.15, 0.36, 0.16))
leaf_b = make_leaf_mat("Ceiba_Bright", (0.23, 0.46, 0.19))

add_curved_branch("Trunk", [(0, 0, -0.30), (0.08, -0.06, 2.2), (-0.05, 0.08, 4.8)], [0.58, 0.40, 0.30], 10, bark)
for bi in range(5):
    a = (bi / 5.0) * math.pi * 2.0
    pts = [(0, 0, 4.5), (math.cos(a) * 1.8, math.sin(a) * 1.8, 5.8), (math.cos(a) * 3.2, math.sin(a) * 3.2, 6.7)]
    add_curved_branch(f"CeibaBr_{bi}", pts, [0.24, 0.15, 0.08], 7, bark)
    add_organic_cluster(f"CeibaCan_{bi}", (pts[-1][0], pts[-1][1], pts[-1][2] + 0.4), 1.85, (1.45, 1.35, 0.68), leaf_a if bi % 2 == 0 else leaf_b, seed=200 + bi * 11)
add_organic_cluster("CeibaTop", (0, 0, 7.6), 2.1, (1.55, 1.50, 0.65), leaf_b, seed=299)
export_lod("chichen", "selva_maya_arbol")


# ===========================================================================
# 5. ANGKOR WAT: PALMERA KHMER (Curved ringed trunk + 12 arched palm fronds)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Palm_Bark", (0.40, 0.30, 0.20))
frond_a = make_leaf_mat("Palm_LeafA", (0.20, 0.44, 0.18))
frond_b = make_leaf_mat("Palm_LeafB", (0.27, 0.52, 0.21))

trunk_pts = [(0, 0, -0.25), (0.18, 0.08, 1.8), (0.45, 0.18, 3.8), (0.68, 0.24, 5.8), (0.80, 0.28, 7.4)]
add_curved_branch("PalmTrunk", trunk_pts, [0.28, 0.23, 0.20, 0.17, 0.14], 9, bark)
top = Vector(trunk_pts[-1])
for fi in range(12):
    a = (fi / 12.0) * math.pi * 2.0
    pitch = 0.25 if fi % 2 == 0 else -0.15
    # Curved 3-segment palm frond blade
    dx, dy = math.cos(a), math.sin(a)
    for seg_i, (dist, dz, w, l) in enumerate([(0.85, 0.35 + pitch, 0.42, 1.1), (1.85, 0.12 + pitch * 0.6, 0.34, 1.1), (2.75, -0.55 + pitch * 0.2, 0.20, 1.0)]):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(top.x + dx * dist, top.y + dy * dist, top.z + dz))
        bl = bpy.context.active_object
        bl.name = f"Frond_{fi}_{seg_i}"
        bl.scale = (l, w, 0.05)
        bl.rotation_euler = (0, 0.25 * seg_i - pitch * 0.4, a)
        bpy.ops.object.transform_apply(scale=True)
        bl.data.materials.append(frond_a if fi % 2 == 0 else frond_b)
export_lod("angkor", "angkor_palmera")


# ===========================================================================
# 6. CHANG'AN: SAUCE / CEREZO TANG (Graceful weeping willow with blossom accents)
# ===========================================================================
clear_scene()
bark = make_bark_mat("Tang_Bark", (0.33, 0.24, 0.19))
leaf_w = make_leaf_mat("Tang_Willow", (0.28, 0.50, 0.26))
blossom = make_leaf_mat("Tang_Blossom", (0.86, 0.62, 0.68))

add_curved_branch("Trunk", [(0, 0, -0.25), (0.14, 0.06, 1.4), (-0.08, 0.12, 2.8)], [0.34, 0.25, 0.18], 9, bark)
for bi in range(5):
    a = (bi / 5.0) * math.pi * 2.0 + 0.3
    pts = [(-0.08, 0.12, 2.6), (math.cos(a) * 1.2, math.sin(a) * 1.2, 3.6), (math.cos(a) * 2.2, math.sin(a) * 2.2, 3.1)]
    add_curved_branch(f"TangBr_{bi}", pts, [0.14, 0.09, 0.04], 7, bark)
    add_organic_cluster(f"TangLeaf_{bi}", (pts[-1][0], pts[-1][1], pts[-1][2] - 0.1), 1.15, (1.15, 1.15, 1.35), leaf_w if bi % 3 != 0 else blossom, seed=310 + bi * 7)
add_organic_cluster("TangCrown", (0, 0, 4.3), 1.35, (1.35, 1.30, 0.85), leaf_w, seed=399)
export_lod("changan", "sauce_bambu_tang")

print("ALL_6_ORGANIC_TREES_DONE")
