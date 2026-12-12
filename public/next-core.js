const MAX=96*1024*1024, KINDS={mp4:"video/mp4",mp3:"audio/mpeg",flac:"audio/flac",jpg:"image/jpeg",png:"image/png",webp:"image/webp"};
const limited=(signal,ms)=>AbortSignal.any([signal,AbortSignal.timeout(ms)].filter(Boolean));
export function publicLink(value){
  try{const u=new URL(String(value).trim());if(u.protocol!=="https:"||u.username||u.password||u.port||u.hostname==="localhost"||!u.hostname.includes(".")||/^(?:\d+[.]){3}\d+$/.test(u.hostname))return null;u.hash="";return u.href;}catch{return null}
}
function route(value,origin,path){
  try{const u=new URL(value,origin);return u.origin===origin&&u.pathname===path&&!u.hash&&!u.username&&!u.password?u:null;}catch{return null;}
}
async function json(res){
  const data=await res.json().catch(()=>null);
  if(!res.ok||data?.ok===false||!data)throw new Error(res.status===429?"Sumber membatasi permintaan. Coba lagi nanti.":String(data?.error||"Sumber tidak memberi hasil (HTTP "+res.status+").").slice(0,175));
  return data;
}
export function signature(data,ext){
  const t=(a,b)=>String.fromCharCode(...data.subarray(a,b));
  if(ext==="mp4")return data.length>=12&&t(4,8)==="ftyp";
  if(ext==="mp3")return data.length>=4&&(t(0,3)==="ID3"||data[0]===255&&(data[1]&224)===224&&(data[1]&6)!==0);
  if(ext==="flac")return t(0,4)==="fLaC";
  if(ext==="jpg")return data[0]===255&&data[1]===216&&data[2]===255;
  if(ext==="png")return data[0]===137&&t(1,4)==="PNG"&&data[4]===13&&data[5]===10&&data[6]===26&&data[7]===10;
  if(ext==="webp")return t(0,4)==="RIFF"&&t(8,12)==="WEBP";
  return false;
}
async function prefix(response,ext){
  const reader=response.body?.getReader();if(!reader)return false;
  const p=new Uint8Array(12);let n=0;
  try{while(n<p.length){const {done,value}=await reader.read();if(done)break;const x=value.subarray(0,p.length-n);p.set(x,n);n+=x.length;}return signature(p.subarray(0,n),ext);}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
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
export async function inspectMedia(input,{signal,origin=location.origin,fetcher=fetch,kind="all"}={}){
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
    return {title:input.title,options,source:publicLink(input.attributionUrl||input.sourceUrl),attribution:typeof input.attribution==="string"?input.attribution.slice(0,420):"",note:"Sumber terbuka · "+input.license+". Ukuran dan checksum diperiksa sebelum disimpan."};
  }
  const href=publicLink(input?.url??input);
  if(!href)throw new Error("Tempel tautan HTTPS yang lengkap.");
  const url=new URL(href),direct=url.pathname.match(/\.(mp4|mp3|flac)$/i)?.[1]?.toLowerCase();
  if(direct){
    const target=new URL("/api/direct-file",origin); target.searchParams.set("url",href);target.searchParams.set("filename","aryanzz."+direct);
    const res=await fetcher(target,{...checked(signal,12000),headers:{Range:"bytes=0-63"}});
    if(!res.ok||!await prefix(res,direct))throw new Error("Tautan file merespons, tapi isinya bukan "+direct.toUpperCase()+" yang dapat dibaca.");
    const bytes=Number(res.headers.get("content-range")?.split("/").at(-1))||(res.status===200?Number(res.headers.get("content-length")):0);
    return {title:decodeURIComponent(url.pathname.split("/").pop()),options:[candidate(direct,target,{bytes})].filter(Boolean)};
  }
  const detail=await json(await fetcher(new URL("/api/platform/info",origin),{
    ...checked(signal,23000),method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:href,expectedPlatform:"all",fast:true})}));
  const source=publicLink(detail.canonicalUrl)||href;
  if(detail.isLive||detail.isUpcoming)return {title:detail.title||"TikTok LIVE",source,options:[],note:"Siaran aktif atau terjadwal bukan file unduhan. Gunakan arsip resmi jika terbit."};
  if(/(?:^|\.)tiktok\.com$/.test(new URL(source).hostname)&&new URL(source).pathname.includes("/photo/")){
    const files=new URL("/api/image/extract",origin); files.searchParams.set("url",source);
    const result=await json(await fetcher(files,checked(signal,28000))).catch(error=>({error:error.message}));
    const options=capResults((result.images||[]).slice(0,12).map((x,i)=>candidate(x.ext==="jpeg"?"jpg":x.ext,route(x.downloadUrl,origin,"/api/social-image-file"),{label:"Foto "+(i+1)+" · verifikasi saat simpan"})));
    return {title:detail.title||"TikTok Photo Mode",source,options,note:options.length?"Ini galeri foto, bukan MP4.":result.error||"Foto asli belum disediakan. Buka TikTok dan pilih Simpan foto jika tersedia."};
  }
  async function verify(formats){
    const rows=[];
    for(const f of Array.isArray(formats)?formats:[]){
      const ext=String(f?.ext||"").toLowerCase(),target=route(f.downloadUrl,origin,"/api/social-file");
      if(!["mp4","mp3","flac"].includes(ext)||!target||f.videoOnly||(kind==="video"&&ext!=="mp4")||(kind==="audio"&&ext==="mp4"))continue;
      if(rows.some(x=>x.href===target.href))continue;
      rows.push({href:target.href,url:target,ext,f});
      if(rows.length>=4)break;
    }
    const one=async row=>{try{
      const p=new URL(row.href);p.searchParams.set("probe","1");p.searchParams.delete("preview");
      const proof=await json(await fetcher(p,checked(signal,8500)));
      if(proof.valid!==true||proof.signature!=="valid"||proof.mimeType!==KINDS[row.ext])return null;
      return candidate(row.ext,row.url,{height:row.f.height,bytes:Number(proof.totalBytes||proof.bytes)||0});
    }catch{return null}};
    // Two probes at a time; never let a bad URL preempt verifying other qualities.
    const proved=await Promise.all([0,1].map(async offset=>{const out=[];for(let i=offset;i<rows.length&&!signal?.aborted;i+=2)out.push(await one(rows[i]));return out;}));
    return capResults(proved.flat());
  }
  let options=await verify(detail.formats);
  const c=new URL(source);
  if(!options.length&&c.origin==="https://www.tiktok.com"&&/^\/@[\w.-]+\/video\/\d{8,24}\/?$/.test(c.pathname)&&/^DrummerDuck/i.test(detail.providerName||"")){
    const alternate=await json(await fetcher(new URL("/api/platform/info",origin),{
      ...checked(signal,14000),method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:source,expectedPlatform:"tiktok",verifyTikTokAlternates:true})})).catch(()=>null);
    if(alternate?.verifiedAlternates===true)options=capResults((alternate.formats||[]).filter(f=>f.verified===true&&f.mimeType==="video/mp4"&&kind!=="audio").map(f=>candidate("mp4",route(f.downloadUrl,origin,"/api/social-file"),f)));
  }
  signal?.throwIfAborted();
  return {title:detail.title||"Tautan diperiksa",source,options,note:options.length?"Pemeriksaan awal lolos. File utuh masih dicek sebelum disimpan.":"Tidak ada file asli yang lolos pemeriksaan. Kualitas palsu tidak ditawarkan."};
}
export async function receiveFile(choice,{signal,fetcher=fetch,onProgress=()=>{},origin=location.origin}={}){
  let target;
  for(const name of ["/api/social-file","/api/direct-file","/api/open-video/file","/api/open-audio/file","/api/social-image-file"])target ||= route(choice?.href,origin,name);
  if(!target||KINDS[choice.ext]!==choice.mime)throw new Error("Pilihan file tidak sah.");
  target.searchParams.delete("probe");target.searchParams.delete("preview");
  const res=await fetcher(target,checked(signal,120000));
  if(res.status!==200||!res.body||res.headers.has("content-range"))throw new Error("Sumber tidak mengirim file utuh (HTTP "+res.status+").");
  const mime=(res.headers.get("content-type")||"").split(";")[0].trim();
  if(mime!==choice.mime&&mime!=="application/octet-stream")throw new Error("Sumber mengirim jenis file yang berbeda.");
  const total=Number(res.headers.get("content-length"))||0;
  if(total>MAX||choice.bytes>MAX)throw new Error("File melebihi batas 96 MB di pratinjau.");
  if(choice.bytes&&total&&choice.bytes!==total)throw new Error("Ukuran berubah sejak pemeriksaan awal.");
  const expected=total||choice.bytes;
  // Reject unknown lengths; this mode promises to detect incomplete transfers.
  if(!expected)throw new Error("Ukuran utuh file belum dapat dipastikan.");
  const reader=res.body.getReader();const data=new Uint8Array(expected);let n=0,done=false,head=false;
  try{
    for(;;){const part=await reader.read();if(part.done){done=true;break;}
      signal?.throwIfAborted();
      if(n+part.value.length>expected)throw new Error("Jumlah data melebihi ukuran yang dijanjikan.");
      data.set(part.value,n);n+=part.value.length;
      if(n>=12&&!head){if(!signature(data.subarray(0,12),choice.ext))throw new Error("Isi file tidak cocok.");head=true;}
      onProgress(n,expected);
    }
  }finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(n!==expected||!signature(data,choice.ext))throw new Error("File terpotong atau isinya tidak valid. Tidak disimpan.");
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
