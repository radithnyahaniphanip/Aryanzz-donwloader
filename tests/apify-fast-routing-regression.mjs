import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {handleApifyStore} from "../src/apify-store.js";
const code=readFileSync(new URL("../public/apify-catalog.js",import.meta.url),"utf8");
function mockElement(tag="div"){
 return {
  tagName:tag,children:[],listeners:new Map(),textContent:"",value:"",hidden:false,disabled:false,
  classList:{contains:()=>true},style:{},dataset:{},attributes:{},
  append(...items){for(const item of items){if(item?.tagName==="fragment")this.children.push(...item.children);else this.children.push(item)}},
  replaceChildren(...items){this.children=[...items]},
  addEventListener(type,handler){this.listeners.set(type,handler)},
  setAttribute(key,value){this.attributes[key]=value},
  querySelector(){return null},
  toLocaleString(){return ""}
 };
}
function initScenario(responses){
 const ids=["apifyForm","apifyQuery","apifyPrice","apifyResults","apifyStatus","apifyPrev","apifyNext","apifyTotal"];
 const nodes=Object.fromEntries(ids.map(id=>[id,mockElement(id)]));
 nodes.apifyQuery.value="video";
 const root=mockElement("root");root.querySelector=selector=>nodes[selector.slice(1)]||null;
 const context={
  document:{getElementById:()=>root,createElement:tag=>mockElement(tag),createDocumentFragment:()=>mockElement("fragment")},
  MutationObserver:class{observe(){}},
  navigator:{clipboard:{writeText:async()=>{}}},
  URL,URLSearchParams,AbortController,AbortSignal,Response,Request,AggregateError,Map,
  setTimeout,clearTimeout,console,
  fetch:async (url,opts)=>{
   const key=String(url).startsWith("https://api.apify.com/")?"direct":"proxy";
   responses.calls.push({key,url:String(url)});
   const handler=responses[key];
   if(typeof handler==="function")return handler(url,opts);
   if(handler==="reject")throw new Error(key+" gagal");
   if(handler==="502")return Response.json({ok:false,error:"HTTP 502 upstream"},{status:502});
   const actor={title:"Video Downloader",name:"download-media",username:"open",
    description:"Contoh",stats:{totalUsers:13},currentPricingInfo:{pricingModel:"FREE"}};
   return key==="direct"
    ?Response.json({data:{total:1,items:[actor]}})
    :Response.json({ok:true,total:1,items:[{
      title:"Video Downloader",name:"download-media",author:"open",description:"Contoh",
      url:"https://apify.com/open/download-media",users:13,pricing:"FREE"
     }]});
  }
 };
 vm.runInNewContext(code,context,{timeout:2000});
 const submit=()=>{
  const fn=nodes.apifyForm.listeners.get("submit");
  assert.equal(typeof fn,"function");
  fn({preventDefault(){}});
 };
 const flush=async()=>{for(let i=0;i<24;i++)await new Promise(resolve=>setTimeout(resolve,0));};
 return {nodes,submit,flush,calls:responses.calls};
}
{
 const state={direct:"ok",proxy:"502",calls:[]};
 const app=initScenario(state);app.submit();await app.flush();
 assert.match(app.nodes.apifyStatus.textContent,/Direktori aktif via Apify langsung/,"first scenario: "+JSON.stringify({calls:app.calls,children:app.nodes.apifyResults.children.map(c=>({tag:c.tagName,text:c.textContent}))}));
 assert.equal(app.nodes.apifyResults.children.length,1);
 assert.match(app.nodes.apifyResults.children[0].children[1].textContent,/Video Downloader/);
 assert.equal(app.calls.length,2,"Both independent routes start concurrently, without waiting for slow 502");
 app.submit();await app.flush();
 assert.equal(app.calls.length,2,"Recent successful query is returned from a brief in-memory cache");
}
{
 const app=initScenario({direct:"reject",proxy:"ok",calls:[]});
 app.submit();await app.flush();
 assert.match(app.nodes.apifyStatus.textContent,/Direktori aktif via Cloudflare/);
 assert.equal(app.nodes.apifyResults.children.length,1);
}
{
 const app=initScenario({direct:"reject",proxy:"502",calls:[]});
 app.submit();await app.flush();
 assert.match(app.nodes.apifyStatus.textContent,/Katalog belum tersedia/);
 assert.equal(app.nodes.apifyResults.children.some(item=>item.tagName==="a"),true,
  "External official Apify Store link remains when both network routes fail");
}
{
 const origFetch=globalThis.fetch;
 try{
  globalThis.fetch=async()=>new Response("upstream unavailable",{status:502});
  const response=await handleApifyStore(new Request("https://aryanzz.example/api/apify/store?search=upstream-error-test"));
  assert.equal(response.status,502);
  assert.equal(response.headers.get("cache-control"),"no-store","Never cache a provider outage");
  const data=await response.json();assert.equal(data.code,"APIFY_UPSTREAM_HTTP");assert.equal(data.upstreamStatus,502);
  globalThis.fetch=async()=>{const error=new Error("Timed out");error.name="TimeoutError";throw error;};
  const timed=await handleApifyStore(new Request("https://aryanzz.example/api/apify/store?search=timeout-error-test"));
  assert.equal(timed.status,502);assert.equal((await timed.json()).code,"APIFY_UPSTREAM_TIMEOUT");
 }finally{globalThis.fetch=origFetch}
}
console.log("Apify direct-first race, Cloudflare fallback, cache, clear failure UI and Worker 502 diagnostics passed");
