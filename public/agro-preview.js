/* 3D fitting-room portraits rendered from the actual model in the existing renderer.
   Render once per choice; no second WebGL context or background animation. */
(()=>{
 'use strict';
 const T=window.THREE,r=window.__agroRenderer;
 if(!T||!r||!window.__agroNativeRender||typeof createCharacter!=='function')return;
 const W=384,H=450;
 let target=null,lastKey='',timer=0,angle=.12;
 const cache=new Map();
 const stage=new T.Scene();stage.background=new T.Color(0x17201f);
 const hemi=new T.HemisphereLight(0xd0e1ea,0x48332a,.95);stage.add(hemi);
 const key=new T.DirectionalLight(0xffe1bd,1.25);key.position.set(2,3,4);stage.add(key);
 const edge=new T.DirectionalLight(0x66b4c3,.75);edge.position.set(-3,2,-2);stage.add(edge);
 const cam=new T.PerspectiveCamera(36,W/H,.1,20);
 cam.position.set(0,1.5,4.2);cam.lookAt(0,1.38,0);
 function render(){
  const home=document.getElementById('homeView'),garage=document.getElementById('garageView');
  if(document.getElementById('mainOverlay')?.style.display==='none')return;
  const canvas=garage?.style.display==='block'?document.getElementById('garagePreview'):home?.style.display!=='none'?document.getElementById('heroPreview'):null;
  if(!canvas)return;
  const character=canvas.id==='garagePreview'?(garageCharacter||profile.character):profile.character,skin=canvas.id==='garagePreview'?(garageCandidate||walletView().skin):walletView().skin;
  const ready=characterModelReady(character);
  const keyName=character+'|'+skin+'|'+ready+'|'+canvas.id+'|'+(canvas.id==='garagePreview'?angle:0);
  if(keyName===lastKey)return;
  const name=document.getElementById(canvas.id==='garagePreview'?'garagePreviewName':'heroPreviewName');
  if(name)name.textContent=(characters.find(c=>c.id===character)?.name||character)+' · '+(AgroCatalog.get(skin)?.name||'Бармен');
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  if(cache.has(keyName)){const pixels=cache.get(keyName);cache.delete(keyName);cache.set(keyName,pixels);canvas.getContext('2d').putImageData(pixels,0,0);lastKey=keyName;return;}
  const actor=createCharacter({character,skin},0);if(!actor)return;
  if(character==='gus'&&actor.userData.glb)actor.rotation.y=Math.PI;
  actor.rotation.y+=canvas.id==='garagePreview'?angle:.12;
  stage.add(actor);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  if(canvas.id==='heroPreview'){cam.position.set(0,1.72,3.25);cam.lookAt(0,1.54,0);}else{cam.position.set(0,1.50,4.6);cam.lookAt(0,1.19,0);}
  const previous=r.getRenderTarget(),shadows=r.shadowMap.enabled;
  // Use the GPU only when a menu portrait changes; restore main render state even on failure.
  try{
   if(!target){target=new T.WebGLRenderTarget(W,H,{depthBuffer:true,stencilBuffer:false});if('encoding'in target.texture)target.texture.encoding=T.sRGBEncoding;}
   r.shadowMap.enabled=false;
   r.setRenderTarget(target);
   window.__agroNativeRender(stage,cam);
   const pixels=new Uint8Array(W*H*4);r.readRenderTargetPixels(target,0,0,W,H,pixels);
   const ctx=canvas.getContext('2d');const img=ctx.createImageData(W,H);
   for(let y=0;y<H;y++)img.data.set(pixels.subarray((H-y-1)*W*4,(H-y)*W*4),y*W*4);
   ctx.putImageData(img,0,0);
   cache.set(keyName,img);if(cache.size>12)cache.delete(cache.keys().next().value);
   lastKey=keyName;
  }catch(error){console.warn('AGROBULL portrait render skipped:',error.message);}
  finally{
   r.setRenderTarget(previous);r.shadowMap.enabled=shadows;
   stage.remove(actor);window.AGRO_ASSETS?.disposeActor(actor);
   if(shadows)r.shadowMap.needsUpdate=true;
  }
 }
 function refresh(){clearTimeout(timer);timer=setTimeout(render,90);}
 function rotate(delta){angle=(angle+delta)%(Math.PI*2);refresh()}
 window.AGRO_PREVIEW={refresh,rotate};
 document.getElementById('skinPrevious')?.addEventListener('click',()=>rotate(-.52));
 document.getElementById('skinNext')?.addEventListener('click',()=>rotate(.52));
 const fitting=document.getElementById('garagePreview');let down=null;
 fitting?.addEventListener('pointerdown',e=>{down=e.clientX;fitting.setPointerCapture?.(e.pointerId)});
 fitting?.addEventListener('pointerup',e=>{if(down!==null&&Math.abs(e.clientX-down)>12)rotate((e.clientX-down)*.012);down=null});
 fitting?.addEventListener('pointercancel',()=>down=null);
 const observer=new MutationObserver(refresh);
 for(const id of ['charGrid','skinGrid','homeView','garageView','mainOverlay']){
  const node=document.getElementById(id);if(node)observer.observe(node,{childList:true,attributes:true,attributeFilter:['style']});
 }
 // A GLB loader can finish after the user selected a character.
 const originalRefresh=window.__agroRefreshActors;
 window.__agroRefreshActors=()=>{originalRefresh?.();refresh();};
 refresh();
})();
