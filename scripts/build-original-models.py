"""Build the two original AGROBULL GLBs. Requires Python, Pillow and numpy.
All mesh topology, UVs and clothing are generated here; face albedo source is
an original generated reference packaged alongside the script.
Coordinate convention: Y up, characters face +Z, meters in game units.
"""
from pathlib import Path
import io, math, json, struct, random
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/models'
REF=Image.open(ROOT/'assets-src/face-reference.jpg').convert('RGB')
PI=math.pi

def image_bytes(im): 
    b=io.BytesIO();im.save(b,format='JPEG',quality=90,subsampling=0);return b.getvalue()

# Derive a wraparound texture from the original neutral frontal reference.
# The rear and sides are synthesized so no studio background is baked into the head.
def face_atlas(kind):
    xcenter,top,bottom=(445,5,824) if kind=='walter' else (1329,12,798)
    # Face silhouette excluding ears, sampled at fractions of scalp-to-chin height.
    # x mapping agrees with the varying radii of the sculpted head.
    fractions=np.array([0,.035,.10,.19,.30,.40,.50,.60,.70,.80,.89,.95,1])
    widths=np.array([14,90,158,218,254,260,246,225,215,188,145,92,16]) if kind=='walter' else np.array([16,105,170,225,253,253,239,223,213,179,128,77,16])
    h,w=512,1024
    y=(np.arange(h)+.5)/h
    theta=(np.arange(w)+.5)/w*2*PI-PI
    xs=xcenter+np.interp(y,fractions,widths)[:,None]*np.sin(theta)[None,:]*.94
    ys=top+(bottom-top)*y
    a=np.asarray(REF,dtype=np.float32)
    front=a[np.rint(ys[:,None]).astype(int),np.clip(np.rint(xs).astype(int),0,a.shape[1]-1)]
    # The side palette follows flatter cheek/scalp colors instead of the reference background.
    near=a[np.rint(ys).astype(int),np.clip(np.rint(xcenter+np.interp(y,fractions,widths)*.58).astype(int),0,a.shape[1]-1)]
    skin=np.array([154,107,83] if kind=='walter' else [160,113,88],dtype=float)
    near=near*.36+skin*.64
    if kind=='jesse':
        hair=np.clip((.29-y)/.07,0,1)[:,None]
        near=near*(1-hair)+np.array([49,35,25])*hair
    # Blend smoothly before silhouette; the portrait remains exact around eyes, lips and central face.
    blend=np.clip((np.cos(theta)-.12)/.42,0,1);blend=blend*blend*(3-2*blend)
    rng=np.random.default_rng(88 if kind=='walter' else 91)
    noise=rng.normal(0,1.8,(h,w,1))
    out=near[:,None,:]*(1-blend[None,:,None])+front*blend[None,:,None]+noise
    return image_bytes(Image.fromarray(np.clip(out,0,255).astype('uint8')))

def fabric_atlas():
    n=128;rng=np.random.default_rng(120);yy,xx=np.mgrid[0:n,0:n]
    v=214+5*np.cos(xx*PI)+5*np.cos(yy*PI)+2*np.cos((xx+yy)*PI/2)+rng.normal(0,3,(n,n))
    im=np.repeat(np.clip(v,0,255).astype(np.uint8)[:,:,None],3,axis=2)
    return image_bytes(Image.fromarray(im))

def lin(x):
    x=x/255
    return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4

class Model:
    def __init__(self,kind):
        self.kind=kind;self.mat=[];self.images=[];self.groups={}
    def material(self,name,rgb,rough=.8,metal=0,texture=None):
        p={'baseColorFactor':[*(lin(c) for c in rgb),1],'roughnessFactor':rough,'metallicFactor':metal}
        if texture is not None:
            i=len(self.images);self.images.append(texture);p['baseColorTexture']={'index':i}
        self.mat.append({'name':name,'pbrMetallicRoughness':p});return len(self.mat)-1
    def add(self,mat,vs,uv,fs):
        # Merge geometry by material. This keeps a full character below ~13 draw calls.
        g=self.groups.setdefault(mat,[[],[],[]]);off=len(g[0]);g[0].extend(vs);g[1].extend(uv);g[2].extend(tuple(off+k for k in f) for f in fs)
    def rings(self,mat,rings,segments=20,uvscale=1):
        vs=[];uv=[];fs=[]
        for j,(center,xaxis,zaxis,rx,rz) in enumerate(rings):
            center=np.array(center);xaxis=np.array(xaxis);zaxis=np.array(zaxis)
            for k in range(segments+1):
                t=k/segments*2*PI
                vs.append(tuple(center+xaxis*rx*math.sin(t)+zaxis*rz*math.cos(t)))
                uv.append((k/segments*uvscale,(1-j/(len(rings)-1))*uvscale))
        for j in range(len(rings)-1):
            for k in range(segments):
                a=j*(segments+1)+k;b=a+1;c=b+segments+1;d=a+segments+1
                fs.extend([(a,b,d),(b,c,d)])
        self.add(mat,vs,uv,fs)
    def loft(self,mat,rows,seg=24,tex=1):
        self.rings(mat,[((x,y,z),(1,0,0),(0,0,1),rx,rz) for y,x,z,rx,rz in rows],seg,tex)
    def tube(self,mat,points,radii,segments=14,tex=1):
        pts=np.array(points,float);rings=[]
        for j,p in enumerate(pts):
            axis=pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]
            norm=np.linalg.norm(axis)
            if norm<1e-8:axis=pts[min(j+1,len(pts)-1)]-p;norm=np.linalg.norm(axis)
            if norm<1e-8:axis=p-pts[max(j-1,0)];norm=np.linalg.norm(axis)
            axis=axis/max(norm,1e-8)
            axis0=np.array([1.,0,0]) if abs(axis[0])<.9 else np.array([0.,0,1.])
            xaxis=axis0-axis*np.dot(axis0,axis);xaxis/=np.linalg.norm(xaxis)
            zaxis=np.cross(xaxis,axis)
            r=radii[j];rings.append((p,xaxis,zaxis,*(r if isinstance(r,tuple) else (r,r))))
        self.rings(mat,rings,segments,tex)
    def ell(self,mat,at,scale,seg=20,rows=12):
        x,y,z=at;rx,ry,rz=scale
        self.loft(mat,[(y-ry*math.cos(j/rows*PI),x,z,max(.0002,rx*math.sin(j/rows*PI)),max(.0002,rz*math.sin(j/rows*PI))) for j in range(rows+1)],seg)
    def head(self,mat):
        # Vary silhouette and model brow, cheekbones, nasal bridge, lips and chin in the mesh.
        ys=np.array([0,.035,.10,.19,.30,.40,.50,.60,.70,.80,.89,.95,1])
        rw=np.array([.005,.048,.084,.115,.139,.146,.139,.132,.123,.107,.082,.051,.003])
        if self.kind=='jesse':rw*=.97
        vs=[];uv=[];fs=[];N=72;R=54
        for j in range(R+1):
            f=1-j/R; y=1.91+(1-f)*.415
            rx=np.interp(f,ys,rw);rz=rx*.91
            for k in range(N+1):
                t=k/N*2*PI-PI;x=rx*math.sin(t);cos=math.cos(t)
                z=rz*(math.sqrt(abs(cos)) if cos>0 else abs(cos))*np.sign(cos)
                z+=.012
                if cos>0:
                    # Features align with the generated face atlas.
                    g=lambda a,b,sx,sy:math.exp(-((x-a)/sx)**2-((f-b)/sy)**2)
                    feature=.050*g(0,.61,.035,.062)+.026*g(0,.49,.029,.12)+.014*g(0,.75,.064,.035)+.012*g(0,.87,.06,.05)
                    for s in (-1,1):
                        feature+=.012*g(s*.078,.52,.042,.075)-.013*g(s*.060,.445,.039,.037)+.009*g(s*.061,.39,.053,.038)
                    z+=feature*max(0,cos)**.55
                vs.append((x,y,z));uv.append((k/N,f))
        for j in range(R):
            for k in range(N):
                a=j*(N+1)+k;b=a+1;c=b+N+1;d=a+N+1;fs.extend([(a,b,d),(b,c,d)])
        self.add(mat,vs,uv,fs)
    def write(self,path):
        binary=bytearray();views=[];access=[];meshes=[];nodes=[]
        def align():binary.extend(b'\x00'*((-len(binary))%4))
        def view(data,target=None):
            align();offset=len(binary);binary.extend(data);d={'buffer':0,'byteOffset':offset,'byteLength':len(data)}
            if target:d['target']=target
            views.append(d);return len(views)-1
        def accessor(a,type,ctype,target):
            idx=view(a.tobytes(),target);d={'bufferView':idx,'componentType':ctype,'count':len(a),'type':type}
            if type=='VEC3':d['min']=a.min(axis=0).astype(float).tolist();d['max']=a.max(axis=0).astype(float).tolist()
            access.append(d);return len(access)-1
        for material,(v,uv,f) in self.groups.items():
            p=np.array(v,dtype='<f4');assert np.isfinite(p).all(),self.mat[material]['name'];uv=np.array(uv,dtype='<f4');idx=np.array(f,dtype=np.int32)
            cross=np.cross(p[idx[:,1]]-p[idx[:,0]],p[idx[:,2]]-p[idx[:,0]])
            normals=np.zeros_like(p)
            for i in range(3):np.add.at(normals,idx[:,i],cross)
            # Weld normals along UV seam, but do not merge independent components.
            rounded=np.round(p,5);_,inverse=np.unique(rounded,axis=0,return_inverse=True)
            acc=np.zeros((inverse.max()+1,3),dtype='f4');np.add.at(acc,inverse,normals);normals=acc[inverse]
            normals/=np.maximum(.00001,np.linalg.norm(normals,axis=1)[:,None])
            index=idx.astype('<u2' if len(p)<65536 else '<u4').ravel()
            prim={'attributes':{'POSITION':accessor(p,'VEC3',5126,34962),'NORMAL':accessor(normals.astype('<f4'),'VEC3',5126,34962),'TEXCOORD_0':accessor(uv,'VEC2',5126,34962)},'indices':accessor(index,'SCALAR',5123 if index.dtype.itemsize==2 else 5125,34963),'material':material}
            name=self.mat[material]['name'];meshes.append({'name':name,'primitives':[prim]});nodes.append({'name':name,'mesh':len(meshes)-1})
        images=[{'bufferView':view(b),'mimeType':'image/jpeg'} for b in self.images];align()
        j={'asset':{'version':'2.0','generator':'AGROBULL original mesh builder'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':meshes,'materials':self.mat,'textures':[{'source':i,'sampler':0} for i in range(len(images))],'images':images,'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}],'accessors':access,'bufferViews':views,'buffers':[{'byteLength':len(binary)}]}
        b=json.dumps(j,separators=(',',':')).encode();b+=b' '*((-len(b))%4)
        path.write_bytes(struct.pack('<III',0x46546c67,2,12+8+len(b)+8+len(binary))+struct.pack('<II',len(b),0x4e4f534a)+b+struct.pack('<II',len(binary),0x004e4942)+binary)
        print(path.name, len(v), sum(len(g[0]) for g in self.groups.values()),sum(len(g[2]) for g in self.groups.values()),len(meshes),path.stat().st_size)

def make(kind):
    m=Model(kind);wal=kind=='walter';fabric=fabric_atlas()
    face=m.material('Head', (255,255,255),.79,texture=face_atlas(kind))
    skin=m.material('Skin',(167,119,94),.83)
    cloth=m.material('AgroCloth main',(92,70,49) if wal else (177,136,44),.91,texture=fabric)
    trim=m.material('AgroCloth trim',(67,51,39) if wal else (132,98,35),.9,texture=fabric)
    shirt=m.material('Shirt',(101,113,84) if wal else (34,38,43),.94,texture=fabric)
    pants=m.material('Trousers',(57,54,46) if wal else (28,47,68),.89,texture=fabric)
    boot=m.material('Shoe',(30,24,21) if wal else (39,41,43),.77)
    sole=m.material('Sole',(19,18,17) if wal else (188,188,176),.89)
    metal=m.material('Hardware',(102,90,70),.42,.45)
    hat=m.material('Hat and Glasses',(27,28,30),.58,.1)
    # Detailed head, integrated nose and ears. Use the head's exact diffuse texture.
    m.head(face)
    m.loft(skin,[(1.76,0,-.006,.095,.072),(1.81,0,-.007,.086,.075),(1.875,0,-.012,.068,.068),(1.935,0,-.008,.071,.066),(1.982,0,.002,.078,.073)],28)
    for s in [-1,1]:
        m.ell(skin,(s*.132,2.110,-.006),(.023,.049,.025),20,16)
        m.ell(skin,(s*.142,2.088,.000),(.014,.023,.019),14,12)
    if wal:
        # Pork pie brim and crown, separate glasses with temples and bridge.
        m.loft(hat,[(2.263,0,-.006,.18,.145),(2.273,0,-.006,.207,.169),(2.288,0,-.006,.20,.165),(2.294,0,-.006,.155,.127),(2.352,0,-.006,.151,.122),(2.365,0,-.006,.129,.109),(2.37,0,-.006,.002,.002)],32)
        for s in [-1,1]:
            cx=s*.059;y=2.135;z=.143
            pts=[(cx-.052,y-.025,z),(cx+.052,y-.025,z),(cx+.055,y+.026,z),(cx-.052,y+.026,z),(cx-.052,y-.025,z)]
            m.tube(hat,pts,[.005]*len(pts),8)
            m.tube(hat,[(s*.115,y+.021,z),(s*.145,y+.019,.085),(s*.151,y+.006,-.035)],[.004]*3,8)
        m.tube(hat,[(-.010,2.143,.157),(.010,2.143,.157)],[.005,.005],8)
    # Body: a shaped, anatomically proportioned jacket or hoodie with cloth folds.
    m.loft(pants,[(.9,0,0,.2,.135),(1.04,0,0,.216,.145),(1.12,0,0,.215,.13)],28,3)
    torso=[(1.035,0,0,.213,.140),(1.12,0,0,.222,.146),(1.22,0,0,.202,.149),(1.39,0,0,.207,.155),(1.58,0,0,.243,.171),(1.72,0,0,.255,.166),(1.78,0,-.006,.246,.147),(1.83,0,-.008,.191,.118),(1.88,0,-.011,.103,.092)]
    m.loft(cloth,torso,36,4)
    # Raised vertical zipper and shirt panels; front surface follows the torso.
    m.loft(shirt,[(1.10,0,.142,.061,.017),(1.38,0,.155,.076,.019),(1.68,0,.169,.093,.023),(1.78,0,.144,.071,.025),(1.855,0,.078,.075,.028),(1.874,0,.062,.080,.019)],24,3)
    for s in [-1,1]:
        m.tube(trim,[(s*.087,1.095,.166),(s*.082,1.36,.178),(s*.1,1.67,.193),(s*.073,1.82,.142)],[.009,.010,.011,.012],8)
        # Welt pockets and shoulder seams, with folded cloth strips.
        m.tube(trim,[(s*.101,1.29,.164),(s*.178,1.258,.148),(s*.211,1.256,.117)],[.011,.011,.009],9)
        m.tube(trim,[(s*.105,1.83,.031),(s*.21,1.79,.038),(s*.262,1.72,.018)],[.007,.008,.009],8)
        # Bind-pose shoulders elbow wrists with natural sleeve taper.
        shoulder=(s*.244,1.745,0);elbow=(s*.338,1.435,.065);wrist=(s*.294,1.265,.277)
        # Overlapping cap gives the sleeve a continuous rounded shoulder,
        # tapered cuff ends sit inside the wrist rather than exposing an open tube.
        m.ell(cloth,(s*.242,1.705,.009),(.102,.114,.096),24,16)
        m.tube(cloth,[(s*.221,1.79,-.006),shoulder,(s*.28,1.64,.018),(s*.32,1.53,.033),(s*.334,1.48,.047),elbow,(s*.331,1.407,.105),(s*.326,1.38,.13),(s*.316,1.337,.181),(s*.31,1.31,.217),wrist],[.068,.098,.101,.089,.087,.081,.084,.078,.073,.068,.058],24,4)
        for i in range(2):
            m.tube(trim,[(s*.31,1.36-i*.028,.164+i*.030),(s*.356,1.354-i*.028,.167+i*.030)],[.005,.005],8)
        m.tube(trim,[(s*.30,1.285,.25),(s*.294,1.264,.285),(s*.29,1.247,.306)],[.062,.061,.051],20,2)
        m.ell(skin,(s*.29,1.248,.302),(.047,.042,.035),18,12)
        # Hands are connected to sleeves, with individually tapered fingers.
        m.ell(skin,(s*.279,1.225,.337),(.051,.032,.055),20,14)
        for i in range(4):
            x=s*.279+(i-1.5)*.022;le=[.044,.052,.050,.038][i]
            m.tube(skin,[(x,1.228,.364),(x,1.218,.384),(x,1.200,.364+le)],[.011,.009,.006],10)
        m.tube(skin,[(s*.245,1.232,.323),(s*.225,1.221,.347),(s*.226,1.208,.368)],[.016,.012,.007],12)
        # A longer pant leg with true thigh/knee/calf silhouette.
        m.loft(pants,[(.125,s*.122,0,.069,.074),(.26,s*.126,-.002,.080,.081),(.46,s*.132,.005,.091,.093),(.61,s*.137,.005,.100,.099),(.79,s*.13,0,.111,.112),(1.02,s*.109,0,.119,.123)],22,4)
        m.tube(trim,[(s*.183,.27,.036),(s*.209,.55,.044),(s*.232,.89,.05)],[.0035,.004,.004],6)
        m.ell(sole,(s*.122,.044,.061),(.098,.040,.156),20,10)
        m.ell(boot,(s*.122,.105,.053),(.095,.076,.152),20,12)
        if not wal:
            for j in range(3):m.tube(sole,[(s*.122-.045,.149-j*.009,.086+j*.021),(s*.122+.045,.149-j*.009,.086+j*.021)],[.005,.005],8)
    if wal:
        for s in [-1,1]:
            m.tube(trim,[(s*.067,1.856,.09),(s*.135,1.76,.128),(s*.095,1.69,.178)],[.019,.027,.015],12)
    else:
        # Hood draped behind neck, smooth and not an isolated collar ring.
        m.ell(trim,(0,1.782,-.096),(.181,.136,.114),28,18)
        for s in [-1,1]:
            m.tube(trim,[(s*.071,1.86,.084),(s*.128,1.82,.11),(s*.145,1.73,.158)],[.026,.029,.024],14)
            m.tube(sole,[(s*.071,1.765,.188),(s*.075,1.67,.18),(s*.068,1.52,.173)],[.005,.005,.004],8)
    for y in [1.22,1.38,1.54,1.7]:m.ell(metal,(0,y,.178),(.009,.009,.006),8,6)
    m.write(OUT/('Walter.glb' if wal else 'Jesse.glb'))

if __name__=='__main__':
    for kind in ['walter','jesse']:make(kind)
