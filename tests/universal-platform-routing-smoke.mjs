import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";

const downloader=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
assert.ok(downloader.includes("const isPhotoSocial=isImageCapable;"),
  "Every catalogue platform declaring image support must be routed through image extraction");
assert.ok(downloader.includes("const shouldTryImageExtraction=isDirectImage||(!isDirectMediaUrl&&(")&&
  downloader.includes("isTikTokPhotoPost||isTikTokShortLink||isYouTubePhotoPost||isPhotoRoute||isThreadsPlatform||")&&
  downloader.includes("isSocialImagePostRoute&&isImageCapable||")&&
  downloader.includes('isImageCapable&&selectedPlatform!=="soundcloud"'),
  "Every image-capable platform and known photo/share route must automatically inspect photos and galleries");
assert.ok(downloader.includes("const imageNeedsWait=shouldTryImageExtraction"),
  "Photo extraction must run for mixed video/photo posts too");

const originalFetch=globalThis.fetch;
const galleryUrl="https://www.flickr.com/photos/aryanzz-demo/123456789/";
const galleryHtml=[
  "<html><head><title>Flickr photo album</title>",
  '<meta property="og:title" content="Flickr photo album">',
  '<meta property="og:image" content="https://live.staticflickr.com/1/first.jpg">',
  "</head><body>",
  '<img width="1600" height="1200" src="https://live.staticflickr.com/1/second.jpg">',
  "</body></html>"
].join("");
const videoHtml=[
  "<html><head><title>Flickr public video carousel</title>",
  '<meta property="og:title" content="Flickr public video carousel">',
  '</head><body><div class="video-carousel">',
  '<video><source src="https://cdn.example.org/clip-one.mp4" type="video/mp4"></video>',
  '<video><source src="https://cdn.example.org/clip-two.mp4" type="video/mp4"></video>',
  "</div></body></html>"
].join("");;
let responseHtml=galleryHtml;

try{
  globalThis.fetch=async input=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="www.flickr.com")
      return new Response(responseHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    throw new Error("Unexpected mocked fetch: "+url.href);
  };

  const imageEndpoint=new URL("https://aryanzz.example/api/image/extract");
  imageEndpoint.searchParams.set("url",galleryUrl);
  const imageResponse=await worker.fetch(new Request(imageEndpoint.href),{});
  const imageData=await imageResponse.json();
  assert.equal(imageResponse.status,200,"An image-capable AIO catalogue platform should expose its public gallery");
  assert.equal(imageData.ok,true);
  assert.equal(imageData.platform,"flickr");
  assert.equal(imageData.images.length,2,"Both the Open Graph image and gallery image should be found");
  assert.ok(imageData.images.every(item=>item.previewUrl.includes("/api/social-image-file")));
  assert.ok(imageData.images.every(item=>item.downloadUrl.includes("/api/social-image-file")));

  responseHtml=[
    "<html><head><title>One Flickr photo with size variants</title>",
    '<meta property="og:image" content="https://live.staticflickr.com/1/single.jpg?width=320">',
    "</head><body>",
    '<img width="1280" height="960" src="https://live.staticflickr.com/1/single.jpg?width=1280">',
    '<img srcset="https://live.staticflickr.com/1/single.jpg?width=640 640w, https://live.staticflickr.com/1/single.jpg?width=1920 1920w">',
    "</body></html>"
  ].join("");
  const variantsEndpoint=new URL("https://aryanzz.example/api/image/extract");
  variantsEndpoint.searchParams.set("url",galleryUrl);
  const variantsResponse=await worker.fetch(new Request(variantsEndpoint.href),{});
  const variantsData=await variantsResponse.json();
  assert.equal(variantsResponse.status,200);
  assert.equal(variantsData.images.length,1,
    "Different image sizes/quality variants of one photo must not become a fake photo carousel");

  responseHtml=videoHtml;
  const infoResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({url:galleryUrl,expectedPlatform:"all"})
  }),{});
  const infoData=await infoResponse.json();
  assert.equal(infoResponse.status,200,"The backend must auto-detect a real source when the picker is set to all platforms");
  assert.equal(infoData.ok,true);
  assert.equal(infoData.platform,"flickr");
  assert.ok(infoData.formats.some(item=>item.mode==="video"&&item.ext==="mp4"));
  assert.equal(infoData.contentKind,"video-slide","An explicitly marked multi-clip public post should be identified as a video slide");
  assert.equal(infoData.videoCount,2,"Video-slide classification must count distinct source clips, not quality labels");

  responseHtml=[
    "<html><head><title>Public video page</title></head><body>",
    '<video><source src="https://cdn.example.org/unrelated-one.mp4" type="video/mp4"></video>',
    '<video><source src="https://cdn.example.org/unrelated-two.mp4" type="video/mp4"></video>',
    "</body></html>"
  ].join("");
  const unrelatedVideos=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:galleryUrl,expectedPlatform:"all"})
  }),{});
  const unrelatedVideoData=await unrelatedVideos.json();
  assert.equal(unrelatedVideoData.contentKind,"video",
    "Two unrelated page video elements must not be mislabeled as a video-slide carousel");
  assert.equal(unrelatedVideoData.videoCount,1,
    "A regular video page must not inflate its slide count from recommendation/player markup");

  responseHtml=videoHtml;
  const omittedExpectedResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({url:galleryUrl})
  }),{});
  assert.equal(omittedExpectedResponse.status,200,"The backend should not require the client to repeat a platform it can infer from the hostname");

  const emptyPostHtml="<html><head><title>Public social post</title></head><body>Public post</body></html>";
  const jsonResponse=payload=>new Response(JSON.stringify(payload),{status:200,headers:{"content-type":"application/json"}});
  const imageCases=[
    {name:"Reddit gallery",platform:"reddit",url:"https://www.reddit.com/r/test/comments/abc123/gallery_post/",image:"https://i.redd.it/reddit-gallery.jpg"},
    {name:"Bluesky image post",platform:"bluesky",url:"https://bsky.app/profile/alice.bsky.social/post/abc123",image:"https://cdn.example.org/bluesky-photo.jpg"},
    {name:"Mastodon image post",platform:"mastodon",url:"https://mastodon.social/@alice/123456789",image:"https://cdn.example.org/mastodon-photo.jpg"},
    {name:"Pixelfed image post",platform:"pixelfed",url:"https://pixelfed.social/@alice/123456789",image:"https://cdn.example.org/pixelfed-photo.jpg"},
    {name:"Lemmy image post",platform:"lemmy",url:"https://lemmy.world/post/42",image:"https://cdn.example.org/lemmy-photo.jpg"}
  ];
  globalThis.fetch=async input=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="www.reddit.com"&&url.pathname.endsWith(".json")){
      return jsonResponse([{data:{children:[{data:{
        title:"Reddit gallery",gallery_data:{items:[{media_id:"image-1"}]},
        media_metadata:{"image-1":{status:"valid",e:"Image",m:"image/jpeg",s:{u:"https://i.redd.it/reddit-gallery.jpg",x:1200,y:900}}}
      }}]}}]);
    }
    if(url.hostname==="public.api.bsky.app"&&url.pathname.endsWith("com.atproto.identity.resolveHandle"))
      return jsonResponse({did:"did:plc:aryanzztest123456789"});
    if(url.hostname==="public.api.bsky.app"&&url.pathname.endsWith("app.bsky.feed.getPostThread"))
      return jsonResponse({thread:{post:{record:{text:"Bluesky photo post"},embed:{images:[{fullsize:"https://cdn.example.org/bluesky-photo.jpg",thumb:"https://cdn.example.org/bluesky-thumb.jpg"}]}}}});
    if(url.hostname==="mastodon.social"&&url.pathname.startsWith("/api/v1/statuses/"))
      return jsonResponse({content:"Mastodon photo post",media_attachments:[{type:"image",mime_type:"image/jpeg",url:"https://cdn.example.org/mastodon-photo.jpg",width:1200,height:900}]});
    if(url.hostname==="pixelfed.social"&&url.pathname.startsWith("/api/v1/statuses/"))
      return jsonResponse({content:"Pixelfed photo post",media_attachments:[{type:"image",mime_type:"image/jpeg",url:"https://cdn.example.org/pixelfed-photo.jpg",width:1200,height:900}]});
    if(url.hostname==="lemmy.world"&&url.pathname==="/api/v3/post")
      return jsonResponse({post_view:{post:{name:"Lemmy photo post",url:"https://cdn.example.org/lemmy-photo.jpg"}}});
    if(["www.reddit.com","bsky.app","mastodon.social","pixelfed.social","lemmy.world"].includes(url.hostname))
      return new Response(emptyPostHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    throw new Error("Unexpected mocked fetch: "+url.href);
  };
  for(const item of imageCases){
    const endpoint=new URL("https://aryanzz.example/api/image/extract");
    endpoint.searchParams.set("url",item.url);
    const response=await worker.fetch(new Request(endpoint.href),{});
    const data=await response.json();
    assert.equal(response.status,200,item.name+" should resolve public image attachments");
    assert.equal(data.ok,true,item.name+" should return a successful image result");
    assert.equal(data.platform,item.platform,item.name+" should retain its platform identity");
    assert.ok(data.images?.length>0,item.name+" should return at least one real image");
    assert.ok(data.images.every(image=>image.previewUrl.includes("/api/social-image-file")&&image.downloadUrl.includes("/api/social-image-file")),
      item.name+" images must use the safe preview/download proxy");
  }

  // A poster on a video post is not a gallery image. The image endpoint must
  // reject it instead of creating a fake photo download.
  globalThis.fetch=async input=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.hostname==="www.reddit.com"&&url.pathname.endsWith(".json"))
      return jsonResponse([{data:{children:[{data:{
        title:"Reddit hosted video",post_hint:"hosted:video",url:"https://v.redd.it/clip123",
        preview:{images:[{source:{url:"https://preview.redd.it/video-poster.jpg",width:1280,height:720}}]}
      }}]}}]);
    if(url.hostname==="lemmy.world"&&url.pathname==="/api/v3/post")
      return jsonResponse({post_view:{post:{name:"Lemmy video",url:"https://video.example.org/clip.mp4",thumbnail_url:"https://cdn.example.org/video-poster.jpg"}}});
    if(["www.reddit.com","lemmy.world"].includes(url.hostname))
      return new Response(emptyPostHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    throw new Error("Unexpected mocked fetch: "+url.href);
  };
  for(const [name,url] of [
    ["Reddit video poster","https://www.reddit.com/r/test/comments/vid123/video_post/"],
    ["Lemmy video poster","https://lemmy.world/post/43"]
  ]){
    const endpoint=new URL("https://aryanzz.example/api/image/extract");
    endpoint.searchParams.set("url",url);
    const response=await worker.fetch(new Request(endpoint.href),{});
    const data=await response.json();
    assert.equal(response.status,404,name+" must not be misreported as a photo gallery");
    assert.notEqual(data.ok,true,name+" must not return a false image success");
  }
  console.log("ARYANZZ universal platform routing, Photo Mode, video slides and public gallery API fallbacks PASS");
}finally{
  globalThis.fetch=originalFetch;
}
