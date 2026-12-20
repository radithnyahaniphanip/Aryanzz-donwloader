import assert from "node:assert/strict";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
async function search(platform,query,mediaType="video"){
  const response=await fetch(base+"/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({query,platform,mediaType}),
    cache:"no-store",
    signal:AbortSignal.timeout(75000)
  });
  const data=await response.json().catch(()=>({}));
  const results=Array.isArray(data?.results)?data.results:[];
  console.log(JSON.stringify({
    platform,query,mediaType,httpStatus:response.status,ok:data?.ok,
    providerDiagnostics:data?.providerDiagnostics||null,
    candidateCount:data?.candidateCount||0,
    returnedPublicResults:results.length,
    verifiedCount:results.filter(item=>item.verified===true&&item.downloadable===true).length,
    searchOnlyCount:results.filter(item=>item.searchOnly===true).length,
    sources:[...new Set(results.map(item=>item.platform).filter(Boolean))],
    sample:results.slice(0,8).map(item=>({title:item.title,platform:item.platform,searchProvider:item.searchProvider||item.provider,verified:item.verified===true,searchOnly:item.searchOnly===true,url:item.url}))
  },null,2));
  assert.equal(response.status,200,platform+" title search must return HTTP 200");
  assert.equal(data?.ok,true,platform+" title search must return ok=true");
  return results;
}

const youtube=await search("youtube","Tabola Bale");
assert.ok(youtube.some(item=>item.platform==="youtube"&&/tabola bale/i.test(String(item.title||""))),
  "Live YouTube title search did not return a Tabola Bale result from YouTube.");

const all=await search("all","Tabola Bale");
assert.ok(all.some(item=>item.platform==="youtube"&&/tabola bale/i.test(String(item.title||""))),
  "Live all-platform search did not include YouTube's Tabola Bale results.");

const youtubeAudio=await search("youtube","Tabola Bale","audio");
assert.ok(youtubeAudio.some(item=>item.platform==="youtube"&&item.mediaMode==="audio"&&/tabola bale/i.test(String(item.title||""))),
  "Live YouTube Audio/MP3 title search did not return a selectable Tabola Bale source in audio mode.");

const selected=youtube.find(item=>item.platform==="youtube"&&/tabola bale/i.test(String(item.title||"")));
assert.ok(selected?.url,"A YouTube search result must expose its original source URL.");
const infoResponse=await fetch(base+"/api/youtube/hybrid/info?url="+encodeURIComponent(selected.url),{
  headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(90000)
});
let info=await infoResponse.json().catch(()=>({}));
console.log("YOUTUBE_SELECTED_SOURCE",JSON.stringify({
  httpStatus:infoResponse.status,providerReady:info.providerReady===true,provider:info.provider,
  title:info.title,providers:info.providers||[],diagnostics:info.diagnostics||[],formats:(info.formats||[]).map(item=>({mode:item.mode,ext:item.ext,height:item.height,videoOnly:item.videoOnly,provider:item.provider,instance:item.instance,downloadUrl:!!item.downloadUrl}))
}));
if(info.providerReady!==true){
  const publicInfoResponse=await fetch(base+"/api/info",{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({url:selected.url}),cache:"no-store",signal:AbortSignal.timeout(60000)
  });
  const publicInfo=await publicInfoResponse.json().catch(()=>({}));
  console.log("YOUTUBE_PUBLIC_API_FALLBACK",JSON.stringify({
    httpStatus:publicInfoResponse.status,providerName:publicInfo.providerName,providerReady:publicInfo.providerReady===true,
    title:publicInfo.title,error:publicInfo.error,
    formats:(publicInfo.formats||[]).map(item=>({mode:item.mode,ext:item.ext,height:item.height,videoOnly:item.videoOnly,downloadUrl:!!item.downloadUrl,mimeType:item.mimeType}))
  }));
  if(publicInfo.providerName==="Public API"&&publicInfo.providerReady===true)info=publicInfo;
}
assert.equal(infoResponse.status,200,"Selecting a YouTube title result must reach the public hybrid media inspector.");
assert.equal(info.providerReady,true,"Selected YouTube title must resolve to at least one public media stream without Railway or login.");
const formats=Array.isArray(info.formats)?info.formats:[];
const selectedVideoId=new URL(selected.url).searchParams.get("v")||new URL(selected.url).pathname.match(/\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/)?.[1]||"";
assert.match(selectedVideoId,/^[A-Za-z0-9_-]{11}$/,"Selected YouTube result must have a valid video ID.");
const mp4=formats.filter(item=>item.mode==="video"&&item.ext==="mp4"&&item.url).sort((a,b)=>(Number(b.height)||0)-(Number(a.height)||0))[0];
const audio=formats.find(item=>item.mode==="audio"&&["m4a","mp3","aac","opus","ogg","webm"].includes(String(item.ext||"").toLowerCase())&&item.url);
assert.ok(mp4,"Selected YouTube title must expose a genuine MP4 stream.");
const probe=async item=>{
  if(info.providerName==="Public API"){
    assert.ok(item.downloadUrl,"Public YouTube provider must route downloads through the verified social-file endpoint.");
    const endpoint=new URL(item.downloadUrl,base);endpoint.searchParams.set("probe","1");
    const response=await fetch(endpoint,{headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(35000)});
    const data=await response.json().catch(()=>({}));
    assert.equal(response.status,200,"Public YouTube "+item.ext+" stream probe must return HTTP 200.");
    assert.equal(data.valid,true,"Public YouTube "+item.ext+" bytes must pass the Worker media-signature check.");
    assert.ok(String(data.mimeType||"").startsWith(item.mode==="audio"?"audio/":"video/"),"Public YouTube media MIME must match the selected mode.");
    return data;
  }
  const endpoint=new URL(base+"/api/youtube/hybrid/file");
  endpoint.searchParams.set("url",item.url);
  endpoint.searchParams.set("instance",item.instance||info.instance||"");
  endpoint.searchParams.set("ext",item.ext);
  endpoint.searchParams.set("title",info.title||selected.title);
  endpoint.searchParams.set("videoId",selectedVideoId);
  endpoint.searchParams.set("mode",item.mode);
  if(Number(item.height)>0)endpoint.searchParams.set("height",String(item.height));
  endpoint.searchParams.set("probe","1");
  const response=await fetch(endpoint,{headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(35000)});
  const data=await response.json().catch(()=>({}));
  assert.equal(response.status,200,"YouTube "+item.ext+" stream probe must return HTTP 200.");
  assert.equal(data.ok,true,"YouTube "+item.ext+" stream must return a real media response.");
  assert.equal(data.signatureValid,true,"YouTube "+item.ext+" stream bytes must match the declared media format.");
  return data;
};
const mp4Probe=await probe(mp4);
assert.ok(audio||mp4.videoOnly!==true,"Selected YouTube source must expose audio or a muxed MP4 stream so browser MP3 extraction can run.");
if(audio)await probe(audio);
console.log("PASS YouTube title selection resolves verified MP4 bytes and an audio source suitable for browser MP3 extraction.",JSON.stringify({mp4Height:mp4.height||0,mp4Provider:mp4.provider||info.provider,audioExt:audio?.ext||"extract-from-muxed-mp4",mp4Bytes:mp4Probe.totalBytes||null}));

console.log("ARYANZZ live title-search diagnostics passed: YouTube video, YouTube Audio/MP3 and all-platform searches returned in-app Tabola Bale results.");
