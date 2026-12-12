import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {handleVeloraListenTogether,playbackSnapshot,VeloraListenRoom} from "../src/velora-listen-together.js";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const objects=new Map();
class Storage {
  constructor(){this.data=new Map();}
  async get(key){return this.data.get(key);}
  async put(key,value){this.data.set(key,value);}
  async deleteAll(){this.data.clear();}
  async setAlarm(value){this.alarmAt=value;}
  async deleteAlarm(){this.alarmAt=null;}
}
const namespace={
  idFromName:name=>name,
  get(id){
    if(!objects.has(id)){
      const storage=new Storage();
      objects.set(id,{storage,room:new VeloraListenRoom({storage,blockConcurrencyWhile:fn=>fn()})});
    }
    return {fetch:(url,init)=>objects.get(id).room.fetch(new Request(url,init))};
  }
};
const env={VELORA_LISTEN_TOGETHER_ENABLED:"true",VELORA_LISTEN_ROOMS:namespace};
const state={trackId:"abc123",positionMs:10000,playing:true,speed:1};
const req=data=>new Request("https://example.test/api/velora/listen-together",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
const invoke=data=>handleVeloraListenTogether(req(data),env);
assert.equal(playbackSnapshot({...state,trackId:["abc123"]}),null);
assert.equal(playbackSnapshot({...state,trackId:"https://example.test/secret"}),null);
assert.equal(playbackSnapshot({...state,positionMs:-1}),null);
assert.equal(playbackSnapshot({...state,speed:8}),null);
assert.deepEqual(playbackSnapshot({...state,privateUrl:"secret"}),state);
assert.equal((await handleVeloraListenTogether(req({action:"create",state}),{})).status,503);
const created=await invoke({action:"create",state});
assert.equal(created.status,200);
const {room,host}=await created.json();
assert.match(room,/^[a-f0-9]{32}$/);assert.match(host,/^[a-f0-9]{64}$/);
const read=await invoke({action:"read",room});
assert.equal(read.status,200);const shared=await read.json();
assert.deepEqual(shared.state,state);
assert.ok(!JSON.stringify(shared).includes(host));
assert.notEqual(objects.get(room).storage.data.get("room").hostHash,host);
assert.equal((await invoke({action:"update",room,host:"0".repeat(64),state})).status,403);
assert.equal((await invoke({action:"close",room})).status,403);
objects.get(room).storage.data.get("room").updatedAt-=2000;
assert.equal((await invoke({action:"update",room,host,state:{...state,playing:false}})).status,200);
assert.equal((await (await invoke({action:"read",room})).json()).state.playing,false);
assert.equal((await invoke({action:"close",room,host})).status,200);
assert.equal((await invoke({action:"read",room})).status,404);
const second=await (await invoke({action:"create",state})).json();
objects.get(second.room).storage.data.get("room").expiresAt=Date.now()-1;
assert.equal((await invoke({action:"read",room:second.room})).status,404);
await objects.get(second.room).room.alarm();
assert.equal(objects.get(second.room).storage.data.size,0);
console.log("Listen Together: state validation, opt-in, host authorization, update, close, expiry and deletion passed");
