import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";

const downloader=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
assert.ok(downloader.includes("const isPhotoSocial=isImageCapable;"),
  "Every catalogue platform declaring image support must be routed through image extraction");
assert.ok(downloader.includes("isSocialImagePostRoute&&isImageCapable"),
  "Mixed-media post routes on image-capable platforms must inspect their gallery");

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

  responseHtml=videoHtml;
  const omittedExpectedResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({url:galleryUrl})
  }),{});
  assert.equal(omittedExpectedResponse.status,200,"The backend should not require the client to repeat a platform it can infer from the hostname");
  console.log("ARYANZZ universal platform routing, AIO gallery extraction and all-platform auto-detection PASS");
}finally{
  globalThis.fetch=originalFetch;
}
