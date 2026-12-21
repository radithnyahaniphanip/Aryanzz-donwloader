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
const routeBySlug=new Map(),routeByPanel=new Map();
const slugify=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,64);
function registerToolRoutes(){
 routeBySlug.clear();routeByPanel.clear();
 toolsArea.querySelectorAll("#toolGrid .tool").forEach(card=>{
  const panelId=String(card.dataset.panel||"").trim();
  const guideId=String(card.dataset.guideOpen||"").trim();
  if(!panelId&&!guideId)return;
  const title=card.querySelector("b")?.textContent?.trim()||panelId||"Panduan";
  let slug=slugify(title)||slugify(panelId||guideId);
  if(routeBySlug.has(slug))slug+="-"+(slugify(card.dataset.v1ltOpen||panelId||guideId)||"tool");
  if(routeBySlug.has(slug))slug+="-"+String(routeBySlug.size+1);
  const record={slug,title,description:String(card.querySelector("small")?.textContent||"").trim(),panelId:panelId||"allTools",toolId:String(card.dataset.v1ltOpen||""),guideId,category:String(card.dataset.category||"tools"),icon:String(card.querySelector(".ico")?.textContent||"✦").trim().slice(0,8)};
  card.dataset.toolRoute=slug;
  card.setAttribute("data-tool-route",slug);
  card.dataset.toolTitle=title;
  routeBySlug.set(slug,record);
  if(panelId&&!routeByPanel.has(panelId))routeByPanel.set(panelId,record);
 });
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
function writePath(path,mode="replace"){
 const suffix=toolEmbedMode?"?embed=1":"";
 if(location.pathname===path&&location.search===suffix)return;
 history[mode+"State"]({aryanzzRoute:path},"",path+suffix);
}
function syncPanelLocation(panelId){
 if(!panelId||panelId==="home"){
  writePath("/");setRouteMetadata("/","ARYANZZ Downloader");return;
 }
 if(panelId==="allTools"){
  writePath("/tools");setRouteMetadata("/tools","Pusat Alat");return;
 }
 const record=routeByPanel.get(panelId);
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
 if(options.toolId!==undefined)document.body.dataset.aryToolId=String(options.toolId||"");
 else if(panelId!=="v1LightTools")delete document.body.dataset.aryToolId;
 if(options.guideId)document.body.dataset.aryGuideId=String(options.guideId);
 else delete document.body.dataset.aryGuideId;
 if(options.category)document.body.dataset.aryToolCategory=String(options.category);
 else if(isHome||panelId==="allTools")delete document.body.dataset.aryToolCategory;
 if(options.icon)document.body.dataset.aryToolIcon=String(options.icon);
 else if(isHome||panelId==="allTools")delete document.body.dataset.aryToolIcon;
 if(options.title)document.body.dataset.aryToolTitle=String(options.title);
 else if(isHome||panelId==="allTools")delete document.body.dataset.aryToolTitle;
 if(options.slug)document.body.dataset.aryToolSlug=String(options.slug);
 else if(isHome||panelId==="allTools")delete document.body.dataset.aryToolSlug;
 const view=isHome?"home":panelId==="owner"?"owner":panelId==="profile"?"profile":panelId==="history"?"library":panelId==="allTools"?"tools":"tool";
 document.body.dataset.view=view;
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
 if(!options.skipUrl)syncPanelLocation(panelId);
 const actualRecord=options.record||(routeByPanel.get(panelId)||null);
 if(options.toolId===undefined&&actualRecord?.toolId)document.body.dataset.aryToolId=actualRecord.toolId;
 if(actualRecord&&!options.skipMetadata){
  const path="/tools/"+actualRecord.slug;
  setRouteMetadata(path,actualRecord.title,actualRecord.description);
 }
 resetPanelScroll();
 document.dispatchEvent(new CustomEvent("aryanzz:panel-opened",{detail:{panelId:panelId||"home",toolId:options.toolId||actualRecord?.toolId||"",toolSlug:options.slug||actualRecord?.slug||"",toolTitle:options.title||actualRecord?.title||"",toolDescription:actualRecord?.description||"",guideId:options.guideId||actualRecord?.guideId||"",category:options.category||actualRecord?.category||"tools",icon:options.icon||actualRecord?.icon||"✦"}}));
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
 if(path==="/tools"){
  showPanel("allTools",{skipUrl:true});
  setRouteMetadata("/tools","Pusat Alat");
  return;
 }
 const match=path.match(/^\/tools\/([a-z0-9-]+)$/i);
 if(match){
  const slug=match[1].toLowerCase();
  // Keep previously shared Motion Studio links working after its Creator Studio rename.
  const record=routeBySlug.get(slug)||(slug==="aryanzz-motion-studio"?routeByPanel.get("motionStudio"):null);
  if(record){activateToolRecord(record,"replace");return;}
  writePath("/tools","replace");showPanel("allTools",{skipUrl:true});setRouteMetadata("/tools","Pusat Alat");return;
 }
 showPanel("home");
 if(new URLSearchParams(location.search).get("open")==="shiro")showPanel("aiStudio");
}
window.aryanzzShowPanel=showPanel;
window.ARYANZZWorkspaceNavigation=Object.freeze({
 openRoute:(slug,mode="push")=>{
  const record=routeBySlug.get(String(slug||"").toLowerCase());
  if(!record)return false;
  activateToolRecord(record,mode==="replace"?"replace":"push");
  return true;
 },
 restore:restoreRoute,
 listRoutes:()=>Array.from(routeBySlug.values(),record=>({
  slug:record.slug,title:record.title,description:record.description,panelId:record.panelId,
  toolId:record.toolId,guideId:record.guideId,category:record.category,icon:record.icon
 }))
});


// Small, delegated click feedback. It also covers platform tiles created after
// the 200-item catalogue loads, without enabling continuous site-wide motion.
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
  if(record)activateToolRecord(record,"push");
  return;
 }
 const card=origin?.closest("#toolGrid .tool[data-panel]");
 if(card){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();const record=routeBySlug.get(card.dataset.toolRoute);
  if(record?.panelId==="motionStudio"){location.assign("/tools/"+record.slug);return;}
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

const clearInputScript=document.createElement("script");clearInputScript.src="/clear-inputs.js?v=1";clearInputScript.defer=true;document.head.appendChild(clearInputScript);

})();