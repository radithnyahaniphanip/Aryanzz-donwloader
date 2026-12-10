import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runAuthorizedRedTeamAssessment,runAuthorizedRedTeamCommand} from "../src/ai-redteam.js";
const calls=[];
const fakeFetch=async(url,options)=>{
 calls.push({url:String(url),method:options.method,redirect:options.redirect});
 const path=new URL(url).pathname;
 if(options.method==="HEAD")return new Response(null,{status:200,headers:{
  "content-type":"text/html","set-cookie":"sid=abc; Path=/",
 }});
 if(options.method==="OPTIONS")return new Response(null,{status:204,headers:{
  "access-control-allow-origin":"https://aryanzz-security-probe.invalid",
  "access-control-allow-credentials":"true",
  "access-control-allow-methods":"GET, POST, DELETE"
 }});
 if(path==="/openapi.json")return new Response(null,{status:200});
 if(path==="/robots.txt")return new Response(null,{status:200});
 return new Response(null,{status:404});
};
const noScope=await runAuthorizedRedTeamAssessment({url:"https://app.example.com"},{});
assert.equal(noScope.ok,false);
assert.equal(noScope.requestsMade,0);
const offScope=await runAuthorizedRedTeamAssessment({url:"https://evil.example"},{ARYANZZ_REDTEAM_ALLOWED_HOSTS:"app.example.com"},fakeFetch);
assert.equal(offScope.ok,false);
assert.equal(calls.length,0);
const http=await runAuthorizedRedTeamAssessment({url:"http://app.example.com"},{ARYANZZ_REDTEAM_ALLOWED_HOSTS:"app.example.com"},fakeFetch);
assert.equal(http.ok,false);
assert.equal(calls.length,0);
const result=await runAuthorizedRedTeamAssessment({url:"https://app.example.com"},{ARYANZZ_REDTEAM_ALLOWED_HOSTS:"app.example.com"},fakeFetch);
assert.equal(result.ok,true);
assert.equal(result.requestsMade,9);
assert.equal(result.observations.length,9);
assert.ok(result.findings.some(x=>/origin uji yang tidak tepercaya/.test(x.message)));
assert.ok(result.findings.some(x=>/Endpoint publik terdeteksi: OpenAPI/.test(x.message)));
assert.ok(result.findings.some(x=>/Set-Cookie/.test(x.message)));
assert.ok(calls.every(x=>["HEAD","GET","OPTIONS"].includes(x.method)));
assert.ok(calls.every(x=>x.redirect==="manual"));
assert.ok(calls.every(x=>new URL(x.url).hostname==="app.example.com"));
assert.ok(!calls.some(x=>/\.env|password|backup|admin\/login/i.test(new URL(x.url).pathname)));
assert.equal(await runAuthorizedRedTeamCommand("hello",{}),null);
assert.match((await runAuthorizedRedTeamCommand("/redteam help",{})).answer,/Authorized Red Team/);
const blocked=await runAuthorizedRedTeamCommand('/redteam scan {"url":"https://app.example.com"}',{});
assert.match(blocked.answer,/allowlist/);
const cmd=await runAuthorizedRedTeamCommand('/redteam scan {"url":"https://app.example.com"}',{ARYANZZ_REDTEAM_ALLOWED_HOSTS:"app.example.com"},fakeFetch);
assert.match(cmd.answer,/Web Assessment/);
assert.match(cmd.answer,/9\/9/);
const source=readFileSync(new URL("../src/ai-redteam.js",import.meta.url),"utf8");
assert.ok(source.includes('redirect:"manual"'));
assert.ok(source.includes('MAX_REQUESTS=9'));
assert.ok(!source.includes("child_process"));
assert.ok(!source.includes("localStorage"));
const studio=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
assert.doesNotMatch(studio,/runAuthorizedRedTeamCommand|redTeamCommand/,"Active assessment must not be dispatched from Shiro chat.");
assert.match(studio,/AI_ACTIVE_ASSESSMENT_DISABLED/,"Legacy chat command must return an explicit refusal.");
const brain=readFileSync(new URL("../src/ai-tool-brain.js",import.meta.url),"utf8");
assert.doesNotMatch(brain,/Authorized Red Team/,"The disconnected assessment must not appear in chat recommendations.");
console.log("PASS legacy assessment offline fixtures and disconnected public Shiro boundary.");
