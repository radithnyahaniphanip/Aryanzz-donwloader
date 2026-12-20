const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const urls=[
  "https://vt.tiktok.com/ZSGVHRjGq/",
  "https://vt.tiktok.com/ZSGVHYCbu/",
  "https://vt.tiktok.com/ZSGVmFPBU/"
];
const transferCache=new Map();
const report=[];

async function readFirstChunk(rawUrl,mode,timeout=240000){
  const response=await fetch(rawUrl,{
    headers:{range:"bytes=0-65535",accept:mode==="video"?"video/mp4":"audio/mpeg"},
    cache:"no-store",signal:AbortSignal.timeout(timeout)
  });
  const mime=String(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
  const reader=response.body?.getReader();
  let bytes=new Uint8Array();
  if(reader){
    try{const chunk=await reader.read();bytes=chunk.value||bytes;}
    finally{await reader.cancel().catch(()=>{});}
  }
  const mp4Signature=bytes.length>=12&&bytes[4]===0x66&&bytes[5]===0x74&&bytes[6]===0x79&&bytes[7]===0x70;
  const mp3Signature=(bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33)||
    (bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);
  const signatureValid=mode==="video"?mp4Signature:mp3Signature;
  return {http:response.status,mime,contentRange:response.headers.get("content-range"),
    firstChunkBytes:bytes.byteLength,signatureValid,
    valid:(response.status===200||response.status===206)&&
      (mode==="video"?mime==="video/mp4":mime==="audio/mpeg")&&signatureValid};
}

async function backendPreflight(sourceUrl,mode,quality=480,bitrate=320){
  const url=new URL("/api/download",base);
  url.searchParams.set("url",sourceUrl);
  url.searchParams.set("mode",mode);
  url.searchParams.set("probe","1");
  if(mode==="audio")url.searchParams.set("bitrate",String(bitrate));
  else url.searchParams.set("quality",String(quality));
  const response=await fetch(url,{headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(65000)});
  const data=await response.json().catch(()=>({}));
  return {http:response.status,ready:response.ok&&data.ready===true,
    quality:data.quality||quality,bitrate:data.bitrate||bitrate,
    availableHeights:data.availableHeights||[],audioAvailable:data.audioAvailable===true,
    error:String(data.error||"").slice(0,220)};
}

async function verifyPublicCandidate(candidate,mode){
  const file=new URL(candidate.downloadUrl,base);
  if(file.origin!==base||file.pathname!=="/api/social-file")return {valid:false,error:"URL unduhan provider bukan jalur Worker yang diizinkan."};
  const probe=new URL(file.href);probe.searchParams.set("probe","1");
  const check=await fetch(probe.href,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(25000)});
  const proof=await check.json().catch(()=>({}));
  const expectedMime=mode==="video"?"video/mp4":"audio/mpeg";
  if(!check.ok||proof.valid!==true||!String(proof.mimeType||"").toLowerCase().startsWith(expectedMime))
    return {valid:false,http:check.status,mime:proof.mimeType||null,error:String(proof.error||"File provider belum lolos probe signature.")};
  const transfer=await readFirstChunk(file.href,mode,45000);
  return {...transfer,probeHttp:check.status,probeMime:proof.mimeType||null};
}

async function verifyBackendPair(sourceUrl,canonicalUrl,quality){
  const key=canonicalUrl||sourceUrl;
  if(transferCache.has(key))return transferCache.get(key);
  const [mp4Preflight,mp3Preflight]=await Promise.all([
    backendPreflight(sourceUrl,"video",quality,320),
    backendPreflight(sourceUrl,"audio",quality,320)
  ]);
  let mp4Transfer={valid:false,error:"MP4 backend preflight failed."};
  let mp3Transfer={valid:false,error:"MP3 backend preflight failed."};
  if(mp4Preflight.ready){
    const url=new URL("/api/download",base);
    url.searchParams.set("url",sourceUrl);url.searchParams.set("mode","video");
    url.searchParams.set("quality",String(quality));
    mp4Transfer=await readFirstChunk(url.href,"video",240000);
  }
  if(mp3Preflight.ready){
    const url=new URL("/api/download",base);
    url.searchParams.set("url",sourceUrl);url.searchParams.set("mode","audio");
    url.searchParams.set("bitrate","320");
    mp3Transfer=await readFirstChunk(url.href,"audio",240000);
  }
  const result={mp4Preflight,mp3Preflight,mp4Transfer,mp3Transfer};
  transferCache.set(key,result);
  return result;
}

for(const sourceUrl of urls){
  const row={sourceUrl,http:null,canonicalUrl:null,title:null,provider:null,backend:false,
    mp4Ready:false,mp3Ready:false,mp4:null,mp3:null,ready:false,error:null};
  try{
    const response=await fetch(base+"/api/platform/info",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({url:sourceUrl,expectedPlatform:"tiktok"}),
      cache:"no-store",signal:AbortSignal.timeout(65000)
    });
    row.http=response.status;
    const info=await response.json().catch(()=>({}));
    row.canonicalUrl=info.canonicalUrl||null;
    row.title=String(info.title||"").slice(0,140)||null;
    row.provider=info.providerName||info.provider||null;
    row.backend=info.providerName==="Self-hosted yt-dlp"&&info.providerReady===true;
    if(!response.ok||info.ok===false)throw new Error(String(info.error||"Metadata TikTok gagal diambil.").slice(0,240));

    if(row.backend){
      const heights=[...new Set((Array.isArray(info.formats)?info.formats:[])
        .map(item=>Number(item?.height)).filter(Number.isFinite))].sort((a,b)=>a-b);
      const available=Array.isArray(info.serverMp4Heights)&&info.serverMp4Heights.length?info.serverMp4Heights:heights;
      const quality=available.includes(480)?480:available[0];
      if(!quality)throw new Error("Backend yt-dlp tidak menemukan format MP4.");
      const transfer=await verifyBackendPair(sourceUrl,row.canonicalUrl,quality);
      row.mp4=transfer.mp4Transfer;
      row.mp3=transfer.mp3Transfer;
      row.mp4Preflight=transfer.mp4Preflight;
      row.mp3Preflight=transfer.mp3Preflight;
      row.mp4Ready=transfer.mp4Preflight.ready&&transfer.mp4Transfer.valid;
      row.mp3Ready=transfer.mp3Preflight.ready&&transfer.mp3Transfer.valid;
    }else{
      const formats=Array.isArray(info.formats)?info.formats:[];
      const mp4Candidates=formats.filter(item=>item?.mode==="video"&&
        ["mp4","m4v"].includes(String(item.ext||"").toLowerCase())&&item.downloadUrl);
      const mp3Candidates=formats.filter(item=>item?.mode==="audio"&&
        ["mp3","m4a","mp4"].includes(String(item.ext||"").toLowerCase())&&item.downloadUrl);
      if(mp4Candidates.length){
        for(const candidate of mp4Candidates.slice(0,3)){
          const result=await verifyPublicCandidate(candidate,"video");
          if(result.valid){row.mp4=result;row.mp4Ready=true;break;}
          row.mp4=result;
        }
      }
      if(mp3Candidates.length){
        for(const candidate of mp3Candidates.slice(0,3)){
          const result=await verifyPublicCandidate(candidate,"audio");
          if(result.valid){row.mp3=result;row.mp3Ready=true;break;}
          row.mp3=result;
        }
      }
      if(!row.mp4Ready&&!mp4Candidates.length)row.mp4={error:"Provider tidak mengembalikan kandidat MP4."};
      if(!row.mp3Ready&&!mp3Candidates.length)row.mp3={error:"Provider tidak mengembalikan kandidat audio MP3."};
    }
    row.ready=row.mp4Ready&&row.mp3Ready;
    if(!row.ready)row.error="MP4 dan MP3 belum sama-sama menghasilkan byte file dengan signature yang valid.";
  }catch(error){row.error=String(error?.message||error).slice(0,240);}
  report.push(row);
  console.log("[USER-TIKTOK-LINK] "+JSON.stringify(row));
}
const passed=report.filter(row=>row.ready).length;
console.log("[USER-TIKTOK-SUMMARY] "+JSON.stringify({total:report.length,passed,failed:report.length-passed,
  mp4Passed:report.filter(row=>row.mp4Ready).length,mp3Passed:report.filter(row=>row.mp3Ready).length}));
if(passed!==report.length)process.exitCode=1;
