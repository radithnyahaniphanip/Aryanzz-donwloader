(()=>{
"use strict";
const $=s=>document.querySelector(s), dialog=$("#attachment-dialog"), tray=$("#attachment-tray"), hint=$("#attachment-note");
if(!dialog||!tray)return;
const entries=[],maxFiles=10,maxVideos=10,mb=1024*1024;
const textOK=/\.(?:txt|md|csv|json|js|html|css|py|log)$/i;
const photoOK=/\.(?:jpe?g|png|webp)$/i;
const videoOK=/\.(?:mp4|webm|mov|m4v)$/i;
const safeName=f=>f.name.replace(/[\r\n\u0000-\u001f\u202a-\u202e]/g," ").slice(0,110)||"Lampiran";
let preparation=false;
function kindOf(f){
 if(videoOK.test(f.name)&&(!f.type||/^video\/(?:mp4|webm|quicktime|x-m4v)$/.test(f.type)))return "video";
 if(photoOK.test(f.name)&&(!f.type||/^image\/(?:jpeg|png|webp)$/.test(f.type)))return "photo";
 if(textOK.test(f.name)&&(!f.type||/^(?:text\/|application\/(?:json|javascript|octet-stream))/.test(f.type)))return "text";
 return null;
}
const iconPaths={
 camera:["M5 7h3l2-2h4l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z","M15 13.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"],
 photo:["M4 5h16v14H4z","m5 16 4-4 3 3 2-2 4 4","M16 9h.1"],
 video:["M3 6h14v12H3z","m17 10 4-3v10l-4-3Z"],
 text:["M6 3h8l4 4v14H6z","M14 3v5h4M9 12h6m-6 4h6"],
 motion:["m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3Z"]
};
function icon(kind){
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.6","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"}))svg.setAttribute(k,v);
 for(const d of iconPaths[kind]||iconPaths.text){const p=document.createElementNS(ns,"path");p.setAttribute("d",d);svg.append(p);}
 return svg;
}
for(const button of dialog.querySelectorAll("[data-attachment-kind]"))button.prepend(icon(button.dataset.attachmentKind));
const el=(tag,name)=>{const e=document.createElement(tag);if(name)e.textContent=name;return e;};
function count(){return entries.length;}
function names(){return entries.map(e=>e.name);}
const validKind=x=>x==="text"||x==="photo"||x==="video";
function snapshotSelection(){return entries.map(({kind,name,file})=>({kind,name,file}));}
function metadata(files){return files.slice(0,20).filter(x=>validKind(x?.kind)&&typeof x.name==="string").map(x=>({kind:x.kind,name:x.name.slice(0,110)}));}
const sentURLBatches=[];
function releaseSent(host){
 const i=sentURLBatches.findIndex(x=>x.host===host);if(i<0)return;
 const b=sentURLBatches.splice(i,1)[0];
 for(const v of b.host.querySelectorAll("video"))v.pause();
 for(const {url,element} of b.urls){URL.revokeObjectURL(url);element.remove();}
 for(const item of b.items)item.file=null;
 for(const button of b.buttons){button.textContent="Lampirkan lagi";button.setAttribute("aria-label","Lampirkan lagi "+button.dataset.filename);}
}
function mountSent(host,files){
 const records=metadata(files);if(!records.length)return;
 const strip=el("div");strip.className="sent-attachment-strip";strip.setAttribute("aria-label","Lampiran dalam pesan");
 const urls=[],items=[],buttons=[];
 records.forEach((entry,i)=>{
  const tile=el("article");tile.className="sent-attachment-tile";tile.dataset.kind=entry.kind;
  const item={file:files[i].file||null};items.push(item);const f=item.file;
  if(f&&entry.kind!=="text"){
   const url=URL.createObjectURL(f),element=el(entry.kind==="video"?"video":"img");
   element.src=url;
   if(entry.kind==="video"){element.controls=true;element.preload="metadata";element.playsInline=true;element.setAttribute("aria-label","Putar "+entry.name);}
   else{element.alt=entry.name;element.loading="lazy";}
   tile.append(element);urls.push({url,element});
  }
  const label=el("div");label.className="sent-attachment-label";label.append(icon(entry.kind),el("span",entry.name));tile.append(label);
  const reuse=el("button",f?"Pakai lagi":"Lampirkan lagi");
  reuse.type="button";reuse.className="sent-reuse";reuse.dataset.filename=entry.name;reuse.setAttribute("aria-label",(f?"Pakai lagi ":"Lampirkan lagi ")+entry.name);
  reuse.addEventListener("click",()=>{
   if($("#send").disabled)return;
   if(item.file){selectFiles([item.file]);if(entries.some(e=>e.file===item.file)){reuse.textContent="Ditambahkan";setTimeout(()=>{if(item.file)reuse.textContent="Pakai lagi";},1200);}}
   else {const btn=dialog.querySelector('[data-attachment-kind="'+entry.kind+'"]');if(btn)document.getElementById(btn.dataset.fileControl)?.click();}
  });
  tile.append(reuse);buttons.push(reuse);strip.append(tile);
 });
 host.append(strip);
 if(items.some(item=>item.file)){sentURLBatches.push({host,urls,items,buttons});while(sentURLBatches.length>4)releaseSent(sentURLBatches[0].host);}
}

function refreshNote(){
 const v=entries.filter(e=>e.kind==="video").length;
 const f=entries.length-v;
 hint.textContent=v?f+"/10 file · "+v+"/10 video. AI menerima cuplikan gambar video, tanpa suara.":f+"/10 file";
 hint.hidden=!entries.length;tray.hidden=!entries.length;
}
function remove(entry){
 if(preparation)return;
 const index=entries.indexOf(entry);if(index<0)return;
 entries.splice(index,1);entry.node?.remove();if(entry.url)URL.revokeObjectURL(entry.url);refreshNote();
}
function render(entry){
 const tile=el("article");tile.className="attachment-tile";tile.dataset.kind=entry.kind;
 if(entry.kind==="video"){
  const v=el("video");v.src=entry.url;v.preload="metadata";v.controls=true;v.playsInline=true;v.setAttribute("aria-label","Pratinjau "+entry.name);tile.append(v);
 }else if(entry.kind==="photo"){
  const im=el("img");im.src=entry.url;im.alt="Pratinjau "+entry.name;tile.append(im);
 }else{
  const holder=el("div");holder.className="attachment-icon";holder.setAttribute("aria-hidden","true");holder.append(icon("text"));tile.append(holder);
 }
 const bottom=el("div");bottom.className="attachment-label";bottom.prepend(icon(entry.kind));const name=el("span",entry.name);name.title=entry.name;
 const close=el("button","×");close.type="button";close.setAttribute("aria-label","Lepas "+entry.name);close.addEventListener("click",()=>remove(entry));bottom.append(name,close);tile.append(bottom);entry.node=tile;tray.append(tile);
}
function selectFiles(files){
 if(preparation)return;
 const error=$("#attachment-error"),issues=[];
 for(const f of files){
  const kind=kindOf(f);
  if(!kind){issues.push("Format "+safeName(f)+" belum didukung.");continue;}
  const lim=kind==="video"?24*mb:kind==="photo"?6*mb:3600;
  if(f.size>lim||!f.size){issues.push(safeName(f)+" melebihi batas ukuran atau kosong.");continue;}
  if(entries.some(e=>e.file.name===f.name&&e.file.size===f.size&&e.file.lastModified===f.lastModified))continue;
  if(kind==="video"&&entries.filter(e=>e.kind==="video").length>=maxVideos){issues.push("Maksimal 10 video.");continue;}
  if(kind!=="video"&&entries.filter(e=>e.kind!=="video").length>=maxFiles){issues.push("Maksimal 10 foto atau file teks.");continue;}
  const entry={file:f,name:safeName(f),kind,url:kind==="text"?null:URL.createObjectURL(f)};
  entries.push(entry);render(entry);
 }
 refreshNote();
 if(issues.length){error.textContent=[...new Set(issues)].slice(0,3).join(" ");error.hidden=false;}
 else{error.hidden=true;if(dialog.open)dialog.close();$("#prompt").focus();}
}
for(const b of dialog.querySelectorAll("[data-file-control]"))b.addEventListener("click",()=>{if(!preparation)document.getElementById(b.dataset.fileControl)?.click();});
for(const input of document.querySelectorAll("[data-shiro-file-input]"))input.addEventListener("change",e=>{const f=Array.from(e.currentTarget.files||[]);e.currentTarget.value="";selectFiles(f);});
function clear(){for(const item of [...entries])remove(item);}
function waitMedia(video,kind,ready){
 if(ready())return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const stop=()=>{clearTimeout(timer);video.removeEventListener(kind,done);video.removeEventListener("error",fail);};
  const done=()=>{stop();resolve();},fail=()=>{stop();reject(Error("Format video tidak bisa dibaca oleh browser ini."));};
  const timer=setTimeout(()=>{stop();reject(Error("Video terlalu lama dibaca. Coba versi MP4 yang lebih kecil."));},4500);
  video.addEventListener(kind,done,{once:true});video.addEventListener("error",fail,{once:true});
 });
}
function canvas(w,h){
 const c=document.createElement("canvas");c.width=w;c.height=h;
 const g=c.getContext("2d");if(!g)throw Error("Pratinjau gambar tidak bisa dibuat.");
 return [c,g];
}
function contain(g,input,x,y,w,h){
 const iw=input.videoWidth||input.naturalWidth,ih=input.videoHeight||input.naturalHeight;
 if(!iw||!ih||iw*ih>24000000)throw Error("Dimensi lampiran terlalu besar.");
 const r=Math.min(w/iw,h/ih),W=iw*r,H=ih*r;
 g.fillStyle="#f6f7fb";g.fillRect(x,y,w,h);g.drawImage(input,x+(w-W)/2,y+(h-H)/2,W,H);
}
function snapshot(input,tag,w=300,h=166){
 const [c,g]=canvas(w,h+25);contain(g,input,0,25,w,h);
 g.fillStyle="#14223a";g.fillRect(0,0,w,25);g.fillStyle="#fff";g.font="600 14px system-ui";g.textBaseline="middle";g.fillText(tag,7,12,w-14);return c;
}
async function videoFrames(entry,label,count){
 const pre=entry.node?.querySelector("video");pre?.pause();
 const v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";v.src=entry.url;
 try{
  await waitMedia(v,"loadeddata",()=>v.readyState>=2);
  if(!Number.isFinite(v.duration)||v.duration<=0||v.duration>180)throw Error("Pilih klip video maksimal 3 menit.");
  const ratios=count===3?[.11,.5,.88]:[.15,.8],frames=[],times=[];
  for(const rel of ratios){
   const at=Math.min(Math.max(.001,v.duration*.95),Math.max(.001,v.duration*rel));
   if(Math.abs(v.currentTime-at)>.004){v.currentTime=at;await waitMedia(v,"seeked",()=>!v.seeking&&v.readyState>=2);}
   const stamp=at.toFixed(1)+" dtk";times.push(stamp);frames.push(snapshot(v,label+" · "+stamp));
  }
  return {frames,times};
 }finally{v.pause();v.removeAttribute("src");v.load();}
}
function asJPEG(c){
 for(const q of [.8,.66,.51,.39]){
  const uri=c.toDataURL("image/jpeg",q);
  if(uri.startsWith("data:image/jpeg;base64,")&&uri.length<268000)return uri;
 }
 throw Error("Kumpulan gambar terlalu besar. Kurangi jumlah foto atau video lalu coba lagi.");
}
async function prepare(){
 if(!entries.length)return {};
 preparation=true;
 try{
  const snapshotList=entries.slice(), media=[],data=[],labels=[];let textBytes=0,pi=0,vi=0,ti=0;
  const videos=snapshotList.filter(e=>e.kind==="video").length;
  for(const e of snapshotList){
   if(e.kind==="text"){
    const value=await e.file.text();
    if(!value.trim()||/[\u0000-\u0008\u000e-\u001f]/.test(value))throw Error(e.name+" bukan teks yang bisa dibaca.");
    const bytes=new TextEncoder().encode(value).byteLength;
    if((textBytes+=bytes)>12000)throw Error("Gabungan file teks maksimal 12.000 byte.");
    data.push("File "+(++ti)+" — "+e.name+"\n"+value);
   }else if(e.kind==="photo"){
    const im=new Image();im.src=e.url;
    try{await im.decode();}catch{throw Error(e.name+" tidak bisa dibaca.");}
    const label="Foto "+(++pi);labels.push(label+": "+e.name);
    if(snapshotList.filter(x=>x.kind!=="text").length===1){
     const r=Math.min(1,960/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*r)),h=Math.max(1,Math.round(im.naturalHeight*r));
     media.push(snapshot(im,label,w,h));
    }else media.push(snapshot(im,label));
   }else{
    const label="Video "+(++vi);
    const out=await videoFrames(e,label,videos>5?2:3);
    labels.push(label+": "+e.name+" — cuplikan pada "+out.times.join(", ")+"; tanpa audio atau isi di antara cuplikan.");
    media.push(...out.frames);
   }
  }
  let image;
  if(media.length===1)image=asJPEG(media[0]);
  else if(media.length){
   const cols=Math.min(3,media.length),tileW=300,tileH=191,[page,g]=canvas(cols*tileW,Math.ceil(media.length/cols)*tileH);
   g.fillStyle="#e5eaf5";g.fillRect(0,0,page.width,page.height);
   media.forEach((v,i)=>g.drawImage(v,i%cols*tileW,Math.floor(i/cols)*tileH,tileW,tileH));
   image=asJPEG(page);
  }
  const attachment=[labels.length?"Daftar visual:\n"+labels.join("\n"):"",...data].filter(Boolean).join("\n\n");
  return {attachment:attachment||undefined,image,hasVideo:vi>0};
 }finally{preparation=false;}
}
window.ShiroAttachments={count,names,prepare,clear,snapshot:snapshotSelection,metadata,mountSent,releaseSent};
})();
