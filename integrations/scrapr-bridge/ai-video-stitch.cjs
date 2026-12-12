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
const {spawn}=require("node:child_process");
const {pipeline}=require("node:stream/promises");
const {Readable,Transform}=require("node:stream");
const TTL=20*60*1000,MAX_CLIPS=8,MAX_INPUT_BYTES=85*1024*1024,MAX_OUTPUT_BYTES=330*1024*1024;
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
    ratio:data.ratio
   })
  });
  if(!response.ok)return false;
  const result=await response.json().catch(()=>null);
  return result?.ok===true&&result.authorized===true;
 }catch{return false;}finally{clearTimeout(timeout);}
}

function safePublicIp(ip){
 if(!net.isIP(ip))return false;
 if(net.isIP(ip)===4){
  const parts=ip.split(".").map(Number),a=parts[0],b=parts[1];
  return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===198&&[18,19].includes(b));
 }
 const norm=ip.toLowerCase();
 return !(norm==="::"||norm==="::1"||norm.startsWith("fc")||norm.startsWith("fd")||norm.startsWith("fe8")||norm.startsWith("fe9")||norm.startsWith("fea")||norm.startsWith("feb")||norm.startsWith("ff")||norm.startsWith("::ffff:"));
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
const LOCAL_MEDIA_PROTOCOLS="file,pipe";
function probeClip(file){
 return new Promise((resolve,reject)=>{
  const child=spawn("ffprobe",["-v","error","-protocol_whitelist",LOCAL_MEDIA_PROTOCOLS,"-f","mov",
   "-show_entries","stream=codec_type,duration,start_time:stream_disposition=attached_pic:format=duration","-of","json",file],
   {stdio:["ignore","pipe","ignore"]});
  let out="";
  const timer=setTimeout(()=>{child.kill("SIGKILL");reject(Error("VIDEO_SOURCE_PROBE_TIMEOUT"));},10000);
  child.stdout.on("data",chunk=>{
   out+=chunk.toString();
   if(out.length>32768){child.kill("SIGKILL");reject(Error("VIDEO_SOURCE_PROBE_TOO_LARGE"));}
  });
  child.on("error",()=>{clearTimeout(timer);reject(Error("VIDEO_PROBE_UNAVAILABLE"));});
  child.on("close",code=>{
   clearTimeout(timer);
   if(code!==0)return reject(Error("VIDEO_SOURCE_PROBE_FAILED"));
   try{
    const data=JSON.parse(out),streams=data.streams||[];
    const video=streams.find(s=>s.codec_type==="video"&&s.disposition?.attached_pic!==1),
      audio=streams.find(s=>s.codec_type==="audio");
    const seconds=Number(video?.duration)||Number(data.format?.duration);
    if(!video||!Number.isFinite(seconds)||seconds<=0||seconds>120)return reject(Error("VIDEO_SOURCE_DURATION_INVALID"));
    const rawOffset=(Number(audio?.start_time)||0)-(Number(video.start_time)||0);
    const offset=Number.isFinite(rawOffset)?Math.max(-seconds,Math.min(seconds,rawOffset)):0;
    resolve({seconds:Math.max(1,Math.round(seconds*30))/30,hasAudio:!!audio,offset});
   }catch{reject(Error("VIDEO_SOURCE_PROBE_INVALID"));}
  });
 });
}
function runFfmpeg(files,clips,target,ratio,job){
 return new Promise((resolve,reject)=>{
  const portrait=ratio==="9:16",square=ratio==="1:1",width=square?1024:portrait?720:1280,height=square?1024:portrait?1280:720;
  const scale="fps=30,scale="+width+":"+height+":force_original_aspect_ratio=decrease,"+
   "pad="+width+":"+height+":(ow-iw)/2:(oh-ih)/2,setsar=1,setpts=PTS-STARTPTS";
  const keepAudio=clips.some(clip=>clip.hasAudio);
  const transforms=files.map((file,i)=>"["+i+":V:0]"+scale+"[v"+i+"]");
  if(keepAudio)clips.forEach((clip,i)=>{
   // Each segment contributes the audio for its own video duration, never
   // bleeding into the following clip. Only missing/short audio is padded.
   const duration=clip.seconds.toFixed(6);
   const align=clip.offset<-.001?"atrim=start="+(-clip.offset).toFixed(6)+",asetpts=PTS-STARTPTS,":
    clip.offset>.001?"adelay="+Math.round(clip.offset*1000)+":all=1,":"";
   const audio=clip.hasAudio?"["+i+":a:0]asetpts=PTS-STARTPTS,aresample=48000,"+
    "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"+align+"apad,":
    "anullsrc=r=48000:cl=stereo,aformat=sample_fmts=fltp,";
   transforms.push(audio+"atrim=duration="+duration+",asetpts=PTS-STARTPTS[a"+i+"]");
  });
  const concat=files.map((_,i)=>"[v"+i+"]"+(keepAudio?"[a"+i+"]":"")).join("")+
   "concat=n="+files.length+":v=1:a="+(keepAudio?"1[outv][outa]":"0[outv]");
  const args=["-hide_banner","-loglevel","error","-nostdin","-y",
   ...files.flatMap(f=>["-protocol_whitelist",LOCAL_MEDIA_PROTOCOLS,"-f","mov","-i",f]),
   "-filter_complex",transforms.join(";")+";"+concat,
   "-map","[outv]",...(keepAudio?["-map","[outa]","-c:a","aac","-b:a","128k","-ar","48000","-ac","2"]:["-an"]),
   "-c:v","libx264","-preset","veryfast","-crf","27","-pix_fmt","yuv420p","-movflags","+faststart",
   "-progress","pipe:2","-nostats",target];
  const child=spawn("ffmpeg",args,{stdio:["ignore","ignore","pipe"]});
  let errors="";
  const timeout=setTimeout(()=>{child.kill("SIGKILL");reject(Error("VIDEO_ASSEMBLY_TIMEOUT"));},8*60*1000);
  child.stderr.on("data",chunk=>{
   const text=chunk.toString();errors=(errors+text).slice(-1000);
   // FFmpeg progress comes from completed frames/output timestamp.
   const elapsed=text.match(/out_time_ms=(\d+)/);
   if(elapsed){
    const seconds=Number(elapsed[1])/1000000;
    job.progress=Math.min(98,Math.round(100*seconds/(job.expectedSeconds||60)));
   }
  });
  child.on("error",error=>{clearTimeout(timeout);reject(error);});
  child.on("close",code=>{clearTimeout(timeout);code===0?resolve():reject(Error("FFMPEG_FAILED_"+code+"_"+errors.slice(-150)));});
 });
}
function createVideoStitchService({now=Date.now,trustedProxy=false,verifyProof=verifyWorkerProof}={}){
 const jobs=new Map(),attempts=new Map();
 let active=0;
 const sweep=()=>{
  for(const [id,job] of jobs){
   if(now()-job.createdAt<TTL||job.status==="processing")continue;
   if(job.dir)void fsp.rm(job.dir,{force:true,recursive:true}).catch(()=>{});
   jobs.delete(id);
  }
 };
 const timer=setInterval(sweep,60000);timer.unref?.();
 const launch=async job=>{
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),240000);
  try{
   job.dir=await fsp.mkdtemp(path.join(os.tmpdir(),"aryanzz-video-"));
   const files=[];
   for(let i=0;i<job.urls.length;i++){
    const target=path.join(job.dir,"clip-"+i+".mp4");
    await downloadVideo(job.urls[i],target,abort.signal);
    files.push(target);
    job.stage="Mengambil klip "+(i+1)+"/"+job.urls.length;
    job.progress=Math.round((i+1)/job.urls.length*15);
   }
   clearTimeout(timeout);
   job.stage="Menggabungkan klip dengan FFmpeg";
   job.output=path.join(job.dir,"aryanzz-video.mp4");
   const clips=[];
   for(const file of files)clips.push(await probeClip(file));
   await runFfmpeg(files,clips,job.output,job.ratio,job);
   const stat=await fsp.stat(job.output);
   if(stat.size<1000||stat.size>MAX_OUTPUT_BYTES)throw Error("VIDEO_ASSEMBLY_OUTPUT_INVALID");
   job.size=stat.size;job.progress=100;job.status="ready";job.stage="MP4 siap";
  }catch(error){
   job.status="failed";job.stage="Penyatuan gagal";
   job.error=String(error?.message||"VIDEO_ASSEMBLY_FAILED").slice(0,190);
  }finally{clearTimeout(timeout);active--;}
 };
 const publicJob=job=>({ok:job.status!=="failed",jobId:job.id,status:job.status,
  progress:job.progress,stage:job.stage,expectedSeconds:job.expectedSeconds,
  fileReady:job.status==="ready",size:job.size||null,error:job.error||null,expiresAt:job.createdAt+TTL});
 async function handle(req,res,url){
  if(url.pathname==="/ai/video/stitch"&&req.method==="POST"){
   if(active>=1)return respond(res,429,{ok:false,error:"Penggabung video sedang sibuk; proses sebelumnya masih berjalan."});
   // The tokenless bridge is still Internet-accessible: bound failed proof
   // attempts per socket IP before making a Cloudflare verification request.
   const ip=String(req.socket?.remoteAddress||"unknown").slice(0,80);
   let attempt=attempts.get(ip)||{start:now(),count:0};
   if(now()-attempt.start>60000)attempt={start:now(),count:0};
   attempt.count++;attempts.set(ip,attempt);
   if(attempts.size>1500)attempts.clear();
   if(attempt.count>12)return respond(res,429,{ok:false,error:"Batas otorisasi video tercapai."});
   let raw="";for await(const chunk of req){raw+=chunk.toString();if(raw.length>19000)return respond(res,413,{ok:false,error:"Terlalu banyak data."});}
   let data;try{data=JSON.parse(raw);}catch{return respond(res,400,{ok:false,error:"JSON tidak valid."});}
   const urls=Array.isArray(data.urls)?data.urls:[];
   if(urls.length<2||urls.length>MAX_CLIPS||urls.some(x=>typeof x!=="string"))
    return respond(res,400,{ok:false,error:"Diperlukan 2–8 klip video resmi."});
   if(!["9:16","16:9","1:1"].includes(data.ratio))return respond(res,400,{ok:false,error:"Rasio tidak didukung."});
   if(!trustedProxy){
    if(!/^[0-9a-f]{64}$/.test(String(data.authorizationToken||"")))
     return respond(res,403,{ok:false,code:"STITCH_PROOF_REQUIRED",error:"Diperlukan otorisasi video satu kali dari akun ARYANZZ."});
    if(!await verifyProof({authorizationToken:data.authorizationToken,urls,ratio:data.ratio,duration:Number(data.duration)}))
     return respond(res,403,{ok:false,code:"STITCH_PROOF_DENIED",error:"Izin penggabungan video kedaluwarsa, salah, atau sudah digunakan."});
   }
   if(!(await Promise.all(urls.map(safeUrl))).every(Boolean))
    return respond(res,400,{ok:false,error:"Domain video keluaran AI belum diizinkan di server penyatuan."});
   const id=randomUUID(),job={id,urls,ratio:data.ratio,expectedSeconds:Number(data.duration)||urls.length*20,
    createdAt:now(),status:"processing",progress:0,stage:"Menyiapkan klip",size:null};
   jobs.set(id,job);active++;void launch(job);
   return respond(res,202,publicJob(job));
  }
  const match=url.pathname.match(/^\/ai\/video\/stitch\/([a-f0-9-]{36})(?:\/(file))?$/);
  if(!match||req.method!=="GET")return false;
  const job=jobs.get(match[1]);
  if(!job)return respond(res,404,{ok:false,error:"Hasil video tidak ditemukan atau telah kedaluwarsa."});
  if(match[2]==="file"){
   if(job.status!=="ready"||!job.output)return respond(res,409,{ok:false,error:"Video belum selesai digabung."});
   res.writeHead(200,{"content-type":"video/mp4","content-length":String(job.size),
    "content-disposition":'attachment; filename="aryanzz-ai-video.mp4"',"cache-control":"private,no-store",
    "x-content-type-options":"nosniff"});
   const stream=fs.createReadStream(job.output);
   stream.on("error",()=>res.destroy());
   stream.pipe(res);return;
  }
  return respond(res,job.status==="failed"?502:200,publicJob(job));
 }
 return {handle,publicJob,proofEnabled:!trustedProxy};
}
module.exports={createVideoStitchService,safePublicIp,verifyWorkerProof};
