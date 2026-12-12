const youtubeHosts=new Set(["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtube-nocookie.com"]);
const youtubePlaylist=/^[A-Za-z0-9_-]{10,90}$/;
const videoId=/^[A-Za-z0-9_-]{11}$/;
const tokenPattern=/^[A-Za-z0-9_-]{1,200}$/;

function parseHttps(raw){
  if(typeof raw!=="string"||raw.length>2000)return null;
  try{
    const u=new URL(raw);
    return u.protocol==="https:"&&!u.username&&!u.password&&!u.port?u:null;
  }catch{return null}
}
function playlistLink(raw){
  const u=parseHttps(raw);
  if(!u)return null;
  if(youtubeHosts.has(u.hostname)){
    const id=u.searchParams.get("list")||"";
    if(youtubePlaylist.test(id))return {platform:"youtube",url:"https://www.youtube.com/playlist?list="+id};
  }
  if(u.hostname==="open.spotify.com"){
    const match=u.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album)\/([A-Za-z0-9]{22})\/?$/i);
    if(match)return {platform:"spotify",url:"https://open.spotify.com/"+match[1].toLowerCase()+"/"+match[2]};
  }
  return null;
}
function trackLink(raw,platform){
  const u=parseHttps(raw);
  if(!u)return null;
  if(platform==="youtube"&&youtubeHosts.has(u.hostname)){
    const id=u.hostname==="youtu.be"?u.pathname.split("/")[1]:u.pathname==="/watch"?u.searchParams.get("v"):"";
    if(videoId.test(id||""))return "https://www.youtube.com/watch?v="+id;
  }
  if(platform==="spotify"&&u.hostname==="open.spotify.com"){
    const match=u.pathname.match(/^\/(?:intl-[a-z]{2}\/)?track\/([A-Za-z0-9]{22})\/?$/i);
    if(match)return "https://open.spotify.com/track/"+match[1];
  }
  return null;
}
const titleOf=(value,fallback)=>typeof value==="string"&&value.trim()?value.trim().slice(0,240):fallback;

async function request(path,signal,body){
  const deadline=AbortSignal.timeout(10000);
  const active=signal?AbortSignal.any([signal,deadline]):deadline;
  let response,data;
  try{
    response=await fetch(path,{method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",redirect:"error",
      headers:{accept:"application/json",...(body?{"content-type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:active});
    if(response.status!==429)data=await response.json();
  }catch(error){
    if(signal?.aborted)signal.throwIfAborted();
    if(deadline.aborted)throw new Error("Penyedia playlist terlalu lama merespons.");
    throw new Error("Respons playlist tidak dapat dibaca.");
  }
  if(response.status===429)throw new Error("Terlalu banyak permintaan playlist. Coba lagi sebentar.");
  if(!response.ok||!data||typeof data!=="object"||Array.isArray(data)||data.ok===false){
    throw new Error(titleOf(data?.error,"Penyedia playlist tidak merespons (HTTP "+response.status+").").slice(0,180));
  }
  return data;
}
function normalizeRows(rows,normalize,fallback){
  const unique=new Set(),results=[];
  for(const row of Array.isArray(rows)?rows.slice(0,100):[]){
    const url=normalize(row?.url);
    if(!url||unique.has(url))continue;
    unique.add(url);
    results.push({title:titleOf(row.title,fallback),url});
  }
  return results;
}

const searchProviders={youtube:"YouTube",spotify:"Spotify"};
function requiredRows(data,key){
  if(!Array.isArray(data?.[key]))throw new Error("Respons pencarian playlist tidak lengkap.");
  return data[key];
}
async function searchPlaylistProvider(term,signal,platform){
  const label=searchProviders[platform];
  const normalize=raw=>{
    const ref=playlistLink(raw);
    return ref?.platform===platform?ref.url:null;
  };
  const items=rows=>normalizeRows(rows,normalize,"Playlist "+label).map(item=>({...item,platform}));
  const args=new URLSearchParams({query:term,platform});
  let primary=null,firstError=null;
  try{
    const data=await request("/api/playlist/search?"+args,signal);
    primary=items(requiredRows(data,"items"));
    if(platform!=="youtube"||primary.length)return {items:primary};
  }catch(error){
    signal?.throwIfAborted();
    firstError=error;
    if(platform!=="youtube"||error.message.startsWith("Terlalu banyak permintaan"))throw error;
  }
  try{
    const data=await request("/api/media/playlist-search",signal,{query:term});
    return {items:items(requiredRows(data,"results"))};
  }catch(error){
    signal?.throwIfAborted();
    if(primary)return {items:primary,warning:"Pencarian cadangan YouTube belum tersedia."};
    throw firstError||error;
  }
}

export async function findPlaylists(query,signal,platform="all"){
  const term=typeof query==="string"?query.trim():"";
  if(term.length<3||term.length>140||/^https?:\/\//i.test(term))throw new Error("Masukkan judul playlist sepanjang 3–140 karakter.");
  if(platform!=="all"&&!Object.hasOwn(searchProviders,platform))throw new Error("Cari judul playlist mendukung YouTube dan Spotify.");
  const sources=platform==="all"?Object.keys(searchProviders):[platform];
  const raw=await Promise.allSettled(sources.map(source=>searchPlaylistProvider(term,signal,source)));
  signal?.throwIfAborted();
  const out=[],warnings=[];
  let successes=0;
  raw.forEach((value,index)=>{
    if(value.status==="fulfilled"){
      successes++;
      out.push(...value.value.items);
      if(value.value.warning)warnings.push(value.value.warning);
    }else {
      warnings.push(searchProviders[sources[index]]+": "+titleOf(value.reason?.message,"Pencarian playlist belum tersedia.").slice(0,155));
    }
  });
  if(!successes)throw new Error(warnings.join(" "));
  return Object.assign(out,{warnings});
}

export async function listPlaylist(url,signal,pageToken=""){
  const ref=playlistLink(url);
  if(!ref)throw new Error("Gunakan tautan playlist YouTube atau playlist/album Spotify yang valid.");
  if(pageToken&&(!tokenPattern.test(pageToken)||ref.platform!=="youtube"))throw new Error("Halaman lanjutan playlist tidak valid.");
  const args=new URLSearchParams({url:ref.url,page:pageToken?"2":"1"});
  if(pageToken)args.set("pageToken",pageToken);
  const data=await request("/api/playlist/resolve?"+args,signal);
  if(data.platform&&data.platform!==ref.platform)throw new Error("Penyedia mengembalikan platform playlist yang berbeda.");
  const items=normalizeRows(data.items,raw=>trackLink(raw,ref.platform),"Item playlist");
  if(!items.length&&typeof data.error==="string"&&data.error.trim())throw new Error(data.error.trim().slice(0,180));
  const next=typeof data.nextToken==="string"?data.nextToken:"";
  const nextPageToken=ref.platform==="youtube"&&data.hasMore===true&&next!==pageToken&&tokenPattern.test(next)?next:"";
  return {items,nextPageToken};
}
