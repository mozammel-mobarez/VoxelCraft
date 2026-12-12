'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const temp=process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'vc-legacy-'));
delete process.env.TURSO_DATABASE_URL;delete process.env.TURSO_AUTH_TOKEN;delete process.env.ACTIVE_WORLD;
process.env.NODE_ENV='test';
const game=require('../server');
test('v1 JSON to SQLite, partial legacy ledger, idempotent reopen and backup validation',async t=>{
 t.after(()=>{if(game.db?.isOpen)game.close();fs.rmSync(temp,{recursive:true,force:true,maxRetries:4})});
 await game.boot(false);
 let player;
 game.atomic(()=>{
   player=game.authenticateAccount('oldplayer','samplepass','Legacy').profile.id;
   const id='cl_1234567890abcd12';
   game.world.claims.push({id,ownerId:player,ownerName:'Legacy',x:240,z:240,size:16,members:[],coOwners:[]});
   for(const delta of [200,300,-49])game.commitCoinTransaction({playerId:player,type:delta<0?'claim_purchase':'fixture',delta,propertyId:id});
   game.world.edits['-59,50,112']=11;
   game.saveWorld();
 });
 const snapshot=JSON.parse(JSON.stringify(game.fullBackupSnapshot()));
 for(const [name,data] of Object.entries(snapshot.files))fs.writeFileSync(path.join(temp,name),JSON.stringify(data));
 // Simulate a legacy installation with only its first transaction in SQLite.
 game.db.exec('DELETE FROM world_state; DELETE FROM world_chunks; DELETE FROM profiles; DELETE FROM accounts; DELETE FROM coin_ledger WHERE rowid>1');
 game.close();
 for(let pass=0;pass<2;pass++){
   await game.boot(false);
   const recovered=game.authenticateAccount('oldplayer','samplepass','Legacy');
   assert.equal(recovered.created,false);
   assert.equal(recovered.account.playerId,player);
   assert.equal(game.walletSnapshot(player).balance,451);
   assert.equal(game.world.edits['-59,50,112'],11);
   assert.equal(game.world.claims[0].paidLand,49);
   assert.equal(game.ledger.length,3);
   assert.equal(game.db.prepare('SELECT count(*) n FROM transactions').get().n,3);
   if(!pass)game.close();
 }
 const bad=structuredClone(snapshot);bad.positions.push({world:'main',player,x:10,y:90,z:20,health:50});
 assert.throws(()=>game.restoreFullBackup(bad),/manifest/);
 const legacy={format:snapshot.format,version:1,activeWorldId:'main',files:snapshot.files};
 assert.equal(game.restoreFullBackup(legacy).ledger,3);
 assert.equal(game.walletSnapshot(player).balance,451);
});
