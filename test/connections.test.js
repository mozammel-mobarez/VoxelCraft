'use strict';
const {test}=require('node:test'),{fork}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{once}=require('node:events'),WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Each test file can run alone, including from a clean checkout.
require('../build-client');
test('20 live sockets, mixed protocols, position acknowledgments and authenticated rejoin',{timeout:30000},async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'multivc-'));
 const child=fork(path.resolve(__dirname,'../server.js'),[],{silent:true,env:{...process.env,TURSO_DATABASE_URL:'',TURSO_AUTH_TOKEN:'',HOST:'127.0.0.1',DATA_DIR:tmp,PORT:'0',NODE_ENV:'test',MAX_PLAYERS:'20'}});
 const all=[];
 t.after(async()=>{
   for(const c of all)c.socket.terminate();
   if(child.exitCode===null){
      const ended=once(child,'exit');
      if(child.connected)child.send('shutdown');else child.kill();
      await ended;
   }
   fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
 });
 child.stderr.resume();child.stdout.resume();
 let resets=0;
 const port=(await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('server stopped')})]))[0].port;
 function newClient(i,token=''){
  const socket=new WebSocket('ws://127.0.0.1:'+port+'/ws'), client={socket,i,acks:0,bytes:0,roster:[]};
  all.push(client);
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('missing join '+i)),12000);
   socket.on('error',reject);
   socket.on('open',()=>socket.send(JSON.stringify({type:'join',username:'user'+i,password:token?'':'temporary',sessionToken:token,packed:i%2,stream:true,range:5})));
   socket.on('message',d=>{
     const msg=JSON.parse(d);
     if(msg.type==='joined'){client.pos=msg.spawn;client.token=msg.sessionToken;client.id=msg.playerId}
     if(msg.type==='worldState'){clearTimeout(timer);resolve(client)}
     if(msg.type==='authRejected'||msg.type==='error'){clearTimeout(timer);reject(Error(JSON.stringify(msg)))}
     if(msg.type==='playerStateRejected')resets++;
     if(msg.type==='players'){client.bytes+=d.length;client.acks=msg.players.find(p=>p.id===client.id)?.ack||0}
     if(msg.type==='packedPlayers'){
       client.bytes+=d.length;client.acks=msg.ack;
       if(msg.reset)client.roster=[];
       for(const [index,id] of msg.updated)client.roster[index]=id;
     }
   });
  });
 }
 const url='http://127.0.0.1:'+port;
 const resp=await fetch(url,{headers:{'accept-encoding':'gzip'}});
 assert.ok(Number(resp.headers.get('content-length'))<(await resp.arrayBuffer()).byteLength);
 assert.equal((await fetch(url,{headers:{'if-none-match':resp.headers.get('etag')}})).status,304);
 await Promise.all(Array.from({length:20},(_,i)=>newClient(i)));
 for(const c of all)c.bytes=0;
 for(let seq=1;seq<=25;seq++){
   for(const c of all)c.socket.send(JSON.stringify({type:'playerState',...c.pos,seq,epoch:0,weak:c.i>=10,elapsedMs:50,yaw:seq*.1,range:5}));
   await sleep(50);
 }
 for(let i=0;i<30&&!all.every(c=>c.acks===25);i++)await sleep(100);
 assert.equal(all.filter(a=>a.acks===25).length,20);assert.equal(resets,0);
 for(const c of all.filter(c=>c.i%2))assert.equal(new Set(c.roster).size,20);
 console.log('Player update bytes for two low-data peers (old, compact)',all[10].bytes,all[11].bytes);
 assert.ok(all[11].bytes<all[10].bytes);
 const c=all[1];c.socket.close();await once(c.socket,'close');await sleep(100);
 const resumed=await newClient(c.i,c.token);
 assert.equal(resumed.id,c.id);assert.deepEqual(resumed.pos,c.pos);
});
