/*
 * ARYANZZ free language bridge (November 2026).
 * No MyMemory, Azure key, paid translation subscription, or site-enforced
 * daily character budget. This uses Google's publicly reachable translation
 * website endpoint, which is NOT an official unlimited-use Google API.
 * Google may impose abuse limits, require changes, or withdraw access.
 * Fail visibly instead of returning fake translations.
 */
const CATALOG=[
 ["id","Indonesian","Bahasa Indonesia"],["en","English","English"],
 ["ms","Malay","Bahasa Melayu"],["jv","Javanese","Basa Jawa"],
 ["su","Sundanese","Basa Sunda"],["es","Spanish","Español"],
 ["fr","French","Français"],["de","German","Deutsch"],
 ["it","Italian","Italiano"],["pt","Portuguese","Português"],
 ["nl","Dutch","Nederlands"],["ja","Japanese","日本語"],
 ["ko","Korean","한국어"],["zh-CN","Chinese (Simplified)","简体中文"],
 ["zh-TW","Chinese (Traditional)","繁體中文"],["ar","Arabic","العربية"],
 ["hi","Hindi","हिन्दी"],["ru","Russian","Русский"],
 ["tr","Turkish","Türkçe"],["vi","Vietnamese","Tiếng Việt"],
 ["th","Thai","ไทย"],["pl","Polish","Polski"],
 ["uk","Ukrainian","Українська"],["sv","Swedish","Svenska"],
 ["da","Danish","Dansk"],["no","Norwegian","Norsk"],
 ["fi","Finnish","Suomi"],["cs","Czech","Čeština"],
 ["hu","Hungarian","Magyar"],["ro","Romanian","Română"],
 ["el","Greek","Ελληνικά"],["he","Hebrew","עברית"],
 ["fa","Persian","فارسی"],["bn","Bengali","বাংলা"],
 ["ta","Tamil","தமிழ்"],["ur","Urdu","اردو"],
 ["sw","Swahili","Kiswahili"],["fil","Filipino","Filipino"],
 ["tl","Tagalog","Tagalog"],["my","Myanmar (Burmese)","မြန်မာ"],
 ["km","Khmer","ភាសាខ្មែរ"],["lo","Lao","ລາວ"],
 ["ne","Nepali","नेपाली"],["si","Sinhala","සිංහල"],
 ["gu","Gujarati","ગુજરાતી"],["kn","Kannada","ಕನ್ನಡ"],
 ["ml","Malayalam","മലയാളം"],["mr","Marathi","मराठी"],
 ["pa","Punjabi","ਪੰਜਾਬੀ"],["te","Telugu","తెలుగు"],
 ["af","Afrikaans","Afrikaans"],["sq","Albanian","Shqip"],
 ["am","Amharic","አማርኛ"],["az","Azerbaijani","Azərbaycan"],
 ["be","Belarusian","Беларуская"],["bg","Bulgarian","Български"],
 ["bs","Bosnian","Bosanski"],["ca","Catalan","Català"],
 ["cy","Welsh","Cymraeg"],["et","Estonian","Eesti"],
 ["eu","Basque","Euskara"],["ga","Irish","Gaeilge"],
 ["gl","Galician","Galego"],["hr","Croatian","Hrvatski"],
 ["hy","Armenian","Հայերեն"],["is","Icelandic","Íslenska"],
 ["ka","Georgian","ქართული"],["kk","Kazakh","Қазақша"],
 ["ky","Kyrgyz","Кыргызча"],["lt","Lithuanian","Lietuvių"],
 ["lv","Latvian","Latviešu"],["mk","Macedonian","Македонски"],
 ["mn","Mongolian","Монгол"],["mt","Maltese","Malti"],
 ["sk","Slovak","Slovenčina"],["sl","Slovenian","Slovenščina"],
 ["sr","Serbian","Српски"],["uz","Uzbek","Oʻzbekcha"],
 ["zu","Zulu","isiZulu"]
];
const LANGUAGES=CATALOG.map(([code,name,nativeName])=>({
 code:code.toLowerCase(),name,nativeName,
 dir:["ar","he","fa","ur"].includes(code)?"rtl":"ltr"
}));
const SUPPORTED=new Set(LANGUAGES.map(item=>item.code));
const cache=new Map();
const MAX_TEXTS=24,MAX_TEXT=400,MAX_TOTAL=6500;
function respond(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:{
  "content-type":"application/json; charset=utf-8",
  "cache-control":"no-store",
  "x-content-type-options":"nosniff"
 }});
}
function normalizedCode(value){
 const code=String(value||"").trim().toLowerCase();
 return /^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(code)?code:"";
}
function parseGooglePayload(body){
 const segments=Array.isArray(body)&&Array.isArray(body[0])?body[0]:null;
 if(!segments)return "";
 return segments.map(segment=>Array.isArray(segment)?String(segment[0]||""):"").join("").trim();
}
async function fetchGoogleTranslation(source,to){
 const endpoints=[
  "https://translate.googleapis.com/translate_a/single",
  "https://translate.google.com/translate_a/single"
 ];
 let lastStatus=502;
 for(const base of endpoints){
  const url=new URL(base);
  url.searchParams.set("client","gtx");
  url.searchParams.set("sl","id");
  url.searchParams.set("tl",to);
  url.searchParams.set("dt","t");
  url.searchParams.set("q",source);
  try{
   const response=await fetch(url.href,{
    headers:{"accept":"application/json","accept-language":"id,en;q=0.8"},
    cache:"no-store",signal:AbortSignal.timeout(8000)
   });
   lastStatus=response.status;
   if(!response.ok)continue;
   const translated=parseGooglePayload(await response.json());
   if(translated)return translated;
  }catch{}
 }
 const error=new Error(lastStatus===429
  ?"Layanan penerjemah Google sedang membatasi permintaan. Terjemahan lama tetap tersimpan, coba ulang nanti."
  :"Layanan terjemahan gratis sedang tidak tersedia. Tidak ada teks yang diganti dengan terjemahan palsu.");
 error.status=lastStatus===429?503:502;
 throw error;
}
// MyMemory's public API has a documented anonymous quota (currently about
// 5,000 characters/day) and a 500-byte request limit. It is a fallback,
// never advertised as an unlimited or official Google translation service.
let fallbackWindow=0,fallbackRequests=0;
async function fetchMyMemoryTranslation(source,to){
 if(new TextEncoder().encode(source).length>470)throw new Error("Teks melebihi batas MyMemory.");
 const now=Date.now();
 if(now-fallbackWindow>60000){fallbackWindow=now;fallbackRequests=0}
 if(++fallbackRequests>18)throw new Error("Batas frekuensi penerjemah cadangan tercapai.");
 const endpoint=new URL("https://api.mymemory.translated.net/get");
 endpoint.searchParams.set("q",source);
 endpoint.searchParams.set("langpair","id|"+to);
 const response=await fetch(endpoint.href,{headers:{accept:"application/json"},
  cache:"no-store",signal:AbortSignal.timeout(7000)});
 if(!response.ok)throw new Error("MyMemory HTTP "+response.status);
 const result=await response.json();
 const output=String(result?.responseData?.translatedText||"").trim();
 if(result?.quotaFinished===true||Number(result?.responseStatus)!==200||
   !output||/QUERY LENGTH LIMIT|MYMEMORY WARNING|INVALID LANGUAGE|DAILY LIMIT/i.test(output))
   throw new Error("Penyedia cadangan sedang membatasi kuota atau tidak mendukung bahasa ini.");
 return output;
}
async function translateText(original,to){
 if(to==="id")return original;
 const key=to+"\u0000"+original;
 if(cache.has(key))return cache.get(key);
 // Keeping requests small makes responses fast and avoids URL-length failures.
 let translated;
 try{translated=await fetchGoogleTranslation(original,to)}
 catch(primaryError){
  try{translated=await fetchMyMemoryTranslation(original,to)}
  catch(secondaryError){
   const error=new Error("Google membatasi akses dan cadangan MyMemory juga tidak tersedia atau sudah melewati kuotanya. Terjemahan tersimpan tetap dapat digunakan.");
   error.status=503;throw error;
  }
 }
 cache.set(key,translated);
 if(cache.size>6000){
  for(const oldKey of cache.keys()){cache.delete(oldKey);if(cache.size<=4000)break}
 }
 return translated;
}
async function handleTranslationApi(request){
 const path=new URL(request.url).pathname;
 if(path==="/api/i18n/languages"){
  if(request.method!=="GET")return respond({ok:false,error:"Method not allowed"},405);
  return respond({
   ok:true,languages:LANGUAGES,translationReady:true,
   provider:"Google public (unofficial) + MyMemory limited fallback",
   freeTier:true,requiresApiKey:false,siteDailyQuota:"MyMemory anonymous: sekitar 5.000 karakter/hari",
   message:"Google publik digunakan lebih dulu. Saat gagal, ARYANZZ mencoba MyMemory gratis yang mempunyai batas sekitar 5.000 karakter per hari. Terjemahan yang pernah berhasil disimpan di cache."
  });
 }
 if(path!=="/api/i18n/translate")return respond({ok:false,error:"Not found"},404);
 if(request.method!=="POST")return respond({ok:false,error:"Method not allowed"},405);
 if(Number(request.headers.get("content-length")||0)>14000)
  return respond({ok:false,error:"Permintaan terlalu besar."},413);
 let input;
 try{input=await request.json()}catch{return respond({ok:false,error:"Body JSON tidak valid."},400)}
 const to=normalizedCode(input?.to),texts=input?.texts;
 if(!SUPPORTED.has(to)||!Array.isArray(texts)||!texts.length||texts.length>MAX_TEXTS||
    texts.some(item=>typeof item!=="string"||!item.trim()||item.length>MAX_TEXT)||
    texts.reduce((size,item)=>size+item.length,0)>MAX_TOTAL)
  return respond({ok:false,error:"Bahasa atau isi terjemahan tidak valid."},400);
 try{
  // Keep bounded concurrency to avoid exhausting Worker subrequests and upstream.
  const translated=new Array(texts.length),unique=new Map();
  texts.forEach((value,index)=>{
   if(!unique.has(value))unique.set(value,[]);
   unique.get(value).push(index);
  });
  const entries=[...unique],pending=new Array(entries.length);
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(3,entries.length)},async()=>{
   while(cursor<entries.length){
    const index=cursor++;
    pending[index]=await translateText(entries[index][0],to);
   }
  }));
  entries.forEach(([value,indexes],index)=>{
   for(const position of indexes)translated[position]=pending[index];
  });
  return respond({ok:true,translations:translated,provider:"Google public / MyMemory fallback (cache supported)"});
 }catch(error){
  return respond({ok:false,code:"FREE_TRANSLATION_PROVIDERS_UNAVAILABLE",
   error:String(error?.message||"Penerjemah gratis gagal."),
   retryable:true},error?.status||502);
 }
}
export {handleTranslationApi};
