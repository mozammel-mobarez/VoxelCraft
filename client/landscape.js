// Small, deterministic title scene. Painted once, without a render loop or remote assets.
function paintLandscape(canvas) {
  const c=canvas.getContext('2d');
  canvas.width=1080; canvas.height=1160; c.scale(2,2);
  let seed=315;
  const roll=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function poly(points,color){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fillStyle=c.strokeStyle=color;c.fill();c.lineWidth=.48;c.stroke();
  }
  const sky=c.createLinearGradient(0,0,0,580);
  for(const [p,v] of [[0,'#112942'],[.29,'#427892'],[.55,'#fab988'],[1,'#143452']])sky.addColorStop(p,v);
  rect(0,0,540,580,sky);
  for(let i=0;i<54;i++)rect(540*roll(),160*roll(),1+roll(),2,'#fff9d969');
  for(let i=3;i>=0;i--)rect(380-14*i,176-14*i,64+28*i,64+28*i,i?'#ffd79a15':'#ffecb6');
  for(let i=0;i<21;i++){
    const x=roll()*540,y=140+roll()*142;
    rect(x,y,40+roll()*95,4,'#fff2d95e');rect(x+20,y-5,roll()*38,6,'#fff2d95e');
  }
  for(let j=0;j<3;j++)for(let x=0;x<540;x+=9){
    const y=6*Math.floor((266+39*j+26*Math.sin(x*.026+j*3)+12*Math.sin(x*.046-j*.8)+roll()*10)/6);
    rect(x,y,9,580-y,['#658291','#406682','#1f4864'][j]);
  }
  const lake=c.createLinearGradient(0,340,0,580);lake.addColorStop(0,'#417994');lake.addColorStop(1,'#102c43');
  rect(0,355,540,225,lake);
  for(let i=0;i<155;i++)rect(roll()*540,355+roll()*200,roll()*44,1.7,'#8bc6c539');

  // Isometric columns ordered from the back of the island to the front.
  const project=(x,z,y)=>[270+(x-z)*15,353+(x+z-14)*7-y*15];
  function box(x,z,y,w,d,h,palette){
    const p=(a,b,k)=>project(x+a,z+b,y+k),a=p(0,0,h),b=p(w,0,h),v=p(w,d,h),e=p(0,d,h);
    poly([e,v,p(w,d,0),p(0,d,0)],palette[1]);
    poly([b,v,p(w,d,0),p(w,0,0)],palette[2]);
    poly([a,b,v,e],palette[0]);
  }
  const rock=['#789792','#465970','#293e54'],soil=['#aa7852','#855342','#603d36'];
  const wood=['#d69d5b','#a56842','#754333'],timber=['#815642','#644033','#452d2e'];
  const pine=['#64bb77','#2e8363','#18534e'],tips=['#91d782','#479d68','#2e705b'];
  const roof=['#ffad66','#c65c42','#923e38'],gold=['#ffe491','#ffd172','#ffb451'];
  const turf=['#a5d763','#6da549','#468041'],path=['#f6d17d','#bb934c','#99734c'];
  const plots=[];
  for(let x=0;x<15;x++)for(let z=0;z<15;z++){
    if(Math.hypot(x-7,z-7)>8.6+roll()*.55)continue;
    const stream=x===11||x===12||x===10&&z>9;
    const y=stream?-.3:(x<3&&z<7||z<2?1:0);
    plots.push({x,z,y,stream});
  }
  plots.sort((a,b)=>a.x+a.z-b.x-b.z);
  for(const {x,z,y,stream} of plots){
    const depth=Math.floor(roll()*3)+3;
    box(x,z,-depth,1,1,depth-1,rock);box(x,z,-1,1,1,.7+y,soil);
    if(stream){
      box(x,z,y,1,1,.18,['#79e2dc','#32a8c7','#2b8bb8']);
      if(z>=14||x>=11&&z===14)box(x,z+.91,-6,1,.1,5.89,['#88ede9','#53bbd5','#2d9ec4']);
    }else{
      const color=x>=6&&x<=7&&z>7?path:roll()>.5?turf:['#95c954','#69a148','#4b7a3d'];
      box(x,z,y-.3,1,1,.3,color);
      if(roll()<.45)box(x+.2,z+.2,y,.25,.34,.08,color);
    }
  }
  const tree=(x,z,y,s)=>{
    box(x-.27,z-.27,y,.54,.54,2*s,timber);
    for(let i=0;i<4;i++){
      const w=(3.4-i*.84)*s;
      box(x-w/2,z-w/2,y+(1+i*1.05)*s,w,w,1.21*s,i%2?tips:pine);
    }
  };
  tree(3,3,1,1.4);tree(8.7,2.1,0,1.23);tree(13.6,5,0,1.01);tree(1.8,7,0,1.05);
  box(4,4,0,6,5,3.65,wood);
  for(const x of [4,9.55])box(x,4,0,.48,5.1,3.65,timber);
  for(let i=0;i<3;i++)box(4,4,i+1,6.1,5.05,.07,timber);
  box(6.42,9,0,1.3,.1,2.45,timber);box(6.66,9.11,1.32,.84,.05,.84,gold);
  for(const x of [4.68,8.23])box(x,9.07,1.3,1.04,.08,1.23,gold);
  for(const z of [5,7])box(10.05,z,1.25,.07,.98,1.37,gold);
  for(let i=0;i<4;i++){
    if(i<3)box(4+i,4,3.65+i*.74,6-i*2,5,.74,wood);
    for(const x of [3.38+i,9.38-i])box(x,3.38,3.62+i*.74,1.28,6.26,.74,roof);
  }
  box(8.52,5,4.9,.8,.9,2.4,rock);box(8.37,4.86,7.15,1.1,1.18,.35,timber);
  for(let i=0;i<4;i++){const [x,y]=project(9,5.4,8+i*.85);rect(x+i*4,y,7+2*i,7+2*i,'#fff7da88')}
  for(let i=0;i<6;i++)box(9.55+i*.74,8,.03,.67,2,.2,wood);
  tree(3.2,10.8,0,1.04);tree(4.7,12,0,.69);tree(13.8,10,0,.67);
  for(const x of [5.4,8.62])for(let z=10;z<14;z++){
    box(x,z,0,.12,.12,.45,pine);box(x-.09,z-.09,.42,.31,.31,.26,z%2?gold:roof);
  }
}
