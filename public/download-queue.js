/* ARYANZZ Smart Download Queue — one item, exact source correlation and honest browser handoff. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const input=$("queueUrls"),list=$("queueList"),add=$("queueAdd"),run=$("queueRun"),clear=$("queueClear"),pause=$("queuePause");
if(!input||!list||!add||!run||!clear)return;
const KEY="aryanzz-smart-queue-v1",MAX_ITEMS=100;
const queueLimit=()=>Math.max(0,Math.min(MAX_ITEMS,Number(window.ARYANZZMembership?.queueLimit?.()||0)));
let items=[],running=false,activeId=null;
const makeId=()=>crypto.randomUUID?crypto.randomUUID():"q-"+Date.now()+"-"+Math.random().toString(36).slice(2);
function normalize(raw){try{const u=new URL(raw);return ["http:","https:"].includes(u.protocol)&&u.hostname&&!u.username&&!u.password?u.href:null}catch{return null}}
function hostOf(raw){try{return new URL(raw).hostname.replace(/^www\./,"")}catch{return ""}}
function setStatus(message){const el=$("queueStatus");if(el)el.textContent=message;}
function save(){try{localStorage.setItem(KEY,JSON.stringify(items));}catch{setStatus("Penyimpanan browser penuh. Hapus beberapa item lama.");}}
function active(){return items.find(x=>x.id===activeId&&x.status==="active")||items.find(x=>x.status==="active");}
function load(){
 try{const raw=JSON.parse(localStorage.getItem(KEY)||"[]");items=Array.isArray(raw)?raw.filter(x=>x&&normalize(x.url)&&["pending","active","done","skipped","failed"].includes(x.status)).slice(0,MAX_ITEMS):[];}catch{items=[];}
 const seen=new Set();let incumbent=null;
 items=items.filter(item=>{item.url=normalize(item.url);if(seen.has(item.url))return false;seen.add(item.url);if(!item.id)item.id=makeId();
  if(item.status==="active"){if(incumbent){item.status="pending";item.externalStarted=false;}else incumbent=item;}
  // A new page cannot know whether an old browser transfer completed.
  item.transferStarted=false;delete item.transferId;return true;
 });
 activeId=incumbent?.id||null;save();
}
function addItems(){
 const allowed=queueLimit();if(!allowed){setStatus("Smart Queue membutuhkan Membership Pro, Ultra, atau Max yang aktif.");return;}
 const lines=input.value.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean);if(!lines.length){setStatus("Tempel satu atau beberapa tautan, masing-masing satu baris.");return;}
 let added=0,duplicates=0,invalid=0,limited=0;
 for(const raw of lines){const url=normalize(raw);if(!url){invalid++;continue;}if(items.some(x=>x.url===url)){duplicates++;continue;}if(items.length>=allowed){limited++;continue;}
  items.push({id:makeId(),url,host:hostOf(url),status:"pending",addedAt:Date.now()});added++;}
 input.value="";save();render();setStatus(added+" tautan ditambahkan"+(duplicates?", "+duplicates+" duplikat dilewati":"")+(invalid?", "+invalid+" tautan tidak valid":"")+(limited?", "+limited+" melebihi batas":"")+". Batas antrean paket: "+allowed+" item.");
}
function nextPending(){return items.find(x=>x.status==="pending")}
function openItem(item){
 if(!item)return false;
 if(!queueLimit()){running=false;render();setStatus("Akses Smart Queue terkunci. Aktifkan Membership Pro atau lebih tinggi.");return false;}
 const existing=active();
 if(existing&&existing.id!==item.id){setStatus("Selesaikan, lewati, atau tandai gagal item yang sedang aktif dahulu.");return false;}
 if(existing?.externalStarted){setStatus("File telah diserahkan ke browser. Konfirmasi setelah benar-benar tersimpan, atau tandai gagal.");return false;}
 if(window.ARYANZZDownloadState?.isActive?.()||window.ARYANZZDownloadState?.active||existing?.transferStarted){setStatus("Tunggu proses unduhan aktif selesai sebelum membuka tautan lagi.");return false;}
 const field=$("url"),analyze=$("analyze");if(!field||!analyze||analyze.disabled){setStatus("Downloader sedang sibuk atau belum siap. Coba buka Beranda lalu ulangi.");return false;}
 if(typeof window.aryanzzShowPanel==="function")window.aryanzzShowPanel("home");
 else if(typeof window.panel==="function")window.panel("");
 else{setStatus("Ruang Downloader belum siap. Muat ulang halaman lalu coba lagi.");return false;}
 if($("linkModePanel")?.hidden)$("downloadLinkMode")?.click();
 if(analyze.disabled){setStatus("Downloader sedang sibuk. Coba lagi setelah pemeriksaan sebelumnya selesai.");return false;}
 activeId=item.id;item.status="active";item.transferStarted=false;item.externalStarted=false;delete item.transferId;save();render();
 field.value=item.url;field.dispatchEvent(new Event("input",{bubbles:true}));analyze.click();
 setStatus("Tautan dibuka di Downloader. Pilih format dan mulai unduhan; konfirmasi setelah file tersimpan.");return true;
}
function advanceQueue(message){
 const next=nextPending();if(running&&next){setStatus(message+" Membuka tautan berikutnya…");if(openItem(next))return;running=false;}
 else if(running){running=false;setStatus(message+" Semua item antrean sudah diproses.");}
 else setStatus(message);render();
}
function mark(id,status){
 const item=items.find(x=>x.id===id);if(!item)return;
 item.status=status;item.externalStarted=false;item.transferStarted=false;delete item.transferId;item.updatedAt=Date.now();if(activeId===id)activeId=null;
 save();render();if(status==="done")advanceQueue("File dikonfirmasi tersimpan.");else if(status==="failed")advanceQueue("Unduhan gagal.");else if(status==="skipped")advanceQueue("Item dilewati.");
}
function findActive(detail,{requireTransfer=false}={}){
 const url=normalize(detail?.url),item=active();if(!url||!item||item.url!==url)return null;
 const id=String(detail?.transferId||"");
 if(requireTransfer&&(!item.transferStarted||id!==String(item.transferId||"")))return null;
 return item;
}
function begin(detail){const item=findActive(detail);if(!item||item.externalStarted)return;item.transferStarted=true;item.transferId=String(detail?.transferId||"");item.downloadStartedAt=Date.now();save();render();setStatus("Unduhan sedang diproses: "+(item.host||"media")+"…");}
function handoff(detail,external=false){const item=findActive(detail,{requireTransfer:!external});if(!item)return;item.transferStarted=false;item.externalStarted=true;delete item.transferId;save();render();setStatus("Permintaan simpan diserahkan ke browser. Konfirmasi setelah file benar-benar tersimpan; browser tidak melaporkan penyimpanan akhir.");}
function fail(detail){const item=findActive(detail,{requireTransfer:true});if(!item)return;const wasRunning=running;mark(item.id,"failed");if(!wasRunning)setStatus("Unduhan gagal: "+String(detail?.error||"Kesalahan tidak diketahui").slice(0,150));}
function cancelled(detail){const item=findActive(detail,{requireTransfer:true});if(!item)return;item.transferStarted=false;item.status="pending";item.externalStarted=false;delete item.transferId;activeId=null;running=false;save();render();setStatus("Unduhan dibatalkan. Antrean dijeda; kamu dapat mengulangi item ini.");}
for(const type of ["aryanzz:queue-transfer-start","aryanzz:download-start"])window.addEventListener(type,e=>begin(e.detail));
for(const type of ["aryanzz:queue-transfer-handoff","aryanzz:download-complete"])window.addEventListener(type,e=>handoff(e.detail));
for(const type of ["aryanzz:queue-transfer-failed","aryanzz:download-failed"])window.addEventListener(type,e=>fail(e.detail));
window.addEventListener("aryanzz:queue-transfer-cancelled",e=>cancelled(e.detail));
window.addEventListener("aryanzz:download-link-opened",e=>handoff(e.detail,true));
function button(label,cls,handler,disabled=false){const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.disabled=disabled;b.addEventListener("click",handler);return b;}
function render(){
 const pending=items.filter(x=>x.status==="pending").length,activeCount=items.filter(x=>x.status==="active").length,done=items.filter(x=>x.status==="done").length,limit=queueLimit();
 const counts=$("queueCounts");if(counts)counts.textContent=items.length+" item · "+pending+" menunggu · "+activeCount+" aktif · "+done+" selesai";
 list.replaceChildren();if(!items.length){const empty=document.createElement("div");empty.className="queue-empty";empty.textContent="Antrean masih kosong. Tambahkan tautan di atas untuk mulai.";list.append(empty);}
 for(const item of items){
  const row=document.createElement("article");row.className="queue-item queue-"+item.status;
  const top=document.createElement("div");top.className="queue-item-top";
  const title=document.createElement("b");title.textContent=item.host||"Tautan media";
  const badge=document.createElement("span");badge.className="queue-state";badge.textContent=item.status==="active"?(item.externalStarted?"Menunggu konfirmasi":item.transferStarted?"Mengunduh":"Menunggu tindakan"):({pending:"Menunggu",done:"Selesai",skipped:"Dilewati",failed:"Gagal"})[item.status];
  top.append(title,badge);
  const url=document.createElement("div");url.className="queue-url";url.textContent=item.url;
  const actions=document.createElement("div");actions.className="queue-item-actions";
  if(item.status==="pending"||item.status==="active"&&!item.externalStarted)actions.append(button("Buka di Downloader","tag",()=>openItem(item),!limit||item.transferStarted||!!active()&&active().id!==item.id));
  if(item.status==="active"&&!item.transferStarted)actions.append(button("Konfirmasi selesai","tag queue-success",()=>mark(item.id,"done")),button("Tandai gagal","tag queue-danger",()=>mark(item.id,"failed")),button("Lewati","tag",()=>mark(item.id,"skipped")));
  if(["done","failed","skipped"].includes(item.status))actions.append(button("Ulangi","tag",()=>{item.status="pending";save();render();setStatus("Item dikembalikan ke antrean.");}));
  actions.append(button("Hapus","tag queue-danger",()=>{items=items.filter(x=>x.id!==item.id);if(activeId===item.id){activeId=null;running=false;}save();render();},item.transferStarted));
  row.append(top,url,actions);list.append(row);
 }
 run.disabled=!limit||!items.some(x=>x.status==="pending"||x.status==="active");run.textContent=running?"Lanjutkan antrean":"Mulai antrean";if(pause)pause.hidden=!running;clear.disabled=!items.length||!!active()?.transferStarted;
}
add.addEventListener("click",addItems);
run.addEventListener("click",()=>{if(!queueLimit()){setStatus("Akses Smart Queue terkunci. Aktifkan Membership Pro atau lebih tinggi.");return;}running=true;const item=active()||nextPending();if(item){if(!openItem(item))render();}else{running=false;setStatus("Tidak ada tautan yang menunggu.");render();}});
window.addEventListener("aryanzz:membership-updated",()=>{if(!queueLimit())running=false;render();});
if(pause)pause.addEventListener("click",()=>{running=false;setStatus("Antrean dijeda. Item yang sedang aktif tidak dibatalkan.");render();});
clear.addEventListener("click",()=>{if(!items.length||active()?.transferStarted)return;if(!confirm("Kosongkan seluruh antrean unduhan?"))return;items=[];activeId=null;running=false;save();render();setStatus("Antrean dikosongkan.");});
input.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter")addItems();});
load();render();
})();
