(()=>{
"use strict";
const localVersion=String(document.querySelector('meta[name="aryanzz-build-id"]')?.content||"").trim();
const CHECK_EVERY_MS=20*60*1000;
// Production opts into quiet automatic updates. Older/manual fixture documents
// retain their former behavior until the network serves the new document.
const automatic=document.documentElement.dataset.aryUpdateMode==="automatic";
let quietTimer=0,lastInteraction=0;
if(automatic)for(const event of ["pointerdown","keydown","input","touchstart","scroll"])window.addEventListener(event,()=>{lastInteraction=Date.now()},{capture:true,passive:true});
function automaticBusy(){
 if(!automatic)return false;
 return Date.now()-lastInteraction<8000||[...document.querySelectorAll('dialog[open],[role="dialog"]:not([hidden])')].some(el=>el.getClientRects().length>0);
}
function deferQuietCheck(delay=20000){
 if(!automatic||quietTimer)return;
 quietTimer=setTimeout(()=>{quietTimer=0;void checkVersion(true)},delay);
}

let SW;try{SW=navigator.serviceWorker}catch{}
const VALID=/^\d+\.\d+\.\d+$/;
const PENDING_KEY="aryanzz:update-pending:v1",PENDING_TTL=24*60*60*1000;
let pendingUi="";
function readPending(){
 try{
  const raw=localStorage.getItem(PENDING_KEY);
  if(!raw||raw.length>200)return null;
  const x=JSON.parse(raw),now=Date.now();
  if(!x||typeof x.version!=="string"||x.version.length>44||!VALID.test(x.version)||
   !Number.isSafeInteger(x.started)||x.started>now+5000||x.started<now-PENDING_TTL)return null;
  return {version:x.version,started:x.started};
 }catch{return null;}
}
function savePending(version,started=Date.now()){
 try{localStorage.setItem(PENDING_KEY,JSON.stringify({version,started}));}catch{}
}
function clearPending(version){
 try{if(readPending()?.version===version)localStorage.removeItem(PENDING_KEY);}catch{}
}
const RELOAD_KEY="aryanzz:update-reload-target:v2";
let lastVersionCheck=0,checking=false,install=null,latest=null,phase="",progress=null,refresh=null;
const emit=(event,detail)=>window.dispatchEvent(new CustomEvent("aryanzz:"+event,{detail}));
function notifyUpdate(type,title,body,id,details,action){
 if(automatic)return; // no release, maintenance, success or failure announcements
 try{
  const info={type,title,body,id,date:new Date().toLocaleString("id-ID"),details,action};
  if(window.ARYANZZNotifications?.add)window.ARYANZZNotifications.add(type,title,body,info);
  else emit("update-activity",info);
 }catch{}
}
function newer(a,b){
 if(!VALID.test(a)||!VALID.test(b))return false;
 const x=a.split(".").map(Number),y=b.split(".").map(Number);
 return x.some((n,i)=>n>y[i]&&x.slice(0,i).every((v,j)=>v===y[j]));
}
function publish(next,data={}){
 phase=next;
 progress={...progress,...data,phase:next,version:data.version||install?.version||latest?.buildId||"",totalBytes:data.totalBytes??latest?.totalBytes??0};
 emit("update-state",progress);
}
function clearLocalUpdateUrl(){
 const url=new URL(location.href);let dirty=false;
 for(const k of ["aryanzz_update","aryanzz_attempt","aryanzz_refresh"]){
  if(url.searchParams.has(k)){url.searchParams.delete(k);dirty=true;}
 }
 if(dirty)history.replaceState(null,"",url.pathname+url.search+url.hash);
}
function releaseMarker(next){
 try{
  if(next===null){sessionStorage.removeItem(RELOAD_KEY);return "";}
  if(next!==undefined){sessionStorage.setItem(RELOAD_KEY,next);return next;}
  return sessionStorage.getItem(RELOAD_KEY)||"";
 }catch{return "";}
}
function protectedActivity(){
 try{
  const state=window.ARYANZZDownloadState;
  if(state?.active||state?.isActive?.()||document.documentElement.dataset.aryanzzDownloadActive==="true")return true;
  if(Array.from(document.querySelectorAll("audio,video")).some(el=>!el.paused&&!el.ended))return true;
  // Hiding Home does not stop its mounted cross-origin players or curated
  // conversion. Respect their own close/active state, not layout visibility.
  if(Array.from(document.querySelectorAll(".ary-inline-official-stage iframe,iframe.youtube-embed-frame,iframe.ary-playlist-player"))
    .some(frame=>!frame.hidden&&!frame.closest(".ary-inline-official-stage")?.hidden))return true;
  if(document.querySelector(".ary-curated-sintel progress:not([hidden])"))return true;
  if(Array.from(document.querySelectorAll("progress,[aria-busy=true],[data-aryanzz-update-busy=true],[role=progressbar].is-indeterminate")).some(el=>{
   if(el.closest("#aryNotifications")||!el.getClientRects().length||el.matches(".is-idle,.is-error,.is-complete"))return false;
   if(el.tagName==="PROGRESS")return !el.hasAttribute("value")||(el.value>0&&el.value<el.max);
   return true;
  }))return true;
  // Never reload a live edit, even if it has no enclosing form.
  return Array.from(dirtyInputs).some(el=>el.isConnected&&changedInput(el));
 }catch{return true;}
}
const dirtyInputs=new Set();
function changedInput(el){
 if(el.isContentEditable)return true;
 if(el.type==="checkbox"||el.type==="radio")return el.checked!==el.defaultChecked;
 if(el.type==="file")return (el.files?.length||0)>0;
 if(el.tagName==="SELECT")return Array.from(el.options).some((o,i)=>o.selected!==(o.defaultSelected||(!el.multiple&&i===0&&!Array.from(el.options).some(q=>q.defaultSelected))));
 return "value" in el&&el.value!==el.defaultValue;
}
function protectInput(event){
 if(!event.isTrusted)return;
 const el=event.target;
 if(el?.matches?.("input,textarea,select,[contenteditable]")&&!el.closest("#aryNotifications")){
  if(changedInput(el))dirtyInputs.add(el);else dirtyInputs.delete(el);
 }
}
document.addEventListener("input",protectInput,true);
document.addEventListener("change",protectInput,true);
function workerIsOurs(worker){
 try{const url=new URL(worker?.scriptURL);return url.origin===location.origin&&url.pathname==="/sw.js";}catch{return false;}
}
function workerTargets(worker,version){
 return workerIsOurs(worker)&&new URL(worker.scriptURL).searchParams.get("v")===version;
}
function ownsRegistration(reg){
 try{return new URL(reg.scope).href===new URL("/",location.origin).href;}catch{return false;}
}
function readWorker(worker){
 if(!workerIsOurs(worker)||typeof MessageChannel==="undefined")return Promise.resolve(null);
 return new Promise(resolve=>{
  const channel=new MessageChannel();
  const finish=data=>{clearTimeout(timer);channel.port1.close();resolve(data?.type==="ARYANZZ_SW_VERSION"?data:null);};
  const timer=setTimeout(()=>finish(null),2500);
  channel.port1.onmessage=event=>finish(event.data);
  try{worker.postMessage({type:"ARYANZZ_GET_VERSION"},[channel.port2]);}catch{finish(null);}
 });
}
async function latestManifest(){
 const response=await fetch("/release-manifest.json?latest="+Date.now(),{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("Versi terbaru belum bisa diperiksa. Periksa koneksi.");
 const m=await response.json();
 if(!VALID.test(String(m?.buildId||""))||!Array.isArray(m.files)||!m.files.length||!Number.isSafeInteger(m.totalBytes)||m.totalBytes<=0||
  m.files.some(f=>!f||!Number.isSafeInteger(f.bytes)||f.bytes<0||typeof f.url!=="string"||!f.url.startsWith("/")||f.url.startsWith("//")||!/^[a-f0-9]{64}$/.test(f.sha256||""))||
  new Set(m.files.map(f=>f.url)).size!==m.files.length||m.files.reduce((sum,f)=>sum+f.bytes,0)!==m.totalBytes)
  throw Error("Daftar versi terbaru belum dapat diverifikasi.");
 return m;
}
function announceLatest(){
 if(latest)emit("update-latest",{version:latest.buildId,localVersion,totalBytes:latest.totalBytes,pendingVersion:pendingUi});
}
function setPendingUi(version){
 if(pendingUi!==version){pendingUi=version;announceLatest();}
}
function confirmLatest(m){
 const changed=latest?.buildId!==m.buildId;latest=m;
 if(changed&&!install){progress=null;phase="";pendingUi="";}
 announceLatest();
}
function completeCurrent(version){
 refresh=null;clearPending(version);setPendingUi("");releaseMarker(null);clearLocalUpdateUrl();
 window.dispatchEvent(new CustomEvent("aryanzz:update-installed",{detail:{version}}));
 notifyUpdate("update","Pembaruan ARYANZZ selesai","Versi "+version+" aktif pada halaman ini. Lihat rincian perubahan di pusat notifikasi.","installed-"+version,["Versi halaman dan service worker aktif telah diperiksa."]);
 publish("current",{version,verifiedBytes:latest?.totalBytes??0});
}
async function safeRefresh(version){
 // Activation may finish in another tab while a download or document is
 // open. Quiet automatic reloads are permitted only when every local
 // protection check is clear and the user has been idle.
 if(automatic&&releaseMarker()===version)return;
 if(refresh?.version===version)return;
 const job={version};refresh=job;
 try{
  if(protectedActivity()||automaticBusy()||document.visibilityState==="hidden"||navigator.onLine===false){
   deferQuietCheck();
   publish("reload-needed",{version,verifiedBytes:latest?.totalBytes??0,message:"Selesaikan unduhan, pemutaran, atau isian sebelum memuat ulang."});return;
  }
  const active=await readWorker(SW?.controller);
  if(refresh!==job||active?.buildId!==version||active.releaseVerified!==true)return;
  const now=await latestManifest();confirmLatest(now);
  if(now.buildId!==version){void showAvailable(now);return;}
  if(refresh!==job||protectedActivity()||automaticBusy()||document.visibilityState==="hidden"||navigator.onLine===false){
   deferQuietCheck();
   publish("reload-needed",{version,verifiedBytes:latest?.totalBytes??0,message:"Halaman sedang digunakan. Muat ulang setelah selesai."});return;
  }
  releaseMarker(version);
  const next=new URL(location.href);
  next.searchParams.set("aryanzz_refresh",version);
  location.replace(next.href);
 }catch{publish("reload-needed",{version,verifiedBytes:latest?.totalBytes??0,message:"Koneksi belum stabil. Coba muat ulang lagi."});deferQuietCheck(60000);}
 finally{if(refresh===job)refresh=null;}
}
function stopInstall(){
 const job=install;install=null;
 if(job){clearTimeout(job.slowTimer);clearTimeout(job.pollTimer);job.reg?.removeEventListener("updatefound",job.onUpdate);}
}
async function acknowledgeActive(version,explicitReload=false){
 const controller=SW?.controller;
 if(controller?.state!=="activated"||!workerTargets(controller,version))return false;
 const active=await readWorker(controller);
 if(active?.buildId!==version||active.releaseVerified!==true||SW.controller!==controller)return false;
 if(install?.version===version)stopInstall();
 if(version===localVersion){
  if(readPending()?.version===version||pendingUi===version||releaseMarker()===version||new URL(location.href).searchParams.get("aryanzz_refresh")===version||phase==="ready"||phase==="held")completeCurrent(version);
 }else if(newer(version,localVersion)){
  if(pendingUi!==version)pendingNotice(latest);
  if(phase!=="reload-needed")publish("reload-needed",{version,verifiedBytes:latest?.totalBytes??0});
  if(explicitReload||automatic)await safeRefresh(version);
 }
 return true;
}
function failInstall(job,message){
 if(job!==install)return;
 stopInstall();
 const offline=navigator.onLine===false;
 publish(offline?"paused":"error",{version:job.version,message});
 if(!offline)notifyUpdate("fix","Pembaruan ARYANZZ belum selesai",message,"update-failed-"+job.version,["Buka kartu versi terbaru untuk memilih Pasang pembaruan lagi."]);
 emit("update-install-failed",{version:job.version});
 deferQuietCheck(60000);
}
async function followWorker(job){
 if(job!==install)return;
 if(await acknowledgeActive(job.version)||job!==install)return;
 const r=job.reg;
 const worker=[r?.waiting,r?.installing].find(w=>workerTargets(w,job.version));
 if(worker){
  job.seen=worker;
  if(workerTargets(r.waiting,job.version)){
   if(Date.now()-job.waitingChecked>=20000){
    job.waitingChecked=Date.now();
    try{
     const now=await latestManifest();
     if(job!==install)return;
     if(now.buildId!==job.version){stopInstall();confirmLatest(now);void showAvailable(now);return;}
    }catch{}
   }
   const state=await readWorker(r.waiting);
   if(job!==install)return;
   if(state?.buildId===job.version&&state.releaseVerified===true){
    publish("waiting",{version:job.version,verifiedBytes:latest.totalBytes});
    if(!protectedActivity())try{r.waiting?.postMessage({type:"ARYANZZ_SKIP_WAITING",buildId:job.version});}catch{}
   }
  }
  const snapshot=await readWorker(worker);
  if(job===install&&snapshot?.buildId===job.version&&snapshot.progress)applyProgress(snapshot.progress,job.version);
 }
 if(job!==install)return;
 if((job.seen?.state==="redundant"||Date.now()-job.started>95000)&&!worker){
  if(await acknowledgeActive(job.version)||job!==install)return;
  failInstall(job,"Pemasangan terhenti. File yang sudah diperiksa akan digunakan kembali.");return;
 }
 job.pollTimer=setTimeout(()=>void followWorker(job),3500);
}
function applyProgress(data,version){
 if(version!==latest?.buildId||!["start","download","staged","ready","error"].includes(data.phase))return;
 const info={version,verifiedBytes:Math.max(0,Number(data.verifiedBytes)||0),downloadedBytes:Math.max(0,Number(data.downloadedBytes)||0),
  totalFiles:Number(data.totalFiles)||0,fileIndex:Number(data.fileIndex)||0,currentFile:String(data.currentFile||"").slice(0,100)};
 if(data.phase==="error"&&install?.version===version){
  failInstall(install,String(data.error||"Pemasangan belum selesai.").slice(0,160));return;
 }
 if(["ready","held","current","reload-needed"].includes(phase))return;
 if(data.phase==="staged"||data.phase==="ready")publish("waiting",info);
 else if(data.phase!=="error")publish("download",info);
}
SW?.addEventListener("message",event=>{
 const data=event.data||{};
 if(data.type==="ARYANZZ_CAN_ACTIVATE"&&workerIsOurs(event.source)&&event.ports?.[0]){
  const safe=data.buildId===latest?.buildId&&!protectedActivity();
  event.ports[0].postMessage({safe,buildId:data.buildId});
  return;
 }
 if(data.type==="ARYANZZ_UPDATE_PROGRESS"&&workerIsOurs(event.source)&&data.buildId===latest?.buildId&&
  install?.version===data.buildId)applyProgress(data,data.buildId);
});
SW?.addEventListener("controllerchange",()=>{
 const controller=SW.controller;
 if(!workerIsOurs(controller))return;
 const confirm=async()=>{
  if(SW.controller!==controller||controller.state!=="activated")return;
  const worker=await readWorker(controller);
  if(!worker?.releaseVerified||!VALID.test(worker.buildId))return;
  try{
   const now=await latestManifest();confirmLatest(now);
   if(worker.buildId===now.buildId)await acknowledgeActive(now.buildId);
  }catch{}
 };
 if(controller.state==="activated")void confirm();
 else controller.addEventListener("statechange",confirm,{once:true});
});
function pendingNotice(m){
 setPendingUi(m.buildId);
 notifyUpdate("update","Pembaruan ARYANZZ "+m.buildId+" tersedia",
  "Lanjutkan pemasangan versi terbaru. Muat ulang hanya setelah kamu memilihnya.",
  "available-action-"+m.buildId,["Status pemasangan ini tetap bisa diperiksa setelah halaman dimuat ulang."],
  {type:"update-install",version:m.buildId,label:"Pasang pembaruan"});
}
function newInstall(version,started=Date.now()){
 const job={version,started,reg:null,seen:null,slowTimer:0,pollTimer:0,waitingChecked:0,onUpdate:null};
 install=job;
 job.slowTimer=setTimeout(()=>{
  if(install===job&&phase!=="waiting")publish("slow",{version});
 },90000);
 return job;
}
function attachInstall(job,r){
 job.reg=r;
 job.seen=[r.waiting,r.installing].find(w=>workerTargets(w,job.version));
 job.onUpdate=()=>{job.seen=[r.waiting,r.installing].find(w=>workerTargets(w,job.version))||job.seen;};
 r.addEventListener("updatefound",job.onUpdate);
 void followWorker(job);
}
async function recoverPending(m,{offerRetry=true}={}){
 if(install||!(m.buildId===localVersion||newer(m.buildId,localVersion)))return false;
 const remembered=readPending();
 const hadIntent=remembered?.version===m.buildId;
 const r=await SW?.getRegistration("/").catch(()=>null);
 if(install||latest?.buildId!==m.buildId)return !!install;
 const owns=ownsRegistration(r);
 const worker=owns&&[r.waiting,r.installing].find(w=>workerTargets(w,m.buildId));
 const incumbent=owns&&workerIsOurs(r.active)&&!workerTargets(r.active,m.buildId);
 if(worker&&(hadIntent||incumbent)){
  // A matching registration allows observation, not completion. Wait for
  // the worker's verified staging proof before showing 99%.
  const started=hadIntent?remembered.started:Date.now();
  savePending(m.buildId,started);
  const job=newInstall(m.buildId,started);
  pendingNotice(m);
  publish("download",{version:m.buildId,verifiedBytes:0,downloadedBytes:0,totalFiles:m.files.length});
  attachInstall(job,r);return true;
 }
 if(hadIntent&&offerRetry){
  if(await acknowledgeActive(m.buildId))return true;
  pendingNotice(m);
  publish("paused",{version:m.buildId,verifiedBytes:0,downloadedBytes:0,message:"Pemasangan sebelumnya belum selesai. Coba lagi saat tidak sedang mengunduh, memutar, atau mengisi formulir."});
  return true;
 }
 return false;
}
async function startUpdate(requested){
 if(install||phase==="checking-install")return;
 if(automatic&&(protectedActivity()||automaticBusy()||document.visibilityState==="hidden"||navigator.onLine===false)){deferQuietCheck();return;}
 if(phase==="reload-needed"&&!automatic){releaseMarker(null);clearLocalUpdateUrl();}
 publish("checking-install",{version:requested,message:"",verifiedBytes:0,downloadedBytes:0,fileIndex:0,totalFiles:0});
 try{
  const m=await latestManifest();confirmLatest(m);
  if(m.buildId!==requested){phase="";void showAvailable(m);return;}
  if(!SW){publish("error",{version:m.buildId,message:"Browser ini tidak mendukung pemasangan offline."});return;}
  if(await acknowledgeActive(m.buildId,true))return;
  if(await recoverPending(m,{offerRetry:false}))return;
  const hadIntent=readPending()?.version===m.buildId;
  if(!newer(m.buildId,localVersion)&&!(m.buildId===localVersion&&hadIntent)){phase="";return;}
  if(hadIntent&&protectedActivity()){
   pendingNotice(m);
   publish("paused",{version:m.buildId,message:"Selesaikan unduhan, pemutaran, atau isian sebelum mencoba lagi."});return;
  }
  savePending(m.buildId);
  const job=newInstall(m.buildId);
  pendingNotice(m);
  publish("download",{version:job.version,message:"",verifiedBytes:0,downloadedBytes:0,fileIndex:0,totalFiles:m.files.length});
  const r=await SW.register("/sw.js?v="+encodeURIComponent(job.version),{scope:"/",updateViaCache:"none"});
  if(job!==install)return;
  if(!ownsRegistration(r)){failInstall(job,"Cakupan pemasangan tidak cocok dengan situs.");return;}
  attachInstall(job,r);
 }catch(error){
  const message=String(error?.message||"Hubungkan perangkat lalu coba lagi.").slice(0,160);
  if(install)failInstall(install,message);
  else {publish(navigator.onLine===false?"paused":"error",{version:latest?.buildId||requested,message});deferQuietCheck(60000);}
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
const MAINTENANCE_STATE_KEY="aryanzz:maintenance-state:v1";
function readMaintenanceState(){
 try{const value=JSON.parse(localStorage.getItem(MAINTENANCE_STATE_KEY)||"null");return value&&typeof value==="object"?value:{active:false,id:""}}catch{return {active:false,id:""}}
}
function writeMaintenanceState(value){try{localStorage.setItem(MAINTENANCE_STATE_KEY,JSON.stringify(value))}catch{}}
function checkMaintenance(data){
 const current=data?.maintenance&&typeof data.maintenance==="object"?data.maintenance:{};
 const active=current.active===true,previous=readMaintenanceState();
 if(active){
  const id=String(current.id||current.startsAt||current.message||"active").slice(0,100);
  if(!previous.active||previous.id!==id){
   const message=String(current.message||"Beberapa layanan sedang dipelihara. Layanan yang tidak terdampak tetap dapat digunakan.").slice(0,300);
   const details=["Status pemeliharaan berasal dari konfigurasi server ARYANZZ.",current.startsAt?"Mulai: "+String(current.startsAt).slice(0,40):"Waktu mulai tidak ditentukan.",current.endsAt?"Perkiraan selesai: "+String(current.endsAt).slice(0,40):"Waktu selesai belum ditentukan."];
   notifyUpdate("maintenance","Pemeliharaan ARYANZZ berlangsung",message,"maintenance-start-"+id,details);
  }
  writeMaintenanceState({active:true,id});
 }else if(previous.active){
  notifyUpdate("maintenance","Pemeliharaan ARYANZZ selesai","Status server menyatakan pemeliharaan telah berakhir. Periksa kembali layanan yang sebelumnya terdampak.","maintenance-end-"+String(previous.id||"unknown"),["Pemeriksaan ini berasal dari status server ARYANZZ.","Jika halaman masih bermasalah, muat ulang dan periksa koneksi."]);
  writeMaintenanceState({active:false,id:""});
 }
}
async function showAvailable(m){
 if(m.buildId!==latest?.buildId||!newer(m.buildId,localVersion)||install)return;
 if(automatic){void startUpdate(m.buildId);return;}
 publish("available",{version:m.buildId,verifiedBytes:0,downloadedBytes:0,fileIndex:0,totalFiles:m.files.length,message:""});
 const details=await releaseDetailsForVersion(m.buildId);
 if(m.buildId!==latest?.buildId||install||phase!=="available")return;
 notifyUpdate("update","Pembaruan ARYANZZ "+m.buildId+" tersedia",
  "Versi terbaru untuk situs ini. Pasang saat koneksi stabil.",
  "available-action-"+m.buildId,details.length?details:["Rincian versi tersedia setelah tersinkron."],
  {type:"update-install",version:m.buildId,label:"Pasang pembaruan"});
}
// A fresh network HTML document can already match the newest release while
// the previous service worker remains active (e.g. an interrupted cache
// install). Repair that mismatch without asking the user to wipe storage.
// Respect explicit pending/retry UI and do not interrupt an active edit.
let repairTimer=0;
async function repairCurrentWorker(m){
 if(!SW||m.buildId!==localVersion||(!automatic&&readPending()?.version===m.buildId))return false;
 const reg=await SW.getRegistration("/").catch(()=>null);
 if(!ownsRegistration(reg))return false;
 const incumbent=SW.controller||reg.active;
 if(!workerIsOurs(incumbent)||workerTargets(incumbent,m.buildId))return false;
 if(protectedActivity()||automaticBusy()||document.visibilityState==="hidden"||navigator.onLine===false){
  if(!repairTimer)repairTimer=setTimeout(()=>{repairTimer=0;void checkVersion(true);},15000);
  return true;
 }
 clearTimeout(repairTimer);repairTimer=0;
 savePending(m.buildId);
 void startUpdate(m.buildId);
 return true;
}
async function checkVersion(force=false){
 if(checking||install||phase==="checking-install"||document.visibilityState==="hidden")return;
 const now=Date.now();
 if(force!==true&&now-lastVersionCheck<CHECK_EVERY_MS)return;
 lastVersionCheck=now;checking=true;
 emit("update-check-state",{phase:"checking"});
 try{
  const m=await latestManifest();confirmLatest(m);
  emit("update-check-state",{phase:"success",version:m.buildId});
  void fetch("/api/health?version_check="+now,{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(8000)})
    .then(r=>r.ok?r.json():null).then(data=>{if(data)checkMaintenance(data);}).catch(()=>{});
  if(await acknowledgeActive(m.buildId)||await recoverPending(m,{offerRetry:!automatic}))return;
  if(await repairCurrentWorker(m))return;
  if(newer(m.buildId,localVersion)){
   if(automatic||!["error","paused","reload-needed"].includes(phase))void showAvailable(m);
  }else if(m.buildId===localVersion&&releaseMarker()!==m.buildId){clearLocalUpdateUrl();}
 }catch{emit("update-check-state",{phase:"error"});deferQuietCheck(60000);}finally{checking=false;}
}
window.addEventListener("aryanzz:update-install",event=>{
 const version=String(event.detail?.version||"");
 if(VALID.test(version))void startUpdate(version);
});
window.addEventListener("aryanzz:update-check",()=>void checkVersion(true));
window.addEventListener("aryanzz:update-state-request",()=>{announceLatest();if(progress)emit("update-state",progress);});
window.addEventListener("load",checkVersion,{once:true});
window.addEventListener("focus",checkVersion);
window.addEventListener("online",()=>void checkVersion(true));
window.addEventListener("offline",()=>{if(install&&phase!=="waiting")publish("slow",{version:install.version});});
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible")void checkVersion(automatic&&Date.now()-lastVersionCheck>=20000);
});
window.setInterval(checkVersion,CHECK_EVERY_MS);
})();
