'use strict';
// Canonical runtime state. Row sets and edit chunks are changed in the same
// SQLite transaction as wallets, requests and ledger entries.
const collections={claims:'claims',npcProperties:'properties',marketListings:'listings',marketHistory:'sales',constructionJobs:'jobs',rentalOffers:'rental_offers',rentalContracts:'rentals',companies:'companies',landAuctions:'auctions'};
const cell=(x,z)=>Math.floor(x/16)+','+Math.floor(z/16);
const indexes=new WeakMap();
function indexWorld(w) {
  let idx=indexes.get(w);
  if(idx && idx.ref===w.edits)return idx;
  const cells=new Map(),columns=new Map(),dirty=new Set();
  function update(k,id,init=false){
    const [x,y,z]=k.split(',').map(Number),key=cell(x,z), col=x+','+z;
    if(![x,y,z].every(Number.isInteger))throw Error('Bad edit coordinate');
    if(!cells.has(key))cells.set(key,new Map());
    if(!columns.has(col))columns.set(col,new Map());
    if(id===undefined){
      cells.get(key).delete(k); columns.get(col).delete(y);
      if(!columns.get(col).size) columns.delete(col);
    }else{
      cells.get(key).set(k,id);columns.get(col).set(y,id);
    }
    if(!init)dirty.add(key);
  }
  for(const k of Object.keys(w.edits))update(k,w.edits[k],true);
  w.edits=new Proxy(w.edits,{
    set(obj,k,v){if(obj[k]!==v){update(k,v);obj[k]=v;}return true},
    deleteProperty(obj,k){update(k,undefined);delete obj[k];return true}
  });
  idx={ref:w.edits,cells,columns,dirty,initial:true};
  indexes.set(w,idx);return idx;
}
function parcelEdits(w,x,z){return indexWorld(w).cells.get(cell(x,z))||new Map()}
function attach(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS world_state(id TEXT PRIMARY KEY, meta TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS world_chunks(world_id TEXT, chunk TEXT, edits TEXT NOT NULL, PRIMARY KEY(world_id,chunk));
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
    CREATE TABLE IF NOT EXISTS operations(player TEXT,request TEXT,kind TEXT, PRIMARY KEY(player,request));
    CREATE TABLE IF NOT EXISTS positions(world TEXT,player TEXT,x REAL,y REAL,z REAL,health REAL, PRIMARY KEY(world,player));
    CREATE VIEW IF NOT EXISTS wallets AS SELECT id, wallet_balance AS balance,wallet_updated_at AS updated FROM profiles;
    CREATE VIEW IF NOT EXISTS transactions AS SELECT * FROM coin_ledger;
    CREATE VIEW IF NOT EXISTS businesses AS SELECT world_id,id,json_extract(data,'$.businessLicense') AS license FROM claims WHERE json_type(data,'$.businessLicense')='object';
    CREATE VIEW IF NOT EXISTS block_edits AS SELECT world_id,chunk,j.key AS xyz,j.value AS block FROM world_chunks,json_each(edits) j;
  `);
  const rows=[];
  for(const [field,name] of Object.entries(collections)){
    db.exec('CREATE TABLE IF NOT EXISTS '+name+'(world_id TEXT,id TEXT,seq INTEGER,data TEXT,PRIMARY KEY(world_id,id))');
    rows.push({name,field,read:db.prepare('SELECT * FROM '+name+' WHERE world_id=? ORDER BY seq'),
      write:db.prepare('INSERT OR REPLACE INTO '+name+' VALUES (?,?,?,?)'),
      remove:db.prepare('DELETE FROM '+name+' WHERE world_id=? AND id=?')});
  }
  const persist=db.prepare('INSERT OR REPLACE INTO world_state VALUES (?,?)');
  const saveChunk=db.prepare('INSERT OR REPLACE INTO world_chunks VALUES(?,?,?)');
  const readChunks=db.prepare('SELECT * FROM world_chunks WHERE world_id=?');
  const set=db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)');
  const get=db.prepare('SELECT value FROM settings WHERE key=?');
  const known=new Map();
  function write(w){
    const idx=indexWorld(w);
    if(idx.initial){
      db.prepare('DELETE FROM world_chunks WHERE world_id=?').run(w.id);
      for(const key of idx.cells.keys())idx.dirty.add(key);
      idx.initial=false;
    }
    for(const key of idx.dirty)saveChunk.run(w.id,key,JSON.stringify(Object.fromEntries(idx.cells.get(key))));
    idx.dirty.clear();
    const {edits,...meta}=w;
    for(const r of rows){
      const tag=w.id+'/'+r.name;
      const before=known.get(tag)||new Map(r.read.all(w.id).map(row=>[row.id,row.seq+':'+row.data]));
      const after=new Map();
      for(const [i,v] of (meta[r.field]||[]).entries()){
        const id=String(v.id||i),data=JSON.stringify(v),val=i+':'+data;
        if(after.has(id)) throw Error('Duplicate '+r.name+' ID');
        if(before.get(id)!==val)r.write.run(w.id,id,i,data);
        after.set(id,val);
      }
      for(const id of before.keys())if(!after.has(id))r.remove.run(w.id,id);
      known.set(tag,after);delete meta[r.field];
    }
    persist.run(w.id,JSON.stringify(meta));
  }
  function read(){
    return db.prepare('SELECT * FROM world_state').all().map(row=>{
      const w=JSON.parse(row.meta);w.edits={};
      for(const r of rows)w[r.field]=r.read.all(w.id).map(x=>JSON.parse(x.data));
      for(const c of readChunks.iterate(w.id))Object.assign(w.edits,JSON.parse(c.edits));
      indexWorld(w).initial=false;return w;
    });
  }
  function clear(){
    known.clear();
    for(const t of ['world_state','world_chunks','settings','accounts','profiles','coin_ledger','spawn_reservations','operations','positions',...Object.values(collections)])db.exec('DELETE FROM '+t);
  }
  return {write,read,clear,get:k=>get.get(k)?.value,set:(k,v)=>set.run(k,v)};
}
module.exports={indexWorld,parcelEdits,attach};
