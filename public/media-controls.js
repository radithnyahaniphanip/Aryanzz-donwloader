(function mediaControls(){
  const el=id=>document.getElementById(id);
  if(!el("url")||!el("titleSearch")||el("aryFiles"))return;
  function add(parent,tag,label){
    const node=document.createElement(tag);
    node.textContent=label;
    node.style.cssText="display:block;overflow-wrap:anywhere;margin:8px 0;max-width:100%;text-align:left";
    if(tag==="button"||tag==="a"){
      node.className="tag";node.style.padding="12px";node.style.cursor="pointer";
      if(tag==="button")node.type="button";
    }
    parent.append(node);return node;
  }
  const panel=add(el("titleModePanel"),"section","");
  panel.id="aryFiles";panel.setAttribute("aria-live","polite");
  el("titleSearchHelp").before(panel);
  const links=add(el("linkModePanel"),"section","");
  links.setAttribute("aria-live","polite");
  let current;
  function reset(){current?.abort();panel.replaceChildren();links.replaceChildren()}
  function start(){reset();current=new AbortController();return current.signal}
  async function list(p,signal){
    const r=await fetch("/api/media-index?"+new URLSearchParams(p),{signal:AbortSignal.any([signal,AbortSignal.timeout(11000)])});
    if(!r.ok)throw Error();
    return r.json();
  }
  async function check(parent,item,signal){
    const msg=add(parent,"small","Memeriksa file…");
    try{
      const path="/api/direct-file?url="+encodeURIComponent(item.url);
      const r=await fetch(path,{headers:{Range:"bytes=0-1023"},signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),cache:"no-store"});
      if(!r.ok||!r.body||/^(text\/|application\/(json|xml))/i.test(r.headers.get("content-type")||"")){
        await r.body?.cancel();throw Error();
      }
      const reader=r.body.getReader(),buf=new Uint8Array(1024);
      let n=0;
      try{while(n<buf.length){const {done,value}=await reader.read();if(done)break;const chunk=value.subarray(0,1024-n);buf.set(chunk,n);n+=chunk.length}}
      finally{reader.cancel().catch(()=>{})}
      const mp3=/\.mp3$/i.test(new URL(item.url).pathname);
      const ascii=String.fromCharCode(...buf.slice(0,12));
      if(n<12||!(mp3?ascii.startsWith("ID3")||(buf[0]===255&&(buf[1]&230)===226):ascii.slice(4,8)==="ftyp"))throw Error();
      const total=Number(r.headers.get("content-range")?.split("/")[1]||(r.status===200?r.headers.get("content-length"):0));
      if(item.size&&total&&total!==item.size)throw Error();
      signal.throwIfAborted();
      msg.textContent=item.title;
      const a=add(parent,"a","↓ Unduh "+(mp3?"MP3":"MP4")+(total?" · "+(total/1048576).toFixed(2)+" MB":""));
      a.href=path;a.download=item.title;a.rel="noreferrer";
    }catch{if(!signal.aborted)msg.textContent="File tidak dapat diverifikasi. Coba sumber lain."}
  }
  async function files(parent,id,kind,signal,provider="archive"){
    const box=add(parent,"div","Mencari file…");
    try{
      const items=await list({id,kind,provider},signal);
      box.textContent=items.length?"":"Tidak ada "+(kind==="audio"?"MP3":"MP4")+" publik hingga 100 MB.";
      for(const item of items){
        const row=add(box,"div","");
        const button=add(row,"button","Periksa · "+item.title);
        button.onclick=()=>{button.remove();check(row,item,signal)};
      }
    }catch{box.textContent="Daftar file belum tersedia."}
  }
  async function search(){
    const signal=start(),q=el("titleSearch").value.trim(),kind=el("titleSearchType").value;
    if(q.length<2||kind==="image"||/^https?:/i.test(q)||!document.querySelector('#platformPicker [data-platform="all"][aria-pressed="true"]'))return;
    const known=kind==="audio"?Array.from({length:16},(_,i)=>({title:"SoundHelix Song "+(i+1),url:"https://www.soundhelix.com/examples/mp3/SoundHelix-Song-"+(i+1)+".mp3"})):
      ["480p","720p","1080p"].map(res=>({title:"Sintel Trailer · "+res,url:"https://download.blender.org/durian/trailer/sintel_trailer-"+res+".mp4"}));
    const matches=known.filter(x=>q.toLowerCase().split(/\s+/).every(word=>x.title.toLowerCase().includes(word)));
    if(matches.length){
      const block=add(panel,"div",kind==="audio"?"SoundHelix · MP3":"Blender Foundation · CC BY 3.0 · MP4");
      for(const item of matches){
        const row=add(block,"div","");
        const btn=add(row,"button","Periksa · "+item.title);
        btn.onclick=()=>{btn.remove();check(row,item,signal)};
      }
    }
    for(const provider of ["nasa","archive"])void lookup(provider);
    async function lookup(provider){
    const label=provider==="nasa"?"NASA":"Internet Archive";
    const box=add(panel,"div","Mencari di "+label+"…");
    try{
      const hits=await list({q,kind,provider},signal);
      if(!hits.length){box.remove();return}
      box.textContent=label+" · "+(kind==="audio"?"MP3":"MP4")+" hingga 100 MB";
      for(const hit of hits){
        const row=add(box,"div","");
        const button=add(row,"button",hit.title+" ›");
        button.onclick=()=>{button.replaceWith(document.createTextNode(hit.title));files(row,hit.id,kind,signal,provider)};
      }
    }catch{box.remove()}
    }
  }
  function pasted(event){
    const signal=start(),field=el("url");
    const raw=field.value.match(/https?:\/\/[^\s<>"“”]+/i)?.[0];
    if(!raw)return;
    let u;try{u=new URL(raw)}catch{return}
    if(u.username||u.password)return;
    if(raw!==field.value.trim())field.value=u.href;
    if(u.hostname==="archive.org"&&/^\/details\/[\w.-]+\/?$/.test(u.pathname)){
      event.preventDefault();event.stopImmediatePropagation();el("downloadResult")?.replaceChildren();
      for(const kind of ["audio","video"])files(links,u.pathname.split("/")[2],kind,signal);
    }
  }
  for(const [input,button,run] of [["url","analyze",pasted],["titleSearch","titleSearchBtn",search]]){
    el(input).addEventListener("input",reset);
    document.addEventListener("click",e=>{if(el(button)?.contains(e.target))run(e)},true);
    document.addEventListener("keydown",e=>{if(e.target===el(input)&&e.key==="Enter"&&!e.isComposing)run(e)},true);
  }
  el("titleSearchType").addEventListener("change",reset);
  el("platformPicker").addEventListener("click",reset,true);
})();
