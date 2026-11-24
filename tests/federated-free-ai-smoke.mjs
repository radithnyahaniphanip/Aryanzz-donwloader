import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {providerStatus,allowedChatProviders,selectChatProvider,runFederatedChat,callExternalChat} from "../src/aryanzz-provider-router.js";
import {readPublicWebsite} from "../src/ai-website-reader.js";
const repoFile=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const freeUser={id:"ARY-TESTACCOUNT",role:"member"},freeTier={active:false,tier:"free"};
const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED:"true",
 GROQ_API_KEY:"test-groq",GEMINI_API_KEY:"test-gemini",OPENROUTER_API_KEY:"test-openrouter",
 OPENAI_API_KEY:"test-paid",OPENROUTER_CHAT_MODEL:"openai/a-paid-model",
 AI:{run:async()=>{throw Object.assign(new Error("quota"),{status:429,category:"QUOTA"})}}};
assert.equal(providerStatus({ARYANZZ_EXTERNAL_AI_ENABLED:"true"}).auto,false);
assert.equal(providerStatus(env).ensemble,true);
assert.equal(providerStatus(env).openrouter,true);
const allowed=allowedChatProviders(env,freeUser,freeTier);
assert.deepEqual(allowed,["aryanzz","groq","gemini","openrouter"]);
assert.ok(!allowed.includes("openai"),"Paid ChatGPT must never be charged for free guests");
assert.equal(selectChatProvider(env,"auto","Tolong buat kode",{allowed,allowExternal:true}),"groq");
assert.equal(selectChatProvider(env,"auto","Tolong buat kode",{allowed:["aryanzz"],allowExternal:false}),"aryanzz");
const originalFetch=globalThis.fetch;
const calls=[];
let behavior="quota";
globalThis.fetch=async (url,opt)=>{
 const address=String(url);
 const body=JSON.parse(opt?.body||"{}");
 calls.push({url:address,body});
 if(address.includes("api.openai.com")){
  const synthesis=body.input.at(-1)?.content?.includes("Jawaban A");
  return Response.json({output_text:synthesis?"Hasil sintesis OpenAI dan Gemini":"Jawaban OpenAI",model:"test-model"});
 }
 if(address.includes("groq.com")){
  if(behavior==="quota")return new Response('{"error":"quota"}',{status:429});
  return Response.json({choices:[{message:{content:body.messages.at(-1)?.content?.includes("Jawaban A")?
   "Hasil sintesis konsisten dari dua jawaban":"Jawaban Groq terverifikasi."}}],model:"openai/gpt-oss-20b"});
 }
 if(address.includes("generativelanguage.googleapis.com"))
  return Response.json({candidates:[{content:{parts:[{text:"Jawaban Gemini terverifikasi."}]}}]});
 if(address.includes("openrouter.ai"))
  return Response.json({choices:[{message:{content:"Jawaban OpenRouter gratis."}}],model:"openrouter/free"});
 if(address.includes("youtube.com/oembed"))
  return Response.json({title:"Video contoh",author_name:"Kanal contoh",type:"video"});
 throw Error("Unexpected remote URL: "+address);
};
try{
 const answer=await runFederatedChat(env,"groq",[{role:"user",content:"Apa jawaban?"}],{
  allowed,system:"Jawab jelas.",maxTokens:500,freeOnly:true,
  local:()=>{throw Object.assign(Error("quota"),{category:"QUOTA"});}
 });
 assert.equal(answer.provider,"gemini");
 assert.equal(answer.fallback,true);
 assert.equal(answer.fallbackReason,"QUOTA");
 assert.ok(calls.some(c=>c.url.includes("groq.com"))&&calls.some(c=>c.url.includes("generativelanguage")));
 assert.ok(!calls.some(c=>c.url.includes("api.openai.com")));
 const freeResponse=await callExternalChat(env,"openrouter",[{role:"user",content:"Halo"}],{
  system:"Jawab pendek",maxTokens:400,freeOnly:true});
 assert.equal(freeResponse.provider,"openrouter");
 assert.equal(calls.at(-1).body.model,"openrouter/free","Free account must force the free-only OpenRouter router");
 behavior="ok";
 const combined=await runFederatedChat(env,"ensemble",[{role:"user",content:"Bandingkan dua cara"}],{
  allowed,system:"Beri jawaban akhir.",maxTokens:900,freeOnly:true,ensemble:true});
 assert.equal(combined.provider,"ensemble");
 assert.deepEqual(combined.contributors,["groq","gemini"]);
 assert.match(combined.text,/sintesis/i);
 const start=calls.length;
 const ownerAllowed=allowedChatProviders(env,{id:"ARY-TESTOWNER",role:"owner"},freeTier);
 const paired=await runFederatedChat(env,"ensemble",[{role:"user",content:"Audit dua alternatif"}],{
  allowed:ownerAllowed,system:"Beri jawaban akhir.",maxTokens:900,freeOnly:false,ensemble:true});
 assert.equal(paired.provider,"ensemble");
 assert.deepEqual(paired.contributors,["openai","gemini"]);
 assert.match(paired.text,/sintesis OpenAI dan Gemini/i);
 assert.equal(calls.slice(start).filter(c=>c.url.includes("api.openai.com")).length,2);
 assert.equal(calls.slice(start).filter(c=>c.url.includes("generativelanguage")).length,1);
 assert.equal(calls.slice(start).length,3,"Existing ensemble call budget must not increase");

 const site=await readPublicWebsite({}, "https://youtu.be/dQw4w9WgXcQ");
 assert.equal(site.kind,"youtube-metadata");
 assert.match(site.text,/Transkrip.*TIDAK diakses/i);
 assert.ok(!site.text.includes("lirik")&&!site.text.includes("transkrip lengkap"));
}finally{globalThis.fetch=originalFetch;}
const html=repoFile("public/index.html"),front=repoFile("public/ai-studio.js"),server=repoFile("src/ai-studio.js"),wrangler=repoFile("wrangler.toml");
assert.ok(html.includes('<select id="aryAiProvider" aria-label="Penyedia otomatis" hidden>')&&
 !html.includes('option value="openrouter"')&&!html.includes('option value="ensemble"'),
 "Public AI settings must expose only automatic provider while server keeps fallback routing");
assert.ok(front.includes('allowedProviders')&&front.includes("↓ Periksa MP4 di Downloader"));
assert.ok(server.includes("runFederatedChat")&&server.includes("AI_MODEL_UNAVAILABLE"));
assert.ok(server.includes("refundFailedAi")&&server.includes("shared_external_ai"));
assert.ok(wrangler.includes('ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED = "true"'));
for(const file of ["public/index.html","public/ai-studio.js"])
 for(const secret of ["test-groq","test-gemini","test-openrouter"])
  assert.ok(!repoFile(file).includes(secret),"No secret value may appear in published assets");
console.log("PASS federated external AI: free-only access, quota fallback, OpenRouter free model, 2-model synthesis, Youtube public metadata and credit safeguards.");
