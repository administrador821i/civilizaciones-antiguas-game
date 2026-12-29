"""Descarga modelos (m:), texturas (t:) y cielos (h:nombre:res) CC0 de polyhaven.com a ./ph
   Orden: 00 descarga, 01 atlas de hojas, 02 arquitectura, 03 vegetación, 04 texturas."""
import json,subprocess,sys,os,concurrent.futures as cf
def files(a): return json.loads(subprocess.run(['curl','-s','-m','40',f'https://api.polyhaven.com/files/{a}'],capture_output=True).stdout)
jobs=[]
def get(u,p):
    os.makedirs(os.path.dirname(p),exist_ok=True)
    if not os.path.exists(p): subprocess.run(['curl','-s','-f','-m','200','-o',p,u],check=True)
def model(a,res='1k'):
    f=files(a)['gltf'][res]['gltf']; jobs.append((f['url'],f'ph/m/{a}/{a}.gltf'))
    for k,v in f['include'].items(): jobs.append((v['url'],f'ph/m/{a}/{k}'))
def tex(a,res='2k'):
    f=files(a)
    for m,n in (('Diffuse','diff'),('nor_gl','nor'),('Rough','rough'),('Displacement','disp'),('AO','ao')):
        if m in f and 'jpg' in f[m][res]: jobs.append((f[m][res]['jpg']['url'],f'ph/t/{a}_{n}.jpg'))
def hdri(a,res): jobs.append((files(a)['hdri'][res]['hdr']['url'],f'ph/h/{a}_{res}.hdr'))
for s in sys.argv[1:]:
    k,a,*r=s.split(':'); {'m':model,'t':tex,'h':hdri}[k](a,*r)
with cf.ThreadPoolExecutor(12) as ex:
    for r in ex.map(lambda j:get(*j),jobs):pass
