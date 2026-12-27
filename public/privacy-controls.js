(()=>{"use strict";
const automatic=document.documentElement.dataset.aryUpdateMode==="automatic";
const NOTIF_KEY="aryanzz.privacy.notifications.v1",LEGACY_THEME_KEY="aryanzz.privacy.appearance.v1";
const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}};
function resetLegacyTheme(){
 // The user removed the light/dark switch; older saved light mode must not linger.
 try{localStorage.removeItem(LEGACY_THEME_KEY)}catch{}
 document.documentElement.removeAttribute("data-ary-appearance");
 document.documentElement.style.removeProperty("color-scheme");
 document.body?.removeAttribute("data-ary-appearance");
}
function build(){
 const nav=document.querySelector("nav.nav"),tools=$("toolsArea");
 const member=nav?.querySelector('[data-nav="membership"]');
 if(!member||!tools||$("privacy"))return;
 const button=document.createElement("button");
 button.type="button";button.dataset.nav="privacy";
 button.innerHTML='<span class="nav-icon" aria-hidden="true">♧</span><span>Privacy</span>';
 member.after(button);
 const privacy=document.createElement("section");
 privacy.id="privacy";privacy.className="panel card ary-privacy-panel";
 privacy.hidden=true;privacy.inert=true;privacy.setAttribute("aria-hidden","true");
 privacy.innerHTML=`<div class="ary-privacy-heading"><span class="section-kicker">ARYANZZ · KEAMANAN & PRIVASI</span><div class="ary-privacy-heading-row"><h2>Pusat keamanan</h2><button type="button" class="tag ary-privacy-notif-trigger" id="aryPrivacyOpenNotifications" data-ary-notif-trigger aria-controls="aryNotifications" aria-expanded="false"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20h4"/></svg></span> Notifikasi</button></div><p>Lihat status perlindungan website dan kendalikan data yang disimpan di perangkat ini.</p></div>
 <section class="ary-privacy-setting" aria-labelledby="arySecurityHeading"><h3 id="arySecurityHeading">🛡️ Status keamanan</h3>
 <div class="ary-privacy-metrics"><div><small>Koneksi</small><b id="aryPrivacyHttps">Memeriksa…</b></div><div><small>Perlindungan server</small><b id="aryPrivacyServer">Memeriksa…</b></div><div><small>Status akun</small><b id="aryPrivacyAccount">Memeriksa…</b></div></div>
 <p id="aryPrivacySecurityNote">Status perlindungan server dibaca dari endpoint resmi ARYANZZ dan bukan pengganti audit keamanan.</p>
 <button type="button" class="tag" id="aryPrivacyRefreshSecurity">↻ Periksa ulang</button></section>
 <section class="ary-privacy-setting"><h3>🔐 Akun dan perangkat</h3><p>Kelola akun, riwayat perangkat, dan izin lokasi melalui Profil. Izin kamera, mikrofon, serta lokasi presisi ditentukan oleh browser dan perangkat.</p><button type="button" class="tag" id="aryPrivacyOpenProfile">Buka Profil & perangkat</button></section>
 <section class="ary-privacy-setting"><h3>🗂️ Data lokal</h3><p>Riwayat unduhan dan favorit dapat tersimpan di browser. Menghapus riwayat lokal tidak menghapus berkas yang sudah diunduh, akun online, atau transaksi Membership.</p><button type="button" class="tag" id="aryPrivacyClearHistory">Hapus riwayat unduhan lokal</button></section>
 <section class="ary-privacy-setting"><h3>🔔 Privasi notifikasi</h3><label class="ary-privacy-toggle"><input type="checkbox" id="aryPrivacyNotifyEnabled"><span>${automatic?"Izinkan catatan unduhan di Pusat keamanan":"Izinkan notifikasi update, perbaikan, fitur baru, dan unduhan di website"}</span></label><p>${automatic?"Pembaruan berjalan otomatis tanpa pemberitahuan. Catatan ini dibuka secara manual.":"Notifikasi hanya tampil di dalam ARYANZZ; ini tidak mengaktifkan push browser."}</p><button type="button" class="tag" id="aryPrivacyClearNotifications">Hapus riwayat notifikasi</button></section>

 <p id="aryPrivacyStatus" class="ary-privacy-status" role="status" aria-live="polite"></p>`;
 tools.append(privacy);
 const status=$("aryPrivacyStatus");
 const tell=message=>{status.textContent=message};
 const syncNotify=()=>{const input=$("aryPrivacyNotifyEnabled");input.defaultChecked=input.checked=read(NOTIF_KEY,"1")!=="0"};
 syncNotify();
 async function checkSecurity(){
  $("aryPrivacyHttps").textContent=location.protocol==="https:"?"HTTPS aktif":"HTTPS tidak aktif";
  const logout=$("accountLogout");
  $("aryPrivacyAccount").textContent=logout&&!logout.hidden?"Akun masuk":"Pengunjung / belum masuk";
  $("aryPrivacyServer").textContent="Memeriksa…";
  try{
   const response=await fetch("/api/security/status",{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(8500)});
   const data=await response.json();
   const active=response.ok&&data?.security?.active===true;
   $("aryPrivacyServer").textContent=active?"Proteksi dilaporkan aktif":"Belum terverifikasi";
   $("aryPrivacySecurityNote").textContent=active?
    "Server melaporkan perlindungan aktif. Status ini tidak berarti website kebal dari semua ancaman.":
    "Status perlindungan server belum terverifikasi. Jangan masukkan kredensial jika koneksi tidak aman.";
  }catch{
   $("aryPrivacyServer").textContent="Tidak dapat diperiksa";
   $("aryPrivacySecurityNote").textContent="Pemeriksaan server gagal. Periksa koneksi internet dan coba lagi.";
  }
 }
 $("aryPrivacyRefreshSecurity").addEventListener("click",()=>{void checkSecurity()});
 $("aryPrivacyOpenProfile").addEventListener("click",()=>window.aryanzzShowPanel?.("profile"));
 $("aryPrivacyClearHistory").addEventListener("click",()=>{
  if(!confirm("Hapus semua riwayat unduhan dari browser ini? File yang sudah tersimpan dan akun online tidak akan dihapus."))return;
  for(const key of ["aryanzz.history.v2","aryanzz-download-history-v1"])try{localStorage.removeItem(key)}catch{}
  window.ARYANZZLibrary?.renderHistory?.();
  window.ARYANZZLibrary?.renderLibrary?.();
  window.dispatchEvent(new Event("aryanzz:history-updated"));
  window.dispatchEvent(new Event("aryanzz:library-updated"));
  tell("Riwayat unduhan lokal dihapus. File dan akun online tetap ada.");
 });
 $("aryPrivacyNotifyEnabled").addEventListener("change",event=>{
  try{localStorage.setItem(NOTIF_KEY,event.target.checked?"1":"0");event.target.defaultChecked=event.target.checked}catch{}
  window.dispatchEvent(new CustomEvent("aryanzz:privacy-notifications",{detail:{enabled:event.target.checked}}));
  tell(event.target.checked?"Notifikasi website diaktifkan.":"Notifikasi website dinonaktifkan.");
 });
 $("aryPrivacyClearNotifications").addEventListener("click",()=>{
  if(!confirm("Hapus seluruh riwayat notifikasi di browser ini?"))return;
  window.ARYANZZNotifications?.clear?.();tell("Riwayat notifikasi lokal dihapus.");
 });
 const bell=document.createElement("button");bell.id="aryNotifBell";
 bell.type="button";bell.className="ary-notif-bell";bell.setAttribute("data-ary-notif-trigger","");
 bell.setAttribute("aria-expanded","false");bell.setAttribute("aria-controls","aryNotifications");bell.setAttribute("aria-label","Buka pusat notifikasi");
 bell.innerHTML='<span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20h4"/></svg></span><b id="aryNotifBadge" hidden>0</b>';
 if(automatic){bell.hidden=true;bell.style.display="none";privacy.append(bell);}
 else (document.querySelector("#home .v674-top-actions")||document.querySelector("#home .v674-top"))?.append(bell);
 const desktopBell=document.createElement("button");desktopBell.type="button";
 desktopBell.className="ary-desktop-notif-trigger";desktopBell.setAttribute("data-ary-notif-trigger","");desktopBell.setAttribute("aria-controls","aryNotifications");desktopBell.setAttribute("aria-expanded","false");desktopBell.setAttribute("aria-label","Buka pusat notifikasi");
 desktopBell.innerHTML='<span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20h4"/></svg></span><span>Notifikasi</span>';
 if(!automatic)button.after(desktopBell);
 const notice=document.createElement("aside");notice.id="aryNotifications";
 notice.className="ary-notifications-panel";notice.hidden=true;
 notice.setAttribute("role","dialog");notice.setAttribute("aria-label","Pusat notifikasi");
 notice.innerHTML=`<div class="ary-notif-head">
 <div class="ary-notif-brand"><span class="ary-notif-brand-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20h4"/></svg></span><div><h2>Notifikasi</h2><p><b id="aryNotifUnreadCount">0</b> belum dibaca</p></div></div>
 <div class="ary-notif-head-side"><button type="button" id="aryNotifClose" aria-label="Tutup notifikasi">✕</button></div>
 </div>
 <div class="ary-notif-build"><span>Versi halaman ini</span><strong id="aryNotifLocalBuild">Belum diketahui</strong><small id="aryNotifServerBuild" hidden></small><button type="button" id="aryNotifCheckUpdate" class="tag">Periksa pembaruan</button><small id="aryNotifCheckState" role="status" aria-live="polite"></small></div>
 <div class="ary-notif-toolbar"><span id="aryNotifSyncStatus">Memeriksa…</span><button type="button" id="aryNotifReadAll">Tandai semua dibaca</button></div>
 <div class="ary-notif-actions" role="group" aria-label="Kategori notifikasi"><button type="button" data-notif-filter="all" class="active" aria-pressed="true">Semua</button><button type="button" data-notif-filter="update" aria-pressed="false">Pembaruan</button><button type="button" data-notif-filter="fix" aria-pressed="false">Perbaikan</button><button type="button" data-notif-filter="maintenance" aria-pressed="false">Pemeliharaan</button><button type="button" data-notif-filter="feature" aria-pressed="false">Fitur baru</button><button type="button" data-notif-filter="download" aria-pressed="false">Unduhan</button></div>
 <div id="aryNotifList" class="ary-notif-list" aria-live="polite"></div>`;
 document.body.append(notice);
 void checkSecurity();
 window.addEventListener("storage",event=>{if(event.key===NOTIF_KEY)syncNotify()});
}
resetLegacyTheme();
// The shell is already parsed before workspace navigation restores a permalink.
if(document.querySelector("nav.nav")&&$("toolsArea"))build();
else if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",build,{once:true});else build();
})();