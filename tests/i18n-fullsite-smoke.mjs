import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleTranslationApi } from "../src/i18n-translate.js";
const source=readFileSync(new URL("../public/studio-avatar-language.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const worker=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
new Function(source);
assert.ok(!source.includes('const codes="id en ms es'),"Delete raw / fake code catalog");
assert.ok(source.includes('fetch("/api/i18n/languages"'),"Visible languages must be provider-verified");
assert.ok(source.includes('fetch("/api/i18n/translate"'),"Full-page UI must use real translation requests");
assert.ok(source.includes("document.createTreeWalker"),"Dynamic UI text must be collected across panels");
assert.ok(source.includes("new MutationObserver"),"New UI strings must be translated after view changes");
assert.ok(source.includes("document.documentElement.dir="),"RTL languages supported");
assert.ok(html.includes('id="aryLanguageSelect" class="field" size="1"'),"Mobile selector should not show raw code list");
assert.ok(worker.includes('if(url.pathname.startsWith("/api/i18n/"))return handleTranslationApi(request,env);'));
assert.ok(!source.includes("const display={...baseline,...(d||{})}"),"Old partial-only label translation must be removed");

const originalFetch=globalThis.fetch;
const observed=[];
try{
  globalThis.fetch=async(url,init={})=>{
    const path=new URL(url).pathname;
    if(path==="/languages"){
      observed.push("languages");
      return new Response(JSON.stringify({translation:{
        id:{name:"Indonesian",nativeName:"Bahasa Indonesia",dir:"ltr"},
        en:{name:"English",nativeName:"English",dir:"ltr"},
        ms:{name:"Malay",nativeName:"Bahasa Melayu",dir:"ltr"},
        ar:{name:"Arabic",nativeName:"العربية",dir:"rtl"}
      }}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(path==="/translate"){
      assert.equal(init.headers["Ocp-Apim-Subscription-Key"],"fake-value-for-testing");
      assert.equal(init.headers["Ocp-Apim-Subscription-Region"],"southeastasia");
      assert.match(url,/to=en/);
      assert.match(url,/from=id/);
      const body=JSON.parse(init.body);
      observed.push("translate");
      return new Response(JSON.stringify(body.map(x=>({
        translations:[{text:x.Text==="Beranda"?"Home":"Library",to:"en"}]
      }))),{status:200,headers:{"content-type":"application/json"}});
    }
    throw Error("unexpected endpoint "+url);
  };
  const make=(path,method="GET",body=null)=>new Request("https://aryanzz.example"+path,{
    method,headers:body?{"content-type":"application/json"}:{},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const catalog=await handleTranslationApi(make("/api/i18n/languages"),{});
  const info=await catalog.json();
  assert.equal(info.ok,true);
  assert.equal(info.translationReady,false,"Must not claim configured if key missing");
  assert.deepEqual(info.languages.map(x=>x.nativeName),["Bahasa Indonesia","English","Bahasa Melayu","العربية"]);
  const blocked=await handleTranslationApi(make("/api/i18n/translate","POST",{to:"en",texts:["Beranda"]}),{});
  assert.equal(blocked.status,503);
  assert.equal((await blocked.json()).code,"TRANSLATOR_NOT_CONFIGURED");
  const env={AZURE_TRANSLATOR_KEY:"fake-value-for-testing",AZURE_TRANSLATOR_REGION:"southeastasia"};
  const translated=await handleTranslationApi(make("/api/i18n/translate","POST",{to:"en",texts:["Beranda","Pustaka"]}),env);
  assert.equal(translated.status,200);
  const result=await translated.json();
  assert.deepEqual(result.translations,["Home","Library"]);
  assert.ok(!JSON.stringify(result).includes(env.AZURE_TRANSLATOR_KEY),"Never leak secret");
  const second=await handleTranslationApi(make("/api/i18n/translate","POST",{to:"en",texts:["Beranda"]}),env);
  assert.equal((await second.json()).translations[0],"Home");
  assert.equal(observed.filter(x=>x==="translate").length,1,"Server cache avoids duplicate cost");
  const unknown=await handleTranslationApi(make("/api/i18n/translate","POST",{to:"xx",texts:["Beranda"]}),env);
  assert.equal(unknown.status,400,"Cannot invent unsupported language");
  const excessive=await handleTranslationApi(make("/api/i18n/translate","POST",{to:"en",texts:["A".repeat(700)]}),env);
  assert.equal(excessive.status,400,"Bound input for spend security");
}finally{globalThis.fetch=originalFetch;}
console.log("ARYANZZ verified-language translator backend, frontend wiring, no fake codes, no secrets, and cache tests passed.");
