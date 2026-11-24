"use strict";
/* Local, explicitly labelled creative fallback. Never impersonate a premium
   generative video/music model. Bounded, original, ephemeral FFmpeg outputs. */
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process");
const {randomUUID,createHash}=require("node:crypto");
const ROOT=path.join(os.tmpdir(),"aryanzz-original-fallback");
const TTL=10*60*1000,MAX_BYTES=28*1024*1024;
const UUID=/^[a-f0-9-]{36}$/;
const success=(res,code,data)=>{res.writeHead(code,{"content-type":"application/json; charset=utf-8",
  "cache-control":"no-store","x-content-type-options":"nosniff"});res.end(JSON.stringify(data));return true;};
function command(program,args,ms=60000){
 return new Promise((resolve,reject)=>{
  const child=spawn(program,args,{stdio:["ignore","ignore","pipe"]});
  let stderr="",done=false;
  const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve();};
  const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Error("Pemrosesan media cadangan melebihi batas waktu."));},ms);
  child.stderr.on("data",part=>{stderr=(stderr+part.toString()).slice(-800);});
  child.on("error",()=>finish(Error(program+" tidak tersedia di server.")));
  child.on("close",code=>finish(code===0?null:Error("Generator media cadangan gagal: "+stderr.slice(-180))));
 });
}
function makeMusicWav(output,prompt,duration=20){
 const rate=22050,count=duration*rate,pcm=Buffer.allocUnsafe(44+count*2);
 pcm.write("RIFF",0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write("WAVEfmt ",8);
 pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);
 pcm.writeUInt32LE(rate,24);pcm.writeUInt32LE(rate*2,28);pcm.writeUInt16LE(2,32);
 pcm.writeUInt16LE(16,34);pcm.write("data",36);pcm.writeUInt32LE(count*2,40);
 const words=String(prompt||"");
 const seed=createHash("sha256").update(words).digest().readUInt16BE(0);
 const bpm=/(?:cepat|enerjik|upbeat|edm|dance|semangat)/i.test(words)?132:
  /(?:tenang|sedih|santai|slow|relax|ambient|romantis)/i.test(words)?84:108;
 const beat=60/bpm,roots=[220,164.81,196,146.83],offset=seed%7;
 for(let i=0;i<count;i++){
  const t=i/rate,b=t/beat,step=Math.floor(b),bar=Math.floor(b/4)%4;
  const root=roots[bar]*Math.pow(2,offset/12);
  const chord=Math.sin(2*Math.PI*root*t)*.17+
   Math.sin(2*Math.PI*root*1.25*t)*.13+
   Math.sin(2*Math.PI*root*1.5*t)*.13;
  const sub=Math.sin(2*Math.PI*(root/2)*t)*.13;
  const arps=[1,1.25,1.5,2,1.5,1.25,2,1.5];
  const note=root*arps[step%arps.length];
  const within=(b-Math.floor(b))*beat;
  const lead=Math.sin(2*Math.PI*note*t)*Math.exp(-within*4)*.3;
  const kick=Math.sin(2*Math.PI*(58+32*Math.exp(-within*30))*within)*Math.exp(-within*15)*.27;
  const shaker=Math.sin(i*83.11)*Math.exp(-within*25)*.025;
  const fade=Math.min(1,t/.45,(duration-t)/1.15);
  const sample=Math.max(-1,Math.min(1,(chord+sub+lead+kick+shaker)*Math.max(0,fade)));
  pcm.writeInt16LE(Math.round(sample*24500),44+i*2);
 }
 fs.writeFileSync(output,pcm,{mode:0o600});
}
const label=kind=>kind==="voice"?"Voice-over sintesis cadangan MP3":
 kind==="music"?"Instrumental original sintetis MP3":"Video tipografi MP4 dengan musik sintetis";
function createCreativeFallbackService(){
 const jobs=new Map(),buckets=new Map();let active=0;
 const timer=setInterval(()=>{
  const now=Date.now();
  for(const [id,j] of jobs)if(j.createdAt+TTL<now&&j.status!=="processing"){
   try{fs.rmSync(j.dir,{recursive:true,force:true});}catch{}
   jobs.delete(id);
  }
  for(const [ip,b] of buckets)if(b.start+60000<now)buckets.delete(ip);
 },60000);timer.unref?.();
 const data=job=>({ok:true,id:job.id,kind:job.kind,label:label(job.kind),status:job.status,
  fileReady:job.status==="ready",error:job.status==="failed"?job.error:null,
  bytes:job.status==="ready"?job.bytes:0,duration:job.duration||null});
 async function produce(job){
  active++;job.status="processing";
  try{
   fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
   job.dir=fs.mkdtempSync(path.join(ROOT,"job-"));
   const wav=path.join(job.dir,"sound.wav"),mp3=path.join(job.dir,"sound.mp3");
   if(job.kind==="voice"){
    const textPath=path.join(job.dir,"text.txt");
    fs.writeFileSync(textPath,job.text,{encoding:"utf8",mode:0o600});
    await command("espeak-ng",["-v",job.lang,"-s","150","-f",textPath,"-w",wav],15000);
   }else{
    makeMusicWav(wav,job.prompt,job.kind==="video"?12:20);
   }
   await command("ffmpeg",["-hide_banner","-loglevel","error","-nostdin",
    "-y","-i",wav,"-codec:a","libmp3lame","-b:a","128k",mp3],25000);
   if(job.kind==="video"){
    const title=job.prompt.slice(0,160).replace(/\s+/g," ").trim();
    const lines=title.match(/.{1,29}(?:\s|$)/g)||[title];
    const caption=lines.slice(0,5).map(x=>x.trim()).join("\n");
    const captionPath=path.join(job.dir,"title.txt");
    fs.writeFileSync(captionPath,caption,{encoding:"utf8",mode:0o600});
    const filter="drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:"+
     "textfile="+captionPath+":fontcolor=white:fontsize=28:line_spacing=12:"+
     "x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=0x101624@0.68:boxborderw=18,"+
     "fade=t=in:st=0:d=0.7,fade=t=out:st=11:d=1";
    const output=path.join(job.dir,"result.mp4");
    await command("ffmpeg",["-hide_banner","-loglevel","error","-nostdin","-y",
     "-f","lavfi","-i","color=c=0x132541:s=480x854:r=24:d=12",
     "-i",mp3,"-vf",filter,"-c:v","libx264","-preset","ultrafast","-crf","26",
     "-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-t","12",
     "-movflags","+faststart",output],100000);
    job.file=output;job.mime="video/mp4";job.duration=12;
   }else{job.file=mp3;job.mime="audio/mpeg";job.duration=job.kind==="music"?20:null;}
   const stat=fs.statSync(job.file);
   if(!stat.isFile()||stat.size<1000||stat.size>MAX_BYTES)throw Error("File hasil tidak valid.");
   job.bytes=stat.size;job.status="ready";
  }catch(error){
   job.status="failed";job.error=String(error?.message||error).slice(0,220);
   try{if(job.dir)fs.rmSync(job.dir,{recursive:true,force:true});}catch{}
  }finally{active--;}
 }
 async function handle(req,res,url){
  if(url.pathname==="/creative/health"&&req.method==="GET")
   return success(res,200,{ok:true,engine:"ffmpeg/espeak-ng",realFiles:true,premiumVideoAI:false,
    modes:["voice","music","video"],activeJobs:active});
  if(url.pathname==="/creative/jobs"&&req.method==="POST"){
   const ip=String(req.socket?.remoteAddress||"unknown");
   const bucket=buckets.get(ip)||{start:Date.now(),uses:0};
   if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.uses=0;}
   bucket.uses++;buckets.set(ip,bucket);
   if(bucket.uses>3||active>=2)return success(res,429,{ok:false,code:"CREATIVE_BUSY",
    error:"Generator cadangan sedang sibuk. Coba lagi setelah jeda."});
   let body="",size=0;
   try{for await(const block of req){size+=block.length;if(size>2200)throw Error("Payload too large");body+=block.toString("utf8");}}
   catch{return success(res,413,{ok:false,error:"Permintaan terlalu besar."});}
   let input;try{input=JSON.parse(body);}catch{return success(res,400,{ok:false,error:"JSON invalid."});}
   const kind=String(input?.kind||""),prompt=String(input?.prompt||"").trim(),
    text=String(input?.text||"").trim(),lang=String(input?.language||"id");
   if(!["voice","music","video"].includes(kind)||prompt.length>950||text.length>1200||
      !(prompt||text)||!/^(?:id|en)$/.test(lang))
    return success(res,400,{ok:false,code:"CREATIVE_INVALID",error:"Jenis, bahasa, atau teks tidak didukung."});
   const job={id:randomUUID(),kind,prompt,text:text||prompt,lang,createdAt:Date.now(),
    status:"queued",error:null,file:null,dir:null,bytes:0};
   jobs.set(job.id,job);
   if(jobs.size>80){
    for(const [key,value] of jobs){if(value.status!=="processing"&&key!==job.id){jobs.delete(key);break;}}
   }
   void Promise.resolve().then(()=>produce(job));
   return success(res,202,data(job));
  }
  const match=url.pathname.match(/^\/creative\/jobs\/([a-f0-9-]{36})(?:\/file)?$/);
  if(!match)return false;
  const job=jobs.get(match[1]);
  if(!UUID.test(match[1])||!job||job.createdAt+TTL<Date.now())
   return success(res,404,{ok:false,code:"CREATIVE_EXPIRED",error:"File kadaluwarsa atau tidak ditemukan."});
  if(req.method!=="GET")return success(res,405,{ok:false,error:"Method not allowed."});
  if(!url.pathname.endsWith("/file"))return success(res,200,data(job));
  if(job.status!=="ready"||!job.file)return success(res,409,{ok:false,error:"File sedang diproses."});
  const size=fs.statSync(job.file).size;
  const raw=String(req.headers.range||"");let begin=0,end=size-1,status=200;
  if(raw){
   const m=/^bytes=(\d+)-(\d*)$/.exec(raw);
   if(!m)return success(res,416,{ok:false,error:"Invalid range."});
   begin=Number(m[1]);end=m[2]?Number(m[2]):end;
   if(begin<0||begin>=size||end<begin||end>=size)return success(res,416,{ok:false,error:"Range out of bounds."});
   status=206;
  }
  const ext=job.kind==="video"?"mp4":"mp3";
  const headers={"content-type":job.mime,"content-length":String(end-begin+1),
   "content-disposition":'attachment; filename="aryanzz-cadangan-'+job.kind+'.'+ext+'"',
   "cache-control":"private, no-store","x-content-type-options":"nosniff","accept-ranges":"bytes"};
  if(status===206)headers["content-range"]="bytes "+begin+"-"+end+"/"+size;
  res.writeHead(status,headers);
  fs.createReadStream(job.file,{start:begin,end}).on("error",()=>res.destroy()).pipe(res);
  return true;
 }
 return {handle,close:()=>clearInterval(timer)};
}
module.exports={createCreativeFallbackService,makeMusicWav};
