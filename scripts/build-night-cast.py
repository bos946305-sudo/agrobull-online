"""AGROBULL / Night shift. Blender 4.3: blender -b -t 4 -P scripts/build-night-cast.py.
All meshes modelled here. Coordinates are (right, up, forward). The GLB files
contain neutral geometry for the shared WebGL bone system. .blend files also
include a 4-second breathing, blink and attention preview."""
import bpy, bmesh, math, collections, sys
from math import sin, cos, pi, tau
from mathutils import Vector as V, Euler
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'public'/'models'
def swatch(hex):
    return tuple(((int(hex[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
def tobl(v):return (v[0],-v[2],v[1])
def material(k,hex,rough=.62,metal=0):
    m=bpy.data.materials.new(k);m.use_nodes=True
    s=m.node_tree.nodes.get('Principled BSDF')
    for n,w in [('Base Color',swatch(hex)),('Roughness',rough),('Metallic',metal)]:s.inputs[n].default_value=w
    m.diffuse_color=swatch(hex);colors[k]=m
def solid(m,pts,faces,part=''):
    verts,tris=pool[part or region,m]
    base=len(verts);verts.extend(tobl(p) for p in pts)
    tris.extend([tuple(base+i for i in f) for f in faces])
def loft(m,rings,n=16,part=''):
    pts=[];faces=[]
    for x,y,z,rx,rz in rings:
        pts.extend([(x+rx*cos(tau*i/n),y,z+rz*sin(tau*i/n)) for i in range(n)])
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
    faces+=[tuple(reversed(range(n))),tuple(range(len(pts)-n,len(pts)))]
    solid(m,pts,faces,part)
def orb(m,c,size,n=12,h=7,tilt=0,part=''):
    p=[];f=[]
    for j in range(h+1):
        lat=pi*(j/h-.5);r=max(.001,cos(lat))
        for i in range(n):
            t=tau*i/n; x=r*size[0]*cos(t);y=sin(lat)*size[1];z=r*size[2]*sin(t)
            p.append((c[0]+x*cos(tilt)-y*sin(tilt),c[1]+y*cos(tilt)+x*sin(tilt),c[2]+z))
    for j in range(h):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;f.append((a,b,b+n,a+n))
    f+=[tuple(reversed(range(n))),tuple(range(len(p)-n,len(p)))]
    solid(m,p,f,part)
def shaft(m,a,b,r,q=None,n=10,part=''):
    a=V(a);b=V(b);axis=(b-a).normalized();u=axis.orthogonal().normalized();v=axis.cross(u);q=q if q!=None else r
    pts=[tuple(p+(cos(tau*i/n)*u+sin(tau*i/n)*v)*size) for p,size in ((a,r),(b,q)) for i in range(n)]
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(reversed(range(n))),tuple(range(n,n*2))]
    solid(m,pts,f,part)
def badge(m,x,y,z,w,h,t=.01):
    pts=[(x,y+h,z),(x+w,y,z),(x,y-h,z),(x-w,y,z),(x,y,z+t),(x,y,z-t)]
    solid(m,pts,[(i,(i+1)%4,4) for i in range(4)]+[((i+1)%4,i,5) for i in range(4)])
def aim(o,target):o.rotation_euler=(V(target)-o.location).to_track_quat('-Z','Y').to_euler()
for who in ['red','vega']:
    owl=who=='vega';bpy.ops.wm.read_factory_settings(use_empty=True)
    colors={};pool=collections.defaultdict(lambda:([],[]));region='Body'
    for k,hex in [('AgroCloth','193951' if owl else '30403e'),('AgroClothTrim','0e2134' if owl else '192128'),('Hide','452e2b' if not owl else '27253e'),('Ink','171620'),('Fur','d05a24' if not owl else '8998b8'),('Cream','ffe6b7' if not owl else 'ffefd5'),('Garnet','c52421' if not owl else '25888c'),('Light','fffced')]:material(k,hex)
    material('Brass','ffc16b',.3,.65);material('Iris','f99c19' if owl else '56dbc6',.27,.12);material('Pupil','0a121d',.21)
    C='AgroCloth';D='AgroClothTrim';L='Hide';I='Ink';G='Brass';W='Cream';F='Fur';R='Garnet'
    for s in [-1,1]:
        x=s*.135
        loft(D,[(x,.12,0,.078,.085),(x,.42,.0,.09,.1),(x,.55,.02,.097,.094),(x,.8,.015,.117,.132),(x,1.04,0,.129,.144)],12)
        loft(L,[(x,.015,.054,.093,.16),(x,.085,.07,.097,.165),(x,.135,.022,.087,.105),(x,.31,0,.093,.11)],14)
        loft(I,[(x,.0,.061,.10,.17),(x,.041,.061,.10,.17)],14)
        loft(G,[(x,.28,0,.097,.112),(x,.292,0,.098,.113)],14)
        loft(L,[(x,.3,0,.1,.118),(x,.349,.0,.107,.12)],14)
        badge(G,x,.213,.111,.022,.032)
    loft(C,[(0,.88,0,.26,.159),(0,1.02,0,.248,.167),(0,1.18,0,.226,.156),(0,1.49,0,.27,.185),(0,1.69,0,.325,.181),(0,1.79,0,.25,.14),(0,1.842,0,.13,.123)],22)
    loft(D,[(0,.868,0,.263,.16),(0,.908,0,.266,.162)],20)
    loft(L,[(0,1.0,0,.258,.176),(0,1.105,0,.253,.173)],20)
    orb(G,(0,1.055,.174),(.082,.052,.012));badge(I,0,1.055,.191,.031,.036)
    for s in [-1,1]:
        shaft(D,(s*.06,1.15,.16),(s*.185,1.76,.125),.022,.068)
        shaft(G,(s*.051,1.12,.164),(s*.152,1.765,.185),.005,.008,6)
        shaft(L,(s*.097,1.27,.156),(s*.20,1.315,.11),.012,.014,7)
        orb(C,(s*.29,1.675,0),(.11,.106,.113))
        shaft(C,(s*.284,1.7,0),(s*.359,1.41,.053),.113,.095,14)
        orb(C,(s*.36,1.406,.049),(.094,.1,.095))
        shaft(C,(s*.36,1.415,.05),(s*.277,1.265,.292),.098,.073,14)
        shaft(D,(s*.316,1.336,.18),(s*.271,1.254,.298),.091,.078,14)
        shaft(G,(s*.302,1.311,.212),(s*.299,1.305,.223),.095,.094,14)
        orb(L,(s*.237,1.24,.33),(.079,.079,.096),12,7,-s*.5)
        for j in range(4):shaft(L,(s*.236,1.276-.024*j,.377),(s*(.15+.007*j),1.270-.022*j,.414-.004*j),.018,.013,7)
        shaft(L,(s*.212,1.289,.323),(s*.153,1.303,.378),.029,.021,8)
        if owl:
            for j in range(4):orb([D,C,F,C][j],(s*(.19+j*.047),1.666-.022*j,.108-j*.023),(.064,.164,.073),10,6,s*.48)
        else:
            shaft(L,(s*.161,1.787,0),(s*.32,1.752,0),.056,.06)
            for j in range(3):orb(G,(s*(.21+j*.037),1.79-j*.009,.039),(.011,.012,.011),8,4)
    for j in range(4):orb(G,(0,1.158+.098*j,.17+j*.006),(.016,.016,.012),9,5)
    loft(R,[(0,1.5,.208,.025,.015),(0,1.69,.108,.164,.144),(0,1.81,0,.222,.213),(0,1.88,0,.19,.173)],20)
    for j in range(2):orb(R,(0,1.792+j*.061,.03),(.229-j*.01,.067,.203),18,7,(-1)**j*.12)
    badge(G,0,1.681,.258,.061,.083,.016);badge('Iris',0,1.681,.274,.037,.053)
    region='Head'
    orb(F,(0,2.086,0),(.311 if owl else .266,.273 if owl else .255,.228),24,14)
    for s in [-1,1]:
        if owl:
            orb(W,(s*.115,2.064,.147),(.172,.194,.1),20,10,-s*.3)
            for j in range(4):
                shaft(F,(s*(.165+j*.022),2.124+j*.027,.083),(s*(.312+j*.008),2.328+j*.018,.036),.064,.002,9)
            for j in range(4):
                shaft(W,(s*(.19+j*.022),2.067,.133-j*.03),(s*(.087+j*.051),1.848+j*.021,.139-j*.011),.052,.006,8)
            orb(D,(s*.129,2.106,.236),(.116,.114,.035),18,9)
            orb(G,(s*.129,2.106,.259),(.102,.099,.022),20,9)
            orb(I,(s*.129,2.106,.273),(.091,.09,.021),18,8)
        else:
            loft(I,[(s*.158,2.183,.015,.126,.087),(s*.196,2.35,-.005,.087,.059),(s*.253,2.51,-.03,.009,.009)],14)
            loft(F,[(s*.154,2.18,.058,.118,.075),(s*.196,2.345,.024,.078,.055),(s*.241,2.443,.006,.012,.008)],14)
            loft('Garnet',[(s*.168,2.247,.116,.068,.022),(s*.201,2.338,.078,.044,.015),(s*.232,2.406,.043,.01,.007)],10)
            for j in range(3):shaft(F if j==0 else W,(s*.146,2.076-.026*j,.085),(s*(.334-.02*j),2.096-.076*j,.03),.099,.004,10)
            orb(W,(s*.092,1.997,.159),(.135,.092,.104),16,9,s*.32)
            orb(I,(s*.116,2.119,.201),(.086,.062,.046),16,8,s*.26)
        eyeX=.129 if owl else .116;eyeY=2.106 if owl else 2.119;eyeZ=.287 if owl else .241
        eye='Eyes'
        orb('Iris',(s*eyeX,eyeY,eyeZ),(.071 if owl else .05,.073 if owl else .044,.02),16,8,0,eye)
        orb('Pupil',(s*eyeX,eyeY,eyeZ+.014),(.044 if owl else .018,.055 if owl else .041,.016),14,8,0,'Pupils')
        orb('Light',(s*eyeX-.013,eyeY+.018,eyeZ+.031),(.012,.013,.007),8,6,0,'Pupils')
        orb(W if owl else I,(s*.132,2.211 if owl else 2.185,.258 if owl else .212),(.135 if owl else .086,.029,.022),14,6,.29*s)
        if owl:
            shaft(W,(s*.053,2.199,.263),(s*.31,2.313,.151),.042,.002)
        else:
            for j in range(3):orb(L,(s*(.079+.022*j),1.985+.008*(j%2),.287-j*.009),(.005,.005,.005),7,4)
    if owl:
        loft(G,[(0,1.954,.303,.006,.012),(0,2.054,.283,.053,.062),(0,2.108,.249,.046,.025)],10)
        orb('Hide',(0,1.969,.265),(.039,.039,.055),12,7,0,'Jaw')
        for j in [-1,0,1]:badge(W,j*.055,2.283-abs(j)*.01,.166,.021,.044)
    else:
        orb(F,(0,2.064,.213),(.092,.111,.115),16,10)
        for s in [-1,1]:orb(W,(s*.054,1.983,.255),(.089,.053,.082),14,8,s*.17)
        orb(I,(0,2.025,.33),(.059,.042,.042),15,8)
        orb(I,(0,1.942,.249),(.09,.028,.052))
        orb(W,(0,1.926,.226),(.097,.04,.078),14,8,0,'Jaw')
        orb(G,(.219,2.298,.087),(.019,.022,.019))
    objects=[]
    for (part,name),(v,f) in pool.items():
        me=bpy.data.meshes.new(part+'_'+name);me.from_pydata(v,[],f);me.update()
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
        ob=bpy.data.objects.new(me.name,me);bpy.context.collection.objects.link(ob);me.materials.append(colors[name])
        for poly in me.polygons:poly.use_smooth=True
        objects.append(ob)
    bpy.ops.export_scene.gltf(filepath=str(out/(who+'.glb')),export_format='GLB',export_animations=False,export_yup=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
    print('CAST',who,sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in objects),flush=True)
    def empty(name,pos,parent=None):
        o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=tobl(pos);bpy.context.view_layer.update()
        if parent:o.parent=parent;o.matrix_parent_inverse=parent.matrix_world.inverted()
        bpy.context.view_layer.update();return o
    chest=empty('Breath',(0,1.06,0));head=empty('Focus',(0,1.89,0),chest);eyes=empty('Blink',(0,eyeY,eyeZ),head);jaw=empty('Speech',(0,1.97,.23),head)
    for o in objects:
        o.parent={'Head':head,'Eyes':eyes,'Pupils':eyes,'Jaw':jaw}.get(o.name.split('_')[0],chest)
        o.matrix_parent_inverse=o.parent.matrix_world.inverted()
    sc=bpy.context.scene;sc.frame_end=96;sc.render.fps=24
    for frame,look,inhale,talk in [(1,0,0,0),(20,.23,.5,0),(37,.19,1,.15),(44,.16,.97,0),(51,.12,.87,.12),(58,0,.7,0),(76,-.22,.22,0),(97,0,0,0)]:
        head.rotation_euler=(.035*inhale,.04*sin(look*7),look);chest.scale=(1+.012*inhale,1+.012*inhale,1+.009*inhale);jaw.rotation_euler.x=talk
        for obj,key in [(head,'rotation_euler'),(chest,'scale'),(jaw,'rotation_euler')]:obj.keyframe_insert(key,frame=frame)
    for fr,w in [(1,1),(25,1),(27,.06),(29,1),(81,1),(83,.1),(85,1),(97,1)]:eyes.scale.z=w;eyes.keyframe_insert('scale',frame=fr)
    sc.frame_set(1);sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=18;sc.cycles.use_denoising=False
    sc.render.resolution_x=512;sc.render.resolution_y=600;sc.render.resolution_percentage=100
    sc.world=bpy.data.worlds.new('Teal');sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.018,.046,.059,1)
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
    target=V((0,0,1.854 if owl else 1.88))
    bpy.ops.object.camera_add(location=(1.36,-5.8,2.33));cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=1.42;aim(cam,target);sc.camera=cam
    for pos,energy,col,size in [((-2,-3,4),200,(1,.73,.58),3),((3,-1.7,2),116,(.52,.8,1),2),((1.1,1.6,3.3),360,(1,.25,.07),1.5),((-1,.6,2.8),170,(.12,.85,1),1.3)]:
        bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=energy;o.data.color=col;o.data.size=size;aim(o,target)
    sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=94;sc.render.filepath=str(out/'portraits'/(who+'.jpg'))
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'art'/(who+'.blend')),compress=True)
    bpy.ops.render.render(write_still=True)
