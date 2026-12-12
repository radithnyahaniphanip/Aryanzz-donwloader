import assert from "node:assert/strict";
import {runShiroReadOnlyAgent} from "../src/ai-agent-adapters.js";
import {searchCurrentWeb} from "../src/ai-enhancements.js";

const searchCalls=[],readCalls=[];
const items=[
 {title:"Public source one",url:"https://news.example.com/one",description:"First source"},
 {title:"Public source two",url:"https://docs.example.com/two",description:"Second source"},
 {title:"Public source three",url:"https://research.example.com/three",description:"Third source"}
];
const env={AI:{websearch:async input=>{
 searchCalls.push(input);
 return new Response(JSON.stringify({items}),{
  status:200,headers:{"content-type":"application/json"}
 });
}}};
const readFn=async(_env,url)=>{
 readCalls.push(url);
 return {url,title:"Readable "+new URL(url).hostname,description:"Public page",
  text:"Verified public page text for "+url,truncated:false};
};

const result=await runShiroReadOnlyAgent({
 env,message:"Cari berita terbaru tentang Cloudflare Workers dan AI agent",
 effort:{id:"medium"},prior:[],suppliedUrl:"https://publisher.example.com/article",
 searchFn:searchCurrentWeb,readFn,pageBudget:2
});
assert.equal(result.agent.status,"completed");
assert.equal(result.agent.outcome,"sources_and_page_read");
assert.equal(result.agent.totalSteps,1);
assert.equal(result.agent.completedSteps,1);
assert.deepEqual(result.agent.steps.map(step=>step.status),["completed"]);
assert.equal(result.lookup.searched,true);
assert.equal(result.lookup.sources.length,3);
assert.equal(result.website.title,"Readable publisher.example.com");
assert.equal(searchCalls.length,1);
assert.equal(readCalls.length,3,"Read the supplied URL and at most the configured two search result pages.");
assert.match(result.researchedPages,/PUBLIC WEB PAGE 1/);
assert.ok(result.agent.events.some(event=>event.type==="step_completed"));
assert.ok(result.agent.events.every(event=>!Object.hasOwn(event,"output")&&!Object.hasOwn(event,"input")));
console.log("PASS read-only research adapter executes through the registered Agent Core and returns safe progress metadata");

const before=searchCalls.length;
const skipped=await runShiroReadOnlyAgent({
 env,message:"Jelaskan pengertian fotosintesis",
 effort:{id:"medium"},prior:[],searchFn:searchCurrentWeb,readFn,pageBudget:2
});
assert.equal(skipped.agent,null);
assert.equal(searchCalls.length,before,"Ordinary chat must not trigger a web-search agent.");

const noWeb=await runShiroReadOnlyAgent({
 env,message:"Jangan pakai internet, jelaskan fotosintesis",
 effort:{id:"medium"},prior:[],searchFn:searchCurrentWeb,readFn,pageBudget:2
});
assert.equal(noWeb.agent,null);
assert.equal(searchCalls.length,before,"An explicit no-web instruction must suppress search.");

const privatePrompt=await runShiroReadOnlyAgent({
 env,message:"Cari harga dengan password rahasia 123456789",
 effort:{id:"medium"},prior:[],searchFn:searchCurrentWeb,readFn,pageBudget:2
});
assert.equal(privatePrompt.agent,null);
assert.equal(searchCalls.length,before,"Private-looking prompts must not be sent to public search.");

const creditOnly=await runShiroReadOnlyAgent({
 env,message:"Berita terbaru tentang AI",
 effort:{id:"medium"},prior:[],suppliedUrl:"https://publisher.example.com/article",
 searchFn:searchCurrentWeb,readFn,pageBudget:2,creditOnly:true
});
assert.equal(creditOnly.agent,null);
assert.equal(creditOnly.website,null);
assert.equal(searchCalls.length,before,"Credits-only mode must retain its no-web restriction.");

const deep=await runShiroReadOnlyAgent({
 env,message:"Deep research tentang autonomous AI agents",
 effort:{id:"high"},prior:[],searchFn:searchCurrentWeb,readFn,pageBudget:0
});
assert.equal(deep.research.requested,2);
assert.equal(deep.research.completed,2);
assert.equal(deep.agent.outcome,"sources_found");
console.log("PASS search intent, private-data suppression, credits-only restrictions and multi-query deep research");

const brokenEnv={AI:{websearch:async()=>({ok:false,json:async()=>({})})}};
const unavailable=await runShiroReadOnlyAgent({
 env:brokenEnv,message:"Berita terbaru tentang AI agent",
 effort:{id:"medium"},prior:[],searchFn:searchCurrentWeb,readFn,pageBudget:0
});
assert.equal(unavailable.lookup.reason,"WEB_UNAVAILABLE");
assert.equal(unavailable.agent.status,"completed");
assert.equal(unavailable.agent.outcome,"unavailable");
console.log("PASS unavailable public search degrades safely without blocking ordinary chat");
