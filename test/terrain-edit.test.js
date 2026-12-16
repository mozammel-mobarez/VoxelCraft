'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../client/index.html'),'utf8');
function section(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i);
  assert.ok(i>=0&&j>i);
  return src.slice(i,j);
}
// Hold the worker busy. The old scene graph must remain available while
// a new edit supersedes the in-flight result, including at a negative seam.
function terrain(){
  return new Function([
    'const H=80,CS=16,AIR=0,chunks=new Map(),overrides=new Map(),openDoors=new Set(),lanternOff=new Set();',
    "const ck=(x,z)=>[x,z].join(','),voxelKey=(x,y,z)=>[x,y,z].join(','),settings={ao:true};",
    'const linkState={},pendingOptimisticEdits=new Map(),mapWorldId="world",busyChunk={key:"-1,0"};',
    'function generateChunkData(){return new Uint8Array(CS*CS*H)} function markMapSnapshotsDirty(){}',
    section('function getChunk(cx,cz,create)','function rebuildChunkNeighbors'),
    section('function setBlock(x,y,z,id)','/* ========================================================='),
    section('const dirtyMeshes=new Set();','function resetWorker()'),
    section('function linkReceipt(m)','function netSample('),
    'return {getChunk,getBlock,dirtyMeshes,setBlock,busyChunk,linkReceipt,pendingOptimisticEdits};'
  ].join('\n'))();
}
test('placing and breaking at a four-chunk seam retain the rendered layers',()=>{
  const g=terrain();
  const mesh={},decor={};
  for(const x of [-1,0])for(const z of [-1,0])Object.assign(g.getChunk(x,z,true),{built:true,mesh,decor});
  const c=g.getChunk(-1,0);
  for(const id of [11,0,11]){
    g.dirtyMeshes.clear();
    assert.ok(g.setBlock(-1,30,0,id));
    assert.equal(g.getBlock(-1,30,0),id);
    assert.ok(g.busyChunk.stale);
    assert.equal(c.mesh,mesh);assert.equal(c.decor,decor);
    assert.equal(c.decorDirty,true);
    assert.deepEqual([...g.dirtyMeshes].sort(),['-1,-1','-1,0','0,-1','0,0']);
  }
});
test('re-entering a tile removes obsolete edits without unloading it or losing a pending change',()=>{
  const g=terrain(),c=g.getChunk(-1,0,true);
  const mesh={},decor={};
  Object.assign(c,{built:true,mesh,decor});
  g.setBlock(-2,31,2,1);
  g.pendingOptimisticEdits.set('-2,31,2',{});
  const msg={type:'chunkEdits',entered:['-1,0'],worldId:'world',edits:{}};
  g.linkReceipt(msg);
  assert.equal(g.getBlock(-2,31,2),1);
  g.pendingOptimisticEdits.clear();
  g.linkReceipt(msg);
  assert.equal(g.getBlock(-2,31,2),0);
  assert.equal(g.getChunk(-1,0),c);
  assert.equal(c.mesh,mesh);assert.equal(c.decor,decor);
});
