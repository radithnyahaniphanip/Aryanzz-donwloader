import assert from "node:assert/strict";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const request=(path,init={})=>fetch(base+path,{cache:"no-store",signal:AbortSignal.timeout(15000),...init});

const expectedVersion=String(process.env.EXPECTED_BUILD_VERSION||"");
assert.ok(expectedVersion,"Deployment must provide EXPECTED_BUILD_VERSION for live verification");
let health,lastError;
for(let attempt=0;attempt<24;attempt++){
  try{
    const response=await request("/api/health?release-check="+encodeURIComponent(expectedVersion+"-"+attempt));
    if(response.ok)health=await response.json();
    if(String(health?.buildId||"")===expectedVersion)break;
    lastError=new Error("Worker masih melayani build "+String(health?.buildId||"kosong")+"; menunggu "+expectedVersion);
  }catch(error){lastError=error;}
  await new Promise(resolve=>setTimeout(resolve,3000));
}
assert.match(String(health?.buildId||""),/^\d+\.\d+\.\d+$/,"Live Worker tidak melaporkan versi build: "+String(lastError?.message||""));
assert.equal(health?.version,"V2","Public Worker version must remain V2");
assert.equal(health?.publicVersion,"V2","Public release channel must remain V2");
assert.equal(health?.mode,"cloudflare-worker-zero-server-hybrid");
assert.equal(health?.securityActive,true);
const version=String(health.buildId);
assert.equal(version,expectedVersion,"Live Worker version does not match the build that was just deployed");

const cacheSensitivePaths=["/","/index.html","/sw.js","/release.json","/release-manifest.json","/manifest.webmanifest","/panduan","/download-video","/download-mp3","/download-gambar"];
for(const path of cacheSensitivePaths){
  const response=await request(path);
  assert.equal(response.status,200,"Cache-sensitive route must return HTTP 200: "+path);
  assert.match(String(response.headers.get("cache-control")||""),/no-store/i,"Worker must apply no-store to "+path+"; actual Cache-Control: "+String(response.headers.get("cache-control")||"missing"));
}
console.log("✔ Critical HTML, PWA and release-manifest routes pass through Worker and return no-store headers.");

const securityResponse=await request("/api/security/status");
assert.equal(securityResponse.status,200);
const security=await securityResponse.json();
assert.equal(security?.security?.active,true);

// A release is not complete until the installed Music app can discover and
// download the exact signed APK through the same-origin update proxy.
const musicUpdateResponse=await request("/api/tube/update?release-check="+encodeURIComponent(version));
assert.equal(musicUpdateResponse.status,200,"ARYANZZ Music update endpoint must return HTTP 200");
const musicUpdate=await musicUpdateResponse.json();
assert.equal(musicUpdate?.ok,true,"ARYANZZ Music update manifest must be valid JSON");
assert.equal(musicUpdate?.available,true,"A verified ARYANZZ Music APK must be published before production release; endpoint reason: "+String(musicUpdate?.reason||"unknown"));
assert.equal(musicUpdate?.product,"music");
const musicVersionCode=Number(musicUpdate.versionCode);
assert.ok(Number.isSafeInteger(musicVersionCode)&&musicVersionCode>=200000,"Music update manifest must contain a valid versionCode");
assert.match(String(musicUpdate.sha256||""),/^[a-f0-9]{64}$/i,"Music update manifest must include a SHA-256 digest");
const expectedMusicApkUrl="https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/aryanzz-music-"+musicVersionCode+"/aryanzz-music.apk";
assert.equal(musicUpdate.apkUrl,expectedMusicApkUrl,"Update manifest must point to the matching immutable GitHub Music release asset");
const musicApkDownload=new URL(String(musicUpdate.downloadUrl||""),base);
assert.equal(musicApkDownload.origin,new URL(base).origin,"APK download must remain on the ARYANZZ origin");
assert.equal(musicApkDownload.pathname,"/api/tube/apk","APK download must use the same-origin proxy");
assert.equal(musicApkDownload.searchParams.get("version"),String(musicVersionCode),"APK proxy must pin the verified version");
const musicApkHead=await request(musicApkDownload.pathname+musicApkDownload.search,{method:"HEAD"});
assert.equal(musicApkHead.status,200,"Published Music APK must be reachable through the update proxy");
assert.match(String(musicApkHead.headers.get("content-type")||""),/application\/(?:vnd\.android\.package-archive|octet-stream)/i,"APK proxy must return an Android package content type");
const musicApkBytes=Number(musicApkHead.headers.get("content-length")||0);
if(musicApkBytes)assert.ok(musicApkBytes>1024*1024,"APK proxy returned an implausibly small package");
console.log("✔ ARYANZZ Music update manifest, SHA-256, version-pinned APK proxy and published package pass live checks.");

// The local creative renderer is a real, clearly non-premium fallback.
// A successful deployment must prove that Cloudflare can reach Railway's
// voice/music/video engine before the UI advertises the local video path.
const creativeResponse=await request("/api/scrapr/creative/health");
assert.equal(creativeResponse.status,200,"Creative fallback health route must be deployed");
const creative=await creativeResponse.json();
assert.equal(creative.connected,true,"Cloudflare must reach the Railway creative renderer");
assert.equal(creative.realFiles,true,"Fallback must generate real MP3/MP4 files");
assert.equal(creative.premiumVideoAI,false,"Local FFmpeg output must not be labelled premium AI video");
assert.deepEqual(creative.modes,["voice","music","video"]);
assert.equal(creative.landscapeAnimation,true,"Landscape video animation must be available");
assert.equal(creative.studio3dAnimation,true,"3D-style studio animation must be available");
assert.equal(Number(creative.videoDurationRange?.min),1);
assert.ok(Number(creative.videoDurationRange?.max)>=120,"Local renderer must support at least 120 seconds");

const rejectedBypass=await request("/api/link-bypass?url="+encodeURIComponent("https://example.com/"));
assert.equal(rejectedBypass.status,400,"Link Bypass harus menolak domain di luar allowlist SFL");
assert.equal((await rejectedBypass.json()).ok,false);

const ping=await request("/api/speedtest/ping?live-smoke=1");
assert.equal(ping.status,204,"Endpoint ping Speed Test harus menjawab 204");
const downloadBytes=65536;
const speedDownload=await request("/api/speedtest/download?bytes="+downloadBytes+"&live-smoke=1");
assert.equal(speedDownload.status,200,"Endpoint download Speed Test gagal");
assert.equal((await speedDownload.arrayBuffer()).byteLength,downloadBytes,"Ukuran payload download Speed Test tidak sesuai");
const uploadBytes=32768;
const speedUpload=await request("/api/speedtest/upload?live-smoke=1",{method:"POST",headers:{"content-type":"application/octet-stream"},body:new Uint8Array(uploadBytes)});
assert.equal(speedUpload.status,200,"Endpoint upload Speed Test gagal");
const uploadResult=await speedUpload.json();
assert.equal(uploadResult?.ok,true);
assert.equal(uploadResult?.received,uploadBytes);

let html="",homepageReady=false,lastHomepageStatus=0;
for(let attempt=0;attempt<15;attempt++){
  const homeResponse=await request("/");
  lastHomepageStatus=homeResponse.status;
  if(homeResponse.ok)html=await homeResponse.text();
  if(homeResponse.ok&&html.includes('name="aryanzz-build-id" content="'+version+'"')){homepageReady=true;break;}
  await new Promise(resolve=>setTimeout(resolve,2000));
}
assert.ok(homepageReady,"Homepage belum menyajikan build ID "+version+" setelah menunggu propagasi aset; status HTTP "+lastHomepageStatus);
assert.ok(html.includes('name="aryanzz-version" content="V2"'),"Public homepage version must be V2");
for(const marker of [
  "/speed-test.js?v="+version,
  'id="networkProfile"',
  'id="speedBtn"',
  'id="linkBypass"',
  'id="sflBypassForm"',
  "/link-bypass.js?v="+version,
  "/link-bypass.css?v="+version,
  "/v89.css?v="+version,
  "/v25.js?v="+version,
  'id="mediaStudio"',
  'id="queue"',
  'id="securityCenter"',
  'id="audioStudioStart"',
  'id="audioStudioEnd"',
  'id="audioStudioFormat"',
  'id="audioStudioTestEngine"',
  'id="audioStudioDiagnosticsResult"',
  'ary-profile-v2',
  'ary-profile2-header',
  'ary-profile2-device',
  'ary-owner-v2',
  'ary-owner2-hero',
  'ary-owner2-social-grid',
  'id="ownerDeveloperBadge"',
  'id="deviceHistoryList"',
  'id="allTools"',
  'id="toolSearch"',
  'id="toolFilters"',
  'id="aryLibraryHistoryTab"',
  'id="aryLibraryFavoriteTab"',
  'id="aryLibraryHistoryCount"',
  'id="aryLibraryFavoriteCount"'
])assert.ok(html.includes(marker),"Homepage kehilangan elemen/asset: "+marker);

const assetRefs=[...html.matchAll(/(?:src|href)="(\/(?:[^"]+\.(?:js|css))(?:\?[^"]*)?)"/g)].map(match=>match[1]);
assert.ok(assetRefs.length>=15,"Homepage tidak memuat kumpulan aset aplikasi yang diharapkan");
let downloaderAsset="",platformPickerAsset="",downloaderCss="",v15Asset="",workspaceHomeAsset="",workspaceLayoutAsset="",workspaceLibraryAsset="",workspaceToolsAsset="",workspaceNavigationAsset="";
for(const path of [...new Set(assetRefs)]){
  const assetUrl=new URL(path,base);
  assert.equal(assetUrl.searchParams.get("v"),version,"Aset tidak memakai versi build yang sama: "+path);
  const response=await request(path);
  assert.equal(response.status,200,"Aset live tidak ditemukan: "+path);
  const pathname=assetUrl.pathname;
  if(["/downloader.js","/v15.js","/v674.js","/downloader.css","/update-manager.js","/workspace-home.js","/workspace-layout.js","/workspace-library.js","/workspace-tools.js","/workspace-navigation.js"].includes(pathname)){
    const body=await response.text();
    if(pathname==="/downloader.js")downloaderAsset=body;
    if(pathname==="/v15.js")v15Asset=body;
    if(pathname==="/v674.js")platformPickerAsset=body;
    if(pathname==="/downloader.css")downloaderCss=body;
    if(pathname==="/workspace-home.js")workspaceHomeAsset=body;
    if(pathname==="/workspace-layout.js")workspaceLayoutAsset=body;
    if(pathname==="/workspace-library.js")workspaceLibraryAsset=body;
    if(pathname==="/workspace-tools.js")workspaceToolsAsset=body;
    if(pathname==="/workspace-navigation.js")workspaceNavigationAsset=body;
  }
}
assert.ok(downloaderAsset.includes("createPhotoSlideshow"),"Aset downloader.js live belum memuat pembuat video slideshow dari foto.");
assert.ok(v15Asset.includes("controller=window.aryanzzShowPanel"),"Navigation legacy belum mendelegasikan ke controller utama.");
assert.ok(!v15Asset.includes("window.aryanzzShowPanel=goto"),"Navigation legacy masih menimpa controller utama.");
assert.ok(!v15Asset.includes("Tema & pengalaman")&&!v15Asset.includes("setupProfile()"),"Kontrol tema lama masih disuntikkan ke Profil.");
assert.ok(v15Asset.includes('parent.querySelector("#toolSearch")||parent.querySelector("#toolFilters")'),"Pusat Alat belum mencegah search/filter ganda.");
// Worker health can switch to the new build before the static asset edge has
// propagated. Re-fetch the exact versioned Pustaka module on cache-busted URLs
// before concluding that a production deployment is broken. Never skip the
// required handlers; a persistently stale asset must still fail deployment QA.
const libraryMarkers=["aryLibraryHistoryTab","clearHistoryV2","aryLibraryExport","aryLibraryImport"];
for(let attempt=0;attempt<15&&!libraryMarkers.every(marker=>workspaceLibraryAsset.includes(marker));attempt++){
  await new Promise(resolve=>setTimeout(resolve,2000));
  const url="/workspace-library.js?v="+encodeURIComponent(version)+"&verify="+attempt;
  const response=await request(url,{headers:{"Cache-Control":"no-cache","Pragma":"no-cache"}});
  if(response.ok)workspaceLibraryAsset=await response.text();
}
assert.ok(libraryMarkers.every(marker=>workspaceLibraryAsset.includes(marker)),
  "Kontrol/cadangan Pustaka belum lengkap setelah propagasi aset: "+
  libraryMarkers.filter(marker=>!workspaceLibraryAsset.includes(marker)).join(", ")+
  "; ukuran aset: "+workspaceLibraryAsset.length+" bytes.");
const homeRoot=html.indexOf('<section id="home"');
const toolsRoot=html.indexOf('<section id="toolsArea"');
const brandHeader=html.indexOf('id="homeBrandHeader"');
const welcomeHero=html.indexOf('id="v89Welcome"');
assert.ok(homeRoot>=0&&toolsRoot>homeRoot&&brandHeader>homeRoot&&brandHeader<toolsRoot&&welcomeHero>brandHeader&&welcomeHero<toolsRoot&&!html.includes('id="appViewHeader"'),"Header identitas dan hero harus berada hanya di dalam Beranda, bukan menjadi header global.");
assert.ok(workspaceHomeAsset.includes('home.dataset.workspace="home"')&&workspaceLayoutAsset.includes("normalizeWorkspaceLayout")&&workspaceLibraryAsset.includes("window.ARYANZZLibrary")&&workspaceToolsAsset.includes("#toolSearch")&&workspaceNavigationAsset.includes("window.aryanzzShowPanel=showPanel"),"Setiap workspace harus memuat script khusus dan controller navigasi terpisah.");
assert.ok(downloaderAsset.includes("isTikTokPhotoPost")&&downloaderAsset.includes("slice(0,35)"),"Aset downloader.js live belum memuat deteksi TikTok Photo Mode dan galeri foto.");
assert.ok(platformPickerAsset.includes("PLATFORM_GUIDES")&&platformPickerAsset.includes("modeLabels.join"),"Aset v674.js live belum memuat panduan dan label media per platform.");
assert.ok(platformPickerAsset.includes("Tempel tautan TikTok: video atau Photo Mode"),"Placeholder TikTok belum diperbarui pada aset live.");
assert.ok(downloaderCss.includes(".v736-platform-pager")&&downloaderCss.includes("margin:16px 0 26px"),"Aset downloader.css live belum memuat jarak pager mobile yang baru.");

const platformMatrixResponse=await request("/api/platform/status");
assert.equal(platformMatrixResponse.status,200,"Platform status endpoint gagal");
const platformMatrix=await platformMatrixResponse.json();
assert.equal(platformMatrix.platformCount,200,"Status platform harus melaporkan seluruh 200 pilihan");
const expectedPlatforms=["youtube","tiktok","instagram","snackvideo","capcut","pinterest","facebook","x","reddit","vimeo","threads","soundcloud","tiktoklite","facebooklite","snapchat","idnapp","instagramlite","linkedin","wechat","kakaotalk"];
for(const id of expectedPlatforms)assert.ok(platformMatrix.platforms.some(item=>item.id===id),"Platform tidak terdaftar: "+id);
for(const id of ["tiktok","tiktoklite"]){
  const entry=platformMatrix.platforms.find(item=>item.id===id);
  assert.ok(entry?.mediaModes?.includes("video"),id+" harus tetap mendukung video.");
  assert.ok(entry?.mediaModes?.includes("image"),id+" belum mengiklankan dukungan Photo Mode/gambar.");
}
console.log("✔ TikTok and TikTok Lite advertise both video and image media modes.");
console.log("✔ Platform status endpoint exposes all 200 platform choices and preserves the original first page.");

async function waitForVersionedJson(path,label){
  let last="belum tersedia";
  for(let attempt=0;attempt<20;attempt++){
    try{
      const target=new URL(path,base);
      target.searchParams.set("release-check",String(attempt));
      const response=await request(target.pathname+target.search);
      if(response.ok){
        const data=await response.json();
        if(String(data?.buildId||"")===version)return data;
        last="versi "+String(data?.buildId||"kosong");
      }else last="HTTP "+response.status;
    }catch(error){last=String(error.message||error);}
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
  throw new Error(label+" belum mengikuti versi Worker "+version+" setelah menunggu propagasi; respons terakhir: "+last);
}
const release=await waitForVersionedJson("/release.json","Metadata release.json");
const updateManifest=await waitForVersionedJson("/release-manifest.json","Update manifest");
assert.ok(Array.isArray(updateManifest.files)&&updateManifest.files.length>=80,"Update manifest must contain the complete service-worker asset shell");
assert.equal(Number(updateManifest.totalBytes),updateManifest.files.reduce((sum,file)=>sum+(Number(file.bytes)||0),0),"Update manifest total byte size must match its file entries");
assert.ok(updateManifest.files.some(file=>String(file.url||"").includes("update-manager.js")),"Update manifest must include the update manager");
const manifest=await waitForVersionedJson("/manifest.webmanifest?v="+version,"PWA manifest");
assert.equal(release.release,"V2","Public release label must remain V2");
assert.equal(manifest.name,"ARYANZZ","Installed PWA name must use the ARYANZZ brand");
assert.equal(manifest.short_name,"ARYANZZ","Installed PWA short name must use the ARYANZZ brand");
const workspaceManifestResponse=await request("/workspace-manifest.json?v="+version);
assert.equal(workspaceManifestResponse.status,200,"Workspace ownership manifest tidak tersedia");
const workspaceManifest=await workspaceManifestResponse.json();
assert.equal(workspaceManifest.release?.publicVersion,"V2","Live workspace manifest must identify the public V2 release");
for(const key of ["home","tools","library","owner","profile","navigation"])assert.ok(workspaceManifest.workspaces?.[key]?.root,"Workspace manifest kehilangan pemilik: "+key);
const swResponse=await request("/sw.js");
assert.equal(swResponse.status,200,"Service worker tidak tersedia");
const sw=await swResponse.text();
assert.ok(sw.includes("aryanzz-build-"+version),"Namespace cache PWA tidak mengikuti versi build");
assert.ok(sw.includes("ARYANZZ_UPDATE_PROGRESS")&&sw.includes("installReleaseAssets")&&sw.includes("release-manifest.json"),"Service worker must report measurable update-download progress and install the complete release manifest");
assert.ok(sw.includes("/speed-test.js?v="+version),"Service worker belum mencache controller Speed Test dengan versi terbaru");
assert.ok(sw.includes("/link-bypass.js?v="+version),"Service worker belum mencache Link Bypass dengan versi terbaru");
for(const asset of ["workspace-home.css","workspace-tools.css","workspace-library.css","workspace-navigation.css","workspace-home.js","workspace-layout.js","workspace-library.js","workspace-tools.js","workspace-navigation.js","workspace-manifest.json"])assert.ok(sw.includes("/"+asset+"?v="+version),"Service worker belum mencache modul workspace: "+asset);
console.log("✔ Cloudflare Worker health matches expected build: "+version);
console.log("✔ release.json, PWA manifest, homepage, JS/CSS assets and service-worker cache all match "+version);
console.log("✔ Security middleware and Link Bypass validation are active");
console.log("✔ Speed Test ping, download and upload endpoints pass live HTTP checks");
console.log("✔ Homepage, Profile, media tools, adaptive network selector and PWA assets are live");
