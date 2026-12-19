import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { spawn } from "node:child_process";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync, statSync, writeFileSync, rmSync, renameSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import {pathToFileURL} from "node:url";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const YTDLP = process.env.YTDLP_PATH || "yt-dlp";
const YTDLP_JS_RUNTIME = process.env.YTDLP_JS_RUNTIME || "node";
const API_TOKEN = process.env.PLATFORM_API_TOKEN || (process.env.ARYANZZ_UNIFIED_DOWNLOADER==="true"?process.env.SCRAPR_BRIDGE_TOKEN:"") || "";
const ORIGINS = (process.env.ALLOWED_ORIGINS || "*").split(",").map(x => x.trim());
const TEMP = path.join(os.tmpdir(), "aryanzz-downloads");
const MAX_FILE_BYTES = 500 * 1024 * 1024;
const MAX_DURATION = 3 * 60 * 60;
const MAX_ACTIVE_DOWNLOADS = 2;
let activeDownloads=0,activeExtractors=0;
mkdirSync(TEMP, { recursive: true });

app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin(origin, cb) {
  if (!origin || ORIGINS.includes("*") || ORIGINS.includes(origin)) return cb(null, true);
  return cb(new Error("Origin tidak diizinkan"));
} }));
app.use(express.json({ limit: "20kb" }));
const API_RATE_LIMIT = Math.min(60, Math.max(8, Number(process.env.PLATFORM_RATE_LIMIT) || 30));
app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: API_RATE_LIMIT,
  standardHeaders: true,
  legacyHeaders: false,
  // Public health checks must not consume the small budget reserved for actual media work.
  skip: req => req.originalUrl.split("?")[0] === "/api/health"
}));

const ALLOWED = ["youtube.com","youtu.be","youtube-nocookie.com","tiktok.com","instagram.com","threads.net","threads.com","facebook.com","fb.watch","pinterest.com","pin.it","x.com","twitter.com","reddit.com","redd.it","vimeo.com","dailymotion.com","dai.ly","soundcloud.com","twitch.tv","streamable.com","tumblr.com","bilibili.com","b23.tv","vk.com","ok.ru","rutube.ru","likee.video","snapchat.com","imgur.com","bandcamp.com","mixcloud.com","ted.com","archive.org","loom.com","rumble.com","odysee.com","weibo.com","xiaohongshu.com"];
function validateUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("URL tidak valid."); }
  if (!["http:","https:"].includes(u.protocol)) throw new Error("Hanya URL HTTP/HTTPS yang diizinkan.");
  const host = u.hostname.toLowerCase();
  if (!ALLOWED.some(d => host === d || host.endsWith("." + d))) throw new Error("Domain belum didukung untuk ekstraksi platform.");
  if (u.username || u.password || u.port) throw new Error("URL dengan kredensial atau port khusus tidak diizinkan.");
  return u.href;
}
function classifyExtractorFailure(raw){
  const message=String(raw||"").slice(-24000);
  const failure=(status,code,error)=>Object.assign(new Error(error),{status,code});
  if(/HTTP Error 429|too many requests|rate.limit/i.test(message))return failure(429,"MEDIA_SOURCE_RATE_LIMIT","Platform sedang membatasi permintaan. Coba lagi nanti.");
  if(/sign in|logged[- ]in|log in|login required|private video|private account/i.test(message))return failure(422,"MEDIA_SOURCE_LOGIN_REQUIRED","Sumber meminta akses masuk sehingga file tidak bisa diambil lewat tautan ini.");
  if(/DRM|copyright restriction|not available in your country|geo.restricted|download(?:ing)? (?:is |has been )?disabled/i.test(message))return failure(422,"MEDIA_SOURCE_RESTRICTED","Sumber membatasi akses atau unduhan. Gunakan media yang dapat diunduh dengan izin.");
  if(/HTTP Error (?:401|403)|access denied|forbidden/i.test(message))return failure(422,"MEDIA_SOURCE_ACCESS_DENIED","Platform menolak akses ke media ini. Pastikan tautan publik dan unduhan diizinkan.");
  if(/HTTP Error (?:404|410)|this content (?:isn.t|is not) available|video unavailable|no longer available|has been removed|video not found|post not found/i.test(message))return failure(422,"MEDIA_SOURCE_UNAVAILABLE","Media tidak tersedia dari platform. Periksa apakah tautan masih aktif.");
  if(/read timed out|connect(?:ion)? timed out|operation timed out/i.test(message))return failure(504,"MEDIA_INFO_TIMEOUT","Sumber belum merespons tepat waktu. Coba periksa ulang tautannya.");
  if(/connection reset|temporary failure|network is unreachable|HTTP Error 5\d\d/i.test(message))return failure(502,"MEDIA_SOURCE_NETWORK","Koneksi ke platform gagal sementara. Coba kembali nanti.");
  if(/unsupported URL/i.test(message))return failure(422,"MEDIA_SOURCE_UNSUPPORTED","Jenis tautan ini belum didukung oleh mesin ekstraksi.");
  if(/requested format is not available|no video formats/i.test(message))return failure(422,"MEDIA_FORMAT_UNAVAILABLE","Format media yang diminta tidak tersedia pada sumber.");
  return failure(502,"MEDIA_EXTRACTION_FAILED","Mesin belum berhasil mengambil media dari platform. Coba tautan publik lain atau ulangi nanti.");
}
function run(args, timeout = 180000, signal) {
  if(signal?.aborted)return Promise.reject(Object.assign(new Error("Permintaan dibatalkan."),{status:499}));
  if(activeExtractors>=3)return Promise.reject(Object.assign(new Error("Mesin ekstraksi sedang penuh. Coba lagi dalam 5 detik."),{status:503}));
  activeExtractors++;
  return new Promise((resolve,reject) => {
    let child;
    try{child=spawn(YTDLP,["--no-js-runtimes","--js-runtimes",YTDLP_JS_RUNTIME,"--ignore-config",...args],{stdio:["ignore","pipe","pipe"]});}catch(e){activeExtractors--;reject(e);return;}
    let stdout="",stderr="",done=false;
    const abort=()=>{child.kill("SIGKILL");finish(Object.assign(new Error("Permintaan dibatalkan."),{status:499}));};
    const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Object.assign(new Error("Waktu proses habis. Coba kualitas lebih rendah."),{status:504}));},timeout);
    function finish(err,val){if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);activeExtractors--;err?reject(err):resolve(val);}
    signal?.addEventListener("abort",abort,{once:true});
    child.stdout.on("data",d=>{stdout+=d.toString();if(stdout.length>4_000_000){child.kill("SIGKILL");finish(new Error("Metadata terlalu besar."));}});
    child.stderr.on("data",d=>{stderr+=d.toString();if(stderr.length>24000)stderr=stderr.slice(-24000);});
    child.on("error",()=>finish(new Error("yt-dlp tidak tersedia pada server.")));
    child.on("close",code=>code===0?finish(null,stdout):finish(classifyExtractorFailure(stderr)));
  });
}
function cleanTitle(s){return String(s||"aryanzz-media").replace(/[\\/:*?"<>|\r\n]+/g,"_").slice(0,100);}
function qualityHeight(q){const n=Number(q);return [144,180,240,360,480,720,1080,1440,2160,4320].includes(n)?n:720;}

function runBinary(command,args,timeout=45000,signal){
  if(signal?.aborted)return Promise.reject(Object.assign(new Error("Permintaan dibatalkan."),{status:499}));
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:["ignore","pipe","pipe"]});
    const chunks=[];let size=0,stderr="",done=false;
    const abort=()=>{child.kill("SIGKILL");finish(Object.assign(new Error("Permintaan dibatalkan."),{status:499}));};
    const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Object.assign(new Error("Waktu pemeriksaan media habis."),{status:504}));},timeout);
    function finish(error,value){if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);error?reject(error):resolve(value);}
    signal?.addEventListener("abort",abort,{once:true});
    child.stdout.on("data",chunk=>{size+=chunk.length;if(size>20*1024*1024){child.kill("SIGKILL");finish(new Error("Sampel audio terlalu besar."));return;}chunks.push(chunk);});
    child.stderr.on("data",chunk=>{stderr=(stderr+chunk.toString()).slice(-5000);});
    child.on("error",()=>finish(new Error(command+" tidak tersedia pada container.")));
    child.on("close",code=>code===0?finish(null,Buffer.concat(chunks)):finish(new Error(stderr.trim().split("\n").slice(-3).join(" ").slice(0,700)||command+" gagal.")));
  });
}
function runShazamPayload(payload,timeout=60000){
  return new Promise((resolve,reject)=>{
    const script=path.join(process.cwd(),"server","shazam_recognize.py");
    const child=spawn("python3",[script],{stdio:["pipe","pipe","pipe"]});
    let stdout="",stderr="",done=false;
    const timer=setTimeout(()=>{child.kill("SIGKILL");finish(new Error("Shazam tidak merespons tepat waktu."));},timeout);
    function finish(error,value){if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value);}
    child.stdout.on("data",chunk=>{stdout+=chunk.toString();if(stdout.length>2_000_000){child.kill("SIGKILL");finish(new Error("Respons Shazam terlalu besar."));}});
    child.stderr.on("data",chunk=>{stderr=(stderr+chunk.toString()).slice(-5000);});
    child.on("error",()=>finish(new Error("Python/ShazamIO tidak tersedia pada container.")));
    child.on("close",code=>{
      if(code!==0){finish(new Error(stderr.trim().slice(-700)||"Shazam gagal memproses audio."));return;}
      try{
        const data=JSON.parse(stdout);
        if(!data.ok)finish(new Error(data.error||"Shazam tidak dapat mengenali audio."));
        else finish(null,data);
      }catch{finish(new Error("Respons Shazam tidak valid."));}
    });
    child.stdin.on("error",()=>{});
    child.stdin.end(JSON.stringify(payload));
  });
}
function formatOffset(seconds){
  const n=Math.max(0,Math.floor(Number(seconds)||0));
  return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
}
async function identifyShazamBuffer(buffer){
  if(!Buffer.isBuffer(buffer)||!buffer.length)throw new Error("Sampel audio kosong.");
  return runShazamPayload({audio:buffer.toString("base64")},45000);
}
async function scanShazamMedia(inputPath,skip,every,limit){
  const durationBuffer=await runBinary("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",inputPath],30000);
  const duration=Number(durationBuffer.toString().trim());
  if(!Number.isFinite(duration)||duration<=0)throw new Error("Durasi video/audio tidak dapat dibaca.");
  if(duration>MAX_DURATION)throw new Error("Durasi media melebihi batas 3 jam.");
  const interval=Math.max(12,(skip+1)*12);
  const consecutive=Math.max(1,Math.min(3,every));
  const cap=Math.min(30,Math.max(1,limit));
  const samples=[];
  for(let base=0;base<duration&&samples.length<cap;base+=interval*consecutive){
    for(let j=0;j<consecutive&&samples.length<cap;j++){
      const offset=base+j*12;
      if(offset>=duration)break;
      const audio=await runBinary("ffmpeg",["-hide_banner","-loglevel","error","-ss",String(offset),"-i",inputPath,"-t","12","-vn","-ac","1","-ar","16000","-f","mp3","pipe:1"],35000);
      if(audio.length)samples.push({offset:formatOffset(offset),audio:audio.toString("base64")});
    }
  }
  if(!samples.length)throw new Error("Tidak ada segmen audio yang bisa dipindai.");
  const result=await runShazamPayload({samples},240000);
  return {...result,provider:"Shazam",scannedChunks:samples.length};
}

app.get("/ping",(_req,res)=>res.status(200).send("ok"));
app.get("/api/health",(_req,res)=>res.json({ok:true,service:"ARYANZZ Self-Hosted Downloader",version:"68.0",engine:"yt-dlp + FFmpeg + ShazamIO",maxFileMB:500,maxDurationMinutes:180,platforms:ALLOWED,features:["platform-info","title-search","mp4","mp3","quality-select","progress-stream","shazam-fallback","dj-mix-scan"]}));
function requirePlatformToken(req,res,next){
  if(process.env.CONTAINER_INTERNAL_MODE==="true")return next();
  const supplied=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!API_TOKEN)return res.status(503).json({error:"PLATFORM_API_TOKEN belum dikonfigurasi pada backend."});
  const a=Buffer.from(supplied),b=Buffer.from(API_TOKEN);
  if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:"Token backend tidak valid."});
  next();
}

app.post("/api/search",requirePlatformToken,async(req,res)=>{
  try{
    const query=String(req.body?.query||"").replace(/\s+/g," ").trim();
    if(query.length<2)return res.status(400).json({error:"Masukkan minimal 2 karakter untuk mencari judul video."});
    if(query.length>160)return res.status(400).json({error:"Judul pencarian maksimal 160 karakter."});
    const raw=await run(["--dump-single-json","--flat-playlist","--no-warnings","--skip-download","ytsearch8:"+query],90000);
    const data=JSON.parse(raw);
    const entries=Array.isArray(data.entries)?data.entries:[];
    const results=entries.filter(item=>item&&item.id&&item.title).slice(0,8).map(item=>{
      const videoUrl=typeof item.webpage_url==="string"&&item.webpage_url.startsWith("https://www.youtube.com/")?item.webpage_url:"https://www.youtube.com/watch?v="+encodeURIComponent(String(item.id));
      const thumbs=Array.isArray(item.thumbnails)?item.thumbnails:[];
      const thumbnail=item.thumbnail||thumbs.slice().reverse().find(x=>typeof x?.url==="string"&&x.url.startsWith("https://"))?.url||null;
      return {id:String(item.id).slice(0,80),title:String(item.title).slice(0,300),channel:String(item.channel||item.uploader||"").slice(0,180),duration:Number.isFinite(Number(item.duration))?Number(item.duration):null,thumbnail, url:videoUrl};
    });
    res.json({ok:true,query,results});
  }catch(error){res.status(502).json({error:error.message||"Pencarian judul gagal. Coba kata kunci lain."});}
});

function mediaFormatAvailability(info){
  const all=Array.isArray(info.formats)?info.formats.filter(f=>f&&typeof f==="object"):[];
  // Do not advertise restricted formats or invent qualities by upscaling.
  const formats=all.filter(f=>f.has_drm!==true);
  const heights=[...new Set(formats.filter(f=>f.vcodec&&f.vcodec!=="none"&&f.height).map(f=>Number(f.width)>0?Math.min(Number(f.width),Number(f.height)):Number(f.height)).filter(h=>[144,180,240,360,480,720,1080,1440,2160,4320].includes(h)))].sort((a,b)=>a-b);
  const audioAvailable=formats.some(f=>f.acodec&&f.acodec!=="none")||(!all.length&&info.has_drm!==true&&!!(info.acodec&&info.acodec!=="none"));
  return {heights,audioAvailable,restricted:info.has_drm===true||(all.length>0&&formats.length===0)};
}
function validateDownloadMode(value){
  const mode=value??"video";
  if(mode!=="video"&&mode!=="audio")throw Object.assign(new Error("Mode unduhan tidak valid."),{status:400,code:"MEDIA_MODE_INVALID"});
  return mode;
}
app.post("/api/info",requirePlatformToken,async(req,res)=>{
  const controller=new AbortController();
  res.once("close",()=>{if(!res.writableFinished)controller.abort();});
  try {
    const url=validateUrl(req.body?.url);
    const fast=req.body?.fast===true;
    const raw=await run(["--dump-single-json","--no-warnings","--no-playlist","--skip-download","--socket-timeout",fast?"4":"8","--retries",fast?"0":"1","--extractor-retries",fast?"0":"1",url],fast?6000:18000,controller.signal);
    const info=JSON.parse(raw);
    if(info._type==="playlist"||info._type==="multi_video"||Array.isArray(info.entries))return res.status(422).json({ok:false,code:"MEDIA_COLLECTION",error:"Tautan ini berisi beberapa media. Pilih satu item di Cari Playlist atau tempel tautan file yang spesifik."});
    const {heights,audioAvailable,restricted}=mediaFormatAvailability(info);
    if(restricted)return res.status(422).json({ok:false,code:"MEDIA_SOURCE_RESTRICTED",error:"Format sumber dilindungi dan tidak tersedia untuk unduhan."});
    if(!heights.length&&!audioAvailable)return res.status(422).json({ok:false,code:"MEDIA_FORMAT_UNAVAILABLE",error:"Sumber ini tidak menyediakan MP4 atau audio yang dapat diunduh."});
    res.json({
      ok:true,
      title:info.title||"Media",
      extractor:info.extractor_key||info.extractor||"Media",
      duration:info.duration||null,
      thumbnail:info.thumbnail||null,
      webpage_url:info.webpage_url||url,
      audioAvailable,
      formats:heights.map(height=>({mode:"video",ext:"mp4",height,label:height+"p"}))
    });
  } catch(e){
    if(res.destroyed||res.headersSent)return;
    if(e.status===503)res.setHeader("Retry-After","5");
    if(e.status===504||/read timed out|connect(?:ion)? timed out|operation timed out/i.test(e.message)){
      return res.status(504).json({ok:false,code:"MEDIA_INFO_TIMEOUT",error:"Sumber belum mengirim informasi media tepat waktu. Coba periksa ulang tautannya sebentar lagi."});
    }
    if(/sign in|logged[- ]in|log in|login required/i.test(e.message)){
      return res.status(422).json({ok:false,code:"MEDIA_SOURCE_LOGIN_REQUIRED",error:"Sumber meminta akses masuk sehingga file tidak bisa diambil lewat tautan ini."});
    }
    if(e.status===429)res.setHeader("Retry-After","60");
    res.status(e.status||400).json({ok:false,...(e.code?{code:e.code}:{}),error:e.message});
  }
});
async function handleMediaDownload(req,res){
  if(activeDownloads>=MAX_ACTIVE_DOWNLOADS){res.setHeader("Retry-After","5");return res.status(503).json({ok:false,error:"Antrean unduhan penuh. Coba lagi dalam 5 detik."});}
  activeDownloads++;
  let output,jobDir,released=false;
  const controller=new AbortController(),signal=controller.signal;
  const deadline=setTimeout(()=>controller.abort(),270000);
  res.once("close",()=>{if(!res.writableFinished)controller.abort();});
  const cleanup=()=>{if(released)return;released=true;clearTimeout(deadline);activeDownloads--;if(jobDir)try{rmSync(jobDir,{recursive:true,force:true});}catch{}};
  try {
    const url=validateUrl(req.body?.url||req.query?.url);
    const mode=validateDownloadMode(req.body?.mode??req.query?.mode);
    const rawHeight=req.body?.quality??req.query?.quality;
    const height=qualityHeight(rawHeight);
    if(mode==="video"&&rawHeight!=null&&Number(rawHeight)!==height)throw new Error("Resolusi tidak didukung.");
    const rawBitrate=req.body?.bitrate??req.query?.bitrate;
    const requestedBitrate=Number(rawBitrate);
    if(mode==="audio"&&rawBitrate!=null&&![128,192,256,320].includes(requestedBitrate))throw new Error("Bitrate MP3 tidak didukung.");
    const audioBitrate=[128,192,256,320].includes(requestedBitrate)?requestedBitrate:192;
    const id=randomUUID();
    jobDir=path.join(TEMP,id);
    mkdirSync(jobDir,{mode:0o700});
    output=path.join(jobDir,"media"+(mode==="audio"?".mp3":".mp4"));
    // Bounded fragment concurrency speeds up HLS/DASH while retries absorb transient provider resets.
    const transferTuning=["--retries","2","--fragment-retries","2","--extractor-retries","1","--concurrent-fragments","4","--socket-timeout","10"];
    const args=mode==="audio"
      ? ["--no-warnings","--no-playlist",...transferTuning,"--format","bestaudio/best","--max-filesize",String(MAX_FILE_BYTES),"--match-filter",`duration <= ${MAX_DURATION}`,"-x","--audio-format","mp3","--audio-quality",audioBitrate+"K","-o",output,url]
      : ["--no-warnings","--no-playlist",...transferTuning,"--max-filesize",String(MAX_FILE_BYTES),"--match-filter",`duration <= ${MAX_DURATION}`,"--format",`bv[height=${height}][width>=${height}]+ba/b[height=${height}][width>=${height}]/bv[width=${height}][height>${height}]+ba/b[width=${height}][height>${height}]`,"--merge-output-format","mp4","--remux-video","mp4","-o",output,url];
    await run(args,180000,signal);
    if(!existsSync(output))throw new Error("File hasil tidak ditemukan.");
    const size=statSync(output).size;
    if(size<=0)throw new Error("File hasil kosong.");
    if(size>MAX_FILE_BYTES)throw new Error("File melebihi batas 500 MB.");
    const inspect=async file=>JSON.parse((await runBinary("ffprobe",["-v","error","-show_entries","format=format_name,duration:stream=codec_type,codec_name,width,height,bit_rate","-of","json",file],15000,signal)).toString("utf8"));
    let proof=await inspect(output);
    const duration=Number(proof.format?.duration);
    if(!Number.isFinite(duration)||duration<=0||duration>MAX_DURATION+1)throw new Error("Durasi media hasil tidak valid atau melebihi batas.");
    if(mode==="audio"){
      if(!String(proof.format?.format_name||"").split(",").includes("mp3"))throw new Error("File hasil bukan MP3.");
      let track=proof.streams?.find(x=>x.codec_type==="audio");
      if(track?.codec_name!=="mp3")throw new Error("Stream MP3 tidak valid.");
      if(Number(track.bit_rate)!==audioBitrate*1000){
        const corrected=path.join(jobDir,"corrected.mp3");
        await runBinary("ffmpeg",["-nostdin","-v","error","-i",output,"-map","0:a:0","-vn","-c:a","libmp3lame","-b:a",audioBitrate+"k",corrected],60000,signal);
        proof=await inspect(corrected);
        track=proof.streams?.find(x=>x.codec_type==="audio");
        if(track?.codec_name!=="mp3"||Number(track.bit_rate)!==audioBitrate*1000||Math.abs(Number(proof.format?.duration)-duration)>0.5||!Number.isFinite(Number(proof.format?.duration)))throw new Error("Bitrate atau durasi MP3 hasil tidak sesuai.");
        if(statSync(corrected).size<=0||statSync(corrected).size>MAX_FILE_BYTES)throw new Error("Ukuran MP3 hasil tidak valid.");
        renameSync(corrected,output);
      }
    }else{
      if(!String(proof.format?.format_name||"").split(",").includes("mp4"))throw new Error("File hasil bukan kontainer MP4.");
      const dimensions=proof.streams?.find(x=>x.codec_type==="video");
      const width=Number(dimensions?.width)||0,frameHeight=Number(dimensions?.height)||0;
      const actualHeight=Math.min(width,frameHeight);
      if(!actualHeight)throw new Error("Resolusi video hasil tidak dapat diverifikasi oleh FFprobe.");
      if(actualHeight!==height)throw new Error("Resolusi hasil "+actualHeight+"p tidak sesuai dengan kualitas "+height+"p yang dipilih. File tidak dikirim.");
    }
    // Decode every frame before returning a downloadable file, not just its header.
    await runBinary("ffmpeg",["-nostdin","-v","error","-xerror","-err_detect","explode","-i",output,...(mode==="audio"?["-map","0:a:0"]:["-map","0:v:0","-map","0:a:0?"]),"-f","null","-"],90000,signal);
    if(signal.aborted)throw Object.assign(new Error("Permintaan unduhan melewati batas waktu."),{status:504});
    const requestedTitle=String(req.body?.title||req.query?.title||"aryanzz-media").replace(/\.[a-z0-9]{2,8}$/i,"");
    const filename=cleanTitle(mode==="audio"?requestedTitle+".mp3":requestedTitle+"-"+height+"p.mp4");
    res.setHeader("Cache-Control","no-store");
    if(res.destroyed){cleanup();return;}
    // Preparation has a hard deadline; an active large transfer may take longer.
    // Terminate stalled sockets so abandoned downloads release their queue slot and disk files.
    clearTimeout(deadline);
    res.setTimeout(90000,()=>{
      if(!res.writableFinished&&!res.destroyed){controller.abort();res.destroy();}
    });
    res.download(output,filename,error=>{
      cleanup();
      if(!error||res.destroyed)return;
      // Express expects the callback to terminate a failed transfer. Never
      // leave the browser waiting for a response, or append JSON to a partial MP4.
      if(res.headersSent){res.destroy(error);return;}
      res.removeHeader("Content-Disposition");
      res.removeHeader("Content-Length");
      res.removeHeader("Content-Range");
      res.status(502).json({ok:false,error:"Transfer file dari backend gagal. Coba ulang unduhan."});
    });
  } catch(e){
    cleanup();
    if(!res.headersSent&&!res.destroyed){if(e.status===503)res.setHeader("Retry-After","5");if(e.status===429)res.setHeader("Retry-After","60");res.status(signal.aborted?504:e.status||400).json({ok:false,...(e.code?{code:e.code}:{}),error:e.message});}
  }
}
app.get("/api/download",requirePlatformToken,handleMediaDownload);
app.post("/api/download",requirePlatformToken,handleMediaDownload);

app.post("/api/music/sample",requirePlatformToken,async(req,res)=>{
  let output;
  try{
    const url=validateUrl(req.body?.url);
    const start=Number(req.body?.startSeconds??0),duration=12;
    if(!Number.isFinite(start)||start<0||start>MAX_DURATION-duration)
      return res.status(400).json({error:"Posisi cuplikan video tidak valid."});
    const id=randomUUID();output=path.join(TEMP,id+".mp3");
    const args=["--no-warnings","--no-playlist","--max-filesize",String(MAX_FILE_BYTES),
      "--download-sections","*"+start+"-"+(start+duration),"--force-keyframes-at-cuts",
      "-x","--audio-format","mp3","--audio-quality","5","-o",output,url];
    await run(args,240000);
    if(!existsSync(output))throw new Error("Cuplikan audio tidak ditemukan. Pastikan video publik dan memiliki suara.");
    const size=statSync(output).size;
    if(!size)throw new Error("Cuplikan audio kosong.");
    if(size>10*1024*1024)throw new Error("Cuplikan audio melebihi batas 10 MB.");
    res.setHeader("Cache-Control","no-store");
    res.download(output,"aryanzz-music-sample.mp3",()=>{
      try{if(output&&existsSync(output))unlinkSync(output);}catch{}
    });
  }catch(e){
    try{if(output&&existsSync(output))unlinkSync(output);}catch{}
    if(!res.headersSent)res.status(400).json({error:e.message||"Gagal mengekstrak cuplikan audio."});
  }
});

app.post("/api/music/recognize",requirePlatformToken,express.raw({type:"application/octet-stream",limit:"10mb"}),async(req,res)=>{
  try{
    if(!Buffer.isBuffer(req.body)||!req.body.length)return res.status(400).json({ok:false,error:"Sampel audio kosong."});
    const result=await identifyShazamBuffer(req.body);
    res.json(result);
  }catch(error){res.status(502).json({ok:false,error:error.message||"Shazam gagal mengenali audio."});}
});
app.post("/api/music/scan",requirePlatformToken,express.raw({type:"application/octet-stream",limit:"50mb"}),async(req,res)=>{
  let inputPath;
  try{
    const skip=Number(req.headers["x-scan-skip"]??4);
    const every=Number(req.headers["x-scan-every"]??1);
    const limit=Number(req.headers["x-scan-limit"]??30);
    if(!Number.isInteger(skip)||skip<0||skip>29||!Number.isInteger(every)||every<1||every>3||!Number.isInteger(limit)||limit<1||limit>100)
      return res.status(400).json({ok:false,error:"Pengaturan interval pemindaian tidak valid."});
    if((req.headers["content-type"]||"").includes("application/json")){
      const url=validateUrl(req.body?.url);
      const id=randomUUID();inputPath=path.join(TEMP,id+".mp3");
      await run(["--no-warnings","--no-playlist","--max-filesize",String(MAX_FILE_BYTES),"--match-filter","duration <= "+MAX_DURATION,"-x","--audio-format","mp3","--audio-quality","5","-o",inputPath,url],240000);
    }else{
      if(!Buffer.isBuffer(req.body)||!req.body.length)return res.status(400).json({ok:false,error:"File video/audio kosong."});
      const rawName=String(req.headers["x-media-filename"]||"scan.mp4");
      const ext=(rawName.split(".").pop()||"mp4").toLowerCase().replace(/[^a-z0-9]/g,"");
      const allowed=new Set(["mp4","mov","m4v","webm","mkv","avi","mp3","m4a","aac","wav","ogg","oga","flac","opus"]);
      if(!allowed.has(ext))return res.status(415).json({ok:false,error:"Format video/audio tidak didukung."});
      if(req.body.length>50*1024*1024)return res.status(413).json({ok:false,error:"File melebihi batas 50 MB."});
      inputPath=path.join(TEMP,randomUUID()+"."+ext);
      writeFileSync(inputPath,req.body,{flag:"wx"});
    }
    const result=await scanShazamMedia(inputPath,skip,every,limit);
    res.json(result);
  }catch(error){if(!res.headersSent)res.status(400).json({ok:false,error:error.message||"Pemindaian Shazam gagal."});}
  finally{try{if(inputPath&&existsSync(inputPath))unlinkSync(inputPath);}catch{}}
});

app.use(express.static(path.join(process.cwd(),"public")));
export {app};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 app.listen(PORT,()=>console.log("ARYANZZ listening on "+PORT));
}
