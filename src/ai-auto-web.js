/* Automatic online lookup when relevant; avoids paying for a search on every hello.
 * Search is best effort. A failed AI Gateway search never blocks ordinary chat. */
// Keep the current user request authoritative. Use prior public research
// wording only when a short, dependent follow-up needs a topic.
export const explicitNoWeb=text=>/\b(?:jangan|tanpa|tidak perlu|nggak usah|gak usah|ga usah|ngga usah|gk usah)\s+(?:(?:pakai|gunakan|akses|cari|mencari|buka|melalui|telusuri|menelusuri)\s+)?(?:di\s+)?(?:internet|web|google|online|browsing|github|tautan|link)\b|\b(?:do not|don't|never|no)\s+(?:browse|search the web|search online|use the internet|web search|internet)\b|\bwithout\s+(?:internet|web search|browsing)\b/i.test(String(text||""));
const privateLooking=text=>/https?:\/\/|@|\b(?:password|kata sandi|api.?key|secret|token|otp|nik|nomor rekening|alamat rumah|nomor hp)\b|\b\d{9,}\b/i.test(text);
const dependent=text=>text.length<=160&&(/\b(?:itu|tadi|tersebut|yang sebelumnya|yang satunya|keduanya|them|that one|previous)\b/i.test(text)||/^(?:terus|lalu|kalau|bagaimana dengan|gimana dengan|bandingkan|cek harga|cek lagi|berapa harganya|apakah masih|what about|compare)\b/i.test(text));
const scholarlyCitation=text=>/\b(?:dalil|takhrij|sanad|sahih|shahih|ayat|surah|surat al|hadis|hadits|hadith|alkitab|bible|katekismus|sutta|sloka|kitab suci|kurikulum|capaian pembelajaran|jurnal ilmiah|doi|fatwa)\b/i.test(text)&&/\b(?:apa|mana|berapa|jelaskan|sebutkan|kutip|cek|periksa|verifikasi|cari|sumber|rujukan|referensi|benar|menurut|terbaru|hukum|arti|tafsir|isi|bunyi|nomor|pasal)\b/i.test(text);
const publicTopic=text=>/\b(?:berita|harga|jadwal|cuaca|produk|spesifikasi|kurs|aturan|peraturan|rilis|sumber|cari|search|news|price|latest|update)\b/i.test(text)&&!privateLooking(text)&&!explicitNoWeb(text);
export function contextualSearchQuery(message,prior=[]){
 const input=String(message||"").trim();
 if(!dependent(input)||privateLooking(input)||explicitNoWeb(input))return input.slice(0,400);
 // Stop at the immediately preceding substantive user turn rather than
 // searching unrelated topics across the user's entire history.
 const previous=(Array.isArray(prior)?prior:[]).filter(row=>row?.role==="user").map(row=>String(row.content||"").trim()).find(text=>text.length>=12&&!/^(?:oke|ok|iya|lanjut|terima kasih|makasih)[.! ]*$/i.test(text));
 if(!previous||!publicTopic(previous))return input.slice(0,400);
 return (previous.slice(0,220)+" — "+input).slice(0,400);
}
export function shouldAutoSearch(message,prior=[]){
 const input=String(message||"").trim();
 if(!input||input.length<4||explicitNoWeb(input)||privateLooking(input))return false;
 const latest=String(prior.find?.(r=>r.role==="user")?.content||"");
 if(/https?:\/\/[^\s]+/i.test(input))return false; // direct website reader handles explicit URLs
 return scholarlyCitation(input)||/\b(terbaru|hari ini|sekarang|minggu ini|bulan ini|tahun ini|berita|update|terkini|harga saat ini|jadwal|cuaca|hasil pertandingan|online|internet|cari di web|cek web|cek sumber|sumber terkini|realtime|real-time|search|news|latest|today|current|recent|browse|look up|google|youtube|spotify|tiktok|instagram|facebook|soundcloud|lagu apa|putar musik|cari lagu|video musik)\b/i.test(input)||
  (dependent(input)&&publicTopic(latest)&&/\b(bandingkan|cek|harga|berapa|masih|terbaru|jadwal|sumber|compare|price)\b/i.test(input));
}
export async function autoLookup(searchFn,env,message,prior=[]){
 if(!shouldAutoSearch(message,prior))return {searched:false,sources:[],reason:null};
 if(typeof env?.AI?.websearch!=="function")return {searched:false,sources:[],reason:"WEB_UNAVAILABLE"};
 try{
  const query=contextualSearchQuery(message,prior);
  const sources=await searchFn(env,query,[]);
  return {searched:true,sources:Array.isArray(sources)?sources.slice(0,4):[],reason:null};
 }catch(error){
  console.warn("[ARYANZZ_AI] auto_web_unavailable",String(error?.message||"lookup_failed").slice(0,50));
  return {searched:false,sources:[],reason:"WEB_UNAVAILABLE"};
 }
}

// Explicit, synchronous research only. No scheduled task, memory or private
// file contents are passed to the search provider.
export function researchQueries(message,effort){
 const text=String(message||"").trim();
 if(!text||text.length>400||privateLooking(text)||explicitNoWeb(text))return [];
 if(!/^(?:(?:tolong|coba|please)\s+)?(?:deep research|riset mendalam|penelitian mendalam|research in depth)\b/i.test(text))return [];
 const topic=text.replace(/^(?:(?:tolong|coba|please)\s+)?(?:deep research|riset mendalam|penelitian mendalam|research in depth)(?:\s+(?:tentang|mengenai|on|about))?\s*[:\-]?\s*/i,"").trim();
 if(topic.length<4)return [];
 const queries=[topic];
 if(["high","extreme","hard-extreme","ultra-extreme","astra-max"].includes(effort?.id))queries.push(topic.slice(0,320)+" bukti sumber primer studi data");
 if(["ultra-extreme","astra-max"].includes(effort?.id))queries.push(topic.slice(0,320)+" keterbatasan kritik bukti alternatif");
 return queries;
}
export async function researchLookup(searchFn,env,message,effort,prior=[]){
 const queries=researchQueries(message,effort);
 if(!queries.length)return autoLookup(searchFn,env,message,prior);
 if(typeof env?.AI?.websearch!=="function")return {searched:false,sources:[],reason:"WEB_UNAVAILABLE",research:{requested:queries.length,completed:0}};
 const outcomes=await Promise.allSettled(queries.map(q=>searchFn(env,q,[])));
 const sources=[],seen=new Set();
 for(const outcome of outcomes){
  if(outcome.status!=="fulfilled"||!Array.isArray(outcome.value))continue;
  for(const item of outcome.value){
   try{const url=new URL(item.url);if(!["https:","http:"].includes(url.protocol)||url.username||url.password)continue;url.hash="";
    if(seen.has(url.href))continue;seen.add(url.href);sources.push({...item,url:url.href});
   }catch{}
  }
 }
 const completed=outcomes.filter(x=>x.status==="fulfilled").length;
 return {searched:completed>0,sources:sources.slice(0,8),reason:completed?null:"WEB_UNAVAILABLE",research:{requested:queries.length,completed}};
}
