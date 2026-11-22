/* Automatic online lookup when relevant; avoids paying for a search on every hello.
 * Search is best effort. A failed AI Gateway search never blocks ordinary chat. */
export function shouldAutoSearch(message,prior=[]){
 const input=String(message||"").trim();
 if(!input||input.length<4)return false;
 const latest=String(prior.find?.(r=>r.role==="user")?.content||"");
 if(/https?:\/\/[^\s]+/i.test(input))return false; // direct website reader handles explicit URLs
 return /\b(terbaru|hari ini|sekarang|minggu ini|bulan ini|tahun ini|berita|update|terkini|harga saat ini|jadwal|cuaca|hasil pertandingan|online|internet|cari di web|cek web|cek sumber|sumber terkini|realtime|real-time|search|news|latest|today|current|recent|browse|look up|google|youtube|spotify|tiktok|instagram|facebook|soundcloud|lagu apa|putar musik|cari lagu|video musik)\b/i.test(input)||
  (/\b(itu|tadi|yang kamu cari|beritanya)\b/i.test(input)&&/\b(berita|sekarang|terbaru|cari di web|cek sumber)\b/i.test(latest));
}
export async function autoLookup(searchFn,env,message,prior=[]){
 if(!shouldAutoSearch(message,prior))return {searched:false,sources:[],reason:null};
 if(typeof env?.AI?.websearch!=="function")return {searched:false,sources:[],reason:"WEB_UNAVAILABLE"};
 try{
  const sources=await searchFn(env,message,prior);
  return {searched:true,sources:Array.isArray(sources)?sources.slice(0,4):[],reason:null};
 }catch(error){
  console.warn("[ARYANZZ_AI] auto_web_unavailable",String(error?.message||"lookup_failed").slice(0,50));
  return {searched:false,sources:[],reason:"WEB_UNAVAILABLE"};
 }
}
