import json,struct,io
import numpy as np
from PIL import Image
import sys
f=sys.argv[1] if len(sys.argv)>1 else 'data/weapons/weapons.glb'
b=open(f,'rb').read()
n=struct.unpack('<I',b[12:16])[0]
j=json.loads(b[20:20+n]); bin_=b[20+n+8:]
def acc(i):
    a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']]
    ct={5126:'f4',5123:'u2',5125:'u4'}[a['componentType']];nc={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    s=bv.get('byteOffset',0)+a.get('byteOffset',0)
    return np.frombuffer(bin_,dtype=ct,count=a['count']*nc,offset=s).reshape(-1,nc)
p=j['meshes'][0]['primitives'][0]
pos=acc(p['attributes']['POSITION']);uv=acc(p['attributes']['TEXCOORD_0']);idx=acc(p['indices']).reshape(-1,3)
bv=j['bufferViews'][j['images'][1]['bufferView']]
tex=Image.open(io.BytesIO(bin_[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB');pass
par=list(range(len(pos)))
def find(x):
    while par[x]!=x: par[x]=par[par[x]];x=par[x]
    return x
key={}
for i,v in enumerate(map(tuple,np.round(pos,5))):
    key.setdefault(v,i)
    if key[v]!=i: par[find(i)]=find(key[v])
for t in idx: par[find(t[1])]=find(t[0]);par[find(t[2])]=find(t[0])
comp={}
for t in idx: comp.setdefault(find(t[0]),[]).append(t)
comps=sorted(comp.values(),key=lambda ts:np.unique(np.array(ts).ravel()).size and pos[np.unique(np.array(ts).ravel())][:,0].min())
W=1100;H=560;sheet=Image.new('RGB',(W,H),'white')
from PIL import ImageDraw
d=ImageDraw.Draw(sheet)
tw,th=tex.size;ta=np.asarray(tex)
S=1000
for k,ts in enumerate(comps):
    for t in ts:
        P=pos[t];U=uv[t]
        col=ta[min(th-1,int(U[:,1].mean()*th)),min(tw-1,int(U[:,0].mean()*tw))]
        pts=[(50+(q[0]+0.5)*S, H-30-q[1]*S) for q in P]
        d.polygon(pts,fill=tuple(int(c) for c in col))
    vs=np.unique(np.array(ts).ravel());mn=pos[vs].min(0)
    d.text((50+(mn[0]+0.5)*S,H-30),str(k),fill='red')
pass;print(len(comps))
for k,ts in enumerate(comps):
    vs=np.unique(np.array(ts).ravel());P=pos[vs];print(k,len(ts),np.round(P.min(0),2),np.round(P.max(0),2))

# ---- export one glb per weapon, recentred on its own bounds (grip axis left to the game), sharing the atlas texture
import os
names={0:'pistol',1:'fists',2:'bat',3:'smg',4:'baton',5:'spike_strip_a',7:'spike_strip_b',6:'paintball_gun',11:'shotgun',12:'c4',13:'smoke_grenade',14:'rocket_launcher',15:'grenade'}
nrm=acc(p['attributes']['NORMAL']) if 'NORMAL' in p['attributes'] else None
out='data/weapons/split'; os.makedirs(out,exist_ok=True)
buf=io.BytesIO(); tex.save(buf,'JPEG',quality=90); jpg=buf.getvalue()
groups={k:[k] for k in names if k not in (5,7)}; groups[5]=[5,7]; names[5]='spike_strip'
def glb(name,ks):
    ts=np.concatenate([np.array(comps[k]) for k in ks]); vs=np.unique(ts.ravel()); remap={v:i for i,v in enumerate(vs)}
    P=pos[vs].astype('f4'); lo=P.min(0);hi=P.max(0);c=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2],'f4');P=P-c
    I=np.array([[remap[v] for v in t] for t in ts],'u4').ravel().astype('u2' if len(vs)<65535 else 'u4')
    parts=[P.tobytes(),uv[vs].astype('f4').tobytes()]
    if nrm is not None: parts.append(nrm[vs].astype('f4').tobytes())
    parts+= [I.tobytes(),jpg]
    def pad(x): return x+b'\0'*((4-len(x)%4)%4)
    offs=[];o=0;bin_=b''
    for x in parts: offs.append(o);x2=pad(x);bin_+=x2;o+=len(x2)
    bvs=[{'buffer':0,'byteOffset':offs[i],'byteLength':len(parts[i])} for i in range(len(parts))]
    k=2+(nrm is not None)
    at={'POSITION':0,'TEXCOORD_0':1}
    acs=[{'bufferView':0,'componentType':5126,'count':len(vs),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(vs),'type':'VEC2'}]
    if nrm is not None: at['NORMAL']=2;acs.append({'bufferView':2,'componentType':5126,'count':len(vs),'type':'VEC3'})
    acs.append({'bufferView':k,'componentType':5123 if I.dtype==np.uint16 else 5125,'count':len(I),'type':'SCALAR'})
    g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':name,'mesh':0}],
       'meshes':[{'primitives':[{'attributes':at,'indices':len(acs)-1,'material':0}]}],
       'materials':[{'name':'atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.8}}],
       'textures':[{'source':0}],'images':[{'bufferView':k+1,'mimeType':'image/jpeg'}],
       'accessors':acs,'bufferViews':bvs,'buffers':[{'byteLength':len(bin_)}]}
    js=json.dumps(g).encode();js+=b' '*((4-len(js)%4)%4)
    data=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bin_
    open(f'{out}/{name}.glb','wb').write(data)
    print(name,len(vs),len(ts),np.round(hi-lo,2))
for k,ks in groups.items(): glb(names[k],ks)
