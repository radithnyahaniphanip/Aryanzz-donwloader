/* ARYANZZ Scrapr Hub — optional MIT-licensed Node provider integration.
   All user-facing results are rendered via textContent, never as provider HTML. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const root=$("scraprHub");if(!root)return;
  const group=$("scraprGroup"),method=$("scraprMethod"),input=$("scraprInput"),
    format=$("scraprFormat"),status=$("scraprStatus"),result=$("scraprResult"),
    submit=$("scraprSubmit"),form=$("scraprForm"),refresh=$("scraprRefresh"),
    methodHint=$("scraprMethodHint"),count=$("scraprMethodCount");
  let connected=false,methods=[],groups=[];
  const message=(text,ok=false)=>{
    status.textContent=text;status.dataset.state=ok?"ok":"warn";
  };
  const validUrl=raw=>{
    try{const u=new URL(raw);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}
    catch{return null}
  };
  const selectOption=(parent,value,label,disabled=false)=>{
    const option=document.createElement("option");option.value=value;option.textContent=label;
    option.disabled=disabled;parent.append(option);
  };
  const currentMethod=()=>methods.find(item=>item.method===method.value);
  const showMethod=()=>{
    const item=currentMethod(),isQuery=item?.inputType==="query";
    input.type=isQuery?"search":"url";
    input.placeholder=isQuery?"Masukkan judul anime atau komik…":"https://www.tiktok.com/@contoh/video/…";
    input.autocomplete=isQuery?"off":"url";
    methodHint.textContent=item?.enabled===false?(item.reason||"Metode dinonaktifkan untuk keamanan.")
      :isQuery?"Metode ini mencari berdasarkan judul; untuk platform media lain gunakan tautan publik."
      :"Tempel tautan publik yang sesuai dengan platform dan metode. Hasil tergantung respons penyedia.";
    format.parentElement.hidden=!["youtube.ytmp3","youtube.ytmp3gg"].includes(item?.method);
  };
  const rebuild=()=>{
    method.replaceChildren();const selected=group.value;
    const available=methods.filter(item=>!selected||item.group===selected);
    for(const item of available)selectOption(method,item.method,(item.label||item.method)+(item.enabled===false?" · dibatasi":""),item.enabled===false);
    const first=available.find(item=>item.enabled!==false);
    if(first)method.value=first.method;
    method.disabled=!connected||!first;
    submit.disabled=!connected||!first;
    count.textContent=connected?available.length+" metode tersedia di kategori ini":"Mesin Node.js belum tersambung";
    showMethod();
  };
  const load=async()=>{
    refresh.disabled=true;submit.disabled=true;
    message("Memeriksa mesin Scrapr Node.js…");
    try{
      const response=await fetch("/api/scrapr/catalog",{cache:"no-store",headers:{accept:"application/json"}});
      const data=await response.json();
      connected=!!data.connected&&response.ok;
      methods=Array.isArray(data.methods)?data.methods:[];
      groups=Array.isArray(data.groups)?data.groups:[];
      group.replaceChildren();
      selectOption(group,"","Semua platform ("+groups.length+" kategori)");
      for(const item of groups)selectOption(group,item.id,item.name);
      group.disabled=!connected;
      message(connected
        ?"Scrapr terhubung · "+methods.length+" metode dari paket Node.js. Tautan hasil tidak otomatis berarti file dapat diunduh."
        :(data.message||"Scrapr belum terhubung. Backend Node.js terpisah diperlukan; downloader ARYANZZ tetap dapat digunakan."),
        connected);
      rebuild();
    }catch{
      connected=false;methods=[];rebuild();
      message("Katalog Scrapr tidak dapat dimuat. Downloader ARYANZZ utama tetap tersedia.");
    }finally{refresh.disabled=false}
  };
  const element=(tag,className,text)=>{
    const node=document.createElement(tag);if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  const link=(href,title)=>{
    const safe=validUrl(href);if(!safe)return null;
    const a=element("a","ary-scrapr-link",title);a.href=safe;
    a.target="_blank";a.rel="noopener noreferrer";return a;
  };
  const show=(data)=>{
    result.replaceChildren();
    const heading=element("h3","",data.title||"Hasil Scrapr");
    result.append(heading);
    if(!data.ok){result.append(element("p","ary-scrapr-warning",data.error||data.message||"Provider belum mengembalikan media."));return}
    const reminder=element("small","ary-scrapr-disclaimer",
      "Tautan dari Scrapr belum tentu bisa diunduh. Gunakan hanya untuk konten yang kamu miliki atau boleh diakses.");
    result.append(reminder);
    const all=[];
    for(const item of Array.isArray(data.downloads)?data.downloads:[]){
      if(item.url)all.push({url:item.url,label:(item.type||"Media").toUpperCase()+" · "+(item.quality||"Sumber")});
    }
    if(data.url)all.push({url:data.url,label:"Buka alamat hasil"});
    for(const item of Array.isArray(data.items)?data.items:[]){
      if(item.url)all.push({url:item.url,label:item.title||"Item"});
    }
    for(const item of Array.isArray(data.list)?data.list:[]){
      if(item.url)all.push({url:item.url,label:item.title||"Hasil"});
    }
    if(!all.length)result.append(element("p","ary-scrapr-warning","Provider menjawab tetapi tidak mengirim tautan publik yang dapat ditampilkan."));
    const seen=new Set();
    for(const item of all.slice(0,80)){
      if(seen.has(item.url))continue;
      seen.add(item.url);
      const a=link(item.url,item.label);
      if(a)result.append(a);
    }
  };
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!connected||!currentMethod()||currentMethod().enabled===false)return;
    const value=input.value.trim();
    if(!value){message("Masukkan judul atau tautan terlebih dahulu.");return}
    if(currentMethod().inputType!=="query"&&!validUrl(value)){message("Tautan harus berupa HTTP/HTTPS yang valid.");return}
    submit.disabled=true;
    result.replaceChildren(element("p","ary-scrapr-status","Memeriksa metode "+method.value+"…"));
    message("Menghubungi penyedia Scrapr. Satu metode bisa gagal meskipun postingannya publik.");
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),40000);
    try{
      const response=await fetch("/api/scrapr/resolve",{
        method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({method:method.value,input:value,format:format.value}),
        signal:ctl.signal,cache:"no-store"
      });
      const data=await response.json().catch(()=>({ok:false,error:"Respons provider tidak valid."}));
      show(data);
      message(response.ok&&data.ok?"Permintaan selesai. Periksa tautan dari provider di bawah.":data.error||data.message||"Provider tidak memberikan media.",response.ok&&data.ok);
    }catch(error){
      const reason=error.name==="AbortError"?"Batas 40 detik terlampaui. Provider belum merespons.":"Koneksi ke Scrapr gagal: "+String(error.message||error);
      message(reason);result.replaceChildren(element("p","ary-scrapr-warning",reason));
    }finally{clearTimeout(timer);submit.disabled=!connected}
  });
  refresh.addEventListener("click",load);
  group.addEventListener("change",rebuild);
  method.addEventListener("change",showMethod);
  load();
})();
