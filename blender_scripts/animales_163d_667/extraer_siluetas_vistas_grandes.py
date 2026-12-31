import numpy as np
from PIL import Image
from scipy import ndimage as ndi
src='/root/.claude/uploads/c090d1f8-a94e-59bd-b72a-6e8dc9eea3eb/f92e63c4-897f6af8-ec8e-42c8-a97f-75326d0ef42a.webp'
im=Image.open(src).convert('RGB'); W,H=im.size; sx,sy=W/2000,H/1125
REG={'lat':(95,165,740,690),'fro':(765,165,1090,690),'top':(1200,150,1525,700)}
out=[]
for k,(x0,y0,x1,y1) in REG.items():
    a=np.asarray(im.crop((int(x0*sx),int(y0*sy),int(x1*sx),int(y1*sy)))).astype(np.float32)
    g=a.mean(-1)
    bgv=np.median(np.concatenate([g[:4].ravel(),g[-4:].ravel(),g[:,:4].ravel(),g[:,-4:].ravel()]))
    m=np.abs(g-bgv)>22
    m=ndi.binary_opening(m,iterations=3); m=ndi.binary_fill_holes(m)
    lab,n=ndi.label(m); s=ndi.sum(m,lab,range(1,n+1)); m=lab==(np.argmax(s)+1)
    ys,xs=np.where(m)
    print(k,'bg',round(float(bgv)),'bbox px',xs.min(),ys.min(),xs.max(),ys.max(),'size',xs.max()-xs.min(),ys.max()-ys.min())
    np.save(f'{k}.npy',m)
    out.append(Image.fromarray((m*255).astype(np.uint8)).convert('RGB'))
W2=sum(o.width for o in out)+20*2; H2=max(o.height for o in out)
c=Image.new('RGB',(W2,H2),(40,0,40)); x=0
for o in out: c.paste(o,(x,0)); x+=o.width+20
c.save('masks_preview.png'); print('ok')
