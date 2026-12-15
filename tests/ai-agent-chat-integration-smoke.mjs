import assert from "node:assert/strict";
import {runShiroReadOnlyAgent} from "../src/ai-agent-adapters.js";
import {searchCurrentWeb} from "../src/ai-enhancements.js";
import {analysisCSVResult} from "../src/ai-data-analysis.js";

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

const cappedSources=Array.from({length:8},(_,index)=>({
 title:"Public fixture "+index,url:"https://research.example.com/page-"+index
}));
const cappedReads=[];
const capped=await runShiroReadOnlyAgent({
 env,message:"Deep research tentang pendidikan astronomi",
 effort:{id:"high"},prior:[],suppliedUrl:cappedSources[0].url,
 searchFn:async()=>cappedSources,
 readFn:async(_env,url)=>{cappedReads.push(url);return {url,title:"Public fixture",text:"Fixture content"};},
 pageBudget:99
});
assert.equal(capped.agent.status,"completed");
assert.equal(capped.lookup.sources.length,8,"The fixture must offer more than four candidate pages.");
assert.equal(capped.research.attempted,4,"The adapter must cap search-result page reads even if asked for more.");
assert.equal(capped.research.read,4);
assert.deepEqual(cappedReads,cappedSources.slice(0,5).map(item=>item.url),
 "Read a supplied URL once, plus at most four other public results.");
console.log("PASS synchronous research adapter enforces the hard four-page cap independently of caller budget");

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

const csvFile={name:"sales.csv",content:"product,revenue\nA,100\nB,200\nC,300"};
const csvOnly=await runShiroReadOnlyAgent({
 env,message:"Analisis statistik dataset sales",
 effort:{id:"medium"},prior:[],file:csvFile,fileAnalyzer:analysisCSVResult,
 searchFn:searchCurrentWeb,readFn,pageBudget:0
});
assert.equal(csvOnly.agent.kind,"csv_analysis");
assert.equal(csvOnly.agent.outcome,"csv_analyzed");
assert.equal(csvOnly.agent.steps.length,1);
assert.equal(csvOnly.agent.steps[0].tool,"data.inspect_csv");
assert.equal(csvOnly.agent.steps[0].risk,"read");
assert.equal(csvOnly.dataAnalysis.ok,true);
assert.equal(csvOnly.dataAnalysis.rowCount,3);
assert.equal(csvOnly.dataAnalysis.columns.find(column=>column.name==="revenue").mean,200);
assert.ok(!JSON.stringify(csvOnly.agent.events).includes("product"),
 "CSV contents must not leak into agent progress events.");
console.log("PASS deterministic CSV analysis runs as a read-only Agent Core tool without uploading file contents to the task trace");

const combined=await runShiroReadOnlyAgent({
 env,message:"Analisis statistik dataset ini dan cari berita terbaru tentang industrinya",
 effort:{id:"medium"},prior:[],file:csvFile,fileAnalyzer:analysisCSVResult,
 searchFn:searchCurrentWeb,readFn,pageBudget:0
});
assert.equal(combined.agent.kind,"csv_analysis_and_research");
assert.deepEqual(combined.agent.steps.map(step=>step.tool),["data.inspect_csv","web.research"]);
assert.equal(combined.dataAnalysis.ok,true);
assert.equal(combined.lookup.searched,true);
console.log("PASS multi-step CSV and public research plans run in the server-defined order");

const invalidCsv=await runShiroReadOnlyAgent({
 env,message:"Analisis statistik dataset invalid",
 effort:{id:"medium"},prior:[],
 file:{name:"invalid.csv",content:'name,value\n"unterminated,10'},
 fileAnalyzer:analysisCSVResult,searchFn:searchCurrentWeb,readFn,pageBudget:0
});
assert.equal(invalidCsv.agent.status,"completed");
assert.equal(invalidCsv.agent.outcome,"csv_invalid");
assert.equal(invalidCsv.dataAnalysis.ok,false);
console.log("PASS invalid CSV is reported honestly without failing the surrounding chat task");

const unreadable=await runShiroReadOnlyAgent({
 env,message:"Baca halaman ini",
 effort:{id:"medium"},prior:[],suppliedUrl:"https://publisher.example.com/private",
 searchFn:searchCurrentWeb,readFn:async()=>{throw Error("SITE_FETCH_FAILED");},pageBudget:0
});
assert.equal(unreadable.agent.outcome,"page_read_failed");
assert.equal(unreadable.website,null);
console.log("PASS direct public-page failures are distinguished from successful reads");

let githubReads=0;
const callsBeforeGithub=searchCalls.length;
const githubResult=await runShiroReadOnlyAgent({
 env,message:"Tinjau repository ini dan jelaskan struktur kodenya",
 effort:{id:"medium"},prior:[],
 suppliedUrl:"https://github.com/octocat/Hello-World/blob/main/src/index.js",
 searchFn:searchCurrentWeb,readFn,pageBudget:0,
 githubReadFn:async(_env,url)=>{
  githubReads++;
  return {kind:"github-repository",url,title:"octocat/Hello-World",
   description:"Public example",text:"FILE CONTENT: export const answer = 42;"};
 }
});
assert.equal(githubReads,1);
assert.equal(githubResult.agent.kind,"repository_inspection");
assert.equal(githubResult.agent.outcome,"github_repository_read");
assert.equal(githubResult.website.kind,"github-repository");
assert.equal(githubResult.agent.steps[0].tool,"github.inspect_public_repository");
assert.equal(searchCalls.length,callsBeforeGithub,"A pasted GitHub file URL must not be sent to generic web search.");

const privateGithub=await runShiroReadOnlyAgent({
 env,message:"Periksa repository ini",
 effort:{id:"medium"},prior:[],
 suppliedUrl:"https://github.com/example/private-repo",
 searchFn:searchCurrentWeb,readFn,pageBudget:0,
 githubReadFn:async()=>{throw Object.assign(Error("not public"),{code:"GITHUB_NOT_PUBLIC"});}
});
assert.equal(privateGithub.githubReadFailed,true);
assert.equal(privateGithub.agent.outcome,"github_repository_unavailable");
assert.equal(privateGithub.agent.status,"completed");
console.log("PASS public GitHub repository inspection uses a read-only tool and reports private/unavailable repositories honestly");





// A supplied URL must not override an explicit request to stay offline.
for(const [message,suppliedUrl] of [
 ["Jangan pakai internet, jelaskan URL ini","https://example.com/article"],
 ["Jangan buka link ini","https://github.com/octocat/Hello-World"],
 ["Do not browse; explain the link text only","https://example.com/article"]
]){
 const offline=await runShiroReadOnlyAgent({
  env,message,effort:{id:"medium"},suppliedUrl,
  searchFn:async()=>assert.fail("Unexpected search"),
  readFn:async()=>assert.fail("Unexpected page read"),
  githubReadFn:async()=>assert.fail("Unexpected repository read")
 });
 assert.equal(offline.agent,null);
 assert.equal(offline.website,null);
}
const offlineCSV=await runShiroReadOnlyAgent({
 env,message:"Analisis statistik CSV ini tanpa internet",
 effort:{id:"medium"},file:csvFile,fileAnalyzer:analysisCSVResult,
 suppliedUrl:"https://example.com/article",
 searchFn:async()=>assert.fail("Unexpected search"),
 readFn:async()=>assert.fail("Unexpected page read")
});
assert.equal(offlineCSV.agent.kind,"csv_analysis");
assert.equal(offlineCSV.dataAnalysis.ok,true);
console.log("PASS explicit offline preference suppresses URL and GitHub reads while preserving local CSV processing");


const {exportAnalysisCSV,parseAnalysisCSV}=await import("../src/ai-data-analysis.js");
const statisticsCsv=exportAnalysisCSV(csvOnly.dataAnalysis);
assert.ok(statisticsCsv.endsWith("\r\n"));
const exported=parseAnalysisCSV(statisticsCsv);
const revenue=exported.rows.find(row=>row[0]==="revenue");
assert.equal(revenue[exported.header.indexOf("mean")],"200");
assert.equal(exportAnalysisCSV({ok:false}),null);
assert.equal(exportAnalysisCSV(null),null);
const hostile=exportAnalysisCSV({ok:true,columns:[
 {name:'=HYPERLINK("https://example.com")',type:"numeric",mean:-12},
 {name:"  @SUM(1+1)",type:"text"},
 {name:"\t=1+1",type:"text"},
 {name:'Normal, "quoted"',type:"text"}
]});
const safe=parseAnalysisCSV(hostile);
assert.equal(safe.rows[0][0],"'"+'=HYPERLINK("https://example.com")');
assert.equal(safe.rows[0][6],"-12","Numeric negatives remain numeric.");
assert.equal(safe.rows[1][0],"'  @SUM(1+1)");
assert.equal(safe.rows[2][0],"'\t=1+1");
assert.equal(safe.rows[3][0],'Normal, "quoted"');
console.log("PASS downloadable deterministic statistics and formula-safe CSV quoting");

for(const message of ["Jangan cari di internet", "Tanpa mencari di web", "Don't search online", "Explain without web search"]){
 let calls=0;
 const result=await runShiroReadOnlyAgent({
  env,message,effort:{id:"high"},suppliedUrl:"https://example.com",
  searchFn:async()=>{calls++;return [];},readFn:async()=>{calls++;return null;}
 });
 assert.equal(calls,0,message);
 assert.equal(result.agent,null);
}
const {autoLookup}=await import("../src/ai-auto-web.js");
let observedHistory;
await autoLookup(async(_env,_query,history)=>{observedHistory=history;return [];},env,"Berita terbaru tentang AI",[{role:"assistant",content:"private conversation"}]);
assert.deepEqual(observedHistory,[],"Search adapters must receive only the selected public query.");
console.log("PASS offline variants and minimized search adapter context");
