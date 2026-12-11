(() => {
"use strict";
const tools=document.querySelector("#toolsArea"),panel=tools?.querySelector("#allTools");
const body=document.body,html=document.documentElement;
if(!tools||!panel||!body||typeof MutationObserver==="undefined"||typeof matchMedia!=="function")return;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const readySelector=".ary-catalog-card[data-catalog-ready='true']";
const visible=()=>!document.hidden&&!tools.hidden&&panel.classList.contains("active")&&
 ["catalog","workspace"].includes(panel.dataset.aryaDirectory);
const enabled=()=>visible()&&html.dataset.aryaEffects==="full"&&body.dataset.motion==="on"&&!reduced.matches;
let active=null,pending=null,clearTimer=0,openTimer=0;
function finish(){
 clearTimeout(clearTimer);clearTimer=0;
 if(active)delete active.dataset.coverMotion;
 active=null;
}
function cancelOpen(){clearTimeout(openTimer);openTimer=0;pending=null;}
function sync(){
 if(active&&(!enabled()||!active.isConnected))finish();
 if(pending&&(!visible()||!pending.isConnected))cancelOpen();
}
panel.addEventListener("ary:tool-cover-activate",event=>{
 const card=event.target;
 if(!card?.matches(readySelector)||!enabled()||typeof event.detail?.activate!=="function")return;
 const cover=card.querySelector(".ary-tool-cover[data-cover-scene]");
 if(!cover?.getClientRects().length)return;
 event.preventDefault();
 cancelOpen();
 const replay=active===cover;
 finish();
 // A second press on this same card is a new animation, not a continuation.
 if(replay)cover.getBoundingClientRect();
 cover.dataset.coverMotion="once";
 active=cover;
 clearTimer=setTimeout(finish,1100);
 pending=card;
 openTimer=setTimeout(()=>{
  openTimer=0;pending=null;
  if(card.isConnected&&visible())event.detail.activate();
 },320);
});
const changes=new MutationObserver(sync);
changes.observe(html,{attributes:true,attributeFilter:["data-arya-effects"]});
changes.observe(body,{attributes:true,attributeFilter:["data-motion"]});
changes.observe(tools,{attributes:true,attributeFilter:["hidden"]});
changes.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:["class","data-arya-directory"]});
reduced.addEventListener?.("change",sync);
document.addEventListener("visibilitychange",sync);
})();
