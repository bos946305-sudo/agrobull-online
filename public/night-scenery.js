/* Curved saloon walls. All panes share a single generated material and are batched
   with the static scenery. No texture downloads, new lights or render passes. */
(()=>{
  'use strict';
  function install(T,scene,low) {
    const c=document.createElement('canvas'),n=low?384:768;
    c.width=c.height=n;const x=c.getContext('2d');x.scale(n/768,n/768);
    let seed=241;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const sky=x.createLinearGradient(0,0,0,768);
    sky.addColorStop(0,'#091625');sky.addColorStop(.54,'#225875');sky.addColorStop(.80,'#f18e60');sky.addColorStop(1,'#45192b');
    x.fillStyle=sky;x.fillRect(0,0,768,768);
    x.fillStyle='#faf0cd';
    for(let i=0;i<(low?105:250);i++){
      const r=rnd()*2.4+.3;x.fillRect(rnd()*768,rnd()*430,r,r);
    }
    const stars=document.createElement('canvas');stars.width=stars.height=n;
    stars.getContext('2d').drawImage(c,0,0);
    const moon=x.createRadialGradient(524,211,43,524,211,185);
    moon.addColorStop(0,'#ffedbf8a');moon.addColorStop(1,'#f6d7a500');x.fillStyle=moon;x.fillRect(336,23,376,376);
    x.fillStyle='#feeecb';x.beginPath();x.arc(524,211,50,0,Math.PI*2);x.fill();
    for(const [color,y] of [['#304457',442],['#172638',518],['#0a1a27',620]]){
      x.fillStyle=color;x.beginPath();x.moveTo(0,768);
      for(let i=0;i<=810;i+=45)x.lineTo(i,y-110*rnd());
      x.lineTo(768,768);x.closePath();x.fill();
    }
    for(let i=0;i<46;i++){
      const pos=rnd()*765;
      x.fillStyle=i%3?'#ffa56d':'#51c3e8';x.fillRect(pos,570+rnd()*25,3+rnd()*4,4);
    }
    x.fillStyle='#0c161d';
    for(const i of [22,256,512,746])x.fillRect(i-6,0,12,768);
    for(const i of [25,330,718])x.fillRect(0,i-9,768,18);
    x.strokeStyle='#693f29';x.lineWidth=34;x.strokeRect(13,13,742,742);
    x.strokeStyle='#e49656';x.lineWidth=5;x.strokeRect(13,13,742,742);
    x.fillStyle='#392420';x.fillRect(0,732,768,36);
    // Panes use two halves of a shared atlas, with one moon in the entire room.
    const atlas=document.createElement('canvas');atlas.width=n*2;atlas.height=n;
    const ctx=atlas.getContext('2d');ctx.drawImage(c,0,0);ctx.drawImage(c,n,0);
    ctx.drawImage(stars,Math.round(370*n/768),Math.round(38*n/768),Math.round(315*n/768),Math.round(280*n/768),n+Math.round(370*n/768),Math.round(38*n/768),Math.round(315*n/768),Math.round(280*n/768));
    ctx.fillStyle='#0c161d';ctx.fillRect(n+506*n/768,30*n/768,12*n/768,294*n/768);
    const map=new T.CanvasTexture(atlas);map.encoding=T.sRGBEncoding;
    const material=new T.MeshBasicMaterial({map,toneMapped:false});
    for(const angle of [.83,-.83,1.89,-1.89,2.69,-2.69]){
      const panel=new T.Mesh(new T.PlaneGeometry(5.6,4.65),material);
      const uv=panel.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+(angle===.83?0:1))*.5);
      panel.position.set(12.4*Math.sin(angle),3.28,-.8-12.4*Math.cos(angle));panel.rotation.y=-angle;
      panel.name='Saloon sunset';panel.castShadow=panel.receiveShadow=false;scene.add(panel);
    }
  }
  window.NightScenery={install};
})();
