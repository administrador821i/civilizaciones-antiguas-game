import numpy as np
from PIL import Image
from scipy import ndimage as ndi
src='/root/.claude/uploads/c090d1f8-a94e-59bd-b72a-6e8dc9eea3eb/f92e63c4-897f6af8-ec8e-42c8-a97f-75326d0ef42a.webp'
im=Image.open(src).convert('RGB'); W,H=im.size; sx,sy=W/2000,H/1125
x0,y0,x1,y1=[int(v) for v in (375*sx,790*sy,890*sx,1025*sy)]
a=np.asarray(im.crop((x0,y0,x1,y1))).astype(np.int32)
dark=a.sum(-1)<30
m=ndi.binary_closing(dark,iterations=4); m=ndi.binary_fill_holes(m)
lab,n=ndi.label(m); sizes=ndi.sum(m,lab,range(1,n+1))
order=np.argsort(-sizes)[:3]
comps=[]
for i in order:
    c=lab==(i+1); ys,xs=np.where(c); comps.append((xs.min(),xs.max(),ys.min(),ys.max(),int(c.sum()),c))
comps.sort(key=lambda t:t[0])
for k,(xa,xb,ya,yb,area,c) in enumerate(comps):
    print('sil',k,'x',xa,xb,'y',ya,yb,'w',xb-xa,'h',yb-ya,'area',area)
    np.save(f'sil{k}.npy',c)
prev=np.zeros(a.shape[:2]+(3,),np.uint8)
for k,(_,_,_,_,_,c) in enumerate(comps): prev[c]=[255,255,255]
Image.fromarray(prev).save('sil_preview.png'); print('done', a.shape)
