/*
 * ARYANZZ Music Finder: verified, keyless metadata/lyric candidate lookup.
 * LRCLIB's /api/search searches track metadata (title/artist/album), NOT
 * arbitrary full song lyrics. Never label a metadata match as identified.
 * Clients can switch to title/artist mode after lyrics-based search fails.
 */
const normalize=value=>String(value||"").toLowerCase().normalize("NFKD")
 .replace(/[\u0300-\u036f]/g,"").replace(/\[[^\]]*\]/g," ")
 .replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
const tokenize=value=>normalize(value).split(" ").filter(Boolean);
function lyricScore(input,track){
 const tokens=tokenize(input),lyrics=normalize(track.plainLyrics||track.syncedLyrics||"");
 if(tokens.length<5||!lyrics)return 0;
 // Only a verified consecutive lyric phrase qualifies for lyric confidence.
 for(let count=Math.min(tokens.length,12);count>=5;count--){
  for(let i=0;i+count<=tokens.length;i++){
   if(lyrics.includes(tokens.slice(i,i+count).join(" ")))return count>=9?90:count>=7?82:count>=6?72:62;
  }
 }
 return 0;
}
function titleScore(input,track){
 const phrase=normalize(input),title=normalize(track.trackName),artist=normalize(track.artistName);
 const combined=title+" "+artist;
 if(!phrase||!title||!artist)return 0;
 if(title===phrase)return 100;
 if(combined===phrase||combined.includes(phrase))return 96;
 if(title.includes(phrase)&&phrase.length>3)return 85;
 const query=tokenize(phrase).filter(x=>x.length>2);
 if(!query.length)return 0;
 const titleWords=new Set(tokenize(combined));
 const matches=query.filter(x=>titleWords.has(x)).length;
 return matches/query.length>=.75?Math.round(matches/query.length*70):0;
}
export function rankLyricCandidates(input,records,{mode="lyrics"}={}){
 if(!Array.isArray(records))return [];
 const seen=new Set();
 return records.slice(0,40).map(row=>{
  const title=String(row?.trackName||"").trim().slice(0,130);
  const artist=String(row?.artistName||"").trim().slice(0,130);
  if(!title||!artist)return null;
  const score=mode==="title"?titleScore(input,row):lyricScore(input,row);
  if(score<60)return null; // no unverified zero-score fake matches
  return {title,artist,album:String(row.albumName||"").slice(0,130),score,
   confidence:mode==="title"?"Judul/artis terkait":"Kemiripan lirik · belum verifikasi audio",
   instrumental:!!row.instrumental,provider:"LRCLIB"};
 }).filter(Boolean).sort((a,b)=>b.score-a.score).filter(row=>{
  const key=normalize(row.title)+"|"+normalize(row.artist);
  if(seen.has(key))return false;seen.add(key);return true;
 }).slice(0,4);
}
function respond(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:{
  "content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"
 }});
}
const cache=new Map();
export async function handleLyricSearch(request,{fetcher=fetch}={}){
 if(request.method!=="POST")return respond({ok:false,error:"Gunakan POST."},405);
 if(Number(request.headers.get("content-length")||0)>2000)return respond({ok:false,error:"Masukan terlalu panjang."},413);
 let body;
 try{body=await request.json()}catch{return respond({ok:false,error:"JSON tidak valid."},400)}
 const text=String(body?.text||"").trim(),tokens=tokenize(text);
 const mode=body?.mode==="title"?"title":"lyrics";
 if(text.length<4||text.length>280||(mode==="lyrics"&&tokens.length<3))
  return respond({ok:false,error:mode==="lyrics"?"Masukkan setidaknya tiga kata lirik.":"Masukkan judul atau nama artis (maksimal 280 karakter)."},400);
 const key=mode+"\u0000"+normalize(text).slice(0,160);
 const hit=cache.get(key);
 if(hit&&Date.now()-hit.when<10*60*1000)return respond({ok:true,...hit.result,fromCache:true});
 const url=new URL("https://lrclib.net/api/search");
 url.searchParams.set("q",(mode==="title"?tokens.slice(0,8):tokens.slice(0,5)).join(" "));
 let records;
 try{
  const result=await fetcher(url.href,{
   headers:{accept:"application/json","Lrclib-Client":"ARYANZZ-MusicFinder/3.1 (no audio upload)"},
   signal:AbortSignal.timeout(12000)
  });
  if(!result.ok)return respond({ok:false,error:result.status===429
   ?"Katalog sedang membatasi permintaan. Coba lagi nanti."
   :"Katalog pencarian lagu sedang tidak tersedia.",retryable:true},result.status===429?429:502);
  const raw=await result.text();
  if(raw.length>1200000)throw Error("Oversized response");
  records=JSON.parse(raw);
 }catch{
  return respond({ok:false,error:"Tidak dapat terhubung ke katalog lagu saat ini.",retryable:true},503);
 }
 const matches=rankLyricCandidates(text,records,{mode});
 const message=mode==="title"
  ?matches.length?"Judul atau artis terkait ditemukan dalam katalog. Pilih versi yang benar."
    :"Belum ada judul/artis yang sesuai di katalog. Periksa ejaan atau coba tautan pencarian."
  :matches.length?"Ditemukan kemungkinan dari teks lirik, bukan verifikasi audio. Dengarkan video dan pastikan lagu yang sama."
    :"Belum ditemukan lewat katalog. Indeks LRCLIB menelusuri judul/artis/album, bukan seluruh lirik; coba cari judul atau gunakan tautan pencarian lirik di Google.";
 const result={matches,source:"LRCLIB",mode,message};
 cache.set(key,{result,when:Date.now()});
 if(cache.size>100)cache.delete(cache.keys().next().value);
 return respond({ok:true,...result});
}
