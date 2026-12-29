// SW policy is enabled only by the serving Worker. The local proof is an
// offline usability hint, not age verification or an authentication token.
const AGE_GATE_REQUIRED=false;
const AGE_PROOF_CACHE="aryanzz-age-eligibility-v1",AGE_PROOF_PATH="/__aryanzz-age-proof";
async function saveAgeProof(expiry){
 try{const cache=await caches.open(AGE_PROOF_CACHE);const key=new URL(AGE_PROOF_PATH,self.location.origin).href;
 if(Number(expiry)>Date.now())await cache.put(key,new Response(String(expiry)));else await cache.delete(key);}catch{}
}
async function hasAgeProof(){
 try{const cache=await caches.open(AGE_PROOF_CACHE);const response=await cache.match(new URL(AGE_PROOF_PATH,self.location.origin).href);return !!response&&Number(await response.text())>Date.now();}catch{return false;}
}
async function refreshAgeProof(){
 if(!AGE_GATE_REQUIRED)return true;
 try{
  const response=await fetch(new URL("/api/age/status",self.location.origin),{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(4000)});
  if(response.ok){const data=await response.json();await saveAgeProof(data.expiresAt);return data.eligible===true&&Number(data.expiresAt)>Date.now();}
  if(response.status===403||response.status===428){await saveAgeProof(0);return false;}
 }catch{}
 return hasAgeProof();
}
const CACHE="aryanzz-build-__ARYANZZ_VERSION__";
const BUILD_ID="__ARYANZZ_VERSION__";
const RELEASE_CHANNEL="V2";
const SHELL=["/ai-chat-modern.css?v=__ARYANZZ_VERSION__","/world-chat.css?v=__ARYANZZ_VERSION__","/ai-tools-catalog.js?v=__ARYANZZ_VERSION__","/ai-chat-intent.js?v=__ARYANZZ_VERSION__","/ai-rich-text.js?v=__ARYANZZ_VERSION__","/ai-formula-poster.js?v=__ARYANZZ_VERSION__","/ai-auto-artifacts.js?v=__ARYANZZ_VERSION__","/ai-photo-enhance.js?v=__ARYANZZ_VERSION__","/ai-local-media.js?v=__ARYANZZ_VERSION__","/ai-studio.js?v=__ARYANZZ_VERSION__","/world-chat.js?v=__ARYANZZ_VERSION__","/ai-media-chat.js?v=__ARYANZZ_VERSION__","/account-reset.js?v=__ARYANZZ_VERSION__","/account-reset.css?v=__ARYANZZ_VERSION__","/ai-registration-gate.js?v=__ARYANZZ_VERSION__","/ai-registration-gate.css?v=__ARYANZZ_VERSION__","/ai-tool-settings.js?v=__ARYANZZ_VERSION__","/ai-studio.css?v=__ARYANZZ_VERSION__","/shiro-animation.css?v=__ARYANZZ_VERSION__","/shiro-animation.js?v=__ARYANZZ_VERSION__","/ai-plugin-hub.js?v=__ARYANZZ_VERSION__","/ai-plugin-hub.css?v=__ARYANZZ_VERSION__","/ai-composer-plus.js?v=__ARYANZZ_VERSION__","/ai-composer-plus.css?v=__ARYANZZ_VERSION__","/notifications-readable.css?v=__ARYANZZ_VERSION__","/ai-document-import.js?v=__ARYANZZ_VERSION__","/ai-file-workspace.js?v=__ARYANZZ_VERSION__","/ai-file-workspace.css?v=__ARYANZZ_VERSION__","/provider-mechanisms.css?v=__ARYANZZ_VERSION__","/provider-mechanisms.js?v=__ARYANZZ_VERSION__","/playlist-workspace.css?v=__ARYANZZ_VERSION__","/playlist-workspace.js?v=__ARYANZZ_VERSION__","/apify-catalog.css?v=__ARYANZZ_VERSION__","/apify-catalog.js?v=__ARYANZZ_VERSION__","/auth-gate.css?v=__ARYANZZ_VERSION__","/auth-gate.js?v=__ARYANZZ_VERSION__","/studio-avatar-language.css?v=__ARYANZZ_VERSION__","/studio-avatar-language.js?v=__ARYANZZ_VERSION__","/guest-access.js?v=__ARYANZZ_VERSION__","/text-protection.css?v=__ARYANZZ_VERSION__","/text-protection.js?v=__ARYANZZ_VERSION__","/auth-profile-v1.css?v=__ARYANZZ_VERSION__","/auth-reset-v1.css?v=2","/update-manager.js?v=__ARYANZZ_VERSION__",
  "/code-to-apk.css?v=__ARYANZZ_VERSION__","/ai-preview-runtime.js?v=__ARYANZZ_VERSION__","/apk-source-parser.js?v=__ARYANZZ_VERSION__","/code-to-apk.js?v=__ARYANZZ_VERSION__","/workspace-home.css?v=__ARYANZZ_VERSION__","/workspace-tools.css?v=__ARYANZZ_VERSION__","/workspace-identities.css?v=__ARYANZZ_VERSION__","/brand-polish.css?v=__ARYANZZ_VERSION__","/brand-system.css?v=__ARYANZZ_VERSION__","/v1-experience.css?v=__ARYANZZ_VERSION__","/desktop-workspace.css?v=__ARYANZZ_VERSION__","/arya-ui-overhaul.css?v=__ARYANZZ_VERSION__",
  "/arya-v2-refresh.css?v=__ARYANZZ_VERSION__","/arya-glass-bento.css?v=__ARYANZZ_VERSION__","/arya-glass-bento.js?v=__ARYANZZ_VERSION__",
  "/arya-mythos-legend.css?v=__ARYANZZ_VERSION__","/arya-effects-settings.js?v=__ARYANZZ_VERSION__","/effects-animation.js?v=__ARYANZZ_VERSION__","/effects-animation.css?v=__ARYANZZ_VERSION__","/tool-click-sfx.js?v=__ARYANZZ_VERSION__","/assets/ui/tool-click.wav","/arya-downloader-refresh.css?v=__ARYANZZ_VERSION__","/workspace-library.css?v=__ARYANZZ_VERSION__","/workspace-navigation.css?v=__ARYANZZ_VERSION__","/membership.css?v=__ARYANZZ_VERSION__",
  "/workspace-home.js?v=__ARYANZZ_VERSION__",
  "/arya-v2-refresh.js?v=__ARYANZZ_VERSION__","/platform-catalog-fallback.js?v=__ARYANZZ_VERSION__","/workspace-layout.js?v=__ARYANZZ_VERSION__","/toolbox-100.js?v=__ARYANZZ_VERSION__","/toolbox-100.css?v=__ARYANZZ_VERSION__","/workspace-library.js?v=__ARYANZZ_VERSION__","/workspace-tools.js?v=__ARYANZZ_VERSION__","/tool-model-covers.js?v=__ARYANZZ_VERSION__","/tool-model-covers.css?v=__ARYANZZ_VERSION__","/tool-scene-motion.js?v=__ARYANZZ_VERSION__","/tool-scene-motion.css?v=__ARYANZZ_VERSION__","/ary-neutral-surfaces.css?v=__ARYANZZ_VERSION__","/assets/tool-scenes/tool-scenes-0.webp","/assets/tool-scenes/tool-scenes-1.webp","/assets/tool-scenes/tool-scenes-2.webp","/assets/tool-scenes/tool-scenes-3.webp","/wa-quote-generator.js?v=__ARYANZZ_VERSION__","/wa-quote-generator.css?v=__ARYANZZ_VERSION__","/early-activation.js?v=__ARYANZZ_VERSION__","/workspace-navigation.js?v=__ARYANZZ_VERSION__","/clear-inputs.js?v=__ARYANZZ_VERSION__","/workspace-identities.js?v=__ARYANZZ_VERSION__","/membership-ui.js?v=__ARYANZZ_VERSION__","/workspace-guides.js?v=__ARYANZZ_VERSION__","/workspace-guides.css?v=__ARYANZZ_VERSION__","/workspace-manifest.json?v=__ARYANZZ_VERSION__","/favicon.svg?v=__ARYANZZ_VERSION__","/brand-mark.svg?v=__ARYANZZ_VERSION__","/theme-studio.css?v=__ARYANZZ_VERSION__","/theme-studio.js?v=__ARYANZZ_VERSION__","/privacy-controls.css?v=__ARYANZZ_VERSION__","/privacy-controls.js?v=__ARYANZZ_VERSION__","/release-notes.json","/notifications.js?v=__ARYANZZ_VERSION__","/aryanzz-music-privacy.html?v=__ARYANZZ_VERSION__","/speed-test.js?v=__ARYANZZ_VERSION__","/?v=__ARYANZZ_VERSION__","/panduan","/download-video","/download-mp3","/download-gambar","/v89.css?v=__ARYANZZ_VERSION__","/v95-ui.css?v=__ARYANZZ_VERSION__","/manifest.webmanifest?v=__ARYANZZ_VERSION__","/v674.css?v=__ARYANZZ_VERSION__","/audio-result-clean.css?v=__ARYANZZ_VERSION__","/audio-direct-mp3.js?v=__ARYANZZ_VERSION__","/verified-open-media.js?v=__ARYANZZ_VERSION__","/v674.js?v=__ARYANZZ_VERSION__","/v677.css?v=85.3","/v677.js?v=67.7","/v680.css?v=71.0","/v680.js?v=71.0","/advanced.js?v=__ARYANZZ_VERSION__","/v15.js?v=59.5","/v15.css?v=59.5","/v25.css?v=__ARYANZZ_VERSION__","/v25.js?v=__ARYANZZ_VERSION__","/owner.css?v=__ARYANZZ_VERSION__","/brand-refresh.css?v=82.1","/owner.js?v=__ARYANZZ_VERSION__","/downloader.css?v=88.3&build=__ARYANZZ_VERSION__","/link-media-kinds.js?v=__ARYANZZ_VERSION__","/downloader.js?v=__ARYANZZ_VERSION__&build=__ARYANZZ_VERSION__","/network-mode.js?v=__ARYANZZ_VERSION__","/ffmpeg-worker-bootstrap.js?v=92.2","/v59.css?v=59.5","/v59.js?v=59.5","/editor-pro.css?v=65.0","/motion-studio.css?v=__ARYANZZ_VERSION__","/editor.js?v=65.0","/motion-studio.js?v=__ARYANZZ_VERSION__","/motion-studio.html","/music-recognition.css?v=__ARYANZZ_VERSION__","/music-time-utils.js?v=__ARYANZZ_VERSION__","/music-lyrics-finder.js?v=__ARYANZZ_VERSION__","/music-finder-players.js?v=__ARYANZZ_VERSION__","/v690.css?v=71.0","/audio-studio.css?v=92.0","/audio-studio.js?v=92.5","/media-studio.css?v=92.0","/media-studio.js?v=92.0","/download-queue.css?v=92.0","/download-queue.js?v=92.0","/local-utility-tools.js?v=__ARYANZZ_VERSION__","/image-studio.css?v=81.5","/image-studio.js?v=81.5","/preview-fix.css?v=1.1","/search-session-fix.css?v=94.12.2","/link-bypass.css?v=94.0","/link-bypass.js?v=94.0","/stage1-tools.css?v=__ARYANZZ_VERSION__","/vendor/pdf-lib-1.17.1/pdf-lib.min.js","/vendor/qrcodejs-1.0.0/qrcode.min.js","/stage1-tools-panel.html","/emote-studio.css?v=__ARYANZZ_VERSION__","/emote-studio.html","/emote-studio.js?v=__ARYANZZ_VERSION__","/stage1-tools-core.js?v=__ARYANZZ_VERSION__","/stage1-video-tools.js?v=__ARYANZZ_VERSION__","/stage1-image-tools.js?v=__ARYANZZ_VERSION__","/stage1-file-tools.js?v=__ARYANZZ_VERSION__","/stage1-dev-tools.js?v=__ARYANZZ_VERSION__","/youtube-app.html?v=__ARYANZZ_VERSION__"];
const OFFLINE_DB_NAME="aryanzz-offline-v1",OFFLINE_DB_VERSION=1;
function openOfflineDb(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(OFFLINE_DB_NAME,OFFLINE_DB_VERSION);
  request.onupgradeneeded=()=>{
   const db=request.result;
   for(const name of ["api","library","media","settings"])if(!db.objectStoreNames.contains(name))db.createObjectStore(name,{keyPath:name==="library"?"sourceUrl":"key"});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Offline database unavailable"));
 });
}
async function offlineSetting(){
 try{
  const db=await openOfflineDb();
  const record=await new Promise((resolve,reject)=>{
   const request=db.transaction("settings","readonly").objectStore("settings").get("mode");
   request.onsuccess=()=>resolve(request.result||null);
   request.onerror=()=>reject(request.error);
  });
  return record?.value==="offline";
 }catch{return false}
}
function offlineMediaKey(rawUrl){
 try{
  const u=new URL(rawUrl,self.location.origin);
  if(u.origin!==self.location.origin)return "";
  if(u.pathname==="/api/social-file")return [u.searchParams.get("source")||"",u.searchParams.get("url")||"",u.searchParams.get("mode")||"video",u.searchParams.get("ext")||"mp4"].join("|");
  if(u.pathname==="/api/youtube/hybrid/browser-file")return ["youtube",u.searchParams.get("url")||"",u.searchParams.get("instance")||"","video",u.searchParams.get("ext")||"mp4"].join("|");
  return "";
 }catch{return ""}
}
async function offlineMediaEntry(key){
 if(!key)return null;
 try{
  const db=await openOfflineDb();
  return await new Promise((resolve,reject)=>{
   const request=db.transaction("media","readonly").objectStore("media").get(key);
   request.onsuccess=()=>resolve(request.result||null);
   request.onerror=()=>reject(request.error);
  });
 }catch{return null}
}
function serveOfflineBlob(request,entry){
 const blob=entry?.blob;
 if(!(blob instanceof Blob))return new Response(JSON.stringify({error:"File offline tidak valid."}),{status:503,headers:{"content-type":"application/json","cache-control":"no-store"}});
 const size=blob.size,type=entry.mimeType||blob.type||"application/octet-stream",range=request.headers.get("range"),url=new URL(request.url);
 const base={"content-type":type,"accept-ranges":"bytes","cache-control":"no-store","x-content-type-options":"nosniff"};
 if(url.searchParams.get("probe")==="1"){
  if(!entry.verified)return new Response(JSON.stringify({valid:false,error:"File offline belum lolos validasi."}),{status:422,headers:{"content-type":"application/json","cache-control":"no-store"}});
  return new Response(JSON.stringify({valid:true,bytes:size,mimeType:type,extension:entry.extension||url.searchParams.get("ext")||"mp4",rangeSupported:true,offline:true}),{status:200,headers:{"content-type":"application/json","cache-control":"no-store"}});
 }
 if(entry.verified)base["x-aryanzz-media-validation"]="signature-ok";
 if(!range)return new Response(blob,{status:200,headers:{...base,"content-length":String(size)}});
 const match=range.match(/^bytes=(\d*)-(\d*)$/i);
 if(!match)return new Response(null,{status:416,headers:{...base,"content-range":"bytes */"+size}});
 let start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]||0));
 let end=match[1]?Number(match[2]||size-1):size-1;
 if(!match[1]&&match[2])end=size-1;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<start||start>=size)return new Response(null,{status:416,headers:{...base,"content-range":"bytes */"+size}});
 end=Math.min(end,size-1);
 const part=blob.slice(start,end+1,type);
 return new Response(part,{status:206,headers:{...base,"content-length":String(part.size),"content-range":"bytes "+start+"-"+end+"/"+size}});
}
async function offlineAwareFile(request,onlineHandler){
 const key=offlineMediaKey(request.url);
 const offline=await offlineSetting()||!self.navigator.onLine;
 if(AGE_GATE_REQUIRED&&offline&&!(self.navigator.onLine?await refreshAgeProof():await hasAgeProof()))return new Response(JSON.stringify({error:"Konfirmasi usia saat terhubung ke internet."}),{status:428,headers:{"content-type":"application/json","cache-control":"no-store"}});
 if(offline){
  const entry=await offlineMediaEntry(key);
  if(entry)return serveOfflineBlob(request,entry);
  return new Response(JSON.stringify({error:"File belum disimpan offline. Aktifkan Mode Online, periksa tautan, lalu tekan Simpan untuk offline."}),{status:503,headers:{"content-type":"application/json","cache-control":"no-store"}});
 }
 let response=null;
 try{
  response=await onlineHandler(request);
  if(response.ok||response.status<500)return response;
 }catch{}
 const eligible=!AGE_GATE_REQUIRED||await hasAgeProof();
 const entry=eligible?await offlineMediaEntry(key):null;
 if(entry)return serveOfflineBlob(request,entry);
 return response||new Response(JSON.stringify({error:"Koneksi stream terputus dan belum ada salinan offline."}),{status:502,headers:{"content-type":"application/json","cache-control":"no-store"}});
}

async function browserMediaDownload(request){
  const incoming=new URL(request.url),raw=incoming.searchParams.get("url")||"",instance=incoming.searchParams.get("instance")||"",ext=String(incoming.searchParams.get("ext")||"mp4").toLowerCase(),title=String(incoming.searchParams.get("title")||"aryanzz-media");
  const validationUrl=new URL("/api/youtube/hybrid/validate",self.location.origin);
  validationUrl.searchParams.set("url",raw);validationUrl.searchParams.set("instance",instance);validationUrl.searchParams.set("ext",ext);validationUrl.searchParams.set("title",title);
  let validation;
  try{
    const response=await fetch(validationUrl.toString(),{cache:"no-store",credentials:"same-origin"});
    validation=await response.json().catch(()=>({}));
    if(!response.ok||!validation.ok)return new Response(JSON.stringify({error:validation.error||"Validasi sumber media ditolak."}),{status:response.status||400,headers:{"content-type":"application/json","cache-control":"no-store"}});
  }catch(error){return new Response(JSON.stringify({error:"Validasi stream gagal: "+String(error.message||error)}),{status:502,headers:{"content-type":"application/json","cache-control":"no-store"}});}
  const range=request.headers.get("range");
  const host=new URL(validation.url).hostname.toLowerCase();
  const refs=host==="googlevideo.com"||host.endsWith(".googlevideo.com")
    ?["https://www.youtube.com/",validation.instance?validation.instance+"/":null]
    :host.includes("pipedproxy")
      ?[validation.instance?validation.instance+"/":null,"https://piped.video/"]
      :[validation.instance?validation.instance+"/":null,"https://www.youtube.com/"];
  let upstream=null,lastError="";
  for(const referrer of refs.filter(Boolean).concat([null])){
    try{
      const headers={accept:"*/*"};
      if(range)headers.range=range;
      upstream=await fetch(validation.url,{method:"GET",mode:"cors",credentials:"omit",cache:"no-store",redirect:"follow",headers,referrer:referrer||"about:client",referrerPolicy:"strict-origin-when-cross-origin"});
      if(![403,429,500,502,503,504].includes(upstream.status))break;
      lastError="HTTP "+upstream.status;
      if(upstream.body)await upstream.body.cancel().catch(()=>{});
    }catch(error){lastError=String(error.message||"network/CORS error");upstream=null;}
  }
  if(!upstream||![200,206].includes(upstream.status)||!upstream.body)return new Response(JSON.stringify({error:"Koneksi browser ke provider gagal: "+(lastError||("HTTP "+(upstream?.status||502)))}),{status:502,headers:{"content-type":"application/json","cache-control":"no-store"}});
  if(range&&upstream.status!==206){await upstream.body.cancel().catch(()=>{});return new Response(JSON.stringify({error:"Provider browser tidak mendukung unduhan parsial/resume (HTTP "+upstream.status+")."}),{status:502,headers:{"content-type":"application/json","cache-control":"no-store"}});}
  const contentType=String(upstream.headers.get("content-type")||"").split(";")[0].toLowerCase();
  if(contentType.startsWith("text/")||contentType.includes("json")||contentType.includes("xml")){await upstream.body.cancel().catch(()=>{});return new Response(JSON.stringify({error:"Provider browser mengirim halaman, bukan file media."}),{status:502,headers:{"content-type":"application/json","cache-control":"no-store"}});}
  const contentRange=String(upstream.headers.get("content-range")||""),totalMatch=contentRange.match(/\/(\d+)$/);
  const total=Number(totalMatch?.[1]||upstream.headers.get("content-length")||0);
  if(total>500*1024*1024){await upstream.body.cancel().catch(()=>{});return new Response(JSON.stringify({error:"File melebihi batas 500 MB."}),{status:413,headers:{"content-type":"application/json","cache-control":"no-store"}});}
  const clean=(validation.title||"aryanzz-media").replace(/[\\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,90)||"aryanzz-media";
  const filename=clean.toLowerCase().endsWith("."+ext)?clean:clean+"."+ext;
  const headers=new Headers({"content-type":contentType||({mp4:"video/mp4",m4a:"audio/mp4",mp3:"audio/mpeg",webm:"video/webm",opus:"audio/ogg",ogg:"audio/ogg",wav:"audio/wav",flac:"audio/flac"}[ext]||"application/octet-stream"),"content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(filename),"cache-control":"no-store","x-content-type-options":"nosniff","accept-ranges":upstream.headers.get("accept-ranges")||"bytes"});
  for(const name of ["content-length","content-range","etag","last-modified"])if(upstream.headers.get(name))headers.set(name,upstream.headers.get(name));
  let received=0;
  const limited=upstream.body.pipeThrough(new TransformStream({transform(chunk,controller){received+=chunk.byteLength;if(received>500*1024*1024){controller.error(new Error("File melebihi batas 500 MB."));return;}controller.enqueue(chunk);}}));
  return new Response(limited,{status:upstream.status,headers});
}
async function notifyUpdateProgress(payload){
 try{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of windows)client.postMessage({type:"ARYANZZ_UPDATE_PROGRESS",buildId:BUILD_ID,...payload});
 }catch{}
}
const BUILD_CACHE=/^aryanzz-build-\d+\.\d+\.\d+$/;
const CANONICAL_ORIGIN="https://aryanzz-donwloader.aryanz.workers.dev";
const HTML_RELEASE_PATHS=new Set(["/","/index.html","/panduan","/download-video","/download-mp3","/download-gambar"]);
const CANONICAL_SHELL_ALIASES=new Map([
 ["/emote-studio.html","/emote-studio"],
 ["/stage1-tools-panel.html","/stage1-tools-panel"],
 ["/motion-studio.html","/motion-studio"],
 ["/aryanzz-music-privacy.html","/aryanzz-music-privacy"]
]);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
async function matchesReleaseFile(file,bytes){
 if(bytes.byteLength===file.bytes&&await digest(bytes)===file.sha256)return true;
 // The Worker substitutes the canonical origin in HTML for this exact host.
 // Normalize only those known HTML aliases before verifying the built hash.
 if(!HTML_RELEASE_PATHS.has(new URL(file.url,self.location.origin).pathname))return false;
 const html=new TextDecoder().decode(bytes);
 try{
  const rewritten=new URL(html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1]).origin;
  if(rewritten!==self.location.origin||rewritten===CANONICAL_ORIGIN)return false;
  const original=new TextEncoder().encode(html.replaceAll(rewritten,CANONICAL_ORIGIN));
  return original.byteLength===file.bytes&&await digest(original)===file.sha256;
 }catch{return false;}
}
const verifyKey=build=>"/__aryanzz-local-release-verified-"+build;
const VERIFY_KEY=verifyKey(BUILD_ID);
let releaseProgress=null;
async function getReleaseProof(build=BUILD_ID){
 if(build!==BUILD_ID&&!BUILD_CACHE.test("aryanzz-build-"+build))return null;
 const cache=await caches.open("aryanzz-build-"+build);
 const marker=await cache.match(verifyKey(build));
 return marker?.headers.get("x-aryanzz-verified-build")===build?{cache,marker}:null;
}
async function verifiedRelease(){return !!await getReleaseProof().catch(()=>null);}
async function verifiedOfflineMatch(request){
 const current=await getReleaseProof().catch(()=>null);
 if(!current)return Response.error();
 const found=await current.cache.match(request);
 if(found)return found;
 const previous=current.marker.headers.get("x-aryanzz-previous-build");
 if(previous){
  const incumbent=await getReleaseProof(previous).catch(()=>null);
  return await incumbent?.cache.match(request)||Response.error();
 }
 return Response.error();
}
async function publishReleaseProgress(payload){
 releaseProgress=payload;await notifyUpdateProgress(payload);
}
async function installReleaseAssets(){
 // While the new build is installing, registration.active is the incumbent
 // that previously completed installation; partial staging never becomes active.
 const incumbent=self.registration.active;
 const previous=incumbent?new URL(incumbent.scriptURL).searchParams.get("v"):"";
 const previousBuild=previous!==BUILD_ID&&BUILD_CACHE.test("aryanzz-build-"+previous)?previous:"";
 const manifestUrl=new URL("/release-manifest.json?build="+encodeURIComponent(BUILD_ID),self.location.origin);
 const manifestResponse=await fetch(manifestUrl,{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(25000)});
 if(!manifestResponse.ok||manifestResponse.url!==manifestUrl.href)throw new Error("Daftar file pembaruan belum tersedia.");
 const manifest=await manifestResponse.json(),files=manifest.files;
 if(String(manifest.buildId||"")!==BUILD_ID||!Array.isArray(files)||files.length!==SHELL.length||
  new Set(files.map(f=>f?.url)).size!==SHELL.length||files.some(f=>!f||!SHELL.includes(f.url)||
   !Number.isSafeInteger(f.bytes)||f.bytes<0||f.bytes>16*1024*1024||!/^[a-f0-9]{64}$/.test(f.sha256||"")))
  throw new Error("Daftar file tidak cocok dengan versi pembaruan.");
 const totalFiles=files.length,totalBytes=files.reduce((sum,f)=>sum+f.bytes,0);
 if(!totalBytes||manifest.totalBytes!==totalBytes||totalBytes>96*1024*1024)throw new Error("Ukuran pembaruan tidak dapat diverifikasi.");
 const cache=await caches.open(CACHE);
 const priorCacheNames=(await caches.keys()).filter(name=>BUILD_CACHE.test(name)&&name!==CACHE);
 const oldAssetCaches=await Promise.all(priorCacheNames.map(name=>caches.open(name)));
 const oldAssets=new Map();
 for(const prior of oldAssetCaches)for(const key of await prior.keys()){
  const url=new URL(key.url);
  if(url.origin===self.location.origin&&!oldAssets.has(url.pathname))oldAssets.set(url.pathname,{cache:prior,request:key});
 }
 let cursor=0,completedFiles=0,verifiedBytes=0,downloadedBytes=0,lastProgressAt=0;
 const stop=new AbortController();
 const progress=(phase,currentFile)=>publishReleaseProgress({phase,verifiedBytes,downloadedBytes,totalBytes,totalFiles,fileIndex:completedFiles,currentFile});
 await progress("start");
 const installNext=async()=>{
  try{
   for(;;){
    stop.signal.throwIfAborted();
    const file=files[cursor++];if(!file)return;
    const pathname=new URL(file.url,self.location.origin).pathname;
    const prior=oldAssets.get(pathname);
    let response=await cache.match(file.url),local=!!response;
    if(!response&&prior){response=await prior.cache.match(prior.request);local=!!response;}
    let bytes=null;
    const max=file.bytes+(HTML_RELEASE_PATHS.has(pathname)?16384:0);
    if(response?.ok){
     bytes=await response.clone().arrayBuffer();
     if(bytes.byteLength>max||!await matchesReleaseFile(file,bytes))bytes=null;
    }
    if(!bytes){
     local=false;
     const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(180000)]);
     const endpoint=new URL(file.url,self.location.origin);
     // Review the finite Cloudflare Static Assets aliases directly rather
     // than following redirects (including any intermediate origin).
     endpoint.pathname=CANONICAL_SHELL_ALIASES.get(pathname)||pathname;
     response=await fetch(endpoint,{cache:"reload",credentials:"same-origin",redirect:"error",signal});
     if(!response.ok||!response.body||response.url!==endpoint.href)
      throw new Error("Unduhan aset belum tersedia. Coba pada koneksi stabil.");
     const reader=response.body.getReader(),chunks=[];let count=0,complete=false;
     try{
      for(;;){
       signal.throwIfAborted();const part=await reader.read();if(part.done){complete=true;break;}
       count+=part.value.byteLength;
       if(count>max)throw new Error("Ukuran aset tidak sesuai daftar pembaruan.");
       chunks.push(part.value);downloadedBytes+=part.value.byteLength;
       if(Date.now()-lastProgressAt>350){lastProgressAt=Date.now();await progress("download",file.name);}
      }
     }finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock();}
     bytes=await new Blob(chunks).arrayBuffer();
     if(!await matchesReleaseFile(file,bytes))throw new Error("Isi aset tidak sesuai dengan versi terbaru.");
    }
    stop.signal.throwIfAborted();
    const headers=new Headers(response.headers);
    headers.delete("content-length");headers.delete("content-encoding");
    headers.set("x-aryanzz-asset-hash",file.sha256);
    await cache.put(file.url,new Response(bytes,{status:200,headers}));
    verifiedBytes+=file.bytes;completedFiles++;
    await progress("download",local?"Cache lokal · "+file.name:file.name);
   }
  }catch(error){
   if(!stop.signal.aborted)stop.abort(error);
   throw error;
  }
 };
 const results=await Promise.allSettled(Array.from({length:Math.min(4,totalFiles)},()=>installNext()));
 if(results.some(x=>x.status==="rejected"))throw stop.signal.reason||new Error("Pembaruan belum selesai.");
 const proof=new Headers({"x-aryanzz-verified-build":BUILD_ID});
 if(previousBuild)proof.set("x-aryanzz-previous-build",previousBuild);
 await cache.put(VERIFY_KEY,new Response(null,{headers:proof}));
 await progress("staged");
}
self.addEventListener("install",e=>{
 const requested=new URL(self.location.href).searchParams.get("v");
 // Chrome can spontaneously recheck an old script URL after navigation.
 // The origin serves current bytes even for old query strings; that old
 // registration must never stage or report an unrequested release.
 if(requested&&requested!==BUILD_ID){e.waitUntil(Promise.reject(new Error("Use the latest release registration.")));return;}
 e.waitUntil(installReleaseAssets().catch(async error=>{
 const message=String(error?.message||"Pembaruan belum selesai.").slice(0,160);
 await publishReleaseProgress({...releaseProgress,phase:"error",error:message});
 throw error;
 }));
});
let lastActivationCheck=0;
async function requestSafeActivation(){
 if(Date.now()-lastActivationCheck<8000||!await verifiedRelease())return;
 lastActivationCheck=Date.now();
 // A newer release can publish while this worker was staging or waiting.
 // Never explicitly take over windows using a superseded/offline manifest.
 try{
  const latest=new URL("/release-manifest.json?activate="+BUILD_ID,self.location.origin);
  const response=await fetch(latest,{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!response.ok||response.url!==latest.href||(await response.json()).buildId!==BUILD_ID)return;
 }catch{return;}
 const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
 const ready=await Promise.all(windows.map(client=>new Promise(resolve=>{
  const channel=new MessageChannel();
  const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
  const timer=setTimeout(()=>finish(false),1500);
  channel.port1.onmessage=e=>finish(e.data?.safe===true&&e.data?.buildId===BUILD_ID);
  try{client.postMessage({type:"ARYANZZ_CAN_ACTIVATE",buildId:BUILD_ID},[channel.port2]);}catch{finish(false);}
 })));
 // Legacy/unknown tabs do not answer. Native waiting and the old working
 // shell remain until those windows close, rather than hijacking a transfer.
 if(!ready.every(Boolean))return;
 const after=await self.clients.matchAll({type:"window",includeUncontrolled:true});
 const known=new Set(windows.map(client=>client.id));
 if(after.every(client=>known.has(client.id)))await self.skipWaiting();
}
self.addEventListener("message",e=>{
 if(e.data?.type==="ARYANZZ_GET_VERSION"){
  e.waitUntil(verifiedRelease().then(verified=>{
   const reply={type:"ARYANZZ_SW_VERSION",buildId:BUILD_ID,releaseVerified:verified,progress:releaseProgress};
   if(e.ports?.[0])e.ports[0].postMessage(reply);
   else e.source?.postMessage(reply);
  }));
 }
 if(e.data?.type==="ARYANZZ_SKIP_WAITING"&&e.data.buildId===BUILD_ID)e.waitUntil(requestSafeActivation());
});
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 // Retain one previous ARYANZZ shell while its tabs finish current work.
 // CacheStorage is origin-wide; unrelated product caches must survive.
 const proof=await getReleaseProof();
 const incumbent=proof?.marker.headers.get("x-aryanzz-previous-build");
 const names=await caches.keys(),keep="aryanzz-build-"+incumbent;
 // If no prior active version was identifiable, err on keeping data.
 if(incumbent&&names.includes(keep)){
  await Promise.all(names.filter(k=>BUILD_CACHE.test(k)&&k!==CACHE&&k!==keep).map(k=>caches.delete(k)));
 }
 if(AGE_GATE_REQUIRED)await refreshAgeProof();
 await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);
 if(u.origin!==location.origin)return;
 if(AGE_GATE_REQUIRED&&e.request.method==="POST"&&["/age-check","/api/age/declare"].includes(u.pathname)){e.respondWith((async()=>{await saveAgeProof(0);return fetch(e.request);})());return;}
 if(e.request.method!=="GET")return;
 if(u.pathname==="/api/youtube/hybrid/browser-file"){e.respondWith(offlineAwareFile(e.request,browserMediaDownload));return;}
 if(u.pathname==="/api/social-file"){e.respondWith(offlineAwareFile(e.request,request=>fetch(request)));return;}
 if(u.pathname.startsWith("/api/"))return;
 const critical=e.request.mode==="navigate"||["/","/index.html","/sw.js","/release.json","/release-manifest.json","/manifest.webmanifest"].includes(u.pathname);
 if(critical){
  if(e.request.mode==="navigate"){
   // On mobile networks a workers.dev navigation can remain pending indefinitely
   // even though a complete offline shell is already installed. After a short
   // timeout, serve only the previously installed release (not arbitrary HTML).
   // Private /api routes are excluded above and never cached by this handler.
   e.respondWith((async()=>{
    // Account/checkout navigation must display a fresh server response. Never
    // substitute an old cached guest/profile shell after an OAuth callback.
    const accountNavigation=/^\/tools\/(?:my-profile|profile|membership-aryanzz)\/?$/i.test(u.pathname)
      ||["social","code","error","error_description"].some(name=>u.searchParams.has(name));
    const effectsNavigation=/^\/effects-animation(?:\.html)?\/?$/i.test(u.pathname);
    const installed=accountNavigation||effectsNavigation?null:await getReleaseProof().then(proof=>{
     // The public guide documents already have verified manifest entries.
     // A failed navigation must not display the unrelated app shell under their URL.
     const canonical=u.pathname.replace(/\.html$/,"");
     const guide=["/panduan","/download-video","/download-mp3","/download-gambar"].includes(canonical)?canonical:null;
     return proof?.cache.match(guide||"/?v=__ARYANZZ_VERSION__");
    }).catch(()=>null);
    const controller=new AbortController();
    const fallbackAfterMs=installed?6500:12000;
    const timeout=setTimeout(()=>controller.abort(),fallbackAfterMs);
    try{
     const live=await fetch(new Request(e.request,{cache:"no-store",signal:controller.signal}));
     if(AGE_GATE_REQUIRED){if(live.headers.has("x-aryanzz-age-expires"))await saveAgeProof(Number(live.headers.get("x-aryanzz-age-expires")));else if(live.status===403||live.status===428)await saveAgeProof(0);}
     return live;
    }catch(error){
     if(installed&&(!AGE_GATE_REQUIRED||await hasAgeProof())){
      const response=new Response(installed.body,{status:200,headers:installed.headers});
      response.headers.set("x-aryanzz-offline-fallback","1");
      return response;
     }
     return new Response('<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#38343b"><title>Koneksi ARYANZZ terhambat</title><style>body{background:#38343b;color:#faf4ed;font:16px/1.6 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;padding:20px}.card{max-width:420px;padding:25px;border-radius:18px;border:1px solid #a18a94;background:#453b44}h1{font-size:22px}p{color:#e4d6cf}button{background:#e9bea0;color:#382a24;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700}</style><main class="card"><h1>ARYANZZ belum terhubung</h1><p>Halaman tidak mendapat respons dari jaringan. Coba buka lagi atau beralih sementara ke jaringan lain. Data Pustaka di browser tidak dihapus.</p><button onclick="location.reload()">Coba lagi</button></main></html>',{status:504,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
    }finally{clearTimeout(timeout)}
   })());
   return;
  }
  e.respondWith(fetch(new Request(e.request,{cache:"no-store"})));
  return;
 }
 // Cache-first ONLY for exact, release-versioned static assets. They
 // cannot contain account data; private API, HTML and release metadata remain
 // network-first. Build-scoped cache names prevent stale assets after upgrades.
 const versionedAsset=SHELL.includes(u.pathname+u.search)&&/\.(?:js|css|svg|png|jpe?g|webp|gif|woff2?|ico|json)$/i.test(u.pathname);
 if(versionedAsset){
  e.respondWith((async()=>{
   const proof=await getReleaseProof().catch(()=>null);
   const cached=await proof?.cache.match(e.request);
   if(cached)return cached;
   return fetch(e.request);
  })());
  return;
 }
 // A previously open document can request its own version after a newer
 // worker takes control. Check verified prior bytes before asking the server,
 // which serves only its current deployment regardless of the query string.
 // Never add unverified cross-version bytes to a verified release cache.
 const assetVersion=u.searchParams.get("v");
 if(assetVersion&&/^\d+\.\d+\.\d+$/.test(assetVersion)&&/\.(?:js|css|svg|png|jpe?g|webp|gif|woff2?|ico|json)$/i.test(u.pathname)){
  e.respondWith((async()=>{
   const current=await getReleaseProof().catch(()=>null);
   const retained=current?.marker.headers.get("x-aryanzz-previous-build");
   const proof=assetVersion===BUILD_ID?current:assetVersion===retained?await getReleaseProof(retained).catch(()=>null):null;
   const exact=await proof?.cache.match(e.request);
   if(exact)return exact;
   return fetch(e.request).catch(()=>Response.error());
  })());
  return;
 }
 e.respondWith(fetch(e.request).then(r=>{
  if(r.ok&&r.headers.get("cache-control")!=="no-store"){const cp=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,cp)))}
  return r;
 }).catch(()=>verifiedOfflineMatch(e.request)));
});
