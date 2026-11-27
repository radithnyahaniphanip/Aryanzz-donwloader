(()=>{
"use strict";
const meta=document.querySelector('meta[name="aryanzz-build-id"]');
const localVersion=String(meta?.content||"").trim();
const dismissedKey="aryanzz:update-dismissed-build:v1";
const snoozeKey="aryanzz:update-snooze-until:v3";
const FREE_STEP_KEY="aryanzz:update-free-snooze-step:v1";
// Small health endpoint only; no file download until a visitor chooses to update.
const CHECK_EVERY_MS=20*60*1000;
let lastVersionCheck=0;
let checking=false,updating=false,currentNotice=null,lastProgress=null;
function readDismissedBuild(){
 try{return String(localStorage.getItem(dismissedKey)||"")}catch{}
 try{const match=document.cookie.match(/(?:^|;\s*)aryanzz_update_dismissed=([^;]*)/);return match?decodeURIComponent(match[1]):""}catch{return ""}
}
function rememberDismissedBuild(version){
 let stored=false;
 try{localStorage.setItem(dismissedKey,version);stored=localStorage.getItem(dismissedKey)===version}catch{}
 if(!stored){try{document.cookie="aryanzz_update_dismissed="+encodeURIComponent(version)+"; Max-Age=63072000; Path=/; Secure; SameSite=Lax"}catch{}}
 return stored;
}
function snoozedUntil(){
 try{return Math.max(0,Number(localStorage.getItem(snoozeKey)||0)||0)}catch{return 0}
}
function freeStep(){
 try{return Math.max(0,Math.min(68,Math.floor(Number(localStorage.getItem(FREE_STEP_KEY)||0)||0)))}catch{return 0}
}
function saveFreeStep(step){
 try{localStorage.setItem(FREE_STEP_KEY,String(Math.max(0,Math.min(68,step))))}catch{}
}
function freeSnoozeMinutes(step=freeStep()){return Math.min(23*60,20*(Math.max(0,step)+1))}
function durationLabel(ms){
 if(ms<60*60*1000)return Math.round(ms/60000)+" menit";
 if(ms<24*60*60*1000){
  const minutes=Math.round(ms/60000),hours=Math.floor(minutes/60),rest=minutes%60;
  return rest?hours+" jam "+rest+" menit":hours+" jam";
 }
 return Math.round(ms/86400000)+" hari";
}
async function notificationPolicy(){
 // Membership must be verified server-side before weekly privileges apply.
 try{
  const response=await fetch("/api/membership/me",{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(7000)});
  if(response.ok){
   const m=(await response.json()).membership||{};
   if(m.status==="active"&&(!m.expiresAt||Number(m.expiresAt)>Date.now())){
    if(m.billingPeriod==="weekly"){
     const days=({starter:2,pro:4,ultra:10,max:20})[String(m.tier||"").toLowerCase()];
     if(days)return {ms:days*86400000,label:days+" hari",free:false};
    }
    // No change to the existing policy for monthly/yearly subscribers.
    return {ms:3*86400000,label:"3 hari",free:false};
   }
  }
 }catch{}
 const minutes=freeSnoozeMinutes();
 return {ms:minutes*60000,label:durationLabel(minutes*60000),free:true,step:freeStep()};
}
function setSnooze(policy){
 if(!policy||!Number.isFinite(policy.ms)||policy.ms<=0)return;
 const until=Date.now()+policy.ms;
 try{localStorage.setItem(snoozeKey,String(until))}catch{}
 if(policy.free)saveFreeStep((policy.step??freeStep())+1);
}
function notifyUpdate(type,title,body,id,details,action){
 try{
  const info={type,title,body,id,date:new Date().toLocaleString("id-ID"),details,action};
  if(window.ARYANZZNotifications?.add)window.ARYANZZNotifications.add(type,title,body,info);
  else window.dispatchEvent(new CustomEvent("aryanzz:update-activity",{detail:info}));
 }catch{}
}
function formatMB(bytes){return (Math.max(0,Number(bytes)||0)/1048576).toFixed(2)}
function setProgress(data){
 if(!currentNotice)return;
 const ui=currentNotice;
 const total=Math.max(0,Number(data.totalBytes)||0);
 const downloaded=Math.max(0,Number(data.downloadedBytes)||0);
 const percent=data.phase==="ready"?100:total?Math.max(0,Math.min(99,Math.round(downloaded/total*100))):0;
 ui.fill.style.width=percent+"%";
 ui.track.setAttribute("aria-valuenow",String(percent));
 ui.percent.textContent=percent+"%";
 ui.size.textContent=formatMB(downloaded)+" MB / "+formatMB(total)+" MB";
 const index=Math.max(0,Number(data.fileIndex)||0),count=Math.max(0,Number(data.totalFiles)||0);
 ui.files.textContent=count?"File "+index+" dari "+count:"Menyiapkan daftar file";
 if(data.currentFile)ui.file.textContent="File: "+String(data.currentFile).split("/").pop();
 if(data.phase==="start")ui.status.textContent="Menyiapkan file pembaruan…";
 else if(data.phase==="download")ui.status.textContent="Mengunduh file website…";
 else if(data.phase==="ready"){ui.status.textContent="Semua file berhasil diunduh. Memuat versi terbaru…";ui.button.textContent="Memperbarui halaman…"}
 else if(data.phase==="error")ui.status.textContent="Pembaruan gagal: "+String(data.error||"Silakan coba lagi.");
}
function cleanUpdateParameters(){
 const current=new URL(location.href);
 let changed=false;
 for(const key of ["aryanzz_update","aryanzz_attempt","aryanzz_refresh"]){if(current.searchParams.has(key)){current.searchParams.delete(key);changed=true}}
 if(changed)history.replaceState(null,"",current.pathname+current.search+current.hash);
}
function refreshToVersion(version){
 notifyUpdate("update","Pembaruan ARYANZZ selesai","Versi "+version+" berhasil dipasang. Rincian perubahan dan fungsi yang diperbarui tersedia di pusat notifikasi.","installed-"+version,["Website diperbarui tanpa popup yang menutupi beranda.","Unduhan aktif diselesaikan sebelum halaman dimuat ulang."]);
 rememberDismissedBuild(version);
 const next=new URL(location.href);
 for(const key of ["aryanzz_update","aryanzz_attempt","aryanzz_refresh"])next.searchParams.delete(key);
 next.searchParams.set("aryanzz_refresh",String(Date.now()));
 location.replace(next.href);
}
function hasActiveDownload(){
 try{
  const state=window.ARYANZZDownloadState;
  if(typeof state?.isActive==="function"&&state.isActive())return true;
  if(state?.active===true)return true;
  return document.documentElement.dataset.aryanzzDownloadActive==="true";
 }catch{return false}
}
let waitingRefreshVersion="",waitingRefreshTimer=0;
function refreshWhenDownloadsFinish(version){
 if(!hasActiveDownload()){
  window.setTimeout(()=>{if(hasActiveDownload())refreshWhenDownloadsFinish(version);else refreshToVersion(version)},650);
  return;
 }
 if(waitingRefreshVersion===version)return;
 waitingRefreshVersion=version;
 if(currentNotice){
  currentNotice.message.textContent="File pembaruan sudah siap. ARYANZZ menunggu unduhan aktif selesai agar browser tidak memutus file yang sedang diunduh.";
  currentNotice.status.textContent="Unduhan masih berlangsung · halaman akan diperbarui otomatis setelah selesai.";
  currentNotice.button.textContent="Menunggu unduhan selesai…";
  currentNotice.button.disabled=true;
 }
 const check=()=>{
  if(hasActiveDownload())return;
  window.clearInterval(waitingRefreshTimer);
  waitingRefreshTimer=0;
  window.removeEventListener("aryanzz:download-state",check);
  waitingRefreshVersion="";
  if(currentNotice)currentNotice.status.textContent="Unduhan selesai. Memuat versi terbaru…";
  window.setTimeout(()=>{if(!hasActiveDownload())refreshToVersion(version);else refreshWhenDownloadsFinish(version)},650);
 };
 window.addEventListener("aryanzz:download-state",check);
 waitingRefreshTimer=window.setInterval(check,850);
}
async function readWorkerVersion(worker){
 if(!worker||typeof MessageChannel==="undefined")return "";
 return new Promise(resolve=>{
  const channel=new MessageChannel();
  const timeout=window.setTimeout(()=>{try{channel.port1.close()}catch{}resolve("")},1800);
  channel.port1.onmessage=event=>{window.clearTimeout(timeout);try{channel.port1.close()}catch{}resolve(String(event.data?.buildId||""))};
  try{worker.postMessage({type:"ARYANZZ_GET_VERSION"},[channel.port2])}catch{window.clearTimeout(timeout);resolve("")}
 });
}
function handleWorkerMessage(event){
 const data=event.data||{};
 if(data.type!=="ARYANZZ_UPDATE_PROGRESS")return;
 if(data.buildId&&currentNotice&&data.buildId!==currentNotice.version)return;
 lastProgress=data;
 setProgress(data);
}
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",handleWorkerMessage);
async function downloadWithProgress(version){
 const manifestResponse=await fetch("/release-manifest.json?update="+encodeURIComponent(version),{cache:"no-store",credentials:"same-origin"});
 if(!manifestResponse.ok)throw new Error("Daftar file pembaruan tidak dapat dibaca (HTTP "+manifestResponse.status+").");
 const manifest=await manifestResponse.json();
 if(String(manifest.buildId||"")!==version||!Array.isArray(manifest.files)||!manifest.files.length)throw new Error("Daftar file pembaruan tidak cocok dengan versi terbaru.");
 const totalBytes=Number(manifest.totalBytes)||manifest.files.reduce((sum,item)=>sum+(Number(item.bytes)||0),0);
 let downloadedBytes=0;
 setProgress({phase:"start",totalBytes,downloadedBytes:0,totalFiles:manifest.files.length,fileIndex:0});
 for(let i=0;i<manifest.files.length;i++){
  const item=manifest.files[i];
  const response=await fetch(item.url,{cache:"reload",credentials:"same-origin"});
  if(!response.ok)throw new Error("Gagal mengunduh "+String(item.name||item.url)+" (HTTP "+response.status+").");
  let fileBytes=0;
  if(response.body&&response.body.getReader){
   const reader=response.body.getReader();
   while(true){
    const part=await reader.read();
    if(part.done)break;
    fileBytes+=part.value.byteLength;
    setProgress({phase:"download",totalBytes,downloadedBytes:downloadedBytes+fileBytes,totalFiles:manifest.files.length,fileIndex:i+1,currentFile:item.name||item.url});
   }
  }else{
   fileBytes=(await response.arrayBuffer()).byteLength;
   setProgress({phase:"download",totalBytes,downloadedBytes:downloadedBytes+fileBytes,totalFiles:manifest.files.length,fileIndex:i+1,currentFile:item.name||item.url});
  }
  downloadedBytes+=fileBytes;
 }
 setProgress({phase:"ready",totalBytes:Math.max(totalBytes,downloadedBytes),downloadedBytes,totalFiles:manifest.files.length,fileIndex:manifest.files.length});
}
async function showReadyAndRefresh(version){
 let totalBytes=Number(lastProgress?.totalBytes)||0,totalFiles=Number(lastProgress?.totalFiles)||0;
 try{
  const response=await fetch("/release-manifest.json?update="+encodeURIComponent(version),{cache:"no-store",credentials:"same-origin"});
  if(response.ok){
   const manifest=await response.json();
   if(String(manifest.buildId||"")===version){
    totalBytes=Number(manifest.totalBytes)||totalBytes;
    totalFiles=Array.isArray(manifest.files)?manifest.files.length:totalFiles;
   }
  }
 }catch{}
 setProgress({phase:"ready",totalBytes,downloadedBytes:totalBytes,totalFiles,fileIndex:totalFiles});
 refreshWhenDownloadsFinish(version);
}
async function startUpdate(version){
 if(updating)return;
 updating=true;
 const ui=currentNotice;
 if(ui){
  ui.button.disabled=true;
  if(ui.snoozeButton)ui.snoozeButton.disabled=true;
  ui.button.textContent="Mengunduh pembaruan…";
  ui.button.style.opacity=".7";
  ui.progress.hidden=false;
  ui.status.textContent="Menghubungi server pembaruan…";
 }
 try{
  if("serviceWorker" in navigator){
   let controllerReadyResolve;
   const controllerReady=new Promise(resolve=>{controllerReadyResolve=resolve});
   const onControllerChange=async()=>{
    const activeVersion=await readWorkerVersion(navigator.serviceWorker.controller);
    if(activeVersion===version){navigator.serviceWorker.removeEventListener("controllerchange",onControllerChange);controllerReadyResolve(true)}
   };
   navigator.serviceWorker.addEventListener("controllerchange",onControllerChange);
   try{
    const registration=await navigator.serviceWorker.register("/sw.js?v="+encodeURIComponent(version),{updateViaCache:"none"});
    const existingVersion=await readWorkerVersion(navigator.serviceWorker.controller||registration.active);
    if(existingVersion===version){
     await showReadyAndRefresh(version);
     return;
    }
    await registration.update();
    if(registration.waiting)registration.waiting.postMessage({type:"ARYANZZ_SKIP_WAITING"});
    const installingWorker=registration.installing;
    if(installingWorker)installingWorker.addEventListener("statechange",()=>{
     if(installingWorker.state==="redundant")controllerReadyResolve(false);
    });
    let timeoutId=0;
    const timeoutPromise=new Promise(resolve=>{timeoutId=window.setTimeout(()=>resolve(false),90000)});
    const ready=await Promise.race([controllerReady,timeoutPromise]);
    window.clearTimeout(timeoutId);
    if(ready){
     await showReadyAndRefresh(version);
     return;
    }
    navigator.serviceWorker.removeEventListener("controllerchange",onControllerChange);
    throw new Error("Pemasangan service worker belum selesai. Coba ulangi saat koneksi stabil.");
   }catch(error){
    navigator.serviceWorker.removeEventListener("controllerchange",onControllerChange);
    throw error;
   }
  }
  await downloadWithProgress(version);
  refreshWhenDownloadsFinish(version);
 }catch(error){
  updating=false;
  const message=String(error?.message||"Periksa koneksi dan coba lagi.").slice(0,350);
  notifyUpdate("fix","Pembaruan ARYANZZ gagal dipasang",message,"update-failed-"+version+"-"+Date.now(),["Coba pasang ulang dari tombol di pusat notifikasi."]);
  window.dispatchEvent(new CustomEvent("aryanzz:update-install-failed",{detail:{version}}));
  if(ui){
   ui.bar.hidden=false;
   ui.bar.style.display="flex";
   ui.button.disabled=false;
   if(ui.snoozeButton)ui.snoozeButton.disabled=false;
   ui.button.textContent="Coba lagi";
   ui.button.style.opacity="1";
   ui.status.textContent=message;
  }
 }
}
async function releaseDetailsForVersion(version){
 try{
  const response=await fetch("/release-notes.json?update="+encodeURIComponent(version),{
   cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(7000)
  });
  if(!response.ok)return [];
  const feed=await response.json();
  return (Array.isArray(feed?.notes)?feed.notes:[])
   .filter(item=>item?.automatic===true)
   .slice(0,8)
   .map(item=>{
    const title=String(item.title||"Pembaruan website").slice(0,90);
    const body=String(item.body||"").slice(0,150);
    const affected=(Array.isArray(item.details)?item.details:[])
     .find(line=>/^Fitur terdampak:/i.test(String(line)));
    const feature=String(affected||"").replace(/^Fitur terdampak:\s*/i,"").slice(0,100);
    return (title+(body?": "+body:"")+(feature?" Fungsi terkait: "+feature:"")).slice(0,350);
   });
 }catch{return []}
}
async function checkVersion(){
 if(checking||updating||document.visibilityState==="hidden")return;
 const now=Date.now();
 if(now-lastVersionCheck<CHECK_EVERY_MS)return;
 lastVersionCheck=now;
 checking=true;
 try{
  const response=await fetch("/api/health?version_check="+now,{cache:"no-store",credentials:"same-origin"});
  if(!response.ok)return;
  const data=await response.json();
  const latest=String(data?.buildId||"").trim();
  if(!/^\d+\.\d+\.\d+$/.test(latest))return;
  if(latest===localVersion){cleanUpdateParameters();return;}
  const details=await releaseDetailsForVersion(latest);
  notifyUpdate("update","Pembaruan ARYANZZ "+latest+" tersedia",
   "Versi baru siap dipasang. Buka pusat notifikasi untuk membaca apa yang diperbaiki, fungsi yang terdampak, lalu pilih Pasang pembaruan.",
   "available-action-"+latest,
   details.length?details:["Catatan perubahan dan fungsi yang diperbarui akan ditampilkan di pusat notifikasi."],
   {type:"update-install",version:latest,label:"Pasang pembaruan"});
  if(currentNotice)currentNotice.version=latest;
 }catch{}finally{checking=false}
}
window.addEventListener("aryanzz:update-install",event=>{
 const version=String(event.detail?.version||"");
 if(!/^\d+\.\d+\.\d+$/.test(version)||version===localVersion)return;
 if(updating)return;
 notifyUpdate("update","Pemasangan pembaruan dimulai","Versi "+version+" sedang dipasang. Unduhan yang sedang berjalan akan diselesaikan sebelum halaman dimuat ulang.","installing-"+version,["Pemasangan berlangsung di latar belakang; tidak ada popup yang menutupi halaman."]);
 void startUpdate(version);
});
window.addEventListener("load",checkVersion,{once:true});
window.addEventListener("focus",checkVersion);
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible")checkVersion();
});
window.setInterval(checkVersion,CHECK_EVERY_MS);
// Pembaruan hanya dicek berkala ketika halaman terlihat; tidak memasang paksa.
// Pemasangan otomatis dimulai hanya setelah pilihan pengguna.
// No 90-second polling or forced full-reinstall on page load.
})();
