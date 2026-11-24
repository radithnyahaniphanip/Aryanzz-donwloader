/* ARYANZZ local video/audio attachments. Only frame samples explicitly
 * submitted by the user reach Vision. Original media remains in the browser.
 * Audio transcription and full-timeline video comprehension are not claimed.
 */
(function(root){
 "use strict";
 let active=null;
 const chip=document.getElementById("aryAiLocalMediaChip");
 const prompt=document.getElementById("aryAiPrompt");
 const typeOf=file=>{
  const name=String(file?.name||"").toLowerCase();
  if(/^video\//.test(file?.type||"")||/\.(?:mp4|webm|mov|m4v)$/i.test(name))return "video";
  if(/^audio\//.test(file?.type||"")||/\.(?:mp3|wav|m4a|aac|ogg|flac)$/i.test(name))return "audio";
  return null;
 };
 const sizeLabel=n=>(Number(n||0)/1024/1024).toFixed(1)+" MB";
 function clear(){
  if(active?.url)URL.revokeObjectURL(active.url);
  active=null;
  if(chip){chip.replaceChildren();chip.hidden=true;}
 }
 function load(file){
  const kind=typeOf(file);
  if(!kind)throw Error("File ini bukan audio/video yang didukung.");
  if(file.size<=0||file.size>300*1024*1024)
   throw Error("Audio/video harus antara 1 byte dan 300 MB untuk pratinjau lokal.");
  clear();
  active={file,kind,url:URL.createObjectURL(file)};
  if(chip){
   chip.hidden=false;chip.replaceChildren();
   const label=document.createElement("span");label.textContent=(kind==="video"?"🎬 ":"🎵 ")+file.name+" · "+sizeLabel(file.size);
   const remove=document.createElement("button");remove.type="button";remove.textContent="✕ Hapus";
   remove.addEventListener("click",clear);
   const media=document.createElement(kind==="video"?"video":"audio");
   media.controls=true;media.preload="metadata";media.playsInline=true;media.src=active.url;
   media.style.cssText="display:block;width:100%;max-height:185px;margin-top:7px";
   const details=document.createElement("details"),summary=document.createElement("summary");
   summary.textContent=kind==="video"?"Pratinjau video":"Pratinjau audio";
   details.append(summary,media);chip.append(label,remove,details);
  }
  // Keep attachments like photos: choose your own question, no prefilled prompt.
  prompt?.dispatchEvent(new Event("input",{bubbles:true}));
  return active;
 }
 const metadata=source=>new Promise((resolve,reject)=>{
  const item=document.createElement(source.kind==="video"?"video":"audio");
  item.preload="auto";item.muted=true;item.playsInline=true;item.src=source.url;
  const timeout=setTimeout(()=>{cleanup();reject(Error("Metadata media tidak terbaca pada browser ini."));},20000);
  const cleanup=()=>{clearTimeout(timeout);item.removeEventListener("loadedmetadata",success);item.removeEventListener("error",failure);};
  const success=()=>{cleanup();resolve({media:item,duration:Number(item.duration)||0,
   width:Number(item.videoWidth)||0,height:Number(item.videoHeight)||0});};
  const failure=()=>{cleanup();reject(Error("Codec atau format media tidak dapat diputar di Chrome ini."));};
  item.addEventListener("loadedmetadata",success);item.addEventListener("error",failure);
 });
 async function frames(source){
  if(source?.kind!=="video")throw Error("Pilih video untuk mengambil frame.");
  const {media,duration,width,height}=await metadata(source);
  if(!width||!height||!Number.isFinite(duration)||duration<=0||duration>21600)
   throw Error("Video belum dapat dianalisis: durasi atau dimensi sumber tidak terbaca.");
  const seconds=duration<2?[Math.min(.25,duration*.45)]:
   [duration*.12,duration*.50,duration*.85];
  const result=[],scale=Math.min(1,640/Math.max(width,height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw Error("Canvas untuk analisis frame tidak tersedia.");
  try{
   for(const second of seconds){
    await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{cleanup();reject(Error("Gagal membaca frame video pada "+Math.round(second)+" detik."));},12000);
     const cleanup=()=>{clearTimeout(timer);media.removeEventListener("seeked",done);media.removeEventListener("error",fail);};
     const done=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(Error("Tidak dapat mendekode frame video."));};
     media.addEventListener("seeked",done);media.addEventListener("error",fail);
     try{media.currentTime=Math.max(0,Math.min(duration-.01,second));}catch(error){cleanup();reject(error);}
    });
    ctx.drawImage(media,0,0,canvas.width,canvas.height);
    let image=canvas.toDataURL("image/jpeg",0.62);
    if(image.length>250000)image=canvas.toDataURL("image/jpeg",0.4);
    if(image.length>260000)throw Error("Frame terlalu besar setelah kompresi.");
    result.push({image,second:Math.round(second*10)/10});
   }
   return {frames:result,duration,width,height};
  }finally{media.pause();media.removeAttribute("src");media.load();}
 }
 function showAudio(card,source){
  const target=card.querySelector(".ary-ai-bubble")||card;
  const title=document.createElement("strong");title.textContent=source.file.name+" · "+sizeLabel(source.file.size);
  const info=document.createElement("small");
  info.textContent="Audio tersimpan di perangkat dan bisa didengarkan di bawah. Transkripsi suara dan penilaian isi lagu belum terintegrasi; tidak ada kredit AI yang dipotong.";
  const audio=document.createElement("audio");audio.src=source.url;audio.controls=true;audio.preload="metadata";audio.style.width="100%";
  const download=document.createElement("a");download.href=source.url;download.download=source.file.name;
  download.className="ary-ai-download-link";download.textContent="↓ Simpan audio asli";
  const box=document.createElement("section");box.className="ary-ai-generated-file";
  box.append(title,info,audio,download);target.append(box);
 }
 function detach(){
  if(!active)return;
  const url=active.url;active=null;
  if(chip){chip.replaceChildren();chip.hidden=true;}
  window.setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
 }
 const api=Object.freeze({load,clear,detach,current:()=>active,frames,showAudio,typeOf});
 if(root)root.ARYANZZLocalMedia=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
