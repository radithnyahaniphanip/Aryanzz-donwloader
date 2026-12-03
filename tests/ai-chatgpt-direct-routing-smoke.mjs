import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runLiveChat} from "../src/ai-inference.js";
import {runInNewContext} from "node:vm";
import {providerStatus,providerOf,selectChatProvider,canUseExternal,geminiThinkingConfig,executeGeminiFunction,runGeminiChat,streamGeminiChat,analyzeGeminiMedia} from "../src/aryanzz-provider-router.js";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const context={window:{}};
runInNewContext(source("public/ai-chat-intent.js"),context);
const classifier=context.window.ARYANZZChatMediaIntent;
for(const [input,expected] of [
 ["Aku mau buat gambar kucing","image"],
 ["Tolong buatkan gambar rumah tanpa manusia","image"],
 ["Tolong gambarin ilustrasi pasar tradisional Indonesia","image"],
 ["Saya ingin bikin wallpaper minimalis","image"],
 ["Buatkan thumbnail video edukasi","image"],
 ["Create an image of a mountain","image"],
 ["Buat video kucing 10 detik","video"],
 ["Bikinkan animasi matahari terbit","video"],
 ["Saya ingin bikin klip animasi 5 detik","video"],
 ["Generate a video of a beach","video"],
 ["Buat musik original bernuansa pantai","music"],
 ["Buat lagu instrumental akustik","music"],
 ["Buat voice over MP3, teks: Selamat datang di ARYANZZ","voice"],
 ["Bacakan ini: Halo teman-teman!","voice"],
 ["Tolong jadikan teks berikut voice over MP3: Selamat pagi","voice"]
]){
 assert.equal(classifier.detect(input)?.kind,expected,"Direct chat action should route: "+input);
}
for(const text of [
 "Bagaimana cara buat gambar kucing?","Buat kode untuk membuat gambar kucing",
 "Buat script HTML generator poster","Tolong buatkan website toko",
 "Buat game animasi menggunakan HTML","Buat storyboard video kucing",
 "Cari video kucing dari YouTube","Jelaskan fitur voice over MP3",
 "Buat naskah voice over MP3","Halo apa kabar?"
])assert.equal(classifier.detect(text),null,"Chat/coding must not trigger media billing: "+text);
assert.equal(classifier.detect("Tolong jadikan teks berikut voice over MP3: Selamat pagi").voiceText,"Selamat pagi");
const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",OPENAI_API_KEY:"test-secret",AI:{run(){}}};
assert.equal(providerStatus(env).openai,true,"OpenAI only when opt-in and key are present");
assert.equal(selectChatProvider(env,"auto","Buat kode HTML",{allowExternal:true}),"aryanzz","Shiro Core remains the internal-first automatic provider.");
assert.equal(selectChatProvider(env,"openai","Buat kode HTML",{allowed:["aryanzz","openai"],allowExternal:true}),"openai","Explicit authorized provider selection remains available.");
assert.equal(selectChatProvider(env,"auto","Buat kode HTML",{allowExternal:false}),"aryanzz");
const grokEnv={ARYANZZ_EXTERNAL_AI_ENABLED:"true",XAI_API_KEY:"test-xai",AI:{run(){}}};
assert.equal(providerOf("grok"),"xai");assert.equal(providerOf("grox"),"xai");
assert.equal(providerStatus(grokEnv).xai,true);
assert.equal(providerStatus(grokEnv).dola,false);
assert.equal(selectChatProvider(grokEnv,"auto","Analisis mendalam tentang model AI",{allowExternal:true}),"aryanzz","Grok remains optional and is never silently selected by Auto mode.");
assert.equal(selectChatProvider(grokEnv,"xai","Analisis mendalam tentang model AI",{allowed:["aryanzz","xai"],allowExternal:true}),"xai","Explicit xAI selection remains available.");
assert.equal(canUseExternal({id:"ARY-TESTOWNER",role:"owner"},{active:false}),true);
assert.equal(canUseExternal({id:"ARY-TESTGUEST",role:"member"},{active:false}),false);
const ui=source("public/ai-studio.js"),server=source("src/ai-studio.js");
assert.ok(source("wrangler.toml").includes('ARYANZZ_EXTERNAL_IMAGE_ENABLED = "true"'),"Only Owner may use explicitly enabled OpenAI image path");
assert.ok(ui.includes('isExternal&&!permitted?" · tersambung, perlu Owner/Member"'),"Connected provider must not be mislabeled inactive");
assert.ok(ui.includes('providers[opt.value]===true'),"Provider availability comes from server state");
assert.ok(ui.includes('window.ARYANZZChatMediaIntent?.detect(text)'),"Chat composer routes direct media requests");
for(const route of ['post("image"','post("music"','post("voice"','post("video"','postLiveChat({'])
 assert.ok(ui.includes(route),"Chat composer should dispatch "+route);
assert.ok(ui.includes('imageProvider:localVisualOnly?"cloudflare":providerChoice.value'),"OpenAI image opt-in can follow provider selection");
assert.ok(server.includes('codeTask=isCodingTask(text)')&&server.includes('local:()=>runSmartText(env,profile,effort,messages,boundedSystem(recover),{codeTask,quickTask,mergeCode,separateCode})'),"Coding and uploaded code files must invoke executable script generation via chat");
assert.ok(server.includes('code:"AI_PROVIDER_ACCESS_REQUIRED"'),"Backend explains when OpenAI is configured but restricted");
assert.ok(server.includes('canUseExternal(user,membership)'),"Backend enforces external API permissions");
assert.ok(server.includes('ownerOpenAI=isGatewayOwner(user)&&configuredOpenAIImage(env)')&&server.includes('ownerXai=isGatewayOwner(user)&&configuredXaiImage(env)'),"Paid OpenAI images remain owner gated");
console.log("PASS: Shiro Core internal-first routing, explicit external provider selection, truthful status, direct image/video/audio/code request routing");

const encoder=new TextEncoder(),received=[];
const chunks=[
 'data: {"choices":[{"delta":{"reasoning_content":"private internal text"}}]}\n\n',
 'data: {"choices":[{"delta":{"content":"Halo "}}]}\n',
 'data: {"choices":[{"delta":{"content":"dunia"}}]}\n\n',
 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
];
const streamEnv={AI:{run:async(engine,options)=>{
 assert.equal(options.stream,true);
 return new ReadableStream({start(c){for(const chunk of chunks){const p=Math.floor(chunk.length/2);c.enqueue(encoder.encode(chunk.slice(0,p)));c.enqueue(encoder.encode(chunk.slice(p)));}c.close();}});
}}};
const live=await runLiveChat(streamEnv,"test-engine",{messages:[]},part=>received.push(part));
assert.deepEqual(received,["Halo ","dunia"]);
assert.equal(live.text,"Halo dunia");
assert.equal(live.finishReason,"stop");
assert.ok(!live.text.includes("private"));
const streamFrom=events=>({AI:{run:async()=>new ReadableStream({start(c){for(const event of events)c.enqueue(encoder.encode("data: "+JSON.stringify(event)+"\n\n"));c.close();}})}});
const safeDeltas=[];
const safeLive=await runLiveChat(streamFrom([
 {choices:[{delta:{reasoning_content:"hidden"}}],response:"not a public delta"},
 {choices:[{delta:{content:[{type:"text",text:"Jawaban "},{type:"reasoning",text:"hidden"}]}}]},
 {response:"selesai",finish_reason:"stop"}
]),"test-engine",{},part=>safeDeltas.push(part));
assert.deepEqual(safeDeltas,["Jawaban ","selesai"]);assert.equal(safeLive.text,"Jawaban selesai");
await assert.rejects(runLiveChat(streamFrom([{error:{code:429,message:"Quota exhausted"}}]),"test-engine",{},()=>{}),e=>e.code===429);
await assert.rejects(runLiveChat(streamFrom([{choices:[{delta:{content:"partial"}}]},{choices:[{finish_reason:"content_filter"}]}]),"test-engine",{},()=>{}),/AI_STREAM_NON_ANSWER/);
await assert.rejects(runLiveChat(streamFrom([{choices:[{delta:{content:"partial"}}]}]),"test-engine",{},()=>{}),/AI_STREAM_INCOMPLETE/);
assert.ok(server.includes("completeChat(model)")&&server.includes("failChat(error)")&&server.includes("application/x-ndjson"));
assert.ok(ui.includes("postLiveChat")&&ui.includes("liveDelivered")&&ui.includes("followLiveEdge()"));
console.log("PASS true streamed deltas, fragmented SSE, hidden reasoning exclusion, final persistence and browser live rendering");

assert.equal(classifier.isConversation("Jelaskan fungsi video ini"),true);
assert.equal(classifier.isConversation("Buatkan file PDF laporan"),true);
assert.equal(classifier.detect("Aku minta buatin video pemandangan")?.kind,"video");
assert.equal(geminiThinkingConfig("gemini-3.1-flash-lite","high").thinkingLevel,"HIGH");
assert.equal(geminiThinkingConfig("gemini-2.5-flash","minimal").thinkingBudget,0);
assert.equal(executeGeminiFunction({name:"calculate_exact",args:{expression:"25%*800"}}).ok,true);
assert.equal(executeGeminiFunction({name:"delete_account",args:{}}).ok,false);
const genEnv={ARYANZZ_EXTERNAL_AI_ENABLED:"true",GEMINI_API_KEY:"test-only"};
const originalFetch=globalThis.fetch;let requestCount=0;
try{
 globalThis.fetch=async (url,options)=>{
  requestCount++;const body=JSON.parse(options.body);
  assert.equal(body.generationConfig.thinkingConfig.includeThoughts,false);
  if(requestCount===1){
   assert.ok(body.tools[0].functionDeclarations.some(x=>x.name==="calculate_exact"));
   return Response.json({candidates:[{content:{role:"model",parts:[{functionCall:{name:"calculate_exact",args:{expression:"2+3"}},thoughtSignature:"opaque-signature"}]}}]});
  }
  if(requestCount===2){
   assert.equal(body.contents.at(-2).parts[0].thoughtSignature,"opaque-signature");
   assert.match(body.contents.at(-1).parts[0].functionResponse.response.result,/= 5/);
   assert.equal(body.toolConfig.functionCallingConfig.mode,"NONE");
   return Response.json({candidates:[{content:{parts:[{thought:true,text:"hidden"},{text:"Hasil 5"}]},finishReason:"STOP"}]});
  }
  if(requestCount===3){
   assert.match(String(url),/streamGenerateContent\?alt=sse/);
   return new Response(new ReadableStream({start(c){
    const raw='data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"hidden"},{"text":"Halo "}]}}]}\n\ndata: {"candidates":[{"content":{"parts":[{"text":"dunia"}]},"finishReason":"STOP"}]}\n\n';
    for(let p=0;p<raw.length;p+=17)c.enqueue(encoder.encode(raw.slice(p,p+17)));c.close();
   }}),{headers:{"content-type":"text/event-stream"}});
  }
  assert.equal(body.contents[0].parts.at(-1).inlineData.mimeType,"audio/mpeg");
  return Response.json({candidates:[{content:{parts:[{text:"Audio berisi ucapan."}]},finishReason:"STOP"}]});
 };
 const result=await runGeminiChat(genEnv,[{role:"user",content:"Hitung dua tambah tiga"}],{toolUse:true,thinking:"high"});
 assert.equal(result.text,"Hasil 5");assert.equal(requestCount,2);
 const deltas=[];const streamed=await streamGeminiChat(genEnv,[{role:"user",content:"Halo"}],{},d=>deltas.push(d));
 assert.deepEqual(deltas,["Halo ","dunia"]);assert.equal(streamed.text,"Halo dunia");
 assert.equal((await analyzeGeminiMedia(genEnv,[{mimeType:"audio/mpeg",data:"YWJj"}],"Transkripsikan")).text,"Audio berisi ucapan.");
 await assert.rejects(()=>analyzeGeminiMedia(genEnv,[{mimeType:"application/x-executable",data:"YWJj"}],"Run"));
 assert.equal(requestCount,4);
}finally{globalThis.fetch=originalFetch;}
assert.ok(server.includes("await analyzeGeminiMedia(env,parts,visionPrompt)")&&ui.includes("mediaBase64(localMedia.file)"));
console.log("PASS native Gemini thinking, bounded function calling, thought signature retention, SSE and original media API wiring");
