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
  return ["is_dark","is-dark","noindex","private","restricted","access-restricted-item","access-restricted","access_restricted_item","access_restricted",
    "requires_auth","requires-auth","login_required"].some(key=>flag(record?.[key]));
}

function list(value){
  return Array.isArray(value)?value:typeof value==="string"?[value]:[];
}

async function boundedArchiveJson(url, fetcher, signal, byteLimit, report=()=>{}) {
  const abortStatus=()=>signal.reason?.name==="TimeoutError"?"timeout":"aborted";
  if(signal.aborted){report(abortStatus());return null;}
  let response;
  try{response=await fetcher(url.href,{
    signal,redirect:"error",credentials:"omit",
    headers:{accept:"application/json","user-agent":"ARYANZZ open catalog / public LibriVox discovery"}
  });}catch{report(signal.aborted?abortStatus():"network-error");return null;}
  if(!response.ok||!/^application\/(?:json|[^;]+\+json)(?:;|$)/i.test(response.headers.get("content-type")||"")||
    Number(response.headers.get("content-length"))>byteLimit||!response.body?.getReader){
    await response.body?.cancel().catch(()=>{});
    report(response.ok?"invalid-response":"http-"+response.status);
    return null;
  }
  const reader=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let count=0, value="";
  try{
    for(;;){
      if(signal.aborted){await reader.cancel().catch(()=>{});report(abortStatus());return null;}
      const {done,value:chunk}=await reader.read();
      if(done)break;
      count+=chunk.byteLength;
      if(count>byteLimit){await reader.cancel().catch(()=>{});report("oversize-response");return null;}
      value+=decoder.decode(chunk,{stream:true});
    }
    const json=JSON.parse(value+decoder.decode());
    report("ok");
    return json;
  }catch{await reader.cancel().catch(()=>{});report(signal.aborted?abortStatus():"invalid-response");return null;}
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
export async function searchOpenTitleMedia(query, kind, {fetcher=fetch,signal,dedicated=false,onProviderState=()=>{}}={}){
  const queryWords=[...new Set(words(query))];
  if(kind!=="audio"||!queryWords.length||queryWords.join("").length<3||signal?.aborted)return [];
  // The explicit source picker has a dedicated 16-second total budget.
  // All-platform search retains its shorter, opt-in LibriVox budget.
  const total=AbortSignal.timeout(dedicated?16000:8500);
  const master=signal?AbortSignal.any([signal,total]):total;
  const searchSignal=AbortSignal.any([master,AbortSignal.timeout(dedicated?9500:4800)]);
  const url=new URL("/advancedsearch.php",archiveOrigin);
  const clauses=queryWords.map(word=>'title:"'+word+'"').join(" AND ");
  url.searchParams.set("q","collection:librivoxaudio AND mediatype:audio AND "+clauses);
  url.searchParams.set("fl[]","identifier");
  url.searchParams.set("rows",String(browseLimit));
  url.searchParams.set("page","1");
  url.searchParams.set("output","json");
  try{
    const response=await boundedArchiveJson(url,fetcher,searchSignal,32*1024,state=>onProviderState("search-"+state));
    if(master.aborted||!response)return [];
    const docs=Array.isArray(response?.response?.docs)?response.response.docs:[];
    const ids=[...new Set(docs.slice(0,browseLimit).map(doc=>doc?.identifier)
      .filter(id=>typeof id==="string"&&safeItem.test(id)))].slice(0,lookupLimit);
    if(!ids.length){onProviderState("search-no-match");return [];}
    const metadataStates=[];
    const results=await Promise.all(ids.map(async id=>{
      try{
        const itemSignal=AbortSignal.any([master,AbortSignal.timeout(dedicated?6500:4500)]);
        const info=await boundedArchiveJson(new URL("/metadata/"+encodeURIComponent(id),archiveOrigin),
          fetcher,itemSignal,metadataLimit,state=>metadataStates.push(state));
        return sourceFromItem(info,id,queryWords);
      }catch{return null;}
    }));
    const permitted=master.aborted?[]:results.filter(Boolean);
    onProviderState(permitted.length?"eligible":(metadataStates.includes("ok")?"metadata-no-eligible-original":"metadata-"+(metadataStates[0]||"unavailable")));
    if(fetcher===fetch)permitted.forEach(rememberOriginal);
    return permitted;
  }catch{return [];}
}

// Bind a title pick and its later media request to one exact Archive item.
// The small short-lived cache avoids repeating the official metadata lookup
// for selection and short browser preflight. Actual transfers recheck rights.
const selectedCache = new Map();
function rememberOriginal(result) {
  if (!result) return;
  const key=result.sourceUrl;
  selectedCache.delete(key);
  selectedCache.set(key,{result,until:Date.now()+45_000});
  while(selectedCache.size>32)selectedCache.delete(selectedCache.keys().next().value);
}

export function isArchiveMediaHost(hostname) {
  const host=String(hostname||"").toLowerCase().replace(/\.$/,"");
  return host==="archive.org"||host.endsWith(".archive.org");
}

// Match only canonical public Archive /details or /download URLs and documented
// CDN mirrors. A catalog lookup is required even for a pasted Archive asset.
export function archiveMediaSource(raw) {
  try {
    const url=new URL(raw);
    if(!isArchiveMediaHost(url.hostname)||url.protocol!=="https:"||url.port||url.username||url.password||url.search||url.hash)return null;
    const item=url.origin===archiveOrigin?url.pathname.match(/^\/details\/([^/]+)$/):null;
    const file=item?null:url.pathname.match(/^\/(?:download|(?:\d{1,3}\/)?items)\/([^/]+)\/([^/]+)$/);
    const id=item?.[1]||file?.[1];
    if(!id||!safeItem.test(id))return null;
    if(file){
      const name=decodeURIComponent(file[2]);
      if(!safeAudioName.test(name)||name.includes(".."))return null;
    }
    return {source:archiveOrigin+"/details/"+id,direct:!!file};
  }catch{return null;}
}

export async function resolveOpenTitleMedia(source, {fetcher=fetch,signal,fresh=false,onProviderState=()=>{}}={}) {
  let url;
  try { url=new URL(source); } catch { return null; }
  if(url.origin!==archiveOrigin||url.username||url.password||url.search||url.hash||signal?.aborted)return null;
  const id=url.pathname.match(/^\/details\/([A-Za-z0-9][A-Za-z0-9_-]{0,127})$/)?.[1];
  if(!id)return null;
  const key=archiveOrigin+"/details/"+id;
  const useCache=fetcher===fetch;
  const cached=useCache?selectedCache.get(key):null;
  if(!fresh&&cached&&cached.until>Date.now())return {...cached.result};
  if(useCache)selectedCache.delete(key);
  try{
    const timeout=AbortSignal.timeout(4500);
    const requestSignal=signal?AbortSignal.any([timeout,signal]):timeout;
    let providerState="metadata-unavailable";
    const meta=await boundedArchiveJson(new URL("/metadata/"+id,archiveOrigin),fetcher,requestSignal,metadataLimit,state=>{providerState="metadata-"+state;});
    const result=requestSignal.aborted?null:sourceFromItem(meta,id,[]);
    onProviderState(result?"eligible":(meta?"metadata-no-eligible-original":providerState));
    if(useCache)rememberOriginal(result);
    return result;
  }catch{return null;}
}

export function sameOpenArchiveAsset(destination, original) {
  try{
    const next=new URL(destination), start=new URL(original);
    if(next.protocol!=="https:"||next.port||next.username||next.password||next.search||next.hash||
      start.origin!==archiveOrigin||start.port||start.username||start.password||start.search||start.hash||
      !(next.hostname==="archive.org"||next.hostname.endsWith(".archive.org"))) return false;
    const asset=start.pathname.match(/^\/download\/([^/]+)\/([^/]+)$/);
    if(!asset)return false;
    const expectedId=decodeURIComponent(asset[1]), expectedFile=decodeURIComponent(asset[2]);
    if(!safeItem.test(expectedId)||!safeAudioName.test(expectedFile)||expectedFile.includes(".."))return false;
    const redirect=next.pathname.match(/^\/(?:download|(?:\d{1,3}\/)?items)\/([^/]+)\/([^/]+)$/);
    return !!redirect&&decodeURIComponent(redirect[1])===expectedId&&decodeURIComponent(redirect[2])===expectedFile;
  }catch{return false;}
}
