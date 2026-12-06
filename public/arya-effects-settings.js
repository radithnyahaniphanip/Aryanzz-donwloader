/* ARYANZZ Mythos & Legends — unified visual effects and safe PWA cache cleanup */
(()=>{
  "use strict";
  const KEY="aryanzz:visual-effects:v1",MOTION_KEY="aryanzz.motion.enabled.v3",BUILD_PREFIX="aryanzz-build-";
  const $=id=>document.getElementById(id);
  let reduced=false;
  function preferredReducedMotion(){try{return !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches}catch{return false}}
  function readPreference(){
    try{
      const saved=localStorage.getItem(KEY);
      if(saved==="reduced")return true;
      if(saved==="full")return false;
      const legacy=localStorage.getItem(MOTION_KEY);
      if(legacy==="0")return true;
      if(legacy==="1")return false;
    }catch{}
    return preferredReducedMotion();
  }
  function persistPreference(){
    try{
      localStorage.setItem(KEY,reduced?"reduced":"full");
      localStorage.setItem(MOTION_KEY,reduced?"0":"1");
    }catch{}
  }
  function applyPreference(emit=true){
    const mode=reduced?"reduced":"full",active=!reduced;
    const root=document.documentElement,body=document.body;
    root.dataset.aryaEffects=mode;
    root.dataset.aryHomeMotion=active?"on":"off";
    if(body){
      body.dataset.aryaEffects=mode;
      body.dataset.motion=active?"on":"off";
      body.classList.toggle("ary-motion-enabled",active);
      body.classList.toggle("ary-reduced-motion",!active);
    }
    const toggle=$("aryaEffectsToggle");
    if(toggle){
      toggle.setAttribute("aria-pressed",String(reduced));
      toggle.textContent=reduced?"Mode ringan aktif":"Efek penuh aktif";
      toggle.title=reduced?"Aktifkan kembali animasi, transisi, glow, dan efek visual":"Kurangi animasi, blur, glow, dan bayangan berat";
    }
    if(emit)window.dispatchEvent(new CustomEvent("arya:effects-change",{detail:{mode,source:"effects-settings"}}));
  }
  function setStatus(message,error=false){const status=$("aryaEffectsStatus");if(!status)return;status.textContent=message;status.dataset.error=error?"true":"false"}
  function describeMode(){return reduced?"Mode ringan aktif: animasi dekoratif, blur, glow, dan transisi berat dikurangi. Navigasi dan fungsi alat tetap berjalan.":"Efek penuh aktif: animasi kartu, transisi tombol, efek tekan, glow pointer, glassmorphism, dan tekstur visual diaktifkan."}
  function make(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node}
  function installControls(){
    const host=$("allTools");if(!host||$("aryaEffectsControl"))return;
    const heading=host.querySelector(".v674-tools-head");if(!heading)return;
    const panel=make("section","arya-effects-control");panel.id="aryaEffectsControl";panel.setAttribute("aria-label","Pengaturan efek visual dan cache website");
    const copy=make("div","arya-effects-copy");
    copy.append(make("span","arya-effects-eyebrow","MYTHOS / LEGENDS"),make("strong","","Efek visual & performa"),make("small","","Efek penuh mengaktifkan animasi antarmuka. Mode ringan mengurangi gerakan dan blur untuk perangkat dengan memori terbatas. Cache PWA lama dapat dibersihkan tanpa menghapus data akun."));
    const actions=make("div","arya-effects-actions");
    const toggle=make("button","","Efek penuh aktif");toggle.id="aryaEffectsToggle";toggle.type="button";
    toggle.addEventListener("click",()=>{
      reduced=!reduced;persistPreference();applyPreference();
      setStatus(describeMode());
    });
    const clear=make("button","","Clear cache lama");clear.id="aryaClearCache";clear.type="button";clear.addEventListener("click",()=>{void clearOldSiteCaches(clear)});
    actions.append(toggle,clear);
    const status=make("p","arya-effects-status",describeMode());status.id="aryaEffectsStatus";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    panel.append(copy,actions,status);heading.after(panel);applyPreference();
  }
  async function clearOldSiteCaches(button){
    if(!("caches" in window)){setStatus("Browser ini tidak menyediakan Cache Storage. Cache tidak diubah.",true);return}
    const previous=button.textContent;button.disabled=true;button.textContent="Membersihkan…";
    try{
      const build=document.querySelector('meta[name="aryanzz-build-id"]')?.content||"";
      if(!build||build.includes("__"))throw new Error("Versi build aktif belum dapat dipastikan. Tidak ada cache yang dihapus.");
      const activeCache=BUILD_PREFIX+build,keys=await caches.keys();
      if(!keys.includes(activeCache))throw new Error("Cache versi aktif tidak ditemukan. Tidak ada cache yang dihapus.");
      const stale=keys.filter(name=>name.startsWith(BUILD_PREFIX)&&name!==activeCache);
      const results=await Promise.all(stale.map(name=>caches.delete(name))),removed=results.filter(Boolean).length;
      setStatus(removed?removed+" cache PWA versi lama dibersihkan. Cache aktif dipertahankan; akun, Credits, riwayat, antrean unduhan, dan Pustaka tidak dihapus.":"Tidak ada cache PWA versi lama. Cache aktif dan seluruh data pengguna tetap aman.");
    }catch(error){setStatus(String(error?.message||"Cache tidak dapat dibersihkan."),true)}
    finally{button.disabled=false;button.textContent=previous}
  }
  function init(){
    reduced=readPreference();applyPreference();installControls();
    if(!$("aryaEffectsControl")){
      const observer=new MutationObserver(()=>{
        if($("allTools")?.querySelector(".v674-tools-head")){
          installControls();if($("aryaEffectsControl"))observer.disconnect();
        }
      });
      observer.observe(document.documentElement,{childList:true,subtree:true});
    }
  }
  window.addEventListener("arya:effects-change",event=>{
    if(event.detail?.source==="effects-settings")return;
    reduced=event.detail?.mode!=="full";applyPreference(false);
    if($("aryaEffectsStatus"))setStatus(describeMode());
  });
  window.addEventListener("storage",event=>{
    if(event.key===KEY||event.key===MOTION_KEY){reduced=readPreference();applyPreference(false)}
  });
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();