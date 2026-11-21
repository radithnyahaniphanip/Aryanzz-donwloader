(()=>{"use strict";
const area=document.getElementById("toolsArea");if(!area)return;
let active=null;
function toolInfo(id){
 const card=area.querySelector('#toolGrid > .tool[data-panel="'+id+'"]');
 const panel=document.getElementById(id);
 const action=[...(panel?.querySelectorAll('button:not(.ary-tool-video-button):not([disabled])')||[])].find(b=>b.textContent?.trim().length>2);
 const input=panel?.querySelector('input:not([type="hidden"]),select,textarea');
 return {
  title:card?.querySelector("b")?.textContent?.trim()||id,
  input:input?.labels?.[0]?.textContent?.trim()||input?.getAttribute("aria-label")||input?.placeholder||"Pilih file atau isi data",
  action:action?.textContent?.trim()?.slice(0,65)||"Proses dan simpan hasil"
 };
}
function close(){
 if(!active)return;
 clearTimeout(active.timer);window.speechSynthesis?.cancel?.();
 active.video?.pause?.();active.overlay.remove();active=null;
 document.body.style.removeProperty("overflow");
}
function narrate(text){
 if(!active?.voice||!window.speechSynthesis)return;
 window.speechSynthesis.cancel();
 const line=new SpeechSynthesisUtterance(text);line.lang="id-ID";line.rate=1.06;
 window.speechSynthesis.speak(line);
}
function open(id){
 close();const info=toolInfo(id);
 const steps=[
  {text:"Buka "+info.title,sub:"Pilih fitur di Pusat Alat",voice:"Pilih "+info.title+" di Pusat Alat."},
  {text:info.input.slice(0,70),sub:"Masukkan bahan atau atur opsi",voice:"Isi bagian "+info.input.slice(0,90)+" sesuai kebutuhan."},
  {text:info.action,sub:"Jalankan dan periksa hasil",voice:"Tekan "+info.action+". Pastikan hasil sesuai, lalu simpan."}
 ];
 const overlay=document.createElement("div");overlay.className="ary-guide-overlay";overlay.role="dialog";
 overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Panduan animasi "+info.title);
 overlay.innerHTML='<section class="ary-guide-shell"><header class="ary-guide-header"><div><small>PANDUAN VISUAL · ARYANZZ</small><h2></h2></div><button type="button" class="tag" data-tutorial-close aria-label="Tutup panduan">✕</button></header>'
 +'<div class="ary-guide-screen"><video class="ary-guide-film" controls playsinline preload="metadata" hidden></video><div class="ary-guide-animation"><div class="ary-guide-phone"><div class="ary-guide-mini">ARYANZZ · PUSAT ALAT</div><div class="ary-guide-highlight"><i>●</i><strong></strong></div><p class="ary-guide-sub"></p></div></div></div>'
 +'<div class="ary-guide-progress"><i></i></div><div class="ary-guide-controls"><button class="tag" data-tutorial-prev type="button">‹ Kembali</button><button class="primary" data-tutorial-play type="button">Jeda</button><button class="tag" data-tutorial-next type="button">Lanjut ›</button><button class="tag" data-tutorial-sound type="button">🔊 Narasi</button></div>'
 +'<p class="ary-guide-note">Panduan animasi bersuara. Video Remotion diputar otomatis jika tersedia.</p></section>';
 document.body.append(overlay);document.body.style.overflow="hidden";
 const $=s=>overlay.querySelector(s);
 $(".ary-guide-header h2").textContent=info.title;
 const state={overlay,video:$("video"),voice:true,playing:true,index:0,timer:null};active=state;
 const render=()=>{
  if(active!==state)return;
  const step=steps[state.index];
  $(".ary-guide-highlight strong").textContent=step.text;
  $(".ary-guide-sub").textContent=step.sub;
  $(".ary-guide-progress i").style.width=((state.index+1)*100/3)+"%";
  $("[data-tutorial-prev]").disabled=state.index===0;
  $("[data-tutorial-next]").textContent=state.index===2?"Ulangi":"Lanjut ›";
  $("[data-tutorial-play]").textContent=state.playing?"Jeda":"Lanjutkan";
  clearTimeout(state.timer);
  if(state.playing){narrate(step.voice);state.timer=setTimeout(()=>{
   if(active!==state)return;
   if(state.index<2){state.index++;render()}else{state.playing=false;$("[data-tutorial-play]").textContent="Ulangi";}
  },5800)}
 };
 $("[data-tutorial-prev]").onclick=()=>{state.index=Math.max(0,state.index-1);state.playing=true;render()};
 $("[data-tutorial-next]").onclick=()=>{state.index=(state.index+1)%3;state.playing=true;render()};
 $("[data-tutorial-play]").onclick=()=>{state.playing=!state.playing;clearTimeout(state.timer);
  if(state.playing){if(state.index===2)state.index=0;render()}
  else{window.speechSynthesis?.cancel?.();$("[data-tutorial-play]").textContent="Lanjutkan";}};
 $("[data-tutorial-sound]").onclick=()=>{state.voice=!state.voice;
  $("[data-tutorial-sound]").textContent=state.voice?"🔊 Narasi":"🔇 Senyap";
  if(!state.voice)window.speechSynthesis?.cancel?.();else if(state.playing)narrate(steps[state.index].voice);};
 $("[data-tutorial-close]").onclick=close;
 overlay.addEventListener("click",e=>{if(e.target===overlay)close()});
 // Optional pre-rendered Remotion MP4 replaces the interactive animation.
 const url="/tutorials/"+encodeURIComponent(id)+".mp4";
 fetch(url,{method:"HEAD",cache:"force-cache"}).then(response=>{
  if(active!==state||!response.ok||!String(response.headers.get("content-type")||"").includes("video/"))return;
  clearTimeout(state.timer);window.speechSynthesis?.cancel?.();
  state.video.src=url;state.video.hidden=false;
  $(".ary-guide-animation").hidden=true;$(".ary-guide-controls").hidden=true;
  $(".ary-guide-note").textContent="Video MP4 ini dihasilkan dengan Remotion.";
  state.video.play().catch(()=>{});
 }).catch(()=>{});
 render();
}
function decorate(){
 area.querySelectorAll(":scope > .panel[id]").forEach(panel=>{
  if(panel.id==="allTools"||panel.querySelector(":scope > .ary-tool-video-button"))return;
  const button=document.createElement("button");button.type="button";
  button.className="tag ary-tool-video-button";button.textContent="▶ Tonton cara pakai";
  button.addEventListener("click",e=>{e.stopPropagation();open(panel.id)});
  panel.prepend(button);
 });
}
decorate();const observer=new MutationObserver(decorate);observer.observe(area,{childList:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active)close()});
window.ARYANZZToolVideos={open,close};
})();