/* 3D fitting-room portraits rendered from the actual model in the existing renderer.
   Render once per choice; no second WebGL context or background animation. */
(()=>{
 'use strict';
 const T=window.THREE,r=window.__agroRenderer;
 if(!T||!r||!window.__agroNativeRender||typeof createCharacter!=='function')return;
 const W=256,H=300;
 let target=null,lastKey='',timer=0;
 const stage=new T.Scene();stage.background=new T.Color(0x17201f);
 const hemi=new T.HemisphereLight(0xd0e1ea,0x48332a,.65);stage.add(hemi);
 const key=new T.DirectionalLight(0xffe1bd,1.25);key.position.set(2,4,4);stage.add(key);
 const edge=new T.DirectionalLight(0x66b4c3,.75);edge.position.set(-3,2,-2);stage.add(edge);
 const cam=new T.PerspectiveCamera(36,W/H,.1,20);
 cam.position.set(0,1.5,4.2);cam.lookAt(0,1.38,0);
 function render(){
  const home=document.getElementById('homeView'),garage=document.getElementById('garageView');
  if(document.getElementById('mainOverlay')?.style.display==='none')return;
  const canvas=garage?.style.display==='block'?document.getElementById('garagePreview'):home?.style.display!=='none'?document.getElementById('heroPreview'):null;
  if(!canvas)return;
  const character=profile.character,skin=walletView().skin;
  const ready=character==='gus'?window.AGRO_GUS_CHARACTER?.ready:character==='saul'?window.AGRO_SAUL_CHARACTER?.ready:true;
  const keyName=character+'|'+skin+'|'+ready+'|'+canvas.id;
  if(keyName===lastKey)return;
  const actor=createCharacter({character,skin},0);if(!actor)return;
  if(character==='gus'&&actor.userData.glb)actor.rotation.y=Math.PI;
  actor.rotation.y+=.12;
  stage.add(actor);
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
   lastKey=keyName;
  }catch(error){console.warn('AGROBULL portrait render skipped:',error.message);}
  finally{
   r.setRenderTarget(previous);r.shadowMap.enabled=shadows;
   stage.remove(actor);window.AGRO_ASSETS?.disposeActor(actor);
   if(shadows)r.shadowMap.needsUpdate=true;
  }
  const name=document.getElementById(canvas.id==='garagePreview'?'garagePreviewName':'heroPreviewName');
  if(name)name.textContent=(currentCharacter()?.name||character)+' · '+(AgroCatalog.get(skin)?.name||'Бармен');
 }
 function refresh(){clearTimeout(timer);timer=setTimeout(render,90);}
 window.AGRO_PREVIEW={refresh};
 const observer=new MutationObserver(refresh);
 for(const id of ['charGrid','skinGrid','homeView','garageView','mainOverlay']){
  const node=document.getElementById(id);if(node)observer.observe(node,{childList:true,attributes:true,attributeFilter:['style']});
 }
 // A GLB loader can finish after the user selected a character.
 const originalRefresh=window.__agroRefreshActors;
 window.__agroRefreshActors=()=>{originalRefresh?.();refresh();};
 refresh();
})();
