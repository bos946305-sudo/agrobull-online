/* Model-specific lightweight GPU skinning for the six AGROBULL GLBs.
   Only derived geometry is edited. Original model files, texture UVs and materials remain intact. */
(function(){
 'use strict';
 const T=window.THREE;
 if(!T)return;
 const v=(x,y,z)=>new T.Vector3(x,y,z);
 // A skin only changes materials. Reuse the immutable derived vertex/weight
 // buffers for clones of the same GLB mesh, while each player has its own bones.
 const derived=new WeakMap();
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 const anchors={
   walter:{head:[0,1.91,0],arms:[[[-.24,1.70,0],[-.33,1.39,.065],[-.29,1.22,.277]],[[.24,1.70,0],[.33,1.39,.065],[.29,1.22,.277]]]},
   jesse:{head:[0,1.91,0],arms:[[[-.24,1.70,0],[-.33,1.39,.065],[-.29,1.22,.277]],[[.24,1.70,0],[.33,1.39,.065],[.29,1.22,.277]]]},
   gus:{head:[0,1.96,0],arms:[
     [[-.28,1.78,.035],[-.54,1.49,.015],[-.70,1.23,-.10]],
     [[.28,1.78,.035],[.54,1.49,.015],[.70,1.23,-.10]]
   ]},
   saul:{head:[-.075,1.91,-.05],arms:[
     [[-.37,1.73,-.07],[-.47,1.43,.12],[-.40,1.48,.36]],
     [[.19,1.73,-.10],[.32,1.46,-.08],[.49,1.32,.04]]
   ]}
 };
 anchors.red=anchors.vega=anchors.walter;
 let phase=0;
 function attach(root,character){
   if(!root?.userData.glb||!anchors[character])return null;
   if(root.userData.nativePose)return root.userData.nativePose;
   root.updateMatrixWorld(true);
   const original=[];
   root.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.geometry&&!o.parent?.name?.includes('cards')&&!o.parent?.parent?.name?.includes('cards'))original.push(o);});
   const animal=character==="red"||character==="vega";
   const modern=animal||character==="walter"||character==="jesse",source=anchors[character],core=new T.Bone();core.name='AGROBULL model root';
   root.add(core);
   const bones=[core];
   function bone(name,at,parent){
     const b=new T.Bone();b.name=name;b.position.copy(v(...at));
     if(parent!==core)b.position.sub(parent.position);
     parent.add(b);bones.push(b);return b;
   }
   const head=bone('Head',source.head,core);
   const arms=source.arms.map((arm,i)=>{
     const shoulder=bone('Shoulder '+i,arm[0],core);
     const elbow=bone('Elbow '+i,arm[1],shoulder);
     return {shoulder,elbow};
   });
   const hips=[];
   for(const side of [-1,1]){
     const hip=bone('Hip '+side,[side*.16,.91,0],core);
     const knee=bone('Knee '+side,[side*.16,.49,0],hip);
     hips.push({hip,knee});
   }
   root.updateMatrixWorld(true);
   const inverse=new T.Matrix4().copy(root.matrixWorld).invert(),point=new T.Vector3();
   // Locate pivots in normalized actor coordinates, including the GLB wrapper scale.
   function pivot(prefix) {
     const m=original.find(o=>o.name.startsWith(prefix));
     if(!m)return [0,2,0];
     const box=new T.Box3().setFromBufferAttribute(m.geometry.attributes.position);
     return box.getCenter(new T.Vector3()).applyMatrix4(m.matrixWorld).applyMatrix4(inverse).toArray();
   }
   const center=animal&&pivot('Eyes_');
   const eyes=animal&&bone('Blink',center,head);
   const pupils=animal&&bone('Gaze',center,head);
   const jaw=animal&&bone('Jaw',pivot('Jaw_'),head);
   const skeleton=new T.Skeleton(bones);
   const skinMaterials=new Map();
   function rigMaterial(source){
     if(!skinMaterials.has(source)){
       const m=source.clone();m.skinning=true;skinMaterials.set(source,m);
     }
     return skinMaterials.get(source);
   }
   const out=[];
   for(const mesh of original){
     const matrix=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
     const cacheable=window.AGRO_ASSETS?.isSharedGeometry(mesh.geometry);
     const key=character+'|'+mesh.name+'|'+matrix.elements.map(n=>Math.round(n*1e7)).join(',');
     let pool=cacheable?derived.get(mesh.geometry):null;
     if(cacheable&&!pool){pool=new Map();derived.set(mesh.geometry,pool);}
     let geometry=pool?.get(key);
     if(!geometry){
     geometry=mesh.geometry.clone();
     geometry.applyMatrix4(matrix);
     const a=geometry.attributes.position,index=new Uint16Array(a.count*4),weights=new Float32Array(a.count*4);
     for(let i=0;i<a.count;i++){
       point.fromBufferAttribute(a,i);
       const {x,y,z}=point;
       const side=x<source.head[0]?0:1,sign=side===0?-1:1;
       let influences=[[0,1]];
       if(animal&&mesh.name.startsWith('Eyes_'))influences=[[10,1]];
       else if(animal&&mesh.name.startsWith('Pupils_'))influences=[[11,1]];
       else if(animal&&mesh.name.startsWith('Jaw_'))influences=[[12,1]];
       else if(y>1.88||(modern&&/head|hair|hat|glasses/i.test(mesh.name))){
         const w=(modern&&/head|hair|hat|glasses/i.test(mesh.name))||mesh.name.toLowerCase().includes('head')?1:smooth(1.88,2.02,y);
         influences=[[0,1-w],[1,w]];
       }else if(y<1.03){
         const hip=smooth(1.03,.79,y);
         const knee=smooth(.61,.43,y);
         influences=[[0,1-hip],[6+side*2,hip*(1-knee)],[7+side*2,hip*knee]];
       }else{
         const start=source.arms[side][0];
         // Torso stays rigid; the shoulder fades smoothly into the sleeve.
         const lateral=(x-start[0])*sign;
         let w=smooth(-.025,.13,lateral)*(1-smooth(1.78,1.93,y));
         if(character==='saul'&&side===0)w=Math.max(w,smooth(.16,.31,z)*smooth(.12,.24,-x));
         if(character==='saul'&&side===1)w=Math.max(w,smooth(.20,.39,x)*(1-smooth(1.67,1.84,y)));
         if(modern)w=Math.max(smooth(-.03,.07,lateral)*(1-smooth(1.65,1.82,y)),smooth(.14,.26,z)*smooth(.14,.20,Math.abs(x)));
         const elbowWeight=modern?Math.max(smooth(1.49,1.34,y),smooth(.08,.24,z)):character==='gus'?smooth(.39,.62,Math.abs(x)):side===0?smooth(.08,.27,z):smooth(.24,.47,x);
         influences=[[0,1-w],[2+side*2,w*(1-elbowWeight)],[3+side*2,w*elbowWeight]];
       }
       for(let k=0;k<influences.length;k++){index[i*4+k]=influences[k][0];weights[i*4+k]=influences[k][1];}
     }
     geometry.setAttribute('skinIndex',new T.BufferAttribute(index,4));
     geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
     // A small cap also protects against callers using different root transforms.
     // Shared derived geometry lives as long as the original model template.
     if(pool&&pool.size<4){pool.set(key,geometry);window.AGRO_ASSETS.shareGeometry(geometry);}
     }
     const skin=new T.SkinnedMesh(geometry,Array.isArray(mesh.material)?mesh.material.map(rigMaterial):rigMaterial(mesh.material));
     skin.name=mesh.name;skin.castShadow=mesh.castShadow;skin.receiveShadow=mesh.receiveShadow;
     // Bounding boxes are bind-pose bounds; avoid premature culling during gestures.
     skin.frustumCulled=false;
     root.add(skin);root.updateMatrixWorld(true);skin.bind(skeleton);
     mesh.parent.remove(mesh);out.push(skin);
   }
   const rig={head,arms,hips,skeleton,meshes:out,character,seated:true,core,eyes,pupils,jaw,
     faceY:jaw?.position?.y,eyeX:pupils?.position?.x,phase:phase+=2.39996,source,gaze:0};
   root.userData.nativePose=rig;root.userData.head=null;
   return rig;
 }
 function pose(rig,now,type='idle',p=1,gaze=0,kind='',talk=false){
   if(!rig)return;
   const motion=window.Night?.settings?.reduce ? .25 : 1;
   const t=now*.001+rig.phase,w=Math.sin(Math.PI*p)*motion,gus=rig.character==='gus',modern=['walter','jesse','red','vega'].includes(rig.character),f=gus?-1:1;
   const breath=Math.sin(t*1.67)*motion;
   const dt=Math.min(.25,Math.max(0,(now-(rig.last??now))*.001));
   rig.last=now;
   rig.gaze+=(gaze-rig.gaze)*(1-Math.exp(-7*dt));
   rig.core.scale.y=1+.0032*breath;
   rig.core.rotation.x=f*w*(type==='play'?.052:type==='ride'?.046*Math.sin(17*t):0);
   rig.head.rotation.y=motion*(Math.sin(t*.85)*.028+rig.gaze*.30)+w*(type==='challenge'?.24:type==='peek'?-.20:0);
   const hit=type==='ride'&&p<.24?Math.sin(p*Math.PI/.24)*motion:0;
   rig.head.rotation.x=f*((type==='react'?-.095:type==='plea'?.16:type==='turn'?.105:type==='play'?.08:type==='peek'?.14:0)*w
     +.013*breath+hit*(kind==='wrong'?.26:-.19));
   rig.head.rotation.z=(type==='ride'?.13*Math.sin(t*9):kind==='cleared'?-.105:kind==='right'?.12:0)*w;
   // Vega admits the mistake with a quick dip and glance away. The saddle pose wins.
   const sheepish=rig.character==='vega'&&type==='react'&&kind==='wrong'&&!rig.riding
     ? Math.sin(Math.PI*p)**2*motion : 0;
   rig.head.rotation.x+=.22*sheepish;
   rig.head.rotation.y-=.36*sheepish;
   rig.head.rotation.z-=.12*sheepish;
   rig.core.rotation.x+=.045*sheepish;
   if(rig.eyes){
     const blink=Math.min(1,Math.abs((t+2) % 3.92-1.96)*10);
     rig.eyes.scale.y=rig.pupils.scale.y=.055+.945*blink*blink*(3-2*blink);
     rig.pupils.position.x=rig.eyeX+motion*(rig.gaze*.012+.003*Math.sin(t*4));
     rig.jaw.position.y=rig.faceY-(talk?.025*(.5+.5*Math.sin(t*31)):.017*w*(type==='react'||type==='ride'||type==='cheer'))*motion;
   }
   for(let i=0;i<2;i++){
     const s=i===0?-1:1,a=rig.arms[i],raise=type==='play'?.28:type==='challenge'?.16:type==='cheer'?.7:type==='plea'?.3:type==='ride'?.22:0;
     a.shoulder.position.y=rig.source.arms[i][0][1]+breath*.009;
     a.shoulder.rotation.set(-f*(gus?.20:modern?.23:0)-f*raise*w,s*(gus?.37:.04)+s*.055*w,-s*(gus?.10:0)+s*Math.sin(t*1.2+i)*.025*motion);
     a.elbow.rotation.x=-f*((gus?.58:modern?.35:.05)+raise*w*.65);
     a.elbow.rotation.z=-s*(gus?.17:.025)+s*.04*w;
     const leg=rig.hips[i];
     leg.hip.rotation.x=rig.seated?-f*1.42:rig.riding?-f*.48:-f*.35;
     leg.hip.position.x=s*(rig.riding?.20:.16);
     leg.hip.rotation.z=rig.riding?s*.92:0;
     leg.knee.rotation.x=rig.seated?f*1.38:rig.riding?f*.83:f*.36;
     leg.knee.rotation.z=rig.riding?-s*.74:0;
   }
 }
 window.AGRO_NATIVE_RIG={attach,pose};
})();
