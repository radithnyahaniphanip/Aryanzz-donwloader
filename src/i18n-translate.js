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
      const languages=await getSupportedLanguages();
      return respond({ok:true,languages,translationReady:configured(env),
        provider:"Microsoft Azure Translator",
        message:configured(env)
          ?"Penerjemahan server tersedia untuk bahasa yang didukung."
          :"Pilihan bahasa telah divalidasi, tetapi penerjemah seluruh website belum aktif. Pemilik perlu memasang AZURE_TRANSLATOR_KEY pada Cloudflare Worker."});
    }catch{
      return respond({ok:false,error:"Daftar bahasa resmi tidak dapat diambil. Periksa koneksi penerjemah."},503);
    }
  }
  if(path!=="/api/i18n/translate")return respond({ok:false,error:"Not found"},404);
  if(request.method!=="POST")return respond({ok:false,error:"Method not allowed"},405);
  if(!configured(env))return respond({
    ok:false,code:"TRANSLATOR_NOT_CONFIGURED",
    error:"Penerjemah 120 bahasa belum diaktifkan. Tambahkan AZURE_TRANSLATOR_KEY sebagai Secret Cloudflare Worker."
  },503);
  let input;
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
  try{languages=await getSupportedLanguages();}
  catch{return respond({ok:false,error:"Daftar bahasa belum dapat diverifikasi."},503);}
  if(!languages.some(x=>x.code===to))return respond({ok:false,error:"Bahasa tidak didukung penyedia penerjemahan."},400);
  if(to==="id")return respond({ok:true,translations:texts});
  const keys=texts.map(x=>to+"\u0000"+x);
  const missing=[],unknownKeys=[];
  for(let i=0;i<texts.length;i++)if(!translatedCache.has(keys[i])){
    if(!unknownKeys.includes(keys[i])){unknownKeys.push(keys[i]);missing.push(texts[i]);}
  }
  if(missing.length){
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
