(()=>{"use strict";
// Google Auto ads: only use the actual publisher integration after a verified
// server-side membership check. A demo card is never an advertisement.
const HOURS=3,COOLDOWN=HOURS*60*60*1000,MINUTE=60*1000,KEY="aryanzz.site.ads.v1";
// Gaps between eligible ad-script loads on separate user-initiated page visits.
// A user browsing the same open page will never auto-refresh an AdSense ad.
// First eligible page view is immediate. After successful loads, the next
// visit must be >=2m, >=4m, >=7m, ... apart, capped at 3 hours.
const INTERVALS_MINUTES=Object.freeze([2,4,7,12,20,30,45,60,90,120,180]);
let injected=false,busy=false;
const now=()=>Date.now();
const state=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||"{}");return v&&typeof v==="object"?v:{}}catch{return {}}};
const save=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
function nextIntervalMs(record){
 const previousLoads=Math.max(1,Math.floor(Number(record.successfulLoads)||1));
 const index=Math.min(previousLoads-1,INTERVALS_MINUTES.length-1);
 return INTERVALS_MINUTES[index]*MINUTE;
}
function shouldSuppress(){
 const s=state(),t=now();
 const previous=Number(s.lastLoadedAt)||0;
 return Number(s.dismissUntil)>t||(previous>0&&previous+nextIntervalMs(s)>t);
}
function dismiss(){
 const s=state();
 s.dismissUntil=now()+COOLDOWN;
 save(s);
 // A fresh page never loads ad network scripts while the preference is active.
 // Reload is a user-triggered navigation, not CSS hiding an already filled ad.
 location.reload();
}
window.ARYANZZSiteAds=Object.freeze({dismiss,check:()=>void load()});
function showDismissControl(){
 if(document.getElementById("aryAdsDismissControl"))return;
 const aside=document.createElement("aside");
 aside.id="aryAdsDismissControl";aside.className="ary-ads-dismiss";
 aside.setAttribute("aria-label","Pengaturan iklan");
 const label=document.createElement("span");label.textContent="Iklan";
 const close=document.createElement("button");close.type="button";
 close.textContent="Jangan tampilkan ini";
 close.setAttribute("aria-label","Jangan tampilkan iklan lagi selama 3 jam");
 close.addEventListener("click",dismiss);
 aside.append(label,close);
 document.body.append(aside);
}
async function json(path){
 const response=await fetch(path,{credentials:"same-origin",cache:"no-store",
  headers:{accept:"application/json"},signal:AbortSignal.timeout(8500)});
 if(!response.ok)throw new Error("HTTP "+response.status);
 return response.json();
}
async function load(){
 if(injected||busy||shouldSuppress())return;
 busy=true;
 try{
  if(window.aryanzzGuestReady&&typeof window.aryanzzGuestReady.then==="function")
   await Promise.race([window.aryanzzGuestReady,new Promise(resolve=>setTimeout(resolve,6000))]);
  const [config,entitlement]=await Promise.all([
   json("/api/ads/config"),json("/api/membership/ads-entitlement")
  ]);
  if(!config?.enabled||entitlement?.ok!==true||entitlement.adFreeForever===true)return;
  const publisher=String(config.publisherId||"");
  if(!/^ca-pub-[0-9]{16}$/.test(publisher))return;
  if(shouldSuppress())return;
  injected=true;
  const script=document.createElement("script");
  script.async=true;script.crossOrigin="anonymous";
  script.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(publisher);
  script.addEventListener("load",()=>{
   const s=state();
   // Successful script loads are the only events that advance the schedule;
   // attempts rejected by AdSense, network errors, or absent publisher IDs
   // must not advance or manufacture ad impressions.
   const previous=Number(s.lastLoadedAt)>0;
   const completed=previous?Math.max(1,Math.floor(Number(s.successfulLoads)||1)):0;
   s.successfulLoads=Math.min(INTERVALS_MINUTES.length,completed+1);
   s.lastLoadedAt=now();
   save(s);
   showDismissControl();
  },{once:true});
  script.addEventListener("error",()=>{injected=false},{once:true});
  document.head.append(script);
 }catch{
  // No ad on uncertain account status or unavailable ad provider configuration.
 }finally{busy=false}
}
window.addEventListener("aryanzz:ads-entitlement-changed",event=>{
 if(event.detail?.adFreeForever===true&&injected){location.reload();return}
 if(!injected)void load();
});
window.addEventListener("aryanzz:guest-ready",()=>{void load()});
if(document.readyState==="loading")
 document.addEventListener("DOMContentLoaded",()=>{void load()},{once:true});
else void load();
})();