import assert from "node:assert/strict";
import worker from "../src/index.js";
import { readFileSync } from "node:fs";

const searchUi=readFileSync(new URL("../public/v674.js",import.meta.url),"utf8");
assert.ok(searchUi.includes("function searchDomainsForPlatform")&&searchUi.includes("platformCatalog.flatMap"),"Link/search filtering must retain the full live platform catalogue");
assert.ok(searchUi.includes("platform.searchModes")&&searchUi.includes("catalogForMode"),"Title-search picker must filter platforms by verified media modes");
assert.ok(searchUi.includes("[10,20,50,100]"),"Search result pagination must offer 10, 20, 50 and 100 results per page");
assert.ok(searchUi.includes('selected==="all"&&!hasYoutubeResult')&&searchUi.includes("searchResultBelongsTo(item,selected)")&&!searchUi.includes("data.fallbackUsed===true"),"Only Smart Search may append YouTube results; a selected social platform must remain strictly scoped");
assert.ok(searchUi.includes("https://www.youtube.com/results?search_query=")&&searchUi.includes("Cari di YouTube"),"Empty social searches must offer YouTube as the external fallback");
assert.ok(searchUi.includes("Periksa tautan & unduh"),"Public title results without verified streams must still render an in-app check-and-download action");
assert.ok(searchUi.includes('pick.addEventListener("click",()=>inspectSearchResultInDownloader(item,item.platform,searchType?.value==="audio"?"audio":"video"))'),"Selecting an audio title-search result must inspect the original source in audio mode so MP3 extraction is used instead of video mode");
assert.ok(searchUi.includes("Mencari judul satu per satu di semua platform video yang didukung"),"All-platform mode must explain that each eligible platform is searched separately");
assert.ok(searchUi.includes("const PLATFORM_SESSION_KEY=")&&searchUi.includes("persistPlatformSession")&&searchUi.includes("platformPageLink")&&searchUi.includes("platformPageTitle"),"Platform browsing position and input values must survive page reloads");
assert.ok(searchUi.includes("renderPlatformPage(platformPage)")&&!searchUi.includes("if(!canLink&&canSearch)v=\"title\""),"Selecting a platform must not reset the 200-platform pager or force-hide the link tab");
assert.ok(searchUi.includes("a.hidden=false")&&searchUi.includes("b.hidden=false")&&searchUi.includes("v674-mode-unavailable"),"Both link and title modes remain visible with a clear unsupported-provider notice");
assert.ok(searchUi.includes('const directYoutubeVideoSearch=kind==="video"&&selected==="youtube";')&&searchUi.includes('if(selected==="all"&&kind==="video"){')&&searchUi.includes('const shouldTryYoutube=kind==="audio"&&selected==="all"&&!hasYoutubeResult;')&&searchUi.includes('platform:"youtube",mediaType:kind')&&searchUi.includes("fallbackItems.length")&&searchUi.includes("fallbackItems.filter(item=>!mediaItems.some"),"Only all-platform video/audio title searches may add YouTube results; selected platform searches remain scoped");
const workspaceCss=readFileSync(new URL("../public/desktop-workspace.css",import.meta.url),"utf8");
assert.ok(workspaceCss.includes("margin:26px 0 12px")&&workspaceCss.includes(".v674-mode-unavailable"),"Platform search controls have clear spacing and unsupported-mode notices are styled");


const originalFetch=globalThis.fetch;
const publicSearchRequests=[];
let youtubeDataApiRequests=0;
const imageSearchHtml='<a class="iusc" m=\'{"purl":"https://www.instagram.com/p/123/","murl":"https://cdn.example/cat.jpg","desc":"cat photo","w":640,"h":480}\'></a>';
const videoSearchHtml='<a class="result__a" href="https://bsky.app/profile/demo/post/123">Cat video</a><div class="result__snippet">Cat video from a public post</div>';
const publicPostHtml='<html><head><title>Cat video post</title><meta property="og:title" content="Cat video post"><meta property="og:image" content="https://cdn.example/cat.jpg"><meta property="og:video" content="https://cdn.example/clip.mp4"><meta property="og:video:type" content="video/mp4"><meta property="og:video:width" content="1920"><meta property="og:video:height" content="1080"></head><body></body></html>';
const publicImagePostHtml='<html><head><title>Cat image post</title><meta property="og:title" content="Cat image post"><meta property="og:image" content="https://cdn.example/cat.jpg"></head><body></body></html>';

globalThis.fetch=async(input,init={})=>{
  const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  if(["html.duckduckgo.com","www.bing.com","www.google.com"].includes(url.hostname)&&["/html/","/search"].includes(url.pathname))publicSearchRequests.push({host:url.hostname,query:url.searchParams.get("q")||""});
  if(url.hostname==="www.googleapis.com"&&url.pathname==="/youtube/v3/search"){
    youtubeDataApiRequests++;
    assert.equal(new Headers(init.headers||{}).get("x-goog-api-key"),"test-youtube-key","Official YouTube API key must be supplied in a server-side header");
    assert.equal(url.searchParams.has("key"),false,"The API key must never be placed in a logged request URL");
    assert.equal(url.searchParams.get("videoEmbeddable"),"true","Search fallback must prefer videos playable in an embedded player");
    return new Response(JSON.stringify({items:[{id:{videoId:"abcDEF12345"},snippet:{title:"Tabola Bale - Official Music Video",description:"Official music video",channelTitle:"Test Channel",publishedAt:"2026-12-01T00:00:00Z",thumbnails:{high:{url:"https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg"}}}}]}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.hostname==="pipedapi.kavin.rocks"&&url.pathname==="/search"){
    const searchQuery=String(url.searchParams.get("q")||"Cat video").replace(/\\s+/g," ").trim();
    if(/tabola bale/i.test(searchQuery))return new Response(JSON.stringify([]),{status:200,headers:{"content-type":"application/json"}});
    const searchTitle=searchQuery.slice(0,120)+" official video";
    return new Response(JSON.stringify([{videoId:"abcdefghijk",title:searchTitle,thumbnail:"https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",uploaderName:"Test Channel",duration:120}]),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.hostname==="pipedapi.kavin.rocks"&&url.pathname==="/streams/abcdefghijk")
    return new Response(JSON.stringify({title:"Cat video official",uploader:"Test Channel",duration:120,thumbnailUrl:"https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",videoStreams:[{url:"https://pipedapi.kavin.rocks/media/cat.mp4",mimeType:"video/mp4",format:"mp4",quality:"720p",height:720,hasAudio:true}]}),{status:200,headers:{"content-type":"application/json"}});
  if(url.hostname==="pipedapi.kavin.rocks"&&url.pathname==="/media/cat.mp4")
    return new Response(new Uint8Array([0,0,0,24,0x66,0x74,0x79,0x70,0x69,0x73,0x6f,0x6d,0,0,0,0]),{status:206,headers:{"content-type":"video/mp4","content-length":"16","content-range":"bytes 0-15/1024","accept-ranges":"bytes"}});
  if(url.hostname==="www.bing.com"&&url.pathname==="/images/search")
    return new Response(imageSearchHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  if(url.hostname==="html.duckduckgo.com"){
    const searchQuery=String(url.searchParams.get("q")||"");
    if(/site:youtube\.com/i.test(searchQuery)&&/tabola bale/i.test(searchQuery))
      return new Response('<a class="result__a" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">Completely unrelated cooking recipe</a><div class="result__snippet">Not the requested song</div>',{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    if(/site:instagram\.com/i.test(searchQuery)){
      const title=/green screen meme kucing/i.test(searchQuery)?"Green screen meme kucing Instagram reel":"Cat video Instagram reel";
      return new Response('<a class="result__a" href="https://www.instagram.com/reel/ABC123xyz/">'+title+'</a><div class="result__snippet">'+title+' public Instagram reel</div>',{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    }
    if(/site:tiktok\.com/i.test(searchQuery))return new Response('<a class="result__a" href="https://www.tiktok.com/@demo/video/1234567890123456789">Cat video TikTok</a><div class="result__snippet">Cat video public TikTok</div>',{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    if(/green screen meme kucing/i.test(searchQuery))return new Response(videoSearchHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
    return new Response(videoSearchHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  }
  if(url.hostname==="www.bing.com"&&url.pathname==="/search"&&url.searchParams.get("format")==="rss"){
    const query=String(url.searchParams.get("q")||"");
    if(/site:facebook\\.com/i.test(query)){
      const target="https://www.facebook.com/reel/123456789012345/";
      const encoded=Buffer.from(target).toString("base64url");
      return new Response('<rss><channel><item><title>Video lucu Indonesia Facebook Reel</title><link>https://www.bing.com/ck/a?u=a1'+encoded+'</link><description>Video lucu Indonesia dari Facebook Reel publik</description></item></channel></rss>',{status:200,headers:{"content-type":"application/rss+xml"}});
    }
    return new Response("<rss><channel></channel></rss>",{status:200,headers:{"content-type":"application/rss+xml"}});
  }
  if(url.hostname==="www.bing.com"&&url.pathname==="/search")
    return new Response(videoSearchHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  if(url.hostname==="www.youtube.com"&&url.pathname==="/youtubei/v1/search"){
    const body=JSON.parse(init.body||"{}");
    const query=String(body.query||"Tabola Bale");
    if(/tabola bale/i.test(query))return new Response("rate limited",{status:429,headers:{"content-type":"text/plain"}});
    const title=/tabola bale/i.test(query)?"Tabola Bale - Official Music Video":query+" official video";
    const videoId="zyxwvutsrqp";
    return new Response(JSON.stringify({contents:{twoColumnSearchResultsRenderer:{primaryContents:{sectionListRenderer:{contents:[{itemSectionRenderer:{contents:[{videoRenderer:{videoId,title:{runs:[{text:title}]},ownerText:{runs:[{text:"Test Channel"}]},lengthText:{simpleText:"3:45"},viewCountText:{simpleText:"1.2M views"},thumbnail:{thumbnails:[{url:"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg",width:480,height:360}]}}}]}}]}}}}}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.hostname==="www.youtube.com"&&url.pathname==="/results"){
    const query=String(url.searchParams.get("search_query")||"Tabola Bale");
    const title=/tabola bale/i.test(query)?"Tabola Bale - Official Music Video":query+" video";
    const initial={contents:{twoColumnSearchResultsRenderer:{primaryContents:{sectionListRenderer:{contents:[{itemSectionRenderer:{contents:[{videoRenderer:{videoId:"zyxwvutsrqp",title:{runs:[{text:title}]},ownerText:{runs:[{text:"Test Channel"}]},lengthText:{simpleText:"3:45"},thumbnail:{thumbnails:[{url:"https://i.ytimg.com/vi/zyxwvutsrqp/hqdefault.jpg",width:480,height:360}]}}}]}}]}}}}};
    return new Response("<html><script>var ytInitialData = "+JSON.stringify(initial)+";</script></html>",{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  }
  if(url.hostname==="www.google.com")
    return new Response("",{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  if(url.hostname==="cdn.example"&&url.pathname==="/not-image.jpg")
    return new Response("<html>not an image</html>",{status:200,headers:{"content-type":"image/jpeg","content-length":"25"}});
  if(url.hostname==="cdn.example")
    return new Response(new Uint8Array([0xff,0xd8,0xff,0xd9]),{status:200,headers:{"content-type":"image/jpeg","content-length":"4"}});
  if(url.hostname==="www.instagram.com")
    return new Response(publicImagePostHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  if(url.hostname==="bsky.app"){
    const imageOnly=url.pathname.endsWith("/456");
    return new Response(imageOnly?publicImagePostHtml:publicPostHtml,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  }
  return new Response("",{status:404,headers:{"content-type":"text/html; charset=utf-8"}});
};

try{
  const status=await worker.fetch(new Request("https://aryanzz.example/api/platform/status"),{});
  const statusData=await status.json();
  const bluesky=statusData.platforms.find(item=>item.id==="bluesky");
  const instagram=statusData.platforms.find(item=>item.id==="instagram");
  assert.deepEqual(bluesky.searchModes,[],"AIO-only platforms must not be advertised for title video/image search");
  assert.ok(instagram.searchModes.includes("video")&&instagram.searchModes.includes("image"),"Dedicated Instagram provider must advertise its supported search modes");
  assert.ok(statusData.searchablePlatformCounts.video>0&&statusData.searchablePlatformCounts.image>0,"Status must expose real searchable provider counts");
  console.log("✔ Platform status separates the 200 link catalogue from provider-backed title-search capabilities");

  const youtubeTitleSearch=await worker.fetch(new Request("https://aryanzz.example/api/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.39"},
    body:JSON.stringify({query:"Tabola Bale"})
  }),{});
  assert.equal(youtubeTitleSearch.status,200,"YouTube title search must return public results even when the download stream cannot be verified");
  const youtubeTitleData=await youtubeTitleSearch.json();
  assert.ok(youtubeTitleData.results.some(item=>item.platform==="youtube"&&/tabola bale/i.test(item.title)),"YouTube public HTML search must return the requested title when InnerTube is rate-limited");
  assert.ok(youtubeTitleData.results.every(item=>item.searchOnly===true||item.verified===true),"YouTube search cards must state whether their download source is verified");
  console.log("✔ YouTube title search survives InnerTube rate limiting by parsing real public HTML results");

  const youtubeSocialTitleSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.40"},
    body:JSON.stringify({query:"Tabola Bale",platform:"youtube",mediaType:"video"})
  }),{YOUTUBE_API_KEY:"test-youtube-key"});
  assert.equal(youtubeSocialTitleSearch.status,200,"YouTube selected-platform search must use the shared source-aware title-search route");
  const youtubeSocialData=await youtubeSocialTitleSearch.json();
  assert.ok(youtubeSocialData.results.some(item=>item.platform==="youtube"&&/tabola bale/i.test(item.title)),"Selecting YouTube in the UI must display official YouTube results inside ARYANZZ: "+JSON.stringify({fallbackAttempted:youtubeSocialData.youtubeFallbackAttempted,fallbackCount:youtubeSocialData.youtubeFallbackCandidateCount,variants:youtubeSocialData.searchVariants,diagnostics:youtubeSocialData.providerDiagnostics,results:youtubeSocialData.results}));
  assert.ok(youtubeSocialData.results.some(item=>item.searchOnly===true),"YouTube search results remain available even if the download stream has not yet been verified");
  assert.ok(youtubeSocialData.results.some(item=>item.searchProvider==="YouTube Data API"),"Official YouTube Data API results must fill the public-provider gap when the community search providers are rate-limited: "+JSON.stringify({requests:youtubeDataApiRequests,candidates:youtubeSocialData.youtubeDataApiCandidateCount,providers:youtubeSocialData.results.map(item=>item.searchProvider),results:youtubeSocialData.results.map(item=>({title:item.title,url:item.url}))}));
  assert.ok(youtubeSocialData.youtubeDataApiCandidateCount>0&&youtubeDataApiRequests===1,"Official YouTube API fallback must be observable and quota-cached");
  console.log("✔ Selected YouTube uses official Data API fallback when public search providers are rate-limited");

  const tiktokTitleSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.41"},
    body:JSON.stringify({query:"cat",platform:"tiktok",mediaType:"video"})
  }),{});
  assert.equal(tiktokTitleSearch.status,200,"TikTok selected-platform title search must return a valid result response");
  const tiktokTitleData=await tiktokTitleSearch.json();
  assert.ok(tiktokTitleData.results.some(item=>item.platform==="tiktok"&&item.searchOnly===true),"Selecting TikTok must show TikTok public title results even if the downloader cannot verify a stream before selection");
  assert.equal(tiktokTitleData.fallbackUsed,false,"YouTube fallback must not replace real TikTok public candidates");
  console.log("✔ Selected TikTok shows TikTok results in-app before download verification");

  const imageAll=await worker.fetch(new Request("https://aryanzz.example/api/image/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.31"},
    body:JSON.stringify({query:"cat",platform:"all"})
  }),{});
  assert.equal(imageAll.status,200,"All-platform image search should return a valid response");
  const allData=await imageAll.json();
  assert.ok(allData.results.length>0,"All-platform image search should keep a supported provider result");
  assert.ok(allData.results.every(group=>group.platform==="instagram"),"AIO-only image platforms must be excluded from all-platform image search");
  assert.ok(allData.results.every(group=>group.images?.every(image=>image.mediaVerified===true&&image.previewUrl?.includes("/api/social-image-file"))),"Every displayed image must pass the live image MIME check and use ARYANZZ proxy URLs");
  assert.ok(allData.failedImageChecks>=0&&allData.searchablePlatformCount>0,"Image search must report verification and supported-platform diagnostics");
  console.log("✔ All-platform image search filters unsupported providers and validates every displayed image file");

  const invalidImageProbe=await worker.fetch(new Request("https://aryanzz.example/api/social-image-file?url="+encodeURIComponent("https://cdn.example/not-image.jpg")+"&probe=1",{
    headers:{"cf-connecting-ip":"198.51.100.38"}
  }),{});
  assert.equal(invalidImageProbe.status,415,"MIME-spoofed non-image content must fail the image signature probe");
  const invalidImageData=await invalidImageProbe.json();
  assert.equal(invalidImageData.valid,false);
  console.log("✔ Image MIME spoofing is rejected by byte-signature validation");

  const imageSelected=await worker.fetch(new Request("https://aryanzz.example/api/image/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.32"},
    body:JSON.stringify({query:"cat",platform:"bluesky"})
  }),{});
  assert.equal(imageSelected.status,400,"Selected AIO image search must be rejected instead of showing non-downloadable results");
  const selectedImages=await imageSelected.json();
  assert.equal(selectedImages.ok,false);
  assert.match(selectedImages.error,/provider gambar terverifikasi/i);
  console.log("✔ Selected AIO image search is blocked with a clear capability message");

  const videoSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.33"},
    body:JSON.stringify({query:"cat",platform:"bluesky",mediaType:"video"})
  }),{});
  assert.equal(videoSearch.status,400,"Selected AIO title/video search must be rejected");
  const videoData=await videoSearch.json();
  assert.equal(videoData.ok,false);
  assert.match(videoData.error,/provider video terverifikasi/i);
  console.log("✔ Selected AIO video title search is blocked before searching");

  publicSearchRequests.length=0;
  const allVideoSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.37"},
    body:JSON.stringify({query:"cat",platform:"all",mediaType:"video"})
  }),{});
  assert.equal(allVideoSearch.status,200,"All-platform title search should return a valid response");
  const allVideoData=await allVideoSearch.json();
  assert.ok(allVideoData.results.every(item=>(item.verified===true&&item.downloadable===true)||item.searchOnly===true),"Every all-platform result must be either verified media or an explicitly unverified public title candidate");
  assert.equal(allVideoData.searchOnlyCount,allVideoData.results.filter(item=>item.searchOnly===true).length,"Search-only result count must match the cards that need verification on selection");
  assert.ok(allVideoData.results.some(item=>item.platform==="youtube"),"All-platform search must include YouTube results from the official search route");
  assert.ok(allVideoData.results.some(item=>item.platform==="instagram"&&item.searchOnly===true),"All-platform search must keep public Instagram title results even when the downloader cannot verify them");
  assert.ok(allVideoData.results.some(item=>item.platform==="tiktok"&&item.searchOnly===true),"All-platform search must keep public TikTok title results even when the downloader cannot verify them");
  assert.ok(allVideoData.unsupportedCandidateCount>0,"AIO-only results must be counted as excluded rather than shown");
  const ddgQueries=publicSearchRequests.filter(item=>item.host==="html.duckduckgo.com");
  const bingQueries=publicSearchRequests.filter(item=>item.host==="www.bing.com");
  const googleQueries=publicSearchRequests.filter(item=>item.host==="www.google.com");
  assert.equal(allVideoData.platformSearchTargetCount,15,"All-platform video search must cover each of the 15 eligible providers");
  assert.equal(ddgQueries.length,15,"All-platform mode must issue one primary-domain query per supported video provider");
  assert.ok(ddgQueries.some(item=>item.query.startsWith("site:youtube.com cat")),"YouTube must be searched as one independent primary site");
  assert.ok(ddgQueries.some(item=>item.query.startsWith("site:tiktok.com cat")),"TikTok must be searched separately from YouTube");
  assert.ok(ddgQueries.some(item=>item.query.startsWith("site:instagram.com cat")),"Instagram must be searched separately from YouTube");
  assert.ok(bingQueries.length<=6&&googleQueries.length<=4,"Secondary search engines must stay bounded to avoid Worker subrequest exhaustion");
  assert.ok(publicSearchRequests.length<=25,"All-platform title search must not flood public search providers");
  assert.equal(allVideoData.verifiedChecks,0,"The title-search endpoint must defer expensive stream validation until selection");
  console.log("✔ All 15 eligible video providers receive separate, bounded title-search queries");

  console.log("✔ All-platform video search keeps real public platform candidates and labels unverified streams");
  const allTabolaSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.42"},
    body:JSON.stringify({query:"Tabola Bale",platform:"all",mediaType:"video"})
  }),{});
  assert.equal(allTabolaSearch.status,200,"All-platform search must recover with YouTube when other public indexes return unrelated candidates");
  const allTabolaData=await allTabolaSearch.json();
  assert.ok(allTabolaData.results.some(item=>item.platform==="youtube"&&/tabola bale/i.test(item.title)),"A weak or unrelated YouTube index result must not suppress the exact YouTube fallback for Tabola Bale");
  assert.ok(allTabolaData.results.every(item=>item.searchOnly===true||item.verified===true),"YouTube fallback results must keep their unverified/downloadable status explicit");
  console.log("✔ All-platform title search falls back to exact YouTube results when indexed candidates are irrelevant");


  publicSearchRequests.length=0;
  const expansionSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.36"},
    body:JSON.stringify({query:"green screen meme kucing",platform:"instagram",mediaType:"video"})
  }),{});
  assert.equal(expansionSearch.status,200,"Keyword expansion search should return a valid response");
  const expansionData=await expansionSearch.json();
  assert.ok(expansionData.searchVariants.includes("green screen meme template"),"Green-screen meme searches must expand to useful related title variants");
  assert.equal(expansionData.fallbackUsed,false,"A selected platform must never activate cross-platform fallback");
  assert.ok(expansionData.results.length>0&&expansionData.results.every(item=>item.platform==="instagram"),"Selecting Instagram must return only Instagram results");
  assert.ok(!publicSearchRequests.some(item=>item.query.startsWith("site:youtube.com")),"Selected Instagram search must not query YouTube");
  assert.ok(publicSearchRequests.some(item=>item.query.startsWith("site:instagram.com")),"Selected Instagram search must query Instagram directly");
  console.log("✔ Selected-platform keyword search stays on Instagram; cross-platform fallback is reserved for Smart Search");
  const facebookSearch=await worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.43"},
    body:JSON.stringify({query:"video lucu Indonesia",platform:"facebook",mediaType:"video"})
  }),{});
  assert.equal(facebookSearch.status,200,"Facebook title search must return a valid response");
  const facebookData=await facebookSearch.json();
  assert.ok(facebookData.results.some(item=>item.platform==="facebook"&&item.url==="https://www.facebook.com/reel/123456789012345/"),
    "Facebook title search must decode Bing RSS tracking links into the original public Facebook permalink: "+JSON.stringify(facebookData.providerDiagnostics));
  assert.ok(facebookData.results.every(item=>item.platform==="facebook"),"Selected Facebook search must not leak results from other platforms");
  console.log("✔ Facebook title search decodes Bing RSS redirects and remains scoped to Facebook");


  const videoInfo=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100.34"},
    body:JSON.stringify({url:"https://bsky.app/profile/demo/post/123",expectedPlatform:"bluesky"})
  }),{});
  const videoInfoData=await videoInfo.json();
  assert.equal(videoInfo.status,200,"Generic public-page video metadata should remain available for manual link analysis: "+JSON.stringify(videoInfoData));
  assert.ok(videoInfoData.formats?.some(item=>item.mode==="video"&&item.ext==="mp4"),"Generic public-page fallback should preserve an actual MP4 source");
  assert.equal(videoInfoData.width,1920,"Generic video metadata should preserve source width");
  assert.equal(videoInfoData.height,1080,"Generic video metadata should preserve source height");
  assert.equal(videoInfoData.aspectRatio,1920/1080,"Generic video metadata should preserve the source aspect ratio");
  console.log("✔ Experimental platforms remain available for manual pasted-link extraction");

  const imageInfo=await worker.fetch(new Request("https://aryanzz.example/api/image/extract?url="+encodeURIComponent("https://bsky.app/profile/demo/post/456"),{
    headers:{"cf-connecting-ip":"198.51.100.35"}
  }),{});
  const imageInfoData=await imageInfo.json();
  assert.equal(imageInfo.status,200,"Generic public-page image extraction should remain available for manual links: "+JSON.stringify(imageInfoData));
  assert.equal(imageInfoData.platform,"bluesky");
  assert.ok(imageInfoData.images?.some(item=>item.previewUrl?.includes("/api/social-image-file")),"Generic platform image links should return ARYANZZ image proxy URLs");
  console.log("✔ Experimental platform image links still reach safe public-page extraction in link mode");
}finally{
  globalThis.fetch=originalFetch;
}
