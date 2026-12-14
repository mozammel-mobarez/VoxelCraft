'use strict';
// Opt-in Turso checkpoints. Immutable compressed blocks, then one CAS on the
// head pointer. A partial upload is invisible. Keep the preceding generation.
const {RemoteStore}=require('./remote-store');
const {backup,DatabaseSync}=require('node:sqlite');
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
const {promisify}=require('node:util');
const gzip=promisify(require('node:zlib').gzip),unzip=promisify(require('node:zlib').gunzip);
const hash=b=>createHash('sha256').update(b).digest('hex');
class Cloud extends RemoteStore{
  async pull(){
    this.ready=false;
    if(!this.enabled){
      if(this.url||this.token)throw Error('Incomplete Turso configuration');
      return {restored:0};
    }
    await this.ensureSchema();
    await this.execute([{sql:'CREATE TABLE IF NOT EXISTS vc_blocks(id TEXT PRIMARY KEY,bytes TEXT NOT NULL)'},{sql:'CREATE TABLE IF NOT EXISTS vc_head(id INTEGER PRIMARY KEY,current TEXT,previous TEXT)'},
      {sql:'INSERT OR IGNORE INTO vc_head VALUES(1,NULL,NULL)'}]);
    const [[head]]=await this.execute([{sql:'SELECT current,previous FROM vc_head WHERE id=1'}]);
    this.head=head.current;
    const file=path.join(this.dataDir,'voxelcraft.sqlite');
    const exists=await fs.stat(file).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(exists){
      const db=new DatabaseSync(file,{readOnly:true});
      try {
        if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='world_state'").get()){
          const tag=await fs.readFile(file+'.remote','utf8').catch(()=>'');
          if((head.current||'')!==tag)throw Error('Local/cloud divergence. Restore to a fresh data directory.');
          this.ready=true;return {local:true};
        }
      }finally{db.close()}
    }
    if(!head.current){
      const result=await super.pull();
      if(result.error)throw Error(result.error);
      this.ready=false;
      if(result.remote && result.restored!==result.remote && exists)throw Error('Legacy snapshots conflict. Use an empty data directory.');
      if(result.remote && !this.hashes.has('worlds/main.json'))throw Error('Incomplete legacy snapshot');
      this.ready=true;return result;
    }
    if(exists)throw Error('Use an empty directory when migrating to cloud checkpoints');
    const m=JSON.parse(head.current),chunks=[];
    for(const id of m.blocks){
      const [[row]]=await this.execute([{sql:'SELECT bytes FROM vc_blocks WHERE id=?',args:[id]}]);
      const data=await unzip(Buffer.from(row.bytes,'base64'));
      if(hash(data)!==id)throw Error('Snapshot block checksum mismatch');
      chunks.push(data);
    }
    const data=Buffer.concat(chunks);
    if(hash(data)!==m.digest)throw Error('Snapshot checksum mismatch');
    await fs.writeFile(file+'.partial',data);
    const check=new DatabaseSync(file+'.partial',{readOnly:true});
    try{
      if(check.prepare('PRAGMA quick_check').get().quick_check!=='ok'||!check.prepare('SELECT id FROM world_state LIMIT 1').get())throw Error('Invalid snapshot');
    }finally{check.close()}
    await fs.rename(file+'.partial',file);
    await fs.writeFile(file+'.remote',head.current);
    this.ready=true;return {restored:1};
  }
  async push({force=false}={}){
    if(!this.enabled)return {pushed:0};
    if(this.writerConflict)return {pushed:0,error:this.lastError};
    if(!this.ready||!this.db)return {pushed:0,error:'Waiting for verified recovery'};
    if(this.pushing){await this.pushing;if(!force)return {pushed:0};return this.push({force:true})}
    this.pushing=this.upload().catch(e=>{this.lastError=e.message;console.error('Checkpoint failed:',e.message);return {pushed:0,error:e.message}}).finally(()=>this.pushing=null);
    return this.pushing;
  }
  retireWriter() {
    this.writerConflict = true;
    this.stop();
    throw Error('Cloud head changed. Writes are paused on this instance.');
  }
  async acceptCheckpoint(manifest) {
    this.head = manifest;
    this.pendingManifest = null;
    this.lastError = null;
    this.lastPushAt = JSON.parse(manifest).now;
    await fs.writeFile(path.join(this.dataDir, 'voxelcraft.sqlite.remote'), manifest);
  }
  async upload(){
    // A transport failure can hide a successful CAS. Check the exact manifest
    // before sending another write or retiring this instance.
    if (this.pendingManifest) {
      const [[head]] = await this.execute([{ sql: 'SELECT current FROM vc_head WHERE id=1' }]);
      if (head.current === this.pendingManifest) await this.acceptCheckpoint(head.current);
      else if (head.current === this.head) this.pendingManifest = null;
      else this.retireWriter();
    }
    const file=path.join(this.dataDir,'checkpoint.tmp');
    await backup(this.db,file);
    const data=await fs.readFile(file);
    await fs.unlink(file);
    const prev=this.head?JSON.parse(this.head):{blocks:[]};
    const blocks=[],digest=hash(data);
    if(prev.digest===digest){this.lastError=null;return {pushed:0}}
    let count=0;
    for(let i=0;i<data.length;i+=262144){
      const part=data.subarray(i,i+262144),id=hash(part);
      blocks.push(id);
      if(prev.blocks.includes(id))continue;
      const bytes=(await gzip(part,{level:3})).toString('base64');
      await this.execute([{sql:'INSERT OR IGNORE INTO vc_blocks VALUES(?,?)',args:[id,bytes]}]); count++;
    }
    const now=new Date().toISOString(),next=JSON.stringify({blocks,digest,now});
    this.pendingManifest = next;
    const [result]=await this.execute([{sql:'UPDATE vc_head SET previous=current,current=? WHERE id=1 AND current IS ? RETURNING current',args:[next,this.head]}]);
    if (result[0]?.current !== next) this.retireWriter();
    await this.acceptCheckpoint(next);
    // Remove only blocks previously referenced by this writer, outside both retained generations.
    const stale=(this.previous||[]).filter(k=>!blocks.includes(k)&&!prev.blocks.includes(k));
    this.previous=prev.blocks;
    if(stale.length)await this.execute([{sql:"DELETE FROM vc_blocks WHERE id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM vc_head WHERE current=?)",args:[JSON.stringify(stale),next]}]);
    return {pushed:count};
  }
}
module.exports=Cloud;
