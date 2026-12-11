const fs=require('node:fs');
const path=require('node:path');
const createRouteRecordingSink=new Function(fs.readFileSync(path.join(__dirname,'../public/ary-route-recording-sink.js'),'utf8')+'\nreturn createRouteRecordingSink;')();

const assert=require('node:assert/strict');
const nodeCrypto=require('node:crypto'); Object.defineProperty(globalThis,'crypto',{configurable:true,value:nodeCrypto.webcrypto});
let files=new Map(), writes=[], estimated=1000000000, gate=null, writeError=null, aborts=0;
const removeEntry=async (id)=>{files.delete(id)};
const dir={removeEntry,getFileHandle:async(id)=>{files.set(id,[]); return {
createWritable:async()=>({write:async b=>{ if(gate) await gate; if(writeError) throw writeError; files.get(id).push(b); writes.push(b.size); },
close:async()=>{}, abort:async()=>{aborts++}}),
getFile:async()=>new Blob(files.get(id))};}};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{storage:{
estimate:async()=>({quota:estimated,usage:0}),getDirectory:async()=>({getDirectoryHandle:async()=>dir})}}});
(async()=>{
const mem=await createRouteRecordingSink(3,'mp4',false);
await mem.append(new Blob(['abc'])); assert.equal(mem.size,3);
const mf=await mem.finish('video/mp4'); assert.equal(await mf.text(),'abc'); assert.equal(mf.type,'video/mp4');
await assert.rejects(mem.append(new Blob(['a'])),/ditutup/); await mem.dispose();
const large=await createRouteRecordingSink(440000000,'mp4',true);
await Promise.all([large.append(new Blob(['ccc'])),large.append(new Blob(['dd'])),large.append(new Blob(['e']))]);
assert.deepEqual(writes,[3,2,1]); const lf=await large.finish('video/mp4');
assert.equal(await lf.text(),'cccdde'); assert.equal(lf.type,'video/mp4'); assert.equal(files.size,1); await large.dispose(); assert.equal(files.size,0);
const over=await createRouteRecordingSink(6,'webm',false);
await assert.rejects(over.append(new Blob(['abcdefg'])),/ukuran|Ukuran/); await assert.rejects(over.finish('video/webm'),/Ukuran/); await over.dispose();
estimated=100; await assert.rejects(createRouteRecordingSink(100000000,'mp4',true),/Ruang/); estimated=1000000000; assert.equal(files.size,0);
const slow=await createRouteRecordingSink(440000000,'mp4',true);
let resume; gate=new Promise(r=>resume=r);
const a=slow.append(new Blob([new Uint8Array(10*1024*1024)]));
await Promise.resolve();
await assert.rejects(slow.append(new Blob([new Uint8Array(8*1024*1024)])),/terlalu lambat/);
resume(); await a; gate=null; await assert.rejects(slow.finish('video/mp4'),/terlalu lambat/);
await slow.dispose(); assert.equal(files.size,0); assert.equal(aborts,1);
const broken=await createRouteRecordingSink(440000000,'mp4',true);
writeError=new Error('simulated quota exhausted'); await assert.rejects(broken.append(new Blob(['abc'])),/quota/);
await assert.rejects(broken.finish('video/mp4'),/quota/); await broken.dispose(); assert.equal(files.size,0);
console.log('PASS: memory, ordered disk writes/MIME, size cap, quota headroom, pending cap, abort cleanup, write failure cleanup');
})().catch(err=>{console.error(err);process.exitCode=1});
