// Opt-in, provider-authorized discovery only; this never probes media bytes.
const archiveOrigin="https://archive.org";
const browseLimit=6;
const lookupLimit=3;
const maxAudioBytes=64*1024*1024;
const metadataLimit=512*1024;
const safeItem=/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const safeAudioName=/^[A-Za-z0-9][A-Za-z0-9._ -]{0,146}\.mp3$/i;
const publicDomainMark="https://creativecommons.org/publicdomain/mark/1.0/";
const publicDomainDedication="https://creativecommons.org/publicdomain/zero/1.0/";

function words(value){
  return (String(value??"").slice(0,256).normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]{1,36}/gu)||[])
    .filter(word=>word!=="librivox").slice(0,12);
}

function publicDomainRecord(value){
  try{
    const url=new URL(value);
    if(!["https:","http:"].includes(url.protocol)||url.hostname!=="creativecommons.org"||url.port||
      url.username||url.password||url.search||url.hash)return "";
    const normalized="https://creativecommons.org"+url.pathname.replace(/\/?$/,"/");
    return normalized===publicDomainMark||normalized===publicDomainDedication?normalized:"";
  }catch{return "";}
}

function flag(value){
  if(value===undefined||value===null)return false;
  const values=Array.isArray(value)?value:[value];
  return values.some(entry=>!["","false","0","no"].includes(String(entry).trim().toLowerCase()));
}

function restricted(record){
  return ["is_dark","is-dark","noindex","private","restricted","access-restricted-item","access-restricted",
    "requires_auth","requires-auth","login_required"].some(key=>flag(record?.[key]));
}

function list(value){
  return Array.isArray(value)?value:typeof value==="string"?[value]:[];
}

async function boundedArchiveJson(url, fetcher, signal, byteLimit) {
  if(signal.aborted)return null;
  const response=await fetcher(url.href,{
    signal,redirect:"error",credentials:"omit",
    headers:{accept:"application/json","user-agent":"ARYANZZ open catalog / public LibriVox discovery"}
  });
  if(!response.ok||!/^application\/(?:json|[^;]+\+json)(?:;|$)/i.test(response.headers.get("content-type")||"")||
    Number(response.headers.get("content-length"))>byteLimit||!response.body?.getReader){
    await response.body?.cancel().catch(()=>{});
    return null;
  }
  const reader=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let count=0, value="";
  try{
    for(;;){
      if(signal.aborted){await reader.cancel().catch(()=>{});return null;}
      const {done,value:chunk}=await reader.read();
      if(done)break;
      count+=chunk.byteLength;
      if(count>byteLimit){await reader.cancel().catch(()=>{});return null;}
      value+=decoder.decode(chunk,{stream:true});
    }
    return JSON.parse(value+decoder.decode());
  }catch{await reader.cancel().catch(()=>{});return null;}
  finally{reader.releaseLock();}
}

function sourceFromItem(details,id,queryWords){
  const meta=details?.metadata;
  if(!meta||meta.identifier!==id||meta.mediatype!=="audio"||
    !list(meta.collection).includes("librivoxaudio")||
    String(meta.uploader||"").trim().toLowerCase()!=="info@librivox.org"||
    restricted(details)||restricted(meta)||!list(meta.title).length)return null;
  const licenses=list(meta.licenseurl);
  const licenseUrl=publicDomainRecord(licenses[0]);
  if(!licenseUrl||licenses.some(value=>publicDomainRecord(value)!==licenseUrl))return null;
  const title=String(list(meta.title)[0]).replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,200);
  const titleText=title.normalize("NFKC").toLowerCase();
  if(!title||!queryWords.every(word=>titleText.includes(word)))return null;
  // Only the official original, not a rendition, metadata, or an arbitrary link from an item.
  const candidates=(Array.isArray(details.files)?details.files:[]).slice(0,240).filter(file=>{
    const bytes=Number(file?.size);
    return file?.source==="original"&&!restricted(file)&&typeof file.name==="string"&&
      safeAudioName.test(file.name)&&!file.name.includes("..")&&
      /^(?:VBR MP3|MP3|[1-9]\d{0,2}Kbps MP3)$/i.test(String(file.format||""))&&
      Number.isSafeInteger(bytes)&&bytes>0&&bytes<=maxAudioBytes;
  });
  const file=candidates[0];
  if(!file)return null;
  const sourceUrl=archiveOrigin+"/details/"+encodeURIComponent(id);
  return {
    title,platform:"internetarchive",sourceUrl,url:sourceUrl,
    mediaUrl:archiveOrigin+"/download/"+encodeURIComponent(id)+"/"+encodeURIComponent(file.name),
    mode:"audio",ext:"mp3",bytes:Number(file.size),
    license:licenseUrl===publicDomainMark?"Public Domain Mark 1.0":"CC0 1.0",
    licenseUrl,downloadRights:"verified-open-original",verified:false
  };
}

/** Opt-in title search; no pooling of commercial/protected results or unvetted video collections. */
export async function searchOpenTitleMedia(query, kind, {fetcher=fetch,signal}={}){
  const queryWords=[...new Set(words(query))];
  if(kind!=="audio"||!queryWords.length||queryWords.join("").length<3||signal?.aborted)return [];
  const total=AbortSignal.timeout(8500);
  const master=signal?AbortSignal.any([signal,total]):total;
  const searchSignal=AbortSignal.any([master,AbortSignal.timeout(4800)]);
  const url=new URL("/advancedsearch.php",archiveOrigin);
  const clauses=queryWords.map(word=>'title:"'+word+'"').join(" AND ");
  url.searchParams.set("q","collection:librivoxaudio AND mediatype:audio AND "+clauses);
  url.searchParams.set("fl[]","identifier");
  url.searchParams.set("rows",String(browseLimit));
  url.searchParams.set("page","1");
  url.searchParams.set("output","json");
  try{
    const response=await boundedArchiveJson(url,fetcher,searchSignal,32*1024);
    if(master.aborted)return [];
    const docs=Array.isArray(response?.response?.docs)?response.response.docs:[];
    const ids=[...new Set(docs.slice(0,browseLimit).map(doc=>doc?.identifier)
      .filter(id=>typeof id==="string"&&safeItem.test(id)))].slice(0,lookupLimit);
    const results=await Promise.all(ids.map(async id=>{
      try{
        const itemSignal=AbortSignal.any([master,AbortSignal.timeout(4500)]);
        const info=await boundedArchiveJson(new URL("/metadata/"+encodeURIComponent(id),archiveOrigin),
          fetcher,itemSignal,metadataLimit);
        return sourceFromItem(info,id,queryWords);
      }catch{return null;}
    }));
    return master.aborted?[]:results.filter(Boolean);
  }catch{return [];}
}
