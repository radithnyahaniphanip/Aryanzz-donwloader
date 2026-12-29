// Keyless, bounded discovery for explicitly reusable open media. Metadata is
// never proof of a playable file: selected URLs go through the existing
// direct-file/image inspector. No commercial music extraction or embeddings.
const out=(value,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const txt=(x,max=190)=>String(x??"").replace(/[\x00-\x1f]/g," ").trim().slice(0,max);
const norm=x=>txt(x,20000).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const matches=(query,...values)=>{const terms=norm(query).split(" ").filter(Boolean),words=new Set(norm(values.join(" ")).split(" "));return terms.length>0&&terms.every(t=>words.has(t));};
function https(raw,hosts,extension){
 try{const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password||u.port||u.href.length>1600||!hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))return null;
 if(extension&&!extension.test(u.pathname))return null;return u.href;}catch{return null;}
}
const imageHosts=["staticflickr.com","wikimedia.org","openaccess-cdn.clevelandart.org","images.metmuseum.org","images2.metmuseum.org","si.edu","images.nypl.org","rawpixel.com","nasa.gov","rijksmuseum.nl","wordpress.org","inaturalist.org"];
const imageExt=/\.(?:jpg|jpeg|png|webp)$/i;
async function getJSON(url,fetcher,signal,options={}){
 // Incoming Request.signal is not exposed uniformly across Workers
 // compatibility versions. A local controller always provides the deadline.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
 const cancel=()=>controller.abort();
 if(signal?.aborted)cancel();else signal?.addEventListener?.("abort",cancel,{once:true});
 let r;
 try{
  // The production Worker predates fetch_redirect_error. Manual mode
  // rejects every 3xx via !r.ok below, without following a redirect.
  r=await fetcher(String(url),{...options,headers:{accept:"application/json","user-agent":"ARYANZZ/2 open media catalog",...options.headers},redirect:"manual",signal:controller.signal});
 }catch(error){
  clearTimeout(timer);signal?.removeEventListener?.("abort",cancel);
  throw Error(controller.signal.aborted?"source_timeout":error?.name==="TypeError"?"source_request_type":"source_network");
 }
 if(!r.ok){clearTimeout(timer);signal?.removeEventListener?.("abort",cancel);await r.body?.cancel().catch(()=>{});throw Error("source_http_"+r.status);}
 const reader=r.body?.getReader();if(!reader){clearTimeout(timer);signal?.removeEventListener?.("abort",cancel);throw Error("empty_source");}
 const chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>3*1024*1024){await reader.cancel();throw Error("source_too_large");}chunks.push(value);}}finally{reader.releaseLock();clearTimeout(timer);signal?.removeEventListener?.("abort",cancel);}
 const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw Error("source_invalid_json");}
}
async function openverseImages(query,fetcher,signal){
 const url=new URL("https://api.openverse.org/v1/images/");url.search=new URLSearchParams({q:query,license:"cc0,pdm",page_size:"12",mature:"false"});
 const d=await getJSON(url,fetcher,signal),rows=[];
 for(const x of (d.results||[]).slice(0,12)){
  const title=txt(x.title),license=txt(x.license).toLowerCase(),file=https(x.url,imageHosts,imageExt),source=https(x.foreign_landing_url,["flickr.com","wikimedia.org","wikipedia.org","clevelandart.org","metmuseum.org","si.edu","nypl.org","rawpixel.com","nasa.gov","rijksmuseum.nl","wordpress.org","inaturalist.org"]);
  if(!title||x.mature!==false||!["cc0","pdm"].includes(license)||!file||!source||!matches(query,title,(x.tags||[]).slice(0,30).map(t=>txt(t.name)).join(" ")))continue;
  rows.push({id:"ov-"+txt(x.id,50),title,kind:"image",format:file.split("?")[0].split(".").pop().toUpperCase(),credit:[txt(x.creator,100),txt(x.provider,60),license==="cc0"?"CC0":"Public Domain Mark"].filter(Boolean).join(" · "),source,url:file,discovery:"openverse"});
 }
 return rows;
}
async function clevelandImages(query,fetcher,signal){
 const url=new URL("https://openaccess-api.clevelandart.org/api/artworks");url.search=new URLSearchParams({cc0:"1",has_image:"1",q:query,limit:"6"});
 const d=await getJSON(url,fetcher,signal),rows=[];
 for(const x of (d.data||[]).slice(0,6)){
  const title=txt(x.title),file=https(x.images?.web?.url,["openaccess-cdn.clevelandart.org"],imageExt);
  if(x.share_license_status!=="CC0"||!file||!title||!Number.isInteger(x.id)||!matches(query,title))continue;
  rows.push({id:"cma-"+x.id,title,kind:"image",format:"JPG",credit:"Cleveland Museum of Art · CC0",source:"https://www.clevelandart.org/art/"+encodeURIComponent(txt(x.accession_number,40)),url:file,discovery:"cleveland"});
 }
 return rows;
}
async function metImages(query,fetcher,signal){
 // Official paginated Open Access catalog. A search hit is never a license:
 // only object records explicitly marked public-domain with original JPEG URLs qualify.
 const endpoint=new URL("https://collectionapi.metmuseum.org/public/collection/v1.1/search");
 endpoint.search=new URLSearchParams({q:query,title:"true",hasImages:"true",limit:"6"});
 const search=await getJSON(endpoint,fetcher,signal);
 const ids=[...new Set(Array.isArray(search.objectIDs)?search.objectIDs.filter(id=>Number.isSafeInteger(id)&&id>0):[])].slice(0,6);
 const details=await Promise.allSettled(ids.map(id=>getJSON(new URL("https://collectionapi.metmuseum.org/public/collection/v1/objects/"+id),fetcher,signal)));
 if(details.length&&details.every(row=>row.status==="rejected"))throw details[0].reason;
 return details.flatMap((row,index)=>{
  if(row.status!=="fulfilled")return [];
  const x=row.value,title=txt(x.title),file=https(x.primaryImage||x.primaryImageSmall,["images.metmuseum.org","images2.metmuseum.org"],imageExt);
  const source=https(x.objectURL,["metmuseum.org"]);
  if(x.objectID!==ids[index]||x.isPublicDomain!==true||!title||!file||!source||!matches(query,title))return [];
  return [{id:"met-"+x.objectID,title,kind:"image",format:"JPG",credit:[txt(x.artistDisplayName,100),"The Metropolitan Museum of Art · Public Domain"].filter(Boolean).join(" · "),source,url:file,discovery:"met"}];
 });
}
async function books(query,fetcher,signal){
 const url=new URL("https://librivox.org/api/feed/audiobooks/");url.search=new URLSearchParams({title:query,format:"json",extended:"1",limit:"3"});
 const d=await getJSON(url,fetcher,signal),groups=[];
 for(const book of (d.books||[]).slice(0,3)){
  const title=txt(book.title),source=https(book.url_librivox,["librivox.org"]),year=Number(book.copyright_year);
  // Only identified older texts and recordings from the official spoken
  // audiobook catalog. Missing date or nonmatching book is not substituted.
  if(!title||!source||!Number.isInteger(year)||year<1000||year>1931||!matches(query,title)||!Array.isArray(book.sections))continue;
  const rows=book.sections.slice(0,80).map(ch=>{
   const file=https(ch.listen_url,["archive.org"],/^\/download\/[^/]+\/[^/]+\.mp3$/i);
   if(!file||!txt(ch.title)||!/^\d+$/.test(String(ch.id)))return null;
   return {id:"lv-"+ch.id,title:title+" · "+txt(ch.title,90),kind:"audio",format:"MP3",credit:"LibriVox · Buku audio domain publik",source,url:file,discovery:"librivox",durationSeconds:Number(ch.playtime)||null,section:Number(ch.section_number)||0};
  }).filter(Boolean).sort((a,b)=>a.section-b.section);
  if(rows.length)groups.push({id:"lvbook-"+txt(book.id,30),title,source,items:rows,partial:book.sections.length>80});
 }
 return groups;
}
async function natureSounds(query,fetcher,signal){
 // Natural-history taxon search excludes commercial song indexes.
 const taxaUrl=new URL("https://api.inaturalist.org/v1/taxa/autocomplete");taxaUrl.search=new URLSearchParams({q:query,per_page:"5"});
 const taxa=await getJSON(taxaUrl,fetcher,signal);
 const singular=x=>norm(x).split(" ").map(t=>t.length>3&&t.endsWith("s")?t.slice(0,-1):t);
 const wanted=singular(query);
 const resolved=(taxa.results||[]).slice(0,5).find(t=>{
  const possible=singular(t.name+" "+(t.preferred_common_name||"")+" "+(t.matched_term||""));
  return Number.isInteger(t.id)&&["Amphibia","Aves","Mammalia","Reptilia","Insecta","Animalia","Arachnida","Actinopterygii","Mollusca"].includes(t.iconic_taxon_name)&&wanted.every(w=>possible.includes(w));
 });
 if(!resolved)return [];
 const url=new URL("https://api.inaturalist.org/v1/observations");url.search=new URLSearchParams({taxon_id:String(resolved.id),sounds:"true",sound_license:"cc0",per_page:"10"});
 const d=await getJSON(url,fetcher,signal),rows=[];
 for(const obs of (d.results||[]).slice(0,10)){
  const taxon=txt(obs.taxon?.name),common=txt(obs.taxon?.preferred_common_name);
  if(!Number.isInteger(obs.id)||!taxon||!(obs.taxon?.id===resolved.id||obs.taxon?.ancestor_ids?.includes(resolved.id)))continue;
  for(const sound of (obs.sounds||[]).slice(0,2)){
   const file=https(sound.file_url,["static.inaturalist.org"],/\.(?:mp3|m4a|wav|ogg|flac)$/i);
   if(sound.license_code!=="cc0"||sound.hidden||sound.secret_token||!file||!Number.isInteger(sound.id))continue;
   rows.push({id:"inat-"+sound.id,title:"Rekaman "+(common||taxon),kind:"audio",format:file.split("?")[0].split(".").pop().toUpperCase(),credit:"iNaturalist · CC0 · Rekaman alam",source:"https://www.inaturalist.org/observations/"+obs.id,url:file,discovery:"inaturalist"});
  }
 }
 return rows.slice(0,12);
}
async function oceanVideos(query,fetcher,signal){
 // NOAA official raw ROV segment search. Never use edited highlight videos.
 const plain=norm(query);if(!plain)return [];
 const body={queries:[{type:"queryText",value:plain+" AND Segment AND ROVHD"}],sort:[{beginDate:"desc"}],
  filters:[{type:"facet",name:"projects",values:["NOAAOceanExploration"]},{type:"facet",name:"dataFormats",values:["MP4 WRAPPED/.MP4, CODEC=H.264, 360P, 1.5MBPS","HIGH RESOLUTION FILE: MP4 (MPEG 4), CODEC=H.264, 720X480 PIXELS, 63MB/MIN, AUDIO 48 KHZ & 128 KBPS. LOW RESOLUTION: MP4 WRAPPED/.MP4, CODEC=H.264, 360P, 1.5MBPS."]}],
  facets:false,page:{max:6,offset:0},summary:false};
 const endpoint="https://data.noaa.gov/onestop/api/search/search/granule";
 const fetchQuery=b=>getJSON(endpoint,fetcher,signal,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)});
 const short={...body,queries:[{type:"queryText",value:plain+' AND Segment AND ROVHD AND ("for 5 seconds" OR "for 10 seconds" OR "for 15 seconds" OR "for 20 seconds")'}]};
 const responses=await Promise.allSettled([fetchQuery(short),fetchQuery(body)]);
 if(responses.every(r=>r.status==="rejected"))throw responses[0].reason;
 const candidates=responses.flatMap(r=>r.status==="fulfilled"?(r.value.data||[]).slice(0,6):[]);
 const rows=[],seen=new Set();
 for(const row of candidates){
  const a=row.attributes||{},title=txt(a.title),description=String(a.description||"").slice(0,20000);
  if(!/^Video segment/i.test(title)||!/recorded by the HD camera on the ROV/i.test(description)||!/ROVHD\.mov/i.test(description))continue;
  const keywords=(description.split("Keywords include:")[1]||"").split(/[;:]/).map(norm);
  const site=norm(description.match(/on the ROV at (.*?) between/i)?.[1]||"");
  if(!keywords.includes(plain)&&site!==plain)continue;
  const file=(a.links||[]).map(l=>https(l.linkUrl,["www.ncei.noaa.gov"],/^\/data\/oceans\/oer\/video\/[^/]+\/Video\/[^/]+\/Compressed\/[^/]+_ROVHD_Low\.mp4$/i)).find(Boolean);
  if(!file||seen.has(file))continue;seen.add(file);
  rows.push({id:"noaa-"+txt(row.id,60),title:txt(title+" · "+query),kind:"video",format:"MP4 360p",credit:"NOAA Ocean Exploration · Raw ROV public domain",source:"https://www.ncei.noaa.gov/access/ocean-exploration/video/",url:file,discovery:"noaa"});
 }
 return rows.slice(0,8);
}
export async function discoverOpenMedia(request,{fetcher=(...args)=>fetch(...args),primary=false}={}){
 if(request.method!=="POST")return out({ok:false,error:"Gunakan POST."},405);
 let body;try{body=await request.json();}catch{return out({ok:false,error:"Permintaan tidak valid."},400);}
 const query=txt(body.query,121),kind=body.kind;
 if(query.length<2||query.length>120||!["audio","image","playlist","video"].includes(kind)||/^https?:/i.test(query))return out({ok:false,error:"Judul atau jenis media tidak valid."},400);
 const signal=primary?AbortSignal.timeout(7000):request.signal;
 let tasks=[];
 if(kind==="image")tasks=primary?[["met",metImages(query,fetcher,signal)]]:[["openverse",openverseImages(query,fetcher,signal)],["cleveland",clevelandImages(query,fetcher,signal)],["met",metImages(query,fetcher,signal)]];
 if(kind==="audio")tasks=[["librivox",books(query,fetcher,signal).then(groups=>groups.map(g=>g.items[0]))],["inaturalist",natureSounds(query,fetcher,signal)]];
 if(kind==="playlist")tasks=[["librivox",books(query,fetcher,signal)]];
 if(kind==="video")tasks=[["noaa",oceanVideos(query,fetcher,signal)]];
 const results=await Promise.allSettled(tasks.map(t=>t[1]));
 const rows=results.flatMap((x)=>x.status==="fulfilled"?x.value:[]);
 const reason=x=>{const m=String(x?.message||"");return /^(?:source_(?:http_[1-5]\d\d|timeout|request_type|network|too_large|invalid_json)|empty_source|noaa_unavailable)$/.test(m)?m:"source_unavailable";};
 return out({ok:true,results:rows,providers:tasks.map((t,i)=>({id:t[0],status:results[i].status==="fulfilled"?"available":"unavailable",...(results[i].status==="rejected"?{reason:reason(results[i].reason)}:{})})),verifiedFile:false});
}
