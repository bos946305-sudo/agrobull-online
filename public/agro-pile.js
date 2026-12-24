/* Stable GPU instance buffer for the common pile. The card-back material is borrowed. */
(function (root, factory) {
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AgroPile=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const LIMIT=18;
  function create(T,parent,material,{shadows=false}={}){
    const geometry=new T.BoxGeometry(.52,.025,.72);
    const mesh=new T.InstancedMesh(geometry,material,LIMIT);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name='AGROBULL card pile';
    mesh.castShadow=shadows;mesh.receiveShadow=shadows;
    // Three r128 uses the source geometry bounds (not the individual matrices).
    mesh.frustumCulled=false;
    mesh.count=0;mesh.visible=false;parent.add(mesh);
    const positions=Array.from({length:LIMIT},(_,i)=>{
      const pose=new T.Object3D();
      pose.position.set((i%5-2)*.045,i*.018,((i%3)-1)*.035);
      pose.rotation.y=i*.17;
      pose.updateMatrix();
      return pose.matrix;
    });
    const hidden=new Set();
    let count=0, roundKey=null, generation=0, disposed=false;
    function redraw(){
      let k=0;
      for(let i=0;i<count;i++)if(!hidden.has(i))mesh.setMatrixAt(k++,positions[i]);
      mesh.count=k;mesh.visible=k>0;mesh.instanceMatrix.needsUpdate=true;
    }
    function setCount(next,key=null){
      if(disposed)return;
      const n=Math.max(0,Math.min(LIMIT,Math.trunc(Number(next))||0));
      if(n===count&&key===roundKey)return;
      if(key!==roundKey||n<count){
        generation++;hidden.clear();
      }
      roundKey=key;count=n;redraw();
    }
    function takeTop(quantity){
      const n=Math.max(0,Math.min(count,Math.trunc(Number(quantity))||0));
      const releases=[];
      if(!n||disposed)return releases;
      const stamp=generation;
      for(let i=count-n;i<count;i++){
        if(hidden.has(i)){releases.push(null);continue;}
        hidden.add(i);
        releases.push(()=>{
          if(disposed||generation!==stamp||!hidden.delete(i))return;
          redraw();
        });
      }
      if(releases.some(Boolean))redraw();
      return releases;
    }
    function dispose(){
      if(disposed)return;
      disposed=true;hidden.clear();mesh.parent?.remove(mesh);
      mesh.dispose();geometry.dispose();
    }
    return Object.freeze({mesh,setCount,takeTop,dispose});
  }
  return Object.freeze({create,LIMIT});
});
