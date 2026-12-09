// Review-only adapter; no page imports this module. See docs/open-title-mp4-contract.md.
import {planOpenVideo,prepareOpenVideo} from "./open-video-conversion.mjs";

const targets=[144,180,240,360,480,720];
const kind="aryanzz.open-video-manifest.v1";
const ttlMs=60_000;

function verifyBinding(selection,manifest,origin,now=Date.now()){
 if(manifest?.kind!==kind||!Number.isSafeInteger(manifest.expiresAt)||
  manifest.expiresAt<=now||manifest.expiresAt-now>ttlMs||
  !selection?.url||selection.url!==manifest.sourceUrl||
  (selection.sourceUrl!==undefined&&selection.sourceUrl!==selection.url)||
  selection.embedOnly===true||selection.playbackOnly===true)return false;
 // planOpenVideo, called before displaying or starting, checks licensed provider,
 // canonical source, same-origin exact-id file path, media proof and resource limits.
 return typeof origin==="string";
}

export function openTitleMp4Options(selection,manifest,{origin,deviceMemory,canEncode=false,now}={}){
 if(!verifyBinding(selection,manifest,origin,now))return [];
 const heights=[...new Set([...targets,manifest.height])].filter(h=>h<=1080).sort((a,b)=>a-b);
 const allowed=[];
 for(const height of heights){
  try{
   const plan=planOpenVideo(manifest,{origin,deviceMemory,height});
   if(plan.kind==="direct"||canEncode)allowed.push({
    value:String(height),height,label:plan.kind==="direct"
     ?"MP4 "+height+"p · file asli":"MP4 "+height+"p · konversi lokal",kind:plan.kind
   });
  }catch{/* Unsupported resolution is not a selectable option. */}
 }
 return allowed;
}

export function mountOpenTitleMp4(container,{selection,manifest,origin,deviceMemory,createEngine,handoff,fetchFile}={}){
 if(!container?.ownerDocument||typeof handoff!=="function")return null;
 const chosen={...selection},asset={...manifest};
 const getOptions=()=>openTitleMp4Options(chosen,asset,{origin,deviceMemory,canEncode:typeof createEngine==="function"});
 const variants=getOptions();
 if(!variants.length)return null;
 const doc=container.ownerDocument;
 const make=(tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const root=make("section");root.className="ary-open-title-mp4";
 const label=make("label","Pilih resolusi MP4 ");
 const select=make("select");select.className="field";select.setAttribute("aria-label","Resolusi MP4");
 const blank=make("option","Pilih kualitas");blank.value="";blank.disabled=true;blank.selected=true;select.append(blank);
 for(const variant of variants){const row=make("option",variant.label);row.value=variant.value;select.append(row);}
 label.append(select);
 const status=make("p");status.setAttribute("role","status");
 const progress=make("progress");progress.hidden=true;progress.setAttribute("aria-label","Progres tahap MP4");
 const start=make("button","Unduh MP4");start.type="button";start.className="primary";start.disabled=true;
 const cancel=make("button","Batalkan");cancel.type="button";cancel.hidden=true;
 root.append(label,start,cancel,progress,status);container.append(root);

 let active=null,disposed=false;
 const clear=()=>{progress.hidden=true;progress.removeAttribute("value");};
 const show=(event)=>{
  if(disposed)return;
  progress.hidden=false;
  if(event.phase==="source"){
   if(Number.isFinite(event.received)&&Number.isFinite(event.total)&&event.total>0){
    progress.max=event.total;progress.value=event.received;
    status.textContent="Mengambil file asli · "+event.received+" / "+event.total+" byte.";
   }else{
    progress.removeAttribute("value");status.textContent="Menyiapkan file asli…";
   }
  }else if(event.phase==="encoding"&&Number.isFinite(event.percent)){
   progress.max=100;progress.value=Math.min(99,event.percent);
   status.textContent="Mengonversi video lokal · "+progress.value+"% tahap konversi.";
  }else{
   progress.removeAttribute("value");
   status.textContent=event.phase==="loading"?"Memuat mesin video lokal…":
    event.phase==="encoding"?"Mengonversi video lokal…":"Memeriksa hasil MP4…";
  }
 };
 select.addEventListener("change",()=>{
  start.disabled=!getOptions().some(variant=>variant.value===select.value);
 });
 cancel.addEventListener("click",()=>active?.abort());
 start.addEventListener("click",async()=>{
  if(disposed||active)return;
  const target=getOptions().find(variant=>variant.value===select.value);
  if(!target){
   clear();start.disabled=true;status.textContent="Izin sumber perlu diperiksa ulang. Buka kembali hasil ini.";
   return;
  }
  const ctl=new AbortController();active=ctl;
  start.disabled=true;select.disabled=true;cancel.hidden=target.kind==="direct";
  try{
   const result=await prepareOpenVideo(asset,{
    origin,height:target.height,deviceMemory,createEngine,fetchFile,signal:ctl.signal,onProgress:show
   });
   if(disposed||ctl.signal.aborted)return;
   // Expiration also applies at final handoff; do not transfer an old result.
   if(!verifyBinding(chosen,asset,origin))throw Error("Bukti sumber sudah kedaluwarsa. Buka kembali hasil ini.");
   const stem=String(chosen.title||"aryanzz-video").replace(/[^\p{L}\p{N} _-]/gu,"").trim().slice(0,70)||"aryanzz-video";
   // The existing application owns the native download side effect. No fallback URL.
   if(handoff({...result,filename:stem+"-"+target.height+"p.mp4"})!==true)
    throw Error("Chrome belum menerima berkas. Coba lagi.");
   status.textContent="File diserahkan ke Chrome. Lihat daftar Unduhan untuk progres transfer.";
  }catch(error){
   if(!disposed)status.textContent=ctl.signal.aborted?"Konversi dibatalkan.":
    String(error?.message||"MP4 belum dapat disiapkan.").slice(0,160);
  }finally{
   active=null;
   if(!disposed){clear();cancel.hidden=true;select.disabled=false;start.disabled=!getOptions().some(item=>item.value===select.value);}
  }
 });
 return {element:root,dispose(){if(disposed)return;disposed=true;active?.abort();root.remove();}};
}
