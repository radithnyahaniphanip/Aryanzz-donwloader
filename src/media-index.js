export async function mediaIndex(request) {
  const p=new URL(request.url).searchParams;
  const kind=p.get("kind"), id=p.get("id"), audio=kind==="audio";
  const reply=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store"}});
  if(!["audio","video"].includes(kind))return reply([],400);
  const valid=value=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,119}$/.test(value);
  const read=async url=>{
    const r=await fetch(url,{redirect:"follow",signal:AbortSignal.timeout(8500)});
    if(!r.ok)throw Error();
    return r.json();
  };
  try{
    if(p.get("provider")==="nasa"){
      if(id){
        if(!valid(id))return reply([],400);
        const data=await read("https://images-api.nasa.gov/asset/"+encodeURIComponent(id));
        const list=[];
        for(const item of data.collection.items){
          const url=new URL(item.href);
          if(url.hostname!=="images-assets.nasa.gov"||!url.pathname.toLowerCase().endsWith(audio?".mp3":".mp4"))continue;
          url.protocol="https:";
          list.push({url:url.href,title:url.pathname.split("/").pop()});
        }
        return reply(list.slice(0,8));
      }
      const q=(p.get("q")||"").trim().slice(0,100);
      if(q.length<2)return reply([],400);
      const data=await read("https://images-api.nasa.gov/search?"+new URLSearchParams({q,media_type:kind,page_size:"8"}));
      return reply(data.collection.items.map(i=>i.data[0]).filter(x=>valid(x.nasa_id)).map(x=>({id:x.nasa_id,title:x.title})));
    }
    if(id){
      if(!valid(id))return reply([],400);
      const data=await read("https://archive.org/metadata/"+id+"/files");
      const files=(data.result||[]).filter(f=>!f.private&&Number(f.size)>0&&Number(f.size)<=104857600&&
        /^[^/\\?#\x00-\x1f]{1,220}$/.test(f.name)&&f.name.toLowerCase().endsWith(audio?".mp3":".mp4"));
      return reply(files.slice(0,20).map(f=>({title:f.name,size:Number(f.size),url:"https://archive.org/download/"+id+"/"+encodeURIComponent(f.name)})));
    }
    const q=(p.get("q")||"").normalize("NFKC").replace(/[^\p{L}\p{N} ]/gu," ").trim().slice(0,100);
    if(q.length<2)return reply([],400);
    const query='title:("'+q+'") AND mediatype:'+(audio?'audio':'movies')+' AND format:('+(audio?'"VBR MP3" OR "MP3" OR "128Kbps MP3"':'"MPEG4" OR "h.264" OR "512Kb MPEG4"')+') AND NOT access-restricted-item:true';
    const params=new URLSearchParams({q:query,rows:"6",output:"json"});params.append("fl[]","identifier");params.append("fl[]","title");
    const data=await read("https://archive.org/advancedsearch.php?"+params);
    return reply(data.response.docs.filter(x=>valid(x.identifier)).map(x=>({id:x.identifier,title:String(x.title||x.identifier).slice(0,150)})));
  }catch{return reply([],502)}
}
