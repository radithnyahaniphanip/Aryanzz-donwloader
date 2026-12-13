const MAX=96*1024*1024, KINDS={mp4:"video/mp4",mp3:"audio/mpeg",flac:"audio/flac",jpg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",webm:"video/webm",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg"};
const limited=(signal,ms)=>AbortSignal.any([signal,AbortSignal.timeout(ms)].filter(Boolean));
// Bound every wait, including a stalled stream or a fetch adapter ignoring abort.
export function boundedWait(work,signal,ms,message){
  if(signal?.aborted)return Promise.reject(signal.reason);
  return new Promise((resolve,reject)=>{
    const abort=()=>finish(false,signal.reason||new DOMException("Dibatalkan.","AbortError"));
    let settled=false,timer;
    function finish(ok,value){if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);(ok?resolve:reject)(value);}
    timer=setTimeout(()=>finish(false,new DOMException(message,"TimeoutError")),ms);
    signal?.addEventListener("abort",abort,{once:true});
    Promise.resolve().then(work).then(v=>finish(true,v),e=>finish(false,e));
  });
}
function discardBody(response){try{void response?.body?.cancel().catch(()=>{});}catch{}}
function closeReader(reader,done){try{if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}catch{}}
export function checkedLength(raw,known=0){
  const parsed=raw===null?0:(/^[1-9]\d*$/.test(raw)?Number(raw):NaN);
  if(!Number.isSafeInteger(parsed)||parsed<0||!Number.isSafeInteger(known)||known<0)throw new Error("Ukuran file tidak valid.");
  if(parsed>MAX||known>MAX)throw new Error("File melebihi batas 96 MB di pratinjau.");
  if(known&&parsed&&known!==parsed)throw new Error("Ukuran berubah sejak pemeriksaan awal.");
  if(!(parsed||known))throw new Error("Ukuran utuh file belum dapat dipastikan.");
  return parsed||known;
}
export async function fetchDownloadHeaders(target,{signal,fetcher=fetch,credentials="same-origin",budgetMs=20000}={}){
  const deadline=Date.now()+budgetMs;
  for(let attempt=0;attempt<2;attempt++){
    signal?.throwIfAborted();
    const left=deadline-Date.now();
    if(left<=0)throw new DOMException("Sumber tidak merespons.","TimeoutError");
    const controller=new AbortController(),combined=AbortSignal.any([controller.signal,...(signal?[signal]:[])]);
    let res;
    try{res=await boundedWait(()=>fetcher(target,{signal:combined,cache:"no-store",redirect:"error",credentials}),combined,left,"Sumber tidak merespons dalam batas waktu.");}
    catch(error){controller.abort();throw error;}
    // Only retry explicit transient GET responses, not 429, auth, or a timed-out request.
    if(attempt===0&&[502,503,504].includes(res.status)&&!res.headers.has("retry-after")&&deadline-Date.now()>1000){discardBody(res);controller.abort();continue;}
    return res;
  }
}
export function publicLink(value){
  try{const u=new URL(String(value).trim());if(u.protocol!=="https:"||u.username||u.password||u.port||/(?:^|\.)(?:localhost|local)$/.test(u.hostname)||!u.hostname.includes(".")||/^(?:\d+[.]){3}\d+$/.test(u.hostname))return null;u.hash="";return u.href;}catch{return null}
}
export function pastedLinks(value){
  const text=String(value||"").slice(0,12000);
  const exact=/\s/.test(text.trim())?null:publicLink(text);
  if(exact)return [exact];
  const urls=[...text.matchAll(/https:\/\/[^\s<>"'\x60]+/gi)].map(m=>publicLink(m[0].replace(/[),.;!?}\]]+$/g,""))).filter(Boolean);
  return [...new Set(urls)].slice(0,12);
}
function route(value,origin,path){
  try{const u=new URL(value,origin);return u.origin===origin&&u.pathname===path&&!u.hash&&!u.username&&!u.password?u:null;}catch{return null;}
}
function commonsFile(value){
 try{const u=new URL(value);return u.origin==="https://upload.wikimedia.org"&&
 /^\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/]+$/i.test(u.pathname)&&
 !u.username&&!u.password&&!u.search&&!u.hash?u:null;}catch{return null;}
}
async function json(res){
  const data=await res.json().catch(()=>null);
  if(!res.ok||data?.ok===false||!data){
    const error=new Error(res.status===429?"Sumber membatasi permintaan. Coba lagi nanti.":String(data?.error||"Sumber tidak memberi hasil (HTTP "+res.status+").").slice(0,175));
    error.status=res.status;error.detail=data;throw error;
  }
  return data;
}
export function signature(data,ext){
  const t=(a,b)=>String.fromCharCode(...data.subarray(a,b));
  if(ext==="mp4"||ext==="m4a")return data.length>=12&&t(4,8)==="ftyp";
  if(ext==="mp3")return data.length>=4&&(t(0,3)==="ID3"||data[0]===255&&(data[1]&224)===224&&(data[1]&6)!==0);
  if(ext==="flac")return t(0,4)==="fLaC";
  if(ext==="jpg")return data[0]===255&&data[1]===216&&data[2]===255;
  if(ext==="png")return data[0]===137&&t(1,4)==="PNG"&&data[4]===13&&data[5]===10&&data[6]===26&&data[7]===10;
  if(ext==="webp")return t(0,4)==="RIFF"&&t(8,12)==="WEBP";
  if(ext==="gif")return t(0,6)==="GIF87a"||t(0,6)==="GIF89a";
  if(ext==="wav")return t(0,4)==="RIFF"&&t(8,12)==="WAVE";
  if(ext==="ogg")return t(0,4)==="OggS";
  if(ext==="webm")return data[0]===26&&data[1]===69&&data[2]===223&&data[3]===163;
  return false;
}
async function prefix(response,ext,signal){
  const reader=response.body?.getReader();if(!reader)return false;
  const p=new Uint8Array(12);let n=0;
  try{while(n<p.length){const {done,value}=await boundedWait(()=>reader.read(),signal,5000,"Pemeriksaan file tidak menerima data.");if(done)break;const x=value.subarray(0,p.length-n);p.set(x,n);n+=x.length;}return signature(p.subarray(0,n),ext);}
  finally{closeReader(reader,false);}
}
function candidate(ext,url,data={}){
  const height=Number(data.height)||0, bytes=Number(data.bytes)||0;
  if(!KINDS[ext]||!url||bytes>MAX)return null;
  return {ext,mime:KINDS[ext],href:url.href,height,bytes,sha256:data.sha256||"",label:data.label||ext.toUpperCase()+(height?" · "+height+" px":" · asli")};
}
const checked=(signal,ms)=>({signal:limited(signal,ms),cache:"no-store",credentials:"same-origin",redirect:"error"});
function capResults(list){
  const found=new Set();return list.filter(Boolean).filter(x=>{const k=x.ext+":"+x.height+":"+x.label;if(found.has(k))return false;found.add(k);return true;});
}
const mimeFor=(value,ext)=>{
  const v=String(value||"").split(";")[0].trim().toLowerCase();
  return v===KINDS[ext]||v==="application/octet-stream"||
    (ext==="wav"&&["audio/x-wav","audio/wave"].includes(v))||
    (ext==="m4a"&&v==="audio/x-m4a")||(ext==="mp3"&&v==="audio/mp3")||
    (ext==="flac"&&v==="audio/x-flac");
};
function tiktokPost(value){
  const u=new URL(value);
  if(!["www.tiktok.com","m.tiktok.com","tiktok.com"].includes(u.hostname))return null;
  const match=u.pathname.match(/^\/(?:@[\w.-]+\/)?(photo|video)\/(\d{8,24})\/?$/);
  return match?{kind:match[1],id:match[2]}:null;
}
function officialTikTok(value,post){
  try{const u=new URL(value);return post&&u.origin==="https://www.tiktok.com"&&u.pathname==="/player/v1/"+post.id?
    "https://www.tiktok.com/player/v1/"+post.id+"?controls=1&autoplay=0":null;}catch{return null;}
}
export function classifyNextMedia(detail={},source="",options=[]){
 const mode=String(detail.contentKind||"").toLowerCase();
 const video=options.some(x=>x.mime?.startsWith("video/"));
 const audio=options.some(x=>x.mime?.startsWith("audio/"));
 const photos=options.filter(x=>x.mime?.startsWith("image/")).length;
 let canonical=null;try{canonical=new URL(source);}catch{}
 const tiktok=canonical&&tiktokPost(canonical.href);
 const broadcastVideo=detail.isLive===true&&(detail.type==="video"||
   /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}(?:[?#]|$)/.test(String(detail.liveEmbedUrl||""))||
   canonical?.hostname==="www.tiktok.com"&&/^\/@[^/]+\/live\/?$/.test(canonical.pathname));
 const distinctSlides=new Set((Array.isArray(detail.slides)?detail.slides:[]).filter(x=>
   x?.type==="video"||x?.mode==="video").map(x=>x.id||x.url).filter(x=>typeof x==="string"&&x.length<=2048)).size;
 const livePhoto=(mode==="live-photo"||mode==="photo-live"||detail.isLivePhoto===true)&&photos>0&&video;
 if(detail.isUpcoming===true)return "LIVE terjadwal";
 if(detail.isLive===true)return broadcastVideo?"Video LIVE":"Siaran LIVE";
 if(detail.isLiveArchive===true)return "Arsip LIVE";
 if(livePhoto)return "Foto Live";
 if((mode==="video-carousel"||mode==="video-slide"||detail.isVideoSlideshow===true)&&distinctSlides>1)return "Slideshow video";
 if(video&&photos)return "Video + foto";
 if(photos>1)return "Slideshow foto";
 if(photos===1)return "Foto";
 if(video)return "Video biasa";
 if(audio&&tiktok?.kind!=="photo")return "Audio";
 if(tiktok?.kind==="photo")return "Tautan Photo Mode";
 if(tiktok?.kind==="video")return "Tautan video";
 if(canonical?.hostname==="www.tiktok.com"&&/^\/@[^/]+\/live\/?$/.test(canonical.pathname))return "Tautan LIVE · status belum terverifikasi";
 return "";
}
function officialResult(detail,source,options,note){
  const post=tiktokPost(source);
  const player=detail.embedUrl||(detail.ok===true&&post?"https://www.tiktok.com/player/v1/"+post.id:null);
  // A normal TikTok video is offered with sound, never as a silent fallback.
  const checkedOptions=post?.kind==="video"?options.map(x=>x.ext==="mp4"?{...x,requiresAudio:true}:x):options;
  return {title:detail.title||"Tautan diperiksa",source,options:checkedOptions,note,mediaLabel:classifyNextMedia(detail,source,checkedOptions),embed:officialTikTok(player,post)};
}
export async function inspectMedia(input,{signal,origin=location.origin,fetcher=fetch,kind="all",onPreview=()=>{}}={}){
  if(input?.platform==="original"&&input.media)input={...input.media,platform:"original",title:input.title||input.media.title};
  if(input?.platform==="original"&&Array.isArray(input.formats)&&input.license){
    const options=capResults(input.formats.map(f=>{
      const ext=String(f.ext||"").toLowerCase(),path=ext==="mp4"?"/api/open-video/file":"/api/open-audio/file";
      if(!["mp4","flac"].includes(ext)||!Number.isSafeInteger(f.bytes)||f.bytes<=0||!/^[a-f0-9]{64}$/.test(f.sha256||""))return null;
      const u=route(f.downloadUrl,origin,path),item=candidate(ext,u,f);
      if(item&&ext==="flac"&&input.id==="sintel-trailer-audio"&&u.searchParams.get("id")===input.id&&
        f.bytes===4692805&&f.sha256==="171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6")
        item.openAudioId=input.id;
      return item;
    }));
    return {title:input.title,options,mediaLabel:classifyNextMedia({},input.sourceUrl,options),source:publicLink(input.attributionUrl||input.sourceUrl),attribution:typeof input.attribution==="string"?input.attribution.slice(0,420):"",note:"Sumber terbuka · "+input.license+". Ukuran dan checksum diperiksa sebelum disimpan."};
  }
  const href=publicLink(input?.url??input);
  if(!href)throw new Error("Tempel tautan HTTPS yang lengkap.");
  const url=new URL(href),suffix=url.pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const direct=suffix==="jpeg"?"jpg":suffix;
  if(Object.hasOwn(KINDS,direct)){
    const image=KINDS[direct].startsWith("image/");
    const open=commonsFile(href);
    const target=open||new URL(image?"/api/image/file":"/api/direct-file",origin);
    if(!open){target.searchParams.set("url",href);target.searchParams.set("filename","aryanzz."+direct);}
    const res=await fetcher(target,{...checked(signal,12000),credentials:open?"omit":"same-origin",headers:image?{}:{Range:"bytes=0-63"}});
    if(!res.ok||!mimeFor(res.headers.get("content-type"),direct)||!await prefix(res,direct,signal)){
      await res.body?.cancel().catch(()=>{});
      return {title:"File tidak dapat diperiksa",source:href,options:[],note:"Sumber tidak mengirim file "+direct.toUpperCase()+" yang valid."};
    }
    const bytes=Number(res.headers.get("content-range")?.split("/").at(-1))||(res.status===200?Number(res.headers.get("content-length")):0);
    let title=url.pathname.split("/").pop();try{title=decodeURIComponent(title);}catch{}
    const options=[candidate(direct,target,{bytes})].filter(Boolean);
    return {title,source:href,options,mediaLabel:classifyNextMedia({},href,options),note:bytes>MAX?"File melebihi batas 96 MB di pratinjau.":"File asli terdeteksi. Isi lengkap diperiksa saat disimpan."};
  }
  let detail,attemptError;
  const canEscalate=error=>error?.status==null||[500,502,503,504].includes(error.status);
  try{
    detail=await json(await fetcher(new URL("/api/platform/info",origin),{
      ...checked(signal,42000),method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({url:href,expectedPlatform:"all",fast:false})}));
  }catch(error){
    signal?.throwIfAborted();attemptError=error;detail=error.detail||{};
  }
  let source=publicLink(detail.canonicalUrl)||href;
  // Never use a URL on another host as a TikTok creator/post handoff.
  if(/(?:^|\.)tiktok\.com$/.test(url.hostname)&&!/(?:^|\.)tiktok\.com$/.test(new URL(source).hostname))source=href;
  if(detail.isLive||detail.isUpcoming)return officialResult({...detail,title:detail.title||"Siaran langsung"},source,[],"Siaran aktif atau terjadwal bukan file unduhan. Gunakan arsip resmi jika terbit.");
  if(!canEscalate(attemptError))
    return officialResult({title:detail.title},source,[],attemptError.message);
  const preview=officialResult(detail,source,[],"").embed;
  if(preview){signal?.throwIfAborted();onPreview(preview);}
  if(tiktokPost(source)?.kind==="photo"||kind==="image"){
    const isTikTokPhoto=tiktokPost(source)?.kind==="photo";
    // A slideshow's soundtrack is a separate file. Only check the declared,
    // signed audio candidates from the metadata response; never infer from embed.
    const soundtrack=isTikTokPhoto&&kind!=="video"?verify(detail.formats,"audio",2):Promise.resolve([]);
    const files=new URL("/api/image/extract",origin); files.searchParams.set("url",source);
    const result=await json(await fetcher(files,checked(signal,28000))).catch(error=>({error:error.message,code:error.detail?.code}));
    signal?.throwIfAborted();
    const pending=capResults((Array.isArray(result.images)?result.images:[]).slice(0,12).map((x,i)=>candidate(x.ext==="jpeg"?"jpg":x.ext,route(x.downloadUrl,origin,"/api/social-image-file"),{label:"Foto "+(i+1)})));
    const photoCheck=limited(signal,8500);
    const inspected=await Promise.all([0,1,2].map(async index=>{
      const good=[];
      for(let i=index;i<pending.length&&!photoCheck.aborted;i+=3){
        const picture=pending[i];
        try{
          const proof=await fetcher(new URL(picture.href),checked(photoCheck,3500));
          const size=Number(proof.headers.get("content-length"))||0;
          if(!proof.ok||!size||size>MAX||!mimeFor(proof.headers.get("content-type"),picture.ext)){
            await proof.body?.cancel().catch(()=>{});continue;
          }
          if(await prefix(proof,picture.ext,photoCheck))good.push({i,picture:{...picture,bytes:size}});
        }catch{}
      }return good;
    }));
    signal?.throwIfAborted();
    const photos=inspected.flat().sort((a,b)=>a.i-b.i).map(x=>x.picture);
    const motionPhoto=detail.isLivePhoto===true||["live-photo","photo-live"].includes(String(detail.contentKind||"").toLowerCase());
    const motion=motionPhoto&&photos.length?(await verify(detail.formats)).filter(x=>x.mime.startsWith("video/")):[];
    const sounds=(await soundtrack).map(x=>({...x,label:"Audio slideshow · "+x.ext.toUpperCase()+" · asli"}));
    signal?.throwIfAborted();
    const options=[...photos,...motion,...sounds];
    const note=photos.length?photos.length+" dari "+pending.length+" foto lolos pemeriksaan awal; file utuh tetap dicek saat disimpan."+(motion.length?" Foto dan klip geraknya disimpan terpisah.":""):result.code==="CREATOR_DOWNLOAD_DISABLED"?"Kreator menonaktifkan penyimpanan foto.":(result.error?result.error+" ":"")+(isTikTokPhoto?"Di TikTok, pilih Bagikan → Simpan foto jika opsi itu ada.":"Foto asli belum tersedia untuk disimpan.");
    return officialResult({...detail,title:detail.title||(isTikTokPhoto?"TikTok Photo Mode":"Hasil foto")},source,options,note+(sounds.length?" Audio slideshow tersedia sebagai file terpisah.":""));
  }
  async function verify(formats,requestedKind=kind,maxCandidates=6){
    const rows=[];
    for(const f of Array.isArray(formats)?formats:[]){
      const ext=String(f?.ext||"").toLowerCase(),target=route(f.downloadUrl,origin,"/api/social-file");
      if(!["mp4","mp3","flac","m4a","webm","wav","ogg"].includes(ext)||!target||f.videoOnly||(requestedKind==="video"&&!KINDS[ext].startsWith("video/"))||(requestedKind==="audio"&&!KINDS[ext].startsWith("audio/")))continue;
      if(rows.some(x=>x.href===target.href))continue;
      rows.push({href:target.href,url:target,ext,f});
      if(rows.length>=maxCandidates)break;
    }
    const one=async row=>{try{
      const p=new URL(row.href);p.searchParams.set("probe","1");p.searchParams.delete("preview");
      const proof=await json(await fetcher(p,checked(signal,8500)));
      if(proof.valid!==true||proof.signature!=="valid"||proof.mimeType!==KINDS[row.ext])return null;
      return candidate(row.ext,row.url,{height:row.f.height,bytes:Number(proof.totalBytes||proof.bytes)||0});
    }catch{return null}};
    // Three probes at a time; never let a bad URL preempt verifying other qualities.
    const proved=await Promise.all([0,1,2].map(async offset=>{const out=[];for(let i=offset;i<rows.length&&!signal?.aborted;i+=3)out.push(await one(rows[i]));return out;}));
    return capResults(proved.flat());
  }
  let options=await verify(detail.formats);
  const c=new URL(source),isTikTokVideo=tiktokPost(source)?.kind==="video";
  const usable=list=>list.some(f=>kind==="audio"?f.mime.startsWith("audio/"):
    (kind==="video"||isTikTokVideo)?f.mime.startsWith("video/"):true);
  if(!usable(options)&&kind!=="audio"&&canEscalate(attemptError)&&c.origin==="https://www.tiktok.com"&&/^\/@[\w.-]+\/video\/\d{8,24}\/?$/.test(c.pathname)){
    const alternate=await json(await fetcher(new URL("/api/platform/info",origin),{
      ...checked(signal,14000),method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:source,expectedPlatform:"tiktok",verifyTikTokAlternates:true})})).catch(()=>null);
    if(alternate?.verifiedAlternates===true&&Array.isArray(alternate.formats))options=capResults([...options,...alternate.formats.filter(f=>f.verified===true&&f.mimeType==="video/mp4").map(f=>candidate("mp4",route(f.downloadUrl,origin,"/api/social-file"),f))]);
  }
  signal?.throwIfAborted();
  const note=options.length?"Pemeriksaan awal lolos. File utuh masih dicek sebelum disimpan.":attemptError?.message||(tiktokPost(source)?"Tautan TikTok terbaca, tapi sumber tidak mengirim file yang bisa diunduh.":"Tautan terbaca, tapi tidak ada file asli yang lolos pemeriksaan.");
  return officialResult(detail,source,options,note);
}
// Inspect real MP4 track headers without decoding or copying the entire file.
export function mp4AudioVideoTracks(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const fourcc=i=>String.fromCharCode(bytes[i],bytes[i+1],bytes[i+2],bytes[i+3]);
  let budget=8192,audio=false,video=false;
  function boxes(start,end,path){
    for(let i=start;i<end;){
      if(--budget<0||end-i<8)throw new Error("bad box");
      let size=view.getUint32(i),head=8;
      if(size===1){
        if(end-i<16||view.getUint32(i+8)!==0)throw new Error("large box");
        size=view.getUint32(i+12);head=16;
      }else if(size===0)size=end-i;
      if(size<head||size>end-i)throw new Error("bad size");
      const type=fourcc(i+4),body=i+head,next=i+size;
      if((path===""&&type==="moov")||(path==="moov"&&type==="trak")||(path==="trak"&&type==="mdia"))
        boxes(body,next,type);
      if(path==="mdia"&&type==="hdlr"){
        if(next-body<12)throw new Error("bad handler");
        const handler=fourcc(body+8);audio||=handler==="soun";video||=handler==="vide";
      }
      i=next;
    }
  }
  try{boxes(0,bytes.byteLength,"");return {audio,video};}
  catch{return {audio:false,video:false};}
}
// Report measured throughput, not an estimated target or a count of megabytes.
export function createTransferMeter(clock=()=>performance.now()){
  let last={at:clock(),bytes:0},lastShown=-Infinity,rate=0;
  return (bytes,total)=>{
    const at=clock(),done=bytes===total,dt=at-last.at;
    const paint=done||at-lastShown>=250;
    if(dt>=250||(done&&dt>0)){
      const actual=Math.max(0,(bytes-last.bytes)*1000/dt);
      rate=rate===0?actual:rate*.55+actual*.45;
      last={at,bytes};
    }
    if(paint)lastShown=at;
    return {paint,rate,percent:done?100:Math.min(99,Math.floor(bytes/total*100))};
  };
}
export async function receiveFile(choice,{signal,fetcher=fetch,onProgress=()=>{},onVerify=()=>{},origin=location.origin}={}){
  let target;
  for(const name of ["/api/social-file","/api/direct-file","/api/open-video/file","/api/open-audio/file","/api/social-image-file","/api/image/file"])target ||= route(choice?.href,origin,name);
  const open=!target?commonsFile(choice?.href):null;
  target||=open;
  if(!target||KINDS[choice.ext]!==choice.mime)throw new Error("Pilihan file tidak sah.");
  target.searchParams.delete("probe");target.searchParams.delete("preview");
  const transfer=limited(signal,600000);
  const res=await fetchDownloadHeaders(target,{signal:transfer,fetcher,credentials:open?"omit":"same-origin"});
  let expected;
  try{
    if(res.status!==200||!res.body||res.headers.has("content-range"))throw new Error("Sumber tidak mengirim file utuh (HTTP "+res.status+").");
    if(!mimeFor(res.headers.get("content-type"),choice.ext))throw new Error("Sumber mengirim jenis file yang berbeda.");
    expected=checkedLength(res.headers.get("content-length"),choice.bytes??0);
  }catch(error){discardBody(res);throw error;}
  const reader=res.body.getReader();const data=new Uint8Array(expected);let n=0,done=false,head=false;
  try{
    for(;;){
      const part=await boundedWait(()=>reader.read(),transfer,12000,"Tidak ada data baru selama 12 detik. Unduhan dihentikan; tidak ada file yang disimpan.");
      if(part.done){done=true;break;}
      signal?.throwIfAborted();
      if(n+part.value.length>expected)throw new Error("Jumlah data melebihi ukuran yang dijanjikan.");
      data.set(part.value,n);n+=part.value.length;
      if(n>=12&&!head){if(!signature(data.subarray(0,12),choice.ext))throw new Error("Isi file tidak cocok.");head=true;}
      onProgress(n,expected);
    }
  }finally{closeReader(reader,done);}
  if(n!==expected||!signature(data,choice.ext))throw new Error("File terpotong atau isinya tidak valid. Tidak disimpan.");
  onVerify();
  if(choice.ext==="mp4"&&choice.requiresAudio===true){
    const tracks=mp4AudioVideoTracks(data);
    if(!tracks.audio||!tracks.video)throw new Error("MP4 TikTok tidak punya trek video dan audio yang valid. File tidak disimpan.");
  }
  if(choice.sha256){
    const digest=[...new Uint8Array(await crypto.subtle.digest("SHA-256",data))].map(b=>b.toString(16).padStart(2,"0")).join("");
    if(digest!==choice.sha256)throw new Error("Checksum file tidak cocok. Tidak disimpan.");
  }
  signal?.throwIfAborted();
  return new Blob([data],{type:choice.mime});
}
export async function verifyResolution(blob,choice,signal){
  if(choice.ext!=="mp4"||!choice.height)return;
  const url=URL.createObjectURL(blob),v=document.createElement("video"),stop=limited(signal,8500);
  try{await new Promise((resolve,reject)=>{
    if(stop.aborted){reject(stop.reason);return;}
    const fail=()=>reject(new Error("Resolusi video tidak dapat diperiksa."));
    stop.addEventListener("abort",fail,{once:true});
    v.preload="metadata";v.onerror=fail;v.onloadedmetadata=()=>v.videoHeight===choice.height?resolve():reject(new Error("Resolusi file tidak sesuai pilihan."));
    v.src=url;
  });}finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url);}
}
