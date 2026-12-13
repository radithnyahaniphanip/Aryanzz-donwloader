import test from "node:test";
import assert from "node:assert/strict";
import {createRouter,prepareMessages,taskKind,outputBudget} from "./conversation-router.mjs";
const base={enabled:true,cost:"free",tasks:["chat","coding","video","research","reasoning"],maxChars:18000};
const request={system:"Jawab jujur.",history:[{role:"user",content:"Nama saya Rani"},{role:"assistant",content:"Halo Rani"}],message:"Siapa nama saya?"};
test("quoted website prompt and output budgets",()=>{
 assert.equal(taskKind("«Buat website dashboard stok»"),"coding");
 assert.equal(taskKind("Buat video perjalanan"),"video");
 assert.equal(outputBudget("chat",6000),900);
 assert.equal(outputBudget("coding",6000),6000);
});
test("history retains complete recent turns and current question",()=>{
 const r=prepareMessages({...request,maxChars:512,history:[{role:"user",content:"x".repeat(600)},{role:"assistant",content:"y"},...request.history]});
 assert.equal(r.omittedTurns,1);assert.deepEqual(r.messages.slice(1),[...request.history,{role:"user",content:request.message}]);
 assert.throws(()=>prepareMessages({...request,maxChars:512,message:"x".repeat(600)}),/CONTEXT_TOO_LARGE/);
});
test("quota failover preserves history and skips shared quota",async()=>{
 const calls=[];let now=0;
 const router=createRouter({clock:()=>now,providers:[
 {...base,id:"a",quotaGroup:"account-a",run:async()=>{calls.push("a");throw Object.assign(Error("quota"),{status:429,retryAfterSeconds:60});}},
 {...base,id:"a2",quotaGroup:"account-a",run:async()=>{calls.push("a2");return {text:"wrong"};}},
 {...base,id:"b",run:async({messages})=>{calls.push("b");assert.equal(messages[1].content,"Nama saya Rani");return {text:"Rani",finishReason:"stop"};}},
 {...base,id:"paid",cost:"paid",run:async()=>{throw Error("must not call");}}
 ]});
 assert.equal((await router.route(request)).provider,"b");
 assert.equal((await router.route(request)).provider,"b");
 assert.deepEqual(calls,["a","b","b"]);
 now=61000;await router.route(request);assert.deepEqual(calls,["a","b","b","a","b"]);
});
test("paid or unknown cost not enabled and timeout not replayed",async()=>{
 let calls=0;
 const router=createRouter({providers:[{...base,id:"paid",cost:"paid",run:async()=>{calls++;}},{...base,id:"unknown",cost:"unknown",run:async()=>{calls++;}}]});
 await assert.rejects(router.route(request),{code:"NO_ENGINE_AVAILABLE"});assert.equal(calls,0);
 const timeout=createRouter({providers:[{...base,id:"t",run:async()=>{throw Object.assign(Error("timeout"),{code:"TIMEOUT"});}},{...base,id:"b",run:async()=>{calls++;return {text:"unexpected"};}}]});
 await assert.rejects(timeout.route(request),{code:"TIMEOUT"});assert.equal(calls,0);
});
test("partial answer explicitly marked; no replay of safety refusal",async()=>{
 const r=createRouter({providers:[{...base,id:"a",run:async()=>({text:"partial",finishReason:"length"})}]});
 assert.equal((await r.route(request)).truncated,true);
 let calls=0;
 const s=createRouter({providers:[{...base,id:"a",run:async()=>({text:"refusal",finishReason:"safety"})},{...base,id:"b",run:async()=>{calls++;return {text:"bad"};}}]});
 await assert.rejects(s.route(request),{code:"UNKNOWN"});assert.equal(calls,0);
});
