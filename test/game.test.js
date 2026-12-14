'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tmp=process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'vox-game-'));
delete process.env.TURSO_DATABASE_URL;delete process.env.TURSO_AUTH_TOKEN;delete process.env.ACTIVE_WORLD;
process.env.NODE_ENV='test';process.env.RENT_TICK_MS='30000';process.env.WORLD_SEED='18699877';
const g=require('../server');
let seller,buyer,tenant,claim;
function account(name,balance=0){
 const p=g.authenticateAccount(name,'test-local',name).profile;
 if(balance)g.commitCoinTransaction({playerId:p.id,type:'fixture',delta:balance});
 return {playerId:p.id,name};
}
const balance=p=>g.walletSnapshot(p.playerId).balance;
function house(roof=true,material=11){
 const w=g.world;w.edits={};w.doors={};w.revision++;
 for(let x=160;x<166;x++)for(let z=160;z<166;z++)for(let h=0;h<=3;h++)
 if(!h||(h===3&&roof)||(h<3&&(x===160||x===165||z===160||z===165)))
 w.edits[[x,h+35,z]]=x===160&&z===162&&h===1?44:material;
 return g.analyzeProperty(claim);
}
before(async()=>{
 await g.boot(false);
 g.atomic(()=>{seller=account('seller');buyer=account('buyer',2000);tenant=account('tenant',900)});
});
after(()=>{g.close();fs.rmSync(tmp,{recursive:true,force:true})});
test('parcel edges, negative coordinates and protected plots',()=>{
 for(const x of [-17,-16,-15,-1,0,15,16,17,161,175,176])assert.equal(g.landRegistryEntry(x,x).x,Math.floor(x/16)*16);
 for(const x of [8,136]){
  assert.equal(g.validateClaimRequest(seller.playerId,x,x).ok,false);
  assert.equal(g.landRegistryEntry(x,x).purchase.available,false);
 }
});
test('house, roof, doors and neutral material payout',()=>{
 claim={id:'cl_1234567890123456',ownerId:seller.playerId,ownerName:'seller',x:160,z:160,size:16,coOwners:[],members:[]};
 g.world.claims.push(claim);
 assert.equal(g.propertyCompletion(house(false)),false);
 const diamond=house(true,35),oak=house();
 assert.equal(g.propertyCompletion(oak),true);
 assert.equal(oak.values.npcPayout,diamond.values.npcPayout);
 g.world.doors['160,36,162']=true;
 assert.equal(g.propertyCompletion(g.analyzeProperty(claim)),true);
 g.world.doors={};g.saveWorld();
});
test('sale invalidates old rent, ledger and owner survive a database reopen',async()=>{
 g.atomic(()=>{
   const a=g.rentalCreateOffer(seller,claim.id,100,200,3);assert.ok(a.ok);
   const listing=g.marketListClaim(seller,claim.id,1000).listing;
   assert.ok(g.marketBuyClaim(buyer,listing.id).ok);
   assert.equal(g.rentalAccept(tenant,a.offer.id).ok,false);
   assert.equal(balance(seller),950);assert.equal(balance(tenant),900);
   const fresh=g.rentalCreateOffer(buyer,claim.id,100,200,1);
   assert.ok(g.rentalAccept(tenant,fresh.offer.id).ok);
 });
 assert.equal(g.ledger.length,8);g.close();await g.boot(false);
 assert.equal(g.ledger.length,8);assert.equal(balance(buyer),1100);assert.equal(balance(tenant),600);
 claim=g.world.claims[0];assert.equal(claim.ownerId,buyer.playerId);assert.equal(g.propertyCompletion(g.analyzeProperty(claim)),true);
 assert.equal(g.db.prepare('SELECT count(*) n FROM block_edits').get().n,112);
});
test('last paid cycle remains usable until expiry, one deposit refund',()=>{
 const contract=g.world.rentalContracts[0],now=Date.now;
 try{
  Date.now=()=>contract.endsAt-29500;g.atomic(g.runRentalCycle);
  assert.equal(contract.status,'active');assert.equal(g.claimAccess(tenant,160,162,'use').ok,true);
  assert.equal(g.claimAccess(tenant,160,162,'build').ok,false);assert.equal(balance(tenant),600);
  Date.now=()=>contract.endsAt+1;g.atomic(g.runRentalCycle);g.atomic(g.runRentalCycle);
  assert.equal(balance(tenant),800);assert.equal(g.claimAccess(tenant,160,162,'use').ok,false);
 }finally{Date.now=now}
});
test('shop pauses on demolition, resumes after rebuild',()=>{
 g.atomic(()=>{
   assert.ok(g.businessRegister(buyer,claim.id,'shop','Shop').ok);
   g.runBusinessCycle();const b=balance(buyer);assert.ok(b>1100);
   g.world.edits={};g.world.revision++;g.runBusinessCycle();assert.equal(balance(buyer),b);
   house();g.runBusinessCycle();assert.ok(balance(buyer)>b);
 });
});
test('interruption rolls back both money and ownership',()=>{
 const b=balance(buyer),len=g.ledger.length;
 assert.throws(()=>g.atomic(()=>{
   g.commitCoinTransaction({playerId:buyer.playerId,delta:-10,type:'test'});
   claim.ownerId=tenant.playerId;g.saveWorld();throw Error('Simulated power loss');
 }));
 claim=g.world.claims[0];assert.equal(claim.ownerId,buyer.playerId);assert.equal(balance(buyer),b);assert.equal(g.ledger.length,len);
});
test('backup is replace-only, corruption rejected, top cache isolated',()=>{
 const w=g.world;w.edits['169,70,169']=11;w.revision++;g.saveWorld();
 const copy=JSON.parse(JSON.stringify(g.fullBackupSnapshot()));
 assert.equal(g.serverTopAt(169,169),70);
 const next=g.createRandomWorld({name:'other',seed:w.seed});
 next.revision=w.revision;next.edits['169,55,169']=11;g.switchActiveWorld(next.id);
 assert.equal(g.serverTopAt(169,169),55);
 const bad=structuredClone(copy);delete bad.files['worlds/main.json'];assert.throws(()=>g.restoreFullBackup(bad));
 assert.equal(g.world.id,next.id);
 const result=g.restoreFullBackup(copy);assert.equal(result.worlds,1);assert.equal(g.serverTopAt(169,169),70);
});
test('batched sprint positions accepted, old sequence discarded, impossible motion rejected',()=>{
 for(const gap of [0,150,300,500,1300,2000,2400]){
   const c={mode:'creative',x:2,y:90,z:2,lastStateAt:1000};
   for(let seq=1;seq<=50;seq++){
    const now=1000+Math.max(gap,seq*50),msg={seq,elapsedMs:50,sprint:true};
    assert.ok(g.movementWindow(c,msg,now));assert.ok(g.serverPlayerMotionValid(c,c.x+.33,90,2,now,msg));
    c.x+=.33;c.lastStateAt=now;
   }
   assert.equal(g.movementWindow(c,{seq:15},3600),false);
   assert.equal(g.serverPlayerMotionValid(c,500,90,2,3650,{sprint:true}),false);
 }
});
test('repeated economic request, position persistence and bounded join',()=>{
 const c={joined:true,playerId:buyer.playerId,ws:{readyState:1,send(){}},x:30,y:90,z:10,health:76,stream:true};
 let times=0;
 for(let i=0;i<2;i++)g.dispatch(c,{requestId:'same',type:'claimConfirm',commit:true},()=>times++);
 assert.equal(times,1);g.savePosition(c);c.x=12;g.resumePosition(c);assert.equal(c.x,30);
 const before=JSON.stringify(g.worldState(c)).length;
 for(let j=0;j<100000;j++)g.world.edits[[2300+Math.floor(j/400),35,300+j%400]]=11;
 const after=JSON.stringify(g.worldState(c)).length;assert.equal(after,before);
 const timesMs=[];
 for(let i=0;i<20;i++){let t=performance.now();g.analyzeProperty(g.world.claims[0]);timesMs.push(performance.now()-t)}
 console.log('100k remote edits, same join bytes',before,'median analysis ms',timesMs.sort((a,b)=>a-b)[10]);
});
