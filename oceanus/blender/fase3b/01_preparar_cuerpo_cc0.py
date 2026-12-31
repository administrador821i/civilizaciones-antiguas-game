import bpy, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath="/home/user/oceanus_work/base_mesh/src/human-base-meshes-bundle-v1.1.0/human_base_meshes_bundle.blend")
src = bpy.data.objects["GEO-body_male_realistic"]
print("SRC", src.dimensions[:], [ (m.type, getattr(m,'levels',None), getattr(m,'total_levels',None)) for m in src.modifiers], len(src.data.vertices))
# Aislar el cuerpo en una escena limpia
for o in list(bpy.data.objects):
    if o is not src:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = src
src.select_set(True)
if src.data.shape_keys:
    src.shape_key_clear()
for m in list(src.modifiers):
    if m.type == 'MULTIRES':
        m.levels = 0; m.sculpt_levels = 0; m.render_levels = 0
        bpy.ops.object.modifier_apply(modifier=m.name)
print("BASE_VERTS", len(src.data.vertices), "DIMS", tuple(round(x,3) for x in src.dimensions))
src.name = "Habitante_Base"
bpy.ops.wm.save_as_mainfile(filepath="/home/user/oceanus_work/base_mesh/base_body.blend")
