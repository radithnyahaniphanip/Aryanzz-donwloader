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
 ["zu","Zulu","isiZulu"],
 ["as","Assamese","অসমীয়া"],
 ["bho","Bhojpuri","भोजपुरी"],
 ["ceb","Cebuano","Cebuano"],
 ["ny","Chichewa","Chichewa"],
 ["co","Corsican","Corsu"],
 ["dv","Dhivehi","ދިވެހި"],
 ["doi","Dogri","डोगरी"],
 ["eo","Esperanto","Esperanto"],
 ["fy","Frisian","Frysk"],
 ["gn","Guarani","Avañe'ẽ"],
 ["ht","Haitian Creole","Kreyòl ayisyen"],
 ["ha","Hausa","Hausa"],
 ["haw","Hawaiian","ʻŌlelo Hawaiʻi"],
 ["hmn","Hmong","Hmoob"],
 ["ig","Igbo","Igbo"],
 ["ilo","Ilocano","Ilokano"],
 ["rw","Kinyarwanda","Ikinyarwanda"],
 ["ku","Kurdish (Kurmanji)","Kurmancî"],
 ["ckb","Kurdish (Sorani)","سۆرانی"],
 ["la","Latin","Latina"],
 ["lg","Luganda","Luganda"],
 ["mai","Maithili","मैथिली"],
 ["mg","Malagasy","Malagasy"],
 ["mi","Maori","Te Reo Māori"],
 ["mni-mtei","Meiteilon (Manipuri)","ꯃꯩꯇꯩꯂꯣꯟ"],
 ["or","Odia","ଓଡ଼ିଆ"],
 ["om","Oromo","Afaan Oromoo"],
 ["ps","Pashto","پښتو"],
 ["qu","Quechua","Runasimi"],
 ["sa","Sanskrit","संस्कृतम्"],
 ["gd","Scots Gaelic","Gàidhlig"],
 ["nso","Sepedi","Sepedi"],
 ["st","Sesotho","Sesotho"],
 ["sn","Shona","chiShona"],
 ["sd","Sindhi","سنڌي"],
 ["so","Somali","Soomaali"],
 ["sm","Samoan","Gagana Sāmoa"],
 ["tg","Tajik","Тоҷикӣ"],
 ["tt","Tatar","Татарча"],
 ["ti","Tigrinya","ትግርኛ"],
 ["ts","Tsonga","itsonga"],
 ["tk","Turkmen","Türkmençe"],
 ["ug","Uyghur","ئۇيغۇرچە"],
 ["yi","Yiddish","ייִדיש"],
 ["yo","Yoruba","Yorùbá"],
 ["xh","Xhosa","isiXhosa"],
 ["lus","Mizo","Mizo ṭawng"],
 ["twi","Twi","Twi"],
 ["wo","Wolof","Wolof"],
 ["ee","Ewe","Eʋegbe"]
];
const LANGUAGES=CATALOG.map(([code,name,nativeName])=>({
 code:code.toLowerCase(),name,nativeName,
 dir:["ar","he","fa","ur","ckb","dv","ps","sd","ug","yi"].includes(code)?"rtl":"ltr"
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
  url.searchParams.set("sl","auto"); // Website labels can originally be Indonesian or English.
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
async function translateText(original,to){
 if(to==="id")return original;
 const key=to+"\u0000"+original;
 if(cache.has(key))return cache.get(key);
 // Cloudflare Cache API reuses public UI phrase translations between sessions,
 // avoiding duplicate provider requests when different visitors open a menu.
 const cacheKey="https://aryanzz-local-cache.invalid/i18n/"+encodeURIComponent(to)+"/"+encodeURIComponent(original);
 const shared=(typeof caches!=="undefined"&&caches.default)||null;
 if(shared){
  try{
   const stored=await shared.match(cacheKey);
   if(stored?.ok){
    const result=await stored.text();
    if(result){cache.set(key,result);return result}
   }
  }catch{}
 }
 const translated=await fetchGoogleTranslation(original,to);
 cache.set(key,translated);
 if(shared){
  try{
   await shared.put(cacheKey,new Response(translated,{headers:{"cache-control":"public,max-age=2592000","content-type":"text/plain; charset=utf-8"}}));
  }catch{}
 }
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
   provider:"Google Translate · public endpoint (unofficial)",
   freeTier:true,requiresApiKey:false,siteDailyQuota:null,
   message:"Tanpa MyMemory, Azure, biaya langganan, atau kuota harian buatan ARYANZZ. Layanan publik Google dapat sewaktu-waktu membatasi koneksi."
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
  await Promise.all(Array.from({length:Math.min(2,entries.length)},async()=>{
   while(cursor<entries.length){
    const index=cursor++;
    pending[index]=await translateText(entries[index][0],to);
   }
  }));
  entries.forEach(([value,indexes],index)=>{
   for(const position of indexes)translated[position]=pending[index];
  });
  return respond({ok:true,translations:translated,provider:"Google public translation"});
 }catch(error){
  return respond({ok:false,code:"FREE_GOOGLE_TRANSLATION_UNAVAILABLE",
   error:String(error?.message||"Penerjemah gratis gagal."),
   retryable:true},error?.status||502);
 }
}
export {handleTranslationApi};
