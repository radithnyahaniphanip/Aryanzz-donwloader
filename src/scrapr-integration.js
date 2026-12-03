// ARYANZZ V2 <-> optional Node.js @coflyn/scrapr (MIT) service.
// Do not bundle Node-only dependencies or run Playwright inside Cloudflare Workers.
// Keep credentials server-side. Do not claim public extractors are always available.
const GROUPS=[
  ["tiktok","TikTok"],["youtube","YouTube"],["instagram","Instagram"],
  ["facebook","Facebook"],["twitter","X / Twitter"],["threads","Threads"],
  ["pinterest","Pinterest"],["reddit","Reddit"],["spotify","Spotify"],
  ["applemusic","Apple Music"],["soundcloud","SoundCloud"],["bandcamp","Bandcamp"],
  ["bilibili","Bilibili"],["douyin","Douyin"],["pixiv","Pixiv"],
  ["rednote","RedNote"],["terabox","TeraBox"],["resolver","File / Shortlink"],
  ["anime","Anime"],["comic","Komik / Manga"]
].map(([id,name])=>({id,name}));
const CLIENT_BUCKETS=new Map();
function safeConnectionError(error){
  const name=String(error?.name||"Error").slice(0,35);
  const message=String(error?.message||"Network error").replace(/https?:\/\/[^\s]+/g,"[remote]").slice(0,120);
  return name+": "+message;
}
function respond(data,status=200,extraHeaders={}){
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8",
    "cache-control":"no-store","x-content-type-options":"nosniff",...extraHeaders}});
}
function bridgeConfig(env){
  const token=typeof env?.SCRAPR_BRIDGE_TOKEN==="string"?env.SCRAPR_BRIDGE_TOKEN:"";
  const value=typeof env?.SCRAPR_BRIDGE_URL==="string"?env.SCRAPR_BRIDGE_URL.trim():"";
  if(!value||(token&&token.length<24))return null;
  try{
    const url=new URL(value);
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash)return null;
    if(/^(localhost|127\.|10\.|192\.168\.|172\.)|\.local$|\.internal$/i.test(url.hostname))return null;
    return {url:url.origin,token};
  }catch{return null}
}
async function upstream(config,path,method="GET",body=null,headers={},timeout=7000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const response=await fetch(config.url+path,{method,
      headers:{...(config.token?{"authorization":"Bearer "+config.token}:{}),"accept":"application/json",
        ...(body?{"content-type":"application/json"}:{}),...headers},
      body:body?JSON.stringify(body):undefined,redirect:"follow",signal:controller.signal});
    const text=(await response.text()).slice(0,220000);
    let json;try{json=JSON.parse(text)}catch{return{status:502,data:{ok:false,error:"Backend Scrapr tidak mengirim JSON yang valid."}}}
    return{status:response.status,data:json};
  }finally{clearTimeout(timer)}
}
// Optional, bounded media-only rescue for the main ARYANZZ downloader.
// Unlike the Scrapr Hub, this runs only if the normal provider has no usable media.
// Scrapr's YouTube methods are not reliable HD muxers or general title search.
// Only method IDs discovered in the live Scrapr catalogue are routable.
// These remain best-effort fallbacks after the native provider. No Spotify
// DRM/stream rippers are exposed through the generic media downloader.
const AUTO_MEDIA_METHODS={
  // These five TikTok IDs were confirmed in the live Railway /catalog response.
  // Run at most three concurrently because the bridge itself caps active jobs at three.
  tiktok:["tiktok.snaptik","tiktok.tiktokio","tiktok.tikdownloader","tiktok.savetik","tiktok.ssstik"],
  instagram:["instagram.direct","instagram.snapsave","instagram.snapinsta","instagram.indown"],
  threads:["threads.threadster"],
  facebook:["facebook.fdown","facebook.snapsave"],
  x:["twitter.direct","twitter.savetwt","twitter.tweeload"],
  twitter:["twitter.direct","twitter.savetwt","twitter.tweeload"],
  pinterest:["pinterest.direct","pinterest.pindown"],
  reddit:["reddit.rapidsave"],
  soundcloud:["soundcloud.klickaud"],
  bandcamp:["bandcamp.direct","bandcamp.bandcampdownloader"],
  bilibili:["bilibili.direct"]
};
export async function resolveScraprMediaFallback(input,env,platform,timeoutMs=11000){
  const config=bridgeConfig(env),methods=AUTO_MEDIA_METHODS[platform];
  if(!config||!methods)return null;
  let source;try{source=new URL(input)}catch{return null}
  if(source.protocol!=="https:"||source.username||source.password||source.port||input.length>2048)return null;
  const timeout=Math.max(3000,Math.min(14000,Number(timeoutMs)||11000));
  const runMethod=async method=>{
    const audioProvider=platform==="soundcloud"||platform==="bandcamp";
    const response=await upstream(config,"/resolve","POST",{method,input:source.href,format:audioProvider?"mp3":"mp4",quality:"320"}, {},timeout);
    const body=response.data;
    if(response.status!==200||body?.ok!==true||!Array.isArray(body.downloads))throw Error("Provider tidak menyediakan media");
    const downloads=body.downloads.filter(item=>{
      try{
        const url=new URL(item?.url);
        return url.protocol==="https:"&&!url.username&&!url.password&&!url.port
          &&(audioProvider||/video|audio|mp4|mp3|m4a|webm/i.test(String(item?.type||"")+" "+String(item?.quality||"")));
      }catch{return false}
    }).slice(0,12).map(item=>({
      url:item.url,type:audioProvider?"audio":String(item.type||"video").slice(0,30),
      quality:String(item.quality||"Sumber").slice(0,60)
    }));
    if(!downloads.length)throw Error("Tidak ada tautan media");
    return {title:String(body.title||"Media").slice(0,180),thumbnail:body.thumbnail||null,
      downloads,method,provider:"@coflyn/scrapr"};
  };
  // Avoid overwhelming the three-job Railway bridge. If the first batch has no
  // verified file, continue to the remaining real catalogue methods.
  for(let index=0;index<methods.length;index+=3){
    try{return await Promise.any(methods.slice(index,index+3).map(runMethod))}
    catch{}
  }
  return null
}

// Bounded HD MP4 service: public job API, never an arbitrary URL proxy.
const YOUTUBE_HD_BUCKETS=new Map();
async function handleScraprYoutubeMp4(request,config){
  if(!config)return respond({ok:false,error:"Layanan MP4 HD belum terhubung."},503);
  const u=new URL(request.url),prefix="/api/scrapr/youtube/mp4/";
  const suffix=u.pathname.slice(prefix.length),method=request.method;
  let endpoint=null,body=null,timeout=12000,stream=false;
  if(suffix==="health"&&method==="GET")endpoint="/youtube/mp4/health";
  else if(suffix==="qualities"&&method==="GET"){
    const id=u.searchParams.get("id")||"";
    if(!/^[A-Za-z0-9_-]{11}$/.test(id))return respond({ok:false,error:"ID YouTube harus tepat 11 karakter."},400);
    endpoint="/youtube/mp4/qualities?id="+encodeURIComponent(id);timeout=40000;
  }else if(suffix==="jobs"&&method==="POST"){
    let data;
    try{
      const raw=await request.text();
      if(raw.length>512)return respond({ok:false,error:"Permintaan terlalu besar."},413);
      data=JSON.parse(raw);
    }catch{return respond({ok:false,error:"JSON tidak valid."},400)}
    if(!data||typeof data!=="object"||Array.isArray(data))return respond({ok:false,error:"JSON tidak valid."},400);
    if(!/^[A-Za-z0-9_-]{11}$/.test(String(data.videoId||""))||
       ![360,480,720,1080,1440,2160,4320].includes(Number(data.height)))
      return respond({ok:false,error:"ID video atau kualitas tidak valid."},400);
    body=JSON.stringify({videoId:String(data.videoId),height:Number(data.height)});
    endpoint="/youtube/mp4/jobs";timeout=42000;
  }else{
    const matched=suffix.match(/^jobs\/([a-f0-9-]{36})(?:\/(file))?$/);
    if(!matched||method!=="GET")return respond({ok:false,error:"Endpoint MP4 tidak dikenal."},404);
    endpoint="/youtube/mp4/"+suffix;stream=matched[2]==="file";
  }
  if(!stream){
    const ip=request.headers.get("cf-connecting-ip")||"unknown";
    const bucket=YOUTUBE_HD_BUCKETS.get(ip)||{start:Date.now(),reads:0,creates:0};
    if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.reads=0;bucket.creates=0;}
    if(method==="POST")bucket.creates++;else bucket.reads++;
    YOUTUBE_HD_BUCKETS.set(ip,bucket);
    if(YOUTUBE_HD_BUCKETS.size>1200)YOUTUBE_HD_BUCKETS.clear();
    if((method==="POST"&&bucket.creates>2)||(method!=="POST"&&bucket.reads>60))
      return respond({ok:false,error:"Batas permintaan server MP4 tercapai. Coba lagi setelah jeda."},429);
  }
  try{
    const headers={"accept":stream?"video/mp4":"application/json",
      ...(config.token?{"authorization":"Bearer "+config.token}:{}),
      ...(body?{"content-type":"application/json"}:{})};
    const range=request.headers.get("range");
    if(stream&&range){
      if(!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return respond({ok:false,error:"Rentang file tidak valid."},416);
      headers.range=range;
    }
    const response=await fetch(config.url+endpoint,{method,headers,body:body||undefined,
      cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(timeout)});
    if(stream&&response.ok&&response.body){
      const upstreamType=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
      if(upstreamType!=="video/mp4"||![200,206].includes(response.status)||
        (response.status===206&&!/^bytes \d+-\d+\/\d+$/.test(response.headers.get("content-range")||""))){
        await response.body.cancel().catch(()=>{});
        return respond({ok:false,code:"MP4_INVALID_FILE_RESPONSE",error:"Server belum mengirim file MP4 yang valid."},502);
      }
      const h=new Headers({"content-type":"video/mp4","cache-control":"private, no-store",
        "x-content-type-options":"nosniff","accept-ranges":"bytes"});
      for(const name of ["content-disposition","content-length","content-range"]){
        const value=response.headers.get(name);if(value)h.set(name,value);
      }
      return new Response(response.body,{status:response.status,headers:h});
    }
    // The upstream service can send HTML on 5xx/maintenance responses; never
    // disguise that as a JSON parse error or leak the HTML to the client.
    const contentType=String(response.headers.get("content-type")||"").toLowerCase();
    const payload=(await response.text()).slice(0,12000);
    let data=null;
    if(contentType.includes("json")||payload.trimStart().startsWith("{")){
      try{data=JSON.parse(payload)}catch{}
    }
    if(!data||typeof data!=="object"||Array.isArray(data)){
      data={
        ok:false,code:"MP4_UPSTREAM_NON_JSON",upstreamStatus:response.status,
        retryable:response.status===429||response.status>=500,
        error:response.status===429
          ?"Layanan MP4 sedang membatasi pemeriksaan kualitas (HTTP 429). Coba lagi sebentar."
          :"Layanan MP4 mengirim halaman error, bukan data kualitas video (HTTP "+response.status+"). Coba lagi nanti atau gunakan sumber lain."
      };
    }
    if(suffix==="health"&&response.ok){
      data.engine="yt-dlp + FFmpeg";
      delete data.vendor;delete data.provider;delete data.providerName;
    }
    for(const key of ["error","message","detail"]){
      if(typeof data[key]==="string")data[key]=data[key].replace(/\\bRailway\\b/gi,"server pemrosesan");
    }
    return respond(data,[200,202,400,401,403,404,405,409,410,416,422,429,502,503,504].includes(response.status)?response.status:502,
      response.headers.get("retry-after")?{"retry-after":response.headers.get("retry-after")}:{});
  }catch(error){
    return respond({ok:false,code:"HD_BACKEND_UNAVAILABLE",
      error:"Server MP4 HD tidak merespons. Coba pemeriksaan kembali.",
      diagnostic:safeConnectionError(error)},502);
  }
}

// MP3-only proxy. A bounded video ID is resolved server-side; no arbitrary URL proxy.
const YOUTUBE_AUDIO_BUCKETS=new Map();
async function handleScraprYoutubeAudio(request,config){
  if(!config)return respond({ok:false,error:"Server audio MP3 belum terhubung."},503);
  const u=new URL(request.url),isPublic=u.pathname.startsWith("/api/scrapr/public/audio/");
  const prefix=isPublic?"/api/scrapr/public/audio/":"/api/scrapr/youtube/audio/";
  const suffix=u.pathname.slice(prefix.length),method=request.method;
  let endpoint=null,body=null,stream=false,timeout=12000;
  if(suffix==="health"&&method==="GET")endpoint="/youtube/audio/health";
  else if(suffix==="jobs"&&method==="POST"){
    let data;try{const raw=await request.text();if(raw.length>1500)return respond({ok:false,error:"Permintaan MP3 terlalu besar."},413);data=JSON.parse(raw)}
    catch{return respond({ok:false,error:"Permintaan MP3 tidak valid."},400)}
    if(!data||typeof data!=="object"||Array.isArray(data))return respond({ok:false,error:"Data MP3 tidak valid."},400);
    const permitted=["soundcloud.com","on.soundcloud.com","bandcamp.com","archive.org","audiomack.com","mixcloud.com",
      "spreaker.com","podbean.com","buzzsprout.com","acast.com","simplecast.com","transistor.fm","captivate.fm","substack.com",
       "tiktok.com","instagram.com","vimeo.com","dailymotion.com","dai.ly"];
    let source=null;
    if(isPublic){
      try{
        const input=new URL(String(data.sourceUrl||""));
        const host=input.hostname.toLowerCase();
        if(input.protocol!=="https:"||input.username||input.password||input.port||String(data.sourceUrl||"").length>850||
          !permitted.some(domain=>host===domain||host.endsWith("."+domain)))throw Error("domain");
        source=input.href;
      }catch{return respond({ok:false,error:"Tautan ini bukan sumber audio publik yang didukung oleh mesin MP3."},400)}
    }
    if((isPublic?!source:!/^[A-Za-z0-9_-]{11}$/.test(String(data.videoId||"")))||
      ![128,192,256,320].includes(Number(data.bitrate)))
      return respond({ok:false,error:"ID video, tautan atau bitrate MP3 tidak valid."},400);
    endpoint=isPublic?"/public/audio/jobs":"/youtube/audio/jobs";timeout=20000;
    body=JSON.stringify(isPublic?{sourceUrl:source,bitrate:Number(data.bitrate)}:{videoId:String(data.videoId),bitrate:Number(data.bitrate)});
  }else{
    const match=suffix.match(/^jobs\/([a-f0-9-]{36})(?:\/(file))?$/);
    if(!match||method!=="GET")return respond({ok:false,error:"Endpoint audio tidak dikenal."},404);
    stream=match[2]==="file";
    // Player may stream and seek without triggering an attachment download.
    endpoint=(isPublic?"/public/audio/":"/youtube/audio/")+suffix+(stream&&u.searchParams.get("inline")==="1"?"?inline=1":"");
  }
  const ip=request.headers.get("cf-connecting-ip")||"unknown";
  if(!stream){
    const bucket=YOUTUBE_AUDIO_BUCKETS.get(ip)||{start:Date.now(),reads:0,writes:0};
    if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.reads=0;bucket.writes=0}
    if(method==="POST")bucket.writes++;else bucket.reads++;
    YOUTUBE_AUDIO_BUCKETS.set(ip,bucket);if(YOUTUBE_AUDIO_BUCKETS.size>1000)YOUTUBE_AUDIO_BUCKETS.clear();
    if((method==="POST"&&bucket.writes>4)||(method==="GET"&&bucket.reads>150))
      return respond({ok:false,error:"Batas mesin MP3 tercapai. Coba lagi setelah jeda."},429);
  }
  try{
    const headers={"accept":stream?"audio/mpeg":"application/json",
      ...(config.token?{"authorization":"Bearer "+config.token,"x-aryanzz-ip":ip}:{}),
      ...(body?{"content-type":"application/json"}:{})};
    const range=request.headers.get("range");
    if(stream&&range){
      if(!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return respond({ok:false,error:"Rentang file tidak valid."},416);
      headers.range=range;
    }
    const response=await fetch(config.url+endpoint,{method,headers,body:body||undefined,
      redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(timeout)});
    if(stream&&response.ok&&response.body){
      const upstreamType=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
      if(upstreamType!=="audio/mpeg"||![200,206].includes(response.status)||
        (response.status===206&&!/^bytes \d+-\d+\/\d+$/.test(response.headers.get("content-range")||""))){
        await response.body.cancel().catch(()=>{});
        return respond({ok:false,code:"MP3_INVALID_FILE_RESPONSE",error:"Server belum mengirim file MP3 yang valid."},502);
      }
      const h=new Headers({"content-type":"audio/mpeg","cache-control":"private, no-store",
        "x-content-type-options":"nosniff","accept-ranges":"bytes"});
      for(const name of ["content-disposition","content-length","content-range"]){
        const value=response.headers.get(name);if(value)h.set(name,value);
      }
      return new Response(response.body,{status:response.status,headers:h});
    }
    const raw=(await response.text()).slice(0,12000);
    let data=null;try{data=JSON.parse(raw)}catch{}
    if(!data||typeof data!=="object"||Array.isArray(data)){
      data={ok:false,code:"MP3_UPSTREAM_NON_JSON",upstreamStatus:response.status,
        error:"Server MP3 gagal mengirim data (HTTP "+response.status+")."};
    }
    return respond(data,[200,202,400,401,403,404,405,409,410,416,422,429,502,503,504].includes(response.status)?response.status:502,
      response.headers.get("retry-after")?{"retry-after":response.headers.get("retry-after")}:{});
  }catch(error){
    return respond({ok:false,code:"MP3_BACKEND_UNAVAILABLE",
      error:"Mesin MP3 belum merespons. Coba sumber lain.",diagnostic:safeConnectionError(error)},502);
  }
}

export async function handleScraprApi(request,env){
  const u=new URL(request.url),path=u.pathname,config=bridgeConfig(env);
  if(path.startsWith("/api/scrapr/youtube/mp4/"))return handleScraprYoutubeMp4(request,config);
  if(path.startsWith("/api/scrapr/youtube/audio/"))return handleScraprYoutubeAudio(request,config);
  if(path.startsWith("/api/scrapr/public/audio/"))return handleScraprYoutubeAudio(request,config);
  if(path==="/api/scrapr/creative/health"&&request.method==="GET"){
    if(!config)return respond({ok:true,connected:false,realFiles:false,premiumVideoAI:false,modes:[],
      landscapeAnimation:false,studio3dAnimation:false,activeJobs:0,
      message:"Mesin video lokal FFmpeg belum terhubung."});
    try{
      const result=await upstream(config,"/creative/health","GET",null,{},4500);
      const data=result.data&&typeof result.data==="object"?result.data:{};
      const range=data.videoDurationRange&&typeof data.videoDurationRange==="object"?data.videoDurationRange:{};
      const connected=result.status===200&&data.ok===true;
      return respond({ok:connected,connected,engine:String(data.engine||"").slice(0,80),
        realFiles:data.realFiles===true,premiumVideoAI:data.premiumVideoAI===true,
        modes:Array.isArray(data.modes)?data.modes.filter(x=>["voice","music","video"].includes(x)).slice(0,3):[],
        landscapeAnimation:data.landscapeAnimation===true,studio3dAnimation:data.studio3dAnimation===true,
        videoDurationRange:{min:Number(range.min)||0,max:Number(range.max)||0},
        activeJobs:Number(data.activeJobs)||0},connected?200:502);
    }catch(error){
      return respond({ok:false,connected:false,realFiles:false,premiumVideoAI:false,modes:[],
        message:"Mesin video lokal belum dapat dijangkau.",diagnostic:safeConnectionError(error)},502);
    }
  }
  if(path==="/api/scrapr/status"&&request.method==="GET"){
    if(!config)return respond({ok:true,connected:false,groups:GROUPS,
      message:"Scrapr Node.js belum dihubungkan. Semua metode tersedia sebagai paket, tetapi Cloudflare Workers tidak dapat menjalankan mesin Node ini secara langsung."});
    try{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
      let response;try{response=await fetch(config.url+"/health",{signal:controller.signal,redirect:"follow"})}finally{clearTimeout(timer)}
      const data=await response.json();
      return respond({ok:true,connected:response.ok&&data?.ok===true,groups:GROUPS,
        provider:"@coflyn/scrapr",version:data.version||"1.4.0",methodCount:Number(data.methodCount)||0,
        ...(!response.ok?{diagnostic:"Railway HTTP "+response.status}:{})});
    }catch(error){return respond({ok:true,connected:false,groups:GROUPS,message:"Server Scrapr terdaftar tetapi belum dapat dijangkau.",diagnostic:safeConnectionError(error)})}
  }
  if(path==="/api/scrapr/catalog"&&request.method==="GET"){
    if(!config)return respond({ok:true,connected:false,groups:GROUPS,methods:[],
      message:"Mesin Node.js Scrapr belum terhubung; pasang server Railway dan konfigurasi SCRAPR_BRIDGE_URL."});
    try{
      const result=await upstream(config,"/catalog");
      if(result.status!==200||!Array.isArray(result.data.methods))
        return respond({ok:true,connected:false,groups:GROUPS,methods:[],message:"Katalog Scrapr belum dapat dibaca."});
      const methods=result.data.methods.filter(x=>x&&typeof x.method==="string"&&/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){1,3}$/i.test(x.method))
        .slice(0,180).map(x=>({method:x.method,group:String(x.group||"").slice(0,30),
          label:String(x.label||x.method).slice(0,130),name:String(x.name||x.method).slice(0,80),
          inputType:x.inputType==="query"?"query":"url",enabled:x.enabled!==false,
          reason:String(x.reason||"").slice(0,140)}));
      return respond({ok:true,connected:true,groups:GROUPS,methods,methodCount:methods.length,provider:"@coflyn/scrapr"});
    }catch(error){return respond({ok:true,connected:false,groups:GROUPS,methods:[],message:"Mesin Node.js Scrapr belum merespons.",diagnostic:safeConnectionError(error)})}
  }
  if(path!=="/api/scrapr/resolve"||request.method!=="POST")
    return respond({ok:false,error:"Endpoint Scrapr tidak ditemukan."},404);
  if(!config)return respond({ok:false,code:"SCRAPR_NOT_CONFIGURED",
    error:"Mesin Scrapr belum dihosting. Library Node.js tidak bisa dijalankan langsung pada Worker."},503);
  const ip=request.headers.get("cf-connecting-ip")||"unknown";
  const bucket=CLIENT_BUCKETS.get(ip)||{start:Date.now(),count:0};
  if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.count=0;}
  if(++bucket.count>12)return respond({ok:false,error:"Batas 12 permintaan Scrapr per menit tercapai."},429);
  CLIENT_BUCKETS.set(ip,bucket);if(CLIENT_BUCKETS.size>650)CLIENT_BUCKETS.clear();
  const declared=Number(request.headers.get("content-length")||0);
  if(declared>8192)return respond({ok:false,error:"Permintaan terlalu besar."},413);
  let body;try{
    const raw=await request.text();
    if(raw.length>8192)return respond({ok:false,error:"Permintaan terlalu besar."},413);
    body=JSON.parse(raw);
  }catch{return respond({ok:false,error:"Body JSON tidak valid."},400)}
  const method=String(body?.method||""),input=String(body?.input||"").trim();
  if(!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){1,3}$/i.test(method)||input.length<2||input.length>2048)
    return respond({ok:false,error:"Metode atau input tidak valid."},400);
  try{
    const result=await upstream(config,"/resolve","POST",
      {method,input,format:body?.format==="mp3"?"mp3":"mp4",quality:String(body?.quality||"320")},
      {"x-aryanzz-ip":ip},39000);
    const status=[200,400,401,413,422,429,502,503].includes(result.status)?result.status:502;
    return respond({...result.data,method},status);
  }catch{return respond({ok:false,code:"SCRAPR_UPSTREAM_UNAVAILABLE",
    error:"Mesin Scrapr belum merespons. Cek server Node.js atau coba downloader ARYANZZ yang lama."},502)}
}
