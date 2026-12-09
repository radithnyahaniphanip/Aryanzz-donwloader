// Opt-in local conversion for a server-attested, adaptation-permitted original.
// This module does not classify rights, resolve platforms, load FFmpeg or start a download.
// The caller must obtain the manifest through a reviewed first-party open-video route
// and pass a newly allocated instance of the existing pinned FFmpeg worker adapter.
const MiB=1024*1024;
const LICENSES=new Set(["CC0-1.0","PDM-1.0","CC-BY-4.0","CC-BY-SA-4.0","CC-BY-3.0","CC-BY-SA-3.0"]);
const HEIGHTS=new Set([144,180,240,360,480,720]);
const EXTENSIONS=new Set(["mp4","ogv","webm"]);
const VIDEO_CODECS=new Set(["avc1","avc3"]);
const MAX_RUN_MS=75000;
let converting=false;

function safeHttps(value){
 try{
  const u=new URL(value);
  return u.protocol==="https:"&&!u.username&&!u.password&&!u.port?u:null;
 }catch{return null}
}
function positiveInt(value,max){
 return Number.isSafeInteger(value)&&value>0&&value<=max;
}
function authorization(asset,origin){
 if(asset?.downloadRights!=="verified-open-original"||asset.downloadAuthorized!==true||
  asset.embedOnly||asset.playbackOnly||!LICENSES.has(asset.license)||!idPattern.test(asset.id||"")||
  !EXTENSIONS.has(asset.container)||!positiveInt(asset.bytes,96*MiB)||
  !positiveInt(asset.width,4096)||!positiveInt(asset.height,4096)||
  !Number.isFinite(asset.duration)||asset.duration<=0||asset.duration>1800||
  typeof asset.hasAudio!=="boolean"||asset.sampleAspectRatio!=="1:1"||asset.rotation!==0||
  !/^[a-f0-9]{64}$/.test(asset.sha256||""))
  throw Error("Sumber video terbuka belum memiliki bukti asli yang lengkap.");
 const base=safeHttps(origin),source=safeHttps(asset.sourceUrl),file=safeHttps(asset.fileUrl);
 const knownOrigin=base&&base.href===base.origin+"/";
 const isCommons=asset.provider==="wikimedia-commons"&&source?.hostname==="commons.wikimedia.org"&&
  /^\/wiki\/File:[^/]+$/i.test(source.pathname);
 const isBlender=asset.provider==="blender-open-movies"&&source?.hostname==="download.blender.org"&&
  /^\/(?:peach|durian|mango|gooseberry|demo)\//.test(source.pathname);
 if(!knownOrigin||!(isCommons||isBlender)||source.search||source.hash||!file||file.origin!==base.origin||
  file.pathname!=="/api/open-video/file"||file.hash||
  file.searchParams.size!==1||file.searchParams.get("id")!==asset.id)
  throw Error("Unduhan harus berasal dari rute asli video terbuka yang sama.");
 return file;
}
const idPattern=/^[a-zA-Z0-9_-]{10,120}$/;

export function planOpenVideo(asset,{origin,height,deviceMemory}={}){
 const file=authorization(asset,origin);
 if(!positiveInt(height,4096)||height>asset.height)
  throw Error("Resolusi melebihi sumber atau belum tersedia.");
 if(asset.container==="mp4"&&height===asset.height&&asset.verifiedMp4===true)
  return {kind:"direct",url:file.href,width:asset.width,height};
 if(!HEIGHTS.has(height))
  throw Error("Resolusi ini tidak tersedia untuk konversi lokal.");
 const roomy=Number(deviceMemory)>=4;
 // Input caps reflect simultaneous JS, WASM filesystem and encoder memory.
 const caps=roomy?{bytes:16*MiB,output:20*MiB,seconds:45,pixels:1280*720,edge:1280}
  :{bytes:8*MiB,output:10*MiB,seconds:24,pixels:960*540,edge:960};
 const width=Math.max(2,Math.round(asset.width*height/asset.height/2)*2);
 if(asset.bytes>caps.bytes||asset.duration>caps.seconds||asset.width*asset.height>caps.pixels||
  Math.max(asset.width,asset.height,width,height)>caps.edge||width>asset.width)
  throw Error("Video terlalu besar untuk dikonversi di perangkat ini. Pilih file asli jika tersedia.");
 return {kind:"convert",url:file.href,width,height,maxOutput:caps.output};
}

function atoms(bytes,start=0,end=bytes.length){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
 for(let at=start;at<end;){
  if(end-at<8||out.length>=4096)throw Error("Struktur MP4 tidak lengkap.");
  const type=String.fromCharCode(...bytes.subarray(at+4,at+8));
  let length=view.getUint32(at),head=8;
  if(length===1){
   if(end-at<16)throw Error("Header MP4 tidak lengkap.");
   length=Number(view.getBigUint64(at+8));head=16;
  }else if(length===0)length=end-at;
  if(!Number.isSafeInteger(length)||length<head||at+length>end)throw Error("Ukuran kotak MP4 tidak valid.");
  out.push({type,start:at+head,end:at+length});
  at+=length;
 }
 return out;
}

export function inspectOpenVideoMp4(bytes,{width,height,duration,hasAudio}){
 if(!(bytes instanceof Uint8Array)||bytes.length<1024)throw Error("File MP4 kosong.");
 const root=atoms(bytes),find=(group,type)=>group.find(box=>box.type===type);
 const children=box=>box?atoms(bytes,box.start,box.end):[];
 const ftyp=find(root,"ftyp"),mdat=find(root,"mdat"),moov=find(root,"moov");
 if(!ftyp||ftyp.end-ftyp.start<8||!mdat||mdat.end-mdat.start<32||!moov)
  throw Error("Struktur MP4 tidak utuh.");
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const movie=children(moov),mvhd=find(movie,"mvhd");
 if(!mvhd||mvhd.end-mvhd.start<20)throw Error("Durasi MP4 tidak valid.");
 const version=bytes[mvhd.start],timeAt=mvhd.start+(version===1?20:12);
 if((version!==0&&version!==1)||timeAt+(version===1?12:8)>mvhd.end)throw Error("Durasi MP4 tidak valid.");
 const timescale=view.getUint32(timeAt);
 const time=(version===1?Number(view.getBigUint64(timeAt+4)):view.getUint32(timeAt+4))/timescale;
 if(!Number.isFinite(time)||time<=0||Math.abs(time-duration)>Math.max(.18,Math.min(.35,duration*.015)))
  throw Error("Durasi hasil MP4 tidak sama dengan sumber.");
 let video=0,audio=0;
 for(const track of movie.filter(x=>x.type==="trak")){
  const parts=children(track),mdia=children(find(parts,"mdia")),hdlr=find(mdia,"hdlr");
  if(!hdlr||hdlr.end-hdlr.start<12)continue;
  const handler=String.fromCharCode(...bytes.subarray(hdlr.start+8,hdlr.start+12));
  const minf=children(find(mdia,"minf")),stbl=children(find(minf,"stbl")),stsd=find(stbl,"stsd");
  if(!stsd||stsd.end-stsd.start<16)continue;
  const samples=atoms(bytes,stsd.start+8,stsd.end);
  if(handler==="vide"&&samples.some(x=>VIDEO_CODECS.has(x.type))){
   const tkhd=find(parts,"tkhd");
   if(!tkhd||tkhd.end-tkhd.start<40||view.getUint32(tkhd.end-8)/65536!==width||
     view.getUint32(tkhd.end-4)/65536!==height)throw Error("Resolusi MP4 hasil tidak sama dengan pilihan.");
   const sample=samples.find(x=>VIDEO_CODECS.has(x.type));
   if(sample.end-sample.start<28||view.getUint16(sample.start+24)!==width||
     view.getUint16(sample.start+26)!==height)throw Error("Ukuran gambar H.264 tidak valid.");
   video++;
  }else if(handler==="soun"&&samples.some(x=>x.type==="mp4a")){
   audio++;
  }
 }
 if(video!==1||audio!==(hasAudio?1:0))throw Error("Track video atau suara MP4 tidak lengkap.");
 return {width,height,duration:time,hasAudio:audio===1};
}

async function strictSource(fetchFile,url,asset,signal,emit){
 const response=await fetchFile(url,{credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 const mime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
 const mimes={mp4:"video/mp4",webm:"video/webm",ogv:"video/ogg"};
 const reader=response.body?.getReader();
 if(response.status!==200||response.url!==url||!reader||mime!==mimes[asset.container]||
   response.headers.get("content-length")!==String(asset.bytes)){
  await reader?.cancel().catch(()=>{});
  throw Error("Ukuran atau jenis file asli tidak sesuai bukti yang diterbitkan.");
 }
 const bytes=new Uint8Array(asset.bytes);
 let offset=0,complete=false;
 try{
  while(true){
   signal.throwIfAborted();
   const part=await reader.read();
   if(part.done)break;
   if(!part.value?.byteLength)continue;
   if(offset+part.value.byteLength>bytes.length)throw Error("File asli melebihi ukuran yang diverifikasi.");
   bytes.set(part.value,offset);offset+=part.value.byteLength;
   emit({phase:"source",received:offset,total:bytes.length});
  }
  if(offset!==bytes.length)throw Error("File asli belum diterima lengkap.");
  complete=true;
 }finally{
  if(!complete)await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
 if(digest!==asset.sha256)throw Error("Isi file asli berubah. Unduhan tidak diteruskan.");
 return bytes;
}

export async function prepareOpenVideo(asset,options={}){
 // Snapshot primitive fields before async work; the supplied manifest is not mutable authority.
 const original={...asset},plan=planOpenVideo(original,options);
 options.signal?.throwIfAborted();
 if(plan.kind==="direct")return plan;
 if(typeof options.createEngine!=="function")throw Error("Mesin video lokal belum tersedia.");
 if(converting)throw Error("Tunggu konversi video yang sedang berjalan.");
 converting=true;
 let engine=null,last=0,closed=false;
 const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(MAX_RUN_MS)]):AbortSignal.timeout(MAX_RUN_MS);
 const emit=event=>{if(!closed&&!signal.aborted)try{options.onProgress?.(event)}catch{}};
 const input="authorized."+original.container,output="authorized-result.mp4";
 const terminate=()=>{const active=engine;engine=null;try{active?.terminate()}catch{}};
 const observe=event=>{
  if(closed||signal.aborted)return;
  const micros=Number(event?.time);
  if(!Number.isFinite(micros)||micros<0)return;
  const percent=Math.min(99,Math.floor(micros/(original.duration*1e6)*100));
  if(percent>last){last=percent;emit({phase:"encoding",percent});}
 };
 let onAbort;
 const aborting=new Promise((_,reject)=>{
  onAbort=()=>{terminate();reject(signal.reason||new DOMException("Aborted","AbortError"));};
  signal.addEventListener("abort",onAbort,{once:true});
  if(signal.aborted)onAbort();
 });
 const run=(async()=>{
  emit({phase:"source"});
  let bytes=await strictSource(options.fetchFile||fetch,plan.url,original,signal,emit);
  signal.throwIfAborted();
  emit({phase:"loading"});
  const loaded=await options.createEngine(signal);
  if(closed||signal.aborted){try{loaded.terminate()}catch{};signal.throwIfAborted();}
  engine=loaded;
  await engine.writeFile(input,bytes);bytes=null;
  signal.throwIfAborted();
  emit({phase:"encoding"});
  engine.on?.("progress",observe);
  const audio=original.hasAudio?["-map","0:a:0","-c:a","aac","-b:a","96k"]:["-an"];
  // Enforce one video track, no upscale from actual decoded frames; a source with
  // inaccurate geometry cannot match the verified output check below.
  const args=["-noautorotate","-i",input,"-map","0:v:0",...audio,"-map_metadata","-1","-map_chapters","-1",
   "-vf","scale=w='min("+plan.width+",iw)':h='min("+plan.height+",ih)',setsar=1",
   "-c:v","libx264","-preset","ultrafast","-threads","1","-pix_fmt","yuv420p",
   "-fs",String(plan.maxOutput),"-movflags","+faststart",output];
  const exit=await engine.exec(args,45000);
  signal.throwIfAborted();
  if(exit!==0)throw Error("Konversi MP4 tidak selesai.");
  emit({phase:"validating"});
  const result=await engine.readFile(output);
  if(!(result instanceof Uint8Array)||result.byteLength>plan.maxOutput)
   throw Error("Hasil MP4 tidak memenuhi batas file perangkat.");
  const proof=inspectOpenVideoMp4(result,{...plan,duration:original.duration,hasAudio:original.hasAudio});
  signal.throwIfAborted();
  emit({phase:"ready"});
  return {kind:"prepared",blob:new Blob([result],{type:"video/mp4"}),...proof};
 })();
 try{return await Promise.race([aborting,run]);}
 finally{
  // A dedicated worker holds only this job's MEMFS. Terminate on all exits,
  // including a timed-out worker that cannot answer deleteFile messages.
  closed=true;
  signal.removeEventListener("abort",onAbort);
  try{engine?.off?.("progress",observe)}catch{}
  terminate();
  converting=false;
 }
}
