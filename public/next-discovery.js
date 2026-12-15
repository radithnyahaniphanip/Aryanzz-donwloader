// Discovery is metadata only. A result is never proof of a downloadable file.
const builtIn = [
  ['youtube',['youtube.com','youtu.be'],['video','audio']],
  ['tiktok',['tiktok.com'],['video','image']],
  ['instagram',['instagram.com'],['video','image']],
  ['facebook',['facebook.com','fb.watch'],['video','image']],
  ['vimeo',['vimeo.com'],['video']],
  ['reddit',['reddit.com','redd.it'],['video','image']],
  ['x',['x.com','twitter.com'],['video','image']],
  ['pinterest',['pinterest.com','pin.it'],['video','image']],
  ['soundcloud',['soundcloud.com'],['audio']],
  ['threads',['threads.com','threads.net'],['video','image']],
  ['spotify',['open.spotify.com'],['audio']]
];
const fallbackIds=new Set(['youtube','tiktok','instagram','facebook','x','pinterest','soundcloud','threads','spotify']);
const labels={youtube:'YouTube',tiktok:'TikTok',instagram:'Instagram',facebook:'Facebook',
 vimeo:'Vimeo',reddit:'Reddit',x:'X',pinterest:'Pinterest',soundcloud:'SoundCloud',threads:'Threads',spotify:'Spotify'};
const validKind = new Set(['video','audio','image']);
const hostPattern = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
const idPattern = /^[a-z][a-z0-9_-]{0,39}$/;
function publicHttps(value) {
  if(typeof value !== 'string'||value.length>2500)return null;
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||
      !hostPattern.test(u.hostname)||/^\d+(?:\.\d+){3}$/.test(u.hostname)||
      /(?:^|\.)(?:localhost|local|test|internal|example|invalid)$/.test(u.hostname))return null;
    u.hash='';
    return u;
  }catch{return null;}
}
function catalogue(data) {
  const rows = Array.isArray(data?.platforms)?data.platforms.slice(0,220).flatMap(entry=>{
    const id=entry?.aliasOf||entry?.id;
    if(!idPattern.test(id||'')||!Array.isArray(entry?.domains)||!Array.isArray(entry.searchModes))return [];
    const hosts=entry.domains.slice(0,15).filter(h=>typeof h==='string'&&hostPattern.test(h));
    const modes=[...new Set(entry.searchModes.filter(m=>validKind.has(m)))];
    return [[id,hosts,modes,cleanTitle(entry.name)||labels[id]||id,entry.aliasOf||null,entry.titleSearch!==false]];
  }):[];
  return [...rows,...builtIn];
}
function advertised(rows) {
  const map=new Map();
  for(const [id,domains,modes,name,alias,enabled] of rows) {
    if(!domains.length||!modes.length||alias||enabled===false||map.has(id))continue;
    map.set(id,{id,name:name||labels[id]||id,modes:[...modes]});
  }
  return [...map.values()];
}
let catalogCache=null;
async function indexStatus(signal) {
  if(catalogCache&&Date.now()<catalogCache.expires)return catalogCache.value;
  const result=await load('/api/platform/status',{},signal,8000);
  if(result.ok&&Array.isArray(result.data?.platforms)&&result.data.platforms.length)
    catalogCache={value:result,expires:Date.now()+60000};
  return result;
}
export async function getTitlePlatforms(signal) {
  signal?.throwIfAborted();
  const index=await indexStatus(signal);
  signal?.throwIfAborted();
  const rows=catalogue(index.data);
  const selectable=index.ok&&Array.isArray(index.data?.platforms)&&index.data.platforms.length
    ?rows.filter(row=>row.length>3):rows.filter(row=>fallbackIds.has(row[0]));
  return advertised(selectable);
}
function hostEntry(host,rows,kind) {
  let match=null, score=0;
  for(const [platform,hosts,kinds] of rows)if(kinds.includes(kind)){
    for(const domain of hosts)if(domain.length>score&&(host===domain||host.endsWith('.'+domain))){
      match=platform;score=domain.length;
    }
  }
  return match;
}
function cleanTitle(value) {
  return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240):'';
}
async function load(path, options, signal, timeout){
  const deadline=AbortSignal.timeout(timeout);
  const requestSignal=signal?AbortSignal.any([signal,deadline]):deadline;
  try{
    const response=await fetch(path,{...options,signal:requestSignal,
      credentials:'same-origin',redirect:'error',cache:'no-store'});
    if(!response.ok)return {ok:false,status:response.status};
    const data=await response.json();
    return data?.ok===false?{ok:false,status:response.status}:{ok:true,data};
  }catch{return {ok:false,status:0};}
}
function curatedCandidates(data,kind) {
  if(kind==='image')return [];
  const path='/api/open-'+kind+'/file';
  return (Array.isArray(data?.results)?data.results:[]).slice(0,5).flatMap(item=>{
    const url=publicHttps(item?.sourceUrl);
    const title=cleanTitle(item?.title);
    if(!url||!title||item.mediaMode!==kind||item.downloadAuthorized!==true||
       item.originalOnly!==true||!Array.isArray(item.formats))return [];
    const formats=item.formats.slice(0,10).filter(f=>{
      if(typeof f?.downloadUrl!=='string'||!f.downloadUrl.startsWith(path+'?')||
         f.downloadUrl.includes('#')||/[\u0000-\u0020]/.test(f.downloadUrl)||
         !Number.isSafeInteger(f.bytes)||f.bytes<1||!/^([a-f0-9]{64})$/.test(f.sha256||''))return false;
      return kind==='video'?f.mimeType==='video/mp4'&&Number.isSafeInteger(f.height)&&f.height>0:
        f.mimeType==='audio/flac';
    });
    if(!formats.length)return [];
    return [{title,url:url.href,platform:'original',media:{...item,formats}}];
  });
}
export async function findTitles(query,kind,signal,platform='all') {
  const q=String(query??'').normalize('NFKC').trim();
  if(q.length<2||q.length>120)throw new RangeError('Masukkan judul 2–120 karakter.');
  if(!validKind.has(kind))throw new TypeError('Jenis pencarian belum didukung.');
  if(/^https?:\/\//i.test(q))throw new TypeError('Gunakan Tempel Tautan untuk alamat web.');
  if(platform!=='all'&&!idPattern.test(platform))throw new TypeError('Platform pencarian tidak dikenali.');
  signal?.throwIfAborted();
  const json={method:'POST',headers:{'content-type':'application/json'}};
  const indexRequest=platform==='all'?null:indexStatus(signal);
  if(platform!=='all'){
    const index=await indexRequest;
    signal?.throwIfAborted();
    const rows=catalogue(index.data);
    const selectable=index.ok&&Array.isArray(index.data?.platforms)&&index.data.platforms.length
      ?rows.filter(row=>row.length>3):rows.filter(row=>fallbackIds.has(row[0]));
    if(!advertised(selectable).some(x=>x.id===platform&&x.modes.includes(kind)))
      throw new TypeError('Pencarian jenis ini belum didukung untuk platform yang dipilih.');
  }
  const all=platform==='all', onlyYouTube=platform==='youtube'&&kind==='video';
  const body=JSON.stringify({query:q,platform,mediaType:kind});
  const [primary,supplement,index,curated]=await Promise.all([
    load(onlyYouTube?'/api/search':kind==='image'?'/api/image/search':'/api/social/search',
     {...json,body:onlyYouTube?JSON.stringify({query:q}):body},signal,14000),
    all&&kind==='video'?load('/api/search',{...json,body:JSON.stringify({query:q})},signal,12000):null,
    indexRequest||indexStatus(signal),
    all&&kind!=='image'?load('/api/open-'+kind+'/search?q='+encodeURIComponent(q),{},signal,10000):null
  ]);
  signal?.throwIfAborted();
  const rows=catalogue(index.data);
  const variants=primary.data?.results;
  const main=Array.isArray(variants)?variants.slice(0,80):[];
  const more=Array.isArray(supplement?.data?.results)?supplement.data.results.slice(0,30):[];
  const found=curatedCandidates(curated?.data,kind),seen=new Set(found.map(x=>x.url));
  const warnings=[];
  Object.defineProperty(found,'warnings',{value:warnings,enumerable:false});
  const add=(item,forceYouTube)=>{
    if(found.length>=40)return;
    const u=publicHttps(item?.url||item?.sourceUrl);
    const title=cleanTitle(item?.title);
    if(!u||!title||seen.has(u.href))return;
    const actual=hostEntry(u.hostname,rows,kind);
    if(!actual||(forceYouTube&&actual!=='youtube')||(!all&&actual!==platform))return;
    seen.add(u.href);
    found.push({title,url:u.href,platform:actual});
  };
  if(kind==='image'){
    for(const item of main)add({title:item?.title,url:item?.sourceUrl},false);
  }else{
    for(const item of main)add(item,onlyYouTube);
    for(const item of more)add(item,true);
  }
  const failure=primary.status===429?'Pencarian sumber sedang dibatasi. Coba lagi nanti.':
    'Sumber pencarian belum merespons. Coba lagi atau gunakan tautan langsung.';
  if(!primary.ok){
    if(!found.length&&!supplement?.ok)throw new Error(failure);
    warnings.push(found.length?'Hasil sebagian: '+failure:failure);
  }else if(all&&supplement&&!supplement.ok&&found.length){
    warnings.push('Hasil sebagian: pencarian tambahan YouTube belum merespons.');
  }
  if(all&&curated&&!curated.ok&&found.length)warnings.push('Pencarian file terbuka belum merespons.');
  return found;
}
