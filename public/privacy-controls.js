(()=>{"use strict";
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
 privacy.innerHTML=`<div class="ary-privacy-heading"><span class="section-kicker">ARYANZZ · KEAMANAN & PRIVASI</span><h2>Pusat keamanan</h2><p>Lihat status perlindungan website dan kendalikan data yang disimpan di perangkat ini.</p></div>
 <section class="ary-privacy-setting" aria-labelledby="arySecurityHeading"><h3 id="arySecurityHeading">🛡️ Status keamanan</h3>
 <div class="ary-privacy-metrics"><div><small>Koneksi</small><b id="aryPrivacyHttps">Memeriksa…</b></div><div><small>Perlindungan server</small><b id="aryPrivacyServer">Memeriksa…</b></div><div><small>Status akun</small><b id="aryPrivacyAccount">Memeriksa…</b></div></div>
 <p id="aryPrivacySecurityNote">Status perlindungan server dibaca dari endpoint resmi ARYANZZ dan bukan pengganti audit keamanan.</p>
 <button type="button" class="tag" id="aryPrivacyRefreshSecurity">↻ Periksa ulang</button></section>
 <section class="ary-privacy-setting"><h3>🔐 Akun dan perangkat</h3><p>Kelola akun, riwayat perangkat, dan izin lokasi melalui Profil. Izin kamera, mikrofon, serta lokasi presisi ditentukan oleh browser dan perangkat.</p><button type="button" class="tag" id="aryPrivacyOpenProfile">Buka Profil & perangkat</button></section>
 <section class="ary-privacy-setting"><h3>🗂️ Data lokal</h3><p>Riwayat unduhan dan favorit dapat tersimpan di browser. Menghapus riwayat lokal tidak menghapus berkas yang sudah diunduh, akun online, atau transaksi Membership.</p><button type="button" class="tag" id="aryPrivacyClearHistory">Hapus riwayat unduhan lokal</button></section>
 <section class="ary-privacy-setting"><h3>🔔 Privasi notifikasi</h3><label class="ary-privacy-toggle"><input type="checkbox" id="aryPrivacyNotifyEnabled"><span>Izinkan notifikasi update, perbaikan, fitur baru, dan unduhan di website</span></label><p>Notifikasi hanya tampil di dalam ARYANZZ; ini tidak mengaktifkan push browser.</p><button type="button" class="tag" id="aryPrivacyClearNotifications">Hapus riwayat notifikasi</button></section>
 <section class="ary-privacy-setting"><h3>📰 Iklan website</h3><p>Iklan asli, jika jaringan periklanan sudah terhubung, dapat muncul di halaman situs lewat HP maupun desktop. Tidak ada lagi tombol promosi Shopee atau Lazada di Beranda.</p><p>Pada kunjungan pertama, iklan boleh dimuat langsung jika jaringan iklan aktif. Berikutnya jedanya bertahap: 2, 4, 7, 12, 20, 30, 45, 60, 90, 120, lalu maksimal 180 menit. Tidak ada pemuatan ulang otomatis pada halaman yang sedang dibuka. Tekan <b>Jangan tampilkan ini</b> untuk menyembunyikan iklan selama 3 jam di browser ini. Membership Tahunan atau Max Bulanan yang terverifikasi memberikan bebas iklan selamanya.</p><button type="button" class="tag" id="aryPrivacyHideAds">Jangan tampilkan ini · 3 jam</button><p id="aryPrivacyAdsStatus" role="status">Memeriksa status iklan…</p></section>
 <p id="aryPrivacyStatus" class="ary-privacy-status" role="status" aria-live="polite"></p>`;
 tools.append(privacy);
 const status=$("aryPrivacyStatus");
 const tell=message=>{status.textContent=message};
 const syncNotify=()=>{$("aryPrivacyNotifyEnabled").checked=read(NOTIF_KEY,"1")!=="0"};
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
  try{localStorage.setItem(NOTIF_KEY,event.target.checked?"1":"0")}catch{}
  window.dispatchEvent(new CustomEvent("aryanzz:privacy-notifications",{detail:{enabled:event.target.checked}}));
  tell(event.target.checked?"Notifikasi website diaktifkan.":"Notifikasi website dinonaktifkan.");
 });
 $("aryPrivacyClearNotifications").addEventListener("click",()=>{
  if(!confirm("Hapus seluruh riwayat notifikasi di browser ini?"))return;
  window.ARYANZZNotifications?.clear?.();tell("Riwayat notifikasi lokal dihapus.");
 });
 $("aryPrivacyHideAds").addEventListener("click",()=>{
  window.ARYANZZSiteAds?.dismiss?.();
  tell("Iklan disembunyikan selama 3 jam pada browser ini.");
 });
 async function statusAds(){
  const el=$("aryPrivacyAdsStatus");
  try{
   const [c,e]=await Promise.all([
    fetch("/api/ads/config",{cache:"no-store"}).then(r=>r.json()),
    fetch("/api/membership/ads-entitlement",{cache:"no-store"}).then(r=>r.json())
   ]);
   el.textContent=e.adFreeForever===true
    ?"Bebas iklan selamanya aktif dan terverifikasi dari pembayaran."
    :c.enabled===true?"Iklan jaringan dapat tampil, kecuali sedang disembunyikan 3 jam."
    :"Belum ada jaringan iklan terhubung. Tidak ada iklan palsu yang ditampilkan.";
  }catch{el.textContent="Status jaringan iklan belum dapat diperiksa. Demi privasi, iklan tidak dimuat saat status tidak pasti."}
 }
 void statusAds();
 const bell=document.createElement("button");bell.id="aryNotifBell";
 bell.type="button";bell.className="ary-notif-bell";
 bell.setAttribute("aria-expanded","false");bell.setAttribute("aria-controls","aryNotifications");bell.setAttribute("aria-label","Buka pusat notifikasi");
 bell.innerHTML='<span aria-hidden="true">🔔</span><b id="aryNotifBadge" hidden>0</b>';
 (document.querySelector("#home .v674-top-actions")||document.querySelector("#home .v674-top"))?.append(bell);
 const desktopBell=document.createElement("button");desktopBell.type="button";
 desktopBell.className="ary-desktop-notif-trigger";desktopBell.setAttribute("aria-label","Buka pusat notifikasi");
 desktopBell.innerHTML='<span class="nav-icon" aria-hidden="true">🔔</span><span>Notifikasi</span>';
 button.after(desktopBell);
 desktopBell.addEventListener("click",()=>bell.click());
 const notice=document.createElement("aside");notice.id="aryNotifications";
 notice.className="ary-notifications-panel";notice.hidden=true;
 notice.setAttribute("role","dialog");notice.setAttribute("aria-label","Pusat notifikasi");
 notice.innerHTML=`<div class="ary-notif-head"><div><small>ARYANZZ · AKTIVITAS</small><h2>Pusat notifikasi</h2></div><button type="button" id="aryNotifClose" aria-label="Tutup notifikasi">✕</button></div>
 <div class="ary-notif-actions"><button type="button" id="aryNotifReadAll">Tandai semua dibaca</button><button type="button" data-notif-filter="all" class="active">Semua</button><button type="button" data-notif-filter="update">Update</button><button type="button" data-notif-filter="fix">Perbaikan</button><button type="button" data-notif-filter="feature">Fitur</button><button type="button" data-notif-filter="download">Unduhan</button></div>
 <div id="aryNotifList" class="ary-notif-list" aria-live="polite"></div>`;
 document.body.append(notice);
 void checkSecurity();
 window.addEventListener("storage",event=>{if(event.key===NOTIF_KEY)syncNotify()});
}
resetLegacyTheme();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",build,{once:true});else build();
})();