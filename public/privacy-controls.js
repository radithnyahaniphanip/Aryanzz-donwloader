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
 button.innerHTML='<span class="nav-icon" aria-hidden="true">♧</span><span>Privasi</span>';
 member.after(button);
 const privacy=document.createElement("section");
 privacy.id="privacy";privacy.className="panel card ary-privacy-panel";
 privacy.hidden=true;privacy.inert=true;privacy.setAttribute("aria-hidden","true");
 const icons={
  shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 8 4v5c0 5.4-3.1 8.8-8 11-4.9-2.2-8-5.6-8-11V6l8-4Z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/></svg>',
  person:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M4 20v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg>',
  data:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 15h6"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20h4"/></svg>'
 };
 const mark=name=>'<span class="ary-privacy-icon" aria-hidden="true">'+icons[name]+'</span>';
 privacy.innerHTML=`<header class="ary-privacy-heading">
 <div class="ary-privacy-heading-row"><div class="ary-privacy-heading-identity">${mark("shield")}<div><h2>Privasi & keamanan</h2><p>Kontrol perlindungan dan data kamu.</p></div></div><button type="button" class="tag ary-privacy-notif-trigger" id="aryPrivacyOpenNotifications" data-ary-notif-trigger aria-controls="aryNotifications" aria-expanded="false"><span aria-hidden="true">${icons.bell}</span> Notifikasi</button></div></header>
 <section class="ary-privacy-setting ary-privacy-security" aria-labelledby="arySecurityHeading"><div class="ary-privacy-card-head"><h3 id="arySecurityHeading">Status perlindungan</h3><button type="button" class="tag" id="aryPrivacyRefreshSecurity">Periksa ulang</button></div>
 <div class="ary-privacy-metrics" role="group" aria-label="Hasil pemeriksaan keamanan"><div data-tone="pending"><small>Koneksi</small><b id="aryPrivacyHttps">Belum diperiksa</b></div><div data-tone="pending"><small>Server</small><b id="aryPrivacyServer">Belum diperiksa</b></div><div data-tone="pending"><small>Akun</small><b id="aryPrivacyAccount">Memeriksa…</b></div></div>
 <p id="aryPrivacySecurityNote" role="status" aria-live="polite">Periksa koneksi dan perlindungan yang dapat diuji dari browser.</p>
 <details class="ary-privacy-safety"><summary>Cara menjaga akun</summary><ul><li>Pastikan alamat ARYANZZ benar sebelum masuk.</li><li>Jangan bagikan password, OTP, atau kode pemulihan kepada siapa pun.</li><li>Cocokkan nominal dan tujuan pembayaran. Status paket berubah setelah pembayaran terverifikasi.</li><li>Hati-hati membuka berkas atau tautan dari orang yang tidak dikenal.</li></ul></details></section>
 <div class="ary-privacy-grid">
 <section class="ary-privacy-setting"><div class="ary-privacy-section-title">${mark("person")}<h3>Akun & perangkat</h3></div><p>Kelola akun, keamanan dan paket melalui Profil. Izin kamera, mikrofon, serta lokasi dikelola oleh browser.</p><button type="button" class="tag" id="aryPrivacyOpenProfile">Buka Profil</button></section>
 <section class="ary-privacy-setting"><div class="ary-privacy-section-title">${mark("data")}<h3>Data browser</h3></div><p>Hapus riwayat atau favorit lokal. File unduhan, akun dan transaksi tetap ada.</p><div class="ary-privacy-actions"><button type="button" class="tag" id="aryPrivacyClearHistory">Hapus riwayat</button><button type="button" class="tag" id="aryPrivacyClearFavorites">Hapus favorit</button></div></section>
 <section class="ary-privacy-setting ary-privacy-notifications"><div class="ary-privacy-section-title">${mark("bell")}<h3>Notifikasi</h3></div><label class="ary-privacy-toggle"><span>${automatic?"Catatan unduhan":"Catatan website"}</span><input type="checkbox" id="aryPrivacyNotifyEnabled" role="switch"></label><p>${automatic?"Pembaruan otomatis tanpa pemberitahuan di Beranda. Catatan dibuka di sini.":"Notifikasi hanya tampil di dalam ARYANZZ; bukan push browser."}</p><button type="button" class="tag" id="aryPrivacyClearNotifications">Hapus catatan</button></section>
 </div>
 <p id="aryPrivacyStatus" class="ary-privacy-status" role="status" aria-live="polite"></p>`;
 tools.append(privacy);
 const status=$("aryPrivacyStatus");
 const tell=(message,failed=false)=>{status.textContent=message;status.dataset.tone=failed?"warn":"good"};
 const syncNotify=()=>{const input=$("aryPrivacyNotifyEnabled");input.defaultChecked=input.checked=read(NOTIF_KEY,"1")!=="0"};
 syncNotify();
 const markStatus=(id,label,tone)=>{const node=$(id);node.textContent=label;node.parentElement.dataset.tone=tone};
 function paintAccount(){
  const user=window.aryanzzAuthUser;
  if(user?.id&&!user.localOnly&&!user.guest&&String(user.role||"").toLowerCase()!=="guest")markStatus("aryPrivacyAccount","Akun masuk","good");
  else if(user?.localOnly)markStatus("aryPrivacyAccount","Akun lokal","warn");
  else markStatus("aryPrivacyAccount","Pengunjung","neutral");
 }
 let securityCheck=null;
 async function checkSecurity(){
  if(securityCheck)return securityCheck;
  const secure=location.protocol==="https:"&&window.isSecureContext===true;
  markStatus("aryPrivacyHttps",secure?"HTTPS aktif":"HTTPS tidak aktif",secure?"good":"warn");
  paintAccount();
  markStatus("aryPrivacyServer","Memeriksa…","pending");
  const refresh=$("aryPrivacyRefreshSecurity");refresh.disabled=true;
  $("aryPrivacySecurityNote").textContent="Memeriksa perlindungan…";
  securityCheck=Promise.resolve().then(async()=>{
   const controller=new AbortController();const deadline=setTimeout(()=>controller.abort(),8500);
   try{
    const response=await fetch("/api/security/status",{cache:"no-store",redirect:"error",headers:{accept:"application/json"},signal:controller.signal});
    const data=await response.json();
    const reported=response.ok&&new URL(response.url,location.href).origin===location.origin&&data?.security?.active===true;
    // Check observed response headers, not the server's claim or aggregate
    // counters alone. No scanning, raw security settings or incident log.
    const h=response.headers,csp=h.get("content-security-policy")||"";
    const headersPresent=/\bframe-ancestors\b/i.test(csp)&&/\bobject-src\s+'none'/i.test(csp)
      &&String(h.get("x-content-type-options")).toLowerCase()==="nosniff"
      &&/^(?:SAMEORIGIN|DENY)$/i.test(h.get("x-frame-options")||"")
      &&/max-age\s*=\s*[1-9]\d*/i.test(h.get("strict-transport-security")||"");
    const verified=reported&&secure&&headersPresent;
    markStatus("aryPrivacyServer",verified?"Terpantau aktif":reported?"Belum terverifikasi":"Tidak terverifikasi",verified?"good":"warn");
    $("aryPrivacySecurityNote").textContent=verified?
      "Koneksi dan header perlindungan terverifikasi. Ini bukan jaminan kebal serangan.":
      "Perlindungan belum dapat diverifikasi penuh. Jangan masukkan data sensitif melalui koneksi tidak aman.";
   }catch{
    markStatus("aryPrivacyServer","Tidak dapat diperiksa","warn");
    $("aryPrivacySecurityNote").textContent="Pemeriksaan tidak selesai. Coba lagi saat jaringan stabil.";
   }finally{clearTimeout(deadline);}
  }).finally(()=>{refresh.disabled=false;securityCheck=null});
  return securityCheck;
 }
 $("aryPrivacyRefreshSecurity").addEventListener("click",()=>{void checkSecurity()});
 $("aryPrivacyOpenProfile").addEventListener("click",()=>window.aryanzzShowPanel?.("profile"));
 const clearKeys=keys=>{try{for(const key of keys)localStorage.removeItem(key);return keys.every(key=>localStorage.getItem(key)===null)}catch{return false}};
 function clearLibrary(kind,keys){
  const label=kind==="history"?"riwayat unduhan":"favorit";
  if(!confirm("Hapus "+label+" pada browser ini? File, akun dan transaksi tidak dihapus."))return;
  if(!clearKeys(keys)){tell("Data "+label+" belum dapat dihapus. Periksa izin penyimpanan browser.",true);return;}
  window.ARYANZZLibrary?.renderHistory?.();
  window.ARYANZZLibrary?.renderLibrary?.();
  window.dispatchEvent(new Event("aryanzz:history-updated"));
  window.dispatchEvent(new Event("aryanzz:library-updated"));
  tell("Data "+label+" lokal dihapus. File dan akun tetap ada.");
 }
 $("aryPrivacyClearHistory").addEventListener("click",()=>clearLibrary("history",["aryanzz.history.v2","aryanzz-download-history-v1"]));
 $("aryPrivacyClearFavorites").addEventListener("click",()=>clearLibrary("favorites",["aryanzz.favorites.v2","aryanzz.favorites.v1","aryanzz-library-favorites-v1"]));
 $("aryPrivacyNotifyEnabled").addEventListener("change",event=>{
  const enabled=event.target.checked;
  try{localStorage.setItem(NOTIF_KEY,enabled?"1":"0");if(localStorage.getItem(NOTIF_KEY)!==(enabled?"1":"0"))throw Error();event.target.defaultChecked=enabled}
  catch{syncNotify();tell("Pengaturan belum tersimpan. Periksa izin penyimpanan browser.",true);return;}
  window.dispatchEvent(new CustomEvent("aryanzz:privacy-notifications",{detail:{enabled}}));
  tell(enabled?"Catatan website diaktifkan.":"Catatan website dinonaktifkan.");
 });
 $("aryPrivacyClearNotifications").addEventListener("click",()=>{
  if(!confirm("Hapus catatan notifikasi lokal?"))return;
  try{
   if(typeof window.ARYANZZNotifications?.clear!=="function")throw Error();
   window.ARYANZZNotifications.clear();
   const stored=JSON.parse(localStorage.getItem("aryanzz-notifications-v2")||"null");
   if(!Array.isArray(stored)||stored.length!==0)throw Error();
   tell("Catatan lokal dihapus.");
  }catch{tell("Catatan belum dapat dihapus. Coba lagi.",true);}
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
 paintAccount();
 // No network security probe on unrelated tools or cold Home. Check when
 // this panel becomes visible and on deliberate refresh.
 let wasVisible=false;
 const onVisibility=()=>{const visible=!privacy.hidden&&privacy.getAttribute("aria-hidden")!=="true";if(visible&&!wasVisible)void checkSecurity();wasVisible=visible};
 if(typeof MutationObserver==="function")new MutationObserver(onVisibility).observe(privacy,{attributes:true,attributeFilter:["hidden","aria-hidden"]});
 document.addEventListener("aryanzz:panel-opened",onVisibility);
 window.addEventListener("aryanzz:auth-change",paintAccount);
 onVisibility();
 window.addEventListener("storage",event=>{if(event.key===NOTIF_KEY)syncNotify()});
}
resetLegacyTheme();
// The shell is already parsed before workspace navigation restores a permalink.
if(document.querySelector("nav.nav")&&$("toolsArea"))build();
else if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",build,{once:true});else build();
})();