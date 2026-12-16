'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),os=require('node:os');
const fs=require("node:fs"),path=require("node:path");
const dir=path.resolve(__dirname,'..'),src=fs.readFileSync(dir+'/client/index.html','utf8');
process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'walkqa-'));process.env.WORLD_SEED='18699877';
process.env.NODE_ENV='test';
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
delete process.env.ACTIVE_WORLD;
const g=require('../server');
// Use the shipped client physics and packet scheduler. Only DOM, audio,
// network latency and the frame clock are simulated. The server resolves
// collisions from its own world, never from the client mesh.
function section(start,end){let i=src.indexOf(start),j=src.indexOf(end,i);if(i<0||j<i)throw Error(start);return src.slice(i,j)}
const three={exports:{}};
new Function('module','exports','!'+section('function(t,e){"object"==typeof exports','</script>'))(three,three.exports);
let t=0;
const client=new Function('THREE','performance',[
section('const clamp = (v,a,b)','const COLS=8'),'const T={},$=()=>null, Snd={step(){},splash(){}},camera=new THREE.PerspectiveCamera(),hotbar=[1],slot=0,settings={rd:4},adaptiveRadius=4;',
section('const BLOCKS = [null]','function rebuildChunkNeighbors'), 'SEED=18699877;initNoise();',
section('const player = {','const MAX_HEALTH'),section('const keys = {};','const objectRaycaster='),
section('const linkState={','const previewTypes='),section('function playerTick(','function linkReceipt('),
'const multiplayer={connected:true,socket:{bufferedAmount:0},sendTimer:0,send:()=>true};return {player,input,linkState,updatePlayer,playerTick,reconcile,multiplayer,getChunk,getBlock,chunks,ck,overrides,voxelKey};'
].join('\n'))(three.exports,{now:()=>t});
const {player:p,input,linkState:n,multiplayer:m}=client;
function run(label,x,z,angle,fps,rate,lag,seconds,fly=false,mixed=false){
t=1000;const y=fly?90:g.serverTopAt(x,z)+1.0001;
Object.assign(p,{yaw:angle,fly,jumpImpulse:false,supportPoint:undefined,onGround:!fly,sprint:!fly,autoStepUntil:0,stepVisualOffset:0});p.pos.set(x,y,z);p.vel.set(0,0,0);
Object.assign(n,{ready:true,seq:0,epoch:0,ack:0,lastTx:0,lastRx:t,lastPing:t,quality:rate===10?'weak':rate===15?'fair':'good',corrections:0});n.history.clear();n.offset.set(0,0,0);m.moveTime=m.sendTimer=0;
input.fwd=1;input.jump=false;
const c={mode:'creative',x,y,z,stream:true,lastStateAt:t,epoch:0};
let queue=[],back=[],samples=[],accepted=0,lastAt=0,skip=0;
// Preserve packet order when simulating a 450ms network stall.
m.send=d=>{
  if(d.type==='playerState'){
    let at=t+lag/2;
    if(lag&&t%2400>=1700&&t%2400<2150)at+=2150-t%2400;
    lastAt=Math.max(at,lastAt);
    queue.push([lastAt,d]);
  }
  return true;
};
for(let frame=0;frame<seconds*fps;frame++){
 t=1000+1000*(frame+1)/fps;n.lastRx=t;
 while(back.length&&t>=back[0][0])client.reconcile(back.shift()[1]);
 const cx=Math.floor(p.pos.x/16),cz=Math.floor(p.pos.z/16);
 for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)client.getChunk(i,j,true);
 if(mixed){
   input.jump=frame%(4*fps)<fps*.42;
   p.sprint=frame%(5*fps)<fps*3.6;
   p.yaw+=.32/fps;
 }
 client.updatePlayer(1/fps);client.playerTick(m,1/fps,false,t);
 while(queue.length&&t+1e-5>=queue[0][0]){
 const [at,d]=queue.shift(),now=Math.round(at);
 if(!g.movementWindow(c,d,now)){skip++;continue}
 if(!g.serverPlayerMotionValid(c,d.x,d.y,d.z,now,d)){
 if(samples.length<2)samples.push([Math.round(t),c.windowSeconds,...[d.x-c.x,d.y-c.y,d.z-c.z,c.y,d.y].map(v=>+v.toFixed(3)),d.autoStep]);c.epoch++;c.credit=100;
 back.push([t+lag/2,{seq:d.seq,epoch:c.epoch,x:c.x,y:c.y,z:c.z}]);
 }else{accepted++;Object.assign(c,{x:d.x,y:d.y,z:d.z,jump:d.jump,sprint:d.sprint,fly:d.fly,lastStateAt:now,ack:d.seq});}
 }
}
return {label,travel:+Math.hypot(c.x-x,c.z-z).toFixed(2),accepted,skip,reject:c.epoch,samples};
}

test('held sprint around corners and ledges never enters a correction loop',async t=>{
  await g.boot(false);
  t.after(()=>{g.close();fs.rmSync(process.env.DATA_DIR,{recursive:true,force:true})});
  for(const [fps,rate,lag] of [[60,20,0],[24,15,180],[12,10,350],[60,10,350]]){
    let accepted=0;
    for(let a=0;a<24;a++){
      const r=run('path'+a,8.5+16*(a%6),8.5+16*Math.floor(a/6),a*.77,fps,rate,lag,12);
      assert.equal(r.reject,0,JSON.stringify({fps,rate,lag,...r}));
      assert.equal(r.skip,0);
      assert.ok(r.accepted>=rate*11);
      if(a===5)assert.ok(r.travel>10,'player stuck against corner');
      accepted+=r.accepted;
    }
    for(let i=0;i<90;i++){
      const r=run('mixed'+i,-109.5+16*(i%10),-103.5+16*Math.floor(i/10),i*.433,fps,rate,lag,12,false,true);
      assert.equal(r.reject,0,JSON.stringify({fps,rate,lag,...r}));
      assert.equal(r.skip,0);
    }
    t.diagnostic(fps+' fps, '+lag+' ms RTT, '+accepted+' states');
  }
  assert.equal(run('flight',10,10,0,60,10,340,10,true).reject,0);
  const c={x:10.5,y:70,z:10.5,windowSeconds:.5,mode:'creative'};
  for(let z=7;z<=13;z++)for(let y=69;y<=73;y++)g.world.edits[[11,y,z]]=11;
  g.world.revision++;
  assert.equal(g.serverPlayerMotionValid(c,12.1,70,11.1,t,{sprint:true}),false,'solid wall');
  assert.equal(g.serverPlayerMotionValid(c,10.5,70,15.5,t,{sprint:true}),false,'too fast');
});
