"use strict";
// @coflyn/scrapr is MIT licensed. Copyright (c) 2026 coflyn.
// See integrations/scrapr-bridge/THIRD_PARTY_LICENSE.md for attribution.
const http=require("node:http");
const {URL}=require("node:url");
const {isIP}=require("node:net");
const {timingSafeEqual}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const {createYoutubeMp4Service}=require("./youtube-mp4.cjs");
const {createCreativeFallbackService}=require("./creative-fallback.cjs");
const {createYoutubeAudioService}=require("./youtube-audio.cjs");
const {createVideoStitchService}=require("./ai-video-stitch.cjs");
const HOSTS={
  tiktok:["tiktok.com","tt.site"],youtube:["youtube.com","youtu.be","youtube-nocookie.com"],
  instagram:["instagram.com","instagr.am"],facebook:["facebook.com","fb.watch"],
  twitter:["x.com","twitter.com","t.co"],threads:["threads.net","threads.com"],
  pinterest:["pinterest.com","pin.it"],reddit:["reddit.com","redd.it","v.redd.it"],
  spotify:["open.spotify.com","spotify.link"],applemusic:["music.apple.com"],
  soundcloud:["soundcloud.com","on.soundcloud.com"],bandcamp:["bandcamp.com"],
  bilibili:["bilibili.com","bilibili.tv","b23.tv"],douyin:["douyin.com"],
  pixiv:["pixiv.net"],rednote:["xiaohongshu.com","rednote.com","xhslink.com"],
  terabox:["terabox.com","1024terabox.com","teraboxapp.com"],
  anime:["gogoanime","otakudesu","nimegami","animetosho","anitaku","gogotaku","gogoanime3"],
  comic:["komiku","komikindo","kiryuu","komikcast","asurascans","asuracomic","bacakomik","manhwaindo","mangabats","mangadex.org","mangabat"]
};
const RESOLVER_HOSTS={
  sfile:["sfile.co","sfile.mobi"],safelinku:["sfl.gl","sf1.gl","safelinku.com"],
  mediafire:["mediafire.com"],sub2unlock:["sub2unlock.com","sub2unlock.io"],
  rekonise:["rekonise.com"],pixeldrain:["pixeldrain.com"],catbox:["catbox.moe"],
  krakenfiles:["krakenfiles.com"],doodstream:["doodstream.com","dood.watch","dood.to","dood.so"],
  gdrive:["drive.google.com","docs.google.com"],
  unshorten:["aka.ms","bit.ly","tinyurl.com","t.co","is.gd","rebrand.ly","cutt.ly","s.id"]
};
function publicUrl(value){
  if(typeof value!=="string"||value.length>2048)return null;
  let u;try{u=new URL(value.trim())}catch{return null}
  const h=u.hostname.toLowerCase().replace(/\.$/,"");
  if(!["http:","https:"].includes(u.protocol)||u.port||u.username||u.password
    ||!h||h.startsWith("[")||isIP(h)||h==="localhost"||/(\.localhost|\.local|\.internal|\.test|\.invalid)$/.test(h))return null;
  return u;
}
function hostMatches(host,pattern){
  const h=host.toLowerCase(),p=pattern.toLowerCase();
  if(p.includes("."))return h===p||h.endsWith("."+p);
  return h.split(".").some((part,i,parts)=>i===parts.length-2&&part===p);
}
function inputAllowed(method,input){
  // The upstream unshorten method may follow arbitrary user-controlled
  // redirects. Never expose that SSRF-capable path on a public service
  // without a sandboxed egress proxy and per-hop DNS/private-IP validation.
  if(method==="resolver.unshorten")return false;
  if(method.endsWith(".search")){
    const q=String(input||"").trim();
    return q.length>=2&&q.length<=160&&q.replace(/\s/g,"").length>=2;
  }
  const u=publicUrl(input);if(!u)return false;
  const [group,name]=method.split(".");
  const domains=group==="resolver"?RESOLVER_HOSTS[name]:HOSTS[group];
  return !!domains?.some(domain=>hostMatches(u.hostname,domain));
}
function catalogue(library){
  const methods=[],seen=new Set();
  function walk(obj,path=[],depth=0){
    if(!obj||depth>3||methods.length>=180)return;
    for(const [name,value] of Object.entries(obj)){
      if(!/^[a-z][a-z0-9_]*$/i.test(name)||["constructor","prototype","__proto__"].includes(name))continue;
      const parts=[...path,name],key=parts.join(".");
      if(typeof value==="function"){
        if(parts.length>=2&&!seen.has(key)){
          seen.add(key);methods.push({method:key,group:parts[0],name:parts.slice(1).join(" · "),
            inputType:name==="search"?"query":"url",label:parts.join(" / "),
            enabled:key!=="resolver.unshorten",
            reason:key==="resolver.unshorten"?"Perlu isolasi jaringan dan perlindungan SSRF per redirect.":null});
        }
      }else if(value&&typeof value==="object")walk(value,parts,depth+1);
    }
  }
  walk(library);return methods.sort((a,b)=>a.group.localeCompare(b.group)||a.method.localeCompare(b.method));
}
function methodFn(library,path,allowed){
  if(!allowed.has(path))return null;
  let obj=library;
  for(const k of path.split(".")){
    if(!obj||!Object.prototype.hasOwnProperty.call(obj,k))return null;
    obj=obj[k];
  }
  return typeof obj==="function"?obj:null;
}
function cleanResult(data){
  const result=data?.result&&typeof data.result==="object"?data.result:{};
  const downloads=Array.isArray(result.downloads)?result.downloads.slice(0,80).map(v=>{
    const link=publicUrl(v?.url);
    return link?{url:link.href,type:String(v.type||"link").slice(0,30),
      quality:String(v.quality||"Sumber asli").slice(0,60)}:null;
  }).filter(Boolean):[];
  const items=Array.isArray(result.items)?result.items.slice(0,80).map(v=>({
    title:String(v?.title||"Item").slice(0,180),url:publicUrl(v?.url)?.href||null
  })):undefined;
  const list=Array.isArray(data?.result)?data.result.slice(0,80).map(v=>({
    title:String(v?.title||"Hasil").slice(0,180),url:publicUrl(v?.url)?.href||null,
    thumbnail:publicUrl(v?.thumbnail)?.href||null
  })):undefined;
  return {ok:data?.status===true,title:String(result.title||"Hasil Scrapr").slice(0,180),
    type:String(result.type||"link").slice(0,30),thumbnail:publicUrl(result.thumbnail)?.href||null,
    downloads,items,list,message:String(data?.message||"").slice(0,350),
    itemCount:Number(result.itemCount)||null,
    url:publicUrl(result.url)?.href||publicUrl(result.destinationUrl)?.href||null};
}
function authorize(req,token){
  const h=String(req.headers.authorization||"");
  if(!h.startsWith("Bearer "))return false;
  const a=Buffer.from(h.slice(7)),b=Buffer.from(token);
  return a.length===b.length&&timingSafeEqual(a,b);
}
function createApp({library,token="",now=Date.now}){
  if(!library||typeof library!=="object")throw Error("Scrapr library belum dimuat.");
  // API keys are optional. A missing token activates strict public rate limits
  // instead of leaking a secret to browser clients.
  if(typeof token!=="string"||(token.length>0&&token.length<24))throw Error("Jika dipakai, token internal minimal 24 karakter.");
  const methods=catalogue(library),allowed=new Set(methods.map(x=>x.method));
  const buckets=new Map();let active=0;
  const youtubeMp4=createYoutubeMp4Service();
  const creative=createCreativeFallbackService();
  const youtubeAudio=createYoutubeAudioService({trustedProxy:!!token});
  const videoStitch=createVideoStitchService({trustedProxy:!!token});
  let videoStitchRuntimeReady=null;
  const send=(res,code,data)=>{
    res.writeHead(code,{"content-type":"application/json; charset=utf-8",
      "cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"});
    res.end(JSON.stringify(data));
  };
  return http.createServer(async(req,res)=>{
    const path=new URL(req.url||"/","http://internal").pathname;
    if(path==="/health"&&req.method==="GET")
      return send(res,200,{ok:true,service:"ARYANZZ Scrapr Bridge",version:"1.7.0",
        provider:"@coflyn/scrapr",license:"MIT",methodCount:methods.length,features:{aiVideoStitch:true,ffmpegStitchModule:true,stitchAuthorization:token?"bridge-token":"disabled"}});
    if(token&&!authorize(req,token))return send(res,401,{ok:false,error:"Otorisasi internal ditolak."});
    if(path==="/ai/video/stitch/health"&&req.method==="GET"){
      if(!token)return send(res,503,{ok:false,ready:false,reason:"bridge-token-required"});
      if(videoStitchRuntimeReady===null){
        const ffmpeg=spawnSync("ffmpeg",["-version"],{stdio:"ignore"});
        const ffprobe=spawnSync("ffprobe",["-version"],{stdio:"ignore"});
        videoStitchRuntimeReady=ffmpeg.status===0&&ffprobe.status===0;
      }
      try{await videoStitch.ready;}catch{
        return send(res,503,{ok:false,ready:false,reason:"video-storage-unavailable",
          persistentStorageReady:false,capacity:videoStitch.capacity()});
      }
      const storage=await videoStitch.storageStatus();
      const persistentRequired=process.env.ARYANZZ_REQUIRE_PERSISTENT_MEDIA_STORAGE==="true";
      const storageReady=storage.available&&(!persistentRequired||storage.persistent);
      const ready=videoStitchRuntimeReady&&storageReady;
      return send(res,ready?200:503,{ok:ready,ready,capacity:videoStitch.capacity(),
        persistentStorageReady:storage.persistent&&storage.available,
        storageAvailable:storage.available,storageFreeBytes:storage.freeBytes,
        storageClassARemaining:storage.classARemaining??null,storageClassBRemaining:storage.classBRemaining??null,
        features:{aiVideoStitch:true,ffmpegStitchModule:true,ffmpeg:videoStitchRuntimeReady,ffprobe:videoStitchRuntimeReady},
        limits:{maxDurationSeconds:120,maxSegments:8,maxSegmentSeconds:15,maxConcurrentJobs:1,maxQueuedJobs:2,retentionSeconds:storage.retentionSeconds}});
    }
    if(path.startsWith("/creative/")){
      const result=await creative.handle(req,res,new URL(req.url,"http://internal"));
      if(result!==false)return;
    }
    if(path.startsWith("/ai/video/stitch")){
      const result=await videoStitch.handle(req,res,new URL(req.url,"http://internal"));
      if(result!==false)return;
    }
    if(path.startsWith("/youtube/audio/")||path.startsWith("/public/audio/")){
      const result=await youtubeAudio.handle(req,res,new URL(req.url,"http://internal"));
      if(result!==false)return;
    }
    if(path.startsWith("/youtube/mp4/")){
      const result=await youtubeMp4.handle(req,res,new URL(req.url,"http://internal"));
      if(result!==false)return;
    }
    if(path==="/catalog"&&req.method==="GET")
      return send(res,200,{ok:true,provider:"@coflyn/scrapr",version:"1.4.0",methods});
    if(path!=="/resolve"||req.method!=="POST")return send(res,404,{ok:false,error:"Endpoint tidak ditemukan."});
    // The publicly accessible tokenless endpoint must NOT trust unverified
    // x-aryanzz-ip / x-forwarded-for request headers supplied by strangers.
    const ip=String(token?req.headers["x-aryanzz-ip"]||req.socket.remoteAddress:req.socket.remoteAddress||"unknown").slice(0,80);
    const b=buckets.get(ip)||{start:now(),count:0};if(now()-b.start>60000){b.start=now();b.count=0;}
    b.count++;buckets.set(ip,b);if(buckets.size>500)buckets.clear();
    if(b.count>(token?20:12))return send(res,429,{ok:false,error:"Batas permintaan layanan publik per menit tercapai."});
    if(active>=3)return send(res,429,{ok:false,error:"Mesin sedang mengerjakan tiga permintaan. Coba lagi."});
    let raw="",size=0;
    try{
      for await(const part of req){
        size+=part.byteLength;
        if(size>8192)return send(res,413,{ok:false,error:"Permintaan terlalu besar."});
        raw+=part.toString("utf8");
      }
    }catch{return send(res,400,{ok:false,error:"Permintaan gagal dibaca."})}
    let body;try{body=JSON.parse(raw)}catch{return send(res,400,{ok:false,error:"JSON tidak valid."})}
    const method=String(body.method||""),input=String(body.input||"").trim();
    const fn=methodFn(library,method,allowed);
    if(!fn)return send(res,400,{ok:false,error:"Metode Scrapr tidak terdaftar."});
    if(!inputAllowed(method,input))return send(res,400,{ok:false,error:"Masukkan tautan publik dari platform yang sesuai atau kata kunci pencarian. Tautan internal/IP ditolak."});
    active++;
    try{
      const job=Promise.resolve().then(()=>{
        if(["youtube.ytmp3","youtube.ytmp3gg"].includes(method))return fn(input,body.format==="mp3"?"mp3":"mp4");
        if(method==="bandcamp.bandcampdownloader")return fn(input,{quality:["128","192","256","320"].includes(String(body.quality))?String(body.quality):"320"});
        return fn(input);
      });
      void job.then(()=>{active--},()=>{active--});
      let timer;
      try{
        const result=await Promise.race([job,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Provider belum merespons dalam 35 detik.")),35000);})]);
        const data=cleanResult(result);
        return send(res,data.ok?200:422,{...data,method,provider:"@coflyn/scrapr"});
      }finally{clearTimeout(timer)}
    }catch(error){return send(res,502,{ok:false,error:String(error?.message||"Provider gagal.").slice(0,260),code:"PROVIDER_UNAVAILABLE"});}
  });
}
module.exports={createApp,catalogue,publicUrl,inputAllowed,cleanResult};
if(require.main===module){
  const token=process.env.SCRAPR_BRIDGE_TOKEN||"";
  let library;
  try{library=require("@coflyn/scrapr");}
  catch(error){console.error("Tidak bisa memuat @coflyn/scrapr:",error.message);process.exitCode=1;}
  if(library){
    const server=createApp({library,token});
    const port=Number(process.env.PORT)||8789;
    server.listen(port,"0.0.0.0",()=>console.log("Scrapr Bridge aktif di port "+port+"; "+catalogue(library).length+" metode; mode "+(token?"internal":"publik terbatas")+"."));
  }
}
