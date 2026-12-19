import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";

const originalFetch=globalThis.fetch;
let alternateEnabled=false,drummerRecoveryCalls=0,staleNormalCalls=0,expireEveryCdn=false,stallQuickProvider=false,stalePrimary=false,primaryRequests=0;
const shortUrl="https://vt.tiktok.com/ZSpWr1b8a/";
const canonicalUrl="https://www.tiktok.com/@givydev/video/7681592254049307924";
const videoBytes=Uint8Array.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,2,0,105,115,111,109,105,115,111,50]);
const hydration={
  __DEFAULT_SCOPE__:{
    "webapp.video-detail":{
      itemInfo:{
        itemStruct:{
          id:"7681592254049307924",
          desc:"TikTok native page fallback regression",
          author:{uniqueId:"givydev"},
          video:{
            duration:14,
            playAddr:"https://cdn.example/tiktok-video.mp4",
            downloadAddr:"https://cdn.example/tiktok-video.mp4",
            cover:"https://cdn.example/tiktok-cover.jpg",
            bitrateInfo:[{GearName:"normal_720_0",Bitrate:900000,PlayAddr:{UrlList:["https://cdn.example/tiktok-video.mp4"]}}]
          }
        }
      }
    }
  }
};
const malformedShareUrl=canonicalUrl;
const pageHtml='<html><head><link rel="canonical" href="'+malformedShareUrl+'"><meta property="og:title" content="TikTok native page fallback regression"></head><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">'+JSON.stringify(hydration)+'</script></body></html>';

try{
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="vt.tiktok.com"&&url.pathname==="/ZSpWr1b8a/")
      return new Response(null,{status:302,headers:{location:canonicalUrl}});
    if(url.hostname==="vm.tiktok.com")
      return new Response("TikTok Site Maintenance",{status:503,headers:{"content-type":"text/plain"}});
    if(url.hostname==="r.jina.ai"&&url.pathname.includes("vm.tiktok.com/reader-regression/"))
      return new Response("Title: TikTok public redirect reader regression\nURL Source: "+canonicalUrl+"\nMarkdown Content:\nPublic TikTok post",{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    if(url.hostname==="www.tiktok.com"&&(url.pathname==="/@givydev/video/7681592254049307924"||url.pathname==="/video/7681592254049307924"))
      return new Response(pageHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    if(url.hostname==="www.tiktok.com"&&url.pathname==="/oembed"){
      const target=new URL(url.searchParams.get("url")||"https://www.tiktok.com/video/9876543210987654321");
      const id=(target.pathname.match(/video\/(\d{8,})/)||[])[1]||"9876543210987654321";
      if(id==="8876543210987654321")return new Response(JSON.stringify({
        type:"video",title:"TikTok oEmbed playback regression",author_name:"ARYANZZ Test",
        embed_product_id:id,thumbnail_url:"https://cdn.example/tiktok-cover.jpg",
        html:'<iframe src="https://www.tiktok.com/player/v1/'+id+'"></iframe>'
      }),{status:200,headers:{"content-type":"application/json"}});
      return new Response(JSON.stringify({error:"Video unavailable"}),{status:404,headers:{"content-type":"application/json"}});
    }
    if(url.hostname==="www.tiktok.com"&&url.pathname==="/api/item/detail/"){
      const id=url.searchParams.get("itemId");
      if(id==="7681592254049307924")return new Response(JSON.stringify({statusCode:10216,itemInfo:null}),{status:403,headers:{"content-type":"application/json"}});
      if(id==="9876543210987654321")return new Response(JSON.stringify({statusCode:0,itemInfo:{itemStruct:{
        id,desc:"TikTok item detail API regression",author:{uniqueId:"demo"},
        video:{duration:9,playAddr:"https://cdn.example/tiktok-video-api.mp4",downloadAddr:"https://cdn.example/tiktok-video-api.mp4",bitrateInfo:[{GearName:"normal_480_0",Bitrate:500000,PlayAddr:{UrlList:["https://cdn.example/tiktok-video-api.mp4"]}}]}
      }}}),{status:200,headers:{"content-type":"application/json"}});
      return new Response(JSON.stringify({statusCode:10216}),{status:403,headers:{"content-type":"application/json"}});
    }
    if(stalePrimary&&url.hostname==="btch-downloader-api-green.vercel.app"&&url.pathname==="/api/download/tiktok"){
      primaryRequests++;
      return Response.json({success:true,normalized:{title:"Stale primary fixture",media:[{type:"video",url:"https://cdn.example/expired.mp4",mimeType:"video/mp4",ext:"mp4",height:720}]}});
    }
    if(url.hostname==="btch-downloader-api-green.vercel.app")
      return new Response(JSON.stringify({success:false,error:"provider unavailable"}),{status:502,headers:{"content-type":"application/json"}});
    if(stallQuickProvider&&["download-tktk-video.drummerduck.com","tk.seekubo.com","tdownv4.sl-bjs.workers.dev","www.tikwm.com"].includes(url.hostname))
      return new Promise(()=>{});
    if(alternateEnabled&&url.hostname==="download-tktk-video.drummerduck.com"){
      drummerRecoveryCalls++;
      return Response.json({ok:true,data:{title:"Stale metadata",play:"https://cdn.example/expired.mp4"}});
    }
    if(url.hostname==="cdn.example"&&url.pathname==="/expired.mp4"){staleNormalCalls++;return new Response("expired",{status:404});}
    if(alternateEnabled&&url.hostname==="tk.seekubo.com")return Response.json({success:true,data:{title:"Alternate fixture",play:"https://cdn.example/tiktok-video.mp4"}});
    if(alternateEnabled&&url.hostname==="tdownv4.sl-bjs.workers.dev")return Response.json({content_type:"video",download_url:"https://cdn.example/expired.mp4"});
    if(alternateEnabled&&url.pathname==="/api/fetch-media")return new Response("not found",{status:404});
    if(url.hostname==="download-tktk-video.drummerduck.com")
      return new Response(JSON.stringify({ok:false,error:{message:"provider blocked"}}),{status:403,headers:{"content-type":"application/json"}});
    if(url.hostname==="tk.seekubo.com")
      return new Response(JSON.stringify({success:false,error:{message:"provider unavailable"}}),{status:530,headers:{"content-type":"application/json"}});
    if(url.hostname==="tdownv4.sl-bjs.workers.dev")
      return new Response(JSON.stringify({error:"provider unavailable"}),{status:500,headers:{"content-type":"application/json"}});
    if(url.hostname==="www.tikwm.com")
      return new Response(JSON.stringify({code:-1,msg:"Url parsing is failed!"}),{status:200,headers:{"content-type":"application/json"}});
    if(expireEveryCdn&&url.hostname==="cdn.example")return new Response("expired",{status:404});
    if(url.hostname==="cdn.example"&&(url.pathname==="/tiktok-video.mp4"||url.pathname==="/tiktok-video-api.mp4"))
      return new Response(videoBytes,{status:206,headers:{"content-type":"video/mp4","content-length":String(videoBytes.length),"content-range":"bytes 0-"+(videoBytes.length-1)+"/"+videoBytes.length,"accept-ranges":"bytes"}});
    throw new Error("Unexpected mocked fetch: "+url.href);
  };

  const response=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.220"},
    body:JSON.stringify({url:shortUrl,expectedPlatform:"tiktok"})
  }),{});
  assert.equal(response.status,200,"public TikTok short link should fall back to hydration metadata");
  const info=await response.json();
  assert.equal(info.canonicalUrl,canonicalUrl,"canonical link should be extracted from TikTok page metadata");
  assert.equal(info.providerName,"TikTok public page fallback");
  assert.equal(info.title,"TikTok native page fallback regression");
  assert.equal(info.duration,14);
  const readerResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.223"},
    body:JSON.stringify({url:"https://vm.tiktok.com/reader-regression/",expectedPlatform:"tiktok"})
  }),{});
  assert.equal(readerResponse.status,200,"TikTok public-reader fallback should resolve a short link when TikTok returns maintenance errors");
  const readerInfo=await readerResponse.json();
  assert.equal(readerInfo.canonicalUrl,canonicalUrl,"public-reader redirect should recover the canonical TikTok post URL");
  console.log("✔ TikTok short-link redirect and public-reader fallback resolve the exact user link format");
  assert.ok(info.formats.some(item=>item.mode==="video"&&item.ext==="mp4"&&item.height===720));
  const video=info.formats.find(item=>item.mode==="video");
  const probeUrl=new URL(video.downloadUrl);probeUrl.searchParams.set("probe","1");
  const probe=await worker.fetch(new Request(probeUrl.href),{});
  assert.equal(probe.status,200,"native TikTok video stream should pass file signature validation");
  const checked=await probe.json();
  assert.equal(checked.valid,true);
  assert.equal(checked.mimeType,"video/mp4");
  assert.equal(checked.extension,"mp4");
  assert.equal(checked.bytes,videoBytes.length);
  console.log("✔ TikTok short-link canonical metadata, public hydration extraction and MP4 signature preflight pass");
  const embedResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.222"},
    body:JSON.stringify({url:"https://www.tiktok.com/video/8876543210987654321",expectedPlatform:"tiktok"})
  }),{});
  assert.equal(embedResponse.status,200,"public TikTok oEmbed should provide a playback-only fallback");
  const embedInfo=await embedResponse.json();
  assert.equal(embedInfo.providerName,"TikTok Embed Player");
  assert.equal(embedInfo.directDownloadAvailable,false);
  assert.equal(embedInfo.formats.length,0);
  assert.equal(embedInfo.embedUrl,"https://www.tiktok.com/player/v1/8876543210987654321?controls=1&timestamp=1&description=1&music_info=1&rel=0");
  console.log("✔ TikTok oEmbed returns a validated official player fallback without inventing an MP4 download");
  const apiInfoResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.221"},
    body:JSON.stringify({url:"https://www.tiktok.com/video/9876543210987654321",expectedPlatform:"tiktok"})
  }),{});
  assert.equal(apiInfoResponse.status,200,"public item-detail endpoint should supply metadata when page hydration is unavailable");
  const apiInfo=await apiInfoResponse.json();
  assert.equal(apiInfo.providerName,"TikTok public page fallback");
  assert.equal(apiInfo.title,"TikTok item detail API regression");
  assert.equal(apiInfo.duration,9);
  assert.ok(apiInfo.formats.some(item=>item.mode==="video"&&item.height===480));
  const apiVideo=apiInfo.formats.find(item=>item.mode==="video");
  const apiProbeUrl=new URL(apiVideo.downloadUrl);apiProbeUrl.searchParams.set("probe","1");
  const apiProbe=await worker.fetch(new Request(apiProbeUrl.href),{});
  assert.equal(apiProbe.status,200);
  assert.equal((await apiProbe.json()).valid,true);
  console.log("✔ TikTok public item-detail endpoint extracts video metadata and passes MP4 signature preflight");
  alternateEnabled=true;
  const recovered=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.229"},
    body:JSON.stringify({url:canonicalUrl,expectedPlatform:"tiktok",verifyTikTokAlternates:true})
  }),{});
  assert.equal(recovered.status,200);
  const verified=await recovered.json();
  assert.equal(verified.verifiedAlternates,true);
  assert.equal(verified.providerName,"Seekubo fallback");
  assert.equal(verified.formats.length,1);
  assert.equal(verified.formats[0].verified,true);
  assert.equal(verified.formats[0].mimeType,"video/mp4");
  assert.equal(drummerRecoveryCalls,0);
  console.log("✔ TikTok alternate recovery rejects stale candidates and returns only a verified MP4");
  for(const fast of [true,false]){
    const normal=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
      method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.230"},
      body:JSON.stringify({url:canonicalUrl,expectedPlatform:"tiktok",fast})
    }),{});
    assert.equal(normal.status,200);
    const picked=await normal.json();
    assert.equal(picked.providerName,"Seekubo fallback");
    assert.ok(picked.formats.every(item=>item.verified===true&&!item.url.includes("expired.mp4")));
    assert.ok(picked.formats.some(item=>item.mode==="video"&&item.mimeType==="video/mp4"));
  }
  assert.ok(drummerRecoveryCalls>0,"Ordinary check still attempts the current providers");
  assert.ok(staleNormalCalls>0,"Test must see a fast provider's actual 404");
  console.log("✔ Quick and full TikTok checks ignore the fastest stale provider and keep a working MP4");
  stalePrimary=true;
  for(const fast of [true,false]){
    const primary=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
      method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.233"},
      body:JSON.stringify({url:canonicalUrl,expectedPlatform:"tiktok",fast})
    }),{});
    assert.equal(primary.status,200);
    const picked=await primary.json();
    assert.equal(picked.providerName,"Seekubo fallback");
    assert.ok(picked.formats.length&&picked.formats.every(item=>item.verified===true&&!item.url.includes("expired.mp4")));
  }
  assert.ok(primaryRequests>0);
  stalePrimary=false;
  console.log("✔ Stale JSON HTTP 200 from the primary provider cannot bypass file validation.");
  expireEveryCdn=true;
  const dead=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.231"},
    body:JSON.stringify({url:canonicalUrl,expectedPlatform:"tiktok",fast:false})
  }),{});
  const unavailable=await dead.json();
  assert.ok(!(unavailable.formats||[]).some(item=>item.mode==="video"&&item.downloadUrl),
    "Full TikTok check must not revive stale file links from native page metadata");
  console.log("✔ Full scan refuses expired file URLs even when public page metadata is intact.");
  stallQuickProvider=true;
  const started=Date.now();
  const late=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.232"},
    body:JSON.stringify({url:"https://www.tiktok.com/video/8876543210987654321",expectedPlatform:"tiktok",fast:true})
  }),{});
  const limited=await late.json();
  assert.ok(Date.now()-started<11000,"Quick check must reply before Chrome abandons the request");
  assert.equal(limited.providerName,"TikTok Embed Player");
  assert.equal(limited.formats.length,0);
  console.log("✔ A stalled provider does not prevent the quick check returning official playback before the browser timeout.");
}finally{
  globalThis.fetch=originalFetch;
}

// A failed metadata lookup is not evidence of an access restriction.
{
 const source=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
 const classifySource=source.slice(source.indexOf("function isExplicitTikTokRestriction("),source.indexOf("async function freePublicMediaInfo("));
 const routeSource=source.slice(source.indexOf("async function platformMediaInfo("),source.indexOf("async function snackVideoNativePageFallback("));
const scope={
  platformForHost:()=>({providerKey:"tiktok"}),platformBackendConfigured:()=>false,
  freePublicMediaInfo:async()=>scope.upstream,
  genericPublicPageMediaInfo:async()=>{throw new Error("Unexpected generic fallback");},
  scraprBridgeMediaInfo:async()=>{scope.calls++;return Response.json({ok:true,route:"fixture"});}
};
const {isExplicitTikTokRestriction,platformMediaInfo}=new Function("scope",
  "with(scope){"+classifySource+routeSource+";return {isExplicitTikTokRestriction,platformMediaInfo};}")(scope);
assert.equal(isExplicitTikTokRestriction("Native TikTok metadata: no public metadata response"),false);
assert.equal(isExplicitTikTokRestriction("Native TikTok metadata: provider timed out"),false);
assert.equal(isExplicitTikTokRestriction("Provider: HTTP 502"),false);
assert.equal(isExplicitTikTokRestriction("statusCode: 10216"),true);
assert.equal(isExplicitTikTokRestriction("login required"),true);
assert.equal(isExplicitTikTokRestriction("private video"),true);
assert.equal(isExplicitTikTokRestriction("creator disabled downloads"),true);
for(const [status,data,retry] of [
  [502,{ok:false,errorType:"provider_unavailable",fallbackTried:true},true],
  [502,{ok:false,errorType:"source_unavailable_or_restricted"},false],
  [429,{ok:false},false],
  [403,{ok:false},false],
  [502,{ok:false,code:"CREATOR_DOWNLOAD_DISABLED"},false]
]){
  scope.calls=0;
  scope.upstream=Response.json(data,{status});
  const response=await platformMediaInfo({url:"https://aryanzz.example/api/platform/info",
    json:async()=>({url:"https://www.tiktok.com/@fixture/video/123456789012",fast:false})},{});
  assert.equal(scope.calls,retry?1:0);
  assert.equal(response.status,retry?200:status);
}

 console.log("PASS TikTok restriction classification and terminal fallback guards.");
}
