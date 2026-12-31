import bpy, sys, math
glb, out = sys.argv[sys.argv.index('--')+1:sys.argv.index('--')+3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
from mathutils import Vector
objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
mn=Vector((1e9,)*3); mx=Vector((-1e9,)*3)
for o in objs:
    for c in o.bound_box:
        w=o.matrix_world@Vector(c); mn=Vector(min(a,b) for a,b in zip(mn,w)); mx=Vector(max(a,b) for a,b in zip(mx,w))
ctr=(mn+mx)/2; size=mx-mn
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('cam',cam); bpy.context.scene.collection.objects.link(co)
bpy.context.scene.camera=co
d=max(size)*1.9
co.location=ctr+Vector((d*0.55,-d*0.85,d*0.35)); 
t=co.constraints.new('TRACK_TO'); tgt=bpy.data.objects.new('t',None); tgt.location=ctr; bpy.context.scene.collection.objects.link(tgt)
t.target=tgt; t.track_axis='TRACK_NEGATIVE_Z'; t.up_axis='UP_Y'
sun=bpy.data.lights.new('s','SUN'); sun.energy=3.5; so=bpy.data.objects.new('s',sun); so.rotation_euler=(math.radians(55),0,math.radians(35)); bpy.context.scene.collection.objects.link(so)
fill=bpy.data.lights.new('f','AREA'); fill.energy=400; fo=bpy.data.objects.new('f',fill); fo.location=ctr+Vector((-3,-3,2)); bpy.context.scene.collection.objects.link(fo)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=48; sc.cycles.use_denoising=True
sc.render.resolution_x=900; sc.render.resolution_y=900; sc.render.film_transparent=False
w=sc.world or bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bg=w.node_tree.nodes['Background']; bg.inputs['Color'].default_value=(0.04,0.08,0.14,1); bg.inputs['Strength'].default_value=0.6
sc.render.image_settings.file_format='PNG'; sc.render.filepath=out
bpy.ops.render.render(write_still=True); print('RENDER', out, [round(x,2) for x in size])
