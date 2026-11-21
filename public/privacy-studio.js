/* ARYANZZ V2 privacy controls — never clears sessions or Membership without consent. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const panel=$("privacy");
if(!panel)return;
const THEME_KEY="aryanzz.privacy.theme.v1";
const NOTICE_KEY="aryanzz.privacy.notifications.v1";
const defaults={update:true,download:true,security:true,membership:true};
const cleanChoice=x=>["dark","light","system"].includes(x)?x:"system";
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}};
let choice=cleanChoice(read(THEME_KEY,"system"));
let notices={...defaults,...read(NOTICE_KEY,{})};
const media=window.matchMedia?.("(prefers-color-scheme: dark)");
const themeButtons=[...panel.querySelectorAll("[data-privacy-theme]")];
function setColorMode(mode){
 const resolved=mode==="system"?(media?.matches?"dark":"light"):mode;
 document.documentElement.dataset.aryColorMode=resolved;
 document.body.dataset.aryColorMode=resolved;
 document.body.classList.toggle("ary-light-mode",resolved==="light");
 document.documentElement.style.colorScheme=resolved;
 for(const button of themeButtons){
  const active=button.dataset.privacyTheme===mode;
  button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
 }
 window.dispatchEvent(new CustomEvent("aryanzz:privacy-theme-change",{detail:{choice:mode,resolved}}));
}
function saveNotices(){
 try{localStorage.setItem(NOTICE_KEY,JSON.stringify(notices))}catch{}
 window.dispatchEvent(new CustomEvent("aryanzz:privacy-change",{detail:{notifications:{...notices}}}));
}
function paintNotices(){
 for(const input of panel.querySelectorAll("[data-privacy-notification]")){
  input.checked=notices[input.dataset.privacyNotification]!==false;
 }
}
themeButtons.forEach(button=>button.addEventListener("click",()=>{
 choice=cleanChoice(button.dataset.privacyTheme);
 try{localStorage.setItem(THEME_KEY,JSON.stringify(choice))}catch{}
 setColorMode(choice);
}));
media?.addEventListener?.("change",()=>{if(choice==="system")setColorMode(choice)});
panel.querySelectorAll("[data-privacy-notification]").forEach(input=>{
 input.addEventListener("change",()=>{notices[input.dataset.privacyNotification]=input.checked;saveNotices()});
});
function notifStatus(message){
 if($("aryPrivacyNotificationStatus"))$("aryPrivacyNotificationStatus").textContent=message;
}
function updatePermission(){
 if(!("Notification" in window))return notifStatus("Browser ini tidak mendukung notifikasi perangkat. Notifikasi dalam website tetap tersedia.");
 const value=Notification.permission;
 notifStatus(value==="granted"?"Izin notifikasi perangkat aktif (hanya saat browser mendukung).":
  value==="denied"?"Izin ditolak oleh browser. Ubah melalui pengaturan situs di browser.":"Izin belum diberikan. Notifikasi dalam website tetap tersedia.");
}
$("aryPrivacyAllowNotifications")?.addEventListener("click",async()=>{
 if(!("Notification" in window))return updatePermission();
 try{await Notification.requestPermission()}catch{}
 updatePermission();
});
$("aryPrivacyOpenNotifications")?.addEventListener("click",()=>{
 const bell=$("aryNotifBell"),drawer=$("aryNotifications");
 if(bell&&drawer){if(drawer.hidden)bell.click();drawer.scrollIntoView?.({behavior:"smooth",block:"nearest"})}
 else notifStatus("Pusat notifikasi belum tersedia di halaman ini.");
});
const storageStatus=message=>{const e=$("aryPrivacyStorageStatus");if(e)e.textContent=message};
const fmt=bytes=>Number.isFinite(bytes)?(bytes<1048576?(bytes/1024).toFixed(0)+" KB":(bytes/1048576).toFixed(2)+" MB"):"tidak diketahui";
async function measureCache(){
 try{
  const keys=typeof caches!=="undefined"?await caches.keys():[];
  const files=keys.filter(k=>k.startsWith("aryanzz-build-"));
  const estimate=await navigator.storage?.estimate?.();
  storageStatus("Cache build ARYANZZ: "+files.length+" versi · Perkiraan seluruh penyimpanan website: "+(estimate?.usage?fmt(estimate.usage):"tidak tersedia")+".");
 }catch{storageStatus("Browser tidak mengizinkan pembacaan ukuran cache saat ini.")}
}
$("aryPrivacyMeasureCache")?.addEventListener("click",measureCache);
$("aryPrivacyClearCache")?.addEventListener("click",async()=>{
 if(!window.confirm("Hapus cache aset offline ARYANZZ di perangkat ini? Akun, membership, riwayat, dan berkas pribadi tidak akan dihapus."))return;
 try{
  const keys=await caches.keys();
  const ours=keys.filter(k=>k.startsWith("aryanzz-build-"));
  await Promise.all(ours.map(k=>caches.delete(k)));
  storageStatus(ours.length+" cache build offline telah dihapus. Versi aktif akan diunduh ulang saat aplikasi diperbarui.");
  // Do not delete all caches or unregister the service worker: that would
  // remove other applications' data and break current PWA sessions.
 }catch(error){storageStatus("Cache gagal dibersihkan: "+String(error?.message||error).slice(0,100))}
});
$("aryPrivacyClearTranslations")?.addEventListener("click",()=>{
 if(!window.confirm("Hapus terjemahan yang tersimpan pada perangkat ini? Pilihan bahasa dan akun tetap ada."))return;
 try{
  const keys=Object.keys(localStorage).filter(k=>k.startsWith("aryanzz.ui.translation-cache."));
  keys.forEach(k=>localStorage.removeItem(k));
  storageStatus(keys.length+" cache terjemahan lokal dihapus. Muat ulang untuk membangun cache yang baru.");
 }catch{storageStatus("Browser menolak penghapusan cache terjemahan.")}
});
$("aryPrivacyClearNotifications")?.addEventListener("click",()=>{
 if(!window.confirm("Hapus riwayat notifikasi ARYANZZ pada perangkat ini?"))return;
 try{
  localStorage.removeItem("aryanzz-notifications-v1");
  localStorage.setItem("aryanzz.notifications.cleared.v1","1");
  window.dispatchEvent(new Event("aryanzz:notifications-cleared"));
  storageStatus("Riwayat notifikasi ARYANZZ telah dibersihkan.");
 }catch{storageStatus("Riwayat notifikasi tidak dapat dibersihkan.")}
});
$("aryPrivacyReset")?.addEventListener("click",()=>{
 if(!window.confirm("Kembalikan tema dan pilihan notifikasi ke pengaturan bawaan? Data akun tetap ada."))return;
 choice="system";notices={...defaults};
 try{localStorage.removeItem(THEME_KEY);localStorage.removeItem(NOTICE_KEY)}catch{}
 setColorMode(choice);paintNotices();saveNotices();
 storageStatus("Preferensi tampilan dan notifikasi telah disetel ulang.");
});
window.ARYANZZPrivacy=Object.freeze({
 notificationEnabled:type=>notices[type]!==false,
 theme:()=>choice,
 resolvedTheme:()=>document.body.classList.contains("ary-light-mode")?"light":"dark"
});
setColorMode(choice);paintNotices();updatePermission();void measureCache();
})();