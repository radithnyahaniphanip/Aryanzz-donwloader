(()=>{"use strict";
const $=id=>document.getElementById(id),bell=$("aryNotifBell"),panel=$("aryNotifications"),list=$("aryNotifList"),badge=$("aryNotifBadge");
if(!bell||!panel||!list||!badge)return;
const KEY="aryanzz-notifications-v2",ENABLED_KEY="aryanzz.privacy.notifications.v1";
let items=[];try{const saved=JSON.parse(localStorage.getItem(KEY)||"[]");if(Array.isArray(saved))items=saved.filter(x=>x&&typeof x.title==="string").slice(0,80)}catch{}
const enabled=()=>{try{return localStorage.getItem(ENABLED_KEY)!=="0"}catch{return true}};
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(items.slice(0,80)))}catch{}};
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const updateBadge=()=>{const total=items.filter(x=>!x.read).length;badge.hidden=!enabled()||!total;badge.textContent=total>99?"99+":String(total)};
let filter="all";
function render(){
 list.replaceChildren();
 const shown=items.filter(x=>filter==="all"||x.type===filter);
 if(!shown.length){const p=node("p","Belum ada notifikasi.");p.className="ary-members-empty";list.append(p)}
 shown.forEach(n=>{
  const card=node("article");card.className="ary-notif-item"+(n.read?"":" unread");
  const title=node("b",n.title),body=node("p",n.body);
  const date=node("small",(n.date||"")+" · "+({update:"Pembaruan",fix:"Perbaikan",download:"Unduhan"}[n.type]||"Informasi"));
  card.append(title,body,date);
  if(!n.read){card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label","Tandai dibaca: "+n.title);
   const mark=()=>{n.read=true;store();render()};
   card.addEventListener("click",mark);card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();mark()}})
  }
  list.append(card);
 });
 updateBadge();
}
function add(type,title,body){
 if(!enabled())return;
 items.unshift({id:type+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),type,title:String(title||"Pemberitahuan").slice(0,120),body:String(body||"").slice(0,320),date:new Date().toLocaleString("id-ID"),read:false});
 items=items.slice(0,80);store();render();
}
function close(){panel.hidden=true;bell.setAttribute("aria-expanded","false")}
bell.addEventListener("click",()=>{panel.hidden=!panel.hidden;bell.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)render()});
$("aryNotifClose")?.addEventListener("click",close);
$("aryNotifReadAll")?.addEventListener("click",()=>{items.forEach(n=>n.read=true);store();render()});
panel.querySelectorAll("[data-notif-filter]").forEach(button=>button.addEventListener("click",()=>{filter=button.dataset.notifFilter;panel.querySelectorAll("[data-notif-filter]").forEach(b=>b.classList.toggle("active",b===button));render()}));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden)close()});
document.addEventListener("pointerdown",e=>{if(!panel.hidden&&!panel.contains(e.target)&&!bell.contains(e.target)&&!e.target.closest(".ary-desktop-notif-trigger"))close()});
window.addEventListener("aryanzz:download-complete",e=>add("download","Unduhan selesai",e.detail?.name||"Proses unduhan telah selesai."));
window.addEventListener("aryanzz:privacy-notifications",()=>{if(!enabled())close();render()});
window.addEventListener("storage",e=>{if(e.key===KEY){try{items=JSON.parse(e.newValue||"[]")}catch{items=[]}render()}if(e.key===ENABLED_KEY)render()});
window.ARYANZZNotifications={add,clear:()=>{items=[];store();render()}};
render();
})();