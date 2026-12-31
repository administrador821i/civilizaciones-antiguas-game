import bpy, numpy as np, sys
from mathutils import Vector
sys.path.insert(0,'/tmp/hull')
L=np.load('/tmp/hull/sil0.npy'); F=np.load('/tmp/hull/sil1.npy')
s=2.60/196.0
bx0,bx1,by0,by1=6,202,33,209      # bbox lateral (px)
cxF=261
def P(fx,fy):   # fracción de la lateral -> metros (x largo, z alto)
    px=bx0+fx*(bx1-bx0); py=by0+fy*(by1-by0)
    return ((px-104)*s, 0.0, (by1-py)*s)
def half_w(z):  # semiancho desde la frontal a esa altura
    py=int(round(by1-z/s)); py=min(max(py,0),F.shape[0]-1)
    xs=np.where(F[py])[0]
    return min(((xs.max()-xs.min())/2)*s,0.42) if xs.size>2 else 0.08
J={ # articulaciones (fracciones de la silueta lateral)
 'hocico':(0.99,0.42),'craneo':(0.91,0.26),'nuca':(0.80,0.31),'cuello':(0.72,0.40),
 'cruz':(0.62,0.38),'lomo':(0.44,0.40),'grupa':(0.22,0.40),
 'cola1':(0.12,0.42),'cola2':(0.07,0.55),'cola3':(0.02,0.72),
 'hombroD':(0.67,0.50),'codoD':(0.65,0.74),'rodillaD':(0.65,0.88),'pezunaD':(0.64,1.0),
 'caderaD':(0.24,0.50),'rodillaT':(0.22,0.74),'corvejonD':(0.18,0.88),'pezunaT':(0.17,1.0),
}
bpy.ops.wm.read_factory_settings(use_empty=True)
pos={k:Vector(P(*v)) for k,v in J.items()}
me=bpy.data.meshes.new('ciervo'); ob=bpy.data.objects.new('ciervo',me); bpy.context.scene.collection.objects.link(ob)
names=list(J.keys()); idx={n:i for i,n in enumerate(names)}
me.from_pydata([tuple(pos[n]) for n in names],[],[])
edges=[('hocico','craneo'),('craneo','nuca'),('nuca','cuello'),('cuello','cruz'),('cruz','lomo'),('lomo','grupa'),
 ('grupa','cola1'),('cola1','cola2'),('cola2','cola3'),
 ('cruz','hombroD'),('hombroD','codoD'),('codoD','rodillaD'),('rodillaD','pezunaD'),
 ('grupa','caderaD'),('caderaD','rodillaT'),('rodillaT','corvejonD'),('corvejonD','pezunaT')]
me.edges.add(len(edges)); me.edges.foreach_set('vertices',[v for e in edges for v in (idx[e[0]],idx[e[1]])])
ob.modifiers.new('Skin','SKIN'); 

bpy.context.view_layer.objects.active=ob; ob.select_set(True)
# radios: ancho desde la frontal, alto desde la lateral
R={'hocico':(0.06,0.06),'craneo':(0.12,0.13),'nuca':(0.14,0.15),'cuello':(0.17,0.20),
 'cruz':(0.30,0.30),'lomo':(0.30,0.30),'grupa':(0.26,0.29),'cola1':(0.07,0.07),'cola2':(0.05,0.05),'cola3':(0.02,0.02),
 'hombroD':(0.10,0.12),'codoD':(0.07,0.07),'rodillaD':(0.06,0.06),'pezunaD':(0.05,0.04),
 'caderaD':(0.11,0.12),'rodillaT':(0.06,0.06),'corvejonD':(0.05,0.05),'pezunaT':(0.05,0.04)}
for n in names:
    ob.data.skin_vertices[0].data[idx[n]].radius=R[n]
ob.modifiers['Skin'].use_smooth_shade=True
sub=ob.modifiers.new('Subsurf','SUBSURF'); sub.levels=2; sub.render_levels=2
bpy.ops.object.modifier_apply(modifier='Skin') if False else None
bpy.context.view_layer.update()
bpy.ops.object.modifier_apply(modifier='Skin')
bpy.ops.object.modifier_apply(modifier='Subsurf')
print('verts',len(me.vertices),'faces',len(me.polygons))
bpy.ops.export_scene.gltf(filepath='/tmp/skel/ciervo_skel_mesh.glb',export_format='GLB',use_selection=False)
print('OK')
