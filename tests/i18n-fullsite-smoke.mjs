import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleTranslationApi} from "../src/i18n-translate.js";

const ui=readFileSync(new URL("../public/studio-avatar-language.js",import.meta.url),"utf8");
const worker=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const source=readFileSync(new URL("../src/i18n-translate.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
new Function(ui);
assert.ok(!source.includes("api.mymemory.translated.net"),"MyMemory must not be used for full-site translation");
assert.ok(!source.includes("api.cognitive.microsofttranslator.com"),"Azure must not be required");
assert.ok(source.includes("translate.googleapis.com"),"Free Google public endpoint must be available");
assert.ok(ui.includes("const refs=collectNodes(true);"),"Restoring language also covers unopened pages");
assert.ok(ui.includes('fetch("/api/i18n/languages"'),"UI must obtain human-readable language names");
assert.ok(ui.includes('fetch("/api/i18n/translate"'),"UI should translate every visible interface string");
assert.match(html,/^<!doctype html>\s*<html lang="id" translate="no" class="notranslate"(?:\s+data-ary-ui="glass")?(?:\s+data-ary-update-mode="automatic")?>/,"The public homepage must start in Indonesian and resist browser auto-translation");
assert.ok(html.includes('<meta name="google" content="notranslate">'),"Google Translate must not rewrite the Indonesian homepage automatically");
assert.ok(html.includes("Alat Media Kreatif Online")&&html.includes("Unduh video online, audio MP3")&&!html.includes("Creative Media Tools Online")&&!html.includes("Download video online"),"Homepage metadata must use Indonesian copy consistently");
const home=html.slice(html.indexOf('<section id="home"'),html.indexOf('<section id="toolsArea"'));
assert.ok(home.includes("RUANG MEDIA")&&home.includes("Daftar Putar Media")&&home.includes("Panduan unduh online"),"Homepage visible headings must use consistent Indonesian wording");
assert.ok(home.includes("Unduh Video Online")&&home.includes("Unduh Audio MP3")&&home.includes("Unduh Gambar Online"),"Homepage media guide labels must use Indonesian verbs");
assert.ok(!home.includes("MEDIA WORKSPACE")&&!home.includes(">♫ Playlist</button>")&&!home.includes("Panduan download online"),"Old mixed-language homepage labels must not return");
assert.ok(ui.includes("document.createTreeWalker"),"Text-node walker must cover entire UI");
assert.ok(ui.includes('p.closest("[translate=\'no\'],.notranslate")')&&ui.includes("protectedRegion!==document.documentElement"),"The site root may block browser translation but must not block its own UI language engine.");
assert.ok(ui.includes('const STORAGE_KEY="aryanzz.ui.language.v4"')&&ui.includes('const TRANSLATION_CACHE_KEY="aryanzz.ui.translation-cache.v5"'),"Old broken locale preferences and translation cache must be invalidated.");
assert.ok(ui.includes("new MutationObserver"),"Dynamically inserted content must be translated");
assert.match(readFileSync("public/workspace-navigation.js","utf8"),/aryanzz:panel-opened/);
assert.match(ui,/aryanzz:panel-opened/);
assert.match(ui,/retryVisible\(false\)/);
assert.match(html,/id="aiStudio"/);
assert.ok(!html.includes('id="aiBrain"'),"AI Brain now belongs to the existing AI model and effort settings, not its own menu");
assert.ok(!html.includes('id="languageStudio"'),"Old language tool panel must be removed");
assert.ok(ui.includes('document.documentElement.dir="ltr"; // Keep the site layout'),"RTL never inverts global website layout");
assert.ok(ui.includes("setLeafDirection"),"RTL text is scoped to leaf elements");
assert.ok(ui.includes("precacheSite(lang,backgroundId)"),"Unopened menus translate progressively");
assert.ok(ui.includes("dirtyWhileRunning"),"Text added during translation is reprocessed");
assert.ok(ui.includes("LANGUAGE_CACHE_KEY"),"Previously verified language choices work during provider outages");
assert.ok(ui.includes("const staged=new Map()")&&!ui.includes("paintCached()"),"Translations must be staged before changing visible UI");
assert.ok(ui.includes("if(failed||staged.size!==refs.size)")&&ui.includes('selected="id"')&&ui.includes('localStorage.setItem(STORAGE_KEY,"id")'),"An incomplete translation must restore the whole website to Indonesian instead of leaving mixed languages");
assert.ok(ui.includes("selected===lang)void precacheSite"),"A failed language switch must not start background translation after rollback");
assert.ok(ui.includes("TRANSLATION_CACHE_KEY"),"Translations must be cached across page loads");
assert.ok(ui.includes("const opt=new Option(label,row.code)"),"No raw language-code labels");
assert.ok(ui.includes("whenReady:()=>languageCatalogReady")&&ui.includes("matchCommand:commandLanguage"),"Natural-language commands replace the language selector");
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
  assert.equal(from,"auto");
  const translated=q==="Beranda"?"Home":q==="Pustaka"?"Library":q==="Cari judul"?"Search by title":"Translated: "+q;
  return new Response(JSON.stringify([[[translated,q,null,null,1]],null,"id"]),{
   status:200,headers:{"content-type":"application/json"}
  });
 };
 const catalog=await handleTranslationApi(request("/api/i18n/languages"),{});
 const data=await catalog.json();
 assert.equal(data.ok,true);
 assert.equal(data.provider,"Google Translate · public endpoint (unofficial)");
 assert.equal(data.requiresApiKey,false);
 assert.equal(data.siteDailyQuota,null);
 assert.ok(data.languages.length>=125,"Translation catalog includes 50+ new regional languages");
assert.equal(new Set(data.languages.map(x=>x.code)).size,data.languages.length,"Language codes must be unique");
for(const code of ["ar","ps","sd","ug","ckb","dv"]){
 const lang=data.languages.find(x=>x.code===code);
 assert.equal(lang?.dir,"rtl","RTL text direction is explicitly declared: "+code);
}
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
 let attempts=0;
 globalThis.fetch=async()=>{attempts++;return new Response("limited",{status:429})};
 const failed=await handleTranslationApi(request("/api/i18n/translate","POST",{to:"fr",texts:["Teks baru untuk diterjemahkan"]}),{});
 assert.equal(failed.status,503);
 const error=await failed.json();
 assert.equal(error.ok,false);
 assert.equal(error.retryable,true);
 assert.ok(attempts>=1,"Upstream blocks must not be reported as successful translations");
}finally{globalThis.fetch=originalFetch}
console.log("ARYANZZ Google translation language catalog, full-site UI, cache, failure-handling and security regression passed.");
