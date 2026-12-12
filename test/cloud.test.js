'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const Cloud=require('../cloud');
test('checkpoint publish, cold boot, injected network errors, stale writer, corruption',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vc-check-')),remote=new DatabaseSync(':memory:');
 const connections=[remote];
 t.after(()=>{for(const db of connections)db.close();fs.rmSync(tmp,{recursive:true,force:true})});
 function client(id){
  const dataDir=path.join(tmp,id);fs.mkdirSync(dataDir);
  const c=new Cloud({dataDir,url:'http://localhost',token:'test'});
  c.execute=async queries=>queries.map(({sql,args=[]})=>{
   if(c.fail&&sql.includes(c.fail))throw Error('network failure');
   return remote.prepare(sql).all(...args);
  });
  return c;
 }
 const first=client('first');await first.pull();
 const db=new DatabaseSync(path.join(first.dataDir,'voxelcraft.sqlite'));connections.push(db);first.db=db;
 db.exec("CREATE TABLE world_state(id TEXT PRIMARY KEY,meta TEXT);INSERT INTO world_state VALUES('main','original')");
 assert.equal((await first.push()).pushed,1);
 const saved=first.head;
 const bad=client('second');bad.fail='SELECT current';
 await assert.rejects(()=>bad.pull());bad.fail=null;bad.db=db;
 assert.equal((await bad.push({force:true})).pushed,0);
 db.exec("UPDATE world_state SET meta='modified'");
 first.fail='UPDATE vc_head';
 assert.ok((await first.push()).error);
 assert.equal(remote.prepare('select current from vc_head').get().current,saved);
 const c=client('third');await c.pull();
 c.db=new DatabaseSync(path.join(c.dataDir,'voxelcraft.sqlite'));connections.push(c.db);
 assert.equal(c.db.prepare('SELECT meta FROM world_state').get().meta,'original');
 first.fail=null;assert.ok((await first.push()).pushed);
 c.db.exec("UPDATE world_state SET meta='stale'");
 assert.match((await c.push()).error,/head changed/);
 assert.equal(remote.prepare('select previous from vc_head').get().previous,saved);
 remote.exec("UPDATE vc_blocks SET bytes='x'");
 const corrupt=client('corrupt');await assert.rejects(()=>corrupt.pull());
 assert.equal(fs.existsSync(path.join(corrupt.dataDir,'voxelcraft.sqlite')),false);
});
