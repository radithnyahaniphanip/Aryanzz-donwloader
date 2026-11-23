/* Discover real, public YouTube playlists for ARYANZZ chat.
   This endpoint returns metadata and official watch URLs, never media streams. */
const buckets=new Map();
function json(data,status=200){
 return new Response(JSON.stringify(data),{status,headers:{
  "content-type":"application/json; charset=utf-8","cache-control":"no-store",
  "x-content-type-options":"nosniff"
 }});
}
function rateLimit(request){
 const ip=String(request.headers.get("cf-connecting-ip")||"anonymous").slice(0,90);
 const now=Date.now();
 let b=buckets.get(ip);
 if(!b||now-b.since>60000)b={since:now,count:0};
 b.count++;buckets.set(ip,b);
 if(buckets.size>1200)for(const [key,value] of buckets)if(now-value.since>60000)buckets.delete(key);
 return b.count>8;
}
function textOf(input){
 if(typeof input==="string")return input;
 if(!input||typeof input!=="object")return "";
 if(typeof input.simpleText==="string")return input.simpleText;
 return (Array.isArray(input.runs)?input.runs:[]).map(x=>String(x?.text||"")).join("");
}
function item(id,title,channel,thumbnail,description=""){
 if(!/^[A-Za-z0-9_-]{10,80}$/.test(String(id||"")))return null;
 const name=String(title||"").trim().slice(0,200);
 if(!name)return null;
 let cover="";
 try{
  const url=new URL(String(thumbnail||""));
  if(url.protocol==="https:"&&/^(?:[\w.-]+\.)?(?:ytimg\.com|ggpht\.com|googleusercontent\.com)$/.test(url.hostname))cover=url.href;
 }catch{}
 return {kind:"playlist",id,title:name,channel:String(channel||"").slice(0,100),
  description:String(description||"").slice(0,230),thumbnail:cover,
  url:"https://www.youtube.com/playlist?list="+encodeURIComponent(id),
  embed:"https://www.youtube-nocookie.com/embed/videoseries?list="+encodeURIComponent(id),
  platform:"youtube"};
}
function traverse(root,out,seen,depth=0){
 if(!root||typeof root!=="object"||depth>22||out.length>=18)return;
 if(Array.isArray(root)){for(const v of root)traverse(v,out,seen,depth+1);return;}
 const renderer=root.playlistRenderer||root.gridPlaylistRenderer;
 if(renderer){
  const id=renderer.playlistId||renderer.navigationEndpoint?.watchEndpoint?.playlistId||"";
  const thumbs=renderer.thumbnails?.[0]?.thumbnails||renderer.thumbnail?.thumbnails||[];
  const best=Array.isArray(thumbs)?thumbs.slice().sort((a,b)=>(Number(b?.width)||0)-(Number(a?.width)||0))[0]?.url:"";
  const found=item(id,textOf(renderer.title),textOf(renderer.shortBylineText||renderer.longBylineText),best,
   textOf(renderer.videoCountText));
  if(found&&!seen.has(found.id)){seen.add(found.id);out.push(found);}
 }
 for(const [key,val] of Object.entries(root)){
  if(key==="playlistRenderer"||key==="gridPlaylistRenderer")continue;
  if(val&&typeof val==="object")traverse(val,out,seen,depth+1);
 }
}
async function fromGoogleApi(query,key){
 const url=new URL("https://www.googleapis.com/youtube/v3/search");
 for(const [name,value] of Object.entries({part:"snippet",type:"playlist",maxResults:"20",q:query,key}))url.searchParams.set(name,value);
 const response=await fetch(url.href,{headers:{accept:"application/json"},
  cache:"no-store",signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error("YOUTUBE_DATA_API_"+response.status);
 const data=await response.json();
 const seen=new Set();
 return (data.items||[]).map(row=>{
  const i=row.id?.playlistId,s=row.snippet||{};
  return item(i,s.title,s.channelTitle,s.thumbnails?.medium?.url||s.thumbnails?.default?.url,s.description);
 }).filter(x=>{if(!x||seen.has(x.id))return false;seen.add(x.id);return true;});
}
async function fromPublicYouTube(query){
 const clients=[
  {clientName:"WEB",clientVersion:"2.20241112.01.00",hl:"id",gl:"ID"},
  {clientName:"WEB",clientVersion:"2.20241112.01.00",hl:"en",gl:"US"}
 ];
 const attempts=clients.map(async client=>{
  const response=await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false",{
   method:"POST",headers:{"content-type":"application/json","accept":"application/json",
    "origin":"https://www.youtube.com","referer":"https://www.youtube.com/"},
   body:JSON.stringify({context:{client},query,params:"EgIQAw%3D%3D"}),
   cache:"no-store",signal:AbortSignal.timeout(7500)
  });
  if(!response.ok)throw Error("YOUTUBE_PUBLIC_"+response.status);
  const data=await response.json(),found=[];
  traverse(data,found,new Set());
  if(!found.length)throw Error("YOUTUBE_PUBLIC_NO_PLAYLISTS");
  return found;
 });
 return Promise.any(attempts);
}
export async function searchYouTubePlaylists(request,env){
 if(rateLimit(request))return json({ok:false,code:"PLAYLIST_RATE_LIMIT",
  error:"Terlalu banyak pencarian playlist. Coba lagi setelah satu menit."},429);
 const length=Number(request.headers.get("content-length")||0);
 if(length>2048)return json({ok:false,error:"Permintaan terlalu besar."},413);
 let body;
 try{body=await request.json();}catch{return json({ok:false,error:"Permintaan bukan JSON."},400);}
 const query=String(body?.query||"").replace(/\s+/g," ").trim();
 if(query.length<2||query.length>150)return json({ok:false,error:"Cari playlist dengan 2–150 karakter."},400);
 const key=String(env.YOUTUBE_DATA_API_KEY||env.YOUTUBE_API_KEY||"").trim();
 let errorCode=null;
 if(key){
  try{
   const results=await fromGoogleApi(query,key);
   if(results.length)return json({ok:true,query,results,provider:"YouTube Data API",verifiedType:"playlist"});
  }catch(error){errorCode=String(error?.message||"PLAYLIST_API_FAILURE").slice(0,60);}
 }
 try{
  const results=await fromPublicYouTube(query);
  return json({ok:true,query,results:results.slice(0,15),provider:"YouTube public search",
   verifiedType:"playlist",fallbackUsed:!!key});
 }catch{}
 return json({ok:false,code:"PLAYLIST_SEARCH_UNAVAILABLE",
  error:"Belum berhasil memperoleh daftar playlist publik yang dapat diverifikasi dari YouTube.",
  providerConfigured:!!key,providerError:errorCode},503);
}
