(()=>{"use strict";
const $=id=>document.getElementById(id),bell=$("aryNotifBell"),panel=$("aryNotifications"),list=$("aryNotifList"),badge=$("aryNotifBadge");
if(!bell||!panel||!list||!badge)return;
const KEY="aryanzz-notifications-v2",ENABLED_KEY="aryanzz.privacy.notifications.v1",SEEN_KEY="aryanzz.notifications.release-seen.v1";
const enabled=()=>{try{return localStorage.getItem(ENABLED_KEY)!=="0"}catch{return true}};
const getJSON=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch{return fallback}};
let items=getJSON(KEY,[]);if(!Array.isArray(items))items=[];
// Remove obsolete local release notifications about ad plans. Preserve all
// genuine download, account, security, and other release notifications.
const RETIRED_AD_NOTES=new Set([
 "v2-20261122-progressive-ad-display-2-to-180",
 "v2-20261122-ads-three-hours-permanent-membership",
 "v2-20261122-support-promo"
]);
function localizeAutomaticNote(note){
 if(!/^v2-auto-[a-f0-9]{16}$/.test(String(note?.id||"")))return note;
 const subject=String(note.body||"");
 if(!/\b(?:enable|reject|update|fix|allow|prevent|use|add|improve|restore|stream|cache|source|test|platform|download|audio|mp3)\b/i.test(subject))return note;
 const area=String(note.title||"").split(" · ").at(-1)||"Website";
 const title=(note.type==="fix"?"Perbaikan bug":note.type==="feature"?"Fitur baru":"Pembaruan")+" · "+area;
 let body="Pembaruan pada "+area+" telah diterbitkan. Periksa hasilnya di website.";
 if(/full.length|inline|playback|player|preview/i.test(subject))body="Pemutar MP3 diperbaiki untuk memutar audio secara utuh dengan tombol unduhan yang terpisah.";
 else if(/cache|stale|expired/i.test(subject))body="Tautan audio kedaluwarsa kini diperiksa ulang sebelum ditawarkan untuk diunduh.";
 else if(/mp3|audio|soundcloud|spotify|bandcamp|platform|source/i.test(subject))body="Perbaikan sumber audio dan unduhan diterapkan agar platform tidak tertukar.";
 else if(/lang|translat|rtl/i.test(subject))body="Penerjemahan antarmuka dan penyesuaian bahasa diperbaiki.";
 else if(/apk|android|gradle/i.test(subject))body="Keandalan pembuatan APK dan pengolahan kode ditingkatkan.";
 return {...note,title,body,details:[body]};
}
items=items.filter(x=>x&&typeof x.title==="string"&&!RETIRED_AD_NOTES.has(x.id)).map(localizeAutomaticNote).slice(0,80);
let seenRelease=getJSON(SEEN_KEY,[]);if(!Array.isArray(seenRelease))seenRelease=[];
const safeWrite=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val))}catch{}};
const store=()=>safeWrite(KEY,items.slice(0,80));
store(); // Persist removal of retired advertising-release notifications.
const node=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e};
const unread=()=>items.filter(x=>!x.read).length;
const updateBadge=()=>{const n=unread();badge.hidden=!enabled()||!n;badge.textContent=n>99?"99+":String(n)};
let filter="all";
function render(){
 list.replaceChildren();
 const shown=items.filter(x=>filter==="all"||x.type===filter);
 if(!shown.length){const empty=node("p",enabled()?"Belum ada notifikasi di kategori ini.":"Notifikasi dinonaktifkan dari pengaturan Privacy.");empty.className="ary-members-empty";list.append(empty)}
 for(const n of shown){
  const card=node("article");card.className="ary-notif-item"+(n.read?"":" unread");
  const title=node("b",n.title),body=node("p",n.body);
  card.append(title,body);
  if(Array.isArray(n.details)&&n.details.length){
   const ul=node("ul");ul.className="ary-notif-detail-list";
   for(const detail of n.details.slice(0,8))ul.append(node("li",detail));
   card.append(ul);
  }
  const kind={update:"Pembaruan",fix:"Perbaikan",feature:"Fitur",download:"Unduhan"}[n.type]||"Info";
  card.append(node("small",(n.date||"")+" · "+kind));
  if(!n.read){
   const mark=()=>{n.read=true;store();render()};
   card.tabIndex=0;card.setAttribute("role","button");
   card.setAttribute("aria-label","Tandai dibaca: "+n.title);
   card.addEventListener("click",mark);
   card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();mark()}});
  }
  list.append(card);
 }
 updateBadge();
}
function add(type,title,body,extra={}){
 if(!enabled())return;
 const details=Array.isArray(extra.details)?extra.details.filter(x=>typeof x==="string").slice(0,8).map(x=>x.slice(0,170)):[];
 const id=String(extra.id||type+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,7));
 if(items.some(x=>x.id===id))return;
 const item={id,type:String(type||"update"),title:String(title||"Pemberitahuan").slice(0,130),
  body:String(body||"").slice(0,420),details,date:extra.date||new Date().toLocaleString("id-ID"),read:false};
 items.unshift(localizeAutomaticNote(item));items=items.slice(0,80);store();render();
}
let releaseLoading=null,lastReleaseCheck=0;
async function loadReleaseNotes(){
 if(!enabled())return;
 if(releaseLoading)return releaseLoading;
 if(Date.now()-lastReleaseCheck<90000)return;
 lastReleaseCheck=Date.now();
 releaseLoading=(async()=>{
 try{
  const response=await fetch("/release-notes.json",{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(8000)});
  if(!response.ok)return;
  const data=await response.json();
  if(!Array.isArray(data?.notes))return;
  for(const note of data.notes.slice().reverse()){
   const id=String(note?.id||"");
   if(!/^v2-[a-z0-9-]{8,90}$/.test(id)||seenRelease.includes(id))continue;
   if(!["update","fix","feature"].includes(note.type))continue;
   seenRelease.push(id);seenRelease=seenRelease.slice(-120);
   safeWrite(SEEN_KEY,seenRelease);
   add(note.type,note.title,note.body,{id,date:String(note.date||data.date||"").slice(0,20),
    details:Array.isArray(note.details)?note.details:[]});
  }
 }catch{}
 })().finally(()=>{releaseLoading=null});
 return releaseLoading;
}
const sanitize=text=>String(text||"").replace(/https?:\/\/\S+/gi,"[tautan sumber]").slice(0,230);
function bytesLabel(value){const n=Number(value);return Number.isFinite(n)&&n>0?(n>=1048576?(n/1048576).toFixed(1)+" MB":Math.round(n/1024)+" KB"):""}
window.addEventListener("aryanzz:download-start",e=>{
 const d=e.detail||{};
 const name=String(d.name||"Media").slice(0,90);
 add("download","Permintaan unduhan dimulai",name+(d.mode?" · "+String(d.mode).slice(0,20):"")+". Periksa hasil proses sebelum dianggap selesai.");
});
window.addEventListener("aryanzz:download-complete",e=>{
 const d=e.detail||{},name=String(d.name||"File media").slice(0,100),size=bytesLabel(d.bytes);
 add("download","Unduhan berhasil: "+name,"File berhasil diproses oleh ARYANZZ"+(size?" · "+size:"")+". Periksa folder Download pada perangkat.");
});
window.addEventListener("aryanzz:download-failed",e=>{
 const d=e.detail||{};
 add("download","Unduhan gagal",sanitize(d.error||"File belum dapat diproses.")+" · Kamu dapat mencoba tautan atau kualitas lain.");
});
function close(){panel.hidden=true;bell.setAttribute("aria-expanded","false")}
bell.addEventListener("click",()=>{panel.hidden=!panel.hidden;bell.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden){render();void loadReleaseNotes()}});
$("aryNotifClose")?.addEventListener("click",close);
$("aryNotifReadAll")?.addEventListener("click",()=>{items.forEach(n=>n.read=true);store();render()});
panel.querySelectorAll("[data-notif-filter]").forEach(button=>button.addEventListener("click",()=>{
 filter=button.dataset.notifFilter;
 panel.querySelectorAll("[data-notif-filter]").forEach(b=>b.classList.toggle("active",b===button));
 render();
}));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden)close()});
document.addEventListener("pointerdown",e=>{
 if(!panel.hidden&&!panel.contains(e.target)&&!bell.contains(e.target)&&!e.target.closest(".ary-desktop-notif-trigger"))close();
});
window.addEventListener("aryanzz:privacy-notifications",()=>{
 if(!enabled())close();render();if(enabled())void loadReleaseNotes();
});
window.addEventListener("storage",e=>{
 if(e.key===KEY){const v=getJSON(KEY,[]);items=Array.isArray(v)?v.map(localizeAutomaticNote):[];render()}
 if(e.key===ENABLED_KEY){if(!enabled())close();render()}
 if(e.key===SEEN_KEY){const v=getJSON(SEEN_KEY,[]);seenRelease=Array.isArray(v)?v:[]}
});
window.addEventListener("aryanzz:update-activity",event=>{
 const note=event.detail||{};
 if(!["update","fix","feature"].includes(note.type))return;
 add(note.type,note.title,note.body,{id:note.id,date:note.date,details:note.details});
});
window.ARYANZZNotifications=Object.freeze({add,clear:()=>{items=[];store();render()},reloadReleaseNotes:loadReleaseNotes});
// Keep the bell current in long-lived Android tabs without reloading the page.
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible")void loadReleaseNotes();
});
window.addEventListener("focus",()=>{void loadReleaseNotes()});
setInterval(()=>{
 if(document.visibilityState==="visible")void loadReleaseNotes();
},10*60*1000);
render();void loadReleaseNotes();
})();