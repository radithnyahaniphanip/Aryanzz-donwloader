"use strict";
// Bounded public YouTube MP4 remux service. Uses server-side yt-dlp + FFmpeg.
// URL input is deliberately never accepted: only canonical 11-char video IDs.
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawn}=require("node:child_process");
const {randomUUID}=require("node:crypto");
const {Readable}=require("node:stream");
const ROOT=path.join(os.tmpdir(),"aryanzz-youtube-hd");
const HEIGHTS=[360,480,720,1080,1440,2160,4320];
const MAX_BYTES=380*1024*1024;
const MAX_DURATION=1800;
const TTL=15*60*1000;
const idValid=id=>/^[A-Za-z0-9_-]{11}$/.test(String(id||""));
const heightValid=h=>HEIGHTS.includes(Number(h));
// Distinguish server reputation/bot checks from a genuinely restricted user
// video. A public browser thumbnail does not imply Railway can fetch bytes.
function metadataAccessIssue(error){
 const msg=String(error?.message||error||"");
 if(/private|members.only|age.restrict|unavailable in your|login required|sign in to confirm your age|video is unavailable|not available in your country/i.test(msg))
  return {status:422,code:"YOUTUBE_SOURCE_RESTRICTED",retryable:false,
   error:"Video ini memerlukan izin, login, atau memiliki pembatasan akses dari YouTube. ARYANZZ tidak menghapus pembatasan tersebut."};
 if(/sign in to confirm you are not a bot|confirm you are not a bot|confirm you.?re not a bot|automated (?:queries|requests|traffic)|unusual traffic|bot.?check/i.test(msg))
  return {status:503,code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,
   error:"YouTube meminta verifikasi keamanan dari koneksi server Railway. Video mungkin normal di browser, tetapi server belum diizinkan membaca kualitas atau file MP4."};
 if(/(?:http(?:s)? error|http)\s*429|too many requests|rate.?limit/i.test(msg))
  return {status:429,code:"YOUTUBE_METADATA_RATE_LIMITED",retryable:true,retryAfterSeconds:300,
   error:"YouTube membatasi pemeriksaan metadata dari server. Tunggu sekitar lima menit sebelum mencoba kembali."};
 if(/(?:http(?:s)? error|http)\s*403|403\s*forbidden/i.test(msg))
  return {status:403,code:"YOUTUBE_METADATA_ACCESS_DENIED",retryable:false,
   error:"YouTube menolak pemeriksaan metadata dari koneksi server Railway (HTTP 403). Ini tidak membuktikan video privat; gunakan pemutar atau opsi unduhan resmi."};
 return {status:502,code:"YOUTUBE_METADATA_UNAVAILABLE",retryable:true,
  error:"Server belum mendapatkan format MP4 yang valid untuk tautan ini. Sumber mungkin sedang menolak pemeriksaan. Coba lagi setelah jeda, bukan berkali-kali langsung."};
}
function downloadAccessIssue(error){
 const msg=String(error?.message||error||"");
 if(/private|members.only|age.restrict|login required|sign in to confirm your age|video is unavailable|not available in your country/i.test(msg))
  return {code:"YOUTUBE_SOURCE_RESTRICTED",retryable:false,
   error:"Video memerlukan izin, login, atau dibatasi oleh YouTube. ARYANZZ tidak menghapus pembatasan tersebut."};
 if(/sign in to confirm you are not a bot|confirm you are not a bot|confirm you.?re not a bot|automated (?:queries|requests|traffic)|unusual traffic|bot.?check/i.test(msg))
  return {code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,retryAfterSeconds:90,
   error:"YouTube meminta verifikasi keamanan dari koneksi server Railway. Video mungkin normal di browser, tetapi server belum diizinkan mengambil file. Tunggu sebelum mencoba lagi; tidak ada bypass otomatis."};
 if(/(?:http(?:s)? error|http)\s*429|too many requests|rate.?limit/i.test(msg))
  return {code:"YOUTUBE_STREAM_RATE_LIMITED",retryable:true,retryAfterSeconds:300,
   error:"YouTube membatasi pengambilan stream dari server. Tunggu sekitar lima menit sebelum mencoba kembali."};
 if(/(?:http(?:s)? error|http)\s*403|403\s*forbidden|googlevideo.{0,100}forbidden/i.test(msg))
  return {code:"YOUTUBE_STREAM_ACCESS_DENIED",retryable:false,
   error:"YouTube menolak stream dari koneksi Railway (HTTP 403). Ini bukan bukti video privat; server tidak menerima file asli. Gunakan pemutar atau opsi unduhan resmi."};
 if(/requested format is not available|no video formats|format is not available/i.test(msg))
  return {code:"YOUTUBE_FORMAT_UNAVAILABLE",retryable:false,
   error:"Resolusi tersebut tidak tersedia sebagai stream yang dapat digabung dengan audio pada sumber ini."};
 return {code:"YOUTUBE_STREAM_FAILED",retryable:true,
  error:"Server gagal mengambil atau menggabungkan stream. Periksa kembali setelah jeda; jangan mengulang permintaan terus-menerus."};
}
function actualHeights(info){
  if(!info||typeof info!=="object")return [];
  const formats=Array.isArray(info.formats)?info.formats:[];
  const playable=f=>f&&typeof f==="object"&&
    String(f.format_id||"")!=="storyboard"&&!/storyboard|mhtml/i.test(String(f.ext||""));
  // YouTube often serves MP4, WebM, AV1 and DASH tracks separately.
  // The old filter required MP4 video AND an M4A stream and incorrectly
  // declared no qualities when an otherwise valid Opus/WebM audio existed.
  const video=f=>playable(f)&&f.vcodec&&f.vcodec!=="none"&&
    ["mp4","m4v","webm"].includes(String(f.ext||"").toLowerCase())&&
    Number(f.height)>0;
  const audio=f=>playable(f)&&f.acodec&&f.acodec!=="none"&&
    ["m4a","mp4","webm","opus","ogg","mp3"].includes(String(f.ext||"").toLowerCase());
  const hasSeparateAudio=formats.some(audio);
  return HEIGHTS.filter(height=>formats.some(f=>
    video(f)&&Number(f.height)===height&&
    (audio(f)||hasSeparateAudio)));
}
function sanitizedTitle(title){
  return String(title||"ARYANZZ YouTube").replace(/[\u0000-\u001f\\/:*?"<>|]+/g," ")
    .replace(/\s+/g," ").trim().slice(0,80)||"ARYANZZ YouTube";
}
function createYoutubeMp4Service(options={}){
  const jobs=new Map(),catalog=new Map(),buckets=new Map();
  const startProcess=options.spawn||spawn;
  const now=options.now||Date.now;
  let active=0,metadataActive=0,verificationBlockedUntil=0;
  const metadataInflight=new Map();
  const verificationCooldownIssue=()=>{
    const retryAfterSeconds=Math.max(1,Math.ceil((verificationBlockedUntil-now())/1000));
    return {status:503,code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,retryAfterSeconds,
      error:"YouTube meminta verifikasi keamanan dari koneksi server Railway. Link mungkin tetap bisa diputar di browser, tetapi server belum diizinkan membaca kualitas atau file MP4. Tunggu sekitar "+retryAfterSeconds+" detik sebelum mencoba lagi."};
  };
  const send=(res,status,data,extraHeaders={})=>{
    res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
      "x-content-type-options":"nosniff","referrer-policy":"no-referrer",...extraHeaders});
    res.end(JSON.stringify(data));
  };
  const fail=(res,status,msg,code="YOUTUBE_HD_ERROR")=>send(res,status,{ok:false,code,error:msg});
  const publicData=job=>({ok:true,id:job.id,status:job.status,quality:job.height,
    title:job.title,progress:Math.round(job.progress),fileReady:job.status==="ready",
    actualWidth:job.status==="ready"?job.actualWidth||null:null,
    actualHeight:job.status==="ready"?job.actualHeight||null:null,
    error:job.status==="failed"?job.error:null,
    errorCode:job.status==="failed"?job.errorCode||"YOUTUBE_STREAM_FAILED":null,
    retryable:job.status==="failed"?job.retryable!==false:null,
    retryAfterSeconds:job.status==="failed"?job.retryAfterSeconds||null:null,
    createdAt:job.createdAt});
  const sweep=()=>{
    for(const [id,job] of jobs){
      if(now()-job.createdAt<TTL||job.status==="processing")continue;
      try{if(job.dir)fs.rmSync(job.dir,{force:true,recursive:true});}catch{}
      jobs.delete(id);
    }
    for(const [key,value] of catalog)if(value.expires<now())catalog.delete(key);
    for(const [key,value] of buckets)if(value.start+60000<now())buckets.delete(key);
  };
  const sweepTimer=setInterval(sweep,60000);
  sweepTimer.unref?.();
  function command(args,timeoutMs=35000,progress=null){
    return new Promise((resolve,reject)=>{
      const child=startProcess("yt-dlp",args,{stdio:["ignore","pipe","pipe"]});
      let output="",errors="",completed=false;
      const finish=(error,value)=>{
        if(completed)return;completed=true;clearTimeout(timer);
        if(error)reject(error);else resolve(value);
      };
      const timer=setTimeout(()=>{
        try{child.kill("SIGKILL");}catch{}
        finish(new Error("Waktu server habis. Coba video lain atau kualitas lebih rendah."));
      },timeoutMs);
      child.stdout.on("data",chunk=>{
        output+=chunk.toString();
        if(output.length>4*1024*1024){try{child.kill("SIGKILL");}catch{}finish(new Error("Metadata terlalu besar."));}
      });
      child.stderr.on("data",chunk=>{
        errors=(errors+chunk.toString()).slice(-8000);
        if(progress){
          const matches=[...chunk.toString().matchAll(/(\d{1,3}(?:\.\d+)?)%/g)];
          if(matches.length)progress(Math.max(0,Math.min(99,Number(matches[matches.length-1][1]))));
        }
      });
      child.on("error",()=>finish(new Error("yt-dlp belum tersedia pada backend Railway.")));
      child.on("close",code=>code===0?finish(null,output):
        finish(new Error(errors.trim().split("\n").slice(-2).join(" ").slice(0,350)||"Sumber YouTube menolak ekstraksi.")));
    });
  }
  async function infoFor(id){
    const cached=catalog.get(id);
    if(cached&&cached.expires>now())return cached.info;
    if(metadataInflight.has(id))return metadataInflight.get(id);
    if(now()<verificationBlockedUntil){
      const issue=verificationCooldownIssue();
      throw Object.assign(new Error(issue.error),{metadataIssue:issue});
    }
    if(metadataActive>=2)throw new Error("Pemeriksaan kualitas lain sedang berlangsung. Coba lagi.");
    metadataActive++;
    const task=(async()=>{
      const input="https://www.youtube.com/watch?v="+id;
      const common=["--dump-single-json","--skip-download","--no-playlist",
        "--no-warnings","--socket-timeout","12","--extractor-retries","1"];
      let output;
      try{
        output=await command([...common,input],17000);
      }catch(firstError){
        const message=String(firstError?.message||firstError);
        // Do not retry privacy, membership or provider bot-verification
        // barriers with disguised clients. Give users an accurate cause.
        const issue=metadataAccessIssue(message);
        if(issue.code==="YOUTUBE_SOURCE_RESTRICTED")
          throw Object.assign(new Error(issue.error),{metadataIssue:issue});
        if(issue.code==="YOUTUBE_SERVER_VERIFICATION_REQUIRED"){
          verificationBlockedUntil=now()+90_000;
          const blocked=verificationCooldownIssue();
          throw Object.assign(new Error(blocked.error),{metadataIssue:blocked});
        }
        if(issue.code==="YOUTUBE_METADATA_ACCESS_DENIED"||issue.code==="YOUTUBE_METADATA_RATE_LIMITED")
          throw Object.assign(new Error(issue.error),{metadataIssue:issue});
        try{
          output=await command([...common,"--extractor-args","youtube:player_client=web,android",input],17000);
        }catch(secondError){
          throw new Error("Dua jalur metadata YouTube gagal. Awal: "+message.slice(0,120)+
            "; alternatif: "+String(secondError?.message||secondError).slice(0,120));
        }
      }
      let info=JSON.parse(output);
      if(String(info.id||"")!==id)throw Error("ID video tidak cocok.");
      // A 200 metadata response can still lack downloadable formats because
      // the default YouTube player client did not expose any. Attempt the
      // documented alternative player once before declaring the list empty.
      if(actualHeights(info).length===0){
        try{
          const alternative=JSON.parse(await command([
            ...common,"--extractor-args","youtube:player_client=android,web",input
          ],17000));
          if(String(alternative.id||"")===id&&actualHeights(alternative).length)
            info=alternative;
        }catch(error){console.warn("[MP4] alternate_metadata_unavailable",String(error?.name||"Error").slice(0,40));}
      }
      if(info.is_live||info.live_status==="is_live"||info.live_status==="is_upcoming")
        throw Error("LIVE dan video terjadwal belum didukung.");
      if(!Number.isFinite(Number(info.duration))||Number(info.duration)<=0||Number(info.duration)>MAX_DURATION)
        throw Error("Video dibatasi maksimal 30 menit untuk mengontrol sumber daya server.");
      const formats=Array.isArray(info.formats)?info.formats:[];
      const result={id,title:sanitizedTitle(info.title),duration:Number(info.duration),heights:actualHeights(info),
        sourceVideoTracks:formats.filter(f=>f.vcodec&&f.vcodec!=="none"&&Number(f.height)>0).length,
        sourceAudioTracks:formats.filter(f=>f.acodec&&f.acodec!=="none").length};
      if(!result.heights.length)result.reason=result.sourceVideoTracks&&result.sourceAudioTracks
        ?"Sumber mengirim stream, tetapi pasangan format video/audio yang kompatibel belum ditemukan."
        :"Sumber tidak menyediakan stream video+audio publik yang bisa disimpan; judul dan thumbnail saja bukan file MP4.";
      if(catalog.size>60)catalog.clear();
      catalog.set(id,{info:result,expires:now()+60000});
      return result;
    })();
    metadataInflight.set(id,task);
    try{return await task}finally{metadataActive--;metadataInflight.delete(id);}
  }
  async function readJson(req,maxSize=1024){
    let raw="",size=0;
    for await(const buf of req){
      size+=buf.length;if(size>maxSize)throw new Error("Ukuran permintaan melampaui batas.");
      raw+=buf.toString("utf8");
    }
    return JSON.parse(raw);
  }
  function allow(req,limit){
    // A tokenless bridge must not trust client-supplied x-forwarded-for.
    const ip=String(req.socket?.remoteAddress||"unknown");
    const bucket=buckets.get(ip)||{start:now(),reads:0,jobs:0};
    if(now()-bucket.start>=60000){bucket.start=now();bucket.reads=0;bucket.jobs=0;}
    if(limit==="job")bucket.jobs++;else bucket.reads++;
    buckets.set(ip,bucket);
    if(buckets.size>1500)buckets.clear();
    return limit==="job"?bucket.jobs<=2:bucket.reads<=25;
  }
  async function process(job){
    active++;
    job.status="processing";
    job.progress=0;
    try{
      fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
      job.dir=fs.mkdtempSync(path.join(ROOT,"job-"));
      const file=path.join(job.dir,job.id+".mp4");
      const url="https://www.youtube.com/watch?v="+job.videoId;
      const quality="[height="+job.height+"]";
      const strict="bv[ext=mp4]"+quality+"+ba[ext=m4a]/b[ext=mp4]"+quality;
      // Second path can merge a genuine WebM/AV1 video and Opus audio
      // using FFmpeg, instead of incorrectly reporting no MP4. It must keep
      // the EXACT requested source height; no low-res stream is relabelled 8K.
      const compatible="bv"+quality+"+ba/b"+quality;
      const common=["--no-playlist","--no-warnings","--no-part",
        "--socket-timeout","15","--retries","1","--fragment-retries","1",
        "--max-filesize",String(MAX_BYTES),"--match-filter","duration <= "+MAX_DURATION];
      const errors=[];
      const attempts=[
        {selector:strict,conversion:"remux",timeout:85000},
        {selector:compatible,conversion:"remux",timeout:130000},
        // If a high-resolution WebM/AV1 + Opus pair cannot be remuxed into
        // MP4, let FFmpeg transcode the exact requested height instead of
        // failing every 1440p/2160p/4320p selection.
        {selector:compatible,conversion:"recode",timeout:210000}
      ];
      for(let index=0;index<attempts.length;index++){
        const attempt=attempts[index];
        if(index>0){
          try{
            for(const name of fs.readdirSync(job.dir))
              fs.rmSync(path.join(job.dir,name),{force:true,recursive:true});
          }catch{}
          job.progress=0;
        }
        try{
          const conversion=attempt.conversion==="recode"
            ?["--recode-video","mp4"]:["--remux-video","mp4"];
          await command([...common,"-f",attempt.selector,"--merge-output-format","mp4",
            ...conversion,"--newline","-o",path.join(job.dir,job.id+".%(ext)s"),url],
            attempt.timeout,value=>{job.progress=value;});
          if(!fs.existsSync(file))throw Error("Penggabungan tidak menghasilkan MP4.");
          break;
        }catch(error){
          // Access refusals are not codec failures. Do not try another selector.
          const issue=downloadAccessIssue(error);
          if(["YOUTUBE_SOURCE_RESTRICTED","YOUTUBE_SERVER_VERIFICATION_REQUIRED","YOUTUBE_STREAM_RATE_LIMITED","YOUTUBE_STREAM_ACCESS_DENIED"].includes(issue.code))throw error;
          errors.push(String(error?.message||error).slice(0,155));
          if(index===attempts.length-1)
            throw Error("Tidak ada MP4 "+job.height+"p yang dapat digabung dari video ini. "+errors.join(" | "));
        }
      }
      if(!fs.existsSync(file))throw new Error("Hasil penggabungan MP4 belum tersedia.");
      const stat=fs.statSync(file);
      if(!stat.isFile()||stat.size===0||stat.size>MAX_BYTES)throw new Error("Ukuran MP4 tidak valid atau melewati batas 380 MB.");
      const header=Buffer.alloc(12);
      const fd=fs.openSync(file,"r");try{fs.readSync(fd,header,0,12,0);}finally{fs.closeSync(fd);}
      if(header.toString("ascii",4,8)!=="ftyp")throw new Error("Hasil bukan MP4 asli.");
      // Never mark a download complete merely because its extension is MP4:
      // verify real video dimensions AND a real audio stream with ffprobe.
      const metadata=await new Promise((resolve,reject)=>{
        const child=startProcess("ffprobe",["-v","error","-show_streams","-of","json",file],
          {stdio:["ignore","pipe","pipe"]});
        let output="",error="",settled=false;
        const complete=(failure,value)=>{
          if(settled)return;settled=true;clearTimeout(timer);
          if(failure)reject(failure);else resolve(value);
        };
        const timer=setTimeout(()=>{try{child.kill("SIGKILL");}catch{}
          complete(Error("Pemeriksaan resolusi MP4 melampaui batas waktu."));},12000);
        child.stdout.on("data",chunk=>{output+=chunk.toString();if(output.length>65536)complete(Error("Metadata video terlalu besar."));});
        child.stderr.on("data",chunk=>{error=(error+chunk.toString()).slice(-400);});
        child.on("error",()=>complete(Error("FFprobe belum tersedia.")));
        child.on("close",code=>{
          if(code!==0)return complete(Error("Pemeriksaan MP4 gagal: "+error.slice(0,140)));
          try{complete(null,JSON.parse(output));}catch{complete(Error("Metadata video tidak valid."));}
        });
      });
      const streams=Array.isArray(metadata?.streams)?metadata.streams:[];
      const video=streams.find(stream=>stream.codec_type==="video");
      const audio=streams.find(stream=>stream.codec_type==="audio");
      if(!video||Number(video.height)!==job.height||!audio)
        throw Error("File ditolak: tinggi video "+String(video?.height||"?")+
          "p, target "+job.height+"p, audio "+(audio?"ada":"tidak ada")+".");
      job.actualWidth=Number(video.width)||0;job.actualHeight=Number(video.height);
      job.file=file;job.bytes=stat.size;job.progress=100;job.status="ready";
    }catch(error){
      const issue=downloadAccessIssue(error);
      if(issue.code==="YOUTUBE_SERVER_VERIFICATION_REQUIRED"){
        verificationBlockedUntil=Math.max(verificationBlockedUntil,now()+90_000);
        issue.retryAfterSeconds=Math.max(1,Math.ceil((verificationBlockedUntil-now())/1000));
      }
      job.status="failed";job.error=issue.error;job.errorCode=issue.code;
      job.retryable=issue.retryable;job.retryAfterSeconds=issue.retryAfterSeconds||null;
      try{if(job.dir)fs.rmSync(job.dir,{force:true,recursive:true});}catch{}
    }finally{active--;}
  }
  async function handle(req,res,url){
    const pathname=url.pathname;
    if(pathname==="/youtube/mp4/health"&&req.method==="GET")
      return send(res,200,{ok:true,engine:"yt-dlp + FFmpeg (Railway)",maxDurationMinutes:30,
        maxFileMB:380,maxConcurrentJobs:1,activeJobs:active,jobLifetimeMinutes:15});
    if(pathname==="/youtube/mp4/qualities"&&req.method==="GET"){
      const videoId=url.searchParams.get("id");
      if(!idValid(videoId))return fail(res,400,"ID YouTube harus 11 karakter.", "INVALID_YOUTUBE_ID");
      if(!allow(req,"read"))return fail(res,429,"Terlalu banyak pemeriksaan kualitas.");
      try{
        const data=await infoFor(videoId);
        return send(res,200,{ok:true,...data,serverMux:true,maximumHeight:Math.max(0,...data.heights)});
      }catch(error){
        const issue=error?.metadataIssue||metadataAccessIssue(error);
        return send(res,issue.status,{ok:false,code:issue.code,retryable:issue.retryable,
          ...(issue.retryAfterSeconds?{retryAfterSeconds:issue.retryAfterSeconds}:{}),
          error:issue.error,sourceId:videoId,diagnostic:"server-source-access"},
          issue.retryAfterSeconds?{"retry-after":String(issue.retryAfterSeconds)}:{});
      }
    }
    if(pathname==="/youtube/mp4/jobs"&&req.method==="POST"){
      if(!allow(req,"job"))return fail(res,429,"Maksimal dua permintaan pembuatan MP4 per menit.");
      let body;try{body=await readJson(req);}catch{return fail(res,400,"Body JSON tidak valid.");}
      if(!idValid(body?.videoId)||!heightValid(body?.height))
        return fail(res,400,"ID atau kualitas YouTube tidak valid.");
      if(active>=1)return fail(res,429,"Server sedang memproses video lain. Coba kembali sesudahnya.","ENGINE_BUSY");
      try{
        const info=await infoFor(body.videoId);
        const height=Number(body.height);
        // Other requests may have reserved the only slot while metadata was in flight.
        if(active>=1)return fail(res,429,"Server sedang memproses video lain. Coba kembali sesudahnya.","ENGINE_BUSY");
        if(!info.heights.includes(height))return fail(res,422,"Resolusi "+height+"p tidak tersedia sebagai MP4 asli pada sumber ini.","QUALITY_UNAVAILABLE");
        sweep();
        const job={id:randomUUID(),videoId:body.videoId,height,title:info.title,status:"processing",
          progress:0,error:null,file:null,dir:null,bytes:0,createdAt:now()};
        jobs.set(job.id,job);
        // Reserve a slot synchronously before responding to avoid duplicate jobs.
        active++;
        void Promise.resolve().then(()=>{active--;return process(job);});
        return send(res,202,publicData(job));
      }catch(error){
        if(error?.metadataIssue){
          const issue=error.metadataIssue;
          return send(res,issue.status,{ok:false,code:issue.code,retryable:issue.retryable,
            ...(issue.retryAfterSeconds?{retryAfterSeconds:issue.retryAfterSeconds}:{}),error:issue.error},
            issue.retryAfterSeconds?{"retry-after":String(issue.retryAfterSeconds)}:{});
        }
        return fail(res,502,String(error.message||error).slice(0,350),"YOUTUBE_METADATA_UNAVAILABLE");
      }
    }
    const matched=pathname.match(/^\/youtube\/mp4\/jobs\/([a-f0-9-]{36})(?:\/(file))?$/);
    if(!matched)return false;
    const job=jobs.get(matched[1]);
    if(!job||job.createdAt+TTL<now())return fail(res,404,"Pekerjaan MP4 sudah tidak tersedia.");
    if(req.method==="GET"&&!matched[2])return send(res,200,publicData(job));
    if(req.method==="GET"&&matched[2]){
      if(job.status!=="ready"||!job.file)return fail(res,409,"File belum siap diunduh.");
      try{
        const size=fs.statSync(job.file).size;
        let start=0,end=size-1,status=200;
        const rawRange=String(req.headers.range||"");
        if(rawRange){
          const match=/^bytes=(\d*)-(\d*)$/.exec(rawRange);
          if(!match||(!match[1]&&!match[2]))return send(res,416,{ok:false,error:"Rentang unduhan tidak valid."},{"content-range":"bytes */"+size});
          if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return send(res,416,{ok:false,error:"Rentang tidak valid."},{"content-range":"bytes */"+size});start=Math.max(0,size-suffix);}
          else{start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):end;}
          if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return send(res,416,{ok:false,error:"Rentang melebihi ukuran MP4."},{"content-range":"bytes */"+size});
          status=206;
        }
        const filename=encodeURIComponent(sanitizedTitle(job.title)+"-"+job.height+"p.mp4");
        const headers={"content-type":"video/mp4","accept-ranges":"bytes","content-length":String(end-start+1),
          "content-disposition":"attachment; filename*=UTF-8''"+filename,"cache-control":"private, no-store",
          "x-content-type-options":"nosniff"};
        if(status===206)headers["content-range"]="bytes "+start+"-"+end+"/"+size;
        res.writeHead(status,headers);
        fs.createReadStream(job.file,{start,end}).on("error",()=>res.destroy()).pipe(res);
        return true;
      }catch{return fail(res,410,"File MP4 sudah dibersihkan. Periksa kembali tautan.");}
    }
    return fail(res,405,"Metode HTTP tidak diizinkan.");
  }
  return {handle,idValid,heightValid,actualHeights,close:()=>clearInterval(sweepTimer)};
}
module.exports={createYoutubeMp4Service,idValid,heightValid,actualHeights,metadataAccessIssue,downloadAccessIssue};
