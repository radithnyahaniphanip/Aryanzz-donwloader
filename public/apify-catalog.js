(()=>{"use strict";
const root=document.getElementById("apifyCatalog"),form=root?.querySelector("#apifyForm");
if(!root||!form)return;
const $=id=>root.querySelector("#"+id);
const input=$("apifyQuery"),price=$("apifyPrice"),list=$("apifyResults"),status=$("apifyStatus"),prev=$("apifyPrev"),next=$("apifyNext"),total=$("apifyTotal");
let offset=0,search="",abort=null,requestId=0,loaded=false,lastTotal=0,lastCount=0,debounce=null;
const mk=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
function render(items){
  list.replaceChildren();
  if(!items.length){list.append(mk("p","muted","Belum ada hasil. Coba kata kunci lain atau kosongkan pencarian."));return;}
  const frag=document.createDocumentFragment();
  for(const actor of items){
    const card=mk("article","ary-apify-item");
    const head=mk("div","ary-apify-item-head");
    const heading=mk("h3","",actor.title||actor.name||"Actor");
    if(actor.verified)head.append(mk("span","ary-apify-verified","✓ Terverifikasi"));
    const summary=mk("p","muted",actor.description||"Kunjungi halaman Actor untuk melihat fungsi dan persyaratan.");
    const meta=mk("p","ary-apify-meta",[
      "@" +(actor.author||""),actor.users!==null?actor.users.toLocaleString("id-ID")+" pengguna":"",
      actor.pricing==="FREE"?"Gratis":actor.pricing?"Harga: "+actor.pricing:""
    ].filter(Boolean).join(" · "));
    const actions=mk("div","ary-apify-actions");
    const open=mk("a","primary","Lihat Actor & Jalankan di Apify");
    const url=new URL(actor.url);
    if(url.protocol!=="https:"||url.hostname!=="apify.com")continue;
    open.href=url.href;open.target="_blank";open.rel="noopener noreferrer";
    const copy=mk("button","tag","Salin tautan");copy.type="button";
    copy.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(url.href);copy.textContent="Tersalin ✓";}
      catch{copy.textContent="Buka tautan Actor di atas";}
    });
    actions.append(open,copy);
    card.append(head,heading,summary,meta,actions);frag.append(card);
  }
  list.append(frag);
}
async function load(){
  requestId++;const current=requestId;
  abort?.abort();abort=new AbortController();
  prev.disabled=true;next.disabled=true;status.textContent="Mengambil katalog Actor publik dari Apify…";
  const params=new URLSearchParams({limit:"18",pricingModel:price.value});
  if(search)params.set("search",search);else params.set("offset",String(offset));
  try{
    const res=await fetch("/api/apify/store?"+params.toString(),{
      signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]),cache:"no-store"});
    const data=await res.json().catch(()=>({ok:false,error:"Data katalog tidak dapat dibaca."}));
    if(!res.ok||data.ok!==true)throw new Error(data.error||"HTTP "+res.status);
    if(current!==requestId)return;
    loaded=true;lastTotal=Number.isFinite(data.total)?data.total:0;lastCount=data.items.length;
    render(data.items);
    total.textContent=search
      ?data.count+" hasil relevan · Apify membatasi pencarian ke satu halaman."
      :"Menampilkan "+(offset+1)+"–"+(offset+data.count)+" dari "+lastTotal.toLocaleString("id-ID")+" Actor publik.";
    status.textContent="Direktori siap. Actor dijalankan di platform Apify; sebagian membutuhkan akun atau pembayaran.";
    prev.disabled=!!search||offset===0;
    next.disabled=!!search||lastCount<18||(lastTotal>0&&offset+lastCount>=lastTotal);
  }catch(error){
    if(current!==requestId||abort.signal.aborted)return;
    list.replaceChildren();
    const note=mk("p","warning","Gagal memuat direktori: "+String(error.message||error).slice(0,210));
    const retry=mk("button","tag","Coba lagi");retry.type="button";retry.addEventListener("click",load);
    list.append(note,retry);
    status.textContent="Katalog belum tersedia, bukan berarti semua Actor hilang.";
  }
}
function update(){
  search=input.value.trim().slice(0,80);
  offset=0;load();
}
form.addEventListener("submit",e=>{e.preventDefault();clearTimeout(debounce);update()});
input.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(update,450)});
price.addEventListener("change",()=>{offset=0;load()});
prev.addEventListener("click",()=>{offset=Math.max(0,offset-18);load()});
next.addEventListener("click",()=>{if(!search&&lastCount===18){offset+=18;load()}});
const observer=new MutationObserver(()=>{
  if(root.classList.contains("active")&&!loaded)load();
});
observer.observe(root,{attributes:true,attributeFilter:["class"]});
})();