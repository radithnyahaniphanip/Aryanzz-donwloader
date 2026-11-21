(()=>{"use strict";
const THEME_KEY="aryanzz.privacy.appearance.v1",NOTIF_KEY="aryanzz.privacy.notifications.v1";
const read=(key,fallback)=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}};
function applyTheme(choice,persist=false){
 const theme=choice==="light"?"light":"dark";
 document.documentElement.dataset.aryAppearance=theme;
 document.documentElement.style.colorScheme=theme;
 if(document.body)document.body.dataset.aryAppearance=theme;
 document.querySelectorAll("[data-ary-appearance-choice]").forEach(button=>{
  const selected=button.dataset.aryAppearanceChoice===theme;
  button.setAttribute("aria-pressed",String(selected));button.classList.toggle("active",selected);
 });
 if(persist)try{localStorage.setItem(THEME_KEY,theme)}catch{}
 window.dispatchEvent(new CustomEvent("aryanzz:appearance-change",{detail:{theme}}));
}
applyTheme(read(THEME_KEY,"dark"));
function init(){
 const nav=document.querySelector("nav.nav"),tools=document.getElementById("toolsArea");
 if(!nav||!tools)return;
 const navMember=nav.querySelector('[data-nav="membership"]');
 if(!navMember)return;
 if(document.getElementById("privacy"))return;
 const privacyButton=document.createElement("button");
 privacyButton.type="button";privacyButton.dataset.nav="privacy";
 privacyButton.innerHTML='<span class="nav-icon" aria-hidden="true">◐</span><span>Privacy</span>';
 navMember.after(privacyButton);
 const privacy=document.createElement("section");
 privacy.id="privacy";privacy.className="panel card ary-privacy-panel";
 privacy.hidden=true;privacy.inert=true;privacy.setAttribute("aria-hidden","true");
 privacy.innerHTML=`<div class="ary-privacy-heading"><span class="section-kicker">ARYANZZ · PRIVACY & APPEARANCE</span><h2>Privasi & tampilan</h2><p>Atur pengalaman ARYANZZ pada perangkat ini.</p></div>
 <section class="ary-privacy-setting"><h3>Mode tampilan</h3><p>Pilih tema gelap atau terang. Pengaturan diterapkan di seluruh halaman dan disimpan di browser ini.</p><div class="ary-privacy-options" role="group" aria-label="Tema website"><button type="button" data-ary-appearance-choice="dark" aria-pressed="true">☾ Gelap</button><button type="button" data-ary-appearance-choice="light" aria-pressed="false">☀ Terang</button></div></section>
 <section class="ary-privacy-setting"><h3>Notifikasi website</h3><label class="ary-privacy-toggle"><input type="checkbox" id="aryPrivacyNotifyEnabled"><span>Tampilkan pemberitahuan unduhan dan pembaruan</span></label><p>Pemberitahuan ini muncul di dalam website; bukan izin push dari Android.</p><button type="button" id="aryPrivacyClearNotifications" class="tag">Hapus seluruh notifikasi</button></section>
 <section class="ary-privacy-setting"><h3>Informasi penyimpanan</h3><p>Preferensi tema dan pemberitahuan disimpan secara lokal di browser. Menghapus data situs melalui pengaturan browser akan mereset preferensi tersebut.</p></section>
 <p class="ary-privacy-status" id="aryPrivacyStatus" role="status" aria-live="polite"></p>`;
 tools.append(privacy);
 const status=privacy.querySelector("#aryPrivacyStatus");
 function say(msg){status.textContent=msg}
 function syncNotify(){privacy.querySelector("#aryPrivacyNotifyEnabled").checked=read(NOTIF_KEY,"1")!=="0"}
 syncNotify();
 privacy.querySelectorAll("[data-ary-appearance-choice]").forEach(button=>button.addEventListener("click",()=>{
  applyTheme(button.dataset.aryAppearanceChoice,true);say("Tema "+(button.dataset.aryAppearanceChoice==="light"?"terang":"gelap")+" berhasil diterapkan.");
 }));
 privacy.querySelector("#aryPrivacyNotifyEnabled").addEventListener("change",event=>{
  try{localStorage.setItem(NOTIF_KEY,event.target.checked?"1":"0")}catch{}
  window.dispatchEvent(new CustomEvent("aryanzz:privacy-notifications",{detail:{enabled:event.target.checked}}));
  say(event.target.checked?"Notifikasi diaktifkan.":"Notifikasi dinonaktifkan.");
 });
 privacy.querySelector("#aryPrivacyClearNotifications").addEventListener("click",()=>{
  window.ARYANZZNotifications?.clear?.();say("Riwayat notifikasi di browser ini telah dibersihkan.");
 });
 const bell=document.createElement("button");
 bell.id="aryNotifBell";bell.type="button";bell.className="ary-notif-bell";
 bell.setAttribute("aria-expanded","false");bell.setAttribute("aria-controls","aryNotifications");
 bell.setAttribute("aria-label","Buka notifikasi");
 bell.innerHTML='<span aria-hidden="true">🔔</span><b id="aryNotifBadge" hidden>0</b>';
 const header=document.querySelector("#home .v674-top-actions")||document.querySelector("#home .v674-top");
 header?.append(bell);
 const navBell=document.createElement("button");
 navBell.type="button";navBell.className="ary-desktop-notif-trigger";
 navBell.innerHTML='<span class="nav-icon" aria-hidden="true">🔔</span><span>Notifikasi</span>';
 navBell.setAttribute("aria-label","Buka notifikasi");
 privacyButton.after(navBell);
 navBell.addEventListener("click",()=>bell.click());
 const notice=document.createElement("aside");
 notice.id="aryNotifications";notice.className="ary-notifications-panel";notice.hidden=true;
 notice.setAttribute("role","dialog");notice.setAttribute("aria-label","Pusat notifikasi");
 notice.innerHTML=`<div class="ary-notif-head"><div><small>ARYANZZ</small><h2>Pusat notifikasi</h2></div><button type="button" id="aryNotifClose" aria-label="Tutup notifikasi">✕</button></div>
 <div class="ary-notif-actions"><button type="button" id="aryNotifReadAll">Tandai semua dibaca</button><button type="button" data-notif-filter="all" class="active">Semua</button><button type="button" data-notif-filter="update">Update</button><button type="button" data-notif-filter="fix">Perbaikan</button><button type="button" data-notif-filter="download">Unduhan</button></div>
 <div id="aryNotifList" class="ary-notif-list" aria-live="polite"></div>`;
 document.body.append(notice);
 applyTheme(read(THEME_KEY,"dark"));
 window.addEventListener("storage",event=>{
  if(event.key===THEME_KEY)applyTheme(read(THEME_KEY,"dark"));
  if(event.key===NOTIF_KEY)syncNotify();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();