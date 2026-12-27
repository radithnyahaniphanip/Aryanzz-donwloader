/* ARYANZZ V67.6 — UI controls */
(()=>{"use strict";
// Older WebKit/Gecko do not expose AbortSignal.any or timeout. Keep bounded
// cancellation without changing platform requests, source validation or permissions.
function mediaAbortSignal(parents=[],ms=0){
 const controller=new AbortController();let timer;
 const cleanup=()=>{clearTimeout(timer);for(const p of parents)p.removeEventListener("abort",cancel);};
 const cancel=event=>{const p=event?.target;controller.abort(p?.reason||new DOMException("Unduhan dibatalkan.","AbortError"));};
 controller.signal.addEventListener("abort",cleanup,{once:true});
 for(const p of parents){if(p.aborted){cancel({target:p});return controller.signal;}p.addEventListener("abort",cancel,{once:true});}
 if(ms>0)timer=setTimeout(()=>controller.abort(new DOMException("Waktu pemeriksaan habis.","TimeoutError")),ms);
 return controller.signal;
}
function saveTitleFile(container,href,filename,label){
 if(window.ARYANZZBrowserDownload?.ready)return window.ARYANZZBrowserDownload.ready(container,href,filename,label);
 const link=document.createElement("a");const supported="download" in link;
 link.href=href;link.download=filename;link.rel="noopener noreferrer";
 link.className="tag";link.textContent=label;
 if(!supported)link.target="_blank";
 container.append(link);if(supported){try{link.click()}catch{}}
 return link;
}

function initSearch(){
const a=$("downloadLinkMode"),b=$("downloadTitleMode"),x=$("linkModePanel"),y=$("titleModePanel"),picker=$("platformPicker");
const results=$("titleSearchResults"),help=$("titleSearchHelp"),searchInput=$("titleSearch"),searchType=$("titleSearchType"),platformSearch=$("platformSearch");
const linkInput=$("url"),linkLabel=$("linkModePanel")?.querySelector("label");
// Audio is a first-class search type; do not silently remove it at runtime.
const platforms={
 youtube:{name:"YouTube",url:q=>"https://www.youtube.com/results?search_query="+encodeURIComponent(q)},
 tiktok:{name:"TikTok",url:q=>"https://www.tiktok.com/search?q="+encodeURIComponent(q)},
 instagram:{name:"Instagram",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:instagram.com "+q)},
 snackvideo:{name:"SnackVideo",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:snackvideo.com "+q)},
 pinterest:{name:"Pinterest",url:q=>"https://www.pinterest.com/search/pins/?q="+encodeURIComponent(q)},
 facebook:{name:"Facebook",url:q=>"https://www.facebook.com/search/videos/?q="+encodeURIComponent(q)},
 x:{name:"X",url:q=>"https://x.com/search?q="+encodeURIComponent(q)},
 reddit:{name:"Reddit",url:q=>"https://www.reddit.com/search/?q="+encodeURIComponent(q)},
 vimeo:{name:"Vimeo",url:q=>"https://vimeo.com/search?q="+encodeURIComponent(q)},
 threads:{name:"Threads",url:q=>"https://www.google.com/search?q="+encodeURIComponent("(site:threads.com OR site:threads.net) "+q)},
 soundcloud:{name:"SoundCloud",url:q=>"https://soundcloud.com/search?q="+encodeURIComponent(q)},
 capcut:{name:"CapCut",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:capcut.com "+q)},
 tiktoklite:{name:"TikTok Lite",url:q=>"https://www.tiktok.com/search?q="+encodeURIComponent(q)},
 facebooklite:{name:"Facebook Lite",url:q=>"https://www.facebook.com/search/videos/?q="+encodeURIComponent(q)},
 snapchat:{name:"Snapchat",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:snapchat.com "+q)},
 idnapp:{name:"IDN App",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:idntimes.com "+q)},
 instagramlite:{name:"Instagram Lite",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:instagram.com "+q)},
 linkedin:{name:"LinkedIn",url:q=>"https://www.linkedin.com/search/results/content/?keywords="+encodeURIComponent(q)},
 wechat:{name:"WeChat",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:wechat.com OR site:weixin.qq.com "+q)},
 kakaotalk:{name:"KakaoTalk",url:q=>"https://www.google.com/search?q="+encodeURIComponent("site:kakao.com "+q)}
};
const PLATFORM_SESSION_KEY="aryanzz:platform-session:v1";
let restoredPlatformSession=null;
try{const raw=sessionStorage.getItem(PLATFORM_SESSION_KEY);if(raw){const parsed=JSON.parse(raw);if(parsed&&typeof parsed==="object")restoredPlatformSession=parsed;}}catch{}
let selected="all",activeMode="link",searchController=null,pageSize=10,currentPage=1,searchRequestId=0,youtubeContinuation="",youtubeSearchQuery="",youtubeSearchLoading=false;
if(typeof restoredPlatformSession?.selected==="string")selected=restoredPlatformSession.selected;
if(restoredPlatformSession?.activeMode==="title")activeMode="title";
const restoredPage=Math.max(1,Math.min(50,Number(restoredPlatformSession?.platformPage)||1));
let platformPageLink=Math.max(1,Math.min(50,Number(restoredPlatformSession?.platformPageLink)||restoredPage));
let platformPageTitle=Math.max(1,Math.min(50,Number(restoredPlatformSession?.platformPageTitle)||restoredPage));
let platformCatalog=[],platformPage=activeMode==="title"?platformPageTitle:platformPageLink;
if(platformSearch&&typeof restoredPlatformSession?.platformQuery==="string")platformSearch.value=restoredPlatformSession.platformQuery;
if(searchInput&&typeof restoredPlatformSession?.titleValue==="string")searchInput.value=restoredPlatformSession.titleValue;
if(searchType&&["video","audio","image"].includes(restoredPlatformSession?.searchType))searchType.value=restoredPlatformSession.searchType;
const persistPlatformSession=()=>{
 try{sessionStorage.setItem(PLATFORM_SESSION_KEY,JSON.stringify({
  selected,activeMode,platformPage,platformPageLink,platformPageTitle,
  platformQuery:platformSearch?.value||"",
  titleValue:searchInput?.value||"",searchType:searchType?.value||"video",
  scrollY:Math.max(0,Number(window.scrollY)||0)
 }));}catch{}
};
window.addEventListener("pagehide",persistPlatformSession);
window.addEventListener("beforeunload",persistPlatformSession);
const PLATFORM_GUIDES={
 youtube:{link:"Tempel tautan video, Shorts, atau audio YouTube…",search:"Cari judul video YouTube…",videoHelp:"YouTube: periksa video atau Shorts publik, lalu pilih format dan kualitas yang tersedia.",imageHelp:"YouTube: cari gambar atau thumbnail publik. Hasil gambar dipisahkan dari hasil video."},
 tiktok:{link:"Tempel tautan TikTok: video atau Photo Mode…",search:"Cari judul video atau foto TikTok…",videoHelp:"TikTok: tautan video diperiksa sebagai MP4; Photo Mode menampilkan foto asli dan bisa dibuat menjadi video slideshow lokal tanpa audio sumber.",imageHelp:"TikTok Photo Mode: cari postingan foto, tampilkan seluruh gambar yang berhasil ditemukan, lalu unduh satu per satu."},
 instagram:{link:"Tempel tautan Reels, postingan foto, atau carousel Instagram…",search:"Cari Reels atau postingan foto Instagram…",videoHelp:"Instagram: periksa Reels/video publik. Postingan carousel akan diperiksa terpisah untuk foto asli.",imageHelp:"Instagram: cari postingan foto atau carousel publik dan unduh foto yang dapat diakses."},
 snackvideo:{link:"Tempel tautan berbagi video SnackVideo…",search:"Cari judul atau caption video SnackVideo…",videoHelp:"SnackVideo: gunakan tautan berbagi postingan publik. Stream akan divalidasi sebelum unduhan.",imageHelp:"SnackVideo: pemeriksaan foto hanya berhasil jika sumber publik mengekspos file gambar asli."},
 pinterest:{link:"Tempel tautan Pin Pinterest (foto atau video)…",search:"Cari Pin foto atau video Pinterest…",videoHelp:"Pinterest: periksa Pin video dan MP4 yang disediakan sumber.",imageHelp:"Pinterest: periksa Pin foto, tampilkan gambar asli, dan unduh gambar yang tersedia."},
 facebook:{link:"Tempel tautan postingan, Reels, foto, atau album Facebook…",search:"Cari video atau foto Facebook…",videoHelp:"Facebook: periksa video/Reels publik dan validasi stream sebelum unduhan.",imageHelp:"Facebook: periksa foto atau album publik; hasil gambar ditampilkan sebagai galeri."},
 x:{link:"Tempel tautan postingan X (video atau gambar)…",search:"Cari postingan video atau gambar di X…",videoHelp:"X: periksa video yang dilampirkan pada postingan publik.",imageHelp:"X: periksa gambar yang dilampirkan pada postingan publik."},
 reddit:{link:"Tempel tautan postingan Reddit (video atau gambar)…",search:"Cari postingan video atau gambar Reddit…",videoHelp:"Reddit: periksa video publik; beberapa sumber mengirim audio terpisah.",imageHelp:"Reddit: periksa galeri gambar pada postingan publik."},
 threads:{link:"Tempel tautan postingan Threads (foto atau video)…",search:"Cari postingan Threads…",videoHelp:"Threads: periksa video publik yang benar-benar memiliki stream media.",imageHelp:"Threads: periksa foto dan galeri pada postingan publik."},
 capcut:{link:"Tempel tautan hasil video publik CapCut…",search:"Cari template atau video CapCut…",videoHelp:"CapCut: gunakan tautan hasil ekspor yang dapat diputar publik; draft privat tidak dapat diambil.",imageHelp:"CapCut: foto sampul atau media gambar hanya tersedia jika tautan publik mengekspos file aslinya."},
 vimeo:{link:"Tempel tautan video Vimeo…",search:"Cari judul video Vimeo…",videoHelp:"Vimeo: periksa video publik yang tidak dilindungi kata sandi.",imageHelp:"Vimeo: gambar hanya tersedia jika halaman publik mengekspos media gambar asli."},
 soundcloud:{link:"Tempel tautan lagu atau audio SoundCloud…",search:"Cari judul lagu SoundCloud…",videoHelp:"SoundCloud adalah platform audio; hasilnya tidak akan dipaksakan menjadi MP4.",imageHelp:"SoundCloud: pencarian gambar tidak tersedia untuk konten audio."}
};
// Drop stale media nodes and their network traffic before moving between modes.
const releaseMediaSurface=node=>{
 if(!node)return;
 node.querySelectorAll("video,audio").forEach(media=>{
  try{media.pause();media.removeAttribute("src");media.load();}catch{}
 });
 node.querySelectorAll("iframe").forEach(frame=>{try{frame.removeAttribute("src");}catch{}});
 node.replaceChildren();node.hidden=true;
};
const mp4SearchControllers=new Set();
const invalidateSearch=()=>{document.querySelector?.("#aryVerifiedOpenMedia")?.remove();document.querySelector?.("#aryDynamicOpenMedia")?.remove();curatedSintelAudioCleanup?.();curatedSintelAudioCleanup=null;curatedSintelCleanup?.();curatedSintelCleanup=null;searchRequestId++;searchController?.abort();searchController=null;for(const controller of mp4SearchControllers)controller.abort();mp4SearchControllers.clear();currentPage=1;youtubeContinuation="";youtubeSearchQuery="";youtubeSearchLoading=false;const button=$("titleSearchBtn");if(button){button.disabled=false;button.textContent="Cari ⌕";}if(help)help.classList.remove("ary-search-pending-help");};
const setMode=(v,{preserveLinkWork=false}={})=>{
 // Catalog hydration must not replace an active playlist tab.
 if(window.ARYANZZPlaylistMode){persistPlatformSession();return;}
 const nextMode=v==="link"?"link":"title";
 const switching=nextMode!==activeMode;
 if(switching){
  platformPage=nextMode==="link"?platformPageLink:platformPageTitle;
  invalidateSearch();
  if(nextMode==="title"&&!preserveLinkWork){
   if(linkInput)linkInput.value="";
   releaseMediaSurface($("downloadResult"));
   document.dispatchEvent(new Event("aryanzz:platform-change"));
  }else if(nextMode!=="title"){
   releaseMediaSurface(results);
  }
 }
 activeMode=nextMode;
 const useLink=activeMode==="link";
 const entry=platformCatalog.find(platform=>platform.id===selected);
 const modes=entry?.inputModes||["link","search"];
 const canLink=selected==="all"||modes.includes("link");
 const canSearch=selected==="all"||modes.includes("search");
 const searchKind=searchType?.value==="image"?"image":searchType?.value==="audio"?"audio":"video";
 const canSearchKind=selected==="all"
  ?(!platformCatalog.length||platformCatalog.some(platform=>(platform.searchModes||[]).includes(searchKind)&&!platform.aliasOf))
  :canSearch&&(entry?.searchModes||[]).includes(searchKind);
 const platformName=selected==="all"?"Semua platform":(platforms[selected]?.name||entry?.name||selected);
 if(x)x.hidden=!useLink;
 if(y)y.hidden=useLink;
 const workCard=document.querySelector("#home .v674-download");
 if(workCard)workCard.dataset.mode=useLink?"link":"title";
 const workspaceHeading=document.getElementById("aryWorkspaceHeadline");
 if(workspaceHeading)workspaceHeading.textContent=useLink?"Tempel tautan, mulai berkarya":"Cari media dari judul";
 const allButton=picker?.querySelector('[data-platform="all"]');
 if(allButton)allButton.hidden=false;
 if(a){a.hidden=false;a.disabled=false;a.classList.toggle("active",useLink);a.setAttribute("aria-selected",String(useLink))}
 if(b){b.hidden=false;b.disabled=false;b.classList.toggle("active",!useLink);b.setAttribute("aria-selected",String(!useLink))}
 const setNotice=(panel,show,message)=>{
  if(!panel)return;
  let note=panel.querySelector(":scope > .v674-mode-unavailable");
  if(show){
   if(!note){note=document.createElement("p");note.className="v674-mode-unavailable";note.setAttribute("role","status");panel.prepend(note);}
   note.textContent=message;
  }else if(note)note.remove();
 };
 setNotice(x,!canLink,"Platform "+platformName+" belum memiliki jalur pemeriksaan tautan khusus. Kolom tetap tersedia dan ARYANZZ akan mencoba deteksi umum jika sumbernya mendukung.");
 setNotice(y,!canSearchKind,canSearch
  ?"Platform "+platformName+" belum mendukung pencarian "+(searchKind==="image"?"gambar":"video")+" secara langsung. Untuk pencarian video, ARYANZZ akan mencoba YouTube sebagai cadangan."
  :"Platform "+platformName+" belum menyediakan pencarian judul terverifikasi. Untuk video, ARYANZZ akan mencoba YouTube sebagai cadangan.");
 persistPlatformSession();
};
a?.addEventListener("click",()=>{setMode("link");renderPlatformPage(platformPage)});
const selectTitleMode=(options={})=>{setMode("title",options);updateSearchHelp();renderPlatformPage(platformPage)};
b?.addEventListener("click",selectTitleMode);

const setPlatform=(id,options={})=>{
 const next=(id==="all"||platforms[id])?id:"youtube";
 const preserveLink=options.preserveLink===true,preserveOutput=options.preserveOutput===true,silent=options.silent===true;
 window.aryanzzSelectedPlatform=()=>selected;
 if(next!==selected){
  invalidateSearch();
  if(!silent&&!preserveLink&&linkInput)linkInput.value="";
  if(!silent&&searchInput)searchInput.value="";
  if(!preserveOutput){releaseMediaSurface($("downloadResult"));releaseMediaSurface(results);}

  if(help)help.textContent=(silent?"Platform terdeteksi otomatis: ":"Platform berubah ke ")+(next==="all"?"Semua platform yang mendukung mode pencarian":(platforms[next]?.name||"platform pilihan"))+". Panduan tempel tautan dan pencarian ikut menyesuaikan.";
  if(!silent)document.dispatchEvent(new Event("aryanzz:platform-change"));
 }
 selected=next;
 const entry=platformCatalog.find(platform=>platform.id===selected);
 if(searchType&&selected!=="all"){
  const supportedModes=entry?.searchModes||[];
  if(selected==="pinterest"&&supportedModes.includes("image"))searchType.value="image";
  else if(!supportedModes.includes(searchType.value))searchType.value=supportedModes.includes("video")?"video":supportedModes.includes("image")?"image":"video";
 }
 picker?.querySelectorAll("[data-platform]").forEach(btn=>{
  const active=btn.dataset.platform===selected;
  btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));
 });
 const modes=entry?.mediaModes||[];
 const searchMode=searchType?.value==="image"?"image":searchType?.value==="audio"?"audio":"video";
 const supportedCount=platformCatalog.filter(platform=>(platform.searchModes||[]).includes(searchMode)&&!platform.aliasOf).length;
 const name=selected==="all"?"Semua "+supportedCount+" platform "+(searchMode==="image"?"gambar":"video"):(platforms[selected]?.name||entry?.name||selected);
 const guide=PLATFORM_GUIDES[selected]||{};
 if(linkLabel)linkLabel.textContent=selected==="all"?"TEMPEL TAUTAN MEDIA":"TEMPEL TAUTAN "+name.toUpperCase();
 if(linkInput){
  const types=[modes.includes("video")?"video":"",modes.includes("image")?"foto":"",modes.includes("audio")?"audio":""].filter(Boolean).join(" atau ");
  linkInput.placeholder=selected==="all"?"Tempel tautan video, gambar, atau audio dari platform yang didukung…":(guide.link||(types?"Tempel tautan "+name+" ("+types+")…":"Tempel tautan publik "+name+"…"));
 }
 const searchLabel=y?.querySelector("label");
 if(searchLabel)searchLabel.textContent="CARI JUDUL · "+name.toUpperCase();
 if(searchInput)searchInput.placeholder=guide.search||"Cari judul atau kata kunci di "+name+"…";
 picker?.setAttribute("data-selected-platform",selected);
 updateSearchHelp();setMode(activeMode);renderPlatformPage(platformPage);persistPlatformSession();
};
picker?.addEventListener("click",e=>{const btn=e.target.closest("[data-platform]");if(btn)setPlatform(btn.dataset.platform)});
window.aryanzzSelectedPlatform=()=>selected;window.aryanzzAutoSelectPlatform=id=>setPlatform(id,{preserveLink:true,preserveOutput:true,silent:true});picker?.setAttribute("data-selected-platform",selected);
/* Validate pasted link provenance without changing the user's explicit
 * platform selection. "Semua platform" accepts any recognized public source. */
function detectPlatformFromPastedLink(){
 if(!linkInput)return;
 const text=String(linkInput.value||"").trim();
 if(!/^https?:\/\/\S+$/i.test(text))return;
 let parsed;
 try{parsed=new URL(text)}catch{return}
 if(!["https:","http:"].includes(parsed.protocol))return;
 let name="";
 try{name=String(window.aryanzzPlatformForUrl?.(parsed.href)||"").toLowerCase()}catch{}
 const host=parsed.hostname.toLowerCase().replace(/^www\./,"");
 if(!name){
  if(host==="youtu.be"||host==="youtube.com"||host.endsWith(".youtube.com")||host==="youtube-nocookie.com")name="youtube";
  else if(host==="vt.tiktok.com"||host==="vm.tiktok.com"||host==="tiktok.com"||host.endsWith(".tiktok.com"))name="tiktok";
  else if(host==="fb.watch"||host==="facebook.com"||host.endsWith(".facebook.com"))name="facebook";
  else if(host==="instagram.com"||host.endsWith(".instagram.com"))name="instagram";
  else if(host==="x.com"||host==="twitter.com")name="x";
 }
 const aliases={tiktoklite:"tiktok",instagramlite:"instagram",facebooklite:"facebook",twitter:"x"};
 name=aliases[name]||name;
 if(name&&selected!=="all"&&name!==({tiktoklite:"tiktok",instagramlite:"instagram",facebooklite:"facebook",twitter:"x"}[selected]||selected)){
  if(help)help.textContent="🚫 Tautan kamu berasal dari media lain, perhatikan lagi untuk memeriksa tautan yg benar.";
  linkInput.setAttribute("aria-invalid","true");
 }else linkInput.removeAttribute("aria-invalid");
}
linkInput?.addEventListener("input",()=>{
 releaseMediaSurface($("downloadResult"));
 document.dispatchEvent(new Event("aryanzz:platform-change"));
 detectPlatformFromPastedLink();
});
linkInput?.addEventListener("change",detectPlatformFromPastedLink);
linkInput?.addEventListener("paste",()=>setTimeout(detectPlatformFromPastedLink,0));
setMode(activeMode);
const updateSearchHelp=()=>{
 if(!help)return;
 const mode=searchType?.value==="image"?"image":searchType?.value==="audio"?"audio":"video";
 const count=platformCatalog.filter(platform=>(platform.searchModes||[]).includes(mode)&&!platform.aliasOf).length;
 const name=selected==="all"?"semua "+count+" platform "+(mode==="image"?"gambar":"video"):(platforms[selected]?.name||selected);
 const guide=PLATFORM_GUIDES[selected]||{};
 const entry=platformCatalog.find(platform=>platform.id===selected);
 const supported=selected==="all"||((entry?.searchModes||[]).includes(mode));
 if(selected==="all")help.textContent=mode==="image"?"Pencarian judul memeriksa "+count+" provider gambar. Hanya file gambar yang lolos verifikasi yang ditampilkan.":"Pencarian judul mencari hasil pada seluruh domain platform yang terdaftar; YouTube hanya tambahan dalam mode Semua Platform.";
 else if(!supported)help.textContent=(platforms[selected]?.name||entry?.name||selected)+" belum mendukung pencarian "+(mode==="image"?"gambar":mode==="audio"?"audio":"video")+" secara langsung. Gunakan pencarian resmi platform atau tempel tautan publiknya.";
 else if(mode==="image")help.textContent=guide.imageHelp||"Foto dan gambar publik dari "+name+". Hanya file gambar yang berhasil diverifikasi yang akan ditampilkan.";
 else help.textContent=guide.videoHelp||"Cari video publik langsung dari "+name+". Hasil dari platform lain tidak akan dicampurkan.";
};
searchType?.addEventListener("change",()=>{
 invalidateSearch();releaseMediaSurface(results);
 updateSearchHelp();
 setMode(activeMode);
 if(activeMode==="title"){platformPageTitle=1;platformPage=1;}
 renderPlatformPage(platformPage);
 persistPlatformSession();
});
const duration=v=>{if(v==null||v===""||!Number.isFinite(Number(v))||Number(v)<=0||Number(v)>86400)return "";const n=Math.floor(Number(v)),h=Math.floor(n/3600),m=Math.floor(n%3600/60),sec=String(n%60).padStart(2,"0");return h?h+":"+String(m).padStart(2,"0")+":"+sec:m+":"+sec};
const SEARCH_PLATFORM_ALIASES={tiktoklite:"tiktok",instagramlite:"instagram",facebooklite:"facebook",twitter:"x"};
let SEARCH_PLATFORM_DOMAINS={
youtube:["youtube.com","youtu.be"],tiktok:["tiktok.com"],instagram:["instagram.com","instagr.am"],snackvideo:["snackvideo.com"],
capcut:["capcut.com"],pinterest:["pinterest.com","pin.it"],facebook:["facebook.com","fb.watch"],x:["x.com","twitter.com"],
reddit:["reddit.com","redd.it"],vimeo:["vimeo.com"],threads:["threads.com","threads.net"],soundcloud:["soundcloud.com"],
snapchat:["snapchat.com"],idnapp:["idntimes.com"],linkedin:["linkedin.com"],wechat:["wechat.com","weixin.qq.com"],kakaotalk:["kakao.com"]
};
const platformTemplates=new Map();
picker?.querySelectorAll("[data-platform]").forEach(button=>{if(button.dataset.platform!=="all")platformTemplates.set(button.dataset.platform,button.cloneNode(true))});
const allPlatformButton=picker?.querySelector('[data-platform="all"]')||null;
const platformPager=$("platformPager"),platformPrev=$("platformPrev"),platformNext=$("platformNext"),platformPageLabel=$("platformPageLabel");
const platformPageSize=20;
function renderPlatformPage(nextPage){
 if(!picker||!platformCatalog.length)return;
 const query=String(platformSearch?.value||"").normalize("NFKC").trim().toLocaleLowerCase("id-ID");
 const mode=searchType?.value==="image"?"image":searchType?.value==="audio"?"audio":"video";
 const catalogForMode=activeMode==="link"?platformCatalog:platformCatalog.filter(platform=>Array.isArray(platform.searchModes)&&platform.searchModes.includes(mode));
 let matches=catalogForMode;
 if(query){
  matches=catalogForMode.filter(platform=>String(platform.name||"").normalize("NFKC").toLocaleLowerCase("id-ID").includes(query));
  const exact=matches.filter(platform=>String(platform.name||"").normalize("NFKC").trim().toLocaleLowerCase("id-ID")===query);
  if(exact.length)matches=exact;
 }
 const totalPages=Math.max(1,Math.ceil(matches.length/platformPageSize));
 platformPage=Math.max(1,Math.min(totalPages,Number(nextPage)||1));
 if(activeMode==="link")platformPageLink=platformPage;else platformPageTitle=platformPage;
 const start=(platformPage-1)*platformPageSize;
 const visible=matches.slice(start,start+platformPageSize);
 picker.replaceChildren();
 if(allPlatformButton){
  const supportedCount=platformCatalog.filter(platform=>(platform.searchModes||[]).includes(mode)&&!platform.aliasOf).length;
  const allLabel=allPlatformButton.querySelector("span:last-child");if(allLabel)allLabel.textContent=activeMode==="link"?"Semua 200":"Semua "+(mode==="image"?"gambar":"video")+" · "+supportedCount;
  allPlatformButton.title=activeMode==="link"?"Tempel tautan dari 200 platform. Sistem mendeteksi sumber berdasarkan URL.":"Cari di "+supportedCount+" platform dengan provider "+(mode==="image"?"gambar":"video")+" terverifikasi";
  allPlatformButton.hidden=!!query||(activeMode!=="link"&&supportedCount===0);
  if(!query)picker.append(allPlatformButton);
 }
 if(!visible.length){
  const empty=document.createElement("p");empty.className="v736-platform-empty";empty.setAttribute("role","status");
  empty.textContent="Platform tidak ditemukan. Coba nama lain.";
  picker.append(empty);
 }
 for(const platform of visible){
  let button=platformTemplates.get(platform.id)?.cloneNode(true);
  if(!button){
   button=document.createElement("button");button.type="button";button.className="v736-platform";
   const logo=document.createElement("span");logo.className="v736-logo v736-favicon-logo";
   const image=document.createElement("img");image.alt="";image.loading="lazy";image.decoding="async";
   const domain=platform.domains?.[0]||"";
   image.src="https://www.google.com/s2/favicons?domain="+encodeURIComponent(domain)+"&sz=64";
   image.addEventListener("error",()=>{logo.textContent=String(platform.name||"?").slice(0,2).toUpperCase();image.remove()},{once:true});
   logo.append(image);
   const label=document.createElement("span");label.textContent=platform.name;
   button.append(logo,label);
  }
  button.dataset.platform=platform.id;button.setAttribute("aria-label",platform.name);button.title=platform.extractorStatus==="experimental"?platform.name+" · jalur auto-detect eksperimental, belum terverifikasi":"Jalur provider khusus";
  const label=button.querySelector("span:last-child");if(label)label.textContent=platform.name;
  if(platform.aliasOf){
   const source=platformTemplates.get(platform.aliasOf)?.querySelector(".v736-logo");
   const oldLogo=button.querySelector(".v736-logo");
   if(source&&oldLogo)oldLogo.replaceWith(source.cloneNode(true));
  }
  const oldTier=button.querySelector(".v736-platform-tier");
  const modeLabels=(activeMode==="link"?(platform.mediaModes||[]):(platform.searchModes||[])).map(mode=>({video:"Video",image:"Foto",audio:"Audio"}[mode]||"")).filter(Boolean);
  const tier=oldTier||document.createElement("small");
  tier.className="v736-platform-tier";
  tier.dataset.status=platform.extractorStatus||"experimental";
  tier.textContent=(platform.extractorStatus==="experimental"?"Auto · ":"")+(modeLabels.join(" + ")||"Tautan");
  tier.title=platform.extractorStatus==="experimental"
    ?"Provider komunitas dan deteksi otomatis; keberhasilan bergantung pada akses publik serta format yang disediakan platform."
    :"Jalur provider khusus; jenis media mengikuti format yang benar-benar tersedia dari sumber.";
  if(!oldTier)button.append(tier);
  button.classList.toggle("active",button.dataset.platform===selected);
  button.setAttribute("aria-pressed",String(button.dataset.platform===selected));
  picker.append(button);
 }
 if(platformPager)platformPager.hidden=matches.length<=platformPageSize;
 if(platformPageLabel)platformPageLabel.textContent=query
  ?(matches.length?matches.length+" platform cocok untuk “"+String(platformSearch.value).trim()+"”":"Tidak ada platform yang cocok")
  :matches.length?"Halaman "+platformPage+" / "+totalPages+" · "+(start+1)+"–"+(start+visible.length)+" dari "+matches.length:"Tidak ada provider "+(mode==="image"?"gambar":"video")+" terverifikasi di katalog ini";
 if(platformPrev){platformPrev.textContent="← Sebelumnya";platformPrev.disabled=platformPage<=1;}
 if(platformNext){platformNext.textContent="Berikutnya →";platformNext.disabled=platformPage>=totalPages;}
 if(platformPager)platformPager.setAttribute("aria-busy","false");
 persistPlatformSession();
}
async function loadPlatformCatalog(){
 const setBusy=busy=>{
  if(platformPager){platformPager.hidden=false;platformPager.setAttribute("aria-busy",String(busy));}
  if(platformPrev)platformPrev.disabled=busy;
  if(platformNext){platformNext.disabled=busy;platformNext.textContent="Berikutnya →";}
 };
 setBusy(true);
 if(platformPageLabel)platformPageLabel.textContent="Menyiapkan katalog platform…";
 let catalog=null,apiError=null;
 for(let attempt=0;attempt<2&&!catalog;attempt++){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),3200);
  try{
   const response=await fetch("/api/platform/status",{cache:"no-store",credentials:"same-origin",headers:{accept:"application/json"},signal:controller.signal});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data.platforms)||data.platforms.length!==200)throw new Error("Respons katalog tidak lengkap.");
   catalog=data.platforms;
  }catch(error){apiError=error;}
  finally{clearTimeout(timeout);}
  if(!catalog&&attempt===0)await new Promise(resolve=>setTimeout(resolve,180));
 }
 let source="api";
 if(!catalog){
  source="local";
  catalog=window.ARYANZZ_PLATFORM_CATALOG_FALLBACK;
 }
 if(!Array.isArray(catalog)||catalog.length!==200){
  console.warn("ARYANZZ platform catalogue fallback unavailable:",apiError);
  setBusy(false);
  if(platformPageLabel)platformPageLabel.textContent="Platform utama tetap tersedia.";
  if(platformPager)platformPager.hidden=true;
  if(platformNext)platformNext.disabled=true;
  return;
 }
 platformCatalog=catalog;
 for(const platform of platformCatalog){
  if(!platforms[platform.id]){
   const domains=platform.domains||[];
   platforms[platform.id]={name:platform.name,url:q=>"https://www.google.com/search?q="+encodeURIComponent((domains.length?domains.map(domain=>"site:"+domain).join(" OR "):platform.name)+" "+q)};
  }else platforms[platform.id].name=platform.name;
 }
 SEARCH_PLATFORM_DOMAINS=Object.fromEntries(platformCatalog.map(platform=>[platform.id,platform.domains||[]]));
 window.ARYANZZ_PLATFORM_CATALOG=platformCatalog;
 window.aryanzzPlatformForUrl=raw=>{
  try{const host=new URL(raw).hostname.toLowerCase().replace(/^www\./,"");const found=platformCatalog.find(platform=>(platform.domains||[]).some(domain=>host===domain||host.endsWith("."+domain)));return found?.aliasOf||found?.id||null}catch{return null}
 };
 window.aryanzzPlatformNameForId=id=>platforms[id]?.name||platformCatalog.find(platform=>platform.id===id)?.name||id;
 if(platformPager)platformPager.dataset.catalogSource=source;
 setBusy(false);
 try{setPlatform(selected)}catch(error){
  console.warn("ARYANZZ platform catalogue render:",error);
  try{renderPlatformPage(1)}catch(renderError){console.warn("ARYANZZ platform page render:",renderError);}
 }
 if(platformPageLabel&&source==="local"&&!platformPageLabel.textContent)platformPageLabel.textContent="200 platform siap";
 const restoreScroll=Number(restoredPlatformSession?.scrollY)||0;
 if(restoreScroll>0)requestAnimationFrame(()=>window.scrollTo({top:restoreScroll,behavior:"auto"}));
 persistPlatformSession();
}
platformPrev?.addEventListener("click",()=>renderPlatformPage(platformPage-1));
platformNext?.addEventListener("click",()=>{
 if(!platformCatalog.length)return;
 renderPlatformPage(platformPage+1);
});
platformSearch?.addEventListener("input",()=>{
 platformPageLink=1;platformPageTitle=1;platformPage=1;
 renderPlatformPage(1);persistPlatformSession();
});
linkInput?.addEventListener("input",persistPlatformSession);
searchInput?.addEventListener("input",persistPlatformSession);
loadPlatformCatalog();
function searchDomainsForPlatform(platform){
 const key=SEARCH_PLATFORM_ALIASES[platform]||platform;
 if(key==="all"){
  const domains=platformCatalog.flatMap(item=>Array.isArray(item.domains)?item.domains:[]);
  return [...new Set(domains.length?domains:Object.values(SEARCH_PLATFORM_DOMAINS).flat())];
 }
 const entry=platformCatalog.find(item=>item.id===key);
 const root=entry?.aliasOf?platformCatalog.find(item=>item.id===entry.aliasOf):null;
 const domains=[...(entry?.domains||[]),...(root?.domains||[]),...(SEARCH_PLATFORM_DOMAINS[key]||[])];
 return [...new Set(domains)];
}
function platformDisplayName(id){
 return platformCatalog.find(item=>item.id===id)?.name||platforms[id]?.name||id||"Media sosial";
}
function searchThumbnailUrl(item){
 const raw=String(item?.thumbnail||"").trim();
 try{const url=new URL(raw);if(url.protocol==="https:")return url.href}catch{}
 try{
  const source=new URL(item?.url||"");
  const host=source.hostname.toLowerCase().replace(/^www\./,"");
  if(host==="youtu.be"||host.endsWith(".youtube.com")||host==="youtube.com"){
   const id=source.hostname==="youtu.be"?source.pathname.split("/").filter(Boolean)[0]:source.searchParams.get("v")||source.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
   if(id&&/^[A-Za-z0-9_-]{6,20}$/.test(id))return "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
  }
 }catch{}
 return "";
}
function searchResultBelongsTo(item,platform){
 const key=SEARCH_PLATFORM_ALIASES[platform]||platform;
 const mode=searchType?.value==="image"?"image":searchType?.value==="audio"?"audio":"video";
 let host="";try{host=new URL(item?.url||item?.sourceUrl||"").hostname.toLowerCase().replace(/^www\./,"")}catch{return false}
 const entry=platformCatalog.find(candidate=>(candidate.domains||[]).some(domain=>host===String(domain).toLowerCase().replace(/^www\./,"")||host.endsWith("."+String(domain).toLowerCase().replace(/^www\./,""))));
 if(!entry||!(entry.searchModes||[]).includes(mode))return false;
 if(key==="all")return true;
 return searchDomainsForPlatform(key).some(domain=>host===String(domain).toLowerCase().replace(/^www\./,"")||host.endsWith("."+String(domain).toLowerCase().replace(/^www\./,"")));
}
function showFallback(target,q,kind="video"){
const card=document.createElement("article");card.className="v674-search-result v736-search-handoff";
if(kind==="audio"){
 const title=document.createElement("h3");title.textContent="Audio belum tersedia untuk diputar";
 const note=document.createElement("p");note.textContent="Belum ada hasil audio publik yang dapat diverifikasi dari sumber yang dipilih. ARYANZZ tidak akan mengalihkanmu ke situs atau aplikasi lain. Coba judul yang lebih spesifik atau pilih sumber audio yang didukung.";
 card.append(title,note);results.append(card);return;
}
const useYoutube=kind!=="image"&&selected==="all";
const title=document.createElement("h3");title.textContent=useYoutube?"Pencarian YouTube sebagai cadangan":"Pencarian "+target.name+" belum mengirim hasil";
const note=document.createElement("p");note.textContent=useYoutube
 ?"Pencarian semua platform belum memberikan hasil. YouTube ditawarkan sebagai sumber tambahan; hasil tetap harus diperiksa sebelum diunduh."
 :"Hasil internal belum tersedia atau sedang dibatasi. Buka pencarian sumber eksternal, lalu tempel tautan postingan publik di ARYANZZ untuk memeriksa format media yang benar-benar tersedia.";
const fallbackQuery=selected==="all"?"":searchDomainsForPlatform(selected).map(domain=>"site:"+domain).join(" OR ");
const href=kind==="image"
 ?"https://www.google.com/search?tbm=isch&q="+encodeURIComponent([fallbackQuery,q].filter(Boolean).join(" "))
 :useYoutube
  ?"https://www.youtube.com/results?search_query="+encodeURIComponent(q)
  :target.url(q);
const open=document.createElement("a");open.className="primary";open.href=href;open.target="_blank";open.rel="noopener noreferrer";open.textContent=kind==="image"?"Buka pencarian gambar ↗":useYoutube?"Cari di YouTube ↗":"Buka pencarian "+target.name+" ↗";
card.append(title,note,open);results.append(card);
}
function safeImageProxy(raw){
try{const url=new URL(raw,location.origin);return url.origin===location.origin&&["/api/social-image-file","/api/image/file"].includes(url.pathname)?url.href:""}catch{return ""}
}
function inspectSearchResultInDownloader(item,platform,mode="video"){
 return openSearchMedia(item,platform,mode,false);
}
function openSearchMedia(item,platform,mode,save){
 const input=$("url"),analyze=$("analyze");
 if(!input||!analyze||!item?.url)return false;
 let source;try{source=new URL(item.url)}catch{return false}
 if(source.protocol!=="https:"||source.username||source.password||source.port)return false;
 const selectedSource=SEARCH_PLATFORM_ALIASES[platform]||platform;
 if(platforms[selectedSource])setPlatform(selectedSource,{preserveLink:true,preserveOutput:true});
 setMode("link");
 input.value=source.href;
 input.dispatchEvent(new Event("input",{bubbles:true}));
 if(mode==="audio"||mode==="video"){
  window.ARYANZZMediaIntent={url:source.href,mode};
  if(save)window.ARYANZZMediaIntent.save=true;
  window.ARYANZZ_REQUESTED_MEDIA_MODE=mode;
 }else{
  delete window.ARYANZZMediaIntent;
  delete window.ARYANZZ_REQUESTED_MEDIA_MODE;
 }
 analyze.click();
 $("downloadResult")?.scrollIntoView({behavior:"smooth",block:"nearest"});
 return true;
}
// The Search result MP4 action never invents a download URL. It resolves the
// actual public posting and asks the existing safe media proxy to verify bytes.
async function downloadSearchResultMp4(item,platform,button,status){
 const source=SEARCH_PLATFORM_ALIASES[platform]||platform;
 let post;
 try{post=new URL(item?.url||"")}catch{status.textContent="Alamat hasil pencarian tidak valid.";return}
 const validHost=(host,domain)=>host===domain||host.endsWith("."+domain);
 const allowed={
  tiktok:["tiktok.com"],instagram:["instagram.com"],
  facebook:["facebook.com","fb.watch"],threads:["threads.net","threads.com"],
  x:["x.com","twitter.com"],pinterest:["pinterest.com"],reddit:["reddit.com"],
  snackvideo:["snackvideo.com"],capcut:["capcut.com"],vimeo:["vimeo.com"]
 };
 if(post.protocol!=="https:"||!allowed[source]?.some(domain=>validHost(post.hostname.toLowerCase(),domain))){
  status.textContent="🚫 Sumber hasil berbeda dari platform. Unduhan tidak diteruskan.";return;
 }
 const ctl=new AbortController();mp4SearchControllers.add(ctl);
 const requestNumber=searchRequestId;
 const original=button.textContent;
 button.disabled=true;button.textContent="Memeriksa MP4…";
 const cancel=document.createElement("button");cancel.type="button";cancel.className="tag";cancel.textContent="Batalkan pemeriksaan";
 cancel.addEventListener("click",()=>{ctl.abort();status.textContent="Pemeriksaan dibatalkan.";button.disabled=false;button.textContent=original;cancel.remove();},{once:true});
 button.after(cancel);
 try{
  let media=null,lastError="";
  for(const fast of [true,false]){
   if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
   status.textContent=fast?"Memeriksa tautan MP4 asli…":"Sumber utama tidak memberi MP4; mencoba penyedia alternatif…";
   let response;
   try{response=await fetch("/api/platform/info",{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({url:post.href,expectedPlatform:source,fast}),
    signal:mediaAbortSignal([ctl.signal],fast?40000:85000),
    cache:"no-store"
   });}catch(error){
    if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
    lastError=error?.name==="TimeoutError"?"Pemeriksaan sumber melewati batas waktu.":String(error?.message||error);
    if(fast)continue;throw new Error(lastError);
   }
   const data=await response.json().catch(()=>({error:"Respons provider bukan JSON."}));
   const accessRestricted=["CREATOR_DOWNLOAD_DISABLED","YOUTUBE_SERVER_VERIFICATION_REQUIRED","LOGIN_REQUIRED","PRIVATE_VIDEO","SECURITY_VERIFICATION_REQUIRED"].includes(String(data.code||data.errorCode||"").toUpperCase())||
     ["login_required","source_unavailable_or_restricted","security_verification_required","private"].includes(String(data.errorType||"").toLowerCase())||
     /sign in to confirm.{0,40}not a bot|verifikasi keamanan|security verification required/i.test(String(data.error||""));
   if(accessRestricted){status.textContent="Sumber membatasi akses atau unduhan. Tidak ada file yang diteruskan.";return;}
   if(!response.ok){lastError=String(data.error||"Provider HTTP "+response.status);if([400,401,403,429].includes(response.status)){
    status.textContent=lastError.slice(0,190);return;
   }continue;}
   media=(Array.isArray(data.formats)?data.formats:[])
    .filter(format=>format?.mode==="video"&&!format.videoOnly&&String(format.ext||"").toLowerCase()==="mp4")
    .sort((a,b)=>(Number(b.height)||0)-(Number(a.height)||0))
    .find(format=>{
      try{
       const u=new URL(format.downloadUrl,location.origin);
       return u.origin===location.origin&&u.pathname==="/api/social-file";
      }catch{return false}
    });
   if(media)break;
   lastError="Postingan ditemukan, tetapi penyedia belum mengirim file MP4 yang lengkap.";
  }
  if(!media)throw new Error(lastError||"MP4 asli tidak ditemukan.");
  if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
  status.textContent="Memvalidasi file MP4 sebelum download…";
  const link=new URL(media.downloadUrl,location.origin);
  if(link.origin!==location.origin||link.pathname!=="/api/social-file")
   throw new Error("Tautan MP4 tidak melewati pemeriksa media ARYANZZ.");
  const recordedSource=new URL(link.searchParams.get("source")||"");
  if(recordedSource.protocol!=="https:"||recordedSource.href!==post.href||
    !allowed[source]?.some(domain=>validHost(recordedSource.hostname.toLowerCase(),domain)))
   throw new Error("Tautan sumber file MP4 tidak sama persis dengan hasil pencarian.");
  const probe=new URL(link.href);probe.searchParams.set("probe","1");
  const validation=await fetch(probe.href,{
    signal:mediaAbortSignal([ctl.signal],22000),
    headers:{accept:"application/json"},cache:"no-store"
  });
  const proof=await validation.json().catch(()=>({}));
  if(!validation.ok||proof.valid!==true||String(proof.extension||"").toLowerCase()!=="mp4"||
    !String(proof.mimeType||"").toLowerCase().startsWith("video/mp4"))
   throw new Error(proof.error||"File yang dikembalikan bukan MP4 asli yang terverifikasi.");
  if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
  status.textContent="MP4 "+(media.height?media.height+"p ":"")+"terverifikasi. Jika unduhan belum muncul, tekan Simpan.";
  saveTitleFile(status,link.href,(String(item.title||"aryanzz-video").replace(/[^\p{L}\p{N} _.-]/gu,"").trim().slice(0,65)||"aryanzz-video")+".mp4","⬇ Simpan MP4");
 }catch(error){
  if(!ctl.signal.aborted&&requestNumber===searchRequestId){
   status.textContent="MP4 belum bisa disimpan: "+String(error.message||error).slice(0,190)+". Pemeriksaan lengkap tersedia untuk memilih format lain.";
   const retry=document.createElement("button");retry.type="button";retry.className="tag";retry.textContent="Periksa tautan lengkap";
   retry.addEventListener("click",()=>{if(!inspectSearchResultInDownloader(item,source,"video"))status.textContent="Pemeriksa tautan belum siap. Periksa ulang hasil ini.";},{once:true});status.append(retry);
  }
 }finally{
  mp4SearchControllers.delete(ctl);cancel.remove();
  if(requestNumber===searchRequestId){button.disabled=false;button.textContent=original;}
 }
}
async function saveVerifiedSearchMp3(item,button,feedback){
 const previous=button.textContent;
 const ctl=new AbortController();mp4SearchControllers.add(ctl);const requestNumber=searchRequestId;
 button.disabled=true;button.textContent="Memvalidasi MP3…";
 try{
  const original=new URL(item.url);
  const file=new URL(item.downloadUrl,location.origin);
  if(original.protocol!=="https:"||file.origin!==location.origin||file.pathname!=="/api/social-file")
   throw Error("Tautan file bukan berasal dari pemeriksa media ARYANZZ.");
  const recorded=file.searchParams.get("source");
  let recordedUrl;
  try{recordedUrl=new URL(recorded||"")}catch{throw Error("Bukti tautan sumber asli tidak tersedia.");}
  if(recordedUrl.protocol!=="https:"||recordedUrl.href!==original.href||
    recordedUrl.username||recordedUrl.password||recordedUrl.port||
    file.searchParams.get("mode")!=="audio"||file.searchParams.get("ext")!=="mp3")
   throw Error("Tautan sumber atau format MP3 tidak sama persis dengan hasil pencarian.");
  const probe=new URL(file.href);
  probe.searchParams.set("probe","1");
  const result=await fetch(probe.href,{cache:"no-store",
   headers:{accept:"application/json"},signal:mediaAbortSignal([ctl.signal],22000)});
  const check=await result.json().catch(()=>({}));
  if(!result.ok||check.valid!==true||String(check.extension||"").toLowerCase()!=="mp3"||
   !String(check.mimeType||"").toLowerCase().startsWith("audio/mpeg"))
   throw Error(check.error||"File MP3 belum terverifikasi dan mungkin sudah kedaluwarsa.");
  if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
  feedback.textContent="File MP3 asli terverifikasi. Jika unduhan belum muncul, tekan Simpan.";
  saveTitleFile(feedback,file.href,(String(item.title||"aryanzz-audio").replace(/[^\p{L}\p{N} _-]/gu,"").trim().slice(0,70)||"aryanzz-audio")+".mp3","⬇ Simpan MP3");
 }catch(error){
  if(ctl.signal.aborted||requestNumber!==searchRequestId)return;
  feedback.textContent="Tautan MP3 lama tidak valid: "+String(error?.message||error).slice(0,120);
  // Retry only the exact original provider, never a similarly titled remix.
  if(window.ARYANZZAudioMP3?.canDownload?.(item.url)){
   feedback.textContent="Mencoba mesin MP3 dari tautan asli…";
   await window.ARYANZZAudioMP3.downloadSmart({
    url:item.url,title:item.title,platform:SEARCH_PLATFORM_ALIASES[item.platform]||item.platform
   },button,feedback,192);
  }
 }finally{mp4SearchControllers.delete(ctl);if(requestNumber===searchRequestId){button.disabled=false;button.textContent=previous;}}
}
function render(items,target,q,unavailableCount=0,imageItems=[],append=false){
if(!append)results.replaceChildren();
const mediaCount=Array.isArray(items)?items.length:0,images=Array.isArray(imageItems)?imageItems:[];
if(!mediaCount&&!images.length)showFallback(target,q,searchType?.value==="audio"?"audio":searchType?.value==="image"?"image":"video");
// Only newly rendered media cards participate. An expired or hidden card
// cannot start a fresh entrance when the pagination UI reveals it again.
let freshMotionSlots=!append&&document.documentElement.dataset.aryaEffects==="full"&&
 document.body?.dataset.aryaEffects==="full"&&document.body.dataset.motion==="on"&&
 window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches?2:0;
const appendMediaCard=card=>{
 if(freshMotionSlots>0){
  freshMotionSlots--;
  let started=false;
  const finish=event=>{
   if(event&&(event.target!==card||event.animationName!=="aryaTitleResultEnter"))return;
   if(event?.type==="animationstart"&&!started){started=true;return;}
   card.classList.remove("arya-title-result-enter");
   for(const name of ["animationstart","animationend","animationcancel"])card.removeEventListener(name,finish);
  };
  card.classList.add("arya-title-result-enter");
  for(const name of ["animationstart","animationend","animationcancel"])card.addEventListener(name,finish);
  setTimeout(finish,260);
 }
 results.append(card);
};
(items||[]).forEach(item=>{
if(searchType?.value==="audio"){
 // Audio cards use the source's own player in-page; metadata-only durations are not trusted.
 if(selected!=="all"&&!searchResultBelongsTo(item,selected))return;
 const card=document.createElement("article");card.className="v674-audio-inline-result";
 const imageUrl=searchThumbnailUrl(item);
 if(imageUrl){
  const art=document.createElement("img");art.src=imageUrl;
  art.loading="lazy";art.alt="Sampul audio";art.className="v674-audio-inline-art";
  art.onerror=()=>art.remove();card.append(art);
 }else{
  const art=document.createElement("span");art.className="v674-audio-inline-art";
  art.textContent="♫";card.append(art);
 }
 const main=document.createElement("div");main.className="v674-audio-inline-main";
 const title=document.createElement("b");title.textContent=String(item.title||"Audio").slice(0,115);
 const meta=document.createElement("small");meta.textContent=[item.artist||item.channel,platformDisplayName(item.platform)||target.name].filter(Boolean).join(" · ");
 main.append(title,meta);card.append(main);
 const actions=document.createElement("div");actions.className="v674-audio-inline-actions";
 const playHost=document.createElement("div");playHost.className="v674-audio-inline-play-host";
 const playerReady=window.ARYANZZAudioMP3?.mountInlinePlayer?.(playHost,item.url,{
  title:item.title,thumbnail:item.thumbnail||imageUrl,
  platform:platformDisplayName(item.platform)||target.name,
  verified:item.verified===true,previewUrl:item.previewUrl
 });
 if(!playerReady){
  const fallback=document.createElement("small");fallback.className="v674-audio-inline-unavailable";
  fallback.textContent="Pemutar langsung belum tersedia untuk sumber ini. Tidak ada pengalihan ke situs lain.";
  playHost.append(fallback);
 }
 const targetPlatform=SEARCH_PLATFORM_ALIASES[item.platform]||item.platform;
 const sameSource=window.ARYANZZAudioMP3?.sameAudioPlatform?.(item.url,targetPlatform)!==false;
 const verifiedMp3=item.verified===true&&String(item.extension||"").toLowerCase()==="mp3"&&!!item.downloadUrl&&sameSource;
 const sourceMp3=!item.searchOnly&&!!window.ARYANZZAudioMP3?.publicAudioUrl?.(item.url)&&sameSource;
 const downloadAllowed=verifiedMp3||sourceMp3;
 const needsSourceCheck=!downloadAllowed&&item.searchOnly&&targetPlatform!=="spotify"&&typeof item.url==="string";
 const canCreateSourceMp3=!downloadAllowed&&needsSourceCheck&&sameSource&&
  !!window.ARYANZZAudioMP3?.publicAudioUrl?.(item.url);
 const action=document.createElement("button");action.type="button";
 action.className="v674-audio-inline-action";
 action.textContent=downloadAllowed?"⬇ Download MP3":canCreateSourceMp3?"⬇ Periksa MP3":needsSourceCheck?"Periksa sumber":"MP3 tidak tersedia";
 if(needsSourceCheck&&targetPlatform==="youtube")action.textContent="↓ Unduh MP3";
 action.disabled=!downloadAllowed&&!needsSourceCheck;
 const feedback=document.createElement("div");feedback.className="v674-audio-feedback";
 feedback.setAttribute("aria-live","polite");
 if(!downloadAllowed){
  feedback.textContent=String(item.platform||"").toLowerCase()==="spotify"
   ?"Spotify menyediakan pemutar resmi di ARYANZZ, tetapi tidak menyediakan file MP3 penuh untuk diunduh. Hasil Spotify diputar melalui embed resmi."
   :canCreateSourceMp3
    ?"Sumber audio belum memiliki file MP3 terverifikasi. ARYANZZ akan memeriksa file MP3 asli dari sumber sebelum menyimpannya."
    :needsSourceCheck
     ?"Kandidat pencarian belum diverifikasi. Periksa tautan sumber untuk melihat format yang benar-benar tersedia."
     :"Sumber ini belum menyediakan file MP3 yang dapat diunduh dan diverifikasi.";
 }
 if(verifiedMp3||sourceMp3||canCreateSourceMp3)action.addEventListener("click",()=>{
  if(verifiedMp3){
   void saveVerifiedSearchMp3(item,action,feedback);return;
  }
  void window.ARYANZZAudioMP3?.downloadSmart?.({
   url:item.url,title:item.title,platform:targetPlatform
  },action,feedback,192);
 });
 else if(needsSourceCheck)action.addEventListener("click",()=>{
  const started=targetPlatform==="youtube"?openSearchMedia(item,targetPlatform,"audio",true)
    :inspectSearchResultInDownloader(item,targetPlatform,"audio");
  if(!started)
   feedback.textContent="Tautan audio tidak valid atau pemeriksa media belum tersedia.";
 });
 actions.append(playHost,action);
 card.append(actions,feedback);
 appendMediaCard(card);return;
}
const card=document.createElement("article");card.className="v674-search-result v737-media-result";
const thumbnail=searchThumbnailUrl(item);if(thumbnail){const img=document.createElement("img");img.src=thumbnail;img.alt="Pratinjau "+(item.title||"media");img.loading="lazy";img.decoding="async";img.onerror=()=>{img.remove()};card.append(img)}
const info=document.createElement("div"),title=document.createElement("h3"),meta=document.createElement("p"),snippet=document.createElement("p"),pick=document.createElement("button");
title.textContent=item.title||"Media tanpa judul";
meta.textContent=[item.channel,platformDisplayName(item.platform)||target.name,item.mediaMode==="audio"?"Audio":"Video",duration(item.duration),item.width&&item.height?item.width+" × "+item.height+" px":"",item.searchOnly?"Belum diverifikasi · periksa saat dipilih":item.verified?"✓ Tautan terverifikasi":""].filter(Boolean).join(" · ");
snippet.textContent=item.snippet||"Pilih hasil ini untuk memeriksa pratinjau dan format unduhan.";
if(searchType?.value==="audio"&&item.mediaMode==="audio"&&item.verified&&item.previewUrl){
try{const audioUrl=new URL(item.previewUrl,location.origin);if(audioUrl.origin===location.origin&&audioUrl.pathname==="/api/social-file"){const player=document.createElement("audio");player.controls=true;player.preload="none";player.src=audioUrl.href;player.setAttribute("aria-label","Pratinjau audio "+(item.title||"hasil pencarian"));player.style.cssText="display:block;width:100%;margin:10px 0";card.append(player);}}catch{}
}
pick.type="button";pick.className="primary";pick.textContent=searchType?.value==="audio"?"Periksa MP3 asli":item.searchOnly===true?"Periksa tautan & unduh":"Lihat & unduh";
pick.addEventListener("click",()=>searchType?.value==="audio"?inspectSearchResultInDownloader(item,item.platform,"audio"):inspectSearchResultInDownloader(item,item.platform,"video"));
info.append(title,meta,snippet,pick);
const sourceKey=SEARCH_PLATFORM_ALIASES[item.platform]||item.platform;
if(sourceKey==="youtube"&&item.url){
 for(const [mode,label] of [["video","↓ Unduh MP4"],["audio","↓ Unduh MP3"]]){
  const button=document.createElement("button");button.type="button";button.className="tag";button.textContent=label;
  button.addEventListener("click",()=>openSearchMedia(item,sourceKey,mode,true));
  info.append(button);
 }
}
const oneClickSources=new Set(["tiktok","instagram","facebook","threads","x","pinterest","reddit","snackvideo","capcut","vimeo"]);
if(searchType?.value!=="image"&&oneClickSources.has(sourceKey)&&item.url){
 const direct=document.createElement("button");direct.type="button";
 direct.className="tag ary-search-mp4-direct";direct.textContent="⬇ Unduh MP4";
 const feedback=document.createElement("small");feedback.className="muted";
 feedback.setAttribute("aria-live","polite");
 direct.addEventListener("click",()=>downloadSearchResultMp4(item,sourceKey,direct,feedback));
 info.append(direct,feedback);
}
card.append(info);
// Keep every platform result in one shared grid; platform identity stays on each card.
appendMediaCard(card);
});
if(images.length){
const section=document.createElement("section");section.className="v674-image-results";
const head=document.createElement("div");head.className="v674-image-results-head";
const heading=document.createElement("h3");heading.textContent="Gambar dari media sosial & web publik";
const note=document.createElement("p");note.textContent="Setiap gambar punya tautan sumber asli dan tombol unduh.";
head.append(heading,note);
const grid=document.createElement("div");grid.className="aryanzz-inline-image-grid";
images.slice(0,50).forEach((item,index)=>{
const preview=safeImageProxy(item.previewUrl||item.downloadUrl),download=safeImageProxy(item.downloadUrl||item.previewUrl);
if(!preview||!download)return;
const card=document.createElement("article");card.className="aryanzz-inline-image-card";
const open=document.createElement("a");open.className="aryanzz-inline-image-open";open.href=preview;open.target="_blank";open.rel="noopener noreferrer";open.setAttribute("aria-label","Lihat gambar "+(index+1));
const img=document.createElement("img");img.loading="lazy";img.decoding="async";img.src=preview;img.alt=item.title||"Gambar "+(index+1);img.onerror=()=>{card.remove();if(!grid.childElementCount){section.remove();if(help)help.textContent="Gambar dari "+target.name+" tidak dapat dimuat. Hasil kosong tidak akan ditampilkan."}};open.append(img);
const caption=document.createElement("div");caption.className="aryanzz-inline-image-caption";
const title=document.createElement("b");title.textContent=item.title||"Gambar "+(index+1);
const meta=document.createElement("small");meta.textContent=(item.platform||"Media sosial").toUpperCase()+(item.width&&item.height?" · "+item.width+" × "+item.height+" px":"");
caption.append(title,meta);
const actions=document.createElement("div");actions.className="aryanzz-inline-image-actions";
const dl=document.createElement("a");dl.className="primary";dl.href=download;dl.download=item.filename||"aryanzz-image.jpg";dl.textContent="↓ Unduh gambar";
actions.append(dl);
if(item.sourceUrl){try{const source=new URL(item.sourceUrl);if(source.protocol==="https:"){const link=document.createElement("a");link.className="tag";link.href=source.href;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Buka sumber asli ↗";actions.append(link)}}catch{}}
card.append(open,caption,actions);grid.append(card);
});
if(grid.childElementCount){section.append(head,grid);results.append(section)}
}
const sourceNames=[...new Set((items||[]).map(item=>platformDisplayName(item.platform)).filter(Boolean))];
const youtubeFallbackOnly=mediaCount>0&&selected!=="all"&&selected!=="youtube"&&(items||[]).every(item=>item.platform==="youtube");
const parts=[];if(mediaCount)parts.push(mediaCount+" video/audio dari "+(youtubeFallbackOnly?"YouTube (cadangan)":sourceNames.length===1?sourceNames[0]:sourceNames.length>1?sourceNames.length+" platform":target.name));if(images.length)parts.push(images.length+" gambar dari "+target.name);
if(help)help.textContent=youtubeFallbackOnly?(mediaCount+" hasil YouTube ditemukan sebagai sumber cadangan karena pencarian "+target.name+" belum memberikan hasil terverifikasi. Pilih hasil untuk memeriksa dan mengunduh.") : searchType?.value==="audio"?(mediaCount+" hasil dari "+target.name+" · tanpa campuran platform lain.") : parts.length?parts.join(" · ")+(Number(unavailableCount)>0?" · "+Number(unavailableCount)+" tautan media dilewati":"")+" · pilih hasil untuk melihat atau mengunduh.":"Tidak ada hasil publik yang cocok. Coba kata kunci lain.";
}
// Setiap pencarian selalu mengambil hasil terbaru; request lama tidak boleh menimpa hasil baru.

const CURATED_SINTEL_NAMES=new Set(["sintel trailer","sintel official trailer","sintel trailer blender foundation",
 "sintel official trailer blender foundation","official sintel trailer","trailer resmi sintel","trailer sintel"]);
const CURATED_SINTEL_ID="sintel-official-trailer";
const CURATED_SINTEL_HEIGHTS=new Map([[480,[854,4372373]],[720,[1280,7608204]],[1080,[1920,14621544]]]);
const CURATED_EARTHRISE_ID="nasa-earthrise-spacecraft-window-reflection";
const CURATED_EARTHRISE_NAMES=new Set(["earthrise in 4k spacecraft window reflection clip","earthrise spacecraft window reflection",
 "earthrise window reflection clip","nasa earthrise window reflection clip","cuplikan pantulan jendela earthrise nasa","klip earthrise nasa","earthrise nasa clip"]);
const CURATED_EARTHRISE_HEIGHTS=new Map([
 [360,[640,813907,"2b90d1067d34b846346d1c3d80f933bb3e87e3c2577c51459f875ef179f46b46"]],
 [720,[1280,2536148,"4337f73f07923cfe0196cc60c683a3f8e99d2472e4d32f4c04d93f55fd846d9e"]],
 [1080,[1920,4792191,"287feafc73e50bce70572f129e9b00a76a539900e5ad67220e8405e338c0fdb1"]],
 [2160,[3840,15903698,"a6f601108a2170fcbc04b62a04566e6ae42536e3b8d78d09776c617e41397adb"]]
]);
const EARTHRISE_CREDIT="NASA’s Scientific Visualization Studio";
const EARTHRISE_SOURCE="https://svs.gsfc.nasa.gov/4593/";
const EARTHRISE_POLICY="https://svs.gsfc.nasa.gov/help/";
function exactEarthriseVideo(query,kind,source){
 if(kind!=="video"||source!=="all")return false;
 const name=query.normalize("NFKC").toLowerCase().replace(/[—–:_-]/g," ").replace(/[()]/g," ").trim().replace(/\s+/g," ");
 return CURATED_EARTHRISE_NAMES.has(name);
}
function normalizeEarthriseManifest(payload){
 if(payload?.ok!==true||payload.results?.length!==1)return null;
 const row=payload.results[0];
 if(row?.id!==CURATED_EARTHRISE_ID||row.originalOnly!==true||row.downloadAuthorized!==true||
  row.mediaMode!=="video"||row.creator!==EARTHRISE_CREDIT||row.license!=="Public domain (NASA SVS)"||
  row.licenseUrl!==EARTHRISE_POLICY||row.attributionUrl!==EARTHRISE_SOURCE||row.sourceUrl!==EARTHRISE_SOURCE||
  row.durationSeconds!==20.033333||!Array.isArray(row.formats)||row.formats.length!==4)return null;
 const formats=new Map();
 for(const f of row.formats){
  const expected=CURATED_EARTHRISE_HEIGHTS.get(f?.height);
  const href="/api/open-video/file?id="+CURATED_EARTHRISE_ID+"&height="+f?.height;
  if(!expected||formats.has(f.height)||f.ext!=="mp4"||f.mimeType!=="video/mp4"||f.videoCodec!=="h264"||
   f.audioCodec!==null||f.audioChannels!==0||f.width!==expected[0]||f.bytes!==expected[1]||f.sha256!==expected[2]||f.downloadUrl!==href)return null;
  formats.set(f.height,{...f,downloadUrl:href});
 }
 return formats;
}
let curatedSintelCleanup=null;
function exactSintelVideo(query,kind,source){
 if(kind!=="video"||source!=="all")return false;
 const name=query.normalize("NFKC").toLowerCase().replace(/[—–:_-]/g," ").replace(/[()]/g," ").trim().replace(/\s+/g," ");
 return CURATED_SINTEL_NAMES.has(name);
}
function normalizeSintelManifest(payload){
 if(payload?.ok!==true||payload.results?.length!==1)return null;
 const row=payload.results[0];
 if(row?.id!==CURATED_SINTEL_ID||row.originalOnly!==true||row.downloadAuthorized!==true||
  row.mediaMode!=="video"||row.creator!=="Blender Foundation"||row.license!=="CC BY 3.0"||
  row.licenseUrl!=="https://creativecommons.org/licenses/by/3.0/"||
  row.attributionUrl!=="https://durian.blender.org/sharing/"||
  row.sourceUrl!=="https://durian.blender.org/download/"||!Array.isArray(row.formats)||row.formats.length!==3)return null;
 const formats=new Map();
 for(const f of row.formats){
  const expected=CURATED_SINTEL_HEIGHTS.get(f?.height);
  const href="/api/open-video/file?id="+CURATED_SINTEL_ID+"&height="+f?.height;
  if(!expected||formats.has(f.height)||f.ext!=="mp4"||f.mimeType!=="video/mp4"||
   f.width!==expected[0]||f.bytes!==expected[1]||!/^[a-f0-9]{64}$/.test(f.sha256||"")||f.downloadUrl!==href)return null;
  formats.set(f.height,{...f,downloadUrl:href});
 }
 return formats;
}
async function fetchCuratedOriginalMp4(file,signal,onBusy){
 if(file.origin!==location.origin||file.pathname!=="/api/open-video/file")throw Error("Tautan MP4 asli tidak valid.");
 const options={cache:"no-store",credentials:"same-origin",redirect:"error",signal};
 if(signal.aborted)throw signal.reason||new DOMException("Unduhan dibatalkan.","AbortError");
 const response=await fetch(file.href,options);
 const seconds=response.headers.get("Retry-After");
 if(response.status!==503||response.url!==file.href||
    response.headers.get("X-ARYANZZ-Media-State")!=="curated-busy"||
    !/^(?:[1-9]|1[0-5])$/.test(seconds||""))return response;
 await response.body?.cancel().catch(()=>{});
 if(signal.aborted)throw signal.reason||new DOMException("Unduhan dibatalkan.","AbortError");
 onBusy(Number(seconds));
 await new Promise((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},Number(seconds)*1000);
  signal.addEventListener("abort",abort,{once:true});
  if(signal.aborted){signal.removeEventListener("abort",abort);abort();}
 });
 if(signal.aborted)throw signal.reason||new DOMException("Unduhan dibatalkan.","AbortError");
 return fetch(file.href,options);
}
function showSintelOriginals(formats,earthrise=false){
 const inputPanel=$("titleModePanel");
 if(!inputPanel||!formats?.size)return;
 const make=(tag,txt,className)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;if(className)el.className=className;return el;};
 const card=make("section","","v674-image-results ary-curated-sintel");
 card.setAttribute("aria-label",earthrise?"Cuplikan MP4 asli NASA SVS tanpa audio":"Video MP4 resmi dari Blender Foundation");
 const title=make("h3",earthrise?"Earthrise in 4K — Cuplikan Pantulan Jendela Wahana":"Sintel — Official Trailer");
 const intro=make("p",earthrise?"Cuplikan asli ±20 detik, tanpa audio. Bukan film lengkap. Resolusi mengikuti sumber NASA SVS, tanpa konversi atau peningkatan kualitas.":"Video asli yang diterbitkan Blender Foundation. Pilih salah satu resolusi sumber; tidak ada konversi atau peningkatan kualitas.","muted");
 const attribution=make("p",earthrise?"NASA’s Scientific Visualization Studio · Ernie Wright (visualisasi) · Tidak ada dukungan atau afiliasi NASA. ":"© Blender Foundation · ");
 const source=make("a","Sumber resmi");source.href=earthrise?EARTHRISE_SOURCE:"https://durian.blender.org/download/";
 const credit=make("a",earthrise?"Atribusi NASA SVS":"Atribusi Blender Foundation");credit.href=earthrise?EARTHRISE_SOURCE+"#credits":"https://durian.blender.org/sharing/";
 const license=make("a",earthrise?"Domain publik (panduan NASA SVS)":"CC BY 3.0");license.href=earthrise?EARTHRISE_POLICY:"https://creativecommons.org/licenses/by/3.0/";
 attribution.append(credit," · ",license," · ",source);
 const label=make("label","Resolusi MP4 asli ");
 const select=make("select","","field");select.setAttribute("aria-label",earthrise?"Resolusi MP4 asli Earthrise":"Resolusi MP4 asli Sintel");
 const prompt=make("option","Pilih resolusi");prompt.value="";prompt.disabled=true;prompt.selected=true;select.append(prompt);
 for(const height of [...formats.keys()].sort((a,b)=>a-b)){
  const f=formats.get(height),size=(f.bytes/1e6).toLocaleString("id-ID",{maximumFractionDigits:1});
  const option=make("option",height+"p · MP4 asli · "+size+" MB");option.value=String(height);select.append(option);
 }
 label.append(select);
 const download=make("button","Unduh MP4 asli");download.type="button";download.className="primary";download.disabled=true;
 const status=make("p","","muted");status.setAttribute("role","status");
 const progress=make("progress");progress.hidden=true;progress.setAttribute("aria-label",earthrise?"Progres transfer MP4 asli Earthrise":"Progres transfer MP4 asli Sintel");
 progress.style.width="100%";
 const cancel=make("button","Batalkan","tag");cancel.type="button";cancel.hidden=true;
 card.append(title,intro,attribution,label,download,cancel,progress,status);
 inputPanel.insertBefore(card,results);
 let task=null,blobUrl=null,revokeTimer=null,disposed=false;
 const clearBlob=()=>{if(revokeTimer)clearTimeout(revokeTimer);if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=null;};
 curatedSintelCleanup=()=>{disposed=true;task?.abort();clearBlob();card.remove();};
 select.addEventListener("change",()=>{if(!task){download.disabled=!formats.has(Number(select.value));status.textContent="";}});
 cancel.addEventListener("click",()=>task?.abort());
 download.addEventListener("click",async()=>{
  const f=formats.get(Number(select.value));if(!f||task)return;
  const ctl=new AbortController();task=ctl;
  const signal=mediaAbortSignal([ctl.signal],90000);
  download.disabled=true;select.disabled=true;cancel.hidden=false;progress.hidden=false;progress.removeAttribute("value");
  status.textContent="Memeriksa MP4 asli "+f.height+(earthrise?"p dari NASA SVS…":"p dari Blender Foundation…");
  try{
   const file=new URL(f.downloadUrl,location.origin);
   const response=await fetchCuratedOriginalMp4(file,signal,seconds=>{
    status.textContent="Pemeriksaan MP4 "+f.height+"p sedang penuh. Mencoba sekali lagi dalam "+seconds+" detik…";
   });
   if(response.status===503){
    await response.body?.cancel().catch(()=>{});
    throw Error("Pemeriksaan sedang penuh. Tunggu sebentar sebelum mengulang.");
   }
   const mime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
   if(response.status!==200||response.url!==file.href||mime!=="video/mp4"||
      response.headers.get("content-length")!==String(f.bytes)||
      response.headers.get("x-aryanzz-media-verification")!=="sha256-original"){
    await response.body?.cancel().catch(()=>{});
    throw Error("File asli "+f.height+"p belum lolos pemeriksaan. Tidak ada unduhan pengganti.");
   }
   const reader=response.body?.getReader();if(!reader)throw Error("Transfer file tidak tersedia di browser ini.");
   const buffer=new Uint8Array(f.bytes);let offset=0,finished=false,lastUpdate=0;
   progress.max=100;progress.value=0;
   status.textContent="Mengambil MP4 asli "+f.height+"p…";
   try{
    while(true){
     if(signal.aborted)throw signal.reason||new DOMException("Unduhan dibatalkan.","AbortError");
     const {value,done}=await reader.read();if(done)break;
     if(offset+value.byteLength>buffer.length)throw Error("Ukuran file melebihi bukti yang diterbitkan.");
     buffer.set(value,offset);offset+=value.byteLength;
     if(Date.now()-lastUpdate>=120){progress.value=Math.min(99,Math.floor(offset/f.bytes*100));lastUpdate=Date.now();}
    }
    if(offset!==buffer.length)throw Error("Transfer file belum lengkap. Ulangi saat koneksi siap.");
    finished=true;
   }finally{
    if(!finished)await reader.cancel().catch(()=>{});
    reader.releaseLock();
   }
   progress.removeAttribute("value");status.textContent="Memastikan file sama persis dengan MP4 asli…";
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),v=>v.toString(16).padStart(2,"0")).join("");
   if(signal.aborted)throw signal.reason||new DOMException("Unduhan dibatalkan.","AbortError");
   if(digest!==f.sha256)throw Error("Isi file berbeda dari bukti asli. Tidak ada file yang dikirim.");
   if(disposed)return;
   clearBlob();
   blobUrl=URL.createObjectURL(new Blob([buffer],{type:"video/mp4"}));
   status.textContent="MP4 asli "+f.height+"p terverifikasi. Jika unduhan belum muncul, tekan Simpan.";
   saveTitleFile(status,blobUrl,(earthrise?"earthrise-window-reflection-":"sintel_trailer-")+f.height+"p.mp4","⬇ Simpan MP4");
   revokeTimer=setTimeout(()=>{clearBlob();if(!disposed)status.textContent="Tautan simpan sudah kedaluwarsa. Ulangi pemeriksaan.";},10*60*1000);
  }catch(error){
   if(!disposed)status.textContent=ctl.signal.aborted?"Unduhan dibatalkan.":
    signal.aborted?"Waktu pengambilan file habis. Ulangi saat koneksi siap.":String(error?.message||"MP4 asli belum tersedia.").slice(0,140);
  }finally{
   task=null;
   if(!disposed){select.disabled=false;download.disabled=false;cancel.hidden=true;progress.hidden=true;progress.removeAttribute("value");}
  }
 });
}
let curatedSintelAudioCleanup=null;
async function offerSintelAudio(query,kind,source,requestId,controller){
 // Do not fetch a module for normal titles, other media types or providers.
 if(kind!=="audio"||source!=="all"||!/sintel/i.test(query.normalize("NFKC")))return;
 try{
  const mod=await import("/curated-sintel-audio.mjs");
  if(!mod.isExactSintelAudio(query,kind,source)||requestId!==searchRequestId||controller.signal.aborted)return;
  const signal=mediaAbortSignal([controller.signal],4500);
  const response=await fetch("/api/open-audio/search?q="+encodeURIComponent(query),
   {cache:"no-store",credentials:"same-origin",redirect:"error",signal});
  if(!response.ok)return;
  if(mod.isSintelAudioManifest(await response.json())&&requestId===searchRequestId&&!signal.aborted){
   const panel=$("titleModePanel");
   if(panel)curatedSintelAudioCleanup=mod.mountSintelAudio(panel,results);
  }
 }catch{/* Optional original card must never interrupt unrelated results. */}
}
async function offerSintelOriginals(query,kind,source,requestId,controller){
 const earthrise=exactEarthriseVideo(query,kind,source);
 if(!earthrise&&!exactSintelVideo(query,kind,source))return;
 try{
  const signal=mediaAbortSignal([controller.signal],4500);
  const response=await fetch("/api/open-video/search?q="+encodeURIComponent(query),{cache:"no-store",credentials:"same-origin",signal});
  if(!response.ok)return;
  const payload=await response.json();
  const formats=earthrise?normalizeEarthriseManifest(payload):normalizeSintelManifest(payload);
  if(formats&&requestId===searchRequestId&&!signal.aborted)showSintelOriginals(formats,earthrise);
 }catch{/* This optional, exact result must never block general results. */}
}

const go=async()=>{
const q=(searchInput?.value||"").trim();
if(!q){if(help)help.textContent="Masukkan judul atau kata kunci gambar.";return}
if(q.length<2){if(help)help.textContent="Masukkan minimal 2 karakter.";return}
// A URL is not a title. Preserve the chosen audio/video intent for the
// exact URL and let the same checker validate the explicitly selected source.
if(/^https?:\/\/\S+$/i.test(q)){
 const mode=searchType?.value==="audio"?"audio":searchType?.value==="image"?null:"video";
 if(!inspectSearchResultInDownloader({url:q},null,mode)&&help)
  help.textContent="Tautan tidak valid atau pemeriksa belum siap. Gunakan tautan HTTPS yang lengkap.";
 return;
}
document.querySelector?.("#aryVerifiedOpenMedia")?.remove();document.querySelector?.("#aryDynamicOpenMedia")?.remove();curatedSintelAudioCleanup?.();curatedSintelAudioCleanup=null;curatedSintelCleanup?.();curatedSintelCleanup=null;
const requestId=++searchRequestId;searchController?.abort();for(const ctl of mp4SearchControllers)ctl.abort();mp4SearchControllers.clear();const controller=new AbortController();searchController=controller;let timedOut=false;
// TikTok and all-platform discovery fan out across independent public indexes.
// Give them time to finish, while keeping normal source searches bounded.
const searchTimeoutMs=searchType?.value==="audio"?(selected==="all"?55000:30000):["tiktok","tiktoklite","all"].includes(selected)?60000:34000;
const timeoutId=setTimeout(()=>{timedOut=true;controller.abort();},searchTimeoutMs);currentPage=1;
results.hidden=false;results.replaceChildren();
const kind=["image","audio"].includes(searchType?.value)?searchType.value:"video";
if(selected==="all"){
 const catalog=window.ARYANZZVerifiedOpenMedia, matches=catalog?.find(q,kind)||[];
 const card=catalog?.mount($("titleModePanel"),results,matches,row=>inspectSearchResultInDownloader(row,null,row.kind==="image"?null:row.kind));
 if(card)card.id="aryVerifiedOpenMedia";
 if(catalog?.discover)void catalog.discover(q,kind,controller.signal).then(rows=>{
  if(requestId!==searchRequestId||controller.signal.aborted||selected!=="all"||!rows.length)return;
  const extra=catalog.mount($("titleModePanel"),results,rows,row=>inspectSearchResultInDownloader(row,null,row.kind==="image"?null:row.kind),{discovery:true});
  if(extra)extra.id="aryDynamicOpenMedia";
 });
}
void offerSintelOriginals(q,kind,selected,requestId,controller);
void offerSintelAudio(q,kind,selected,requestId,controller);
const supportedCount=platformCatalog.filter(platform=>(platform.searchModes||[]).includes(kind)&&!platform.aliasOf).length;
const target=selected==="all"?{name:"Semua "+supportedCount+" platform "+(kind==="image"?"gambar":kind==="audio"?"audio":"video"),url:q=>"https://www.google.com/search?q="+encodeURIComponent(q)}:(platforms[selected]||{name:platformDisplayName(selected),url:q=>{const domains=searchDomainsForPlatform(selected);const site=domains.map(domain=>"site:"+domain).join(" OR ");return "https://www.google.com/search?q="+encodeURIComponent((site?site+" ":"")+q)}});
const loading=document.createElement("div");loading.className="v674-search-loading ary-quiet-loading";loading.setAttribute("role","status");loading.textContent=kind==="image"?"Mencari gambar…":kind==="audio"?"Mencari audio…":"Mencari video…";results.append(loading);if(help)help.classList.add("ary-search-pending-help");
const btn=$("titleSearchBtn");if(btn){btn.disabled=true;btn.textContent="Mencari…"}
if(help)help.textContent=selected==="all"?(kind==="image"?"Pencarian judul memeriksa provider gambar yang didukung.":"Pencarian judul mencari hasil pada seluruh domain platform yang terdaftar; YouTube hanya tambahan dalam mode Semua Platform."):kind==="image"?"Mode gambar: hasil gambar publik dari "+target.name+" akan diperiksa sebelum ditampilkan.":kind==="audio"?"Mode audio: hasil audio publik dari "+target.name+" akan diperiksa sebelum dibuat MP3.":"Mode video: hasil judul hanya berasal dari "+target.name+". Tautan diperiksa saat dipilih.";
try{
const spotifyAudioSearch=kind==="audio"&&selected==="spotify";
const directYoutubeVideoSearch=kind==="video"&&selected==="youtube";
const endpoint=kind==="image"?"/api/image/search":spotifyAudioSearch?"/api/music/search":directYoutubeVideoSearch?"/api/search":"/api/social/search";
const options={method:"POST",headers:{"content-type":"application/json"},cache:"no-store"};
const signal=controller.signal;
let data,searchFailure=null;
let primarySearchFailed=false,primarySearchMessage="";
let primaryNonYoutubeCount=0,primaryYoutubeFallbackCount=0,primaryYoutubeFallback=false,primaryYoutubeOnly=false,supplementalYoutubeResults=0,partialSearchMessage="";
youtubeContinuation="";youtubeSearchQuery=kind==="video"?q:"";
const requestBody={query:q,platform:selected,mediaType:kind};
const requestUrl=spotifyAudioSearch?endpoint+"?query="+encodeURIComponent(q):endpoint;
const requestOptions=spotifyAudioSearch
 ?{method:"GET",cache:"no-store",signal}
 :{...options,body:JSON.stringify(directYoutubeVideoSearch?{query:q}:requestBody),signal};
// Start the supplemental index beside the primary request. Only shorten
// the primary wait after there is an actual YouTube candidate to display.
const parallelYoutube=selected==="all"&&kind==="video";
const primaryController=parallelYoutube?new AbortController():null;
let primaryGraceTimer;
const supplemental=parallelYoutube?fetch("/api/search",{...options,body:JSON.stringify({query:q}),
 signal:mediaAbortSignal([signal],11000)}).then(async response=>{
 const payload=await response.json().catch(()=>({}));
 if(!response.ok||payload.ok===false)return null;
 const valid=(Array.isArray(payload.results)?payload.results:[]).some(item=>searchResultBelongsTo(item,"youtube"));
 if(valid&&!signal.aborted)primaryGraceTimer=setTimeout(()=>primaryController.abort(),6500);
 return payload;
}).catch(()=>null):null;
let response;
try{
 response=await fetch(requestUrl,primaryController
  ?{...requestOptions,signal:mediaAbortSignal([signal,primaryController.signal])}:requestOptions);
 data=await response.json().catch(()=>({}));
}catch(error){
 if(!parallelYoutube||signal.aborted)throw error;
 response={ok:false,status:503};
 data={ok:false,error:"Pencarian lintas platform belum merespons."};
}
primaryNonYoutubeCount=Array.isArray(data.results)?data.results.filter(item=>!searchResultBelongsTo(item,"youtube")).length:0;
primaryYoutubeFallbackCount=Array.isArray(data.results)?data.results.filter(item=>searchResultBelongsTo(item,"youtube")).length:0;
primaryYoutubeFallback=selected==="all"&&data.searchScope==="selected-platform-with-youtube-fallback"&&primaryYoutubeFallbackCount>0;
primaryYoutubeOnly=selected==="all"&&primaryNonYoutubeCount===0&&primaryYoutubeFallbackCount>0;
if(!response.ok||data.ok===false){
 searchFailure=new Error(response.status===429
  ?"Terlalu banyak pencarian ke sumber publik. Tunggu sebentar sebelum mencoba lagi."
  :data.error||"Pencarian "+target.name+" belum tersedia (HTTP "+response.status+").");
 // Smart Search can still return the dedicated YouTube catalogue when a
 // secondary social index is rate-limited; it never treats that as a full
 // cross-platform result or claims that missing sources do not exist.
 if(selected==="all"&&(kind==="video"||kind==="audio")){
  primarySearchFailed=true;
  primarySearchMessage=searchFailure.message;
  data={ok:true,results:[],unavailableCount:0,fallbackUsed:true};
 }else throw searchFailure;
}
if(requestId!==searchRequestId)return;
if(directYoutubeVideoSearch)youtubeContinuation=String(data.continuation||"").trim();
let mediaItems=[],imageItems=[],unavailable=Number(data.unavailableCount)||0;
if(kind==="image"){
imageItems=(data.results||[]).flatMap(group=>(Array.isArray(group?.images)?group.images:[]).map(item=>({...item,platform:item.platform||group.platform,sourceUrl:item.sourceUrl||group.sourceUrl}))).filter(item=>searchResultBelongsTo({url:item.sourceUrl},selected));
if(!imageItems.length)throw new Error("Belum ada gambar yang cocok dari "+target.name+". Tidak ada hasil dari platform lain yang akan ditampilkan.");
}else{
mediaItems=(Array.isArray(data.results)?data.results:[]).filter(item=>searchResultBelongsTo(item,selected));
if(kind==="audio"){
 const found=new Set();
 mediaItems=mediaItems.filter(item=>{
   const host=String(item.platform||selected).toLowerCase();
   const title=String(item.title||"").normalize("NFKC").toLowerCase()
     .replace(/[^\p{L}\p{N}]+/gu," ").trim();
   if(!title)return false;
   const identity=host+"|"+title;
   if(found.has(identity))return false;
   found.add(identity);return true;
 }).slice(0,12);
}
const hasYoutubeResult=mediaItems.some(item=>searchResultBelongsTo(item,"youtube"));
const shouldTryYoutube=kind==="audio"&&selected==="all"&&!hasYoutubeResult;
if(shouldTryYoutube){
 // The supplemental YouTube lookup may add candidates, but never replaces
 // results already returned by the other selected platforms.
 try{
  const fallbackResponse=await fetch(endpoint,{...options,
   body:JSON.stringify({query:q,platform:"youtube",mediaType:kind}),signal});
  const fallbackData=await fallbackResponse.json().catch(()=>({}));
  if(fallbackResponse.ok&&fallbackData.ok!==false){
   const fallbackItems=(Array.isArray(fallbackData.results)?fallbackData.results:[])
    .filter(item=>searchResultBelongsTo(item,"youtube"));
   if(fallbackItems.length){
    const fresh=fallbackItems.filter(item=>!mediaItems.some(existing=>existing?.url===item?.url));
    mediaItems=[...mediaItems,...fresh];
    supplementalYoutubeResults+=fresh.length;
    data.fallbackUsed=true;
    unavailable=Number(fallbackData.unavailableCount)||unavailable;
   }
  }
 }catch{}
}
// For all-platform video discovery, the dedicated YouTube index is a second
// supplemental source. It is not used when the user explicitly selected YouTube.
if(selected==="all"&&kind==="video"){
 try{
  const youtubeData=await supplemental;
  clearTimeout(primaryGraceTimer);
  if(youtubeData&&youtubeData.ok!==false){
   const youtubeItems=(Array.isArray(youtubeData.results)?youtubeData.results:[])
    .filter(item=>searchResultBelongsTo(item,"youtube"));
   const fresh=youtubeItems.filter(item=>!mediaItems.some(existing=>existing?.url===item?.url));
   mediaItems=[...mediaItems,...fresh];
   supplementalYoutubeResults+=fresh.length;
   youtubeContinuation=String(youtubeData.continuation||"").trim();
   if(fresh.length)data.fallbackUsed=true;
  }
 }catch{}
}
// YouTube-specific audio searches get a second independent search engine.
// Discovery is not a claim that a source file can be downloaded.
if(kind==="audio"&&(selected==="youtube"||selected==="all")&&!mediaItems.some(item=>window.ARYANZZAudioMP3?.videoId?.(item.url))){
 try{
  const alternate=await fetch("/api/search",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({query:q}),signal,cache:"no-store"});
  const alternateData=await alternate.json().catch(()=>({}));
  if(alternate.ok&&Array.isArray(alternateData.results)){
   const alternateItems=alternateData.results.filter(item=>window.ARYANZZAudioMP3?.videoId?.(item.url))
    .map(item=>({...item,platform:"youtube",mediaMode:"audio",verified:false,
      downloadable:false,searchOnly:true,channel:item.channel||"YouTube · kandidat audio"}));
   const fresh=alternateItems.filter(item=>!mediaItems.some(existing=>existing.url===item.url));
   mediaItems=[...mediaItems,...fresh];
   supplementalYoutubeResults+=fresh.length;
  }
 }catch{}
}
if(requestId!==searchRequestId)return;
if(!mediaItems.length)throw searchFailure||new Error(
 selected==="tiktok"||selected==="tiktoklite"
 ?"Penyedia indeks TikTok tidak mengirim hasil untuk kata kunci ini. Video mungkin tetap ada di aplikasi TikTok; buka pencarian TikTok asli lalu tempel tautan publiknya di ARYANZZ."
 :"Belum ada hasil publik yang cocok dari "+target.name+". Hasil dari platform lain tidak akan ditampilkan."
);
}
if(selected==="all"&&((primarySearchFailed&&supplementalYoutubeResults>0)||primaryYoutubeFallback||primaryYoutubeOnly||(supplementalYoutubeResults>0&&primaryNonYoutubeCount===0))){
 const youtubeOnlyCount=primaryYoutubeFallback||primaryYoutubeOnly?primaryYoutubeFallbackCount:supplementalYoutubeResults;
 partialSearchMessage=primarySearchFailed
  ?primarySearchMessage+" Menampilkan "+youtubeOnlyCount+" hasil tambahan dari YouTube saja; Pencarian lintas platform belum berhasil."
  :primaryYoutubeFallback&&primaryNonYoutubeCount>0
   ?"Pencarian lintas platform menyertakan "+primaryYoutubeFallbackCount+" hasil cadangan dari YouTube. Hasil dari platform lain yang tidak muncul belum tentu tidak tersedia."
   :primaryYoutubeOnly
    ?"Hasil yang ditemukan hanya berasal dari YouTube. Platform lain belum mengembalikan hasil untuk pencarian ini."
    :"Platform lain tidak mengembalikan hasil untuk pencarian ini. Menampilkan "+youtubeOnlyCount+" hasil tambahan dari YouTube saja.";
}
render(mediaItems,target,q,unavailable,imageItems);
if(partialSearchMessage){
 const partialNotice=document.createElement("p");
 partialNotice.className="v674-search-partial-notice";
 partialNotice.setAttribute("role","status");
 partialNotice.textContent=partialSearchMessage;
 results.insertBefore(partialNotice,results.firstChild);
 if(help)help.textContent=mediaItems.length+" hasil ditemukan.";
}
let resultCards=[...results.querySelectorAll(".v674-search-result,.v674-audio-inline-result,.aryanzz-inline-image-card")];
const pager=document.createElement("div");pager.className="v674-pagination";
const size=document.createElement("select");size.className="field";size.setAttribute("aria-label","Jumlah hasil per halaman");
[10,20,50,100].forEach(n=>{const o=document.createElement("option");o.value=String(n);o.textContent=n+" hasil/halaman";o.selected=n===pageSize;size.append(o)});
const status=document.createElement("span");status.className="v674-title-help";
const prev=document.createElement("button");prev.type="button";prev.className="tag";prev.textContent="‹ Sebelumnya";
const next=document.createElement("button");next.type="button";next.className="primary";next.textContent="Berikutnya ›";
const updatePage=()=>{
 resultCards=[...results.querySelectorAll(".v674-search-result,.v674-audio-inline-result,.aryanzz-inline-image-card")];
 const pages=Math.max(1,Math.ceil(resultCards.length/pageSize));currentPage=Math.min(currentPage,pages);
 resultCards.forEach((card,i)=>{card.hidden=i<(currentPage-1)*pageSize||i>=currentPage*pageSize});
 status.textContent="Halaman "+currentPage+" dari "+pages+" · "+resultCards.length+" hasil ditemukan";
 prev.disabled=currentPage<=1;next.disabled=currentPage>=pages&&!youtubeContinuation;
 next.textContent=currentPage>=pages&&youtubeContinuation?"Hasil YouTube berikutnya ›":"Berikutnya ›";
};
size.onchange=()=>{pageSize=Number(size.value);currentPage=1;updatePage()};
prev.onclick=()=>{currentPage--;updatePage()};
next.onclick=async()=>{
 const pages=Math.max(1,Math.ceil(resultCards.length/pageSize));
 if(currentPage<pages){currentPage++;updatePage();return;}
 if(!youtubeContinuation||youtubeSearchQuery!==q||youtubeSearchLoading)return;
 youtubeSearchLoading=true;next.disabled=true;next.textContent="Memuat…";
 try{
  const pageResponse=await fetch("/api/search",{...options,body:JSON.stringify({query:q,continuation:youtubeContinuation}),signal});
  const pageData=await pageResponse.json().catch(()=>({}));
  if(requestId!==searchRequestId)return;
  if(!pageResponse.ok||pageData.ok===false)throw new Error(pageData.error||"Halaman YouTube berikutnya belum tersedia.");
  const known=new Set(mediaItems.map(item=>item?.url).filter(Boolean));
  const fresh=(Array.isArray(pageData.results)?pageData.results:[])
   .filter(item=>searchResultBelongsTo(item,"youtube")&&item?.url&&!known.has(item.url));
  youtubeContinuation=String(pageData.continuation||"").trim();
  if(!fresh.length){
   status.textContent="Tidak ada hasil YouTube baru pada halaman berikutnya.";
   updatePage();return;
  }
  pager.remove();
  mediaItems.push(...fresh);
  render(fresh,target,q,unavailable,[],true);
  currentPage=pages+1;
  pager.append(prev,status,size,next);results.append(pager);updatePage();
 }catch(error){
  status.textContent=String(error?.message||"Pencarian lanjutan gagal.").slice(0,180);
 }finally{
  if(requestId===searchRequestId)youtubeSearchLoading=false;
  next.disabled=currentPage>=Math.max(1,Math.ceil(resultCards.length/pageSize))&&!youtubeContinuation;
  if(next.textContent==="Memuat…")next.textContent="Berikutnya ›";
 }
};
pager.append(prev,status,size,next);results.append(pager);updatePage();
}catch(error){
if(requestId!==searchRequestId)return;
if(error?.name==="AbortError"&&!timedOut)return;
if(timedOut)error=new Error("Sumber pencarian tidak merespons dalam batas "+Math.round(searchTimeoutMs/1000)+" detik. Video bisa tetap tersedia di platform aslinya.");
if(error?.name==="TimeoutError")error=new Error("Sumber pencarian terlalu lambat. Coba judul lebih spesifik atau pilih platform terlebih dahulu.");
results.replaceChildren();
const note=document.createElement("p");note.className="v674-title-help";note.textContent=String(error?.message||"Pencarian belum tersedia.").slice(0,220);results.append(note);
showFallback(target,q,kind);
if(help)help.textContent=kind==="image"?"Pencarian gambar belum menemukan hasil publik yang dapat diperiksa.":selected==="all"?"Sumber indeks publik sedang membatasi pencarian atau tidak menemukan hasil yang dapat diperiksa.":selected==="tiktok"||selected==="tiktoklite"?"Hasil kosong bukan berarti video tidak ada di TikTok. Buka TikTok asli lalu tempel tautannya untuk diperiksa.":"Pencarian "+target.name+" belum mengembalikan hasil publik. Periksa sumber aslinya atau gunakan tautan video.";
}finally{clearTimeout(timeoutId);if(requestId===searchRequestId){if(help)help.classList.remove("ary-search-pending-help");if(btn){btn.disabled=false;btn.textContent="Cari ⌕"}}}
};
document.addEventListener("aryanzz:playlist-mode",()=>{invalidateSearch();releaseMediaSurface(results);});
window.aryanzzFindAudioByTitle=(query,platform=selected)=>{
 const title=String(query||"").trim().slice(0,140);if(!title)return;
 const source=String(platform||selected||"").toLowerCase();
 if(window.ARYANZZPlaylistMode)b?.click();
 setMode("title");
 setPlatform(source==="all"?"all":source,{preserveLink:true,preserveOutput:true});
 if(searchType)searchType.value="audio";
 if(searchInput)searchInput.value=title;
 updateSearchHelp();go();
};
$("titleSearchBtn")?.addEventListener("click",go);searchInput?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();go()}});
// Finish setup before consuming a single tap buffered while the deferred script loaded.
if(b){
 const pending=b.dataset.pendingActivation==="true";
 const recovering=b.dataset.recoveringActivation==="true";
 delete b.dataset.recoveringActivation;
 b.dataset.controlReady="true";
 delete b.dataset.pendingActivation;
 const earlyStatus=$("aryTitleActivationStatus");
 if(earlyStatus){earlyStatus.hidden=true;earlyStatus.textContent="";}
 if(pending)selectTitleMode({preserveLinkWork:recovering});
}
}

initSearch();
})();
