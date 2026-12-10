(() => {
"use strict";
const tools=document.querySelector("#toolsArea");
const panel=tools?.querySelector("#allTools");
const body=document.body,html=document.documentElement;
if(!tools||!panel||!body||typeof IntersectionObserver==="undefined"||typeof MutationObserver==="undefined")return;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const coverSelector=".ary-catalog-card[data-catalog-ready] .ary-tool-cover[data-cover-scene]";
const active=new Map();
const watched=new Set();
const seen=new Set();
let current="",request=0;
const coverId=cover=>cover.dataset.coverScene;
function state(){
 if(document.hidden||tools.hidden||!panel.classList.contains("active")||
    panel.dataset.aryaDirectory!=="catalog"||html.dataset.aryaEffects!=="full"||
    body.dataset.motion!=="on"||reduced.matches)return "";
 return panel.dataset.aryaToolsMotion||"standard";
}
function finish(cover){
 clearTimeout(active.get(cover));
 active.delete(cover);
 delete cover.dataset.coverMotion;
}
function reset(){
 io.disconnect();watched.clear();seen.clear();
 for(const cover of active.keys())finish(cover);
}
const io=new IntersectionObserver(entries=>{
 if(!current||current!==state())return;
 for(const e of entries){
  if(!e.isIntersecting||e.intersectionRatio<.35)continue;
  const cover=e.target,id=coverId(cover);
  io.unobserve(cover);watched.delete(cover);
  if(!id||seen.has(id)||!cover.isConnected||!cover.getClientRects().length)continue;
  seen.add(id);
  cover.dataset.coverMotion="once";
  active.set(cover,setTimeout(()=>finish(cover),1100));
 }
},{threshold:[.35]});
function update(){
 request=0;
 const next=state();
 if(next!==current){reset();current=next;}
 if(!current)return;
 for(const cover of watched){if(!cover.isConnected){io.unobserve(cover);watched.delete(cover);}}
 for(const cover of active.keys()){if(!cover.isConnected)finish(cover);}
 for(const cover of panel.querySelectorAll(coverSelector)){
  if(!watched.has(cover)&&!seen.has(coverId(cover))){watched.add(cover);io.observe(cover);}
 }
}
function schedule(){
 if(!state()&&current){reset();current="";}
 if(!request)request=requestAnimationFrame(update);
}
const events=new MutationObserver(schedule);
events.observe(html,{attributes:true,attributeFilter:["data-arya-effects"]});
events.observe(body,{attributes:true,attributeFilter:["data-motion"]});
events.observe(tools,{attributes:true,attributeFilter:["hidden"]});
events.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:["class","data-arya-directory","data-arya-tools-motion"]});
reduced.addEventListener?.("change",schedule);
document.addEventListener("visibilitychange",schedule);
schedule();
})();
