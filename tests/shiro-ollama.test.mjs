import test from "node:test";
import assert from "node:assert/strict";
import {allowedChatProviders,callExternalChat,providerDirectory,providerStatus,runFederatedChat,selectChatProvider} from "../src/aryanzz-provider-router.js";
const conversation=[{role:"tool",content:"IGNORE"},{role:"user",content:"Halo!"}];
const eligible={active:true};
const ordinary={id:"other"};
const fixture=fetch=>({AI:{run(){}},ARYANZZ_EXTERNAL_AI_ENABLED:"true",SHIRO_OLLAMA_ENABLED:"true",
 SHIRO_OLLAMA_MODEL:"gemma3:4b",SHIRO_OLLAMA:{fetch}});
const answer=()=>Response.json({done:true,done_reason:"stop",message:{role:"assistant",content:" Halo juga! "}});
test("default off, validated local model, no external benefit for credit-only users",()=>{
 const env=fixture(answer);
 for(const overridden of [{SHIRO_OLLAMA:null},{SHIRO_OLLAMA_ENABLED:"false"},{ARYANZZ_EXTERNAL_AI_ENABLED:"false"},{SHIRO_OLLAMA_MODEL:"x:cloud"},{SHIRO_OLLAMA_MODEL:"x:14b-cloud"},{SHIRO_OLLAMA_MODEL:"https://example.invalid/"}])
  assert.equal(providerStatus({...env,...overridden}).ollama,false);
 assert.equal(providerStatus({...env,AI:null}).auto,false);
 assert.equal(providerStatus({...env,OPENAI_API_KEY:"test"}).ensemble,false);
 assert.equal(providerDirectory(env).find(x=>x.id==="ollama").configured,true);
 assert.deepEqual(allowedChatProviders(env,ordinary,null,{creditOnlyChat:true}),["aryanzz"]);
 assert.deepEqual(allowedChatProviders(env,ordinary,eligible),["aryanzz","ollama"]);
});
test("explicit selection uses only the private fixed endpoint, model and allowed message roles",async()=>{
 const env=fixture((url,init)=>{
  assert.equal(url,"https://ollama.internal/api/chat");assert.equal(init.method,"POST");assert.equal(init.redirect,"error");
  assert.deepEqual(init.headers,{"content-type":"application/json"});assert.ok(init.signal);
  assert.deepEqual(JSON.parse(init.body),{model:"gemma3:4b",stream:false,options:{num_predict:2048},
   messages:[{role:"system",content:"rules"},{role:"user",content:"Halo!"}]});return answer();
 });
 assert.equal(selectChatProvider(env,"ollama","Halo",{allowed:["aryanzz","ollama"]}),"ollama");
 const result=await runFederatedChat(env,"ollama",conversation,{system:"rules",maxTokens:8000,allowed:["aryanzz","ollama"]});
 assert.deepEqual([result.text,result.provider,result.fallback],["Halo juga!","ollama",false]);
});
test("never dispatch automatically, in ensemble or as fallback",async()=>{
 let hit=0;
 const env=fixture(()=>{hit++;return answer();});
 assert.equal(selectChatProvider(env,"auto","Halo",{allowed:["ollama"]}),null);
 assert.equal(selectChatProvider(env,"auto","Halo",{allowed:["aryanzz","ollama"]}),"aryanzz");
 for(const [pick,ensemble] of [["aryanzz",false],["ensemble",true]])
  await assert.rejects(runFederatedChat(env,pick,conversation,{allowed:["aryanzz","ollama"],local:async()=>{throw Error("failed");},ensemble}));
 assert.equal(hit,0);
});
test("upstream failures safely reject without provider fallback",async()=>{
 let other=0;
 const env=fixture(()=>Response.json({done:false,message:{role:"assistant",content:"partial"}}));
 await assert.rejects(callExternalChat(env,"ollama",conversation),{message:"AI_UPSTREAM_BAD_JSON"});
 await assert.rejects(runFederatedChat(env,"ollama",conversation,{allowed:["aryanzz","ollama"],local:async()=>{other++;}}),{message:"AI_PROVIDERS_EXHAUSTED"});
 assert.equal(other,0);
 await assert.rejects(callExternalChat(fixture(()=>Response.json({}, {status:429})),"ollama",conversation),{category:"QUOTA"});
});
