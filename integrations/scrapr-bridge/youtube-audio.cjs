"use strict";
// ARYANZZ audio-only MP3 jobs: bounded yt-dlp/FFmpeg service.
// Never accepts arbitrary URLs, playlists, private streams or Spotify DRM.
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawn}=require("node:child_process");
const {randomUUID}=require("node:crypto");
const ROOT=path.join(os.tmpdir(),"aryanzz-audio-mp3");
const VALID_ID=/^[A-Za-z0-9_-]{11}$/;
const RATES=new Set([128,192,256,320]);
const MAX_DURATION=15*60,MAX_BYTES=65*1024*1024,TTL=10*60*1000;
function audioValidId(id){return VALID_ID.test(String(id||""))}

const PUBLIC_AUDIO_HOSTS=[
  "soundcloud.com","on.soundcloud.com","bandcamp.com","archive.org",
  "audiomack.com","mixcloud.com","spreaker.com","podbean.com",
  "buzzsprout.com","acast.com","simplecast.com","transistor.fm",
  "captivate.fm","substack.com",
  "tiktok.com","instagram.com","vimeo.com","dailymotion.com","dai.ly"
];
function validatedPublicAudioUrl(value){
  if(typeof value!=="string"||value.length>850)return null;
  let url;try{url=new URL(value.trim())}catch{return null}
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
  const host=url.hostname.toLowerCase().replace(/\.$/,"");
  // Only recognized media services; never an arbitrary network-address proxy.
  if(!PUBLIC_AUDIO_HOSTS.some(domain=>host===domain||host.endsWith("."+domain)))return null;
  if(url.pathname==="/"||url.pathname.length<3||/\/(?:login|signin|oauth|account|settings)\b/i.test(url.pathname))return null;
  // Drop tracking parameters; yt-dlp will resolve only the selected public media page.
  for(const key of [...url.searchParams.keys()])
    if(!["si","id","v","t","utm_source"].includes(key))url.searchParams.delete(key);
  return url.href;
}

function mp3HeaderValid(bytes){
  return bytes?.length>=3&&((bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33)||
    (bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0));
}
function titleSafe(value){return String(value||"ARYANZZ Audio").replace(/[\u0000-\u001f\\/:*?"<>|]+/g," ").replace(/\s+/g," ").trim().slice(0,74)||"ARYANZZ Audio"}
function createYoutubeAudioService(options={}){
  const run=options.spawn||spawn,now=options.now||Date.now;
  const jobs=new Map(),rate=new Map(),pending=[];let active=0,youtubeVerificationBlockedUntil=0;
  const send=(res,status,data,extraHeaders={})=>{res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...extraHeaders});res.end(JSON.stringify(data))};
  const fail=(res,status,error)=>send(res,status,{ok:false,error});
  const verificationCooldownIssue=()=>{
    const retryAfterSeconds=Math.max(1,Math.ceil((youtubeVerificationBlockedUntil-now())/1000));
    return {status:503,code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,retryAfterSeconds,
      error:"YouTube meminta verifikasi keamanan dari koneksi server Railway. Video mungkin tetap bisa diputar di browser, tetapi server belum diizinkan mengambil audio. Tunggu sekitar "+retryAfterSeconds+" detik sebelum mencoba lagi."};
  };
  const publicJob=job=>({ok:true,id:job.id,status:job.status,progress:job.progress,bitrate:job.bitrate,title:job.title,bytes:job.status==="ready"?job.bytes:0,fileReady:job.status==="ready",code:job.code||null,retryAfterSeconds:job.retryAfterSeconds||null,error:job.status==="failed"?job.error:null});
  const cleanup=()=>{for(const [id,job] of jobs)if(now()-job.createdAt>TTL&&job.status!=="processing"){try{if(job.dir)fs.rmSync(job.dir,{recursive:true,force:true})}catch{}jobs.delete(id)};for(const [ip,b] of rate)if(now()-b.start>60000)rate.delete(ip)};
  const timer=setInterval(cleanup,60000);timer.unref?.();
  function limited(req,write=false){
    const ip=String(options.trustedProxy&&req.headers["x-aryanzz-ip"]?req.headers["x-aryanzz-ip"]:req.socket?.remoteAddress||"unknown").slice(0,70);
    const bucket=rate.get(ip)||{start:now(),reads:0,writes:0};
    if(now()-bucket.start>60000){bucket.start=now();bucket.reads=0;bucket.writes=0}
    if(write)bucket.writes++;else bucket.reads++;
    rate.set(ip,bucket);if(rate.size>500)rate.clear();
    return write?bucket.writes<=4:bucket.reads<=150;
  }
  async function readBody(req){
    let raw="",length=0;
    for await(const chunk of req){length+=chunk.length;if(length>2048)throw Error("Permintaan terlalu besar");raw+=chunk.toString("utf8")}
    return JSON.parse(raw);
  }
  function execute(args,timeoutMs,onProgress){
    return new Promise((resolve,reject)=>{
      const child=run("yt-dlp",args,{stdio:["ignore","pipe","pipe"]});
      let stdout="",stderr="",done=false;
      const finish=error=>{if(done)return;done=true;clearTimeout(timeout);if(error)reject(error);else resolve(stdout)};
      const timeout=setTimeout(()=>{try{child.kill("SIGKILL")}catch{}finish(Error("Batas waktu konversi audio terlampaui."))},timeoutMs);
      child.stdout?.on("data",chunk=>{stdout=(stdout+String(chunk)).slice(-5000)});
      child.stderr?.on("data",chunk=>{
        stderr=(stderr+String(chunk)).slice(-3500);
        const perc=[...String(chunk).matchAll(/(\d{1,3}(?:\.\d+)?)%/g)];
        if(onProgress&&perc.length)onProgress(Math.min(95,Math.max(0,Number(perc[perc.length-1][1]))));
      });
      child.on("error",()=>finish(Error("Mesin yt-dlp tidak tersedia.")));
      child.on("close",code=>finish(code===0?null:Error(stderr.split("\n").slice(-3).join(" ").trim().slice(0,250)||"Sumber audio tidak dapat diakses.")));
    });
  }
  async function process(job){
    // A queued YouTube job may have been accepted before another job opened the circuit.
    if(!job.sourceUrl&&now()<youtubeVerificationBlockedUntil){
      const issue=verificationCooldownIssue();
      job.status="failed";job.code=issue.code;job.retryAfterSeconds=issue.retryAfterSeconds;job.error=issue.error;
      return;
    }
    active++;job.status="processing";job.progress=2;
    try{
      fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
      job.dir=fs.mkdtempSync(path.join(ROOT,"track-"));
      const url=job.sourceUrl||("https://www.youtube.com/watch?v="+job.videoId);
      const output=path.join(job.dir,job.id+".%(ext)s");
      const detectedTitle=await execute(["--ignore-config","--no-playlist","--no-warnings","--no-part","--no-overwrites",
        "--socket-timeout","12","--retries","1","--fragment-retries","1",
        "--max-filesize",String(MAX_BYTES),"--match-filter","duration <= "+MAX_DURATION,
        "-f","bestaudio[ext=m4a]/bestaudio","--extract-audio","--audio-format","mp3",
        "--audio-quality",job.bitrate+"K","--newline","--print","after_move:%(title)s","-o",output,url],150000,percent=>{job.progress=percent});
      if(detectedTitle.trim())job.title=titleSafe(detectedTitle.trim().split("\n").at(-1));
      const target=path.join(job.dir,job.id+".mp3");
      if(!fs.existsSync(target))throw Error("Provider tidak menghasilkan file MP3.");
      const stat=fs.statSync(target);
      if(!stat.isFile()||stat.size<512||stat.size>MAX_BYTES)throw Error("Ukuran MP3 tidak valid atau melewati batas 65 MB.");
      const fd=fs.openSync(target,"r"),header=Buffer.alloc(8);
      try{fs.readSync(fd,header,0,8,0)}finally{fs.closeSync(fd)}
      if(!mp3HeaderValid(header))throw Error("Hasil tidak memiliki tanda tangan MP3.");
      job.file=target;job.bytes=stat.size;job.progress=100;job.status="ready";
    }catch(error){
      const message=String(error?.message||"Sumber audio tidak tersedia.");
      if(!job.sourceUrl&&/sign in to confirm you are not a bot|confirm you are not a bot|confirm you.?re not a bot|login_required|automated (?:queries|requests|traffic)|unusual traffic|bot.?check/i.test(message)){
        youtubeVerificationBlockedUntil=now()+90_000;
        const issue=verificationCooldownIssue();
        job.code=issue.code;job.retryAfterSeconds=issue.retryAfterSeconds;job.error=issue.error;
      }else if(/private|members.only|age.restrict|login required|not available in your country|sign in to confirm your age/i.test(message)){
        job.code="AUDIO_SOURCE_RESTRICTED";job.error="Sumber audio memerlukan izin atau memiliki pembatasan akses. Gunakan opsi resmi dari penyedia.";
      }else if(/(?:http(?:s)? error|http)\s*429|too many requests|rate.?limit/i.test(message)){
        job.code="AUDIO_RATE_LIMITED";job.retryAfterSeconds=300;job.error="Penyedia membatasi permintaan audio. Tunggu sebelum mencoba kembali.";
      }else if(/(?:http(?:s)? error|http)\s*403|403\s*forbidden/i.test(message)){
        job.code="AUDIO_ACCESS_DENIED";job.error="Penyedia menolak akses audio dari server. Gunakan opsi unduhan resmi.";
      }else{
        job.code="AUDIO_CONVERSION_FAILED";job.error="Server belum menghasilkan MP3 yang valid. Coba lagi setelah jeda.";
      }
      job.status="failed";try{if(job.dir)fs.rmSync(job.dir,{force:true,recursive:true})}catch{}
    }finally{active--}
  }
  function pump(){
    if(active>=1)return;
    const next=pending.shift();if(!next)return;
    // process() reserves the only FFmpeg slot before its first await.
    void process(next).finally(pump);
  }
  async function handle(req,res,url){
    const pathname=url.pathname;
    if(pathname==="/youtube/audio/health"&&req.method==="GET")return send(res,200,{ok:true,engine:"yt-dlp + FFmpeg",mode:"audio-only",format:"mp3",maxDurationSeconds:MAX_DURATION,maxFileMB:65,activeJobs:active});
    if((pathname==="/youtube/audio/jobs"||pathname==="/public/audio/jobs")&&req.method==="POST"){
      if(!limited(req,true))return fail(res,429,"Terlalu banyak permintaan MP3.");
      let body;try{body=await readBody(req)}catch{return fail(res,400,"Data MP3 tidak valid.")}
      if(!body||typeof body!=="object"||Array.isArray(body))return fail(res,400,"Data MP3 tidak valid.");
      const publicSource=pathname==="/public/audio/jobs"?validatedPublicAudioUrl(body.sourceUrl):null;
      if((pathname==="/public/audio/jobs"?!publicSource:!audioValidId(body.videoId))||!RATES.has(Number(body.bitrate)))
        return fail(res,400,"Tautan audio publik atau bitrate MP3 tidak valid. Sumber streaming terlindungi tidak dapat diproses.");
      if(!publicSource&&now()<youtubeVerificationBlockedUntil){
        const issue=verificationCooldownIssue();
        return send(res,issue.status,{ok:false,code:issue.code,retryable:issue.retryable,
          retryAfterSeconds:issue.retryAfterSeconds,error:issue.error},{"retry-after":String(issue.retryAfterSeconds)});
      }
      if(pending.length>=3)return fail(res,429,"Antrean MP3 penuh. Coba lagi sesudah pekerjaan sebelumnya selesai.");
      cleanup();
      let publicTitle="ARYANZZ Audio";
      if(publicSource){
        try{publicTitle=decodeURIComponent(new URL(publicSource).pathname.split("/").filter(Boolean).at(-1)||"ARYANZZ Audio").replace(/[-_]+/g," ").slice(0,74)}
        catch{publicTitle="ARYANZZ Audio"}
      }
      const job={id:randomUUID(),videoId:publicSource?null:body.videoId,sourceUrl:publicSource,bitrate:Number(body.bitrate),title:titleSafe(publicTitle),status:"queued",progress:0,createdAt:now(),bytes:0,error:null,file:null,dir:null};
      jobs.set(job.id,job);pending.push(job);pump();
      return send(res,202,publicJob(job));
    }
    const match=pathname.match(/^\/(?:youtube|public)\/audio\/jobs\/([a-f0-9-]{36})(?:\/(file))?$/);
    if(!match||req.method!=="GET")return false;
    if(!limited(req))return fail(res,429,"Terlalu banyak pemeriksaan unduhan.");
    const job=jobs.get(match[1]);
    if(!job||now()-job.createdAt>TTL)return fail(res,404,"File MP3 sudah kedaluwarsa.");
    if(!match[2])return send(res,200,publicJob(job));
    if(job.status!=="ready"||!job.file)return fail(res,409,"MP3 belum selesai diproses.");
    try{
      const size=job.bytes;
      let start=0,end=size-1,status=200;
      const range=String(req.headers.range||"");
      if(range){
        const m=/^bytes=(\d*)-(\d*)$/.exec(range);
        if(!m||(!m[1]&&!m[2]))return send(res,416,{ok:false,error:"Rentang data tidak valid."},{"content-range":"bytes */"+size});
        if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return send(res,416,{ok:false,error:"Rentang tidak valid."},{"content-range":"bytes */"+size});start=Math.max(0,size-suffix);}
        else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):end;}
        if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return send(res,416,{ok:false,error:"Rentang data di luar file."},{"content-range":"bytes */"+size});
        status=206;
      }
      const headers={"content-type":"audio/mpeg","content-disposition":(url.searchParams.get("inline")==="1"?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(titleSafe(job.title)+".mp3"),
        "accept-ranges":"bytes","content-length":String(end-start+1),"cache-control":"private, no-store","x-content-type-options":"nosniff"};
      if(status===206)headers["content-range"]="bytes "+start+"-"+end+"/"+size;
      res.writeHead(status,headers);
      fs.createReadStream(job.file,{start,end}).on("error",()=>res.destroy()).pipe(res);
      return true;
    }catch{return fail(res,410,"File MP3 tidak dapat dibaca lagi.")}
  }
  return {handle,close:()=>clearInterval(timer)};
}
module.exports={createYoutubeAudioService,audioValidId,mp3HeaderValid,validatedPublicAudioUrl,PUBLIC_AUDIO_HOSTS};
