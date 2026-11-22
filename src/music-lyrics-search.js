// Public lyric catalogue; never uploads the user's video/audio.
const normalized=value=>String(value||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/^\s*\[[^\]]+\]\s*/gm,"").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
function scoreCandidate(input,row){
 const query=normalized(input).split(" ").filter(Boolean);
 const source=normalized(row.plainLyrics||row.syncedLyrics||"");
 const meta=normalized((row.trackName||"")+" "+(row.artistName||""));
 let score=0;
 const meaningful=query.filter(x=>x.length>2);
 if(meaningful.length)score=Math.round(meaningful.filter(x=>meta.split(" ").includes(x)).length/meaningful.length*25);
 if(source){
  outer:for(let size=Math.min(query.length,8);size>=3;size--)
   for(let start=0;start+size<=query.length;start++)
    if(source.includes(query.slice(start,start+size).join(" "))){
     score+=size>=6?82:size>=4?68:50;break outer;
    }
 }
 return Math.min(100,score);
}
export function rankLyricCandidates(input,records){
 if(!Array.isArray(records))return [];
 const seen=new Set();
 return records.slice(0,30).map(row=>{
  const title=String(row?.trackName||"").trim().slice(0,130);
  const artist=String(row?.artistName||"").trim().slice(0,130);
  if(!title||!artist)return null;
  const score=scoreCandidate(input,row);
  return {title,artist,album:String(row.albumName||"").slice(0,130),score,
   confidence:score>=65?"Lirik cocok":score>=30?"Kandidat terkait":"Belum terverifikasi",
   instrumental:!!row.instrumental,provider:"LRCLIB"};
 }).filter(Boolean).sort((a,b)=>b.score-a.score).filter(x=>{
  const k=(x.title+"|"+x.artist).toLowerCase();
  if(seen.has(k))return false;seen.add(k);return true;
 }).slice(0,7);
}
function response(payload,status=200){
 return new Response(JSON.stringify(payload),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
}
const mem=new Map();
export async function handleLyricSearch(request,{fetcher=fetch}={}){
 if(request.method!=="POST")return response({ok:false,error:"Gunakan POST."},405);
 if(Number(request.headers.get("content-length")||0)>1800)return response({ok:false,error:"Lirik terlalu panjang."},413);
 let body;
 try{body=await request.json()}catch{return response({ok:false,error:"JSON tidak valid."},400)}
 const text=String(body?.text||"").trim(),terms=normalized(text).split(" ").filter(Boolean);
 if(text.length<12||text.length>280||terms.length<3)return response({ok:false,error:"Masukkan minimal 3 kata lirik (maks. 280 karakter)."},400);
 const key=normalized(text).slice(0,160),cached=mem.get(key);
 if(cached&&Date.now()-cached.when<900000)return response({ok:true,...cached.result,fromCache:true});
 const url=new URL("https://lrclib.net/api/search");url.searchParams.set("q",terms.slice(0,6).join(" "));
 let items;
 try{
  const res=await fetcher(url.href,{headers:{accept:"application/json","Lrclib-Client":"ARYANZZ-MusicFinder/2.0"},signal:AbortSignal.timeout(12000)});
  if(!res.ok)return response({ok:false,error:res.status===429?"Katalog membatasi akses. Coba lagi nanti.":"Katalog lirik sedang tidak tersedia.",retryable:true},res.status===429?429:502);
  const raw=await res.text();
  if(raw.length>1300000)throw Error("Oversized result");
  items=JSON.parse(raw);
 }catch{return response({ok:false,error:"Pencarian lirik tidak dapat dijangkau saat ini.",retryable:true},503)}
 const matches=rankLyricCandidates(text,items);
 const result={matches,source:"LRCLIB",message:matches.length
  ?"Kandidat dari katalog terbuka; cocokkan judul dan versi secara manual."
  :"Belum ditemukan di katalog. Coba bagian lirik lain atau tautan pencarian eksternal."};
 mem.set(key,{result,when:Date.now()});
 if(mem.size>100)mem.delete(mem.keys().next().value);
 return response({ok:true,...result});
}