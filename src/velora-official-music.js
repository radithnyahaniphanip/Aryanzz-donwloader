// Official YouTube Data API metadata only. Playback uses the visible official iframe.
// No stream URL, download, account impersonation or playback restriction workaround.
const ID = /^[A-Za-z0-9_-]{11}$/;
const cache = new Map();
function json(body,status=200) {
  return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
}
function text(value,max=220) {
  return String(value??"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim().slice(0,max);
}
function duration(value) {
  const m=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(value??""));
  return m ? Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0) : 0;
}
export function selectOfficialMusic(items,orderedIds,region="ID") {
  const rows=new Map();
  for(const item of items??[]) {
    const id=String(item?.id??"");
    const snippet=item?.snippet??{},status=item?.status??{},details=item?.contentDetails??{};
    const restrictions=details.regionRestriction??{};
    if(!ID.test(id)||status.privacyStatus!=="public"||status.embeddable!==true||
      snippet.liveBroadcastContent!=="none"||
      String(snippet.categoryId)!=="10"||
      details.contentRating?.ytRating==="ytAgeRestricted"||
      (Array.isArray(restrictions.allowed)&&!restrictions.allowed.includes(region))||
      (Array.isArray(restrictions.blocked)&&restrictions.blocked.includes(region)))continue;
    const seconds=duration(details.duration);
    if(seconds<30||seconds>86400)continue;
    const title=text(snippet.title),channel=text(snippet.channelTitle,120);
    if(!title||!channel)continue;
    let artwork="";
    try {
      const url=new URL(snippet.thumbnails?.high?.url||snippet.thumbnails?.medium?.url||"");
      if(url.protocol==="https:"&&/(^|\.)ytimg\.com$/i.test(url.hostname))artwork=url.href;
    }catch{}
    rows.set(id,{id,title,channel,artwork,durationMs:seconds*1000,provider:"YouTube",playbackMode:"official_visible_video"});
  }
  return orderedIds.map(id=>rows.get(id)).filter(Boolean);
}
export async function handleVeloraOfficialMusic(request,env,allow,fetcher=fetch) {
  if(request.method!=="GET")return json({ok:false,error:"Method not allowed"},405);
  const key=String(env.YOUTUBE_API_KEY||env.YOUTUBE_DATA_API_KEY||"").trim();
  if(env.VELORA_YOUTUBE_SEARCH_ENABLED!=="true"||!key)return json({ok:false,error:"Official music search not configured"},503);
  const url=new URL(request.url);
  const query=String(url.searchParams.get("q")||"").replace(/\s+/g," ").trim();
  const token=String(url.searchParams.get("pageToken")||"");
  if(query.length<2||query.length>120||token.length>160||!/^[A-Za-z0-9_-]*$/.test(token))return json({ok:false,error:"Invalid search"},400);
  const cacheKey=JSON.stringify([query.toLowerCase(),token]);
  const now=Date.now(),cached=cache.get(cacheKey);
  if(cached&&cached.expires>now)return json(cached.value);
  if(!allow(request))return json({ok:false,error:"Search quota temporarily limited"},429);
  async function api(resource,params) {
    const endpoint=new URL("https://www.googleapis.com/youtube/v3/"+resource);
    for(const [k,v] of Object.entries(params))endpoint.searchParams.set(k,v);
    const response=await fetcher(endpoint.href,{headers:{accept:"application/json","x-goog-api-key":key},signal:AbortSignal.timeout(8500),cache:"no-store"});
    if(!response.ok)throw Error("Official provider request failed");
    return response.json();
  }
  try {
    const search=await api("search",{part:"snippet",type:"video",videoCategoryId:"10",videoEmbeddable:"true",videoSyndicated:"true",regionCode:"ID",safeSearch:"moderate",maxResults:"25",q:query,...(token?{pageToken:token}:{})});
    const ids=[...new Set((search.items||[]).map(row=>String(row?.id?.videoId||"")).filter(id=>ID.test(id)))].slice(0,25);
    const result=ids.length?await api("videos",{part:"snippet,status,contentDetails",id:ids.join(",")}):{items:[]};
    const next=String(search.nextPageToken||"");
    const value={ok:true,items:selectOfficialMusic(result.items,ids),nextPageToken:next.length<=160&&/^[A-Za-z0-9_-]*$/.test(next)?next:""};
    if(cache.size>=200)cache.delete(cache.keys().next().value);
    cache.set(cacheKey,{expires:now+300000,value});
    return json(value);
  }catch{return json({ok:false,error:"Official provider temporarily unavailable"},502)}
}

export function handleVeloraOfficialPlayer(request,env) {
  if(request.method!=="GET")return new Response("Method not allowed",{status:405});
  const id=new URL(request.url).searchParams.get("id")||"";
  if(env.VELORA_YOUTUBE_SEARCH_ENABLED!=="true"||!ID.test(id))return new Response("Player unavailable",{status:404});
  const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;background:#141416;color:#eee;font:15px system-ui}main{padding:12px}iframe{display:block;width:100%;height: min(65vh, 560px);min-height:200px;border:0}p{line-height:1.5}</style></head><body><main><iframe title="Official YouTube music player" src="https://www.youtube.com/embed/'+id+'?playsinline=1&rel=0" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe><p>Putar melalui kontrol resmi YouTube. Jika video dibatasi oleh pemilik atau wilayah, pemutaran tidak tersedia.</p></main></body></html>';
  return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","referrer-policy":"strict-origin-when-cross-origin","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; frame-src https://www.youtube.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","x-content-type-options":"nosniff"}});
}
