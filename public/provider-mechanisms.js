(()=>{"use strict";
const picker=document.getElementById("platformPicker"),summary=document.getElementById("providerSummary"),
 btn=document.getElementById("providerExplore"),box=document.getElementById("providerMethods");
if(!picker||!summary||!btn||!box)return;
let selected="all",catalog=null,active=false,controller=null,requestId=0;
const aliases={tiktoklite:"tiktok",facebooklite:"facebook",instagramlite:"instagram",twitter:"x"};
const groupAliases={x:"twitter",tiktok:"tiktok",youtube:"youtube",spotify:"spotify",soundcloud:"soundcloud"};
const el=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
function engineMethods(platform){
 if(!catalog?.methods)return [];
 if(platform==="all")return catalog.methods.filter(m=>m.enabled===true&&
    ["tiktok","instagram","youtube","facebook","twitter","threads","pinterest","reddit"].includes(m.group));
 const p=groupAliases[platform]||platform;
 return catalog.methods.filter(m=>m.group===p&&m.enabled===true);
}
function reset(){
 requestId++;controller?.abort();controller=null;box.replaceChildren();
 const id=aliases[selected]||selected;
 summary.textContent=id==="all"
  ?"Pilih platform untuk melihat mesin nyata Scrapr dan Actor publik Apify."
  :"Platform "+id+": jalur utama ARYANZZ, fallback Scrapr jika tersedia, dan katalog Actor Apify (butuh izin/akun untuk menjalankannya).";
 if(active)void load();
}
async function load(){
 if(!active)return;
 const current=++requestId;
 controller?.abort();controller=new AbortController();
 const signal=controller.signal;
 box.hidden=false;box.replaceChildren(el("p","muted","Memeriksa mesin penyedia untuk platform ini…"));
 const id=aliases[selected]||selected;
 try{
  if(!catalog){
   const response=await fetch("/api/scrapr/catalog",{cache:"no-store",
     signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
   if(!response.ok)throw Error("Status Scrapr HTTP "+response.status);
   const data=await response.json();
   if(!Array.isArray(data.methods))throw Error("Katalog metode Scrapr belum tersedia.");
   catalog=data;
  }
  if(current!==requestId||signal.aborted)return;
  box.replaceChildren();
  const methods=engineMethods(id);
  box.append(el("b","","Scrapr · "+methods.length+" metode untuk "+id));
  if(methods.length){
   const list=el("div","ary-provider-tags");
   for(const method of methods.slice(0,24))list.append(el("span","tag",method.label||method.method));
   box.append(list);
  }else box.append(el("p","muted","Tidak ada mesin Scrapr terdaftar untuk platform ini. Coba pemeriksa utama."));
  box.append(el("b","","Apify · Actor terkait"));
  const actorArea=el("div","ary-provider-actor-list");
  box.append(actorArea);
  const query=id==="all"?"video downloader":id+" downloader";
  const params=new URLSearchParams({search:query,limit:"8"});
  const response=await fetch("/api/apify/store?"+params,{cache:"no-store",
    signal:AbortSignal.any([signal,AbortSignal.timeout(13000)])});
  const data=await response.json().catch(()=>({ok:false,error:"Katalog tidak merespons."}));
  if(current!==requestId||signal.aborted)return;
  if(!response.ok||data.ok!==true||!Array.isArray(data.items)){
   actorArea.append(el("p","muted","Katalog Actor tidak tersedia dari server. Metode utama tetap dapat digunakan."));
   const direct=el("a","tag","Jelajahi Apify Store");
   direct.href="https://apify.com/store?search="+encodeURIComponent(query);
   direct.rel="noopener noreferrer";direct.target="_blank";actorArea.append(direct);
  }else{
   for(const item of data.items){
    const url=String(item.url||"");
    if(!/^https:\/\/apify\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(url))continue;
    const link=el("a","tag",item.title||item.name||"Actor publik");
    link.href=url;link.rel="noopener noreferrer";link.target="_blank";actorArea.append(link);
   }
   if(!actorArea.children.length)actorArea.append(el("p","muted","Belum ada Actor relevan dari pencarian ini."));
  }
  box.append(el("p","muted","Actor Apify ditampilkan sebagai penyedia potensial, tidak dijalankan otomatis. Eksekusi Actor memerlukan akun, izin dan kemungkinan biaya; jangan memasukkan token ke browser."));
 }catch(error){
  if(current!==requestId||signal.aborted)return;
  box.replaceChildren(el("p","warning","Pemeriksaan mesin belum berhasil: "+String(error.message||error).slice(0,140)));
 }finally{
  if(current===requestId){btn.disabled=false;btn.textContent="Sembunyikan metode";}
 }
}
btn.addEventListener("click",()=>{
 active=!active;
 if(!active){controller?.abort();box.hidden=true;box.replaceChildren();btn.textContent="Lihat metode penyedia";return}
 btn.textContent="Memeriksa…";btn.disabled=true;void load();
});
picker.addEventListener("click",event=>{
 const clicked=event.target.closest("[data-platform]");
 if(!clicked)return;
 const next=String(clicked.dataset.platform||"all");
 if(next===selected)return;
 selected=next;reset();
});
document.addEventListener("aryanzz:platform-change",()=>{
 const activePlatform=window.aryanzzSelectedPlatform?.();
 if(activePlatform&&activePlatform!==selected){selected=activePlatform;reset();}
});
reset();
})();