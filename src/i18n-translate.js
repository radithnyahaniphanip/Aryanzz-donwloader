/*
 * ARYANZZ translation bridge.
 * Azure Translator is optional. Never return mocked translations or send a
 * subscription key to a browser. Key: AZURE_TRANSLATOR_KEY (Worker Secret);
 * region: AZURE_TRANSLATOR_REGION (Worker Variable/Secret).
 * See https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate
 */
const ROOT="https://api.cognitive.microsofttranslator.com";
let cachedLanguages=null, cachedUntil=0;
const translatedCache=new Map();
const SEND_LIMIT=32;
const TEXT_LIMIT=400;
const TOTAL_LIMIT=8000;
// MyMemory's free public GET endpoint does not need Azure or any API key.
// Free anonymous quota: 5000 characters/day; optional MYMEMORY_CONTACT_EMAIL
// can raise that limit to 50000 characters/day according to provider docs.
// These are conservative candidate language pairs; the provider may reject
// a pair, in which case we show the error rather than fake a translation.
const FREE_LANGUAGES=[
  ["id","Indonesian","Bahasa Indonesia"],["en","English","English"],
  ["ms","Malay","Bahasa Melayu"],["es","Spanish","Español"],
  ["fr","French","Français"],["de","German","Deutsch"],
  ["it","Italian","Italiano"],["pt","Portuguese","Português"],
  ["nl","Dutch","Nederlands"],["ja","Japanese","日本語"],
  ["ko","Korean","한국어"],["zh","Chinese","中文"],
  ["ar","Arabic","العربية"],["hi","Hindi","हिन्दी"],
  ["ru","Russian","Русский"],["tr","Turkish","Türkçe"],
  ["vi","Vietnamese","Tiếng Việt"],["th","Thai","ไทย"],
  ["pl","Polish","Polski"],["uk","Ukrainian","Українська"],
  ["sv","Swedish","Svenska"],["da","Danish","Dansk"],
  ["no","Norwegian","Norsk"],["fi","Finnish","Suomi"],
  ["cs","Czech","Čeština"],["hu","Hungarian","Magyar"],
  ["ro","Romanian","Română"],["el","Greek","Ελληνικά"],
  ["he","Hebrew","עברית"],["fa","Persian","فارسی"],
  ["bn","Bengali","বাংলা"],["ta","Tamil","தமிழ்"],
  ["ur","Urdu","اردو"],["sw","Swahili","Kiswahili"]
].map(([code,name,nativeName])=>({code,name,nativeName,dir:["ar","he","fa","ur"].includes(code)?"rtl":"ltr"}));
const MYMEMORY_URL="https://api.mymemory.translated.net/get";
function freeMode(env){return !configured(env);}
function currentLanguages(env){return freeMode(env)?Promise.resolve(FREE_LANGUAGES):getSupportedLanguages();}
function utf8Bytes(value){return new TextEncoder().encode(value).length;}
function splitText(value,maxBytes=450){
  const result=[];let current="";
  for(const unit of value){
    if(utf8Bytes(current+unit)>maxBytes){if(current)result.push(current);current=unit;}
    else current+=unit;
  }
  if(current)result.push(current);
  return result;
}
async function translateMyMemory(text,to,env){
  const parts=splitText(text);
  let result="";
  for(const part of parts){
    const uri=new URL(MYMEMORY_URL);
    uri.searchParams.set("q",part);
    uri.searchParams.set("langpair","id|"+to);
    const contact=String(env?.MYMEMORY_CONTACT_EMAIL||"").trim();
    if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))uri.searchParams.set("de",contact);
    let response,body;
    try{
      response=await fetch(uri.href,{headers:{"accept":"application/json"},signal:AbortSignal.timeout(7000)});
      body=await response.json();
    }catch{throw Object.assign(new Error("Layanan terjemahan gratis sedang tidak dapat dihubungi."),{status:502});}
    const code=Number(body?.responseStatus ?? response.status);
    const translated=body?.responseData?.translatedText;
    if(!response.ok||code!==200||typeof translated!=="string"||!translated.trim()){
      const quota=code===429||code===403||code===402||/limit|quota|daily|usage|requests/i.test(String(body?.responseDetails||""));
      throw Object.assign(new Error(quota
        ?"Kuota harian terjemahan gratis MyMemory sudah habis atau dibatasi. Coba lagi esok hari."
        :"MyMemory belum dapat menerjemahkan pasangan bahasa ini. Pilih bahasa lain atau gunakan terjemahan browser."),{status:quota?429:502});
    }
    result+=translated;
  }
  return result;
}
function respond(payload,status=200){
  return new Response(JSON.stringify(payload),{status,headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store",
    "x-content-type-options":"nosniff"
  }});
}
function validCode(code){
  return typeof code==="string" && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i.test(code);
}
function configured(env){
  return !!String(env?.AZURE_TRANSLATOR_KEY||"").trim();
}
async function getSupportedLanguages(){
  if(cachedLanguages && Date.now()<cachedUntil)return cachedLanguages;
  const response=await fetch(ROOT+"/languages?api-version=3.0&scope=translation",{
    headers:{"accept":"application/json","accept-language":"en"},
    signal:AbortSignal.timeout(9000)
  });
  if(!response.ok)throw Error("Unable to verify language catalog");
  const payload=await response.json();
  const entries=Object.entries(payload?.translation||{});
  const languages=entries.filter(([code,info])=>validCode(code)&&typeof info?.name==="string")
    .map(([code,info])=>({
      code:code.toLowerCase(),
      name:info.name.slice(0,100),
      nativeName:typeof info.nativeName==="string"?info.nativeName.slice(0,100):info.name.slice(0,100),
      dir:info.dir==="rtl"?"rtl":"ltr"
    }));
  if(!languages.some(x=>x.code==="en")||!languages.some(x=>x.code==="id"))throw Error("Unsupported translation catalog");
  cachedLanguages=languages;
  cachedUntil=Date.now()+6*60*60*1000;
  return languages;
}
async function handleTranslationApi(request,env){
  const path=new URL(request.url).pathname;
  if(path==="/api/i18n/languages"){
    if(request.method!=="GET")return respond({ok:false,error:"Method not allowed"},405);
    try{
      const languages=await currentLanguages(env);
      return respond({ok:true,languages,translationReady:true,
        provider:freeMode(env)?"MyMemory Free API":"Microsoft Azure Translator",
        freeTier:freeMode(env),
        message:freeMode(env)
          ?"Mode gratis MyMemory aktif tanpa API key Azure. Kuota publik terbatas; beberapa pasangan bahasa bisa tidak tersedia."
          :"Azure Translator aktif untuk bahasa yang didukung."});
    }catch{
      return respond({ok:false,error:"Daftar bahasa resmi tidak dapat diambil. Periksa koneksi penerjemah."},503);
    }
  }
  if(path!=="/api/i18n/translate")return respond({ok:false,error:"Not found"},404);
  if(request.method!=="POST")return respond({ok:false,error:"Method not allowed"},405);
free no key  let input;
  try{
    if(Number(request.headers.get("content-length")||0)>16000)return respond({ok:false,error:"Request too large"},413);
    input=await request.json();
  }catch{return respond({ok:false,error:"Invalid JSON"},400);}
  const to=String(input?.to||"").toLowerCase();
  const texts=input?.texts;
  if(!validCode(to)||!Array.isArray(texts)||!texts.length||texts.length>SEND_LIMIT||
    texts.some(x=>typeof x!=="string"||!x.trim()||x.length>TEXT_LIMIT)||
    texts.reduce((n,x)=>n+x.length,0)>TOTAL_LIMIT){
    return respond({ok:false,error:"Permintaan terjemahan tidak valid atau terlalu besar."},400);
  }
  let languages;
  try{languages=await currentLanguages(env);}
  catch{return respond({ok:false,error:"Daftar bahasa belum dapat diverifikasi."},503);}
  if(!languages.some(x=>x.code===to))return respond({ok:false,error:"Bahasa tidak didukung penyedia penerjemahan."},400);
  if(to==="id")return respond({ok:true,translations:texts});
  const providerKey=freeMode(env)?"free":"azure";
  const keys=texts.map(x=>providerKey+"\u0000"+to+"\u0000"+x);
  const missing=[],unknownKeys=[];
  for(let i=0;i<texts.length;i++)if(!translatedCache.has(keys[i])){
    if(!unknownKeys.includes(keys[i])){unknownKeys.push(keys[i]);missing.push(texts[i]);}
  }
  if(missing.length && freeMode(env)){
    if(missing.length>8 || missing.reduce((count,x)=>count+x.length,0)>1900)
      return respond({ok:false,code:"FREE_TRANSLATION_BATCH_LIMIT",
        error:"Mode gratis membatasi 8 teks per permintaan. Muat ulang halaman untuk melanjutkan."},413);
    const results=[];
    try{
      for(const original of missing)results.push(await translateMyMemory(original,to,env));
    }catch(error){
      return respond({ok:false,code:"FREE_TRANSLATION_UNAVAILABLE",
        error:error instanceof Error?error.message:"Penerjemah gratis sementara gagal."},
        Number(error?.status)||502);
    }
    results.forEach((translated,i)=>translatedCache.set(unknownKeys[i],translated));
  }else if(missing.length){
    const endpoint=ROOT+"/translate?api-version=3.0&from=id&to="+encodeURIComponent(to);
    const headers={"content-type":"application/json",
      "Ocp-Apim-Subscription-Key":String(env.AZURE_TRANSLATOR_KEY).trim()};
    if(String(env.AZURE_TRANSLATOR_REGION||"").trim())
      headers["Ocp-Apim-Subscription-Region"]=String(env.AZURE_TRANSLATOR_REGION).trim();
    let response,payload;
    try{
      response=await fetch(endpoint,{
        method:"POST",headers,body:JSON.stringify(missing.map(Text=>({Text}))),
        signal:AbortSignal.timeout(12000)
      });
      payload=await response.json();
    }catch{return respond({ok:false,code:"TRANSLATOR_UNAVAILABLE",error:"Penerjemah tidak dapat dihubungi. Bahasa website tidak diubah."},502);}
    if(!response.ok || !Array.isArray(payload)||payload.length!==missing.length){
      console.warn("[ARYANZZ_I18N] Azure translation error HTTP",response.status);
      return respond({ok:false,code:"TRANSLATOR_UPSTREAM_ERROR",error:"Layanan penerjemah menolak permintaan. Periksa kuota, key, dan region.",providerStatus:response.status},502);
    }
    for(let i=0;i<missing.length;i++){
      const translated=payload[i]?.translations?.find(x=>String(x.to).toLowerCase()===to)?.text;
      if(typeof translated!=="string"||!translated.trim())return respond({ok:false,error:"Penerjemahan tidak lengkap."},502);
      translatedCache.set(unknownKeys[i],translated);
    }
    // Bound memory used by edge isolates, avoiding unlimited cache growth.
    if(translatedCache.size>4500){
      for(const key of translatedCache.keys()){translatedCache.delete(key);if(translatedCache.size<=3000)break;}
    }
  }
  return respond({ok:true,translations:keys.map(key=>translatedCache.get(key))});
}
export { handleTranslationApi };
