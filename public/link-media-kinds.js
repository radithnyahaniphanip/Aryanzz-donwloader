/* ARYANZZ — automatic link media identification (presentation only).
 * Routes and provider evidence are not proof of a downloadable media file.
 * No manual media-kind buttons: the actual post type is checked by the
 * existing public extraction/verification pipelines.
 */
(function(root){
 "use strict";
 const MODES=Object.freeze([
  {id:"auto",label:"Otomatis",video:false,photo:false,live:false},
  {id:"video",label:"Video",video:true,photo:false,live:false},
  {id:"video-live",label:"Video LIVE",video:true,photo:false,live:true},
  {id:"video-photo",label:"Video + Foto",video:true,photo:true,live:false},
  {id:"video-live-photo",label:"Video LIVE + Foto",video:true,photo:true,live:true},
  {id:"video-slide",label:"Video Slide",video:true,photo:false,live:false},
  {id:"photo-mode",label:"Photo Mode",video:false,photo:true,live:false},
  {id:"photo-slide",label:"Photo Slide",video:false,photo:true,live:false},
  {id:"photo",label:"Foto",video:false,photo:true,live:false},
  {id:"photo-live",label:"Photo LIVE",video:false,photo:true,live:true},
  {id:"live-replay",label:"Arsip LIVE",video:true,photo:false,live:false,replay:true},
  {id:"audio",label:"Audio / MP3",video:false,photo:false,live:false,audio:true}
 ]);
 const byId=new Map(MODES.map(x=>[x.id,x]));
 const mode=id=>byId.get(String(id||""))||byId.get("auto");
 const selected=()=> "auto";
 const choose=()=>mode("auto");
 const count=v=>Math.max(0,Math.min(100,Number(v)||0));
 // These are routing hints only. They never create formats or download buttons.
 function routeHint(raw){
  let u;
  try{u=new URL(raw);}catch{return "";}
  if(u.protocol!=="https:"||u.username||u.password)return "";
  const h=u.hostname.toLowerCase(),p=u.pathname;
  if(/^(?:(?:www|m)\.)?tiktok\.com$/.test(h)){
   if(/^\/@[^/]+\/photo\/\d{8,}\/?$/.test(p))return "photo-mode";
   if(/^\/@[^/]+\/video\/\d{8,}\/?$/.test(p))return "video";
   if(/^\/@[^/]+\/live\/?$/.test(p))return "live-route";
  }
  if(/^(?:(?:www|m|music)\.)?youtube\.com$/.test(h)){
   if(/^\/(?:shorts|live)\/[\w-]{11}\/?$/.test(p))return "video";
   if(/^\/post\/[\w-]+\/?$/.test(p))return "post";
  }
  if(/^(?:www\.)?instagram\.com$/.test(h)&&/^\/reels?\/[\w-]+\/?$/.test(p))return "video";
  return "";
 }
 function classify(evidence={}){
  const info=evidence.info||{};
  const formats=Array.isArray(info.formats)?info.formats:[];
  // Live player metadata identifies a video broadcast without authorizing a download.
  const officialLiveVideo=info.isLive===true&&
   /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}(?:[?#]|$)/.test(String(info.liveEmbedUrl||""));
  const verifiedVideo=officialLiveVideo||evidence.video===true||formats.some(f=>
   (f?.mode==="video"||f?.type==="video")&&
   (f?.downloadUrl||f?.previewUrl||f?.verified===true))||
   (info.type==="video"&&typeof info.embedUrl==="string"&&info.embedUrl.startsWith("https://"));
  const verifiedAudio=evidence.audio===true||formats.some(f=>
   (f?.mode==="audio"||f?.type==="audio")&&(f?.downloadUrl||f?.previewUrl||f?.verified===true))||
   (info.type==="audio"&&typeof info.embedUrl==="string"&&info.embedUrl.startsWith("https://"));
  const photos=count(evidence.photos);
  const distinctSlides=Array.isArray(info.slides)?info.slides.filter(item=>
   ["video","video/mp4","video/webm"].includes(String(item?.type||item?.mode||"").toLowerCase())).length:0;
  const videoCount=count(evidence.videoCount||info.videoCount||info.clipCount||distinctSlides);
  const live=evidence.live===true||info.isLive===true;
  const replay=evidence.replay===true||info.isLiveArchive===true;
  const upcoming=info.isUpcoming===true;
  const carousel=info.isCarousel===true||info.contentKind==="photo-carousel"||photos>=2;
  const photoMode=evidence.photoMode===true||info.isPhotoMode===true||info.contentKind==="photo-mode";
  const videoSlide=(info.contentKind==="video-carousel"||info.contentKind==="video-slide"||info.isVideoSlideshow===true)&&videoCount>1;
  const hasVideo=Boolean(verifiedVideo);
  // A video URL can be identified before its actual MP4/audio file is
  // available; never count merely recognizing the URL as verified media.
  const recognizedVideo=evidence.recognizedVideo===true||
   (evidence.route==="video"&&verifiedAudio);
  const recognizedPhoto=evidence.route==="photo-mode"&&verifiedAudio;
  const hasPhoto=photos>0;
  let id="unknown",label="Belum teridentifikasi";
  if(live&&hasVideo&&hasPhoto){id="video-live-photo";label="Video LIVE + Foto";}
  else if(live&&hasPhoto){id="photo-live";label="Photo LIVE";}
  else if(live&&hasVideo){id="video-live";label="Video LIVE";}
  else if(live){id="live";label="LIVE";}
  else if(upcoming){id="upcoming-live";label="LIVE terjadwal";}
  else if(replay){id="live-replay";label="Arsip LIVE";}
  else if(videoSlide){id="video-slide";label="Video Slide";}
  else if(hasVideo&&hasPhoto){id="video-photo";label="Video + Foto";}
  else if(hasPhoto&&photoMode){id="photo-mode";label="Photo Mode";}
  else if(hasPhoto&&carousel){id="photo-slide";label="Photo Slide";}
  else if(hasPhoto){id="photo";label="Foto";}
  else if(hasVideo){id="video";label="Video";}
  else if(recognizedVideo){id="video-source";label=evidence.recognizedVideo===true?"Video YouTube dikenali":"Tautan video dikenali";}
  else if(recognizedPhoto){id="photo-source";label="Tautan Photo Mode dikenali";}
  else if(verifiedAudio){id="audio";label="Audio / MP3";}
  const hint=id==="unknown"?evidence.route:"";
  const hintLabel={video:"Tautan video","photo-mode":"Tautan Photo Mode","live-route":"Tautan LIVE","post":"Tautan postingan"}[hint]||"";
  const known=id!=="unknown";
  const available=[hasVideo?"video":"",hasPhoto?photos+" foto":"",verifiedAudio?"audio":""].filter(Boolean).join(" · ");
  const detail=id==="photo-source"
   ?"Tautan Photo Mode dikenali; baru audio yang ditemukan. Foto asli belum terverifikasi."
   :recognizedVideo&&!hasVideo
   ?"Tautan video dikenali, tetapi file MP4 dan audio masih diperiksa di server. Pilihan resolusi baru muncul setelah format asli terverifikasi."
   :known
   ?label+(available?" · "+available:"")+(live?" · siaran aktif":"")+
     ". Unduhan hanya tersedia jika file asli lolos pemeriksaan."
   :hintLabel
   ?hintLabel+" dikenali, tetapi media asli belum terverifikasi. Belum ada file yang bisa ditawarkan."
   :"Jenis media belum dapat dipastikan dari sumber publik. Coba tautan postingan asli atau pemeriksaan ulang.";
  return {id,label,known,hintLabel,video:hasVideo,photos,live,replay,audio:Boolean(verifiedAudio),photoMode,detail};
 }
 function inspect(_id,evidence={}){
  const result=classify(evidence);
  return {complete:result.known,label:result.label,message:result.detail,...result};
 }
 function setStatus(title,message,state="idle"){
  if(typeof document==="undefined")return;
  const panel=document.getElementById("linkMediaKinds");
  const titleNode=document.getElementById("linkMediaKindTitle");
  const help=document.getElementById("linkMediaKindHelp");
  if(panel)panel.dataset.state=state;
  if(titleNode)titleNode.textContent=title;
  if(help)help.textContent=message;
 }
 function preview(text){
  const value=String(text||"").trim();
  if(!value){setStatus("Deteksi media otomatis","Tempel tautan dan tekan Periksa. Jenis konten akan muncul di sini.");return;}
  let hostname="";
  try{hostname=new URL(value).hostname.replace(/^www\./,"");}catch{}
  setStatus("Menunggu pemeriksaan",hostname?
   "Tautan "+hostname+" siap diperiksa. Sistem mendeteksi Video, Foto, LIVE, atau Slide dari konten asli.":
   "Tekan Periksa setelah menempel tautan yang valid.","pending");
 }
 function start(url){
  const hostname=(()=>{try{return new URL(String(url||"")).hostname.replace(/^www\./,"");}catch{return "sumber";}})();
  setStatus("Mendeteksi jenis konten…","Memeriksa data postingan "+hostname+" dan file media publik.","loading");
 }
 function report(evidence={}){
  const result=classify(evidence);
  setStatus(result.known?"Terdeteksi: "+result.label:result.hintLabel||"Jenis belum dapat dipastikan",result.detail,result.known?"success":"unknown");
  return result;
 }
 function init(){
  const input=document.getElementById("url");
  if(input){
   input.addEventListener("input",()=>preview(input.value));
   input.addEventListener("change",()=>preview(input.value));
   preview(input.value);
  }
 }
 const api=Object.freeze({MODES,mode,choose,selected,inspect,classify,routeHint,preview,start,report});
 if(root)root.ARYANZZLinkMediaKinds=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(typeof document!=="undefined"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
 }
})(typeof window!=="undefined"?window:null);
