import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {providerStatus,providerOf,providerDirectory,allowedChatProviders,selectChatProvider,runFederatedChat,callExternalChat,buildXaiInput,xaiHistoryAfterResponse} from "../src/aryanzz-provider-router.js";
import {readPublicWebsite} from "../src/ai-website-reader.js";
import {capabilityCatalog,capabilityTaskGuidance} from "../src/ai-capability-registry.js";
const repoFile=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const inactiveUser={id:"ARY-TESTACCOUNT",role:"member"},inactiveTier={active:false,tier:"free"};
const paidUser={id:"ARY-PAIDACCOUNT",role:"member"},paidTier={active:true,tier:"starter",period:"weekly"};
const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",
 GROQ_API_KEY:"test-groq",GEMINI_API_KEY:"test-gemini",OPENROUTER_API_KEY:"test-openrouter",
 OPENAI_API_KEY:"test-paid",XAI_API_KEY:"test-xai",XAI_TOOLS_ENABLED:"true",XAI_VIDEO_ENABLED:"true",OPENROUTER_CHAT_MODEL:"openai/a-paid-model",
 AI:{run:async()=>{throw Object.assign(new Error("quota"),{status:429,category:"QUOTA"});}}};
assert.equal(providerStatus({ARYANZZ_EXTERNAL_AI_ENABLED:"true"}).auto,false);
assert.equal(providerStatus(env).ensemble,true);
assert.equal(providerStatus(env).openrouter,true);
assert.equal(providerStatus(env).xai,true,"Grok/xAI is a separate provider from GroqCloud.");
assert.equal(providerStatus(env).dola,false,"Dola must not be shown as connected without a verified official developer API.");
assert.equal(providerOf("grok"),"xai");assert.equal(providerOf("grox"),"xai");
assert.equal(providerOf("ChatGPT"),"openai");assert.equal(providerOf("Open AI"),"openai");assert.equal(providerOf("Claude"),"anthropic");
assert.equal(providerOf("Google Gemini"),"gemini");assert.equal(providerOf("Gemini AI"),"gemini");assert.equal(providerOf("Groq Cloud"),"groq");
assert.equal(providerOf("Grok AI"),"xai");assert.equal(providerOf("Shiro ARYANZZ"),"aryanzz");
assert.equal(providerOf("Google   Gemini"),"gemini");assert.equal(providerOf("Dola AI"),"dola");
assert.equal(providerDirectory(env).find(x=>x.id==="xai").configured,true);
assert.equal(providerDirectory(env).find(x=>x.id==="dola").configured,false);
assert.equal(providerDirectory(env).find(x=>x.id==="xai").toolsEnabled,true);
assert.equal(providerDirectory(env).find(x=>x.id==="xai").videoEnabled,true);
assert.equal(capabilityCatalog(env).find(x=>x.id==="video").status,"configured");
const capabilities=capabilityCatalog(env);
assert.equal(capabilities.find(x=>x.id==="language").status,"configured","Grok must count as an active external chat engine.");
assert.equal(capabilities.find(x=>x.id==="search").status,"configured","Owner-enabled Grok web search must be reflected in capability status.");
assert.match(capabilityTaskGuidance("Buat video dan cari berita terbaru"),/Klaim hasil pencarian hanya berdasarkan hasil alat|Jangan mengganti video yang diminta/);
const inactiveAllowed=allowedChatProviders(env,inactiveUser,inactiveTier);
assert.deepEqual(inactiveAllowed,[],"Inactive accounts cannot use any Shiro provider.");
assert.equal(selectChatProvider(env,"auto","Tolong buat kode",{allowed:inactiveAllowed,allowExternal:true}),null);
await assert.rejects(runFederatedChat(env,"groq",[{role:"user",content:"Halo"}],{
 allowed:inactiveAllowed,system:"Jawab jelas.",maxTokens:500
}),error=>error.category==="AUTH");
await assert.rejects(callExternalChat(env,"openrouter",[{role:"user",content:"Halo"}],{
 system:"Jawab pendek",maxTokens:400,freeOnly:true
 }),error=>error.category==="AUTH");

const allowed=allowedChatProviders(env,paidUser,paidTier);
assert.deepEqual(allowed,["aryanzz","openai","groq","gemini","xai","openrouter"]);
assert.equal(selectChatProvider(env,"auto","Tolong buat kode",{allowed,allowExternal:true}),"aryanzz","Auto mode must keep Shiro Core as the first-party default even when paid providers are configured.");
assert.equal(selectChatProvider(env,"openai","Tolong buat kode",{allowed,allowExternal:true}),"openai","A paid account may still explicitly choose OpenAI.");
assert.equal(selectChatProvider(env,"auto","Tolong buat kode",{allowed:["aryanzz"],allowExternal:false}),"aryanzz");
const originalFetch=globalThis.fetch;
const calls=[];
let behavior="quota";
globalThis.fetch=async (url,opt)=>{
 const address=String(url),body=JSON.parse(opt?.body||"{}");
 calls.push({url:address,body});
 if(address.includes("api.x.ai/v1/responses")){
  assert.equal(body.model,"grok-4.7");
  assert.equal(body.reasoning.effort,"high");
  if(body.tools)assert.deepEqual(body.tools,[{type:"web_search"},{type:"x_search"}]);
  assert.ok(["low","high"].includes(body.reasoning.effort));
  assert.equal(body.store,false,"Grok chat must not persist user conversations on the provider by default.");
  assert.deepEqual(body.include,["reasoning.encrypted_content"],"Request encrypted reasoning for stateless multi-turn use.");
  return Response.json({id:"resp-test",status:"completed",model:"grok-4.7",
   output_text:"Jawaban Grok terbaru [[1]](https://example.com/source)",
   citations:["https://example.com/source"],
   output:[{type:"reasoning",encrypted_content:"opaque-encrypted-reasoning"},
    {type:"message",content:[{type:"output_text",text:"Jawaban Grok terbaru [[1]](https://example.com/source)",
     annotations:[{type:"url_citation",url:"https://example.com/source",title:"1"}]}]}]});
 }
 if(address.includes("api.openai.com")){
  const synthesis=body.input.at(-1)?.content?.includes("Jawaban A");
  return Response.json({output_text:synthesis?"Hasil sintesis konsisten OpenAI dan Gemini":"Jawaban OpenAI",model:"test-model"});
 }
 if(address.includes("api.anthropic.com")){
  const synthesis=body.messages?.at(-1)?.content?.includes("Jawaban A");
  return Response.json({content:[{type:"text",text:synthesis?"Hasil sintesis Claude dan Grok":"Jawaban Claude"}],
   model:"claude-sonnet-4-6",stop_reason:"end_turn"});
 }
 if(address.includes("groq.com")){
  if(behavior==="quota")return new Response('{"error":"quota"}',{status:429});
  return Response.json({choices:[{message:{content:body.messages.at(-1)?.content?.includes("Jawaban A")?
   "Hasil sintesis konsisten dari dua jawaban":"Jawaban Groq terverifikasi."}}],model:"openai/gpt-oss-20b"});
 }
 if(address.includes("generativelanguage.googleapis.com"))
  return Response.json({candidates:[{content:{parts:[{text:"Jawaban Gemini terverifikasi."}]}}]});
 if(address.includes("openrouter.ai"))
  return Response.json({choices:[{message:{content:"Jawaban OpenRouter berbayar."}}],model:"openai/a-paid-model"});
 if(address.includes("youtube.com/oembed"))
  return Response.json({title:"Video contoh",author_name:"Kanal contoh",type:"video"});
 throw Error("Unexpected remote URL: "+address);
};
try{
 const answer=await runFederatedChat(env,"groq",[{role:"user",content:"Apa jawaban?"}],{
  allowed,system:"Jawab jelas.",maxTokens:500,freeOnly:false,
  local:()=>{throw Object.assign(Error("quota"),{category:"QUOTA"});}
 });
 assert.equal(answer.provider,"gemini");
 assert.equal(answer.fallback,true);
 assert.equal(answer.fallbackReason,"QUOTA");
 assert.ok(calls.some(c=>c.url.includes("groq.com"))&&calls.some(c=>c.url.includes("generativelanguage")));
 assert.ok(!calls.some(c=>c.url.includes("api.openai.com")));
 const grok=await callExternalChat(env,"xai",[{role:"user",content:"Cari berita terbaru di X tentang AI"}],{
  system:"Jawab dengan sumber.",maxTokens:700,freeOnly:false,thinking:"high",toolUse:true
 });
 assert.equal(grok.provider,"xai");assert.equal(grok.model,"grok-4.7");
 assert.match(grok.text,/Jawaban Grok terbaru/);
 assert.equal(grok.sources[0].url,"https://example.com/source");
 assert.ok(grok.providerContext.history.some(item=>item.type==="reasoning"&&item.encrypted_content==="opaque-encrypted-reasoning"),
  "The encrypted reasoning item must be retained unchanged in the provider thread context.");
 const secondConversation=[{role:"system",content:"Instruksi terbaru."},
  {role:"user",content:"Cari berita terbaru di X tentang AI"},
  {role:"assistant",content:"Jawaban Grok terbaru [[1]](https://example.com/source)"},
  {role:"user",content:"Cari juga update terbaru di X hari ini"}];
 const secondInput=buildXaiInput(secondConversation,grok.providerContext);
 assert.equal(secondInput[0].content,"Instruksi terbaru.","The current system policy must replace the stored system policy.");
 assert.ok(secondInput.some(item=>item.type==="reasoning"&&item.encrypted_content==="opaque-encrypted-reasoning"),
  "A follow-up must replay the exact encrypted reasoning item.");
 assert.equal(secondInput.at(-1).content,"Cari juga update terbaru di X hari ini");
 const roundTrip=xaiHistoryAfterResponse(secondInput,{output:[{type:"reasoning",encrypted_content:"second-encrypted"}]});
 assert.equal(roundTrip.at(-1).encrypted_content,"second-encrypted");
 const secondGrok=await callExternalChat(env,"xai",secondConversation,{system:"Instruksi terbaru.",maxTokens:700,freeOnly:false,thinking:"high",toolUse:true,providerContext:grok.providerContext});
 assert.equal(secondGrok.provider,"xai");
 const secondRequest=calls.filter(c=>c.url.includes("api.x.ai/v1/responses")).at(-1);
 assert.ok(secondRequest.body.input.some(item=>item.type==="reasoning"&&item.encrypted_content==="opaque-encrypted-reasoning"),
  "The second live request must include the original encrypted reasoning unchanged.");
 assert.equal(secondRequest.body.input.at(-1).content,"Cari juga update terbaru di X hari ini");
 const paidResponse=await callExternalChat(env,"openrouter",[{role:"user",content:"Halo"}],{
  system:"Jawab pendek",maxTokens:400,freeOnly:false});
 assert.equal(paidResponse.provider,"openrouter");
 assert.equal(calls.at(-1).body.model,"openai/a-paid-model","OpenRouter must use the explicitly configured paid model.");
 assert.match(paidResponse.text,/berbayar/);
 const ensembleEnv={...env,ANTHROPIC_API_KEY:"test-anthropic"};
 const grokEnsemble=await runFederatedChat(ensembleEnv,"ensemble",[{role:"user",content:"Audit dua alternatif dengan Grok"}],{
  allowed:["anthropic","xai"],system:"Beri jawaban akhir.",maxTokens:900,freeOnly:false,ensemble:true,
  thinking:"high",providerContext:grok.providerContext
 });
 assert.equal(grokEnsemble.provider,"ensemble");
 assert.deepEqual(grokEnsemble.contributors,["anthropic","xai"]);
 assert.match(grokEnsemble.text,/sintesis Claude dan Grok/i);
 assert.ok(grokEnsemble.providerContext?.history?.some(item=>item.type==="reasoning"&&item.encrypted_content==="opaque-encrypted-reasoning"),
  "Grok encrypted reasoning must survive an ensemble response synthesized by a different provider.");
 behavior="ok";
 const combined=await runFederatedChat(env,"ensemble",[{role:"user",content:"Bandingkan dua cara"}],{
  allowed,system:"Beri jawaban akhir.",maxTokens:900,freeOnly:false,ensemble:true});
 assert.equal(combined.provider,"ensemble");
 assert.deepEqual(combined.contributors,["openai","gemini"]);
 assert.match(combined.text,/sintesis/i);
 const start=calls.length;
 const paired=await runFederatedChat(env,"ensemble",[{role:"user",content:"Audit dua alternatif"}],{
  allowed,system:"Beri jawaban akhir.",maxTokens:900,freeOnly:false,ensemble:true});
 assert.equal(paired.provider,"ensemble");
 assert.deepEqual(paired.contributors,["openai","gemini"]);
 assert.match(paired.text,/sintesis konsisten OpenAI dan Gemini/i);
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
 "Public AI settings expose only automatic provider while server keeps authorized fallback routing");
assert.ok(front.includes("allowedProviders")&&front.includes("↓ Periksa MP4 di Downloader"));
assert.ok(server.includes("runFederatedChat")&&server.includes("AI_MODEL_UNAVAILABLE"));
assert.ok(server.includes("refundFailedAi"));
assert.ok(!wrangler.includes("ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED"),
 "Retired free-provider override must not remain in the public Worker configuration.");
for(const file of ["public/index.html","public/ai-studio.js"])
 for(const secret of ["test-groq","test-gemini","test-openrouter"])
  assert.ok(!repoFile(file).includes(secret),"No secret value may appear in published assets");
console.log("PASS Shiro provider routing: inactive membership blocked, explicit paid-provider fallback, Grok/xAI Responses API + native tools/citations, paid OpenRouter, authorized two-provider cross-review and public YouTube metadata.");
