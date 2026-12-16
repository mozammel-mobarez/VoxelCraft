'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fork}=require('node:child_process'),{once}=require('node:events');
const WebSocket=require('ws');

test('two players build, operate, transfer and rent a property over WebSocket',{timeout:45000},async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vc-journey-'));
  const env={NODE_ENV:'test',DATA_DIR:tmp,HOST:'127.0.0.1',PORT:'0',WORLD_SEED:'18699877',
    TURSO_DATABASE_URL:'',TURSO_AUTH_TOKEN:'',ACTIVE_WORLD:'',
    NPC_CONSTRUCTION_TICK_MS:'1000',NPC_CONSTRUCTION_EDITS_PER_TICK:'64'};
  Object.assign(process.env,env);
  const g=require('../server');
  const sockets=[];
  let child;
  t.after(async()=>{
    for(const ws of sockets)ws.terminate();
    if(child&&child.exitCode===null&&child.signalCode===null){
      const exit=once(child,'exit');
      if(child.connected)child.send('shutdown');else child.kill();
      await exit;
    }
    fs.rmSync(tmp,{recursive:true,force:true});
  });
  await g.boot(false);
  const password='isolated-fixture';
  // Test positions and funds remove travel and waiting for passive income.
  // The parcel, home and every subsequent action use the game protocol.
  try{
    g.atomic(()=>{
      for(const name of ['builder','visitor']){
        const {profile}=g.authenticateAccount(name,password,name);
        g.savePosition({joined:true,playerId:profile.id,x:164.5,y:39.001,z:164.5});
        if(name==='visitor')g.commitCoinTransaction({playerId:profile.id,type:'fixture',delta:500000});
      }
    });
  }finally{g.close()}
  child=fork(path.resolve(__dirname,'../server.js'),[],{silent:true,env});
  child.stderr.pipe(process.stderr);
  const [{port}]=await once(child,'message');
  let request=0;
  async function join(username){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');
    sockets.push(ws);
    await once(ws,'open');
    function send(type,data={},expect=type){
      const requestId='journey-'+(++request);
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>finish(new Error('No '+expect+' after '+type)),5000);
        function finish(err,value){
          clearTimeout(timer);ws.off('message',receive);
          if(err)reject(err);else resolve(value);
        }
        function receive(buf){
          const m=JSON.parse(buf);
          if(m.requestId!==requestId)return;
          if(m.type===expect)finish(null,m);
          else if(/Rejected$/.test(m.type)||m.type==='error')finish(new Error(type+' '+m.reason+' '+m.message));
        }
        ws.on('message',receive);
        ws.send(JSON.stringify({...data,type,requestId}));
      });
    }
    const {playerId}=await send('join',{username,name:username,password,stream:true,range:5},'joined');
    return {send,playerId};
  }
  const a=await join('builder'),b=await join('visitor');
  const plot={x:168,z:168};
  const quote=await a.send('claimPreview',plot);
  assert.equal(quote.ok,true);assert.equal(quote.price,0);
  const {claim}=await a.send('claimConfirm',{...plot,expectedPrice:0},'claimGranted');
  const claimId=claim.id,door={x:161,y:36,z:163};
  await b.send('blockPlace',{...door,id:11,oldId:0},'permissionRejected');
  await a.send('businessRegister',{claimId,businessType:'shop'},'businessRegisterRejected');
  const place=(pos,id)=>a.send('blockPlace',{...pos,id,oldId:0},'blockUpdate');
  const remove=(pos,id)=>a.send('blockBreak',{...pos,oldId:id},'blockUpdate');
  for(let x=161;x<=166;x++)for(let z=161;z<=166;z++)for(let y=35;y<=38;y++){
    if(y>35&&y<38&&x>161&&x<166&&z>161&&z<166)continue;
    const id=x===door.x&&z===door.z&&[36,37].includes(y)?44:11;
    await place({x,y,z},id);
  }
  const pair=onceDoorPair(sockets[0]);
  await a.send('doorToggle',door,'doorState');
  assert.deepEqual(await pair,[36,37]);
  await a.send('doorToggle',door,'doorState');
  const light={x:163,y:36,z:163};
  await place(light,45);
  assert.equal((await a.send('lightToggle',light,'lightState')).on,false);
  await remove(light,45);
  await place(light,50);
  await a.send('objectInteract',{...light,object:'chest'},'objectInteractAccepted');
  await remove(light,50);
  const analysis=await a.send('propertyAnalyze',{claimId},'propertyReport');
  assert.equal(g.propertyCompletion(analysis.report),true);
  await a.send('businessRegister',{claimId,businessType:'workshop',name:'Ridge Works'},'businessRegistered');
  const fee=(await b.send('businessVisit',{claimId},'businessVisitAccepted')).fee;
  assert.ok(fee>0);
  assert.equal((await b.send('businessVisit',{claimId},'businessVisitRejected')).reason,'visit_cooldown');
  const {company}=await a.send('companyCreate',{name:'Summit'},'companyCreated');
  const companyId=company.id;
  await a.send('companyInvite',{companyId,targetPlayerId:b.playerId},'companyInviteSent');
  await b.send('companyJoin',{companyId},'companyJoined');
  await a.send('companyAttachBusiness',{companyId,claimId},'companyBusinessAttached');
  await a.send('companyDetachBusiness',{claimId},'companyBusinessDetached');
  await b.send('companyLeave',{companyId},'companyLeft');
  const {listing}=await a.send('propertyList',{claimId,premiumPercent:5},'propertyListed');
  await a.send('blockBreak',{...door,oldId:44},'permissionRejected');
  const sale=await b.send('propertyBuy',{listingId:listing.id},'propertyBought');
  assert.equal(sale.claim.ownerId,b.playerId);
  assert.equal(sale.claim.businessLicense.type,'workshop');
  assert.equal(sale.wallet.balance,500000-fee-listing.askingPrice);
  const {offer}=await b.send('rentalOfferCreate',{claimId,pricePerCycle:10,deposit:25,durationCycles:3},'rentalOfferCreated');
  const {contract}=await a.send('rentalAccept',{offerId:offer.id},'rentalAccepted');
  await a.send('doorToggle',door,'doorState');
  await a.send('blockBreak',{...door,oldId:44},'permissionRejected');
  await a.send('rentalCancel',{contractId:contract.id},'rentalCancelled');
  const plan={claimId,planId:'workshop_annex',x:169,z:168};
  const preview=await b.send('constructionPreview',plan);
  assert.ok(preview.ok,preview.reason);
  const {job}=await b.send('constructionOrder',plan,'constructionOrdered');
  const cancelled=await b.send('constructionCancel',{jobId:job.id},'constructionCancelled');
  assert.equal(cancelled.job.status,'cancelled');
  const next=await b.send('constructionOrder',plan,'constructionOrdered');
  const finished=await waitForConstruction(b,next.job.id);
  assert.equal(finished.status,'completed');
  const {auctions}=await b.send('landAuctions');
  await b.send('landAuctionBid',{auctionId:auctions[0].id,amount:50000},'landAuctionBidAccepted');
  const lot={x:56,z:56};
  const quote2=await b.send('claimPreview',lot);
  assert.ok(quote2.ok,quote2.reason);
  const lot2=await b.send('claimConfirm',{...lot,expectedPrice:quote2.price},'claimGranted');
  const building={x:50,z:50,prefabId:'cottage_small',rotation:0};
  const prefab=await b.send('prefabPreview',building);
  assert.ok(prefab.ok,prefab.reason);
  const result=await b.send('prefabPlace',building,'prefabPlaced');
  assert.ok(result.blocksPlaced>0);
  const built=await b.send('propertyAnalyze',{claimId:lot2.claim.id},'propertyReport');
  assert.ok(g.propertyCompletion(built.report),JSON.stringify(built.report.structure));
  t.diagnostic('112 blocks, visitor fee '+fee+', sale '+listing.askingPrice+', commission '+sale.commission+', prefab '+result.blocksPlaced+' blocks');
});

async function waitForConstruction(client,id){
  for(let i=0;i<20;i++){
    await new Promise(resolve=>setTimeout(resolve,150));
    const state=await client.send('constructionJobs');
    const job=state.jobs.find(job=>job.id===id);
    if(job&&!['queued','active'].includes(job.status))return job;
  }
  throw new Error('Construction did not finish');
}

function onceDoorPair(ws){
  return new Promise(resolve=>{
    const parts=[];
    function handle(raw){
      const msg=JSON.parse(raw);
      if(msg.type==='doorState'&&msg.open)parts.push(msg.y);
      if(parts.length===2){ws.off('message',handle);resolve(parts)}
    }
    ws.on('message',handle);
    setTimeout(()=>{ws.off('message',handle);resolve(parts)},1500).unref();
  });
}
