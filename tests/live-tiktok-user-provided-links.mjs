const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const urls=[
  "https://vt.tiktok.com/ZSGVHRjGq/",
  "https://vt.tiktok.com/ZSGVHYCbu/",
  "https://vt.tiktok.com/ZSGVmFPBU/"
];
const report=[];
for(const sourceUrl of urls){
  const row={sourceUrl,http:null,canonicalUrl:null,title:null,mp4Candidates:0,probeStatus:null,mimeType:null,previewStatus:null,previewMime:null,ready:false,error:null};
  try{
    const response=await fetch(base+"/api/platform/info",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({url:sourceUrl,expectedPlatform:"tiktok"}),
      cache:"no-store",
      signal:AbortSignal.timeout(45000)
    });
    row.http=response.status;
    const info=await response.json().catch(()=>({}));
    row.canonicalUrl=info.canonicalUrl||null;
    row.title=String(info.title||"").slice(0,140)||null;
    const candidates=(Array.isArray(info.formats)?info.formats:[])
      .filter(item=>item?.mode==="video"&&!item.videoOnly&&["mp4","m4v"].includes(String(item.ext||"").toLowerCase())&&item.downloadUrl&&item.previewUrl);
    row.mp4Candidates=candidates.length;
    if(!response.ok||!candidates.length)throw new Error(String(info.error||info.downloadMessage||"Provider tidak memberikan kandidat MP4 gabungan yang bisa diuji.").slice(0,220));
    for(const candidate of candidates.slice(0,3)){
      const file=new URL(candidate.downloadUrl,base);
      if(file.origin!==base||file.pathname!=="/api/social-file")continue;
      const probe=new URL(file.href);probe.searchParams.set("probe","1");
      const check=await fetch(probe.href,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(18000)});
      const proof=await check.json().catch(()=>({}));
      row.probeStatus=check.status;row.mimeType=proof.mimeType||null;
      if(!check.ok||proof.valid!==true||!String(proof.mimeType||"").toLowerCase().startsWith("video/mp4"))continue;
      const preview=new URL(candidate.previewUrl,base);
      if(preview.origin!==base||preview.pathname!=="/api/social-file")continue;
      const stream=await fetch(preview.href,{cache:"no-store",headers:{range:"bytes=0-65535",accept:"video/mp4"},signal:AbortSignal.timeout(18000)});
      row.previewStatus=stream.status;row.previewMime=stream.headers.get("content-type");
      const reader=stream.body?.getReader();
      let firstBytes=0;
      if(reader){try{const chunk=await reader.read();firstBytes=chunk.value?.byteLength||0;}finally{await reader.cancel().catch(()=>{});}}
      row.ready=(stream.status===200||stream.status===206)&&String(row.previewMime||"").toLowerCase().startsWith("video/mp4")&&firstBytes>0;
      row.firstChunkBytes=firstBytes;
      if(row.ready)break;
    }
    if(!row.ready)throw new Error("MP4 tidak lolos pemeriksaan signature atau stream preview tidak mengirim byte video.");
  }catch(error){row.error=String(error?.message||error).slice(0,240);}
  report.push(row);
  console.log("[USER-TIKTOK-LINK] "+JSON.stringify(row));
}
const passed=report.filter(row=>row.ready).length;
console.log("[USER-TIKTOK-SUMMARY] "+JSON.stringify({total:report.length,passed,failed:report.length-passed}));
if(passed!==report.length)process.exitCode=1;
