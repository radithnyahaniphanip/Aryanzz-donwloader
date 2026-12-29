(()=>{"use strict";
const home=document.getElementById("home");
const toolsArea=document.getElementById("toolsArea");
const nav=document.querySelector(".nav");
if(!home||!toolsArea||!nav)return;
nav.dataset.workspace="navigation";
const toolEmbedMode=new URLSearchParams(location.search).get("embed")==="1";
if(toolEmbedMode)document.body.dataset.toolEmbed="1";
function resetPanelScroll(){
 const root=document.documentElement,body=document.body;
 const wrap=document.querySelector(".app-shell.wrap")||document.querySelector(".wrap");
 const previous=root.style.scrollBehavior;
 root.style.scrollBehavior="auto";
 root.scrollTop=0;body.scrollTop=0;if(wrap)wrap.scrollTop=0;
 window.scrollTo(0,0);
 requestAnimationFrame(()=>{
  root.scrollTop=0;body.scrollTop=0;if(wrap)wrap.scrollTop=0;
  window.scrollTo(0,0);
  root.style.scrollBehavior=previous;
 });
}
const routeBySlug=new Map(),routeByPanel=new Map(),routeByAlias=new Map(),labRouteBySlug=new Map();
// Public permalinks are identifiers, not translations or display headings.
const panelSlugs={avatarStudio:"avatar-studio",aiStudio:"shiro-aryanzz",worldChat:"obrolan-dunia",privacy:"privasi-notifikasi",speed:"internet-speed-test",checker:"website-checker",linkBypass:"link-bypass",heart:"camera-lab",members:"anggota-pengunjung",membership:"membership-aryanzz",mediaStudio:"media-studio-pro",queue:"smart-queue",editor:"video-editor-studio",motionStudio:"aryanzz-creator-studio",musicFinder:"music-finder",audioStudio:"mp4-ke-mp3-converter",history:"library",waQuoteTools:"wa-quote-generator",toolbox100:"100-tools-lab",emoteStudio:"emote-studio",imageTools:"photo-studio",pdfTools:"pdf-text-tools",codeToApk:"code-to-apk",qrTools:"qr-generator",securityTools:"password-generator",gradientStudio:"gradient-studio",fileHash:"file-hash-checker",colorStudio:"tema-pengalaman",profile:"my-profile",owner:"owner-profile"};
const stageSlugs={"video-metadata":"video-metadata-inspector","video-frame":"video-frame-extractor","video-sheet":"video-contact-sheet","image-exif":"exif-inspector","image-palette":"color-palette-extractor","image-blur":"privacy-blur","image-sticker":"sticker-maker","file-zip":"zip-creator-extractor","file-rename":"batch-file-renamer","file-duplicates":"duplicate-file-finder","file-split":"file-splitter-joiner","file-csv":"csv-viewer-filter","dev-jwt":"jwt-decoder","dev-regex":"regex-playground"};
const lookupRoute=slug=>routeBySlug.get(slug)||labRouteBySlug.get(slug)||routeByAlias.get(slug);
const slugify=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,64);
function registerToolRoutes(){
 routeBySlug.clear();routeByPanel.clear();routeByAlias.clear();labRouteBySlug.clear();
 toolsArea.querySelectorAll("#toolGrid .tool").forEach(card=>{
  const panelId=String(card.dataset.panel||"").trim();
  const guideId=String(card.dataset.guideOpen||"").trim();
  if(!panelId&&!guideId)return;
  const title=card.querySelector("b")?.textContent?.trim()||panelId||"Panduan";
  const toolId=String(card.dataset.v1ltOpen||"");
  const labelSlug=slugify(title)||slugify(panelId||guideId);
  let slug=(guideId==="all"?"pusat-panduan-interaktif":stageSlugs[toolId]||panelSlugs[panelId])||labelSlug;
  if(routeBySlug.has(slug))slug+="-"+(slugify(card.dataset.v1ltOpen||panelId||guideId)||"tool");
  if(routeBySlug.has(slug))slug+="-"+String(routeBySlug.size+1);
  const record={slug,title,description:String(card.querySelector("small")?.textContent||"").trim(),panelId:panelId||"allTools",toolId,guideId,category:String(card.dataset.category||"tools"),icon:String(card.dataset.toolGlyph||card.querySelector(".ico")?.textContent||"✦").trim().slice(0,8)};
  card.dataset.toolRoute=slug;
  card.setAttribute("data-tool-route",slug);
  card.dataset.toolTitle=title;
  routeBySlug.set(slug,record);
  if(labelSlug!==slug&&!routeByAlias.has(labelSlug))routeByAlias.set(labelSlug,record);
  if(panelId&&!routeByPanel.has(panelId))routeByPanel.set(panelId,record);
 });
 if(routeByPanel.has("motionStudio"))routeByAlias.set("aryanzz-motion-studio",routeByPanel.get("motionStudio"));
 for(const item of window.ARYANZZToolbox100?.catalog||[]){
  const slug="lab-"+item.id,record={slug,title:item.title,description:item.desc,panelId:"toolbox100",toolId:"",guideId:"",category:"utility",icon:"⌘",toolboxId:item.id};
  labRouteBySlug.set(slug,record);
  for(const alias of [item.id,slugify(item.title)])if(alias&&!routeBySlug.has(alias)&&!routeByAlias.has(alias))routeByAlias.set(alias,record);
 }
}
function setRouteMetadata(path,title,summary=""){
 const cleanTitle=String(title||"ARYANZZ");
 document.title=cleanTitle+" · ARYANZZ";
 const description=document.querySelector('meta[name="description"]');
 if(description)description.content=String(summary||("Buka "+cleanTitle+" di ruang alat ARYANZZ. Antarmuka ringkas, fokus pada fitur, dan siap digunakan di browser.")).slice(0,155);
 const canonical=document.querySelector('link[rel="canonical"]');
 if(canonical)canonical.href=location.origin+path;
 const ogTitle=document.querySelector('meta[property="og:title"]');
 if(ogTitle)ogTitle.content=cleanTitle+" · ARYANZZ";
 const ogUrl=document.querySelector('meta[property="og:url"]');
 if(ogUrl)ogUrl.content=location.origin+path;
}
// OAuth finishes at Profile. Retain only the finite, non-sensitive outcome
// until the deferred auth script reads /api/auth/me and consumes it.
const SOCIAL_RESULTS=new Set(["success","connected","cancelled","expired","unverified","existing","device","linked","unavailable","exchange","provider","session","age","link_required"]);
function pendingSocialResult(){const value=new URLSearchParams(location.search).get("social");return SOCIAL_RESULTS.has(value)?value:"";}
function writePath(path,mode="replace"){
 const query=new URLSearchParams();
 if(toolEmbedMode)query.set("embed","1");
 const social=pendingSocialResult();
 if(path==="/tools/my-profile"&&social)query.set("social",social);
 if(path==="/tools/my-profile"&&location.pathname.replace(/\/+$/,"")==="/tools/my-profile"&&new URLSearchParams(location.search).get("recover")==="legacy")query.set("recover","legacy");
 const suffix=query.size?"?"+query.toString():"";
 if(location.pathname===path&&location.search===suffix)return;
 history[mode+"State"]({aryanzzRoute:path},"",path+suffix);
}
function syncPanelLocation(panelId,selectedRecord){
 if(!panelId||panelId==="home"){
  writePath("/");setRouteMetadata("/","ARYANZZ Downloader");return;
 }
 if(panelId==="allTools"){
  writePath("/tools");setRouteMetadata("/tools","Pusat Alat");return;
 }
 const record=selectedRecord||routeByPanel.get(panelId);
 if(record){
  const path="/tools/"+record.slug;writePath(path);setRouteMetadata(path,record.title,record.description);
  document.body.dataset.aryToolSlug=record.slug;
  document.body.dataset.aryToolTitle=record.title;
 }else if(location.pathname.startsWith("/tools/")){
  writePath("/");setRouteMetadata("/","ARYANZZ Downloader");
 }
}
function showPanel(id,options={}){
 let panelId=String(id||"");
 if(panelId==="home")panelId="";
 if(panelId){
  const candidate=document.getElementById(panelId);
  if(!candidate||!candidate.classList.contains("panel")||![toolsArea,document.body].includes(candidate.parentElement))panelId="allTools";
  else if(candidate.dataset.membershipMin){
   const membership=window.ARYANZZMembership;
   if(!membership||!membership.canAccess(candidate.dataset.membershipMin)){
    membership?.setNotice("Fitur ini membutuhkan Membership "+String(candidate.dataset.membershipMin).toUpperCase()+". Pilih paket untuk membuka aksesnya.");
    panelId="membership";
   }
  }
 }
 const isHome=!panelId;
 const activePanel=panelId?document.getElementById(panelId):null;
 const panelInToolsArea=!!activePanel&&activePanel.parentElement===toolsArea;
 const requestedRecord=options.record;
 const actualRecord=(requestedRecord?.panelId===panelId?requestedRecord:null)||
  (options.toolId?Array.from(routeBySlug.values()).find(r=>r.panelId===panelId&&r.toolId===options.toolId):null)||routeByPanel.get(panelId)||null;
 const identity=actualRecord?{aryToolId:actualRecord.toolId,aryToolTitle:actualRecord.title,aryToolSlug:actualRecord.slug,aryGuideId:actualRecord.guideId,aryToolCategory:actualRecord.category,aryToolIcon:actualRecord.icon}:{};
 for(const key of ["aryToolId","aryToolTitle","aryToolSlug","aryGuideId","aryToolCategory","aryToolIcon"]){if(identity[key])document.body.dataset[key]=identity[key];else delete document.body.dataset[key];}
 const view=isHome?"home":panelId==="owner"?"owner":panelId==="profile"?"profile":panelId==="history"?"library":panelId==="allTools"?"tools":"tool";
 document.body.dataset.view=view;
 // The standalone panel normally has its own return bar. If the catalog
 // script failed to load, keep the main navigation reachable instead of
 // trapping an eligible user on a panel with no way back.
 if(view==="tool"&&!toolEmbedMode&&!document.querySelector(".ary-tools-backbar")){
  nav.style.setProperty("display","flex","important");
  nav.dataset.aryNavigationRescue="1";
 }else if(nav.dataset.aryNavigationRescue==="1"){
  nav.style.removeProperty("display");
  delete nav.dataset.aryNavigationRescue;
 }
 home.hidden=!isHome;
 home.inert=!isHome;
 home.setAttribute("aria-hidden",String(!isHome));
 const hideToolsArea=isHome||!panelInToolsArea;
 toolsArea.hidden=hideToolsArea;
 toolsArea.inert=hideToolsArea;
 toolsArea.setAttribute("aria-hidden",String(hideToolsArea));
 toolsArea.classList.toggle("v8814-view-active",!hideToolsArea);
 const workspacePanels=[...toolsArea.querySelectorAll(":scope > .panel"),...document.body.querySelectorAll(":scope > .panel")];
 workspacePanels.forEach(panel=>{
  const active=!isHome&&panel.id===panelId;
  panel.classList.toggle("active",active);
  panel.hidden=!active;
  panel.inert=!active;
  panel.setAttribute("aria-hidden",String(!active));
  panel.classList.remove("v677-enter","v677-reveal","v25-reveal");
 });
 const navKey=isHome?"home":panelId==="history"?"history":panelId==="owner"?"owner":panelId==="profile"?"profile":panelId==="membership"?"membership":panelId==="privacy"?"privacy":"allTools";
 nav.querySelectorAll("[data-nav]").forEach(button=>{
  const active=button.dataset.nav===navKey;
  button.classList.toggle("active",active);
  button.setAttribute("aria-current",active?"page":"false");
 });
 if(!options.skipUrl)syncPanelLocation(panelId,actualRecord);
 else if(requestedRecord&&actualRecord&&requestedRecord!==actualRecord)writePath("/tools/"+actualRecord.slug,"replace");
 if(actualRecord&&!options.skipMetadata){
  const path="/tools/"+actualRecord.slug;
  setRouteMetadata(path,actualRecord.title,actualRecord.description);
 }
 if(actualRecord?.toolboxId)window.ARYANZZToolbox100Select?.(actualRecord.toolboxId,true);
 resetPanelScroll();
 document.dispatchEvent(new CustomEvent("aryanzz:panel-opened",{detail:{panelId:panelId||"home",toolId:actualRecord?.toolId||"",toolSlug:actualRecord?.slug||"",toolTitle:actualRecord?.title||"",toolDescription:actualRecord?.description||"",guideId:actualRecord?.guideId||"",toolboxId:actualRecord?.toolboxId||"",category:actualRecord?.category||"tools",icon:actualRecord?.icon||"✦"}}));
 return panelId||"home";
}
function activateToolRecord(record,mode="push"){
 if(!record)return showPanel("allTools");
 const path="/tools/"+record.slug;
 writePath(path,mode);
 const actual=showPanel(record.panelId,{skipUrl:true,toolId:record.toolId,title:record.title,slug:record.slug,guideId:record.guideId,category:record.category,icon:record.icon,record});
 if(record.guideId){
  setRouteMetadata(path,record.title,record.description);
  return actual;
 }
 if(actual!==record.panelId){
  const fallback=routeByPanel.get(actual);
  if(fallback){
   const fallbackPath="/tools/"+fallback.slug;
   writePath(fallbackPath,"replace");
   document.body.dataset.aryToolSlug=fallback.slug;
   document.body.dataset.aryToolTitle=fallback.title;
   setRouteMetadata(fallbackPath,fallback.title,fallback.description);
  }
 }
 return actual;
}
function restoreRoute(){
 const path=location.pathname.replace(/\/+$/,"")||"/";
 // Older callbacks returned failures to Home. Route those outcomes to
 // Profile too, rather than dropping their status during canonicalization.
 if((path==="/"||path==="/tools/my-profile")&&pendingSocialResult()){
  const profile=lookupRoute("my-profile");if(profile){activateToolRecord(profile,"replace");return;}
 }
 if(path==="/tools"){
  showPanel("allTools",{skipUrl:true});
  setRouteMetadata("/tools","Pusat Alat");
  return;
 }
 const match=path.match(/^\/tools\/([a-z0-9-]+)$/i);
 if(match){
  const slug=match[1].toLowerCase();
  // Keep previously shared Motion Studio links working after its Creator Studio rename.
  const record=lookupRoute(slug);
  if(record){activateToolRecord(record,"replace");return;}
  writePath("/tools","replace");showPanel("allTools",{skipUrl:true});setRouteMetadata("/tools","Pusat Alat");return;
 }
 showPanel("home");
 if(new URLSearchParams(location.search).get("open")==="shiro")showPanel("aiStudio");
}
window.aryanzzShowPanel=showPanel;
window.ARYANZZWorkspaceNavigation=Object.freeze({
 openRoute:(slug,mode="push")=>{
  const record=lookupRoute(String(slug||"").toLowerCase());
  if(!record)return false;
  activateToolRecord(record,mode==="replace"?"replace":"push");
  return true;
 },
 restore:restoreRoute,
 listLabRoutes:()=>Array.from(labRouteBySlug.values(),r=>({...r})),
 listRoutes:()=>Array.from(routeBySlug.values(),record=>({
  slug:record.slug,title:record.title,description:record.description,panelId:record.panelId,
  toolId:record.toolId,guideId:record.guideId,category:record.category,icon:record.icon
 }))
});


// Small, delegated click feedback. It also covers platform tiles created after
// the 200-item catalogue loads, without enabling continuous site-wide motion.
// Temporary catalog-only maintenance notice. Never touches accounts, usage or payments.
function showShiroDevelopmentNotice(){
 let dialog=document.getElementById("shiroDevelopmentNotice");
 if(!dialog){
  const style=document.createElement("style");
  style.textContent="#shiroDevelopmentNotice{box-sizing:border-box;width:min(440px,calc(100vw - 32px));max-width:100%;max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:28px 24px;border:1px solid rgba(255,255,255,.15);border-radius:22px;background:#1e2028;color:#f7f7fa;box-shadow:0 24px 80px #0009;text-align:center;font:inherit}#shiroDevelopmentNotice::backdrop{background:rgba(9,11,18,.75);backdrop-filter:blur(5px)}#shiroDevelopmentNotice h2{font-size:1.35rem;line-height:1.25;margin:15px 0 10px;color:#fff}#shiroDevelopmentNotice p{font-size:.94rem;line-height:1.65;color:#d5d7e0;margin:0 0 22px}#shiroDevelopmentNotice .notice-icon{display:inline-grid;place-items:center;width:50px;height:50px;border-radius:16px;background:#31343e;color:#fff;font-size:25px}#shiroDevelopmentNotice button{width:100%;border:0;border-radius:13px;background:#f0f1f5;color:#181a21;font:inherit;font-weight:700;padding:13px 16px;cursor:pointer}#shiroDevelopmentNotice button:focus-visible{outline:2px solid #fff;outline-offset:3px}";
  document.head.appendChild(style);
  dialog=document.createElement("dialog");
  dialog.id="shiroDevelopmentNotice";
  dialog.setAttribute("aria-labelledby","shiroDevelopmentTitle");
  dialog.setAttribute("aria-describedby","shiroDevelopmentPayment");
  const icon=document.createElement("span");icon.className="notice-icon";icon.setAttribute("aria-hidden","true");icon.textContent="✦";
  const title=document.createElement("h2");title.id="shiroDevelopmentTitle";title.textContent="Lagi dalam tahap pengembangan";
  const message=document.createElement("p");message.id="shiroDevelopmentPayment";message.textContent="Pembayaran yang sudah dikonfirmasi lunas tetap tercatat dalam sistem. Data pembayaran dan hak membership Anda tidak dikurangi atau dihapus karena penutupan sementara ini.";
  const close=document.createElement("button");close.type="button";close.textContent="Mengerti";close.addEventListener("click",()=>dialog.close());
  dialog.append(icon,title,message,close);
  document.body.appendChild(dialog);
 }
 if(!dialog.open)dialog.showModal();
}
function pulseInteractiveControl(target){
 if(!target||target.matches(":disabled")||target.getAttribute("aria-disabled")==="true")return;
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
 target.classList.remove("ary-click-fx");
 void target.offsetWidth;
 target.classList.add("ary-click-fx");
}
const interactiveSelector='button:not(:disabled),a[href],[role="button"]:not([aria-disabled="true"])';
document.addEventListener("pointerdown",event=>{
 if(event.button!==0)return;
 const origin=event.target instanceof Element?event.target:null;
 const target=origin?.closest(interactiveSelector);
 if(target)pulseInteractiveControl(target);
},true);
document.addEventListener("click",event=>{
 if(event.detail!==0)return; // Keyboard and assistive-technology activation.
 const origin=event.target instanceof Element?event.target:null;
 const target=origin?.closest(interactiveSelector);
 if(target)pulseInteractiveControl(target);
},true);
document.addEventListener("animationend",event=>{
 if(event.animationName==="aryTapPulse")event.target.classList.remove("ary-click-fx");
},true);
registerToolRoutes();
const routeObserver=new MutationObserver(()=>registerToolRoutes());
const toolGrid=document.getElementById("toolGrid");
if(toolGrid)routeObserver.observe(toolGrid,{childList:true,subtree:true});
document.addEventListener("click",event=>{
 const origin=event.target instanceof Element?event.target:null;
 const guideCard=origin?.closest("#toolGrid .tool[data-guide-open]");
 if(guideCard){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();const record=routeBySlug.get(guideCard.dataset.toolRoute);
  if(record){const url="/tools/"+record.slug;location.assign(window.ARYANZZSemanticScenes?.destination(url,guideCard.querySelector(".ary-tool-cover"),event)||url)}
  return;
 }
 const card=origin?.closest("#toolGrid .tool[data-panel]");
 if(card){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();const record=routeBySlug.get(card.dataset.toolRoute);
  // Shiro is temporarily unavailable from this catalog; its original site and payment routes remain untouched.
  if(card.dataset.panel==="aiStudio"){showShiroDevelopmentNotice();return;}
  if(record?.panelId==="toolbox100"){location.assign("https://aryanzz-tools.aryanz.workers.dev/");return;}
  if(record&&["qrTools","securityTools","fileHash","pdfTools"].includes(record.panelId)){const url="https://aryanzz-tools.aryanz.workers.dev/tools/"+record.slug;location.assign(window.ARYANZZSemanticScenes?.destination(url,card.querySelector(".ary-tool-cover"),event)||url);return;}
  if(record?.panelId==="v1LightTools"&&record.toolId){const url="https://aryanzz-tools.aryanz.workers.dev/tools/"+record.slug;location.assign(window.ARYANZZSemanticScenes?.destination(url,card.querySelector(".ary-tool-cover"),event)||url);return;}
  if(record&&(record.category!=="personal"&&record.panelId!=="history"||record.panelId==="motionStudio")){const url="/tools/"+record.slug;location.assign(window.ARYANZZSemanticScenes?.destination(url,card.querySelector(".ary-tool-cover"),event)||url);return;}
  if(record)activateToolRecord(record,"push");
  return;
 }
 const navButton=origin?.closest("[data-nav]");
 if(navButton&&nav.contains(navButton)){
  const navId=navButton.dataset.nav||"home";
  if(navId==="home"){writePath("/","push");showPanel("home",{skipUrl:true});setRouteMetadata("/","ARYANZZ Downloader");}
  else if(navId==="tools"||navId==="allTools"){writePath("/tools","push");showPanel("allTools",{skipUrl:true});setRouteMetadata("/tools","Pusat Alat");}
  else if(routeByPanel.has(navId))activateToolRecord(routeByPanel.get(navId),"push");
  else showPanel(navId);
  return;
 }
 const panelButton=origin?.closest("[data-panel]");
 if(panelButton){
  const panelId=panelButton.dataset.panel;
  if(panelId==="allTools"){writePath("/tools","push");showPanel("allTools",{skipUrl:true});setRouteMetadata("/tools","Pusat Alat");return;}
  const record=routeByPanel.get(panelId);
  if(record){activateToolRecord(record,"push");return;}
  showPanel(panelId);
 }
});
window.addEventListener("popstate",restoreRoute);
restoreRoute();

const clearInputScript=document.createElement("script");
const clearInputUrl=new URL("/clear-inputs.js",location.origin);
const clearInputBuild=document.querySelector('meta[name="aryanzz-build-id"]')?.content;
if(clearInputBuild)clearInputUrl.searchParams.set("v",clearInputBuild);
clearInputScript.src=clearInputUrl.href;clearInputScript.defer=true;document.head.appendChild(clearInputScript);

})();