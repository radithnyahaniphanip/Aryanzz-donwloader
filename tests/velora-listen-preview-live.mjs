import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
const origin="https://velora-listen-preview.aryanz.workers.dev";
const endpoint=origin+"/api/velora/listen-together";
const state={trackId:"qaFixture123",positionMs:10000,playing:true,speed:1};
async function post(data,status){
  const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(15000),redirect:"error"});
  assert.equal(response.status,status,"Unexpected status for "+data.action);
  return response.json();
}
const ready=await fetch(origin+"/health",{signal:AbortSignal.timeout(15000),redirect:"error"});
assert.equal(ready.status,200);
assert.equal((await ready.json()).ok,true);
const created=await post({action:"create",state},200);
const {room,host}=created;
assert.match(room,/^[a-f0-9]{32}$/);assert.match(host,/^[a-f0-9]{64}$/);
let closed=false;
try{
  const read=await post({action:"read",room},200);
  assert.deepEqual(read.state,state);assert.equal(read.seq,1);
  assert.ok(!JSON.stringify(read).includes(host));
  await post({action:"update",room,host:"0".repeat(64),state},403);
  await delay(1000);
  const updated={...state,positionMs:12000,playing:false,speed:1.25};
  await post({action:"update",room,host,state:updated},200);
  const later=await post({action:"read",room},200);
  assert.deepEqual(later.state,updated);assert.equal(later.seq,2);
  await post({action:"close",room,host},200);closed=true;
  await post({action:"read",room},404);
}finally{
  if(!closed)await post({action:"close",room,host},200).catch(()=>{});
}
console.log("Live Velora room: readiness, create, read, authorization, update, close and removal passed. Synthetic track ID only; no audio streamed.");
