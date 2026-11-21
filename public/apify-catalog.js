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
// Public Apify Store permits browser reads. This is a read-only fallback
// when Cloudflare's outbound connection fails; never put an API token here.
async function readApifyDirect(params,signal){
 const query=new URLSearchParams(params);
 if(!query.get("pricingModel"))query.delete("pricingModel");
 query.set("responseFormat","full");
 const url="https://api.apify.com/v2/store?"+query.toString();
 const response=await fetch(url,{method:"GET",mode:"cors",credentials:"omit",cache:"no-store",
   signal:AbortSignal.any([signal,AbortSignal.timeout(12500)])});
 if(!response.ok)throw new Error("Apify langsung HTTP "+response.status);
 const payload=await response.json();
 const raw=payload?.data;
 if(!raw||!Array.isArray(raw.items))throw new Error("Format katalog publik Apify berubah.");
 const items=raw.items.slice(0,18).map(item=>{
  const author=String(item?.username||"").slice(0,80),name=String(item?.name||"").slice(0,80);
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(author)||!/^[A-Za-z0-9_-]{1,80}$/.test(name))return null;
  const n=value=>Number.isFinite(Number(value))?Number(value):null;
  return {id:String(item.id||"").slice(0,100),name,author,
   title:String(item.title||name).slice(0,120),
   description:String(item.readmeSummary||item.description||"").slice(0,360),
   verified:item.isVerified===true,url:"https://apify.com/"+author+"/"+name,
   users:n(item.stats?.totalUsers),rating:n(item.stats?.actorReviewRating),
   pricing:String(item.currentPricingInfo?.pricingModel||"Periksa harga di Apify").slice(0,45)
  };
 }).filter(Boolean);
 return {ok:true,items,count:items.length,total:Number(raw.total)||0,
   source:"Apify Store API (langsung)",searchMode:params.has("search")};
}
// Run both trusted read-only catalogue routes in parallel. A Cloudflare 502
// must not make mobile users wait 11 seconds before the direct CORS route.
async function readApifyProxy(params,signal){
  const res=await fetch("/api/apify/store?"+params.toString(),{
    signal:AbortSignal.any([signal,AbortSignal.timeout(12500)]),cache:"no-store"});
  const data=await res.json().catch(()=>({ok:false,error:"Proxy Cloudflare tidak mengirim JSON."}));
  if(!res.ok||data.ok!==true)throw new Error(String(data.error||"Proxy Cloudflare HTTP "+res.status).slice(0,180));
  if(!Array.isArray(data.items))throw new Error("Format data proxy tidak lengkap.");
  return data;
}
const resultCache=new Map();
async function load(){
  requestId++;const current=requestId;
  abort?.abort();abort=new AbortController();
  prev.disabled=true;next.disabled=true;status.textContent="Mencari Actor publik Apify…";
  const params=new URLSearchParams({limit:"18"});
  if(price.value)params.set("pricingModel",price.value);
  if(search)params.set("search",search);else params.set("offset",String(offset));
  const key=params.toString(),cached=resultCache.get(key);
  try{
    let data,route;
    if(cached?.expires>Date.now()){
      ({data,route}=cached);route+=" · cache";
    }else{
      const directCtl=new AbortController(),proxyCtl=new AbortController();
      const cancel=()=>{directCtl.abort();proxyCtl.abort()};
      abort.signal.addEventListener("abort",cancel,{once:true});
      try{
        const winner=await Promise.any([
          readApifyDirect(params,directCtl.signal).then(data=>({data,route:"Apify langsung"})),
          readApifyProxy(params,proxyCtl.signal).then(data=>({data,route:"Cloudflare"}))
        ]);
        ({data,route}=winner);
        if(route==="Apify langsung")proxyCtl.abort();else directCtl.abort();
        if(resultCache.size>48)resultCache.clear();
        resultCache.set(key,{data,route,expires:Date.now()+60000});
      }finally{
        abort.signal.removeEventListener("abort",cancel);
      }
    }
    if(current!==requestId||abort.signal.aborted)return;
    loaded=true;lastTotal=Number.isFinite(data.total)?data.total:0;lastCount=data.items.length;
    render(data.items);
    total.textContent=search
      ?data.count+" hasil relevan · Pencarian Apify hanya menyediakan satu halaman."
      :data.count?"Menampilkan "+(offset+1)+"–"+(offset+data.count)+" dari "+lastTotal.toLocaleString("id-ID")+" Actor publik."
      :"Belum ada Actor pada halaman ini.";
    status.textContent="Direktori aktif via "+route+". Actor dijalankan di Apify; beberapa memerlukan akun atau pembayaran.";
    prev.disabled=!!search||offset===0;
    next.disabled=!!search||lastCount<18||(lastTotal>0&&offset+lastCount>=lastTotal);
  }catch(error){
    if(current!==requestId||abort.signal.aborted)return;
    list.replaceChildren();
    const causes=error instanceof AggregateError&&Array.isArray(error.errors)
      ?error.errors.map(item=>String(item?.message||item).slice(0,125)).join(" · ")
      :String(error?.message||error);
    const note=mk("p","warning","Katalog gagal dibaca dari kedua koneksi: "+causes.slice(0,240));
    const retry=mk("button","tag","Coba lagi");retry.type="button";retry.addEventListener("click",load);
    const external=mk("a","tag","Cari langsung di Apify Store");
    external.href="https://apify.com/store"+(search?"?search="+encodeURIComponent(search):"");
    external.target="_blank";external.rel="noopener noreferrer";
    list.append(note,retry,external);
    status.textContent="Katalog belum tersedia di jaringan ini. Kamu tetap bisa membuka Apify Store resmi.";
  }
}
function update(){
  search=input.value.trim().slice(0,80);
  offset=0;load();
}
form.addEventListener("submit",e=>{e.preventDefault();clearTimeout(debounce);update()});
input.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(update,650)});
price.addEventListener("change",()=>{offset=0;load()});
prev.addEventListener("click",()=>{offset=Math.max(0,offset-18);load()});
next.addEventListener("click",()=>{if(!search&&lastCount===18){offset+=18;load()}});
const observer=new MutationObserver(()=>{
  if(root.classList.contains("active")&&!loaded)load();
});
observer.observe(root,{attributes:true,attributeFilter:["class"]});
})();