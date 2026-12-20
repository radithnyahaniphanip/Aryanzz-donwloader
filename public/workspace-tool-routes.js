/* ARYANZZ — independent tool routes and focused workspaces. */
(()=>{"use strict";
const root=document.getElementById("toolsArea");
if(!root||window.ARYANZZToolRoutes)return;
const routes=new Map(),cardRoutes=new WeakMap(),toolboxRoutes=new Map(),stageRoutes=new Map(),panelRoutes=new Map();
const slugify=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/&/g,"-and-").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,64);
function addRoute(def){
 let base=slugify(def.title)||slugify(def.panel)||"tool",slug=base;
 if(routes.has(slug)){
  const suffix=slugify(def.stageId||def.toolboxId||def.panel||"tool");
  slug=(base+"-"+suffix).slice(0,78);
 }
 let n=2;while(routes.has(slug)){slug=(base+"-"+n++).slice(0,78);}
 const item=Object.freeze({...def,slug,path:"/tools/"+slug});
 routes.set(slug,item);
 if(def.card)cardRoutes.set(def.card,item);
 if(def.toolboxId)toolboxRoutes.set(def.toolboxId,item);
 if(def.stageId)stageRoutes.set(def.stageId,item);
 if(def.panel){const list=panelRoutes.get(def.panel)||[];list.push(item);panelRoutes.set(def.panel,list);}
 return item;
}
function cardTitle(card){return card.querySelector("b,strong")?.textContent?.trim()||card.textContent.trim().split(/\s{2,}/)[0]||"Alat ARYANZZ";}
function buildRoutes(){
 root.querySelectorAll("#toolGrid .tool[data-panel]").forEach(card=>{
  const panel=String(card.dataset.panel||"").trim();
  const stageId=String(card.dataset.v1ltOpen||"").trim();
  addRoute({title:cardTitle(card),panel,stageId:stageId||null,card,membershipMin:card.dataset.membershipMin||""});
 });
 const guideCard=root.querySelector("#toolGrid .ary-guide-hub-card[data-guide-open]");
 if(guideCard)addRoute({title:cardTitle(guideCard),panel:"allTools",guideOpen:guideCard.dataset.guideOpen||"all",card:guideCard});
 const catalog=window.ARYANZZToolbox100?.catalog;
 if(Array.isArray(catalog))catalog.forEach(item=>{
  if(item?.id&&item?.title)addRoute({title:item.title,panel:"toolbox100",toolboxId:String(item.id),category:item.group||""});
 });
}
const stageLabels={
 "video-metadata":"Video Metadata Inspector","video-frame":"Video Frame Extractor","video-sheet":"Video Contact Sheet",
 "image-exif":"EXIF Inspector","image-palette":"Color Palette Extractor","image-blur":"Privacy Blur","image-sticker":"Sticker Maker",
 "file-zip":"ZIP Creator & Extractor","file-rename":"Batch File Renamer","file-duplicates":"Duplicate File Finder",
 "file-split":"File Splitter & Joiner","file-csv":"CSV Viewer & Filter","dev-jwt":"JWT Decoder","dev-regex":"Regex Playground"
};
function findItem(slug){return routes.get(String(slug||"").toLowerCase())||null;}
function itemForPanel(panel){
 const list=panelRoutes.get(String(panel||""))||[];
 return list.length===1?list[0]:null;
}
const routeBar=document.createElement("header");
routeBar.className="ary-tool-routebar";
routeBar.hidden=true;
routeBar.innerHTML='<a class="ary-tool-route-back" href="/?open=tools" aria-label="Kembali ke semua alat"><span aria-hidden="true">←</span><span>Semua alat</span></a><a class="ary-tool-route-brand" href="/?open=tools" aria-label="ARYANZZ Tools"><img src="/favicon.svg?v=aryanzz-mark-20261128-2" alt=""><span>ARYANZZ</span></a><div class="ary-tool-route-heading"><small>RUANG ALAT</small><strong id="aryToolRouteTitle">Alat</strong></div>';
root.insertBefore(routeBar,root.firstChild);
const routeTitle=routeBar.querySelector("#aryToolRouteTitle");
const originalShowPanel=window.aryanzzShowPanel;
const defaultTitle=document.title;
let currentItem=null;
function setMeta(item){
 const title=item?item.title+" · ARYANZZ":defaultTitle;
 document.title=title;
 let description=document.querySelector('meta[name="description"]');
 if(!description){description=document.createElement("meta");description.name="description";document.head.append(description);}
 description.content=item?"Gunakan "+item.title+" langsung di browser melalui ARYANZZ.":"ARYANZZ — ruang kreatif untuk mengelola media dan menggunakan alat digital.";
 let canonical=document.querySelector('link[rel="canonical"]');
 if(!canonical){canonical=document.createElement("link");canonical.rel="canonical";document.head.append(canonical);}
 canonical.href=location.origin+(item?item.path:"/");
}
function showRouteChrome(item){
 currentItem=item;
 document.body.classList.add("ary-tool-route");
 document.body.dataset.toolRoute=item.slug;
 document.body.dataset.toolRouteKind=item.toolboxId?"toolbox":item.stageId?"stage1":"panel";
 document.body.dataset.view="tool";
 routeBar.hidden=false;
 routeTitle.textContent=item.title;
 root.hidden=false;root.inert=false;root.setAttribute("aria-hidden","false");
 setMeta(item);
}
function clearRouteChrome(){
 const wasRoute=!!currentItem||document.body.classList.contains("ary-tool-route");
 currentItem=null;
 document.body.classList.remove("ary-tool-route");
 delete document.body.dataset.toolRoute;
 delete document.body.dataset.toolRouteKind;
 routeBar.hidden=true;
 if(wasRoute)setMeta(null);
}
function activateItem(item,{push=false,alreadyShown=false}={}){
 if(!item)return false;
 let actual=alreadyShown?item.panel:originalShowPanel?.(item.panel);
 if(actual!==item.panel){
  const fallback=actual==="membership"?itemForPanel("membership"):null;
  if(fallback&&fallback!==item){
   history.replaceState({aryanzzToolRoute:fallback.slug},"",fallback.path);
   return activateItem(fallback,{alreadyShown:true});
  }
  return false;
 }
 if(item.guideOpen)window.ARYANZZGuides?.open?.(item.guideOpen);
 if(item.stageId)window.ARYANZZStage1?.open?.(item.stageId);
 if(item.toolboxId){
  const selected=window.ARYANZZToolbox100?.select?.(item.toolboxId);
  if(selected===false)return false;
 }
 if(push)history.pushState({aryanzzToolRoute:item.slug},"",item.path);
 showRouteChrome(item);
 return true;
}
function openToolsHome({push=false}={}){
 if(push)history.pushState({aryanzzToolsHome:true},"","/?open=tools");
 clearRouteChrome();
 originalShowPanel?.("allTools");
}
function applyLocation(){
 const match=location.pathname.match(/^\/tools\/([a-z0-9-]+)\/?$/i);
 if(match){
  const item=findItem(match[1]);
  if(item){activateItem(item,{alreadyShown:false});return;}
  clearRouteChrome();
  originalShowPanel?.("allTools");
  return;
 }
 clearRouteChrome();
 const open=new URLSearchParams(location.search).get("open");
 if(open==="tools")originalShowPanel?.("allTools");
}
function routeForPanelClick(panel){
 if(panel==="allTools"||panel==="home")return null;
 return itemForPanel(panel);
}
function onClick(event){
 const origin=event.target instanceof Element?event.target:null;
 if(!origin)return;
 const guideCard=origin.closest("#toolGrid .ary-guide-hub-card[data-guide-open]");
 if(guideCard){
  const item=cardRoutes.get(guideCard);
  if(item){event.preventDefault();event.stopImmediatePropagation();activateItem(item,{push:true});}
  return;
 }
 const stageCard=origin.closest("#v1LightTools [data-v1lt-open]");
 if(stageCard){
  const item=stageRoutes.get(stageCard.dataset.v1ltOpen);
  if(item){event.preventDefault();event.stopImmediatePropagation();activateItem(item,{push:true});}
  return;
 }
 const toolboxCard=origin.closest("#toolbox100 [data-tool-id]");
 if(toolboxCard){
  const item=toolboxRoutes.get(toolboxCard.dataset.toolId);
  if(item){event.preventDefault();event.stopImmediatePropagation();activateItem(item,{push:true});}
  return;
 }
 const menuCard=origin.closest("#toolGrid .tool[data-panel]");
 if(menuCard){
  const item=cardRoutes.get(menuCard);
  if(item){event.preventDefault();event.stopImmediatePropagation();activateItem(item,{push:true});}
  return;
 }
 const back=origin.closest("[data-v1lt-back],.v1lt-back,.back-home,.ary-tools-back,[data-panel='allTools'],#waqBack");
 if(back&&document.body.classList.contains("ary-tool-route")){
  event.preventDefault();event.stopImmediatePropagation();openToolsHome({push:true});return;
 }
 const panelButton=origin.closest("[data-panel]");
 if(panelButton&&document.body.classList.contains("ary-tool-route")){
  const item=routeForPanelClick(panelButton.dataset.panel);
  if(item){event.preventDefault();event.stopImmediatePropagation();activateItem(item,{push:true});}
 }
}
document.addEventListener("click",onClick,true);
routeBar.addEventListener("click",event=>{
 const link=event.target.closest("a");
 if(!link)return;
 if(link.classList.contains("ary-tool-route-back")||link.classList.contains("ary-tool-route-brand")){
  event.preventDefault();openToolsHome({push:true});
 }
});
window.addEventListener("popstate",applyLocation);
if(typeof originalShowPanel==="function"){
 window.aryanzzShowPanel=function(panel){
  const result=originalShowPanel(panel);
  if(result==="home"){clearRouteChrome();if(location.pathname.startsWith("/tools/"))history.pushState({},"","/");}
  else if(result==="allTools")openToolsHome({push:!location.pathname.startsWith("/")||location.pathname!=="/"||location.search!=="?open=tools"});
  else{
   const item=itemForPanel(result);
   if(item&&document.body.classList.contains("ary-tool-route")&&currentItem?.slug!==item.slug)activateItem(item,{push:true,alreadyShown:true});
  }
  return result;
 };
}
window.ARYANZZToolRoutes=Object.freeze({
 list:()=>[...routes.values()].map(({slug,path,title,panel,stageId,toolboxId})=>({slug,path,title,panel,stageId,toolboxId})),
 open:slug=>{const item=findItem(slug);return item?activateItem(item,{push:true}):false;}
});
function bootAfterParsing(){
 buildRoutes();
 if(document.readyState==="interactive")document.addEventListener("DOMContentLoaded",applyLocation,{once:true});
 else applyLocation();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{buildRoutes();queueMicrotask(applyLocation);},{once:true});
else bootAfterParsing();
})();