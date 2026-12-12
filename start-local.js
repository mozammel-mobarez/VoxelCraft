'use strict';
// Single-user launcher. It intentionally ignores cloud and hosting variables.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {fork,spawn}=require('node:child_process');
const data=path.join(__dirname,'data');
const port=3137, url='http://127.0.0.1:'+port;
if(+process.versions.node.split('.')[0]<24){console.error('Please use Node.js 24 or the portable Windows build.');process.exit(1)}
fs.mkdirSync(data,{recursive:true});
function localKey(name){
 const file=path.join(data,name+'.txt');
 if(!fs.existsSync(file))fs.writeFileSync(file,crypto.randomBytes(28).toString('hex'),{mode:0o600,flag:'wx'});
 return fs.readFileSync(file,'utf8').trim();
}
const env={...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:data,NODE_ENV:'production',
 ADMIN_TOKEN:localKey('admin-key'),SESSION_SECRET:localKey('session-key')};
for(const key of ['TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','ACTIVE_WORLD','NODE_OPTIONS','WORLD_SEED','WORLD_NAME'])delete env[key];
const guard=require('node:net').createServer();
guard.on('error',()=>{console.error('Port 3137 is busy. Close the previous test window first.');process.exitCode=1});
guard.listen(port,'127.0.0.1',()=>guard.close(()=>{
 require('./build-client');
 const game=fork(path.join(__dirname,'server.js'),[],{env,cwd:__dirname});
 let stopping=false;
 function stop(){if(!stopping&&game.connected){stopping=true;game.send('shutdown')}}
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
 game.on('exit',code=>process.exit(code??1));
 game.on('message',m=>{
  if(!m.ready)return;
  console.log('\nGame: '+url+'\nAdmin: '+url+'/admin   (key in data/admin-key.txt)\nType Q and press Enter to save and exit.');
  if(process.platform==='win32'&&!process.argv.includes('--no-open')){
    const browser=spawn('explorer.exe',[url],{stdio:'ignore',detached:true});
    browser.on('error',()=>console.log('Open '+url+' in your browser.'));browser.unref();
  }
  process.stdin.setEncoding('utf8');
  process.stdin.on('data',s=>{if(s.trim().toLowerCase()==='q')stop()});
 });
}));
