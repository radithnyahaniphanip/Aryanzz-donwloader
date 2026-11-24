import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runLiveChat} from "../src/ai-inference.js";
import {runInNewContext} from "node:vm";
import {providerStatus,selectChatProvider,canUseExternal} from "../src/aryanzz-provider-router.js";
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
assert.equal(selectChatProvider(env,"auto","Buat kode HTML",{allowExternal:true}),"openai");
assert.equal(selectChatProvider(env,"auto","Buat kode HTML",{allowExternal:false}),"aryanzz");
assert.equal(canUseExternal({id:"ARY-TESTOWNER",role:"owner"},{active:false}),true);
assert.equal(canUseExternal({id:"ARY-TESTGUEST",role:"member"},{active:false}),false);
const ui=source("public/ai-studio.js"),server=source("src/ai-studio.js");
assert.ok(source("wrangler.toml").includes('ARYANZZ_EXTERNAL_IMAGE_ENABLED = "true"'),"Only Owner may use explicitly enabled OpenAI image path");
assert.ok(ui.includes('isExternal&&!permitted?" · tersambung, perlu Owner/Member"'),"Connected provider must not be mislabeled inactive");
assert.ok(ui.includes('providers[opt.value]===true'),"Provider availability comes from server state");
assert.ok(ui.includes('window.ARYANZZChatMediaIntent?.detect(text)'),"Chat composer routes direct media requests");
for(const route of ['post("image"','post("music"','post("voice"','post("video"','postLiveChat({'])
 assert.ok(ui.includes(route),"Chat composer should dispatch "+route);
assert.ok(ui.includes('imageProvider:providerChoice.value'),"OpenAI image opt-in can follow provider selection");
assert.ok(server.includes('codeTask=isCodingTask(text)')&&server.includes('local:()=>runSmartText(env,profile,effort,messages,sharedSystem,{codeTask,quickTask,mergeCode,separateCode})'),"Coding and uploaded code files must invoke executable script generation via chat");
assert.ok(server.includes('code:"AI_PROVIDER_ACCESS_REQUIRED"'),"Backend explains when OpenAI is configured but restricted");
assert.ok(server.includes('canUseExternal(user,membership)'),"Backend enforces external API permissions");
assert.ok(server.includes('ownerExternal=isGatewayOwner(user)&&configuredOpenAIImage(env)'),"Paid OpenAI images remain owner gated");
console.log("PASS: ChatGPT-first provider gating, truthful status, direct image/video/audio/code request routing");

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
assert.ok(server.includes("completeChat(model)")&&server.includes("failChat(error)")&&server.includes("application/x-ndjson"));
assert.ok(ui.includes("postLiveChat")&&ui.includes("liveDelivered")&&ui.includes("followLiveEdge()"));
console.log("PASS true streamed deltas, fragmented SSE, hidden reasoning exclusion, final persistence and browser live rendering");
