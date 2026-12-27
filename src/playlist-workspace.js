// Playlist discovery, with real provider data and no fabricated downloadable files.
// YouTube Data API is used if configured; Piped/Invidious are public fallbacks.
// Spotify metadata requires application credentials for track enumeration.
// No DRM bypass, no fake MP3 conversion and no arbitrary remote URLs.
const out=(value,status=200)=>new Response(JSON.stringify(value),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
 "x-content-type-options":"nosniff"}
});
const text=(v,max=180)=>String(v||"").replace(/[\x00-\x1f]+/g," ").trim().slice(0,max);
const PIPE=["https://pipedapi.kavin.rocks","https://pipedapi.r4fo.com","https://pipedapi.adminforge.de"];
const INVI=["https://inv.nadeko.net","https://invidious.nerdvpn.de","https://invidious.tiekoetter.com"];
const youtubeId=v=>/^[A-Za-z0-9_-]{10,90}$/.test(String(v||""))?String(v):null;
const videoId=v=>/^[A-Za-z0-9_-]{11}$/.test(String(v||""))?String(v):null;
function sourceFromLink(raw){
 let u;try{u=new URL(raw)}catch{return null}
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.href.length>2000)return null;
 const host=u.hostname.toLowerCase().replace(/^www\./,"");
 if(["youtube.com","m.youtube.com","music.youtube.com","youtu.be","youtube-nocookie.com"].includes(host)){
  const list=youtubeId(u.searchParams.get("list"));
  if(!list)return null;
  return {platform:"youtube",id:list,url:"https://www.youtube.com/playlist?list="+list};
 }
 if(host==="open.spotify.com"){
  const match=u.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album)\/([A-Za-z0-9]{22})(?:\/|$)/i);
  if(!match)return null;
  return {platform:"spotify",id:match[2],type:match[1].toLowerCase(),
    url:"https://open.spotify.com/"+match[1].toLowerCase()+"/"+match[2]};
 }
 return null;
}
async function fetched(url,timeout=8500,headers={}){
 const response=await fetch(url,{headers:{accept:"application/json",...headers},
  redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(timeout)});
 if(!response.ok){await response.body?.cancel().catch(()=>{});throw new Error("Penyedia playlist HTTP "+response.status);}
 const data=await response.json();
 if(!data||typeof data!=="object")throw new Error("Format playlist tidak valid");
 return data;
}
async function firstValid(tasks){
 try{return await Promise.any(tasks.map(async task=>{
  const value=await task();
  if(!value||(value.items||value.results||[]).length===0)throw new Error("Playlist kosong");
  return value;
 }))}catch{return null}
}
function normalizeVideo(entry){
 const id=videoId(entry?.videoId||entry?.video_id||entry?.id||
   String(entry?.url||"").match(/(?:\?v=|\/watch\?v=)([A-Za-z0-9_-]{11})/)?.[1]);
 if(!id)return null;
 const thumbnail=String(entry?.thumbnail||entry?.videoThumbnails?.[0]?.url||"");
 return {id,title:text(entry.title||entry.name||"Video YouTube",200),
  url:"https://www.youtube.com/watch?v="+id,platform:"youtube",type:"video",
  artist:text(entry.uploaderName||entry.author||entry.channelTitle||"",90),
  thumbnail:/^https:\/\//i.test(thumbnail)?thumbnail.slice(0,550):"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg",
  duration:Number(entry.duration||entry.lengthSeconds)||null,
  canInspectMp4:true,canInspectAudio:true,downloadReady:false};
}
async function googlePlaylist(ref,key,page=1,query=null,pageToken=""){
 const api="https://www.googleapis.com/youtube/v3/";
 if(query){
  const search=new URL(api+"search");
  for(const [k,v] of Object.entries({part:"snippet",type:"playlist",q:query,
   maxResults:"20",key}))search.searchParams.set(k,v);
  const d=await fetched(search.href);
  const items=(d.items||[]).map(i=>{
   const id=youtubeId(i.id?.playlistId);
   return id?{platform:"youtube",id,title:text(i.snippet?.title,180),
     url:"https://www.youtube.com/playlist?list="+id,
     description:text(i.snippet?.description,200),
     thumbnail:i.snippet?.thumbnails?.medium?.url||null}:null;
  }).filter(Boolean);
  return {items,source:"YouTube Data API"};
 }
 const itemsUrl=new URL(api+"playlistItems");
 for(const [k,v] of Object.entries({part:"snippet,contentDetails",playlistId:ref.id,maxResults:"50",key}))itemsUrl.searchParams.set(k,v);
 if(page>1){
  if(!/^[A-Za-z0-9_-]{1,200}$/.test(pageToken))throw new Error("Token halaman playlist tidak valid.");
  itemsUrl.searchParams.set("pageToken",pageToken);
 }
 const [data,meta]=await Promise.all([
  fetched(itemsUrl.href),
  fetched(api+"playlists?part=snippet,contentDetails&id="+encodeURIComponent(ref.id)+"&key="+encodeURIComponent(key))
 ]);
 const items=(data.items||[]).map(i=>normalizeVideo({
   videoId:i.contentDetails?.videoId||i.snippet?.resourceId?.videoId,
   title:i.snippet?.title,thumbnail:i.snippet?.thumbnails?.medium?.url,
   channelTitle:i.snippet?.videoOwnerChannelTitle
 })).filter(Boolean);
 return {items,title:text(meta.items?.[0]?.snippet?.title||"Playlist YouTube",200),
  total:Number(meta.items?.[0]?.contentDetails?.itemCount)||items.length,
  hasMore:Boolean(data.nextPageToken),nextToken:data.nextPageToken||null,
  source:"YouTube Data API"};
}
// Read public playlist metadata directly from YouTube HTML as an independent
// fallback. This does not access the media stream, cookies, or private content.
async function youtubeInitialData(url){
 const response=await fetch(url,{headers:{accept:"text/html","accept-language":"id-ID,id;q=0.8,en;q=0.5"},
   redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(9500)});
 if(!response.ok){await response.body?.cancel().catch(()=>{});throw Error("Halaman YouTube HTTP "+response.status);}
 const page=(await response.text()).slice(0,2700000);
 const markers=["var ytInitialData = ","window[\"ytInitialData\"] = ","ytInitialData = "];
 let start=-1;
 for(const marker of markers){const p=page.indexOf(marker);if(p>=0){start=page.indexOf("{",p+marker.length);break}}
 if(start<0)throw Error("Metadata publik tidak ada.");
 let depth=0,quoted=false,slash=false,end=-1;
 for(let i=start;i<page.length;i++){
  const c=page[i];
  if(quoted){if(slash)slash=false;else if(c==="\\")slash=true;else if(c==='"')quoted=false;continue}
  if(c==='"'){quoted=true;continue}
  if(c==="{")depth++;
  else if(c==="}"&&!--depth){end=i+1;break}
 }
 if(end<0||end-start>2400000)throw Error("Metadata terlalu besar.");
 return JSON.parse(page.slice(start,end));
}
function deepCollect(data,target,limit=75){
 const out=[],stack=[data];let visited=0;
 while(stack.length&&out.length<limit&&visited<24000){
  const node=stack.pop();visited++;
  if(!node||typeof node!=="object")continue;
  if(Object.prototype.hasOwnProperty.call(node,target))out.push(node[target]);
  for(const child of Object.values(node))if(child&&typeof child==="object")stack.push(child);
 }
 return out;
}
const runs=node=>text(node?.simpleText||(node?.runs||[]).map(r=>r.text).join(""),180);
async function youtubeHtmlPlaylist(ref){
 const tree=await youtubeInitialData(ref.url);
 const rows=deepCollect(tree,"playlistVideoRenderer",120);
 const items=rows.map(x=>normalizeVideo({videoId:x.videoId,
   title:runs(x.title),thumbnail:x.thumbnail?.thumbnails?.[0]?.url,
   duration:Number(x.lengthSeconds)||null})).filter(Boolean);
 const heading=deepCollect(tree,"playlistSidebarPrimaryInfoRenderer",1)[0];
 return {items,title:runs(heading?.title)||"Playlist YouTube",
  total:items.length,hasMore:items.length>=100,partial:items.length>=100,
  source:"YouTube public playlist page"};
}
async function youtubeHtmlPlaylistSearch(query){
 const url="https://www.youtube.com/results?search_query="+encodeURIComponent(query)+"&sp=EgIQAw%3D%3D";
 const tree=await youtubeInitialData(url);
 const rows=deepCollect(tree,"playlistRenderer",50);
 const items=rows.map(x=>{
  const id=youtubeId(x.playlistId);
  return id?{platform:"youtube",id,title:runs(x.title)||"Playlist",
    url:"https://www.youtube.com/playlist?list="+id,source:"YouTube public search"}:null;
 }).filter(Boolean);
 return {items,source:"YouTube public search"};
}
// YouTube offers a public Atom feed for playlist metadata. The feed is
// limited to recent entries (usually up to 15); no audio/video data or login.
function atomText(value){
 return String(value||"").replace(/&#(x[0-9a-f]+|\d+);/gi,(_,num)=>{
  const code=/^x/i.test(num)?parseInt(num.slice(1),16):Number(num);
  return code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)
   ?String.fromCodePoint(code):"";
 }).replace(/&(?:amp|lt|gt|quot|apos);/g,entity=>({
  "&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[entity]||entity))
 .replace(/<[^>]*>/g,"").trim().slice(0,220);
}
function extractAtom(xml,tag){
 if(!["yt:videoId","title","name"].includes(tag))return "";
 const match=String(xml||"").match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+tag+">","i"));
 return atomText(match?.[1]||"");
}
export function parseYoutubePlaylistAtom(xml,id){
 const source=String(xml||"");
 if(!id||!youtubeId(id)||source.length>750000||
    !/<feed(?:\s|>)/i.test(source)||!/youtube/i.test(source.slice(0,1500)))return null;
 const entries=[...source.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)].slice(0,15);
 const items=[],seen=new Set();
 for(const match of entries){
  const block=match[1];
  const video=videoId(extractAtom(block,"yt:videoId"));
  if(!video||seen.has(video))continue;
  seen.add(video);
  const title=extractAtom(block,"title")||"Video YouTube";
  const channel=extractAtom(block,"name");
  items.push(normalizeVideo({videoId:video,title,channelTitle:channel}));
 }
 // Empty or private lists are not evidence of downloadable media.
 if(!items.length)return null;
 const feedTitle=source.split(/<entry(?:\s|>)/i)[0];
 return {items,title:extractAtom(feedTitle,"title")||"Playlist YouTube",
  total:items.length,hasMore:false,partial:items.length>=15,limited:true,
  note:"Feed publik YouTube memuat maksimal sekitar 15 video terbaru. Daftar lengkap memerlukan YouTube Data API.",
  source:"YouTube playlist Atom feed"};
}
async function youtubeAtomPlaylist(ref){
 const url="https://www.youtube.com/feeds/videos.xml?playlist_id="+encodeURIComponent(ref.id);
 const response=await fetch(url,{method:"GET",headers:{
  accept:"application/atom+xml,application/xml;q=0.9,text/xml;q=0.8"},
  cache:"no-store",redirect:"follow",signal:AbortSignal.timeout(10500)});
 const final=new URL(response.url||url);
 if(final.protocol!=="https:"||!["www.youtube.com","youtube.com"].includes(final.hostname))
  throw new Error("Feed playlist dialihkan ke host yang tidak dikenal.");
 if(!response.ok)throw new Error("Feed publik YouTube HTTP "+response.status);
 const type=String(response.headers.get("content-type")||"");
 if(type&&!/(xml|atom)/i.test(type))throw new Error("Respons feed bukan XML.");
 const xml=(await response.text()).slice(0,750001);
 const data=parseYoutubePlaylistAtom(xml,ref.id);
 if(!data)throw new Error("Feed playlist kosong/tidak publik.");
 return data;
}
async function publicYoutubePlaylist(ref,page=1){
 const calls=[
  ...(page===1?[async()=>youtubeAtomPlaylist(ref),async()=>youtubeHtmlPlaylist(ref)]:[]),
  ...PIPE.slice(0,3).filter(()=>page===1).map(base=>async()=>{
   const d=await fetched(base+"/playlists/"+encodeURIComponent(ref.id),8500);
   const items=(d.relatedStreams||d.videos||[]).map(normalizeVideo).filter(Boolean);
   return {items,title:text(d.name||d.title||"Playlist YouTube",180),
    total:Number(d.videos)||Number(d.videoCount)||items.length,
    hasMore:Boolean(d.nextpage),source:"Piped public",partial:Boolean(d.nextpage)};
  }),
  ...INVI.slice(0,3).map(base=>async()=>{
   const d=await fetched(base+"/api/v1/playlists/"+encodeURIComponent(ref.id)+"?page="+page,8500);
   const items=(d.videos||[]).map(normalizeVideo).filter(Boolean);
   return {items,title:text(d.title||"Playlist YouTube",180),total:Number(d.videoCount)||items.length,
    hasMore:Number(d.videoCount)>page*100,source:"Invidious public",partial:Number(d.videoCount)>items.length};
  })
 ];
 return firstValid(calls);
}
// Prefer YouTube's own playlist search metadata before public community
// instances. A playlist result is metadata only, never an MP4 or MP3 stream.
const INNERTUBE_PLAYLIST_CLIENTS=[
 {name:"ANDROID",version:"20.10.38",id:"3",
  ua:"com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
  context:{clientName:"ANDROID",clientVersion:"20.10.38",androidSdkVersion:34,hl:"id",gl:"ID"}},
 {name:"WEB",version:"2.20261115.00.00",id:"1",
  ua:"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  context:{clientName:"WEB",clientVersion:"2.20261115.00.00",hl:"id",gl:"ID"}}
];
function youtubeMetaText(value){
 if(typeof value==="string")return text(value,180);
 if(!value||typeof value!=="object")return "";
 if(typeof value.simpleText==="string")return text(value.simpleText,180);
 if(typeof value.content==="string")return text(value.content,180);
 if(typeof value.text==="string")return text(value.text,180);
 if(Array.isArray(value.runs))return text(value.runs.map(item=>item?.text||"").join(""),180);
 if(value.title)return youtubeMetaText(value.title);
 return "";
}
export function parseYoutubePlaylistSearch(payload){
 const found=[],seen=new Set(),stack=[payload];let steps=0;
 while(stack.length&&found.length<25&&steps++<25000){
  const node=stack.pop();
  if(!node||typeof node!=="object")continue;
  if(Array.isArray(node)){for(let i=node.length-1;i>=0;i--)stack.push(node[i]);continue}
  for(const item of [node.playlistRenderer,node.gridPlaylistRenderer,
    node.playlistLockupViewModel,node.lockupViewModel]){
   if(!item||typeof item!=="object")continue;
   // Modern lockups contain contentId; older results use playlistId.
   if(item.contentType&&item.contentType!=="PLAYLIST")continue;
   const id=youtubeId(item.playlistId||item.contentId||
     String(item.navigationEndpoint?.browseEndpoint?.browseId||"").replace(/^VL/,"")||
     item.onTap?.innertubeCommand?.browseEndpoint?.browseId?.replace(/^VL/,""));
   const title=youtubeMetaText(item.title||item.metadata?.title||item.metadata?.lockupMetadataViewModel?.title);
   if(!id||!title||seen.has(id))continue;
   seen.add(id);
   found.push({platform:"youtube",id,title,
    url:"https://www.youtube.com/playlist?list="+id,
    source:"YouTube official playlist results",downloadReady:false});
  }
  for(const child of Object.values(node))if(child&&typeof child==="object")stack.push(child);
 }
 return found;
}
async function youtubeInnerTubePlaylistSearch(query){
 const attempts=INNERTUBE_PLAYLIST_CLIENTS.map(client=>async()=>{
  const response=await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false",{
   method:"POST",headers:{"content-type":"application/json","accept":"application/json",
    origin:"https://www.youtube.com",referer:"https://www.youtube.com/",
    "user-agent":client.ua,"x-youtube-client-name":client.id,"x-youtube-client-version":client.version},
   body:JSON.stringify({context:{client:client.context},query,params:"EgIQAw%3D%3D"}),
   cache:"no-store",signal:AbortSignal.timeout(7500)});
  if(!response.ok)throw new Error("YouTube playlist search HTTP "+response.status);
  const data=await response.json();
  const items=parseYoutubePlaylistSearch(data);
  if(!items.length)throw new Error("YouTube official search returned no public playlists");
  return {items,source:"YouTube official playlist results"};
 });
 return firstValid(attempts);
}
async function publicPlaylistSearch(query){
 const calls=[
  async()=>youtubeInnerTubePlaylistSearch(query),
  async()=>youtubeHtmlPlaylistSearch(query),
  ...PIPE.slice(0,3).map(base=>async()=>{
   const d=await fetched(base+"/search?q="+encodeURIComponent(query)+"&filter=playlists",8500);
   const raw=Array.isArray(d.items)?d.items:[];
   const items=raw.map(i=>{
     const id=youtubeId(i.playlistId||String(i.url||"").match(/[?&]list=([A-Za-z0-9_-]+)/)?.[1]);
     return id?{platform:"youtube",id,title:text(i.name||i.title,160),
       url:"https://www.youtube.com/playlist?list="+id,source:"Piped"}:null;
   }).filter(Boolean);
   return {items,source:"Piped public"};
  }),
  ...INVI.slice(0,3).map(base=>async()=>{
   const data=await fetched(base+"/api/v1/search?q="+encodeURIComponent(query)+"&type=playlist",8500);
   const items=(Array.isArray(data)?data:[]).map(i=>{
     const id=youtubeId(i.playlistId);
     return id?{platform:"youtube",id,title:text(i.title,160),url:"https://www.youtube.com/playlist?list="+id,source:"Invidious"}:null;
   }).filter(Boolean);
   return {items,source:"Invidious public"};
  })
 ];
 return firstValid(calls);
}
async function spotifyPlaylistSearch(query,env){
 if(!env?.SPOTIFY_CLIENT_ID||!env?.SPOTIFY_CLIENT_SECRET)
  return null;
 const basic=btoa(String(env.SPOTIFY_CLIENT_ID)+":"+String(env.SPOTIFY_CLIENT_SECRET));
 const tokenResponse=await fetch("https://accounts.spotify.com/api/token",{
   method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",authorization:"Basic "+basic},
   body:"grant_type=client_credentials",signal:AbortSignal.timeout(9000)});
 if(!tokenResponse.ok)throw Error("Otorisasi pencarian Spotify tidak tersedia.");
 const auth=await tokenResponse.json();
 const d=await fetched("https://api.spotify.com/v1/search?type=playlist&limit=20&q="+encodeURIComponent(query),10500,
   {authorization:"Bearer "+auth.access_token});
 const items=(d.playlists?.items||[]).map(i=>{
   const id=/^[A-Za-z0-9]{22}$/.test(String(i?.id||""))?i.id:null;
   return id?{platform:"spotify",id,title:text(i.name,180),
      url:"https://open.spotify.com/playlist/"+id,description:text(i.description,200)}:null;
 }).filter(Boolean);
 return {items,source:"Spotify metadata API"};
}
async function spotifyPlaylist(ref,env){
 // Token acquisition via POST is required, not a public MP3 endpoint.
 if(!env?.SPOTIFY_CLIENT_ID||!env?.SPOTIFY_CLIENT_SECRET){
  let title="Playlist Spotify",thumbnail=null;
  try{
    // Spotify's public oEmbed supplies cover and title only, never MP3 data.
    const endpoint=new URL("https://open.spotify.com/oembed");
    endpoint.searchParams.set("url",ref.url);
    const response=await fetched(endpoint.href,6000);
    title=text(response.title||title,180);
    const cover=String(response.thumbnail_url||"");
    if(/^https:\/\//i.test(cover))thumbnail=cover.slice(0,550);
  }catch{}
  return {items:[],title,thumbnail,source:"Spotify public metadata",limited:true,
    error:"Judul/sampul dapat ditampilkan, tetapi daftar lagu lengkap memerlukan akses API Spotify yang diizinkan. Spotify tidak menyediakan unduhan MP3 dari embed.",
    canDownload:false};
 }
 const basic=btoa(String(env.SPOTIFY_CLIENT_ID)+":"+String(env.SPOTIFY_CLIENT_SECRET));
 const tokenResponse=await fetch("https://accounts.spotify.com/api/token",{
  method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",authorization:"Basic "+basic},
  body:"grant_type=client_credentials",signal:AbortSignal.timeout(10000)});
 if(!tokenResponse.ok)throw Error("Otorisasi metadata Spotify tidak tersedia.");
 const auth=await tokenResponse.json(),headers={authorization:"Bearer "+auth.access_token};
 const data=await fetched("https://api.spotify.com/v1/"+(ref.type==="album"?"albums/":"playlists/")+ref.id,11000,headers);
 const tracks=ref.type==="album"?data.tracks?.items:data.tracks?.items?.map(item=>item.track);
 const items=(tracks||[]).filter(Boolean).map(item=>({
  id:String(item.id||""),title:text(item.name,180),artist:text((item.artists||[]).map(a=>a.name).join(", "),90),
  url:String(item.external_urls?.spotify||""),platform:"spotify",type:"audio",
  canInspectAudio:false,canInspectMp4:false,downloadReady:false
 }));
 return {title:text(data.name||"Playlist Spotify",180),total:Number(data.tracks?.total)||items.length,
  items,hasMore:Number(data.tracks?.total)>items.length,source:"Spotify metadata API",canDownload:false};
}
export async function playlistApi(request,env){
 const u=new URL(request.url);
 if(u.pathname==="/api/music/search"){
  if(request.method!=="GET")return out({ok:false,error:"Metode tidak diizinkan."},405);
  const query=text(u.searchParams.get("query"),140);
  if(query.length<2)return out({ok:false,error:"Masukkan judul lagu minimal 2 karakter."},400);
  if(!env?.SPOTIFY_CLIENT_ID||!env?.SPOTIFY_CLIENT_SECRET)
   return out({ok:false,code:"SPOTIFY_API_NOT_CONFIGURED",
    error:"Pencarian lagu Spotify memerlukan kredensial API resmi yang aktif. Pemutar tautan Spotify tetap tersedia."},503);
  try{
   const basic=btoa(String(env.SPOTIFY_CLIENT_ID)+":"+String(env.SPOTIFY_CLIENT_SECRET));
   const tokenResponse=await fetch("https://accounts.spotify.com/api/token",{
    method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",authorization:"Basic "+basic},
    body:"grant_type=client_credentials",signal:AbortSignal.timeout(9000),cache:"no-store",redirect:"manual"});
   if(!tokenResponse.ok){await tokenResponse.body?.cancel().catch(()=>{});throw Error("Otorisasi katalog Spotify tidak tersedia.");}
   const auth=await tokenResponse.json();
   if(!auth?.access_token)throw Error("Spotify tidak mengirim token katalog.");
   const data=await fetched("https://api.spotify.com/v1/search?type=track&limit=20&market=ID&q="+encodeURIComponent(query),
    10500,{authorization:"Bearer "+auth.access_token});
   const items=(data.tracks?.items||[]).map(track=>{
    const id=/^[A-Za-z0-9]{22}$/.test(String(track?.id||""))?String(track.id):"";
    if(!id)return null;
    const artist=text((track.artists||[]).map(item=>item?.name).filter(Boolean).join(", "),120);
    const external=String(track.external_urls?.spotify||"");
    const url=/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}(?:\?.*)?$/i.test(external)
     ?external.split("?")[0]:"https://open.spotify.com/track/"+id;
    const artwork=String(track.album?.images?.[0]?.url||"");
    return {id,title:text(track.name,180),artist,channel:artist,url,
     embedUrl:"https://open.spotify.com/embed/track/"+id,
     thumbnail:/^https:\/\//i.test(artwork)?artwork.slice(0,550):null,
     duration:Number.isFinite(Number(track.duration_ms))?Math.round(Number(track.duration_ms)/1000):null,
     platform:"spotify",mediaMode:"audio",type:"audio",verified:false,downloadable:false,
     searchOnly:true,canDownload:false};
   }).filter(item=>item&&item.title);
   return out({ok:true,query,platform:"spotify",results:items,items,
    source:"Spotify official Web API",canDownload:false,mp3ExportFromSpotify:false});
  }catch(error){
   return out({ok:false,code:"SPOTIFY_SEARCH_UNAVAILABLE",
    error:"Katalog lagu Spotify sedang tidak dapat diakses. Coba lagi nanti atau tempel tautan Spotify resmi."},502);
  }
 }
 if(request.method!=="GET")return out({ok:false,error:"Metode tidak diizinkan."},405);
 if(u.pathname==="/api/playlist/status"){
  const youtubeApiConfigured=Boolean(env?.YOUTUBE_DATA_API_KEY);
  const spotifyApiConfigured=Boolean(env?.SPOTIFY_CLIENT_ID&&env?.SPOTIFY_CLIENT_SECRET);
  return out({ok:true,source:"ARYANZZ playlist providers",maxPublicFeedItems:15,
   youtube:{officialApi:youtubeApiConfigured,publicMetadataFallback:true,
    titleSearch:youtubeApiConfigured?"official-api":"best-effort-public"},
   spotify:{officialMetadataApi:spotifyApiConfigured,oembedFallback:true,
    titleSearch:spotifyApiConfigured?"official-api":"unavailable",
    mp3ExportFromSpotify:false}});
 }
 if(u.pathname==="/api/playlist/resolve"){
   const raw=u.searchParams.get("url")||"",ref=sourceFromLink(raw);
   if(!ref)return out({ok:false,error:"Masukkan tautan playlist YouTube atau Spotify yang benar."},400);
   const page=Math.max(1,Math.min(20,Number(u.searchParams.get("page"))||1));
   const pageToken=text(u.searchParams.get("pageToken"),200);
   try{
     const data=ref.platform==="youtube"
      ?await (async()=>{
        if(env?.YOUTUBE_DATA_API_KEY){
          try{
            const result=await googlePlaylist(ref,env.YOUTUBE_DATA_API_KEY,page,null,pageToken);
            // A valid empty next page must not restart at the first page.
            if(page>1||result?.items?.length)return result;
          }catch(error){if(page>1)throw error;}
        }
        return publicYoutubePlaylist(ref,page);
       })()
      :await spotifyPlaylist(ref,env);
     if(!data)return out({ok:false,code:"PLAYLIST_PROVIDER_UNAVAILABLE",
       error:"Playlist ditemukan, tetapi penyedia publik tidak mengirim daftar isinya. Coba playlist lain atau gunakan API resmi."},502);
     return out({ok:true,platform:ref.platform,id:ref.id,url:ref.url,page,
      ...data,items:(data.items||[]).slice(0,100)});
   }catch{return out({ok:false,error:"Penyedia playlist sedang tidak merespons."},502)}
 }
 if(u.pathname==="/api/playlist/search"){
   const query=text(u.searchParams.get("query"),140);
   if(query.length<3)return out({ok:false,error:"Judul playlist minimal 3 karakter."},400);
   const requested=String(u.searchParams.get("platform")||"youtube").toLowerCase();
   if(!["youtube","spotify"].includes(requested))return out({ok:false,error:"Platform pencarian playlist tidak dikenal."},400);
   let result=null;
   if(requested==="spotify"){
     try{result=await spotifyPlaylistSearch(query,env)}catch{}
     if(!result)return out({ok:false,error:"Pencarian judul playlist Spotify memerlukan akses API Spotify yang diizinkan."},503);
   }else{
     if(env?.YOUTUBE_DATA_API_KEY){
       try{result=await googlePlaylist(null,env.YOUTUBE_DATA_API_KEY,1,query)}catch{}
     }
     // An HTTP 200 with no playlists is not a usable search result.
     if(!Array.isArray(result?.items)||!result.items.length)result=await publicPlaylistSearch(query);
   }
   if(!result)return out({ok:false,error:"Pencarian playlist tidak tersedia dari sumber publik saat ini."},502);
   return out({ok:true,query,platform:requested,items:result.items.slice(0,25),source:result.source});
 }
 return out({ok:false,error:"Endpoint playlist tidak ditemukan."},404);
}
export const playlistLink=sourceFromLink;
