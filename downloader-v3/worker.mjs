const cap=20*1024*1024;
const blender="https://download.blender.org/durian/trailer/";
const nasa="https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004100/a004129/";
const mp4="video/mp4";
const source=(id,title,group,credit,license,formats)=>({id,title,group,credit,license,formats});
const sources=[
 source("sintel","Sintel · Trailer resmi","video","Blender Foundation · CC BY 3.0","https://durian.blender.org/sharing/",[
  ["480p",blender+"sintel_trailer-480p.mp4",4372373,"b670602fa00934ca27c4351bb0efe7ea7a07fae57284e44226025eeed7c51254",mp4],
  ["720p",blender+"sintel_trailer-720p.mp4",7608204,"cb0fe73fc0a7d543459996c0cdab730997e6eac1013d3ede18796f777cb7f273",mp4],
  ["1080p",blender+"sintel_trailer-1080p.mp4",14621544,"34bbd52a4b89fdf63c8ace50b268da26653a59508288100cd3c23de276db7931",mp4]]),
 source("earthrise","Earthrise · Pantulan jendela 4K","video","NASA SVS · Ernie Wright · tanpa audio","https://svs.gsfc.nasa.gov/4593/",[
  ["720p",nasa+"refl_720p30.mp4",2536148,"4337f73f07923cfe0196cc60c683a3f8e99d2472e4d32f4c04d93f55fd846d9e",mp4],
  ["1080p",nasa+"refl_1080p30.mp4",4792191,"287feafc73e50bce70572f129e9b00a76a539900e5ad67220e8405e338c0fdb1",mp4],
  ["2160p",nasa+"refl_2160p30.mp4",15903698,"a6f601108a2170fcbc04b62a04566e6ae42536e3b8d78d09776c617e41397adb",mp4]]),
 source("sintel-audio","Sintel · Audio trailer","audio","Blender Foundation · Musik Jan Morgenstern · CC BY 3.0","https://durian.blender.org/sharing/",[
  ["FLAC", "https://media.xiph.org/video/derf/flac/Sintel/sintel_trailer-audio.flac",4692805,"171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6","audio/flac"]])
];
const entries=new Map();
for(const s of sources)for(const [label,url,bytes,digest,mime] of s.formats)entries.set(s.id+"-"+label,{label,url,bytes,digest,mime,name:new URL(url).pathname.split("/").at(-1)});
export const catalog=sources.map(s=>({...s,formats:s.formats.map(([label,url,bytes])=>({id:s.id+"-"+label,label,url,bytes}))}));
const memo=new Map(),inflight=new Map();
const failure=(error,status=400,headers={})=>Response.json({error},{status,headers:{"cache-control":"no-store",...headers}});
async function fetchOriginal(entry){
 const res=await fetch(entry.url,{redirect:"manual",credentials:"omit",signal:AbortSignal.timeout(22000)});
 if(res.status!==200||!res.body||Number(res.headers.get("content-length")||entry.bytes)!==entry.bytes)throw Error("File asli belum dapat diambil.");
 const buf=new Uint8Array(entry.bytes),reader=res.body.getReader();let n=0;
 try{
  for(;;){const r=await reader.read();if(r.done)break;if(n+r.value.length>buf.length)throw Error("Ukuran sumber tidak cocok.");buf.set(r.value,n);n+=r.value.length;}
 }finally{if(n!==buf.length)await reader.cancel().catch(()=>{});reader.releaseLock();}
 const sum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buf))).map(x=>x.toString(16).padStart(2,"0")).join("");
 if(n!==buf.length||sum!==entry.digest)throw Error("Isi file asli belum cocok. Unduhan tidak dikirim.");
 return buf;
}
async function original(id,entry){
 if(memo.has(id))return memo.get(id);
 if(inflight.has(id))return inflight.get(id);
 if(entry.bytes>cap||inflight.size>=2)throw Error("Ada file yang sedang dipersiapkan. Coba lagi.");
 const task=fetchOriginal(entry).then(data=>{while(memo.size>=2)memo.delete(memo.keys().next().value);memo.set(id,data);return data;}).finally(()=>inflight.delete(id));
 inflight.set(id,task);return task;
}
function rangeFor(raw,n){
 if(!raw)return [0,n-1,200];
 const m=/^bytes=(\d*)-(\d*)$/.exec(raw);
 if(!m||(!m[1]&&!m[2]))return null;
 const a=m[1]?Number(m[1]):Math.max(0,n-Number(m[2]));
 const b=m[1]&&m[2]?Math.min(n-1,Number(m[2])):n-1;
 return Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a<=b&&a<n?[a,b,206]:null;
}
export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.pathname==="/api/v3/release"&&request.method==="GET")return Response.json({app:"aryanzz-downloader-v3",commit:/^[a-f0-9]{40}$/.test(env?.V3_RELEASE_SHA||"")?env.V3_RELEASE_SHA:null},{headers:{"cache-control":"no-store"}});
 if(u.pathname==="/api/v3/catalog"&&request.method==="GET")return Response.json(catalog,{headers:{"cache-control":"no-store"}});
 if(!u.pathname.startsWith("/api/"))return env.ASSETS.fetch(request);
 if(u.pathname!=="/api/v3/file")return failure("Rute tidak dikenal.",404);
 if(request.method!=="GET"&&request.method!=="HEAD")return failure("Metode tidak didukung.",405);
 if([...u.searchParams.keys()].some(k=>!["id","view"].includes(k))||u.searchParams.getAll("id").length!==1||u.searchParams.getAll("view").length>1)return failure("Parameter tidak valid.");
 const id=u.searchParams.get("id"),entry=entries.get(id);
 if(!entry)return failure("File belum terdaftar.",404);
 const etag='"sha256-'+entry.digest+'"';
 const ifRange=request.headers.get("if-range");
 const range=rangeFor(!ifRange||ifRange===etag?request.headers.get("range"):null,entry.bytes);
 if(!range)return new Response(null,{status:416,headers:{"content-range":"bytes */"+entry.bytes,"etag":etag}});
 const [start,end,status]=range,view=u.searchParams.get("view")==="1";
 try{
  const all=await original(id,entry);
  const headers={"content-type":entry.mime,"content-length":String(end-start+1),"accept-ranges":"bytes","etag":etag,"cache-control":"private, no-store","x-content-type-options":"nosniff","content-disposition":(view?"inline":"attachment")+'; filename="'+entry.name+'"'};
  if(status===206)headers["content-range"]="bytes "+start+"-"+end+"/"+entry.bytes;
  return new Response(request.method==="HEAD"?null:all.subarray(start,end+1),{status,headers});
 }catch(e){return failure(e.message||"Berkas belum tersedia.",502);}
}};
