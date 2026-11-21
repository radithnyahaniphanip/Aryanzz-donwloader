import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleTranslationApi} from "../src/i18n-translate.js";

const ui=readFileSync(new URL("../public/studio-avatar-language.js",import.meta.url),"utf8");
const worker=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const source=readFileSync(new URL("../src/i18n-translate.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
new Function(ui);
assert.ok(source.includes("api.mymemory.translated.net"),"Quota-limited MyMemory is used only after Google fails");
assert.ok(!source.includes("api.cognitive.microsofttranslator.com"),"Azure must not be required");
assert.ok(source.includes("translate.googleapis.com"),"Free Google public endpoint must be available");
assert.ok(ui.includes('fetch("/api/i18n/languages"'),"UI must obtain human-readable language names");
assert.ok(ui.includes('fetch("/api/i18n/translate"'),"UI should translate every visible interface string");
assert.ok(ui.includes("document.createTreeWalker"),"Text-node walker must cover entire UI");
assert.ok(ui.includes("new MutationObserver"),"Dynamically inserted content must be translated");
assert.ok(ui.includes("document.documentElement.dir="),"RTL languages supported");
assert.ok(ui.includes("TRANSLATION_CACHE_KEY"),"Translations must be cached across page loads");
assert.ok(ui.includes("const opt=new Option(label,row.code)"),"No raw language-code labels");
assert.ok(html.includes('id="aryLanguageSelect" class="field" size="1"'),"Language picker stays usable on mobile");
assert.ok(worker.includes('if(url.pathname.startsWith("/api/i18n/"))return handleTranslationApi(request,env);'));
const request=(path,method="GET",body)=>new Request("https://aryanzz.local"+path,{
 method,headers:body?{"content-type":"application/json"}:{},
 ...(body?{body:JSON.stringify(body)}:{})
});
const originalFetch=globalThis.fetch;
const observed=[];
try{
 globalThis.fetch=async url=>{
  const link=new URL(url);
  if(link.hostname!=="translate.googleapis.com"&&link.hostname!=="translate.google.com")throw Error("Unexpected outbound host: "+link.hostname);
  const from=link.searchParams.get("sl"),to=link.searchParams.get("tl"),q=link.searchParams.get("q");
  observed.push({host:link.hostname,from,to,q});
  assert.equal(from,"id");
  const translated=q==="Beranda"?"Home":q==="Pustaka"?"Library":q==="Cari judul"?"Search by title":"Translated: "+q;
  return new Response(JSON.stringify([[[translated,q,null,null,1]],null,"id"]),{
   status:200,headers:{"content-type":"application/json"}
  });
 };
 const catalog=await handleTranslationApi(request("/api/i18n/languages"),{});
 const data=await catalog.json();
 assert.equal(data.ok,true);
 assert.equal(data.provider,"Google public (unofficial) + MyMemory limited fallback");
 assert.equal(data.requiresApiKey,false);
 assert.ok(data.siteDailyQuota.includes("5.000"),"Free fallback quota must be transparent");
 assert.ok(data.languages.length>=30);
 for(const code of ["id","en","ms","ja","ko","ar","fr","zh-cn"]){
  const language=data.languages.find(x=>x.code===code);
  assert.ok(language&&language.name.length>2&&language.nativeName.length>1,code+" must have human-readable label");
 }
 const english=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"en",texts:["Beranda","Pustaka"]}),{});
 assert.equal(english.status,200);
 assert.deepEqual((await english.json()).translations,["Home","Library"]);
 const firstRequestCount=observed.length;
 const cached=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"en",texts:["Beranda","Pustaka","Beranda"]}),{});
 assert.deepEqual((await cached.json()).translations,["Home","Library","Home"]);
 assert.equal(observed.length,firstRequestCount,"Cached UI labels must avoid additional external calls");
 const original=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"id",texts:["Beranda"]}),{});
 assert.deepEqual((await original.json()).translations,["Beranda"]);
 const unknown=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"xx",texts:["Beranda"]}),{});
 assert.equal(unknown.status,400);
 const oversized=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"en",texts:["A".repeat(700)]}),{});
 assert.equal(oversized.status,400);
 // Simulate Google 429 and verify the permitted translation-memory fallback.
 let fallbackRequests=0;
 globalThis.fetch=async url=>{
  const host=new URL(url).hostname;
  if(host==="api.mymemory.translated.net"){
   fallbackRequests++;
   return Response.json({responseStatus:200,responseData:{translatedText:"Fallback berhasil"}});
  }
  return new Response("limited",{status:429});
 };
 const fallback=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"fr",texts:["Fallback Google dibatasi hari ini"]}),{});
 assert.equal(fallback.status,200);
 assert.deepEqual((await fallback.json()).translations,["Fallback berhasil"]);
 assert.equal(fallbackRequests,1);
 let attempts=0;
 globalThis.fetch=async()=>{attempts++;return new Response("limited",{status:429})};
 const failed=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"fr",texts:["Teks baru untuk diterjemahkan"]}),{});
 assert.equal(failed.status,503);
 const error=await failed.json();
 assert.equal(error.ok,false);
 assert.equal(error.retryable,true);
 assert.ok(attempts>=1,"Upstream blocks must not be reported as successful translations");
}finally{globalThis.fetch=originalFetch}
console.log("ARYANZZ Google+MyMemory limited fallback, language catalog, cache, failure handling and UI security regression passed.");
