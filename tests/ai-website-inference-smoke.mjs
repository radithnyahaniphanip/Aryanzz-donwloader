import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {aiResponseText,aiErrorCategory,runChatInference} from "../src/ai-inference.js";
import {validatePublicUrl,readPublicWebsite,firstWebsiteLink} from "../src/ai-website-reader.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
assert.equal(aiResponseText({response:"Lima"}),"Lima");
assert.equal(aiResponseText({choices:[{message:{content:"Jawaban benar: 5"}}]}),"Jawaban benar: 5");
assert.equal(aiResponseText({choices:[{message:{content:[{type:"text",text:"Selesai."}]}}]}),"Selesai.");
assert.equal(aiResponseText({output:[{type:"message",content:[{type:"output_text",text:"Siap"}]}]}),"Siap");
assert.equal(aiResponseText({choices:[{message:{reasoning_content:"hidden",content:null}}]}),"","Never leak hidden reasoning");
assert.equal(aiErrorCategory(Object.assign(new Error("Quota exceeded"),{code:429})),"QUOTA");
assert.equal(aiErrorCategory(new Error("model not found")),"MODEL");
let called=0;
const AI={run:async(model,input)=>{called++;return model.includes("glm")?{choices:[{message:{content:null}}]}:{choices:[{message:{content:"2 + 3 = 5"}}]};}};
const result=await runChatInference({AI},"@cf/zai-org/glm-4.7-flash",{messages:[{role:"user",content:"2+3?"}],max_tokens:500});
assert.equal(result.text,"2 + 3 = 5");assert.equal(result.fallback,true);assert.equal(called,2);
assert.equal(aiResponseText({success:false,response:"Must not publish"}),"");
assert.equal(aiErrorCategory({statusCode:429,message:"Too many requests"}),"QUOTA");
let quotaCalls=0;
await assert.rejects(runChatInference({AI:{run:async()=>{quotaCalls++;return {success:false,errors:[{code:429,message:"Quota exhausted"}]};}}},"test-model",{}),e=>e.category==="QUOTA");
assert.equal(quotaCalls,1,"A structured provider quota error must not invoke a second model");
let suppliedBudget;
await runChatInference({AI:{run:async(_m,input)=>{suppliedBudget=input.max_completion_tokens;return {response:"OK"};}}},"test-model",{max_tokens:"invalid"});
assert.ok(Number.isFinite(suppliedBudget),"Malformed budgets must not be forwarded as NaN");
assert.ok(validatePublicUrl("https://aryanzz-donwloader.aryanz.workers.dev/"));
for(const unsafe of ["http://127.0.0.1/","http://localhost/admin","file:///etc/passwd","http://192.168.1.1/","http://169.254.169.254/latest/meta-data","https://abc.local/","https://user:pass@example.com","http://[::1]/","https://example.com:8443/private"]){
 assert.equal(validatePublicUrl(unsafe),null,"Unsafe target should be blocked: "+unsafe);
}
assert.equal(firstWebsiteLink("Cek https://aryanzz-donwloader.aryanz.workers.dev/ sekarang"),"https://aryanzz-donwloader.aryanz.workers.dev/");
const html="<!doctype html><title>ARYANZZ Downloader</title><meta name='description' content='Portal unduhan dan alat AI'><main><h1>ARYANZZ</h1><p>Alat kreatif, kode dan fitur download.</p></main><script>alert('bad');</script>";
const ownUrl="https://aryanzz-donwloader.aryanz.workers.dev/";
const website=await readPublicWebsite({ARYANZZ_PUBLIC_ORIGIN:ownUrl,ASSETS:{fetch:async()=>new Response(html,{headers:{"content-type":"text/html"}})}},ownUrl);
assert.equal(website.title,"ARYANZZ Downloader");
assert.ok(website.text.includes("Alat kreatif"));
assert.ok(!website.text.includes("alert("),"Script content should not be included");
const aiHtml=read("public/index.html"),css=read("public/ai-chat-modern.css"),client=read("public/ai-studio.js");
for(const id of ["aryAiAdvanced","aryAiAdvancedSummary","aryAiToolsToggle","aryAiPlugins","aryAiSaveCode","aryAiRunCode","aryAiCodePreview"]){
 assert.ok(aiHtml.includes('id="'+id+'"'),"Modern AI UI element missing "+id);
}
assert.ok(aiHtml.includes("/ai-tools-catalog.js")&&aiHtml.includes("/ai-chat-modern.css"));
assert.ok(css.includes("#aiStudio .ary-ai-compact-toolbar"));
assert.ok(client.includes('postLiveChat({')&&client.includes('application/x-ndjson')&&client.includes("aryAiCodePreview"));
const context={window:{}};vm.runInNewContext(read("public/ai-tools-catalog.js"),context);
const tools=context.window.ARYANZZ_AI_TOOLS;
assert.ok(tools.length>=12,"At least 12 genuine first-party tool workflows required");
assert.ok(tools.some(t=>t.id==="website")&&tools.some(t=>t.id==="game")&&tools.some(t=>t.id==="security"));
assert.ok(tools.filter(t=>t.mode==="chat").every(t=>t.prompt?.length>25),"Each chat tool needs a real prompt workflow");
const pricing=read("src/membership-store.js");
const prices=[
 ["starter",170000,700000],["pro",288000,856000],["ultra",370000,890000],["max",469000,1700000]
];
for(const [tier,monthly,yearly] of prices){
 const start=pricing.indexOf('id: "'+tier+'"'),end=pricing.indexOf("\n  }",start);
 assert.ok(start>=0&&end>start);
 const plan=pricing.slice(start,end);
 assert.ok(plan.includes("monthlyPrice: "+monthly),"Incorrect "+tier+" monthly");
 assert.ok(plan.includes("yearlyPrice: "+yearly),"Incorrect "+tier+" yearly");
}
assert.ok(!pricing.includes("yearlyPrice: 2900000"),"Unassigned fifth annual price must not be billed");
console.log("PASS: resilient Workers AI, safe URL reader, 15 tools, compact chat and explicitly mapped membership pricing");
