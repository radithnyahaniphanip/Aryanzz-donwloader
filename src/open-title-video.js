// Explicit opt-in discovery of open Wikimedia Commons originals. No bytes fetched,
// transcoding, claims about playback, or generated resolution menus.
const commons="https://commons.wikimedia.org";
const upload="https://upload.wikimedia.org";
const formats={mp4:["video/mp4"],webm:["video/webm"],ogv:["video/ogg","application/ogg"]};
const licenses={
  "/licenses/by/3.0/":"CC BY 3.0",
  "/licenses/by/4.0/":"CC BY 4.0",
  "/publicdomain/zero/1.0/":"CC0 1.0",
  "/publicdomain/mark/1.0/":"Public Domain Mark 1.0"
};
const limit=4;
const responseLimit=96*1024;
const fileLimit=64*1024*1024;

function cleanWords(value){
  return [...new Set(String(value??"").slice(0,180).normalize("NFKC").toLowerCase()
    .match(/[\p{L}\p{N}]{1,32}/gu)||[])].slice(0,6);
}

async function readSmallJson(response,signal){
  if(!response.ok||!/^application\/json(?:;|$)/i.test(response.headers.get("content-type")||"")||
    Number(response.headers.get("content-length"))>responseLimit||!response.body?.getReader){
    await response.body?.cancel().catch(()=>{});
    return null;
  }
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let value="",size=0;
  try{
    for(;;){
      if(signal.aborted){await reader.cancel().catch(()=>{});return null;}
      const {value:chunk,done}=await reader.read();
      if(done)break;
      size+=chunk.byteLength;
      if(size>responseLimit){await reader.cancel().catch(()=>{});return null;}
      value+=decoder.decode(chunk,{stream:true});
    }
    return JSON.parse(value+decoder.decode());
  }catch{await reader.cancel().catch(()=>{});return null;}
  finally{reader.releaseLock();}
}

function canonical(value,origin){
  const url=new URL(value);
  if(url.origin!==origin||url.username||url.password||url.hash)throw new Error("Unexpected original host or URL");
  return url;
}

function fileName(value){
  return String(value??"").replace(/_/g," ").normalize("NFC");
}

function plainText(value){
  // Output text only; caller must still render using textContent, not innerHTML.
  return String(value??"").slice(0,4000).replace(/<[^>]*>/g,"").replace(/&(?:amp|nbsp);/g,m=>m==="&amp;"?"&":" ")
    .replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,190);
}

function readOriginal(page,queryWords){
  if(page?.ns!==6||page.imagerepository!=="local"||page.missing||page.invalid||
    !/^File:[^<>\\/%?#\u0000-\u001f]{1,200}$/i.test(page.title||""))return null;
  const name=fileName(page.title.slice(5));
  if(!queryWords.every(word=>name.toLowerCase().includes(word)))return null;
  const info=page.imageinfo?.[0];
  const ext=name.split(".").at(-1)?.toLowerCase();
  if(!info||!formats[ext]?.includes(info.mime))return null;
  const [bytes,width,height,duration]=[info.size,info.width,info.height,info.duration].map(Number);
  if(!Number.isSafeInteger(bytes)||bytes<=0||bytes>fileLimit||
    !Number.isSafeInteger(width)||width<1||!Number.isSafeInteger(height)||height<1||
    !Number.isFinite(duration)||duration<=0)return null;
  const metadata=info.extmetadata;
  if(!metadata||metadata.Restrictions?.value!=="")return null;
  try{
    const licenseRaw=canonical(metadata.LicenseUrl?.value,"https://creativecommons.org");
    const licensePath=licenseRaw.pathname.replace(/\/?$/,"/");
    const license=licenses[licensePath];
    if(!license||licenseRaw.search)return null;
    const attribution=plainText(metadata.Artist?.value);
    if(licensePath.startsWith("/licenses/by/")&&
      (metadata.AttributionRequired?.value!=="true"||!attribution||/^(?:unknown|anonymous)$/i.test(attribution)))return null;
    const file=canonical(info.url,upload);
    const originalPath=file.pathname.match(/^\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/);
    if(!originalPath||originalPath[1]!==originalPath[2][0]||fileName(decodeURIComponent(originalPath[3]))!==name)return null;
    for(const key of file.searchParams.keys()){
      const expected={utm_source:"commons.wikimedia.org",utm_campaign:"imageinfo",utm_content:"original"}[key];
      if(!expected||file.searchParams.getAll(key).length!==1||file.searchParams.get(key)!==expected)return null;
    }
    file.search="";
    const source=canonical(info.descriptionurl,commons);
    if(source.search||!source.pathname.startsWith("/wiki/File:")||
      fileName(decodeURIComponent(source.pathname.slice("/wiki/File:".length)))!==name)return null;
    return {
      title:name.replace(/\.[^.]+$/,""),platform:"wikimediacommons",sourceUrl:source.href,url:source.href,
      mediaUrl:file.href,mode:"video",ext,mimeType:info.mime,bytes,providerReportedDimensions:{width,height},
      providerReportedDuration:duration,license,licenseUrl:"https://creativecommons.org"+licensePath,
      attribution:attribution||undefined,downloadRights:"verified-open-original",originalOnly:true,verified:false
    };
  }catch{return null;}
}

export async function searchOpenTitleVideo(query,{fetcher=fetch,signal}={}){
  const queryWords=cleanWords(query);
  if(!queryWords.length||queryWords.join("").length<3||signal?.aborted)return [];
  const deadline=AbortSignal.timeout(4600);
  const searchSignal=signal?AbortSignal.any([signal,deadline]):deadline;
  const url=new URL("/w/api.php",commons);
  const parameters={
    action:"query",generator:"search",gsrnamespace:"6",gsrlimit:String(limit),
    gsrsearch:queryWords.map(word=>"intitle:"+word).join(" ")+" filetype:video",
    format:"json",formatversion:"2",prop:"imageinfo",iilimit:"1",iiprop:"url|mime|size|extmetadata",
    iiextmetadatafilter:"LicenseUrl|Restrictions|AttributionRequired|Artist"
  };
  for(const [name,value] of Object.entries(parameters))url.searchParams.set(name,value);
  try{
    const response=await fetcher(url.href,{signal:searchSignal,redirect:"error",credentials:"omit",
      headers:{accept:"application/json","user-agent":"ARYANZZ open media catalog (https://github.com/radithnyahaniphanip/Aryanzz-donwloader)"}});
    const data=await readSmallJson(response,searchSignal);
    if(searchSignal.aborted||!Array.isArray(data?.query?.pages))return [];
    return data.query.pages.slice(0,limit).map(page=>readOriginal(page,queryWords)).filter(Boolean);
  }catch{return [];}
}
