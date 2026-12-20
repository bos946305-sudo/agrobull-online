/* Original AGROBULL textured GLB models. The lightweight procedural models are network fallbacks. */
(()=>{
 'use strict';
 const entries={walter:'Walter.glb',jesse:'Jesse.glb'};
 const apis=window.AGRO_HUMAN_MODELS={};
 for(const [id,file] of Object.entries(entries)){
  let template=null;
  const api=apis[id]={ready:false,error:null,create(skin='classic'){
   if(!template)return null;
   const actor=template.clone(true);
   actor.userData.glb=true;
   window.AGRO_ASSETS?.applySuit(actor,id,skin);
   return actor;
  }};
  async function load(){
   try{
    template=await window.AGRO_LOAD_GLB('/models/'+file+'?v=20261221-live');
    // The existing cloth swatches already contain a fine weave. Reuse those
    // exact textures as subtle height detail on capable GPUs, not on faces.
    if(!window.__agroLowPowerDevice)template.traverse(o=>{
      if(!o.isMesh||!o.material?.map||!/^(AgroCloth|Shirt|Trousers)/.test(o.material.name))return;
      o.material.bumpMap=o.material.map;
      o.material.bumpScale=.006;
      o.material.needsUpdate=true;
    });
    api.ready=true;window.__agroRefreshActors?.();
   }catch(e){api.error=e.message;console.warn('AGROBULL model fallback:',id,e);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
 }
})();
