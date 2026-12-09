const name="Gamelan angka 1 Kraton Ngayogyakarta";
const file="File:"+name+".ogg";
const canonical="https://commons.wikimedia.org/wiki/File:Gamelan_angka_1_Kraton_Ngayogyakarta.ogg";
const asset="https://upload.wikimedia.org/wikipedia/commons/6/68/Gamelan_angka_1_Kraton_Ngayogyakarta.ogg";
const license="https://creativecommons.org/licenses/by/4.0";
const allowedBytes=1896067;
async function getExact(url,signal,accept){
  try{
    return await fetch(url,{signal,redirect:"manual",credentials:"omit",headers:{accept,"Api-User-Agent":"AryanzzAudioQA/1.0 (aryanzz-donwloader.aryanz.workers.dev)"}});
  }catch{
    throw Error(signal.aborted?"provider-timeout":"provider-network-error");
  }
}
async function boundedBytes(res,max){
  if(!res.body||Number(res.headers.get("content-length"))>max)throw Error("response-size");
  let size=0;const parts=[];const reader=res.body.getReader();
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error("response-size");parts.push(value);}
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const out=new Uint8Array(size);let at=0;for(const part of parts){out.set(part,at);at+=part.byteLength;}return out;
}
function response(p){return Response.json(p,{headers:{"cache-control":"no-store"}});}
export async function proveCommonsAudio(request){
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);let stage="catalog";
  try{
    const api=new URL("https://commons.wikimedia.org/w/api.php");
    api.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:'intitle:"'+name+'"',gsrnamespace:"6",gsrlimit:"4",prop:"imageinfo",iiprop:"url|size|mime|sha1|extmetadata",iiextmetadatafilter:"LicenseShortName|LicenseUrl|Artist|AttributionRequired",format:"json",formatversion:"2",maxlag:"5"}).toString();
    const result=await getExact(api.href,signal,"application/json");
    if(result.status!==200){await result.body?.cancel();return response({ok:false,stage,state:"http-"+result.status});}
    if(!/^application\/json\b/i.test(result.headers.get("content-type")||"")){await result.body?.cancel();return response({ok:false,stage,state:"non-json"});}
    const data=JSON.parse(new TextDecoder().decode(await boundedBytes(result,65536)));
    if(data.error)return response({ok:false,stage,state:"commons-api-error"});
    const page=data.query?.pages?.find(it=>it.pageid===121870274&&it.title===file);
    if(!page)return response({ok:false,stage,state:"exact-title-not-returned",rows:data.query?.pages?.length||0});
    const info=page.imageinfo?.[0],meta=info?.extmetadata;
    const by=String(meta?.Artist?.value||"").match(/\bRTB45\b/i);
    if(info?.url!==asset||info.size!==allowedBytes||!/^application\/ogg$|^audio\/ogg$/i.test(info.mime||"")||
      String(meta?.LicenseUrl?.value||"").replace(/\/$/,"")!==license||!by||
      typeof info.sha1!=="string"||!(/^[a-z0-9]{31,40}$/i.test(info.sha1)))return response({ok:false,stage,state:"metadata-scope-not-confirmed"});
    stage="original";
    const original=await getExact(asset,signal,"audio/ogg,application/ogg");
    if(original.status!==200){await original.body?.cancel();return response({ok:false,stage,state:"http-"+original.status});}
    if(!/^application\/ogg\b|^audio\/ogg\b/i.test(original.headers.get("content-type")||"")){await original.body?.cancel();return response({ok:false,stage,state:"non-audio"});}
    const bytes=await boundedBytes(original,allowedBytes);
    if(bytes.byteLength!==allowedBytes||String.fromCharCode(...bytes.slice(0,4))!=="OggS")return response({ok:false,stage,state:"source-signature-or-size"});
    const hex=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    const base36=BigInt("0x"+hex).toString(36);
    if(info.sha1.toLowerCase()!==hex&&info.sha1.toLowerCase().replace(/^0+/,"")!==base36)return response({ok:false,stage,state:"provider-hash-mismatch"});
    return response({ok:true,stage,state:"verified-original",title:file,creator:"RTB45",license:"CC BY 4.0",licenseUrl:license,canonical,asset,bytes:bytes.byteLength,sha1:hex,format:"OGG original only; no MP3 or commercial catalog claim"});
  }catch(error){return response({ok:false,stage,state:/^provider-(?:network-error|timeout)$/.test(error.message)?error.message:"validation-failed"});}
}
