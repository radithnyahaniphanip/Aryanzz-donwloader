import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {handleAIStudio,moondreamVisionRequest,moondreamVisionText} from "../src/ai-studio.js";
import {runChatInference,aiErrorCategory} from "../src/ai-inference.js";
import {AI_PROFILES,AI_EFFORTS,tierGenerationBudget} from "../src/ai-models.js";
import {generateImageWithFallback,FAST_IMAGE_MODEL,IMAGE_FALLBACK_MODEL,IMAGE_PREMIUM_MODEL,parseImageReferences} from "../src/ai-image-providers.js";
import {buildVisualRequest,needsImageReference} from "../src/ai-image-intent.js";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const html=read("public/index.html"),client=read("public/ai-studio.js"),css=read("public/ai-studio.css"),api=read("src/index.js");
const wrangler=read("wrangler.toml"),mig=read("migrations/0009_ai_studio.sql");
assert.match(wrangler,/\[ai\]\s*binding\s*=\s*"AI"/);
assert.ok(wrangler.includes('binding = "AUTH_DB"'));
assert.ok(html.includes('id="aiStudio"')&&html.includes('data-panel="aiStudio"'));
for(const id of ["aryAiPrompt","aryAiForm","aryAiMode","aryAiMessages","aryAiFileFormat","aryAiExport","aryAiPrint"])
 assert.ok(html.includes('id="'+id+'"'),id+" missing");
assert.ok(html.includes("/ai-studio.js")&&html.includes("/ai-studio.css"));
assert.ok(api.includes('handleAIStudio(request,env)'));
assert.ok(client.includes('credentials:"same-origin"'));
assert.ok(client.includes("textContent="),"Never render model HTML as raw markup");
assert.ok(css.includes("#aiStudio"));
assert.ok(mig.includes("ai_threads")&&mig.includes("ai_messages")&&mig.includes("ai_daily_usage"));
const extras=read("src/ai-enhancements.js"),creditMigration=read("migrations/0010_ai_credits.sql");
assert.ok(creditMigration.includes("ai_credit_wallet")&&creditMigration.includes("ai_credit_ledger"));
assert.ok(creditMigration.includes("ai_persona_settings"),"AI profile must persist per account");
assert.ok(extras.includes("balance>=?4"),"Credits are debited atomically without negative balances");
assert.ok(extras.includes("refund_"),"Failed AI requests must refund credits");
assert.ok(extras.includes("gatewayId:\"default\""),"Internet search runs through Cloudflare AI Gateway");
const aiServer=read("src/ai-studio.js");
assert.ok(aiServer.includes('path==="/api/ai/wallet"')&&aiServer.includes('path==="/api/ai/profile"'),
 "Account AI profile and wallet routes belong to the AI module");
assert.ok(aiServer.includes("conversationContext(prior,"),"AI should use preceding turns with context budgets");
assert.ok(aiServer.includes('path==="/api/ai/settings"'),"Model preferences API must be account-owned");
assert.ok(aiServer.includes('chooseModel(body,chatEntitlement,{chatAccess:true,autoEffort:"high"})')&&
 aiServer.includes("function chatEntitlementFor(membership)")&&
 aiServer.includes("creditOnly:true"),"Shiro chat settings must use Credits without requiring membership");
assert.ok(aiServer.includes("function chooseVideoModel(input,entitlement)")&&
 aiServer.includes("if(!entitlement?.active&&!entitlement?.testOnly)return membershipRequired()"),
 "Media generation settings must retain the separate membership gate.");
assert.ok(read("migrations/0012_ai_model_preferences.sql").includes("ai_model_preferences"),"Settings D1 table must be migrated");
assert.ok(client.includes('post("settings"'),"Model settings must save from the UI");
assert.ok(aiServer.includes("handleAiVideoStitch(request,env,db,user)"),"Long-video stitch requests must reach the authenticated bridge proxy");
assert.ok(aiServer.includes("video:12")&&aiServer.includes("outputTokenLimit:6000"),"Daily video allowance and the 6000-token output ceiling must be explicit");
assert.ok(html.includes('id="aryAiCreditAnimation"')&&html.includes('id="aryAiUsageLimits"'),"Credit animation and usage-limit settings must be present");
assert.ok(client.includes("function addOutputUsage")&&client.includes("Riset publik · "), "Output estimate and elapsed research timer must be visible");
assert.ok(client.includes("void send(true)")&&client.includes("longVideoRecovery.videoProvider"),"Retry must actually resubmit and resume completed long-video clips with the same renderer.");
assert.ok(aiServer.includes("XAI_API_KEY belum terpasang di Cloudflare"),"Video quota errors must disclose when the configured xAI fallback is missing its API key.");
assert.ok(css.includes("aryAiCreditPulse")&&css.includes("ary-ai-usage-track"),"Credit animation and usage-limit meter styles must exist");
assert.equal(aiErrorCategory({message:"The main model has reached its usage limit"}),"QUOTA","Provider usage-limit errors must be classified as quota failures");
for(const profile of AI_PROFILES)for(const effort of AI_EFFORTS){
 assert.ok(tierGenerationBudget(profile,effort)<=6000,"All Shiro output budgets must stay at or below 6000 tokens");
 assert.ok(tierGenerationBudget(profile,effort,{codeTask:true})<=6000,"Code output budgets must stay at or below 6000 tokens");
}
const context={window:{}};runInNewContext(read("public/ai-chat-intent.js"),context);
const intent=context.window.ARYANZZChatMediaIntent;
assert.ok(html.includes('id="aryAiModeLabel">Percakapan')&&!html.includes('id="aryAiModeMenu"'),"Only one public conversation; no forced media selection.");
assert.equal(intent.detect("Jangan buatkan gambar kucing"),null);
assert.equal(intent.detect("“Buat video kucing 10 detik”"),null);
for(const [message,kind] of [
 ["Aku mau buat gambar kucing","image"],
 ["Tolong buatkan gambar rumah tanpa manusia","image"],
 ["Buat video kucing 10 detik","video"],
 ["Bikinkan animasi matahari terbit","video"],
 ["Buat musik original bernuansa pantai","music"],
 ["Buat lagu instrumental akustik","music"],
 ["Bacakan ini: Halo teman-teman!","voice"],
 ["Buat voice over MP3, teks: Selamat datang di ARYANZZ","voice"]
]){
 assert.equal(intent.detect(message)?.kind,kind,
  "A direct media request must be routed from Chat without clicking a mode: "+message);
}
assert.equal(intent.detect("Bacakan ini: Halo teman-teman!")?.voiceText,"Halo teman-teman!");
assert.equal(intent.detect("Buat voice over MP3, teks: Selamat datang di ARYANZZ")?.voiceText,"Selamat datang di ARYANZZ");
for(const text of [
 "Bagaimana cara buat gambar kucing?","Buat kode untuk membuat gambar kucing",
 "Buat storyboard video kucing","Cari video kucing dari YouTube",
 "Jelaskan fitur voice over MP3","Buat naskah voice over MP3","Halo apa kabar?"
])assert.equal(intent.detect(text),null,"Informational/coding tasks must remain normal chat: "+text);
assert.ok(html.indexOf('/ai-chat-intent.js')<html.indexOf('/ai-studio.js'),
 "Intent detection must load before AI Studio");
assert.ok(client.includes('window.ARYANZZChatMediaIntent?.detect(text)')&&
 client.includes('const videoReferenceIntent=localMedia?.kind==="video"&&isVideoReferenceRequest(text)')&&
 client.includes('const selectedMode=sceneDraft?"chat":shiroAvatarIntent?"image":videoReferenceIntent?"video":formulaPoster||vision||localMedia||file||outputFormat?"chat":automatic?.kind||"chat"'),
 "Typed explicit media still reaches existing authorized routes, including video-reference rendering; plans and attachments keep their distinct routes.");
assert.ok(client.indexOf('window.confirm("Buat "+kind+')<client.indexOf("const requestedView=viewVersion,requestedThread=threadId;"),"Paid render confirmation precedes progress and dispatch.");
assert.ok(client.includes('if(!explicit||initialView!==viewVersion||prompt.value.trim()!==text)return;'));
assert.ok(client.includes('duration:videoRequestedDuration(text)'),
 "Natural-language video duration must reach the actual video endpoint");
assert.ok(client.includes('text:voiceScript')&&client.includes("voiceText"),
 "Voice media endpoint must receive the supplied script rather than spoken instructions");
assert.ok(client.includes("progress?.complete()")&&client.includes("progress?.fail(error.message+diagnosis+refund)")&&
 client.includes("error.creditsRefunded")&&client.includes("error.refundPending"),
 "Media UI must only complete on success and surface failed requests with accurate credit refund state");
assert.ok(client.includes("const timer=null; // Completion is verified by the server")&&
 client.includes('set(100,"Selesai · hasil telah diverifikasi")')&&
 css.includes("#aiStudio .ary-ai-progress-percent"),
 "Media progress must not invent provider telemetry or reach 100 before verified completion");
assert.ok(client.includes("stop.stage=label=>") && client.includes("stopThinking.stage?.(label)") && client.includes("liveStage=label"), "Chat thinking UI must consume real backend stage events and preserve stage status during streaming");
assert.ok(client.includes('Tahap "+(index+1)+" dari 5') && css.includes("#aiStudio .ary-ai-thinking-progress") && css.includes("#aiStudio .ary-ai-live-stage"), "Chat progress must display the five real pipeline stages without invented percentage telemetry");


assert.ok(client.includes('id=')===false||client.includes('aryAiProfileOpen'),"AI profile has its own panel");

const db={prepare(sql){return {bind(){return this},async first(){return null},async all(){return {results:[]}},async run(){return {meta:{changes:1}}}};}};
const req=(path,init)=>new Request("https://aryanzz.test/api/ai/"+path,init);
const noBinding=await handleAIStudio(req("status"),{AUTH_DB:db});
assert.equal(noBinding.status,200);
assert.equal((await noBinding.json()).ready,false);
let calls=0;
const ai={run:async()=>{calls++;return {response:"SHOULD_NOT_RUN"};}};
for(const route of ["chat","image"]){
 const data=route==="chat"?{message:"test"}:{prompt:"cat"};
 const res=await handleAIStudio(req(route,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}),{AUTH_DB:db,AI:ai});
 assert.equal(res.status,401,route+" must require secure account session");
}
assert.equal(calls,0);
// Live composer previously crashed on every keystroke: updateCost referenced
// an undeclared 'text' variable. Catch this without requiring a browser.
const costBlock=client.slice(client.indexOf("function updateCost(){"),client.indexOf("function toggleHistory("));
assert.ok(costBlock.includes('const text=prompt.value.trim();'),"Cost preview must define its own composer text");
assert.ok(costBlock.includes("video?videoCostNow()"),
 "Every premium video prompt must show its actual cost; no removed local renderer may appear free.");
assert.ok(costBlock.includes("freeVideoUnavailable")&&costBlock.includes("Mode video tanpa kredit belum tersedia"),
 "Explicit free video requests must be labeled unavailable before any credit charge.");
assert.ok(costBlock.includes("videoUnavailable"),
 "The composer must distinguish an unavailable premium video provider.");
assert.ok(!client.includes("offerCreativeFallback")&&!client.includes('post("creative/jobs"'),
 "The client must not advertise a removed creative fallback endpoint.");
assert.ok(costBlock.includes('image?(listed?.image??COST.image)'),
 "An image request typed into chat must display the image price, not the chat price");
assert.ok(!costBlock.includes('if(voice&&!voiceScript){note('),
 "An unfinished voice command must not crash or block the UI during typing");
assert.ok(client.includes("data.usingFallback")&&!/textContent\s*=\s*data\.engine|note\(data\.engine/.test(client),
 "Fallbacks should be disclosed without revealing internal model identifiers in chat");
assert.ok(client.includes("offerDeviceSpeech(voiceScript)")&&client.includes("bukan file MP3"),
 "Failed online TTS should offer honest local phone playback, not fake an MP3");
for(const official of ["https://www.youtube-nocookie.com/embed/","https://open.spotify.com/embed/",
 "https://w.soundcloud.com/player/","https://player.vimeo.com/video/",
 "https://www.dailymotion.com/embed/video/","https://www.tiktok.com/embed/v2/"]){
 assert.ok(client.includes(official),"Public media player must use an official embed URL: "+official);
}
assert.ok(client.includes("Tersedia jika unggahan publik mendukung pemutaran sematan"),
 "Embeds must never imply access to private, paywalled, or DRM-protected media");
// Regression: Moondream 3.1 defaults to stream:true at Cloudflare. If we
// forget stream:false, the response is a ReadableStream, not {answer:"..."}.
const visionImage="data:image/jpeg;base64,/9j/2Q==";
const visionInput=moondreamVisionRequest(visionImage,"Jelaskan foto 1 dari 2");
assert.equal(visionInput.task,"query");
assert.equal(visionInput.image,visionImage);
assert.equal(visionInput.stream,false,"Vision requests must return a complete JSON answer, never default to streaming");
assert.equal(visionInput.reasoning,false);
assert.equal(moondreamVisionText({answer:"Foto menunjukkan dua pilihan model AI."}),"Foto menunjukkan dua pilihan model AI.");
assert.equal(moondreamVisionText({result:{answer:"Dua foto berhasil dianalisis."}}),"Dua foto berhasil dianalisis.");
assert.equal(moondreamVisionText({caption:"Gambar berisi daftar pengaturan."}),"Gambar berisi daftar pengaturan.");
assert.equal(moondreamVisionText({response:"Penjelasan foto cadangan."}),"Penjelasan foto cadangan.");
assert.equal(moondreamVisionText({}),"","Provider empty output cannot be counted as success");
const jpeg=Buffer.concat([Buffer.from("ffd8ffe000104a464946","hex"),Buffer.alloc(220)]).toString("base64");
const png=Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),Buffer.alloc(220)]).toString("base64");
const apiOptions={messages:[{role:"user",content:"Halo"}],max_completion_tokens:1900,temperature:0.4};
let engineCalls=[],lastInput;
const premiumText={AI:{run:async(model,input)=>{
 engineCalls.push(model);lastInput=input;
 if(engineCalls.length===1)throw Object.assign(new Error("Deprecated model (410 Gone)"),{code:410});
 return {response:"Halo dari mesin cadangan."};
}}};
const premiumResult=await runChatInference(premiumText,"@cf/zai-org/glm-5.3",apiOptions,
 {fallback:"@cf/google/gemma-4-26b-a4b-it"});
assert.equal(premiumResult.fallback,true);
assert.equal(premiumResult.fallbackReason,"MODEL");
assert.equal(premiumResult.text,"Halo dari mesin cadangan.");
assert.equal(lastInput.max_completion_tokens<=6000,true,"Oversized premium output requests must be capped");
assert.deepEqual(engineCalls,["@cf/zai-org/glm-5.3","@cf/google/gemma-4-26b-a4b-it"]);
let quotaCalls=0;
await assert.rejects(runChatInference({AI:{run:async()=>{quotaCalls++;
 throw Object.assign(new Error("Too many requests"),{status:429});}}},
 "@cf/zai-org/glm-5.3",apiOptions,{fallback:"@cf/google/gemma-4-26b-a4b-it"}),
 error=>error.category==="QUOTA");
assert.equal(quotaCalls,1,"Do not retry billing or provider-wide quota failures");
assert.equal(aiErrorCategory({code:410}),"MODEL");
let imageCalls=[];
const premiumImage=await generateImageWithFallback({run:async(model,input)=>{
 imageCalls.push(model);
 if(imageCalls.length===1){assert.ok(input.multipart?.body,"Klein 9B needs multipart");throw Error("Provider capacity unavailable");}
 return {image:jpeg};
}},"Kucing oranye di halaman",{premium:true,steps:8});
assert.equal(premiumImage.engine,FAST_IMAGE_MODEL);
assert.equal(premiumImage.usingFallback,true);
assert.equal(premiumImage.format,"jpeg");
assert.deepEqual(imageCalls,[IMAGE_PREMIUM_MODEL,FAST_IMAGE_MODEL]);
imageCalls=[];
const basicImage=await generateImageWithFallback({run:async(model,input)=>{
 imageCalls.push(model);
 if(imageCalls.length===1)throw Error("Temporary provider failure");
 assert.ok(input.multipart?.body,"FLUX.2 fallback must send multipart form stream");
 assert.ok(input.multipart.contentType.includes("boundary="),"Multipart requires boundary");
 return {result:{image:png}};
}},"Ilustrasi pemandangan laut",{premium:false});
assert.equal(basicImage.engine,IMAGE_FALLBACK_MODEL);
assert.equal(basicImage.format,"png");
assert.deepEqual(imageCalls,[FAST_IMAGE_MODEL,IMAGE_FALLBACK_MODEL]);
let imageQuotaCalls=0;
await assert.rejects(generateImageWithFallback({run:async()=>{
 imageQuotaCalls++;throw Object.assign(new Error("Quota exhausted"),{status:429});
}},"Kucing",{premium:true}),error=>error.category==="QUOTA");
assert.equal(imageQuotaCalls,1);

console.log("ARYANZZ AI Studio secure D1 integration and menu smoke PASS");

for(const [prompt,domain,ratio] of [
 ["buatin gambar mtk lengkap dengan rumus persamaan kuadrat","math_science",null],
 ["buat diagram database 4:3","tech_architecture","4:3"],
 ["buatkan infografis strategi marketing bisnis 2026","business_finance",null],
 ["buatkan foto pemandangan gunung Bromo 16:9","photorealistic_scene","16:9"],
 ["buat logo gaming 9:16","creative_illustration","9:16"]]){
 const request=buildVisualRequest(prompt);
 assert.equal(request.prompt,prompt);
 assert.equal(request.domain,domain);
 assert.equal(request.aspectRatio,ratio);
}
assert.equal(buildVisualRequest("buat foto dengan rasio 5:7").aspectRatio,"unsupported");
assert.ok(needsImageReference("buatkan foto saya"));
for(const [ratio,width,height] of [["16:9",1024,576],["9:16",576,1024],["1:1",1024,1024],["4:3",1024,768],["3:4",768,1024],["3:2",1152,768],["2:3",768,1152]]){
 const prompt="Buat foto gunung "+ratio;
 const request=buildVisualRequest(prompt);
 const result=await generateImageWithFallback({run:async(model,input)=>{
  assert.equal(model,IMAGE_FALLBACK_MODEL,"Explicit aspect ratio must not use premium or Schnell");
  const form=await new Response(input.multipart.body,{headers:{"content-type":input.multipart.contentType}}).formData();
  assert.equal(form.get("prompt"),prompt);
  assert.equal(form.get("width"),String(width));
  assert.equal(form.get("height"),String(height));
  const header=Buffer.from(png,"base64");
  header.writeUInt32BE(13,8);header.write("IHDR",12);header.writeUInt32BE(width,16);header.writeUInt32BE(height,20);
  return {image:header.toString("base64")};
 }},prompt,{dimensions:request.dimensions});
 assert.equal(result.format,"png");
 assert.deepEqual(result.actualDimensions,{width,height});
 assert.equal(result.dimensionsVerified,true);
}
let ratioCalls=0;
await assert.rejects(generateImageWithFallback({run:async()=>{ratioCalls++;throw Error("Temporary provider failure");}},"Foto gunung 16:9",{dimensions:{width:1024,height:576}}));
assert.equal(ratioCalls,1,"Do not silently change ratio or escalate to premium");
console.log("PASS visual topic classification, all seven ratio payloads, subject preservation and honest fallback");

const sizedPng=(width,height)=>{
 const header=Buffer.from(png,"base64");
 header.writeUInt32BE(13,8);header.write("IHDR",12);
 header.writeUInt32BE(width,16);header.writeUInt32BE(height,20);
 return header;
};
let wrongSizeCalls=0;
await assert.rejects(generateImageWithFallback({run:async()=>{
 wrongSizeCalls++;return {image:sizedPng(1024,1024).toString("base64")};
}},"Foto gunung 16:9",{dimensions:{width:1024,height:576}}),error=>error.category==="INFERENCE");
assert.equal(wrongSizeCalls,1,"Wrong size must not escalate to premium");
await assert.rejects(generateImageWithFallback({run:async()=>({image:png})},"Foto 16:9",{dimensions:{width:1024,height:576}}));
const binaryImage=await generateImageWithFallback({run:async()=>new Response(sizedPng(576,1024))},"Foto 9:16",{dimensions:{width:576,height:1024}});
assert.deepEqual(binaryImage.actualDimensions,{width:576,height:1024});
console.log("PASS actual header dimension verification and wrong-size rejection");

assert.equal(intent.referenceEdit("edit foto ini",{attached:true}),true);
assert.equal(intent.referenceEdit("buat gambar mirip foto ini",{attached:true}),true);
assert.equal(intent.referenceEdit("jelaskan foto ini",{attached:true}),false);
assert.equal(intent.referenceEdit("bagaimana cara edit foto",{attached:true}),false);
assert.equal(intent.referenceEdit("ubah gambar tadi jadi anime",{previous:true}),true);
assert.equal(intent.referenceEdit("ubah gambar tadi jadi anime",{previous:false}),false);
const referenceUrl="data:image/png;base64,"+sizedPng(512,400).toString("base64");
const references=parseImageReferences([referenceUrl]);
assert.equal(references.length,1);
assert.throws(()=>parseImageReferences(["https://example.org/a.png"]));
assert.throws(()=>parseImageReferences(Array(5).fill(referenceUrl)));
assert.throws(()=>parseImageReferences(["data:image/png;base64,"+sizedPng(513,400).toString("base64")]));
const editResult=await generateImageWithFallback({run:async(model,input)=>{
 assert.equal(model,IMAGE_FALLBACK_MODEL);
 const form=await new Response(input.multipart.body,{headers:{"content-type":input.multipart.contentType}}).formData();
 assert.equal(form.get("prompt"),"ubah gambar tadi jadi anime");
 assert.equal(form.get("input_image_0").type,"image/png");
 assert.deepEqual(Buffer.from(await form.get("input_image_0").arrayBuffer()),sizedPng(512,400));
 return {image:sizedPng(1024,768).toString("base64")};
}},"ubah gambar tadi jadi anime",{references});
assert.equal(editResult.actualDimensions.width,1024);
console.log("PASS reference edit intent, bounded reference validation and real multipart payload");

const {withInferenceDeadline,isInferenceTimeout,basicGreeting,runLiveChat}=await import("../src/ai-inference.js");
assert.equal(basicGreeting("halo ai"),"Halo! Aku Shiro ARYANZZ. Ada yang bisa kubantu hari ini?");
assert.equal(basicGreeting("halo ai tolong analisis foto"),null);
await assert.rejects(withInferenceDeadline(()=>new Promise(()=>{}),10),isInferenceTimeout);
let stalledCalls=0;
await assert.rejects(runChatInference({AI:{run:async()=>{stalledCalls++;return new Promise(()=>{});}}},"primary",{messages:[]},{fallback:"backup",timeoutMs:10}),isInferenceTimeout);
assert.equal(stalledCalls,1,"Timeout must not start an additional potentially billable request");
await assert.rejects(runLiveChat({AI:{run:async()=>new ReadableStream({start(){}})}},"primary",{messages:[]},()=>{},{timeoutMs:10}),isInferenceTimeout);
const doneStream=await runLiveChat({AI:{run:async()=>new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Halo!"}}]}\n\ndata: [DONE]\n\n'));}})}},"primary",{messages:[]},()=>{},{timeoutMs:100});
assert.equal(doneStream.text,"Halo!");
let streamedInput;
await runLiveChat({AI:{run:async(_engine,input)=>{streamedInput=input;return new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Batas."}}]}\n\ndata: [DONE]\n\n'));}});}}},"primary",{messages:[],max_completion_tokens:12000},()=>{},{timeoutMs:100});
assert.equal(streamedInput.max_completion_tokens,6000,"Streaming output must share the 6000-token ceiling");
console.log("PASS greeting bypass, inference deadlines, terminal stream event and 6000-token streaming ceiling");

let ossPayload;
await runChatInference({AI:{run:async(_engine,input)=>{ossPayload=input;return {response:"Jawaban lengkap."};}}},"@cf/openai/gpt-oss-20b",{messages:[],max_tokens:1000},{fast:true,strictBudget:true});
assert.equal(ossPayload.max_tokens,1000);assert.equal(ossPayload.max_completion_tokens,1000);assert.equal(ossPayload.reasoning_effort,"low");
await runChatInference({AI:{run:async(_engine,input)=>{ossPayload=input;return {response:"Jawaban dibatasi."};}}},"@cf/openai/gpt-oss-20b",{messages:[],max_completion_tokens:12000},{strictBudget:true});
assert.equal(ossPayload.max_tokens,6000);assert.equal(ossPayload.max_completion_tokens,6000,"Strict inference must cap provider output at 6000 tokens");
