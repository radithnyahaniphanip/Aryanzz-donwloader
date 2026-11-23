/* Public account self-deletion UX. Never rely on this timer for security:
 * POST /api/auth/account/delete/confirm validates the 5s challenge on D1. */
(()=>{
 "use strict";
 const button=document.getElementById("aryProfileDeleteAccount");
 const modal=document.getElementById("aryAccountDeleteDialog");
 if(!button||!modal)return;
 const $=id=>document.getElementById(id);
 const yes=$("aryAccountDeleteYes"),no=$("aryAccountDeleteNo"),status=$("aryAccountDeleteStatus");
 const counter=$("aryAccountDeleteCountdown"),cancel=$("aryAccountDeleteCancel");
 let active=false,token="",timer=null,remaining=5,audioContext=null;
 const account=()=>window.aryanzzAuthUser;
 const registered=()=>{const a=account();return a&&a.role!=="guest"&&!a.guest&&!a.localOnly};
 function playWarning(){
  try{
   if(!audioContext)audioContext=new (window.AudioContext||window.webkitAudioContext)();
   void audioContext.resume();
   const osc=audioContext.createOscillator(),gain=audioContext.createGain();
   osc.type="sawtooth";osc.frequency.setValueAtTime(440,audioContext.currentTime);
   osc.frequency.exponentialRampToValueAtTime(185,audioContext.currentTime+0.25);
   gain.gain.setValueAtTime(0.0001,audioContext.currentTime);
   gain.gain.exponentialRampToValueAtTime(.075,audioContext.currentTime+.03);
   gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.33);
   osc.connect(gain).connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.35);
  }catch{}
 }
 const call=async(path,body)=>{
  const res=await fetch(path,{method:"POST",credentials:"same-origin",cache:"no-store",
   headers:{"content-type":"application/json"},body:JSON.stringify(body||{})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.ok===false)throw Error(data.error||"Layanan penghapusan belum tersedia.");
  return data;
 };
 async function cancelChallenge(){
  if(timer)window.clearInterval(timer);timer=null;
  const current=token;token="";
  if(current)await call("/api/auth/account/delete/cancel",{}).catch(()=>null);
 }
 function close(){modal.hidden=true;no.disabled=false;yes.disabled=false;cancel.hidden=true;counter.hidden=true;}
 function statusText(value,error=false){status.textContent=String(value);status.dataset.error=error?"true":"false";}
 button.addEventListener("click",()=>{
  if(!registered()){
   window.ARYANZZAccount?.open?.("login");return;
  }
  if(active)return;
  modal.hidden=false;yes.hidden=false;yes.disabled=false;no.hidden=false;no.disabled=false;
  cancel.hidden=true;counter.hidden=true;
  statusText("Ini menghapus akun, email, ID, chat, kredit dan data membership aktif secara permanen. Data transaksi pihak pembayaran dapat tetap tersimpan jika diwajibkan secara hukum.");
 });
 no.addEventListener("click",()=>{if(active)return;void cancelChallenge();close();});
 cancel.addEventListener("click",async()=>{if(!active)return;active=false;await cancelChallenge();close();statusText("Penghapusan dibatalkan.");});
 yes.addEventListener("click",async()=>{
  if(active)return;
  active=true;yes.disabled=true;no.hidden=true;
  statusText("Menyiapkan konfirmasi aman…");
  try{
   const response=await call("/api/auth/account/delete/prepare",{});
   token=response.challenge;
   remaining=Number(response.waitSeconds)||5;
   yes.hidden=true;counter.hidden=false;cancel.hidden=false;
   playWarning();
   counter.textContent="Akun akan dihapus dalam "+remaining+" detik — tekan Batal jika berubah pikiran.";
   statusText("Konfirmasi telah dimulai. Jangan menutup browser saat pemrosesan penghapusan.");
   timer=window.setInterval(async()=>{
    remaining=Math.max(0,remaining-1);
    counter.textContent=remaining>0?"Akun akan dihapus dalam "+remaining+" detik — tekan Batal jika berubah pikiran.":"Menghapus akun dan data…";
    if(remaining>0)return;
    window.clearInterval(timer);timer=null;cancel.disabled=true;playWarning();
    try{
     const result=await call("/api/auth/account/delete/confirm",{challenge:token});
     if(result.deleted!==true)throw Error("Server belum mengonfirmasi penghapusan.");
     token="";
     const userId=String(account()?.id||"");
     for(const storage of [localStorage,sessionStorage]){
      try{for(const key of Object.keys(storage))if(/^(aryanzz|arya|ai_)/i.test(key))storage.removeItem(key);}catch{}
     }
     try{
      if("caches" in window)for(const key of await caches.keys())if(/^aryanzz-/i.test(key))await caches.delete(key);
     }catch{}
     try{
      const dbs=await indexedDB.databases?.();
      for(const db of dbs||[])if(/aryanzz|arya/i.test(String(db.name||"")))indexedDB.deleteDatabase(db.name);
     }catch{}
     window.aryanzzAuthUser=null;
     window.dispatchEvent(new CustomEvent("aryanzz:auth-change",{detail:{authenticated:false,deleted:true,userId}}));
     close();statusText("Akun dihapus.");
     // A fresh guest may be bootstrapped for the public downloader; AI remains locked.
     window.location.replace("/?account_deleted=1");
    }catch(error){
     active=false;token="";cancel.disabled=false;
     statusText(error.message,true);counter.textContent="Penghapusan belum dikonfirmasi. Akun mungkin masih aktif; periksa status akun sebelum mencoba ulang.";
     cancel.hidden=false;
    }
   },1000);
  }catch(error){
   active=false;statusText(error.message,true);yes.disabled=false;no.hidden=false;counter.hidden=true;cancel.hidden=true;
  }
 });
 window.addEventListener("aryanzz:auth-change",()=>{button.hidden=!registered();});
 button.hidden=!registered();
})();
