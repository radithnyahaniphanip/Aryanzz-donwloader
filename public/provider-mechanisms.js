(()=>{"use strict";
const picker=document.getElementById("platformPicker"),summary=document.getElementById("providerSummary"),
 btn=document.getElementById("providerExplore"),box=document.getElementById("providerMethods");
if(!picker||!summary||!btn||!box)return;
let selected="all",active=false,controller=null,requestId=0;
const aliases={tiktoklite:"tiktok",facebooklite:"facebook",instagramlite:"instagram",twitter:"x"};
const el=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
function reset(){
 requestId++;controller?.abort();controller=null;box.replaceChildren();
 const id=aliases[selected]||selected;
 summary.textContent=id==="all"?"Lihat katalog Actor publik Apify. Actor tidak dijalankan otomatis dan mungkin memerlukan akun serta biaya.":
  "Platform "+id+": jalur native ARYANZZ dan katalog Actor publik Apify yang relevan.";
 if(active)void load();
}
async function load(){
 if(!active)return;
 const current=++requestId;controller?.abort();controller=new AbortController();
 const signal=controller.signal,id=aliases[selected]||selected;
 box.hidden=false;box.replaceChildren(el("p","muted","Memeriksa katalog Actor publik…"));
 try{
  const query=id==="all"?"video downloader":id+" downloader";
  const params=new URLSearchParams({search:query,limit:"8"});
  const response=await fetch("/api/apify/store?"+params,{cache:"no-store",
   signal:AbortSignal.any([signal,AbortSignal.timeout(13000)])});
  const data=await response.json().catch(()=>({ok:false,error:"Katalog tidak merespons."}));
  if(current!==requestId||signal.aborted)return;
  box.replaceChildren(el("b","","Apify · Actor terkait"));
  const actorArea=el("div","ary-provider-actor-list");box.append(actorArea);
  if(!response.ok||data.ok!==true||!Array.isArray(data.items)){
   actorArea.append(el("p","muted","Katalog Actor tidak tersedia. Jalur native ARYANZZ tetap dapat digunakan."));
   const direct=el("a","tag","Jelajahi Apify Store");direct.href="https://apify.com/store?search="+encodeURIComponent(query);
   direct.rel="noopener noreferrer";direct.target="_blank";actorArea.append(direct);
  }else{
   for(const item of data.items){
    const url=String(item.url||"");
    if(!/^https:\/\/apify\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(url))continue;
    const link=el("a","tag",item.title||item.name||"Actor publik");link.href=url;link.rel="noopener noreferrer";link.target="_blank";actorArea.append(link);
   }
   if(!actorArea.children.length)actorArea.append(el("p","muted","Belum ada Actor relevan dari pencarian ini."));
  }
  box.append(el("p","muted","Actor hanya ditampilkan sebagai referensi; tidak dieksekusi otomatis. Periksa izin dan biaya sebelum menggunakan."));
 }catch(error){
  if(current!==requestId||signal.aborted)return;
  box.replaceChildren(el("p","warning","Pemeriksaan katalog belum berhasil: "+String(error.message||error).slice(0,140)));
 }finally{if(current===requestId){btn.disabled=false;btn.textContent="Sembunyikan metode";}}
}
btn.addEventListener("click",()=>{active=!active;if(!active){controller?.abort();box.hidden=true;box.replaceChildren();btn.textContent="Lihat metode penyedia";return;}btn.textContent="Memeriksa…";btn.disabled=true;void load();});
picker.addEventListener("click",event=>{const clicked=event.target.closest("[data-platform]");if(!clicked)return;const next=String(clicked.dataset.platform||"all");if(next===selected)return;selected=next;reset();});
document.addEventListener("aryanzz:platform-change",()=>{const p=window.aryanzzSelectedPlatform?.();if(p&&p!==selected){selected=p;reset();}});
reset();
})();