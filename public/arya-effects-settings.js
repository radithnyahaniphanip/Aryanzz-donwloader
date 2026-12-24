/* ARYANZZ Mythos & Legends — user-controlled visual effects and safe PWA cache cleanup */
(() => {
  "use strict";
  const KEY="aryanzz:visual-effects:v1", BUILD_PREFIX="aryanzz-build-";
  const $=id=>document.getElementById(id);
  const MOTION_KEY="aryanzz.motion.enabled.v3";
  const TOOLS_STYLE_KEY="aryanzz:tools-motion-style:v1";
  const toolsStyles={standard:"Standar",mythos:"Mythos",legends:"Legends"};
  const validToolsStyle=value=>Object.prototype.hasOwnProperty.call(toolsStyles,value)?value:"standard";
  let toolsStyle="standard";
  function readToolsStyle(){try{return validToolsStyle(localStorage.getItem(TOOLS_STYLE_KEY))}catch{return "standard"}}
  function applyToolsStyle(){
    const tools=$("allTools"),select=$("aryaToolsMotionStyle");
    if(tools)tools.dataset.aryaToolsMotion=toolsStyle;
    if(select)select.value=toolsStyle;
  }
  const media=window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let reduced=false;
  function readPreference(){try{const saved=localStorage.getItem(KEY);if(saved==="reduced")return true;if(saved==="full")return false;return localStorage.getItem(MOTION_KEY)==="0"}catch{return false}}
  function applyPreference(){
    const active=!reduced&&!media?.matches;
    const mode=active?"full":"reduced";
    document.documentElement.dataset.aryaEffects=mode;
    if(document.body){
      document.body.dataset.aryaEffects=mode;
      document.body.dataset.motion=active?"on":"off";
      document.body.classList.toggle("ary-motion-enabled",active);
      document.body.classList.toggle("ary-reduced-motion",!active);
    }
    const toggle=$("aryaEffectsToggle");
    if(toggle){toggle.setAttribute("aria-pressed",String(reduced));toggle.textContent=reduced?"Mode ringan aktif":active?"Efek penuh aktif":"Efek dibatasi pengaturan perangkat";toggle.title=reduced?"Aktifkan kembali animasi dan efek visual":"Kurangi animasi, blur, glow, dan bayangan"}
    const motionToggle=$("aryMotionToggle"),motionState=$("aryMotionState");
    if(motionToggle)motionToggle.checked=!reduced;
    if(motionState)motionState.textContent=active?"Aktif":reduced?"Nonaktif":"Dibatasi perangkat";
    window.dispatchEvent(new Event("aryanzz:visual-effects-changed"));
  }
  function changePreference(next){
    reduced=!!next;
    try{localStorage.setItem(KEY,reduced?"reduced":"full");localStorage.setItem(MOTION_KEY,reduced?"0":"1")}catch{}
    applyPreference();
    setStatus(reduced?"Mode ringan aktif: animasi, blur, dan glow dikurangi.":media?.matches?"Efek penuh dipilih, tetapi animasi tetap dibatasi pengaturan aksesibilitas perangkat.":"Efek penuh aktif di Beranda, Downloader, dan menu Alat.");
  }
  function setStatus(message,error=false){const status=$("aryaEffectsStatus");if(!status)return;status.textContent=message;status.dataset.error=error?"true":"false"}
  function make(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node}
  function installControls(){
    const host=$("allTools");if(!host||$("aryaEffectsControl"))return;
    const heading=host.querySelector(".v674-tools-head");if(!heading)return;
    const panel=make("section","arya-effects-control");panel.id="aryaEffectsControl";panel.setAttribute("aria-label","Pengaturan efek visual dan cache website");
    const copy=make("div","arya-effects-copy");
    copy.append(make("span","arya-effects-eyebrow","MYTHOS / LEGENDS"),make("strong","","Efek visual & performa"),make("small","","Pilih efek penuh atau mode ringan untuk HP dengan memori terbatas. Bersihkan cache PWA lama tanpa menghapus data akun."));
    const styleLabel=make("label","arya-effects-style","Gaya gerak Pusat Alat");
    const style=make("select","");style.id="aryaToolsMotionStyle";
    for(const [value,label] of Object.entries(toolsStyles)){
      const option=make("option","",label);option.value=value;style.append(option);
    }
    styleLabel.append(style);
    style.addEventListener("change",()=>{
      toolsStyle=validToolsStyle(style.value);
      try{localStorage.setItem(TOOLS_STYLE_KEY,toolsStyle)}catch{}
      applyToolsStyle();
      setStatus("Gaya "+toolsStyles[toolsStyle]+" dipilih. "+(reduced||media?.matches?"Gerakan tetap dibatasi pengaturan aksesibilitas atau mode ringan.":"Gerakan singkat diterapkan di Pusat Alat."));
    });
    const actions=make("div","arya-effects-actions");
    const toggle=make("button","","Efek penuh aktif");toggle.id="aryaEffectsToggle";toggle.type="button";
    toggle.addEventListener("click",()=>changePreference(!reduced));
    const clear=make("button","","Clear cache lama");clear.id="aryaClearCache";clear.type="button";clear.addEventListener("click",()=>{void clearOldSiteCaches(clear)});
    actions.append(styleLabel,toggle,clear);
    const status=make("p","arya-effects-status","Pengaturan disimpan di perangkat ini.");status.id="aryaEffectsStatus";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    panel.append(copy,actions,status);
    const details=make("details","ary-catalog-effects");details.id="aryCatalogEffects";
    details.append(make("summary","","Efek & performa"),panel);heading.after(details);applyPreference();applyToolsStyle();
  }
  async function clearOldSiteCaches(button){
    if(!("caches" in window)){setStatus("Browser ini tidak menyediakan Cache Storage. Cache tidak diubah.",true);return}
    const previous=button.textContent;button.disabled=true;button.textContent="Membersihkan…";
    try{
      const build=document.querySelector('meta[name="aryanzz-build-id"]')?.content||"";
      if(!build||build.includes("__"))throw new Error("Versi build aktif belum dapat dipastikan. Tidak ada cache yang dihapus.");
      const activeCache=BUILD_PREFIX+build,keys=await caches.keys();
      const reg=await navigator.serviceWorker?.getRegistration("/");
      const workerBuild=worker=>{try{const url=new URL(worker.scriptURL);return url.origin===location.origin&&url.pathname==="/sw.js"?url.searchParams.get("v"):null}catch{return null}};
      if(!keys.includes(activeCache)||workerBuild(reg?.active)!==build||workerBuild(navigator.serviceWorker?.controller)!==build||reg?.installing||reg?.waiting)throw new Error("Pembaruan cache masih berlangsung atau versi aktif belum cocok. Tidak ada cache yang dihapus.");
      const marker=await (await caches.open(activeCache)).match("/__aryanzz-local-release-verified-"+build);
      if(marker?.headers.get("x-aryanzz-verified-build")!==build)throw new Error("Cache versi aktif belum terverifikasi. Tidak ada cache yang dihapus.");
      const previous=marker.headers.get("x-aryanzz-previous-build");
      const stale=keys.filter(name=>/^aryanzz-build-\d+\.\d+\.\d+$/.test(name)&&name!==activeCache&&name!==BUILD_PREFIX+previous);
      const results=await Promise.all(stale.map(name=>caches.delete(name))),removed=results.filter(Boolean).length;
      setStatus(removed?removed+" cache PWA versi lama dibersihkan. Cache aktif dipertahankan; akun, Credits, riwayat, antrean unduhan, dan Pustaka tidak dihapus.":"Tidak ada cache PWA versi lama. Cache aktif dan seluruh data pengguna tetap aman.");
    }catch(error){setStatus(String(error?.message||"Cache tidak dapat dibersihkan."),true)}
    finally{button.disabled=false;button.textContent=previous}
  }
  function init(){
    reduced=readPreference();toolsStyle=readToolsStyle();applyPreference();installControls();
    document.addEventListener("change",event=>{if(event.target?.id==="aryMotionToggle")changePreference(!event.target.checked)});
    window.addEventListener("storage",event=>{if(event.key===KEY||event.key===MOTION_KEY){reduced=readPreference();applyPreference()}else if(event.key===TOOLS_STYLE_KEY){toolsStyle=readToolsStyle();applyToolsStyle()}});
    media?.addEventListener?.("change",applyPreference);
    if(!$("aryaEffectsControl")){
      const observer=new MutationObserver(()=>{if($("allTools")?.querySelector(".v674-tools-head")){installControls();if($("aryaEffectsControl"))observer.disconnect()}});
      observer.observe(document.documentElement,{childList:true,subtree:true});
    }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
