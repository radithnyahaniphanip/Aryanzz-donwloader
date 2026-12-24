/* Local utility workspaces. No proxy, upload or automatic camera permission. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const input=$("siteUrl"),check=$("checkSite"),output=$("siteResult");
if(input&&check&&output){
 let request=null,sequence=0;
 const publicHost=host=>{
  const h=host.toLowerCase().replace(/\.$/,"");
  // Avoid contacting private/local addresses or single-label hostnames.
  if(!h.includes(".")||h.endsWith(".local")||h.endsWith(".localhost")||h.endsWith(".internal"))return false;
  if(/^\d+(?:\.\d+){3}$/.test(h)){
   const [a,b,c]=h.split(".").map(Number);return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19)||a===192&&b===0&&(c===0||c===2)||a===198&&b===51&&c===100||a===203&&b===0&&c===113);
  }
  return !h.startsWith("[")&&!h.includes(":");
 };
 function reset(){sequence++;request?.abort();request=null;output.replaceChildren();output.hidden=true;check.disabled=false;check.textContent="Periksa";}
 input.addEventListener("input",reset);
 async function inspect(){
  reset();const run=sequence;output.hidden=false;let url;
  try{
   const raw=input.value.trim();if(!raw||/[\u0000-\u0020]/.test(raw))throw Error("Masukkan URL tanpa spasi.");
   url=new URL(/^[a-z][a-z\d+.-]*:/i.test(raw)?raw:"https://"+raw);
   if(!["https:","http:"].includes(url.protocol)||!url.hostname||url.username||url.password)throw Error("Gunakan alamat HTTP/HTTPS tanpa nama pengguna atau kata sandi.");
  }catch(error){output.append(make("strong","Alamat tidak valid"),make("p",error.message||"Masukkan alamat website yang valid."));return;}
  const title=make("strong","Format URL valid");const host=make("p",url.origin);const info=make("p","");
  const link=make("a","Buka website ↗");link.href=url.href;link.rel="noopener noreferrer";link.target="_blank";link.className="tag";
  output.append(title,host,info,link);
  if(!publicHost(url.hostname)){info.textContent="Alamat lokal/pribadi: format valid, akses jaringan tidak diuji.";return;}
  if(url.protocol!=="https:"){info.textContent="Alamat HTTP tidak dienkripsi; pemeriksaan jaringan dari halaman HTTPS tidak dijalankan.";return;}
  request=new AbortController();const controller=request;check.disabled=true;check.textContent="Memeriksa…";info.textContent="Memeriksa respons HTTP tanpa mengirim kredensial…";
  const begin=performance.now();const timeout=setTimeout(()=>controller.abort(),8000);
  try{
   // A browser-only HEAD request; no proxy, no cookies, no referrer, no redirects.
   const response=await fetch(url.href,{method:"HEAD",mode:"cors",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal});
   if(run!==sequence)return;
   const ms=Math.max(0,Math.round(performance.now()-begin));
   if(response.status===405||response.status===501)info.textContent="Server merespons HTTP "+response.status+", tetapi metode HEAD tidak didukung. Waktu respons "+ms+" ms.";
   else info.textContent="Respons HTTP "+response.status+" · "+ms+" ms. "+(response.ok?"Respons berhasil diterima.":"Server merespons dengan status tersebut.");
  }catch(error){if(run===sequence)info.textContent=controller.signal.aborted?"Pemeriksaan melewati batas waktu. Situs belum tentu tidak aktif.":"Respons tidak dapat dibaca browser (CORS, pengalihan, atau jaringan). Situs belum tentu tidak aktif.";}
  finally{clearTimeout(timeout);if(run===sequence){request=null;check.disabled=false;check.textContent="Periksa";}}
 }
 check.addEventListener("click",inspect);input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();void inspect();}});
 document.addEventListener("aryanzz:panel-opened",e=>{if(e.detail?.panelId!=="checker"&&request)reset();});
 window.addEventListener("pagehide",reset);
}
const panel=$("heart"),video=$("camera"),start=$("camStart"),stopButton=$("camStop"),capture=$("camCapture"),facing=$("camFacing"),status=$("heartResult"),stage=$("camPlaceholder"),resolution=$("camResolution"),snap=$("camSnapshot"),preview=$("camSnapshotImage"),save=$("camDownload"),discard=$("camDiscard");
if(![panel,video,start,stopButton,capture,facing,status,stage,resolution,snap,preview,save,discard].every(Boolean))return;
let stream=null,generation=0,photoUrl="",pending=false;
const visible=()=>!panel.hidden&&panel.classList.contains("active")&&!document.hidden;
function clearPhoto(){if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl="";preview.removeAttribute("src");save.removeAttribute("href");snap.hidden=true;}
function state(){const live=!!stream&&stream.getVideoTracks().some(t=>t.readyState==="live");start.hidden=live||pending;start.disabled=pending;stopButton.hidden=!live&&!pending;facing.disabled=live||pending;video.hidden=!live;stage.hidden=live;capture.disabled=!live||video.readyState<2||!video.videoWidth||!video.videoHeight;resolution.textContent=live&&video.videoWidth?video.videoWidth+" × "+video.videoHeight+" px":"—";}
function stop(message,clear=false){generation++;pending=false;const old=stream;stream=null;old?.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;state();if(clear)clearPhoto();if(message)status.textContent=message;}
async function activate(){
 if(!visible()||pending||stream)return;
 if(!navigator.mediaDevices?.getUserMedia){status.textContent="Kamera tidak tersedia. Gunakan browser yang mendukung kamera dan HTTPS.";return;}
 clearPhoto();const run=++generation;pending=true;state();status.textContent="Menunggu izin kamera…";
 try{
  const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing.value},width:{ideal:1280},height:{ideal:720}},audio:false});
  if(run!==generation||!visible()){opened.getTracks().forEach(t=>t.stop());if(run===generation)stop("Kamera dihentikan karena ruang kerja tidak aktif.",true);return;}
  stream=opened;pending=false;video.srcObject=stream;state();
  for(const track of opened.getVideoTracks())track.addEventListener("ended",()=>{if(stream===opened)stop("Kamera tidak lagi tersedia.");},{once:true});
  await video.play();if(run!==generation||stream!==opened)return;
  state();status.textContent="Kamera aktif · foto diproses di perangkat ini saja.";
 }catch(error){if(run!==generation)return;stop(error.name==="NotAllowedError"?"Izin kamera ditolak. Aktifkan izin browser untuk mencoba lagi.":error.name==="NotFoundError"?"Kamera tidak ditemukan pada perangkat.":"Kamera tidak dapat diaktifkan. Periksa izin dan perangkat.");}
}
for(const event of ["loadedmetadata","loadeddata","playing","resize"])video.addEventListener(event,state);
start.addEventListener("click",activate);stopButton.addEventListener("click",()=>stop("Kamera dihentikan."));
capture.addEventListener("click",()=>{
 if(capture.disabled||!stream||!visible())return;const run=generation;
 const canvas=document.createElement("canvas");const w=video.videoWidth,h=video.videoHeight,scale=Math.min(1,4096/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 try{const ctx=canvas.getContext("2d");if(!ctx)throw Error();ctx.drawImage(video,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{
  if(run!==generation||!visible())return;
  if(!blob||!blob.size){status.textContent="Foto tidak dapat dibuat. Coba lagi.";return;}
  clearPhoto();photoUrl=URL.createObjectURL(blob);preview.src=photoUrl;save.href=photoUrl;save.download="aryanzz-foto-"+Date.now()+".png";snap.hidden=false;status.textContent="Foto siap · "+canvas.width+" × "+canvas.height+" px · PNG lokal.";
 },"image/png");}catch{status.textContent="Foto tidak dapat dibuat. Coba lagi.";}
});
discard.addEventListener("click",()=>{clearPhoto();status.textContent=stream?"Foto dihapus. Kamera masih aktif.":"Foto dihapus.";});
function suspend(){if(stream||pending||photoUrl)stop("Kamera dihentikan saat meninggalkan ruang kerja.",true);}
document.addEventListener("aryanzz:panel-opened",e=>{if(e.detail?.panelId!=="heart")suspend();});
document.addEventListener("visibilitychange",()=>{if(document.hidden)suspend();});
window.addEventListener("pagehide",suspend);
new MutationObserver(()=>{if(!visible())suspend();}).observe(panel,{attributes:true,attributeFilter:["class","hidden","aria-hidden"]});
state();
})();
