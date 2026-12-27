// Curated, independently verified open originals. No URL from a request is
// ever passed to fetch, and verified source bytes are neither stored nor changed.
const ID="sintel-official-trailer";
const TITLE="Sintel — Official Trailer (Blender Foundation)";
const creator="Blender Foundation";
const licenseUrl="https://creativecommons.org/licenses/by/3.0/";
const attributionUrl="https://durian.blender.org/sharing/";
const sourceUrl="https://durian.blender.org/download/";
const trailerOrigin="https://download.blender.org/durian/trailer/";
const assets=Object.freeze({
  "480":Object.freeze({width:854,height:480,bytes:4372373,sha256:"b670602fa00934ca27c4351bb0efe7ea7a07fae57284e44226025eeed7c51254"}),
  "720":Object.freeze({width:1280,height:720,bytes:7608204,sha256:"cb0fe73fc0a7d543459996c0cdab730997e6eac1013d3ede18796f777cb7f273"}),
  "1080":Object.freeze({width:1920,height:1080,bytes:14621544,sha256:"34bbd52a4b89fdf63c8ace50b268da26653a59508288100cd3c23de276db7931"})
});
const aliases=new Set(["sintel trailer","sintel official trailer","sintel trailer blender foundation",
  "sintel official trailer blender foundation","official sintel trailer","trailer resmi sintel","trailer sintel"]);
const earthriseId="nasa-earthrise-spacecraft-window-reflection";
const earthriseSource="https://svs.gsfc.nasa.gov/4593/";
const earthrisePolicy="https://svs.gsfc.nasa.gov/help/";
const earthriseAssets=Object.freeze({
  "360":Object.freeze({width:640,height:360,bytes:813907,sha256:"2b90d1067d34b846346d1c3d80f933bb3e87e3c2577c51459f875ef179f46b46"}),
  "720":Object.freeze({width:1280,height:720,bytes:2536148,sha256:"4337f73f07923cfe0196cc60c683a3f8e99d2472e4d32f4c04d93f55fd846d9e"}),
  "1080":Object.freeze({width:1920,height:1080,bytes:4792191,sha256:"287feafc73e50bce70572f129e9b00a76a539900e5ad67220e8405e338c0fdb1"}),
  "2160":Object.freeze({width:3840,height:2160,bytes:15903698,sha256:"a6f601108a2170fcbc04b62a04566e6ae42536e3b8d78d09776c617e41397adb"})
});
const earthrise=Object.freeze({
  id:earthriseId,title:"Earthrise in 4K — Spacecraft Window Reflection Clip",
  creator:"NASA’s Scientific Visualization Studio",
  attribution:"NASA’s Scientific Visualization Studio • Ernie Wright (visualizer). No NASA endorsement.",
  license:"Public domain (NASA SVS)",licenseUrl:earthrisePolicy,attributionUrl:earthriseSource,sourceUrl:earthriseSource,
  durationSeconds:20.033333,audioCodec:null,audioChannels:0,
  aliases:new Set(["earthrise in 4k spacecraft window reflection clip","earthrise spacecraft window reflection",
    "earthrise window reflection clip","nasa earthrise window reflection clip","cuplikan pantulan jendela earthrise nasa","klip earthrise nasa","earthrise nasa clip"]),
  assets:earthriseAssets,
  outputName:height=>"earthrise-window-reflection-"+height+"p.mp4",
  // NASA moved SVS assets to its official science content host. All four
  // silent files were independently checked against the existing pinned digest.
  source:height=>"https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004100/a004129/refl_"+height+"p30.mp4"
});
const sintel=Object.freeze({id:ID,title:TITLE,creator,
  attribution:"Sintel — Official Trailer © Blender Foundation • CC BY 3.0",
  license:"CC BY 3.0",licenseUrl,attributionUrl,sourceUrl,durationSeconds:52.208333,
  audioCodec:"aac",audioChannels:2,aliases,assets,outputName:fileName,source:height=>trailerOrigin+fileName(height)
});
const curated=Object.freeze([sintel,earthrise]);
let activeTransfers=0;
const maxConcurrentTransfers=2; // At most 31.9 MB of asset buffers per isolate (plus digest/runtime overhead).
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
function fileName(height){return "sintel_trailer-"+height+"p.mp4";}
function fileHref(id,height){return "/api/open-video/file?id="+id+"&height="+height;}
export function searchCuratedVideos(request){
  const invalidMethod=onlyGet(request);if(invalidMethod)return invalidMethod;
  const url=new URL(request.url),query=url.searchParams.get("q")||"";
  if(!single(url,"q")||url.searchParams.size!==1||query.length>120)
    return json({ok:false,error:"Masukkan satu judul yang valid."},400);
  const match=curated.find(title=>title.aliases.has(normalize(query)));
  const results=match?[{
    id:match.id,title:match.title,creator:match.creator,attribution:match.attribution,
    license:match.license,licenseUrl:match.licenseUrl,attributionUrl:match.attributionUrl,sourceUrl:match.sourceUrl,
    mediaMode:"video",originalOnly:true,downloadAuthorized:true,
    durationSeconds:match.durationSeconds,formats:Object.values(match.assets).map(asset=>({
      ext:"mp4",mimeType:"video/mp4",height:asset.height,width:asset.width,bytes:asset.bytes,sha256:asset.sha256,
      videoCodec:"h264",audioCodec:match.audioCodec,audioChannels:match.audioChannels,downloadUrl:fileHref(match.id,asset.height)
    }))
  }]:[];
  return json({ok:true,results});
}
function rejectSource(title){
  return json({ok:false,error:"MP4 asli "+(title===sintel?"Blender":"NASA SVS")+" belum bisa diverifikasi. File tidak dikirim."},502);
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
export async function getCuratedVideoFile(request,{fetcher=fetch}={}){
  const invalidMethod=onlyGet(request);if(invalidMethod)return invalidMethod;
  const url=new URL(request.url);
  const height=url.searchParams.get("height")||"";
  const match=curated.find(title=>title.id===url.searchParams.get("id"));
  if(url.searchParams.size!==2||!single(url,"id")||!single(url,"height")||!match||!Object.hasOwn(match.assets,height))
    return json({ok:false,error:"Pilihan video asli tidak tersedia."},404);
  if(request.headers.get("sec-fetch-site")==="cross-site")
    return json({ok:false,error:"Buka tombol unduh dari situs ARYANZZ."},403);
  if(activeTransfers>=maxConcurrentTransfers)
    return json({ok:false,error:"Pemeriksaan file penuh. Coba lagi sebentar."},503,{
      "Retry-After":"10","X-ARYANZZ-Media-State":"curated-busy"
    });
  const fixed=match.assets[height],name=match.outputName(height),source=match.source(height);
  activeTransfers++;
  let released=false,downstream=false;
  const release=()=>{if(!released){released=true;activeTransfers--;}};
  try{
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(30000)]);
    const upstream=await fetcher(source,{method:"GET",signal,redirect:"manual",credentials:"omit",
      headers:{accept:"video/mp4,application/octet-stream","accept-encoding":"identity"},cache:"no-store"});
    const mime=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    const size=upstream.headers.get("content-length");
    const encoding=upstream.headers.get("content-encoding");
    if(upstream.status!==200||!upstream.body||!["video/mp4","application/octet-stream"].includes(mime)||
      upstream.headers.has("content-range")||encoding&&encoding.toLowerCase()!=="identity"||
      size!==null&&size!==String(fixed.bytes)){
      await upstream.body?.cancel().catch(()=>{});
      return rejectSource(match);
    }
    const data=await readExact(upstream,fixed.bytes);
    if(!data||signal.aborted||String.fromCharCode(...data.subarray(4,8))!=="ftyp")return rejectSource(match);
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
    const sha256=Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
    if(signal.aborted||sha256!==fixed.sha256)return rejectSource(match);
    const output=new Response(verifiedBody(data,release),{headers:{
      "Content-Type":"video/mp4","Content-Length":String(fixed.bytes),
      "Content-Disposition":'attachment; filename="'+name+'"',
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
      "Accept-Ranges":"none","X-ARYANZZ-Media-Verification":"sha256-original",
      "Link":'<'+match.licenseUrl+'>; rel="license", <'+match.attributionUrl+'>; rel="attribution"'
    }});
    downstream=true;
    return output;
  }catch{return rejectSource(match);}
  finally{if(!downstream)release();}
}
