"use strict";
/* Trusted-bridge only: assemble genuine AI-generated short MP4 clips using
 * FFmpeg. The frontend cannot submit arbitrary URLs to this service: only the
 * authenticated Cloudflare Worker with its Scrapr token can access it. */
const fs=require("node:fs");
const fsp=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const dns=require("node:dns/promises");
const net=require("node:net");
const {randomUUID}=require("node:crypto");
const {createMediaObjectStore}=require("./media-object-store.cjs");
const {spawn}=require("node:child_process");
const {pipeline}=require("node:stream/promises");
const {Readable,Transform}=require("node:stream");
const TTL=7*24*60*60*1000,MAX_CLIPS=8,MAX_QUEUE=2,MAX_INPUT_BYTES=85*1024*1024,MAX_OUTPUT_BYTES=330*1024*1024;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
// Railway never receives a user's cookie or the upstream AI provider key.
// A Cloudflare-issued, single-use authorization must match the exact clip list.
// No unverified browser-supplied URLs may reach the downloader/FFmpeg process.
const VERIFY_URL="https://aryanzz-donwloader.aryanz.workers.dev/api/ai/video/stitch/verify";
async function verifyWorkerProof(data,{fetcher=fetch}={}){
 const authorizationToken=String(data?.authorizationToken||"");
 if(!/^[a-f0-9]{64}$/.test(authorizationToken))return false;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetcher(VERIFY_URL,{
   method:"POST",redirect:"error",cache:"no-store",signal:controller.signal,
   headers:{"content-type":"application/json","accept":"application/json"},
   body:JSON.stringify({
    authorizationToken,
    urls:data.urls,
    duration:Number(data.duration),
    ratio:data.ratio,
    clipDurations:data.clipDurations
   })
  });
  if(!response.ok)return false;
  const result=await response.json().catch(()=>null);
  return result?.ok===true&&result.authorized===true;
 }catch{return false;}finally{clearTimeout(timeout);}
}

function safePublicIp(ip){
 const family=net.isIP(ip);if(!family)return false;
 if(family===4){
  const [a,b,c]=ip.split(".").map(Number);
  const privateOrSpecial=a===0||a===10||a===127||a>=224||
   a===169&&b===254||a===172&&b>=16&&b<=31||
   a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99)||
   a===100&&b>=64&&b<=127||
   a===198&&([18,19].includes(b)||b===51&&c===100)||
   a===203&&b===0&&c===113;
  return !privateOrSpecial;
 }
 const parts=ip.toLowerCase().split(":");
 const first=parseInt(parts[0]||"0",16),second=parseInt(parts[1]||"0",16);
 // Only global-unicast 2000::/3 is accepted. This excludes unspecified,
 // loopback, mapped IPv4, ULA, link-local, multicast and transition ranges.
 if(!Number.isFinite(first)||first<0x2000||first>0x3fff)return false;
 if(first===0x2001&&(second<=0x01ff||second===0x0db8||second===0x0010||second===0x0020))return false;
 if(first===0x2002)return false;
 return true;
}
async function safeUrl(value){
 let url;try{url=new URL(String(value||""));}catch{return null;}
 if(url.protocol!=="https:"||url.port||url.username||url.password||url.href.length>2400)return null;
 const host=url.hostname.toLowerCase().replace(/\.$/,"");
 if(!host.includes(".")||host==="localhost"||host.endsWith(".local")||host.endsWith(".internal")||net.isIP(host))return null;
 // Trust only the hostnames configured for actual video inference output.
 // Prevent the bridge from becoming a general-purpose URL fetcher.
 const configured=String(process.env.ARYANZZ_VIDEO_SOURCE_HOSTS||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
 const defaults=["r2.dev","cloudflarestorage.com","aig.cloudflare.com","replicate.delivery","fal.media","fal.ai","vidgen.x.ai"];
 const allowed=configured.length?configured:defaults;
 if(!allowed.some(d=>host===d||host.endsWith("."+d)))return null;
 const addresses=await dns.lookup(host,{all:true,verbatim:true}).catch(()=>[]);
 if(!addresses.length||addresses.some(x=>!safePublicIp(x.address)))return null;
 return url;
}
function respond(res,status,data){
 res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
  "x-content-type-options":"nosniff"});res.end(JSON.stringify(data));
}
async function downloadVideo(url,dest,signal){
 let next=await safeUrl(url);if(!next)throw Error("VIDEO_SOURCE_HOST_UNTRUSTED");
 for(let hop=0;hop<3;hop++){
  const res=await fetch(next.href,{headers:{accept:"video/*,application/octet-stream"},
   redirect:"manual",signal,cache:"no-store"});
  if(res.status>=300&&res.status<400){
   const location=res.headers.get("location");await res.body?.cancel?.();
   next=location?await safeUrl(new URL(location,next).href):null;
   if(!next)throw Error("VIDEO_SOURCE_REDIRECT_UNSAFE");
   continue;
  }
  if(!res.ok||!res.body)throw Error("VIDEO_SOURCE_HTTP_"+res.status);
  const type=String(res.headers.get("content-type")||"").toLowerCase();
  if(/text\/html|application\/json|application\/xml/.test(type))throw Error("VIDEO_SOURCE_BAD_MIME");
  let received=0;
  const limiter=new Transform({transform(chunk,encoding,done){
   received+=chunk.length;
   done(received>MAX_INPUT_BYTES?Error("VIDEO_SOURCE_TOO_LARGE"):null,chunk);
  }});
  await pipeline(Readable.fromWeb(res.body),limiter,fs.createWriteStream(dest,{flags:"wx",mode:0o600}),{signal});
  if(received<1000)throw Error("VIDEO_SOURCE_EMPTY");
  return received;
 }
 throw Error("VIDEO_SOURCE_TOO_MANY_REDIRECTS");
}
const RATIO_DIMENSIONS=Object.freeze({
 "16:9":[1280,720],"9:16":[720,1280],"1:1":[1024,1024],
 "4:3":[1024,768],"3:4":[768,1024],"3:2":[1200,800],"2:3":[800,1200]
});
function probeClip(file){
 return new Promise((resolve,reject)=>{
  const child=spawn("ffprobe",["-v","error","-show_entries","format=duration:stream=codec_type,duration,width,height","-of","json",file],{stdio:["ignore","pipe","pipe"]});
  let output="",errors="";
  child.stdout.on("data",chunk=>{output=(output+chunk.toString()).slice(-64000);});
  child.stderr.on("data",chunk=>{errors=(errors+chunk.toString()).slice(-2000);});
  child.on("error",reject);
  child.on("close",code=>{
   if(code!==0)return reject(Error("FFPROBE_FAILED_"+code+"_"+errors.slice(-180)));
   try{
    const data=JSON.parse(output),streams=Array.isArray(data.streams)?data.streams:[];
    const video=streams.find(stream=>stream.codec_type==="video");
    const streamDuration=Number(video?.duration),formatDuration=Number(data.format?.duration);
    const duration=Number.isFinite(streamDuration)&&streamDuration>0?streamDuration:formatDuration;
    if(!video||!Number.isFinite(duration)||duration<0.5)throw Error("VIDEO_CLIP_METADATA_INVALID");
    resolve({duration,width:Number(video.width)||0,height:Number(video.height)||0,hasAudio:streams.some(stream=>stream.codec_type==="audio")});
   }catch(error){reject(error);}
  });
 });
}
function buildFfmpegArgs(files,target,ratio,job,clips){
 const [baseWidth,baseHeight]=RATIO_DIMENSIONS[ratio]||RATIO_DIMENSIONS["16:9"];
 const [ratioWidth,ratioHeight]=(RATIO_DIMENSIONS[ratio]?ratio.split(":").map(Number):[16,9]);
 const sourceLongEdge=Math.max(0,...clips.map(clip=>Math.max(Number(clip.width)||0,Number(clip.height)||0)));
 const longEdge=Math.min(1920,Math.max(baseWidth,baseHeight,sourceLongEdge));
 const even=value=>Math.max(2,Math.round(value/2)*2);
 const width=even(ratioWidth>=ratioHeight?longEdge:longEdge*ratioWidth/ratioHeight);
 const height=even(ratioWidth>=ratioHeight?longEdge*ratioHeight/ratioWidth:longEdge);
 const filters=[],silentInputs=[];let silentIndex=files.length;
 for(let i=0;i<files.length;i++){
  const expected=clips[i].expectedDuration,actual=clips[i].duration;
  const padDuration=Math.max(0,expected-actual);
  const pad=padDuration>0.001?"tpad=stop_mode=clone:stop_duration="+padDuration+",":"";
  const scale="fps=30,settb=AVTB,scale="+width+":"+height+":force_original_aspect_ratio=decrease,"+
   "pad="+width+":"+height+":(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p";
  filters.push("["+i+":v:0]setpts=PTS-STARTPTS,"+pad+"trim=duration="+expected+","+scale+"[v"+i+"]");
  let audioInput=i;
  if(!clips[i].hasAudio){
   audioInput=silentIndex++;
   silentInputs.push("-f","lavfi","-t",String(expected),"-i","anullsrc=channel_layout=stereo:sample_rate=48000");
  }
  const audio=clips[i].hasAudio?
   "aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,apad=whole_dur="+expected+",atrim=duration="+expected:
   "aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,atrim=duration="+expected;
  filters.push("["+audioInput+":a:0]"+audio+"[a"+i+"]");
 }
 const concat=files.map((_,i)=>"[v"+i+"][a"+i+"]").join("")+
  "concat=n="+files.length+":v=1:a=1[outv][outa]";
 return ["-hide_banner","-loglevel","error","-y",
  ...files.flatMap(file=>["-i",file]),...silentInputs,
  "-filter_complex",filters.join(";")+";"+concat,
  "-map","[outv]","-map","[outa]","-c:v","libx264","-preset","veryfast",
  "-crf","23","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-ar","48000","-ac","2",
  "-t",String(job.expectedSeconds),"-movflags","+faststart",
  "-progress","pipe:2","-nostats",target];
}
function ffmpegProgressPercent(output,expectedSeconds){
 const matches=[...String(output||"").matchAll(/(?:^|\n)out_time_ms=(\d+)/g)];
 const total=Number(expectedSeconds);
 if(!matches.length||!Number.isFinite(total)||total<=0)return null;
 const seconds=Number(matches[matches.length-1][1])/1000000;
 if(!Number.isFinite(seconds))return null;
 return Math.max(0,Math.min(98,Math.round(seconds/total*100)));
}
function runFfmpeg(files,target,ratio,job,clips){
 return new Promise((resolve,reject)=>{
  const args=buildFfmpegArgs(files,target,ratio,job,clips);
  const child=spawn("ffmpeg",args,{stdio:["ignore","ignore","pipe"]});
  let errors="",progressBuffer="";
  const timeout=setTimeout(()=>{child.kill("SIGKILL");reject(Error("VIDEO_ASSEMBLY_TIMEOUT"));},8*60*1000);
  child.stderr.on("data",chunk=>{
   const text=chunk.toString();errors=(errors+text).slice(-1000);
   progressBuffer=(progressBuffer+text).slice(-8192);
   const next=ffmpegProgressPercent(progressBuffer,job.expectedSeconds||60);
   if(next!==null)job.progress=Math.max(job.progress,next);
  });
  child.on("error",error=>{clearTimeout(timeout);reject(error);});
  child.on("close",code=>{clearTimeout(timeout);code===0?resolve():reject(Error("FFMPEG_FAILED_"+code+"_"+errors.slice(-150)));});
 });
}
function createVideoStitchService({
 now=Date.now,trustedProxy=false,verifyProof=verifyWorkerProof,safeUrlCheck=safeUrl,
 downloadVideoFile=downloadVideo,probeClipFile=probeClip,runFfmpegJob=runFfmpeg,
 storageRoot=process.env.ARYANZZ_MEDIA_STORAGE_DIR||path.join(os.tmpdir(),"aryanzz-media"),
 objectStore=undefined
}={}){
 const root=path.resolve(storageRoot),mediaStore=objectStore===undefined?createMediaObjectStore(process.env):objectStore;
 const jobs=new Map(),attempts=new Map(),queue=[];
 let active=0,indexWrite=Promise.resolve();
 const capacity=()=>({activeJobs:active,queuedJobs:queue.length,maxConcurrentJobs:1,
  maxQueuedJobs:MAX_QUEUE,queueAvailable:queue.length<MAX_QUEUE});
 const recordOf=job=>({id:job.id,urls:job.urls,ratio:job.ratio,clipDurations:job.clipDurations,
  expectedSeconds:job.expectedSeconds,createdAt:job.createdAt,status:job.status,
  progress:job.progress,stage:job.stage,size:job.size||null,error:job.error||null,
  storageKey:job.storageKey||null});
 const persistIndex=()=>{
  const write=()=>mediaStore.saveIndex([...jobs.values()].map(recordOf));
  indexWrite=indexWrite.then(write,write);return indexWrite;
 };
 const persistJob=async job=>{
  if(mediaStore)return persistIndex();
  const dir=job.dir||path.join(root,job.id);
  await fsp.mkdir(dir,{recursive:true,mode:0o700});job.dir=dir;
  const temporary=path.join(dir,"job.json.tmp-"+randomUUID());
  await fsp.writeFile(temporary,JSON.stringify(recordOf(job)),{encoding:"utf8",mode:0o600,flag:"wx"});
  await fsp.rename(temporary,path.join(dir,"job.json"));
 };
 const storageStatus=async()=>{
  const minFreeBytes=MAX_OUTPUT_BYTES+32*1024*1024;
  const minTempFreeBytes=MAX_CLIPS*MAX_INPUT_BYTES+MAX_OUTPUT_BYTES+64*1024*1024;
  let tempFreeBytes=0;
  try{const temp=await fsp.statfs(os.tmpdir());tempFreeBytes=Number(temp.bavail)*Number(temp.bsize);}catch{}
  if(mediaStore){
   try{
    const stored=mediaStore.storageStatus(minFreeBytes);
    return {...stored,available:stored.available&&tempFreeBytes>=minTempFreeBytes,
     tempFreeBytes,minTempFreeBytes,minFreeBytes,retentionSeconds:TTL/1000};
   }catch{return {persistent:false,available:false,freeBytes:0,tempFreeBytes,minTempFreeBytes,minFreeBytes,retentionSeconds:TTL/1000};}
  }
  try{
   const stats=await fsp.statfs(root),freeBytes=Number(stats.bavail)*Number(stats.bsize);
   const configured=String(process.env.ARYANZZ_MEDIA_STORAGE_DIR||"").trim();
   return {persistent:!!configured&&path.resolve(configured)===root,
    available:Number.isFinite(freeBytes)&&freeBytes>=minTempFreeBytes,freeBytes,
    tempFreeBytes,minTempFreeBytes,minFreeBytes,retentionSeconds:TTL/1000};
  }catch{return {persistent:false,available:false,freeBytes:0,tempFreeBytes,minTempFreeBytes,minFreeBytes,retentionSeconds:TTL/1000};}
 };
 const persistIndexQuietly=()=>{if(mediaStore)void persistIndex().catch(()=>{});};
 const sweep=async()=>{
  let changed=false;
  for(const [id,job] of jobs){
   if(now()-job.createdAt<TTL||job.status==="processing")continue;
   if(job.status==="queued"){
    const index=queue.indexOf(job);if(index>=0)queue.splice(index,1);
   }
   if(mediaStore&&job.storageKey)await mediaStore.deleteVideo(job.storageKey,job.size||0).catch(()=>{});
   if(job.dir)await fsp.rm(job.dir,{force:true,recursive:true}).catch(()=>{});
   jobs.delete(id);changed=true;
  }
  if(changed)persistIndexQuietly();
 };
 const timer=setInterval(()=>{void sweep().catch(()=>{});},60000);timer.unref?.();
 const launch=async job=>{
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),240000);
  try{
   if(job.resume&&!mediaStore&&job.dir)await fsp.rm(job.dir,{force:true,recursive:true});
   job.resume=false;
   if(mediaStore)job.dir=await fsp.mkdtemp(path.join(os.tmpdir(),"aryanzz-video-"));
   else await fsp.mkdir(job.dir||path.join(root,job.id),{recursive:true,mode:0o700});
   if(!job.dir)job.dir=path.join(root,job.id);
   job.output=path.join(job.dir,"aryanzz-video.mp4");
   job.status="processing";job.stage="Menyiapkan klip";job.progress=Math.max(0,job.progress||0);
   await persistJob(job);
   const files=[],clips=[];
   for(let i=0;i<job.urls.length;i++){
    const target=path.join(job.dir,"clip-"+i+".mp4");
    await downloadVideoFile(job.urls[i],target,abort.signal);
    const media=await probeClipFile(target),expectedDuration=job.clipDurations[i];
    if(media.duration<expectedDuration-0.75)throw Error("VIDEO_CLIP_DURATION_MISMATCH");
    files.push(target);clips.push({...media,expectedDuration});
    job.stage="Mengambil dan memeriksa klip "+(i+1)+"/"+job.urls.length;
    job.progress=Math.round((i+1)/job.urls.length*15);
    await persistJob(job);
   }
   clearTimeout(timeout);
   job.stage="Menggabungkan video dan audio dengan FFmpeg";await persistJob(job);
   await runFfmpegJob(files,job.output,job.ratio,job,clips);
   const [stat,finalMedia]=await Promise.all([fsp.stat(job.output),probeClipFile(job.output)]);
   if(stat.size<1000||stat.size>MAX_OUTPUT_BYTES)throw Error("VIDEO_ASSEMBLY_OUTPUT_INVALID");
   if(!finalMedia.hasAudio||Math.abs(finalMedia.duration-job.expectedSeconds)>0.75)
    throw Error("VIDEO_ASSEMBLY_DURATION_OR_AUDIO_INVALID");
   job.size=stat.size;
   if(mediaStore){
    job.storageKey="videos/"+job.id+".mp4";
    await mediaStore.uploadVideo(job.storageKey,job.output,job.size,{jobid:job.id});
    job.output=null;
   }
   job.progress=100;job.status="ready";job.stage="MP4 siap";job.error=null;
   await persistJob(job);
  }catch(error){
   if(mediaStore&&job.storageKey){
    await mediaStore.deleteVideo(job.storageKey,job.size||0).catch(()=>{});
    job.storageKey=null;job.size=null;
   }
   job.status="failed";job.stage="Penyatuan gagal";
   job.error=String(error?.message||"VIDEO_ASSEMBLY_FAILED").slice(0,190);
   await persistJob(job).catch(()=>{});
  }finally{
   clearTimeout(timeout);active--;
   if(mediaStore&&job.dir)await fsp.rm(job.dir,{force:true,recursive:true}).catch(()=>{});
   if(mediaStore)job.dir=null;
   startNext();
  }
 };
 const startNext=()=>{
  if(active>=1)return;
  while(queue.length){
   const job=queue.shift();
   if(!job||job.status!=="queued"||jobs.get(job.id)!==job)continue;
   if(now()-job.createdAt>=TTL){
    jobs.delete(job.id);if(job.dir)void fsp.rm(job.dir,{force:true,recursive:true}).catch(()=>{});
    if(mediaStore&&job.storageKey)void mediaStore.deleteVideo(job.storageKey,job.size||0).catch(()=>{});
    if(!mediaStore&&job.dir)void fsp.rm(job.dir,{force:true,recursive:true}).catch(()=>{});
    persistIndexQuietly();continue;
   }
   active++;job.status="processing";job.stage=job.resume?"Memulihkan pekerjaan setelah server dimulai ulang":"Menyiapkan klip";
   void launch(job);return;
  }
 };
 const loadPersistedJobs=async()=>{
  let records=[];
  if(mediaStore){
   records=await mediaStore.init();
  }else{
   await fsp.mkdir(root,{recursive:true,mode:0o700});
   const entries=await fsp.readdir(root,{withFileTypes:true});
   for(const entry of entries){
    if(!entry.isDirectory()||!UUID.test(entry.name))continue;
    const dir=path.join(root,entry.name);
    try{records.push(JSON.parse(await fsp.readFile(path.join(dir,"job.json"),"utf8")));}
    catch{await fsp.rm(dir,{recursive:true,force:true}).catch(()=>{});}
   }
  }
  let changed=false;
  for(const record of records){
   const valid=record&&UUID.test(record.id||"")&&Array.isArray(record.urls)&&
    record.urls.length>=2&&record.urls.length<=MAX_CLIPS&&record.urls.every(x=>typeof x==="string")&&
    Array.isArray(record.clipDurations)&&record.clipDurations.length===record.urls.length&&
    record.clipDurations.every(x=>Number.isInteger(x)&&x>=1&&x<=15)&&
    Number.isInteger(record.expectedSeconds)&&record.expectedSeconds>=16&&record.expectedSeconds<=120&&
    record.clipDurations.reduce((sum,value)=>sum+value,0)===record.expectedSeconds&&
    Object.prototype.hasOwnProperty.call(RATIO_DIMENSIONS,record.ratio)&&
    Number.isFinite(record.createdAt)&&["queued","processing","ready","failed"].includes(record.status);
   if(!valid){
    if(mediaStore&&typeof record?.storageKey==="string"&&/^videos\/[a-f0-9-]{36}\.mp4$/i.test(record.storageKey))
     await mediaStore.deleteVideo(record.storageKey,record.size||0).catch(()=>{});
    else if(!mediaStore&&UUID.test(record?.id||""))
     await fsp.rm(path.join(root,record.id),{recursive:true,force:true}).catch(()=>{});
    changed=true;continue;
   }
   if(now()-record.createdAt>=TTL){
    if(mediaStore&&record.storageKey)await mediaStore.deleteVideo(record.storageKey,record.size||0).catch(()=>{});
    else if(!mediaStore)await fsp.rm(path.join(root,record.id),{recursive:true,force:true}).catch(()=>{});
    changed=true;continue;
   }
   const job={...record,size:Number(record.size)||null,dir:mediaStore?null:path.join(root,record.id),
    output:mediaStore?null:path.join(root,record.id,"aryanzz-video.mp4")};
   if(record.status==="ready"){
    try{
     if(mediaStore){
      if(record.storageKey!=="videos/"+record.id+".mp4"||!Number.isInteger(job.size)||job.size<1000||job.size>MAX_OUTPUT_BYTES)
       throw Error("VIDEO_OBJECT_METADATA_INVALID");
      const head=await mediaStore.headVideo(record.storageKey);
      if(Number(head.ContentLength)!==job.size)throw Error("VIDEO_OBJECT_SIZE_MISMATCH");
     }else{
      const stat=await fsp.stat(job.output),media=await probeClipFile(job.output);
      if(stat.size<1000||stat.size>MAX_OUTPUT_BYTES||!media.hasAudio||
       Math.abs(media.duration-job.expectedSeconds)>0.75)throw Error("VIDEO_OUTPUT_INVALID_AFTER_RESTART");
      job.size=stat.size;job.progress=100;job.stage="MP4 siap";
     }
    }catch{
     if(mediaStore&&record.storageKey)await mediaStore.deleteVideo(record.storageKey,job.size||0).catch(()=>{});
     job.status="failed";job.error="VIDEO_OUTPUT_MISSING_AFTER_RESTART";job.stage="Hasil MP4 tidak dapat dipulihkan";
     job.storageKey=null;changed=true;
    }
    jobs.set(job.id,job);continue;
   }
   if(record.status==="queued"||record.status==="processing"){
    job.status="queued";job.progress=0;job.stage="Melanjutkan pekerjaan setelah server dimulai ulang";
    job.resume=true;jobs.set(job.id,job);queue.push(job);changed=true;continue;
   }
   jobs.set(job.id,job);
  }
  if(mediaStore)await persistIndex();
  startNext();
 };
 const ready=loadPersistedJobs();
 const publicJob=job=>({ok:job.status!=="failed",jobId:job.id,status:job.status,
  progress:job.progress,stage:job.stage,expectedSeconds:job.expectedSeconds,
  queuePosition:job.status==="queued"?Math.max(1,queue.indexOf(job)+1):null,
  fileReady:job.status==="ready",size:job.size||null,error:job.error||null,expiresAt:job.createdAt+TTL});
 const handle=async(req,res,url)=>{
  try{await ready;}catch{
   return respond(res,503,{ok:false,code:"VIDEO_STORAGE_UNAVAILABLE",error:"Penyimpanan video Railway belum siap."});
  }
  if(url.pathname==="/ai/video/stitch"&&req.method==="POST"){
   if(queue.length>=MAX_QUEUE)return respond(res,429,{ok:false,error:"Antrean FFmpeg penuh. Coba lagi setelah pekerjaan lain selesai."});
   const storage=await storageStatus();
   if(!storage.available)return respond(res,507,{ok:false,code:"VIDEO_STORAGE_CAPACITY_LOW",error:"Penyimpanan video hampir penuh. Hasil lama harus kedaluwarsa sebelum pekerjaan baru diterima."});
   const ip=String(req.socket?.remoteAddress||"unknown").slice(0,80);
   let attempt=attempts.get(ip)||{start:now(),count:0};
   if(now()-attempt.start>60000)attempt={start:now(),count:0};
   attempt.count++;attempts.set(ip,attempt);
   if(attempt.count>12)return respond(res,429,{ok:false,error:"Batas otorisasi video tercapai."});
   let raw="";for await(const chunk of req){raw+=chunk.toString();if(raw.length>19000)return respond(res,413,{ok:false,error:"Terlalu banyak data."});}
   let data;try{data=JSON.parse(raw);}catch{return respond(res,400,{ok:false,error:"JSON tidak valid."});}
   const urls=Array.isArray(data.urls)?data.urls:[];
   if(urls.length<2||urls.length>MAX_CLIPS||urls.some(x=>typeof x!=="string"))
    return respond(res,400,{ok:false,error:"Diperlukan 2–8 klip video resmi."});
   if(!Object.prototype.hasOwnProperty.call(RATIO_DIMENSIONS,data.ratio))return respond(res,400,{ok:false,error:"Rasio tidak didukung."});
   const duration=Number(data.duration),clipDurations=Array.isArray(data.clipDurations)?data.clipDurations:[];
   if(!Number.isInteger(duration)||duration<16||duration>120||clipDurations.length!==urls.length||
    clipDurations.some(value=>!Number.isInteger(value)||value<1||value>15)||
    clipDurations.reduce((sum,value)=>sum+value,0)!==duration)
    return respond(res,400,{ok:false,error:"Durasi setiap segmen harus 1–15 detik dan totalnya harus sama dengan durasi video."});
   if(urls.length!==Math.ceil(duration/15))
    return respond(res,400,{ok:false,error:"Jumlah klip tidak sesuai dengan durasi yang diminta."});
   if(!trustedProxy){
    if(!/^[0-9a-f]{64}$/.test(String(data.authorizationToken||"")))
     return respond(res,403,{ok:false,code:"STITCH_PROOF_REQUIRED",error:"Diperlukan otorisasi video satu kali dari akun ARYANZZ."});
    if(!await verifyProof({authorizationToken:data.authorizationToken,urls,ratio:data.ratio,duration,clipDurations}))
     return respond(res,403,{ok:false,code:"STITCH_PROOF_DENIED",error:"Izin penggabungan video kedaluwarsa, salah, atau sudah digunakan."});
   }
   if(!(await Promise.all(urls.map(safeUrlCheck))).every(Boolean))
    return respond(res,400,{ok:false,error:"Domain video keluaran AI belum diizinkan di server penyatuan."});
   if(queue.length>=MAX_QUEUE)return respond(res,429,{ok:false,error:"Antrean FFmpeg baru saja penuh. Klip tetap aman; coba kirim ulang."});
   const id=randomUUID(),job={id,urls,ratio:data.ratio,clipDurations,expectedSeconds:duration,
    createdAt:now(),status:"queued",progress:0,stage:"Menunggu giliran FFmpeg",size:null,
    dir:mediaStore?null:path.join(root,id),resume:false,storageKey:null};
   jobs.set(id,job);
   try{await persistJob(job);}catch{
    jobs.delete(id);return respond(res,503,{ok:false,code:"VIDEO_JOB_PERSIST_FAILED",error:"Pekerjaan video tidak dapat disimpan secara aman."});
   }
   queue.push(job);startNext();
   return respond(res,202,publicJob(job));
  }
  const match=url.pathname.match(/^\/ai\/video\/stitch\/([a-f0-9-]{36})(?:\/(file))?$/);
  if(!match||req.method!=="GET")return false;
  const job=jobs.get(match[1]);
  if(!job)return respond(res,404,{ok:false,error:"Hasil video tidak ditemukan atau telah kedaluwarsa."});
  if(match[2]==="file"){
   if(job.status!=="ready")return respond(res,409,{ok:false,error:"Video belum selesai digabung."});
   if(mediaStore&&job.storageKey){
    let stored;
    try{stored=await mediaStore.getVideo(job.storageKey);}catch{return respond(res,410,{ok:false,error:"File MP4 tidak lagi tersedia."});}
    if(mediaStore.usageNeedsFlush?.())await persistIndex().catch(()=>{});
    const length=Number(stored.ContentLength||job.size||0);
    if(!stored.Body||length!==job.size||length<1000||length>MAX_OUTPUT_BYTES){
     await stored.Body?.destroy?.();return respond(res,410,{ok:false,error:"File MP4 tidak lagi tersedia atau berubah."});
    }
    res.writeHead(200,{"content-type":"video/mp4","content-length":String(length),
     "content-disposition":'attachment; filename="aryanzz-ai-video.mp4"',"cache-control":"private,no-store",
     "x-content-type-options":"nosniff"});
    stored.Body.on?.("error",()=>res.destroy());stored.Body.pipe(res);return;
   }
   if(!job.output)return respond(res,410,{ok:false,error:"File MP4 tidak lagi tersedia."});
   let stat;try{stat=await fsp.stat(job.output);}catch{return respond(res,410,{ok:false,error:"File MP4 tidak lagi tersedia."});}
   if(stat.size!==job.size||stat.size<1000||stat.size>MAX_OUTPUT_BYTES)
    return respond(res,410,{ok:false,error:"File MP4 tidak lagi tersedia atau berubah."});
   res.writeHead(200,{"content-type":"video/mp4","content-length":String(job.size),
    "content-disposition":'attachment; filename="aryanzz-ai-video.mp4"',"cache-control":"private,no-store",
    "x-content-type-options":"nosniff"});
   const stream=fs.createReadStream(job.output);
   stream.on("error",()=>res.destroy());stream.pipe(res);return;
  }
  return respond(res,job.status==="failed"?502:200,publicJob(job));
 };
 const dispose=async()=>{clearInterval(timer);};
 return {handle,publicJob,capacity,storageStatus,ready,dispose,proofEnabled:!trustedProxy};
}
module.exports={createVideoStitchService,safePublicIp,verifyWorkerProof,probeClip,buildFfmpegArgs,ffmpegProgressPercent};
