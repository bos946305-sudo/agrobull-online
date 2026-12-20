/* Asset lifecycle, suit variants and draw-call batching for original AGROBULL models. */
(function(){
  'use strict';
  const T=window.THREE;
  if(!T)return;
  const variants=new WeakMap();
  const references=new WeakMap();
  const sharedResources=new WeakSet();
  // Retain source atlas pixels in a small LRU. A new skin still uses the
  // identical recoloring algorithm, but need not redraw/read the atlas again.
  const atlasPixels=new Map();
  let atlasBytes=0,atlasReads=0,variantBuilds=0;
  const atlasLimit=()=>window.__agroLowPowerDevice?8*1024*1024:16*1024*1024;
  function basePixels(base,ctx,width,height){
    let source=atlasPixels.get(base);
    if(source){atlasPixels.delete(base);atlasPixels.set(base,source);return source;}
    ctx.drawImage(base.image,0,0);
    source=ctx.getImageData(0,0,width,height).data;atlasReads++;
    if(source.byteLength<=atlasLimit()){
      atlasPixels.set(base,source);atlasBytes+=source.byteLength;
      while(atlasBytes>atlasLimit()){
        const first=atlasPixels.keys().next().value;
        atlasBytes-=atlasPixels.get(first).byteLength;atlasPixels.delete(first);
      }
    }
    return source;
  }
  const shareGeometry=geometry=>sharedResources.add(geometry);
  const isSharedGeometry=geometry=>sharedResources.has(geometry);
  function share(root){root.traverse(o=>{if(!o.isMesh)return;if(o.geometry)sharedResources.add(o.geometry);for(const m of [].concat(o.material||[])){sharedResources.add(m);if(m.map)sharedResources.add(m.map);}});}
  function suitTexture(base,skin){
    if(!base?.image||skin==='classic')return base;
    const item=window.AgroCatalog.get(skin);
    if(!item)return base;
    let cache=variants.get(base);
    if(!cache){cache=new Map();variants.set(base,cache);}
    if(cache.has(skin)){const v=cache.get(skin);v.refs++;return v.texture;}
    const canvas=document.createElement('canvas');
    canvas.width=base.image.width;canvas.height=base.image.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const source=basePixels(base,ctx,canvas.width,canvas.height);
    const data=ctx.createImageData(canvas.width,canvas.height),a=data.data;
    a.set(source);variantBuilds++;
    const color=[item.tint>>16,(item.tint>>8)&255,item.tint&255];
    for(let i=0;i<a.length;i+=4){
      const r=a[i],g=a[i+1],b=a[i+2];
      // Atlas blue/neutral-dark cloth regions only. Preserve skin, hair, shirts and ties.
      if(b<r-2||b<g-4||Math.max(r,g,b)>138||Math.max(r,g,b)<17)continue;
      const y=.2126*r+.7152*g+.0722*b;
      const blend=Math.min(1,(y-10)/22,Math.max(0,(b-r+7)/13));
      const shade=Math.max(.16,Math.min(1.2,y/61));
      for(let c=0;c<3;c++)a[i+c]=Math.round(a[i+c]*(1-blend*.82)+Math.min(255,color[c]*shade)*blend*.82);
    }
    ctx.putImageData(data,0,0);
    const texture=base.clone();texture.image=canvas;texture.needsUpdate=true;
    const v={texture,refs:1,cache,skin};cache.set(skin,v);references.set(texture,v);
    return texture;
  }
  // Material finish variants cost no additional draw calls or textures.
  // Apply only to explicitly separated clothing, never a shared face atlas.
  const finishes=Object.freeze({hazmat:[.68,.06],lawyer:[.48,.09],neon:[.4,.12],copper:[.73,.05],midnight:[.61,.04],ivory:[.57,.04],emerald:[.56,.06],storm:[.42,.14],ember:[.8,.02],obsidian:[.69,.05],royal:[.89,.02]});
  function applySuit(root,character,skin){
    if(skin==='classic'||!window.AgroCatalog.get(skin))return;
    const materials=new Map();
    root.traverse(o=>{
      if(!o.isMesh||!o.material||Array.isArray(o.material))return;
      const old=o.material;
      if(/^AgroCloth/.test(old.name)){
        if(!materials.has(old)){const next=old.clone();next.color.setHex(window.AgroCatalog.get(skin).tint).convertSRGBToLinear();if(/trim/i.test(old.name))next.color.multiplyScalar(.66);
          const finish=finishes[skin];if(finish&&next.isMeshStandardMaterial){next.roughness=finish[0];next.metalness=finish[1];}
          materials.set(old,next);}
        o.material=materials.get(old);return;
      }
      if(character==='walter'||character==='jesse')return; // only named clothing is recolored; head, hair and skin stay untouched
      if(!old.map||character==='gus'&&!/suit|body/i.test(old.name+' '+o.name+' '+o.parent?.name))return;
      if(materials.has(old)){o.material=materials.get(old);return;}
      const next=old.clone();next.map=suitTexture(old.map,skin);next.needsUpdate=true;
      materials.set(old,next);o.material=next;
    });
  }
  // Merge direct, static meshes by shared material (and shadow flags). Never merge a rig or GLB.
  function batchGroup(parent){
    const batches=new Map();
    for(const mesh of [...parent.children]){
      if(!mesh.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||Array.isArray(mesh.material)||!mesh.geometry||mesh.userData.noBatch)continue;
      const g=mesh.geometry,attrs=g.attributes;
      if(!attrs.position||!attrs.normal||!attrs.uv||Object.keys(attrs).length!==3)continue;
      const key=mesh.material.uuid+'|'+mesh.castShadow+'|'+mesh.receiveShadow+'|'+mesh.visible;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(mesh);
    }
    for(const batch of batches.values()){
      if(batch.length<2)continue;
      const vertices=batch.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
      const indices=batch.reduce((n,o)=>n+(o.geometry.index?.count||o.geometry.attributes.position.count),0);
      const positions=new Float32Array(vertices*3),normals=new Float32Array(vertices*3),uvs=new Float32Array(vertices*2);
      const index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
      const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
      let off=0,io=0;
      for(const o of batch){
        o.updateMatrix();nm.getNormalMatrix(o.matrix);
        const g=o.geometry,p=g.attributes.position,normal=g.attributes.normal,uv=g.attributes.uv;
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(o.matrix).toArray(positions,(off+i)*3);
          n.fromBufferAttribute(normal,i).applyMatrix3(nm).normalize().toArray(normals,(off+i)*3);
          uvs[(off+i)*2]=uv.getX(i);uvs[(off+i)*2+1]=uv.getY(i);
        }
        for(let i=0;i<(g.index?.count||p.count);i++)index[io++]=off+(g.index?g.index.getX(i):i);
        off+=p.count;
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
      geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
      geometry.setIndex(new T.BufferAttribute(index,1));
      geometry.computeBoundingSphere();
      const combined=new T.Mesh(geometry,batch[0].material);combined.castShadow=batch[0].castShadow;combined.receiveShadow=batch[0].receiveShadow;combined.visible=batch[0].visible;
      for(const o of batch){parent.remove(o);if(!sharedResources.has(o.geometry))o.geometry.dispose();}
      parent.add(combined);
    }
  }
  function disposeActor(root){
    root.userData.nativePose?.skeleton?.dispose?.();
    const geometry=new Set(),materials=new Set();
    root.traverse(o=>{
      // Animation shares cached meshes/materials across all actors.
      if(o.name==='AGROBULL articulated character rig')return;
      let parent=o;
      while(parent&&parent!==root){if(parent.name==='AGROBULL articulated character rig')return;parent=parent.parent;}
      if(o.geometry&&!sharedResources.has(o.geometry))geometry.add(o.geometry);
      for(const m of [].concat(o.material||[]))if(!sharedResources.has(m))materials.add(m);
    });
    for(const g of geometry)g.dispose();
    for(const m of materials){
      if(m.map&&!sharedResources.has(m.map)){
        const v=references.get(m.map);
        if(v){if(--v.refs===0){v.cache.delete(v.skin);v.texture.dispose();references.delete(v.texture);}}
        else m.map.dispose();
      }
      m.dispose();
    }
  }
  window.AGRO_ASSETS={share,shareGeometry,isSharedGeometry,applySuit,batchGroup,disposeActor,getStats:()=>({atlasBytes,atlasReads,variantBuilds})};
})();
