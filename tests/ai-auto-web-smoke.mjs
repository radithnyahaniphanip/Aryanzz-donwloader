import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {shouldAutoSearch,autoLookup,contextualSearchQuery} from "../src/ai-auto-web.js";
import {AI_PROFILES,publicAiCatalog,canUseProfile,profileOf,effortOf,priceForAI} from "../src/ai-models.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
assert.equal(AI_PROFILES.length,13,"13 branded ARYANZZ models including one permanently free chat option");
assert.equal(shouldAutoSearch("Halo apa kabar?"),false);
assert.equal(shouldAutoSearch("Buat game JavaScript sederhana"),false);
assert.equal(shouldAutoSearch("Berita terbaru sepakbola hari ini?"),true);
assert.equal(shouldAutoSearch("Cari lagu original dan video musik di YouTube"),true);
assert.equal(shouldAutoSearch("https://aryanzz-donwloader.aryanz.workers.dev/"),false,"Direct URL reader handles supplied links");
assert.equal(shouldAutoSearch("Apa kabar"),false);
let searched=0;
const fakeSearch=async()=>{searched++;return [{title:"Verified public source",url:"https://example.com",description:"Source"}];};
const ignored=await autoLookup(fakeSearch,{AI:{websearch:()=>{}}},"Apa kabar?");
assert.equal(ignored.searched,false);assert.equal(searched,0);
const found=await autoLookup(fakeSearch,{AI:{websearch:()=>{}}},"Jadwal terbaru pertandingan?");
assert.equal(found.searched,true);assert.equal(found.sources.length,1);assert.equal(searched,1);
const absent=await autoLookup(fakeSearch,{AI:{}},"Beri berita terbaru");
assert.equal(absent.searched,false);assert.equal(absent.reason,"WEB_UNAVAILABLE");
const failed=await autoLookup(async()=>{throw Error("provider_unavailable");},{AI:{websearch:()=>{}}},"Cek harga saat ini");
assert.equal(failed.searched,false);assert.equal(failed.reason,"WEB_UNAVAILABLE");
const scenario={
 free:{active:false,tier:"free",period:"free",count:0},
 weekly:{active:true,tier:"starter",period:"weekly",count:1},
 monthly:{active:true,tier:"pro",period:"monthly",count:6},
 yearly:{active:true,tier:"max",period:"yearly",count:12}
};
for(const [period,s] of Object.entries(scenario)){
 const catalog=publicAiCatalog(s);
 assert.equal(catalog.models.filter(m=>m.unlocked).length,s.count+1,period+" must expose correct entitlement");
 for(const model of AI_PROFILES)assert.equal(canUseProfile(model,s),catalog.models.find(m=>m.id===model.id).unlocked);
}
assert.equal(publicAiCatalog({active:false,tier:"max",period:"yearly"}).models.filter(x=>x.unlocked).length,1,"Expiry must lock premium models but retain the ARYANZZ 2.2 free model");
assert.equal(profileOf("topus").id,"topux");
assert.equal(profileOf("opus-extreme").id,"astrarail");
assert.ok(priceForAI(profileOf("astrarail"),effortOf("astra-max"),"image")<=500,"Largest request fits debit cap");
assert.ok(priceForAI(profileOf("astrarail"),effortOf("astra-max"),"chat")>priceForAI(profileOf("astrarail"),effortOf("hard-extreme"),"chat"));
const client=read("public/ai-studio.js"),html=read("public/index.html"),api=read("src/ai-studio.js");
assert.ok(!html.includes('id="aryAiWeb"'),"Web search checkbox must be removed");
assert.ok(!client.includes("web.checked")&&!client.includes("aryAiWeb"),"No hidden client-side search toggle allowed");
assert.ok(!api.includes("body?.web===true"),"Server must not rely on an explicit web flag");
assert.ok(api.includes("researchLookup(searchCurrentWeb,env,text,effort,prior)"),"Web auto lookup must route into chat");
assert.ok(html.includes('class="ary-ai-unified-strip"')&&html.includes("OTOMATIS"),
 "Unified chat UI must communicate automatic reasoning without a web-search toggle");
assert.ok(!html.includes("pencarian web opsional"),"Web search is automatic, not an optional manual setting");
assert.ok(html.includes('id="aryAiModel"')&&html.includes('<option value="ary22" selected>ARYANZZ AI</option>')&&
 html.includes('id="aryAiEffort"')&&html.includes('<option value="high" selected>Otomatis</option>'),
 "Initial chat UI must expose only the unified model and automatic reasoning");
assert.ok(client.includes("www.youtube-nocookie.com/embed/"),"Official YouTube playback must be embedded, not extracted");
assert.ok(client.includes("https://open.spotify.com/embed/"),"Spotify playback uses official embed");
assert.ok(client.includes('post("voice"'),"MP3 voice must be connected to UI");
assert.ok(api.includes('"xai/grok-tts"')&&api.includes('ARYANZZ_VOICE_ENABLED!=="true"'),"Voice over requires authorized paid provider");
assert.ok(api.includes('ARYANZZ_VIDEO_ENABLED!=="true"'),"MP4 provider must stay owner-configurable");
assert.ok(api.includes('ARYANZZ_MUSIC_ENABLED!=="true"')&&api.includes('google/lyria-3'),"Music generation requires paid provider opt-in");
assert.ok(client.includes('post("music"')&&html.includes('value="music"'),"Original music must be connected end to end");
for(const flag of ["ARYANZZ_VIDEO_ENABLED","ARYANZZ_VOICE_ENABLED","ARYANZZ_MUSIC_ENABLED"]){
 assert.ok(read("wrangler.toml").includes(flag+' = "true"'),flag+" owner opt-in must be enabled");
}
assert.ok(api.includes("reserveAiRequest(db,user,membership,cost")&&api.includes("refundFailedAi(charged,reserved)"),"Media requests must reserve eligible account credits and refund failed operations");
assert.ok(!api.includes("AI_IMAGE_MEMBER_ONLY"),"Activated Free users may use earned welcome credits for images");
assert.ok(api.includes("const renderSteps=Math.min(8,"),"FLUX image steps must never exceed 8");
const tools=read("public/ai-tools-catalog.js");
for(const id of ["voice-over","social","music","downloads","security","game"]){
 assert.ok(tools.includes('id:"'+id+'"'),"Tool missing: "+id);
}
console.log("PASS: 13 AI models with one unlimited-free ARYANZZ 2.2 chat profile, automatic best-effort web, official embeds, and opt-in Indonesian voiceover");

const priorProduct=[{role:"assistant",content:"A product comparison"},{role:"user",content:"Cari harga Samsung Galaxy A56"}];
assert.equal(shouldAutoSearch("Berapa harganya sekarang?",priorProduct),true);
assert.match(contextualSearchQuery("Berapa harganya sekarang?",priorProduct),/Samsung Galaxy A56/);
assert.equal(shouldAutoSearch("Jangan gunakan internet, jelaskan berita terbaru"),false);
assert.equal(contextualSearchQuery("Cek harga sekarang",[{role:"user",content:"Cari harga akun dengan password rahasia"}]),"Cek harga sekarang");
assert.equal(contextualSearchQuery("Jelaskan fotosintesis",priorProduct),"Jelaskan fotosintesis");
console.log("PASS context-aware public research follow-up and explicit offline preference");

const {researchQueries,researchLookup}=await import("../src/ai-auto-web.js");
assert.equal(researchQueries("Riset mendalam tentang energi terbarukan",{id:"basic"}).length,1);
assert.equal(researchQueries("Riset mendalam tentang energi terbarukan",{id:"high"}).length,2);
assert.equal(researchQueries("Riset mendalam tentang energi terbarukan",{id:"astra-max"}).length,3);
assert.deepEqual(researchQueries("Riset mendalam tentang token rahasia",{id:"astra-max"}),[]);
assert.deepEqual(researchQueries("Riset mendalam tanpa internet tentang energi",{id:"astra-max"}),[]);
let researchCalls=0;
const researchResult=await researchLookup(async()=>{researchCalls++;return [{url:"https://example.com/research#fragment",title:"Example"}];},{AI:{websearch(){}}},"Riset mendalam tentang energi",{id:"astra-max"});
assert.equal(researchCalls,3);
assert.equal(researchResult.sources.length,1);
assert.deepEqual(researchResult.research,{requested:3,completed:3});
assert.equal((await researchLookup(async()=>{throw Error("offline");},{AI:{websearch(){}}},"Riset mendalam tentang energi",{id:"high"})).reason,"WEB_UNAVAILABLE");
console.log("PASS bounded explicit multi-query research, deduplication, privacy guard and truthful failure status");
