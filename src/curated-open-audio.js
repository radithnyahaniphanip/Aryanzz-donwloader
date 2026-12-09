// A single disclosed CC BY original. Xiph's official test media listing links
// this exact asset. No URL supplied by a client is ever passed to fetch.
const ID="sintel-trailer-audio";
const TITLE="Sintel — Official Trailer Audio (Blender Foundation)";
const creator="Blender Foundation", musicCredit="Jan Morgenstern";
const licenseUrl="https://creativecommons.org/licenses/by/3.0/";
const attributionUrl="https://durian.blender.org/sharing/";
const sourceUrl="https://media.xiph.org/video/derf/";
const ORIGINAL="https://media.xiph.org/video/derf/flac/Sintel/sintel_trailer-audio.flac";
const ATTRIBUTION="© copyright Blender Foundation | durian.blender.org";
const ASSET=Object.freeze({bytes:4692805,sha256:"171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6",
  filename:"sintel_trailer-audio.flac",ext:"flac",mimeType:"audio/flac",sampleRate:48000,channels:2,bitsPerSample:16});
const aliases=new Set(["sintel trailer audio","sintel official trailer audio","sintel official trailer audio blender foundation",
  "sintel trailer","sintel official trailer","audio trailer sintel","audio trailer resmi sintel"]);
let activeTransfers=0;
const maxConcurrentTransfers=2; // At most 9.4 MB of audio buffers per isolate, before digest/runtime overhead.
const single=(url,name)=>url.searchParams.getAll(name).length===1;
function json(data,status=200,headers={}){
  return Response.json(data,{status,headers:{"Cache-Control":"no-store",...headers}});
}
function onlyGet(request){
  return request.method==="GET"?null:json({ok:false,error:"Gunakan GET."},405,{Allow:"GET"});
}
function normalize(query){
  return query.normalize("NFKC").toLowerCase().replace(/[—–:_-]/g," ").replace(/[()]/g," ").trim().replace(/\s+/g," ");
}
function fileHref(){return "/api/open-audio/file?id="+ID;}
export function searchCuratedAudio(request){
  const invalidMethod=onlyGet(request);if(invalidMethod)return invalidMethod;
  const url=new URL(request.url),query=url.searchParams.get("q")||"";
  if(!single(url,"q")||url.searchParams.size!==1||query.length>120)
    return json({ok:false,error:"Masukkan satu judul audio yang valid."},400);
  const results=aliases.has(normalize(query))?[{
    id:ID,title:TITLE,creator,musicCredit,attribution:ATTRIBUTION,
    license:"CC BY 3.0",licenseUrl,attributionUrl,sourceUrl,recordingUrl:ORIGINAL,
    mediaMode:"audio",originalOnly:true,downloadAuthorized:true,content:"complete-trailer-audio",durationSeconds:52,
    formats:[{...ASSET,downloadUrl:fileHref()}],
    mp3Conversion:{targetBitrates:[128,192,256,320],increasesSourceFidelity:false,
      metadata:{title:"Sintel — Official Trailer Audio",artist:creator,copyright:ATTRIBUTION,
        comment:"Converted to MP3 from the original Xiph FLAC; encoding changed. Music: Jan Morgenstern. CC BY 3.0 ("+licenseUrl+"). Source: "+ORIGINAL}}
  }]:[];
  return json({ok:true,results});
}
function rejectSource(providerState,providerStatus){
  return json({ok:false,providerState,...(Number.isInteger(providerStatus)?{providerStatus}:{}),error:"FLAC asli belum bisa diverifikasi. File tidak dikirim."},502);
}
async function readExact(response,bytes){
  const reader=response.body.getReader();
  const buffer=new Uint8Array(bytes);let cursor=0,complete=false;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done){complete=cursor===bytes;break;}
      if(cursor+value.byteLength>bytes)return null;
      buffer.set(value,cursor);cursor+=value.byteLength;
    }
    return complete?buffer:null;
  }finally{
    if(!complete)await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
function verifiedBody(data,release){
  let offset=0;
  const source=new ReadableStream({
    pull(controller){
      if(offset>=data.byteLength){controller.close();data=null;release();return;}
      const end=Math.min(offset+65536,data.byteLength);
      controller.enqueue(data.subarray(offset,end));offset=end;
    },
    cancel(){data=null;release();}
  });
  // Workers discards manually assigned Content-Length for an ordinary
  // ReadableStream. Keep the native handoff determinate at exact pinned size.
  if(typeof FixedLengthStream==="function"){
    const {readable,writable}=new FixedLengthStream(data.byteLength);
    source.pipeTo(writable).catch(()=>{release();});
    return readable;
  }
  return source;
}
export async function getCuratedAudioFile(request,{fetcher=fetch}={}){
  const invalidMethod=onlyGet(request);if(invalidMethod)return invalidMethod;
  const url=new URL(request.url);
  if(url.searchParams.size!==1||!single(url,"id")||url.searchParams.get("id")!==ID)
    return json({ok:false,error:"Pilihan audio asli tidak tersedia."},404);
  if(request.headers.get("sec-fetch-site")==="cross-site")
    return json({ok:false,error:"Buka tombol unduh dari situs ARYANZZ."},403);
  if(activeTransfers>=maxConcurrentTransfers)
    return json({ok:false,error:"Pemeriksaan file penuh. Coba lagi sebentar."},503,{"Retry-After":"10"});
  const fixed=ASSET,name=fixed.filename,source=ORIGINAL;
  activeTransfers++;
  let released=false,downstream=false;
  const release=()=>{if(!released){released=true;activeTransfers--;}};
  try{
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(30000)]);
    const upstream=await fetcher(source,{method:"GET",signal,redirect:"manual",credentials:"omit",
      headers:{accept:"audio/flac,audio/x-flac,application/octet-stream","accept-encoding":"identity"},cache:"no-store"});
    const mime=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    const size=upstream.headers.get("content-length");
    const encoding=upstream.headers.get("content-encoding");
    if(upstream.status!==200||!upstream.body||!["audio/flac","audio/x-flac","application/octet-stream"].includes(mime)||
      upstream.headers.has("content-range")||encoding&&encoding.toLowerCase()!=="identity"||
      size!==null&&size!==String(fixed.bytes)){
      await upstream.body?.cancel().catch(()=>{});
      return rejectSource("source-response",upstream.status);
    }
    const data=await readExact(upstream,fixed.bytes);
    if(!data||signal.aborted||String.fromCharCode(...data.subarray(0,4))!=="fLaC")return rejectSource("source-integrity");
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
    const sha256=Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
    if(signal.aborted||sha256!==fixed.sha256)return rejectSource("source-integrity");
    const output=new Response(verifiedBody(data,release),{headers:{
      "Content-Type":"audio/flac","Content-Length":String(fixed.bytes),
      "Content-Disposition":'attachment; filename="'+name+'"',
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
      "Accept-Ranges":"none","X-ARYANZZ-Media-Verification":"sha256-original",
      "Link":'<'+licenseUrl+'>; rel="license", <'+attributionUrl+'>; rel="attribution"'
    }});
    downstream=true;
    return output;
  }catch{return rejectSource("source-unavailable");}
  finally{if(!downstream)release();}
}
