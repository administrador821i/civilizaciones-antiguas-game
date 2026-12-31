import numpy as np, trimesh
from skimage import measure
from scipy import ndimage as ndi
L=np.load('sil0.npy'); F=np.load('sil1.npy'); T=np.load('sil2.npy')
s=2.60/196.0                       # m por píxel (vista lateral: 196 px = 2,60 m de largo)
cxL,cxF,cxT,cyT,base=104,261,387,123,209
h=0.02; xs=np.arange(-1.45,1.45+h,h); ys=np.arange(-0.90,0.90+h,h); zs=np.arange(0,1.95+h,h)
X,Y,Z=np.meshgrid(xs,ys,zs,indexing='ij')
def samp(M,px,py):
    px=np.round(px).astype(int); py=np.round(py).astype(int)
    ok=(px>=0)&(px<M.shape[1])&(py>=0)&(py<M.shape[0])
    out=np.zeros(px.shape,bool); out[ok]=M[py[ok],px[ok]]; return out
inL=samp(L, cxL+X/s, base-Z/s)
inF=samp(F, cxF+Y/s, base-Z/s)
inT=samp(T, cxT+Y/s, cyT-X/s)
occ=inL&inF&inT
occ=ndi.binary_closing(occ,iterations=2); occ=ndi.binary_fill_holes(occ)
print('voxels',int(occ.sum()),'of',occ.size)
pad=np.pad(occ.astype(np.float32),2)
v,f,_,_=measure.marching_cubes(pad,0.5,spacing=(h,h,h))
v=v-np.array([2*h,2*h,2*h])+np.array([xs[0],ys[0],zs[0]])
m=trimesh.Trimesh(v,f,process=True)
m=trimesh.smoothing.filter_taubin(m,iterations=12)
print('verts',len(m.vertices),'faces',len(m.faces),'bounds',np.round(m.bounds,3).tolist(),'watertight',m.is_watertight)
m.export('/tmp/hull/cuerpo_hull.glb'); print('OK')
