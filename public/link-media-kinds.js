/* ARYANZZ link media kinds: presentation + intent only.
 * This does not invent streams or bypass private/DRM content. All actual files
 * must still be verified by the existing video/audio/image provider pipeline. */
(function(root){
 "use strict";
 const MODES=Object.freeze([
  {id:"auto",label:"Otomatis",video:false,photo:false,live:false},
  {id:"video",label:"Video",video:true,photo:false,live:false},
  {id:"video-live",label:"Video LIVE",video:true,photo:false,live:true},
  {id:"video-photo",label:"Video + Foto",video:true,photo:true,live:false},
  {id:"video-live-photo",label:"Video LIVE + Foto",video:true,photo:true,live:true},
  {id:"photo-slide",label:"Photo Slide",video:false,photo:true,live:false,slideshow:true},
  {id:"photo",label:"Foto",video:false,photo:true,live:false},
  {id:"photo-live",label:"Photo LIVE",video:false,photo:true,live:true},
  {id:"live-replay",label:"Arsip LIVE",video:true,photo:false,live:false,replay:true},
  {id:"audio",label:"Audio / MP3",video:false,photo:false,live:false,audio:true}
 ]);
 const byId=new Map(MODES.map(entry=>[entry.id,entry]));
 let selected="auto";
 const mode=id=>byId.get(String(id||""))||byId.get("auto");
 function choose(id){
  selected=mode(id).id;
  if(typeof document==="undefined")return mode(selected);
  document.querySelectorAll("#linkMediaKinds [data-link-media-mode]").forEach(button=>{
   const active=button.dataset.linkMediaMode===selected;
   button.classList.toggle("active",active);
   button.setAttribute("aria-pressed",String(active));
  });
  const status=document.getElementById("linkMediaKindHelp");
  if(status)status.textContent=selected==="auto"
   ?"Jenis media dideteksi dari tautan. Pilihan khusus tidak menjamin sumber menyediakan semua file."
   :"Jenis dipilih: "+mode(selected).label+". Tekan Periksa; sistem akan menguji media yang benar-benar tersedia dari tautan asli.";
  return mode(selected);
 }
 function inspect(id,evidence={}){
  const kind=mode(id),video=!!evidence.video,photos=Math.max(0,Number(evidence.photos)||0),
   live=!!evidence.live,replay=!!evidence.replay,audio=!!evidence.audio;
  if(kind.id==="auto")return {complete:true,label:kind.label,message:"Jenis media diperiksa otomatis."};
  const missing=[];
  if(kind.video&&!video)missing.push("video yang dapat diverifikasi");
  if(kind.photo&&photos===0)missing.push("foto yang dapat diambil");
  if(kind.live&&!live)missing.push("status siaran LIVE");
  if(kind.replay&&!replay)missing.push("arsip LIVE");
  if(kind.audio&&!audio)missing.push("audio yang dapat diverifikasi");
  if(kind.slideshow&&photos<2)missing.push("sedikitnya dua foto untuk slideshow");
  return {complete:missing.length===0,label:kind.label,
    message:missing.length
     ?"Pilihan "+kind.label+" belum lengkap: tidak ditemukan "+missing.join(", ")+". File yang tidak tersedia tidak akan diganti dengan media lain."
     :"Jenis "+kind.label+" terdeteksi. Pilihan unduh hanya tersedia untuk file yang lolos verifikasi."};
 }
 function init(){
  const container=document.getElementById("linkMediaKinds");
  if(!container)return;
  container.querySelectorAll("[data-link-media-mode]").forEach(button=>
   button.addEventListener("click",()=>{
    choose(button.dataset.linkMediaMode);
    const result=document.getElementById("downloadResult");
    if(result){result.replaceChildren();result.hidden=true;}
   }));
  choose("auto");
 }
 const api=Object.freeze({MODES,mode,choose,selected:()=>selected,inspect});
 if(root)root.ARYANZZLinkMediaKinds=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(typeof document!=="undefined"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
 }
})(typeof window!=="undefined"?window:null);
