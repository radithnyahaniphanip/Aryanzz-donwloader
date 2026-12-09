const ID="sintel-trailer-audio";
const API="/api/open-audio/file?id="+ID;
const FLAC_BYTES=4692805;
const FLAC_SHA="171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6";
const LICENSE="https://creativecommons.org/licenses/by/3.0/";
const ATTRIBUTION="https://durian.blender.org/sharing/";
const LISTING="https://media.xiph.org/video/derf/";
const ORIGINAL=LISTING+"flac/Sintel/sintel_trailer-audio.flac";
const RATES=[128,192,256,320];
const SECONDS=52;
const aliases=new Set(["sintel trailer audio","sintel official trailer audio",
 "sintel official trailer audio blender foundation","audio trailer sintel","audio trailer resmi sintel"]);
const CDN="https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/";
const CORE=[
 ["ffmpeg-core.js",111804,"67a48f11645f85439f3fde4f2119042c16b374b910206b7a7a24f342e28dcae3","text/javascript"],
 ["ffmpeg-core.wasm",32232419,"9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7","application/wasm"]
];
const opts={credentials:"same-origin",redirect:"error"};
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
export function isExactSintelAudio(q,kind,platform){
 return kind==="audio"&&platform==="all"&&aliases.has(q.normalize("NFKC").toLowerCase().replace(/[—–:_-]/g," ").replace(/[()]/g," ").trim().replace(/\s+/g," "));
}
export function isSintelAudioManifest(data){
 const item=data?.results?.[0],f=item?.formats?.[0],conversion=item?.mp3Conversion;
 return data?.ok===true&&Array.isArray(data.results)&&data.results.length===1&&item?.id===ID&&
  item.mediaMode==="audio"&&item.originalOnly===true&&item.downloadAuthorized===true&&
  item.content==="complete-trailer-audio"&&item.durationSeconds===SECONDS&&item.creator==="Blender Foundation"&&
  item.musicCredit==="Jan Morgenstern"&&item.license==="CC BY 3.0"&&item.licenseUrl===LICENSE&&
  item.attributionUrl===ATTRIBUTION&&item.sourceUrl===LISTING&&item.recordingUrl===ORIGINAL&&
  Array.isArray(item.formats)&&item.formats.length===1&&f?.ext==="flac"&&f.mimeType==="audio/flac"&&f.bytes===FLAC_BYTES&&
  f.sha256===FLAC_SHA&&f.sampleRate===48000&&f.channels===2&&f.bitsPerSample===16&&f.downloadUrl===API&&
  conversion?.increasesSourceFidelity===false&&Array.isArray(conversion.targetBitrates)&&
  conversion.targetBitrates.toString()===RATES.toString();
}
async function readExact(response,count,signal,update){
 const reader=response.body?.getReader();if(!reader)throw Error("Aliran file tidak tersedia.");
 const bytes=new Uint8Array(count);let offset=0,complete=false,last=0;
 try{
  for(;;){
   signal.throwIfAborted();
   const {done,value}=await reader.read();if(done)break;
   if(offset+value.byteLength>count)throw Error("File melebihi ukuran yang diperiksa.");
   bytes.set(value,offset);offset+=value.byteLength;
   if(Date.now()-last>120){last=Date.now();update?.(Math.min(99,Math.floor(offset/count*100)));}
  }
  if(offset!==count)throw Error("File belum diterima lengkap.");
  complete=true;return bytes;
 }finally{
  if(!complete)await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
async function verifiedFlac(signal,phase){
 const url=new URL(API,location.origin).href;
 phase("Memeriksa sumber audio resmi…");
 const r=await fetch(url,{...opts,cache:"no-store",signal});
 if(r.status!==200||r.url!==url||r.headers.get("Content-Type")?.split(";")[0]!=="audio/flac"||
  r.headers.get("Content-Length")!==String(FLAC_BYTES)||r.headers.get("X-ARYANZZ-Media-Verification")!=="sha256-original"){
  await r.body?.cancel().catch(()=>{});
  throw Error(r.status===429||r.status===503?"Sumber sedang sibuk. Coba lagi nanti.":"FLAC asli belum bisa diverifikasi. Tidak ada sumber pengganti.");
 }
 const bytes=await readExact(r,FLAC_BYTES,signal,n=>phase("Mengambil FLAC asli…",n));
 phase("Memastikan FLAC sama persis dengan sumber…");
 if(await sha(bytes)!==FLAC_SHA)throw Error("Isi FLAC tidak sama dengan sumber.");
 signal.throwIfAborted();return bytes;
}
export function checkSintelMp3(bytes,rate){
 if(!RATES.includes(rate)||!(bytes instanceof Uint8Array)||bytes.byteLength<4096||bytes.byteLength>2200000)throw Error("Ukuran MP3 tidak sesuai.");
 if(bytes[0]!==73||bytes[1]!==68||bytes[2]!==51||bytes[3]!==3||bytes[5]!==0||
  bytes.subarray(6,10).some(b=>b>127))throw Error("Atribusi MP3 tidak tersedia.");
 let start=10+bytes.subarray(6,10).reduce((size,b)=>size*128+b,0),pos=start,frames=0;
 const rates=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
 if(start>16384)throw Error("Header atribusi MP3 tidak valid.");
 const tags=new TextDecoder("utf-8").decode(bytes.subarray(0,start)).replace(/\0/g,"");
 for(const required of ["Sintel","Blender Foundation","Jan Morgenstern","CC BY 3.0",ORIGINAL,"encoding changed"]){
  if(!tags.includes(required))throw Error("Atribusi MP3 belum lengkap.");
 }
 while(pos<bytes.length){
  if(pos+4>bytes.length||bytes[pos]!==255||(bytes[pos+1]&254)!==250||
   rates[bytes[pos+2]>>4]!==rate||(bytes[pos+2]&12)!==4||(bytes[pos+3]&192)===192)throw Error("Codec, bitrate, atau kanal MP3 berbeda dari pilihan.");
  pos+=rate*3+((bytes[pos+2]&2)>>1);frames++;
 }
 const duration=frames*1152/48000;
 if(pos!==bytes.length||Math.abs(duration-SECONDS)>.25)throw Error("Durasi MP3 tidak sesuai sumber.");
 return {duration,frames,rate};
}
function openWorker(signal){
 const worker=new Worker("/vendor/ffmpeg-0.12.10/worker.js",{type:"module"});
 let seq=0,closed=false,pending=new Map();
 function close(reason=Error("Mesin MP3 ditutup.")){
  if(closed)return;closed=true;worker.terminate();signal.removeEventListener("abort",abort);
  for(const job of pending.values())job.reject(reason);pending.clear();
 }
 const abort=()=>close(signal.reason);
 signal.addEventListener("abort",abort,{once:true});
 worker.onmessage=({data})=>{
  const job=pending.get(data?.id);if(!job)return;
  pending.delete(data.id);
  if(data.type==="ERROR")job.reject(Error("Mesin konversi MP3 tidak menyelesaikan tugas."));
  else if(data.type!==job.type)job.reject(Error("Respons mesin MP3 tidak valid."));
  else job.resolve(data.data);
 };
 worker.onerror=()=>close(Error("Mesin MP3 tidak tersedia pada browser ini."));
 return {close,call:(type,data,transfer=[])=>new Promise((resolve,reject)=>{
  signal.throwIfAborted();if(closed){reject(Error("Mesin MP3 tidak tersedia."));return;}
  const id=++seq;pending.set(id,{type,resolve,reject});
  try{worker.postMessage({id,type,data},transfer);}catch(error){pending.delete(id);reject(error);}
 })};
}
let engineActive=false;
async function encode(bytes,rate,signal,phase){
 if(engineActive)throw Error("Tunggu konversi MP3 lainnya.");
 if(!RATES.includes(rate))throw Error("Pilih bitrate MP3 yang tersedia.");
 engineActive=true;
 const urls=[];let engine;
 try{
  phase("Menyiapkan mesin MP3 lokal (sekitar 32 MB bila belum tersimpan)…");
  for(const [file,length,digest,mime] of CORE){
   const url=CDN+file,r=await fetch(url,{credentials:"omit",redirect:"error",signal});
   if(r.status!==200||r.url!==url){await r.body?.cancel().catch(()=>{});throw Error("Komponen mesin MP3 belum tersedia.");}
   const part=await readExact(r,length,signal);
   if(await sha(part)!==digest)throw Error("Komponen mesin MP3 berbeda dari versi yang diperiksa.");
   signal.throwIfAborted();urls.push(URL.createObjectURL(new Blob([part],{type:mime})));
  }
  engine=openWorker(signal);
  await engine.call("LOAD",{coreURL:urls[0],wasmURL:urls[1]});
  phase("Mengubah audio asli ke MP3 "+rate+" kbps pada perangkat…");
  // Transfer a copy; keep the already verified original for inline replay or another bitrate.
  const input=bytes.slice();
  await engine.call("WRITE_FILE",{path:"source.flac",data:input},[input.buffer]);
  const args=["-v","error","-xerror","-i","source.flac","-map","0:a:0","-map_metadata","-1","-vn",
   "-c:a","libmp3lame","-b:a",rate+"k","-ar","48000","-ac","2","-id3v2_version","3",
   "-metadata","title=Sintel — Official Trailer Audio","-metadata","artist=Blender Foundation; music: Jan Morgenstern",
   "-metadata","copyright=© copyright Blender Foundation | durian.blender.org; CC BY 3.0 ("+LICENSE+")",
   "-metadata","comment=Converted from FLAC to MP3; encoding changed. Source: "+ORIGINAL,"-fs","2200000","result.mp3"];
  if(await engine.call("EXEC",{args,timeout:35000})!==0)throw Error("Konversi MP3 tidak selesai.");
  phase("Memeriksa bitrate, durasi, atribusi, dan keterbacaan MP3…");
  const output=await engine.call("READ_FILE",{path:"result.mp3"});
  checkSintelMp3(output,rate);
  if(await engine.call("EXEC",{args:["-v","error","-xerror","-err_detect","explode","-i","result.mp3","-map","0:a:0","-f","null","-"],timeout:20000})!==0)
    throw Error("MP3 belum berhasil diputar dalam pemeriksaan.");
  signal.throwIfAborted();return new Blob([output],{type:"audio/mpeg"});
 }finally{
  engine?.close();urls.forEach(url=>URL.revokeObjectURL(url));engineActive=false;
 }
}
export function mountSintelAudio(panel,before){
 const element=(tag,text,className)=>{
  const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;
 };
 const card=element("section","","v674-image-results ary-curated-sintel");
 card.setAttribute("aria-label","Audio resmi dari Blender Foundation");
 const heading=element("h3","Sintel — Official Trailer Audio");
 const credit=element("p","© Blender Foundation · Musik: Jan Morgenstern · ");
 for(const [name,href] of [["Atribusi Blender",ATTRIBUTION],["CC BY 3.0",LICENSE],["Sumber FLAC Xiph",LISTING]]){
  const link=element("a",name);link.href=href;credit.append(link," ");
 }
 const intro=element("p","FLAC asli, stereo, 52 detik (4,7 MB). MP3 dikonversi di perangkat. Bitrate lebih besar tidak meningkatkan detail audio sumber.","muted");
 const play=element("button","Siapkan pemutar FLAC","tag");play.type="button";
 const audio=element("audio");audio.style.maxWidth="100%";audio.controls=true;audio.preload="none";audio.hidden=true;audio.setAttribute("aria-label","Pemutar audio asli Sintel");
 const label=element("label","Bitrate MP3 ");
 const rate=element("select","","field");rate.setAttribute("aria-label","Bitrate MP3 Sintel");label.append(rate);
 const blank=element("option","Pilih bitrate");blank.value="";blank.disabled=true;blank.selected=true;rate.append(blank);
 for(const nominal of RATES){const option=element("option",nominal+" kbps");option.value=String(nominal);rate.append(option);}
 const note=element("p","Konversi dapat memuat mesin MP3 sekitar 32 MB. Gunakan Wi-Fi jika kuota terbatas.","muted");
 const submit=element("button","Siapkan dan unduh MP3","primary");submit.type="button";submit.disabled=true;
 const cancel=element("button","Batalkan","tag");cancel.type="button";cancel.hidden=true;
 const progress=element("progress");progress.hidden=true;progress.max=100;progress.setAttribute("aria-label","Progres pengambilan FLAC asli");
 const status=element("p","","muted");status.setAttribute("role","status");
 card.append(heading,credit,intro,play,audio,label,note,submit,cancel,progress,status);
 panel.insertBefore(card,before);
 let disposed=false,job=null,source=null,playUrl=null,saveUrl=null,revokeTimer=null;
 let priorPhase="";
 const phase=(label,value)=>{
  if(disposed||job?.signal.aborted)return;
  progress.hidden=false;
  if(label!==priorPhase){priorPhase=label;status.textContent=label;}
  if(Number.isFinite(value))progress.value=value;else progress.removeAttribute("value");
 };
 const clearSave=()=>{clearTimeout(revokeTimer);if(saveUrl)URL.revokeObjectURL(saveUrl);saveUrl=null;};
 rate.addEventListener("change",()=>{submit.disabled=!RATES.includes(Number(rate.value));});
 cancel.addEventListener("click",()=>job?.abort());
 audio.addEventListener("error",()=>{if(!disposed)status.textContent="Pemutar browser belum bisa membaca FLAC ini.";});
 async function perform(download){
  if(job||disposed||(!download&&playUrl))return;
  const target=Number(rate.value);
  if(download&&!RATES.includes(target))return;
  if(download&&(typeof WebAssembly!=="object"||typeof Worker!=="function"||Number(navigator.deviceMemory)<2)){
   status.textContent="Konversi MP3 lokal tidak tersedia di perangkat ini. FLAC asli tetap bisa diputar.";return;
  }
  const internal=new AbortController();job=internal;
  const signal=AbortSignal.any([internal.signal,AbortSignal.timeout(download?110000:50000)]);
  play.disabled=true;submit.disabled=true;rate.disabled=true;cancel.hidden=false;priorPhase="";
  try{
   source??=await verifiedFlac(signal,phase);
   if(!download){
    playUrl=URL.createObjectURL(new Blob([source],{type:"audio/flac"}));audio.src=playUrl;audio.hidden=false;
    status.textContent="FLAC asli siap. Tekan Putar pada pemutar di bawah judul.";return;
   }
   const blob=await encode(source,target,signal,phase);signal.throwIfAborted();
   if(disposed)return;
   clearSave();saveUrl=URL.createObjectURL(blob);
   const link=element("a");link.href=saveUrl;link.download="sintel_trailer-audio-"+target+"kbps.mp3";
   document.body.append(link);link.click();link.remove();
   revokeTimer=setTimeout(clearSave,60000);
   status.textContent="MP3 "+target+" kbps diserahkan ke browser. Cek daftar Unduhan untuk penyimpanan.";
  }catch(error){
   if(!disposed)status.textContent=internal.signal.aborted?"Proses dibatalkan.":
    signal.aborted?"Waktu proses habis. Coba lagi saat koneksi siap.":String(error?.message||"Audio belum siap.").slice(0,160);
  }finally{
   job=null;if(!disposed){
    play.disabled=!!playUrl;submit.disabled=!RATES.includes(Number(rate.value));rate.disabled=false;
    cancel.hidden=true;progress.hidden=true;progress.removeAttribute("value");
   }
  }
 }
 play.addEventListener("click",()=>void perform(false));
 submit.addEventListener("click",()=>void perform(true));
 return ()=>{
  disposed=true;job?.abort();source=null;clearSave();
  if(playUrl){audio.pause();audio.removeAttribute("src");audio.load();URL.revokeObjectURL(playUrl);playUrl=null;}
  card.remove();
 };
}
