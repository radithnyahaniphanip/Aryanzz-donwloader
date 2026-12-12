import assert from "node:assert/strict";
import worker from "../src/index.js";

const originalFetch=globalThis.fetch;
const photoUrl="https://www.tiktok.com/@demo/photo/1234567890123456789";
const images=[
  "https://p16-common-sign.tiktokcdn-us.com/tos-alisg-i-photomode-sg/first~tplv-photomode-image.jpeg?dr=9616&x-expires=1795053600&x-signature=first",
  "https://p16-common-sign.tiktokcdn-us.com/tos-alisg-i-photomode-sg/second~tplv-photomode-image.jpeg?dr=9616&x-expires=1795053600&x-signature=second"
];
const markdown=[
  "Title: TikTok Photo Mode",
  "URL Source: https://www.tiktok.com/embed/v2/1234567890123456789",
  "Markdown Content:",
  "![Image 1: img]("+images[0]+")",
  "![Image 2: img]("+images[1]+")",
  "![Image 3: img](blob:http://localhost/placeholder)"
].join("\n");
let corsDevCalls=0;
let corsToolsCalls=0;
let relayCalls=0;
let readerCalls=0;
let tikwmCalls=0;
let corsToolsTarget=null;
let firstRelayTarget=null;
let firstReaderUrl=null;
let readerHeaders=null;
let failCorsDev=false;
let failCorsTools=false;
let failRelay=false;
let failReader=false;
let failDirectReader=false;
let tikwmMode="empty";
let officialItem=null;

try{
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="www.tiktok.com"&&url.pathname.includes("/photo/")&&officialItem){
      assert.equal(init.redirect,"manual");
      const json=JSON.stringify({__DEFAULT_SCOPE__:{"webapp.video-detail":{statusCode:0,itemInfo:{itemStruct:officialItem}}}});
      return new Response('<meta property="og:image" content="https://other.example/cover.jpg"><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">'+json+'</script>',{headers:{"content-type":"text/html"}});
    }
    if(url.hostname==="proxy.cors.dev"){
      corsDevCalls++;
      if(failCorsDev)return new Response("cors.dev unavailable",{status:502});
      return new Response(markdown,{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    }
    if(url.hostname==="cors.tools"&&url.pathname==="/read"){
      corsToolsCalls++;
      corsToolsTarget=url.searchParams.get("url");
      assert.equal(corsToolsTarget,"https://www.tiktok.com/embed/v2/1234567890123456789");
      assert.equal(url.searchParams.get("render"),"true");
      assert.equal(url.searchParams.get("format"),"markdown");
      if(failCorsTools)return new Response("reader unavailable",{status:502});
      return new Response(markdown,{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    }
    if(url.hostname==="api.allorigins.win"&&url.pathname==="/raw"){
      relayCalls++;
      firstRelayTarget=url.searchParams.get("url");
      if(failRelay)return new Response("relay unavailable",{status:502});
      return new Response(markdown,{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    }
    if(url.hostname==="r.jina.ai"){
      readerCalls++;
      firstReaderUrl=url.href;
      readerHeaders=new Headers(init.headers||{});
      if(failReader||failDirectReader)return new Response("rate limited",{status:429});
      return new Response(markdown,{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    }
    if(url.hostname==="www.tikwm.com"&&url.pathname==="/api/"){
      tikwmCalls++;
      const data=tikwmMode==="gallery"
        ?{code:0,data:{title:"TikWM Photo Gallery",images}}
        :{code:0,data:{title:"TikWM no gallery",images:[]}};
      return new Response(JSON.stringify(data),{status:200,headers:{"content-type":"application/json"}});
    }
    if(url.hostname==="www.tiktok.com"&&(url.pathname==="/api/item/detail/"||url.pathname==="/api/post/item_list/")){
      return new Response(JSON.stringify({statusCode:10216}),{status:403,headers:{"content-type":"application/json"}});
    }
    if(url.hostname==="api16-normal-c-useast1a.tiktokv.com"||url.hostname==="api16-normal-c-alisg.tiktokv.com"){
      return new Response(JSON.stringify({status_code:10216}),{status:403,headers:{"content-type":"application/json"}});
    }
    if(url.hostname==="api.codetabs.com")return new Response("proxy unavailable",{status:504});
    if(url.hostname==="corsproxy.io")return new Response(JSON.stringify({error:"proxy unavailable"}),{status:401,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected mocked fetch: "+url.href);
  };

  async function extract(rawUrl=photoUrl){
    const requestUrl=new URL("https://aryanzz.example/api/image/extract");
    requestUrl.searchParams.set("url",rawUrl);
    return worker.fetch(new Request(requestUrl.href),{});
  }
  function assertGallery(data){
    assert.equal(data.ok,true);
    assert.equal(data.platform,"tiktok");
    assert.equal(data.images.length,2);
    assert.deepEqual(data.images.map(item=>item.url),images);
    assert.ok(data.images.every(item=>item.previewUrl.includes("/api/social-image-file")));
    assert.ok(data.images.every(item=>item.downloadUrl.includes("/api/social-image-file")));
  }

  const directResponse=await extract();
  assert.equal(directResponse.status,200,"the known-good direct Jina HTTPS reader should be attempted before slower relays");
  assertGallery(await directResponse.json());
  assert.equal(readerCalls,1);
  assert.ok(firstReaderUrl.includes("/https://www.tiktok.com/embed/v2/"));
  assert.equal(corsDevCalls,0);
  assert.equal(corsToolsCalls,0);
  assert.equal(relayCalls,0);
  assert.equal(tikwmCalls,1);
  assert.equal(readerHeaders.get("x-return-format"),null);
  assert.match(readerHeaders.get("accept")||"",/text\/markdown/i);

  failDirectReader=true;
  const corsDevResponse=await extract();
  assert.equal(corsDevResponse.status,200,"the keyless cors.dev relay should remain available when direct Jina is rate-limited");
  assertGallery(await corsDevResponse.json());
  assert.equal(corsDevCalls,1);
  assert.equal(corsToolsCalls,0);
  assert.equal(tikwmCalls,2);

  failCorsDev=true;
  const corsToolsResponse=await extract();
  assert.equal(corsToolsResponse.status,200,"rendered cors.tools should remain available when direct Jina and cors.dev are unavailable");
  assertGallery(await corsToolsResponse.json());
  assert.equal(corsToolsCalls,1);
  assert.equal(corsToolsTarget,"https://www.tiktok.com/embed/v2/1234567890123456789");
  assert.equal(tikwmCalls,3);

  failCorsTools=true;
  const relayResponse=await extract();
  assert.equal(relayResponse.status,200,"AllOrigins/Jina relay should remain available when direct and rendered readers are unavailable");
  assertGallery(await relayResponse.json());
  assert.ok(firstRelayTarget.includes("https://r.jina.ai/https://www.tiktok.com/embed/v2/"));
  assert.equal(tikwmCalls,4);

  failRelay=true;
  failReader=true;
  tikwmMode="gallery";
  const tikwmResponse=await extract();
  assert.equal(tikwmResponse.status,200,"TikWM image-only metadata must rescue a public Photo Mode gallery when reader services are rate-limited");
  const tikwmData=await tikwmResponse.json();
  assert.equal(tikwmData.title,"TikWM Photo Gallery");
  assertGallery(tikwmData);
  assert.equal(tikwmCalls,5);

  tikwmMode="empty";
  const noGalleryUrl=photoUrl+"?empty-gallery=1";
  const unavailableResponse=await extract(noGalleryUrl);
  assert.equal(unavailableResponse.status,503,"temporary provider limits must not be mislabeled as a missing public gallery (404)");
  const unavailable=await unavailableResponse.json();
  assert.equal(unavailable.code,"PROVIDER_TEMPORARILY_UNAVAILABLE");
  assert.equal(unavailable.retryable,true);
  assert.ok(unavailable.error.includes("membatasi permintaan"));
  assert.equal(unavailable.sourceUrl,noGalleryUrl);
  assert.equal(tikwmCalls,6);
  const relayCount=readerCalls, providerCount=tikwmCalls;
  officialItem={id:"1234567890123456789",desc:"Official gallery fixture",videoControl:{allowDownload:true},imagePost:{images:images.map(url=>({imageURL:{urlList:[url]}}))}};
  const official=await extract();
  assert.equal(official.status,200);
  assertGallery(await official.json());
  assert.equal(readerCalls,relayCount,"authorized exact gallery skips relays");
  assert.equal(tikwmCalls,providerCount);
  officialItem.videoControl.allowDownload=false;
  const disabled=await extract();
  assert.equal(disabled.status,403);
  assert.equal((await disabled.json()).code,"CREATOR_DOWNLOAD_DISABLED");
  assert.equal(readerCalls,relayCount,"explicit refusal stops fallback");
  officialItem.id="9999999999999999999";
  const wrongPost=await extract();
  assert.notEqual((await wrongPost.json()).title,"Official gallery fixture","an unrelated item does not override the requested post");
  officialItem.id="1234567890123456789";
  officialItem.videoControl.allowDownload=true;
  officialItem.imagePost.images[1].imageURL.urlList=["https://other.example/photomode-second.jpg"];
  const partial=await extract();
  assert.notEqual((await partial.json()).title,"Official gallery fixture","an unrelated image host cannot complete a partial gallery");
  console.log("ARYANZZ TikTok Photo Mode layered relays, TikWM fallback and honest retryable provider-outage response regression passed.");
}finally{
  globalThis.fetch=originalFetch;
}
