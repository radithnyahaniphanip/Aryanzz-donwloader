import {inspectMedia,receiveFile,publicLink,pastedLinks,verifyResolution,createTransferMeter} from "./next-core.js?v=byte-progress-1";
import {findTitles,getTitlePlatforms} from "./next-discovery.js";
import {findPlaylists,listPlaylist} from "./next-playlist.js";
const $=id=>document.getElementById(id);
const [matches,files,notice,submit,query,kind]=["matches","files","notice","submit","query","kind"].map($);
let tab="link", current=null, playlist=null;
const platform=$("platform"), platformHelp=$("platformHelp"), filters=$("searchFilters"), kindLabel=$("kindLabel");
const remembered={playlist:"all",video:"all",audio:"all",image:"all"};
let titles=[],titlesLoading=null,titlesFailed=false;
const collections=[{id:"youtube",name:"YouTube"},{id:"spotify",name:"Spotify"}];
function selectedName(value){return [...titles,...collections].find(x=>x.id===value)?.name||value;}
function refreshFilters(){
 filters.hidden=platformHelp.hidden=tab==="link";kindLabel.hidden=tab!=="title";
 if(tab==="link")return;
 const key=tab==="playlist"?"playlist":kind.value;
 const providers=tab==="playlist"?collections:titles.filter(x=>x.modes?.includes(kind.value));
 const option=(id,label)=>{const el=node("option",label);el.value=id;return el;};
 platform.replaceChildren(option("all",tab==="playlist"?"Semua sumber playlist":"Semua platform yang didukung"),
  ...providers.map(x=>option(x.id,x.name)));
 platform.value=providers.some(x=>x.id===remembered[key])?remembered[key]:"all";
 platformHelp.textContent=tab==="playlist"
  ?platform.value==="spotify"?"Cari playlist Spotify perlu akses katalog. Tautan playlist tetap bisa dicoba.":"Pencarian playlist YouTube dan Spotify. Tautan langsung diperiksa sesuai platformnya."
  :titlesFailed?"Daftar platform belum termuat. Mode Semua masih bisa dicoba."
  :titlesLoading?"Memuat daftar sumber…":"Hasil dari katalog publik, bukan jaminan file bisa diunduh.";
}
function fetchPlatforms(){
 if(titles.length||titlesLoading)return;
 titlesFailed=false;
 titlesLoading=getTitlePlatforms().then(rows=>{titles=rows;titlesFailed=!rows.length;},()=>{titlesFailed=true;})
 .finally(()=>{titlesLoading=null;if(tab==="title")refreshFilters();});
}
function resetResults(){
 current?.abort();current=null;submit.disabled=false;transfers.hidden=true;
 matches.replaceChildren();files.replaceChildren();announce("");
}
const transfers=document.querySelector(".transfer"),bar=transfers.querySelector("progress");
const labels={link:["Tautan publik atau file langsung","https://…","Periksa"],title:["Judul video, audio, atau foto","Contoh: Sintel official trailer","Cari"],playlist:["Nama atau tautan playlist","Contoh: Blender Open Movies","Cari playlist"]};
function node(tag,text=""){const n=document.createElement(tag);n.textContent=text;return n;}
function button(text,handler){const b=node("button",text);b.type="button";b.onclick=handler;return b;}
function announce(text){notice.textContent=text;}
function start(status){
 current?.abort();const op=new AbortController();current=op;submit.disabled=true;
 transfers.hidden=false;bar.removeAttribute("value");announce(status);
 return op;
}
function finish(op){
 if(current!==op)return;
 current=null;submit.disabled=false;transfers.hidden=true;
}
function safeFilename(title,ext){return (String(title).replace(/[\u0000-\u001f\\/:*?"<>|]+/g,"_").replace(/\.[a-z0-9]{2,6}$/i,"").trim().slice(0,90)||"aryanzz")+"."+ext;}
function entry(parent,title,secondary,action){
 const row=node("article");row.className="entry";const p=node("p");
 p.append(node("strong",title));if(secondary)p.append(node("small",secondary));
 row.append(p,action);parent.append(row);return row;
}
function endError(op,error){
 if(current===op)announce(op.signal.aborted?"Dibatalkan. Tidak ada file yang disimpan.":error?.name==="TimeoutError"?"Sumber terlalu lama merespons. Coba lagi.":error?.message||"Sumber belum bisa diproses.");
}
async function download(choice,title,bitrate=0){
 const op=start("Menunggu sumber · 0,00 MB/s");
 const sample=createTransferMeter(),number=new Intl.NumberFormat("id-ID",{minimumFractionDigits:2,maximumFractionDigits:2});
 const mb=n=>number.format(n/1e6);
 let encoding="";
 bar.setAttribute("aria-label","Data diterima");
 bar.max=1;bar.value=0;
 try{
  let blob=await receiveFile(choice,{signal:op.signal,onProgress:(n,total)=>{
    if(current!==op)return;
    const m=sample(n,total);
    if(!m.paint)return;
    bar.max=total;bar.value=n;
    announce("Transfer "+choice.ext.toUpperCase()+" · "+m.percent+"% · "+mb(n)+" / "+mb(total)+" MB · "+mb(m.rate)+" MB/s");
  },onVerify:()=>{
    if(current!==op)return;
    bar.removeAttribute("value");bar.setAttribute("aria-label","Memeriksa file utuh");
    announce("File diterima · memeriksa isi dan ukuran…");
  }});
  if(current!==op||op.signal.aborted)return;
  if(bitrate){
   bar.removeAttribute("value");
   const {convertNextMp3}=await import("./next-mp3.js");
   blob=await convertNextMp3(blob,choice,bitrate,{signal:op.signal,
    onPhase:text=>{
     if(current!==op)return;
     encoding=text.startsWith("Mengonversi")?"Konversi MP3 "+bitrate+" kbps":"";
     bar.setAttribute("aria-label",encoding||text);
     if(encoding){bar.max=1;bar.value=0;announce(encoding+" · 0%");}
     else{bar.removeAttribute("value");announce(text);}
    },
    onProgress:value=>{
     if(current===op&&encoding){bar.max=1;bar.value=value;announce(encoding+" · "+Math.floor(value*100)+"%");}
    }});
  }else await verifyResolution(blob,choice,op.signal);
  if(current!==op||op.signal.aborted)return;
  const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=safeFilename(bitrate?title+" "+bitrate+" kbps":title,bitrate?"mp3":choice.ext);
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  bar.value=bar.max;announce((bitrate?"MP3 "+bitrate+" kbps":choice.ext.toUpperCase()+(choice.height?" "+choice.height+"p":""))+" · "+mb(blob.size)+" MB · Diserahkan ke unduhan Chrome.");
 }catch(error){endError(op,error);}finally{finish(op);}
}
async function inspect(item,requested="all"){
 const op=start("Memeriksa sumber dan file…");files.replaceChildren();
 let embedded=false;
 function showTikTok(href){
  if(embedded||!href||current!==op||op.signal.aborted)return;
  const u=new URL(href);
  if(u.origin!=="https://www.tiktok.com"||!/^\/player\/v1\/\d{8,24}$/.test(u.pathname)||u.username||u.password)return;
  u.search="";u.hash="";u.searchParams.set("controls","1");u.searchParams.set("autoplay","0");
  const iframe=node("iframe");iframe.className="official-frame";iframe.title="Pemutar resmi TikTok";
  iframe.loading="lazy";iframe.referrerPolicy="no-referrer";iframe.allow="fullscreen";
  iframe.src=u.href;files.prepend(iframe);embedded=true;
 }
 try{
  const result=await inspectMedia(item,{signal:op.signal,kind:requested,onPreview:showTikTok});
  if(current!==op||op.signal.aborted)return;
  announce(result.note||"File bisa diperiksa. Pilih yang ingin disimpan.");
  showTikTok(result.embed);
  files.prepend(node("h2",result.title));
  if(result.mediaLabel){
   const badge=node("p",result.mediaLabel);badge.className="media-kind";files.append(badge);
  }
  for(const option of result.options){
   entry(files,option.label,option.bytes?(option.bytes/1048576).toFixed(1)+" MB":"",button("Simpan",()=>download(option,result.title)));
   if(option.openAudioId){
    const panel=node("div");panel.className="entry";
    const label=node("label","Bitrate MP3");label.htmlFor="next-mp3-rate";
    const rate=node("select");rate.id="next-mp3-rate";
    for(const preset of [128,192,256,320]){const item=node("option",preset+" kbps");item.value=String(preset);rate.append(item);}
    rate.value="192";
    panel.append(label,rate,button("Unduh MP3",()=>download(option,result.title,Number(rate.value))));
    const disclosure=node("small","Konversi dari audio asli, bukan peningkatan kualitas rekaman. ");
    const encoder=node("a","Lisensi encoder");encoder.href="./next-lame-license.txt";encoder.target="_blank";encoder.rel="noopener";disclosure.append(encoder);
    files.append(panel,disclosure);
   }
  }
  if(result.attribution)files.append(node("p",result.attribution));
  if((!result.options.length||result.attribution)&&publicLink(result.source)){const a=node("a",result.attribution?"Sumber dan atribusi ↗":"Buka postingan asli ↗");a.href=result.source;a.target="_blank";a.rel="noopener noreferrer";files.append(a);}
 }catch(error){endError(op,error);}finally{finish(op);}
}
async function viewPlaylist(url,append=false){
 const op=start("Memuat daftar playlist…");
 try{
  const token=append?playlist?.token:"";
  const data=await listPlaylist(url,op.signal,token);
  if(current!==op||op.signal.aborted)return;
  if(!append){matches.replaceChildren();playlist={url,token:"",seen:new Set()};}
  playlist.token=data.nextPageToken===token?"":data.nextPageToken;
  matches.querySelector("[data-more]")?.remove();
  for(const item of data.items){
   if(playlist.seen.has(item.url))continue;
   playlist.seen.add(item.url);
   entry(matches,item.title,"Belum diperiksa",button("Periksa",()=>inspect(item)));
  }
  if(playlist.token){const more=button("Halaman berikutnya",()=>viewPlaylist(url,true));more.dataset.more="true";matches.append(more);}
  announce(playlist.seen.size+" item terbaca. Pilih satu untuk memeriksa file.");
 }catch(error){endError(op,error);}finally{finish(op);}
}
for(const control of document.querySelectorAll("[data-tab]"))control.onclick=()=>{
 current?.abort();current=null;submit.disabled=false;transfers.hidden=true;tab=control.dataset.tab;
 for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-pressed",String(b===control));
 const [label,placeholder,action]=labels[tab];$("inputLabel").textContent=label;query.placeholder=placeholder;submit.textContent=action;if(tab==="title")fetchPlatforms();refreshFilters();
 matches.replaceChildren();files.replaceChildren();announce("");query.value="";
};
platform.onchange=()=>{remembered[tab==="playlist"?"playlist":kind.value]=platform.value;resetResults();refreshFilters();};
kind.onchange=()=>{resetResults();refreshFilters();};
$("abort").onclick=()=>{current?.abort();if(current){announce("Dibatalkan. Tidak ada file yang disimpan.");finish(current);}};
function showLinkQueue(links){
  current?.abort();current=null;submit.disabled=false;transfers.hidden=true;matches.replaceChildren();files.replaceChildren();
  links.forEach((url,index)=>entry(matches,"Tautan "+(index+1),new URL(url).hostname,button("Periksa",()=>inspect(url))));
  announce(links.length+" tautan dikenali. Pilih tautan yang mau diperiksa.");
}
query.addEventListener("paste",event=>{
  if(tab!=="link")return;
  const clean=pastedLinks(event.clipboardData?.getData("text"));
  if(!clean.length)return;
  event.preventDefault();query.value=clean[0];
  if(clean.length>1)showLinkQueue(clean);
});
$("search").onsubmit=async event=>{
 event.preventDefault();const q=query.value.trim(),requested=kind.value;if(!q)return;
 matches.replaceChildren();files.replaceChildren();playlist=null;
 if(tab==="link"){const links=pastedLinks(q);return links.length>1?showLinkQueue(links):inspect(links[0]||q);}
 if(tab==="playlist"&&publicLink(q))return viewPlaylist(q);
 if(tab==="title"&&publicLink(q))return inspect(q,requested);
 const source=platform.value||"all",searchTab=tab;
 const op=start("Mencari "+(searchTab==="playlist"?"playlist":"judul")+(source==="all"?"":" di "+selectedName(source))+"…");
 try{
  const items=searchTab==="playlist"?await findPlaylists(q,op.signal,source):await findTitles(q,requested,op.signal,source);
  if(current!==op||op.signal.aborted)return;
  if(Array.isArray(items.warnings))for(const warning of items.warnings.slice(0,4)){
   const hint=node("p",warning);hint.className="search-warning";hint.setAttribute("role","status");matches.append(hint);
  }
  for(const item of items)entry(matches,item.title,item.license||item.media?.license||(item.platform==="original"?"Sumber asli":selectedName(item.platform))||"",button(searchTab==="playlist"?"Buka":"Periksa",()=>searchTab==="playlist"?viewPlaylist(item.url):inspect(item,requested)));
  announce(items.length?items.length+" hasil. Pilih satu untuk lanjut.":items.warnings?.length?"Belum ada hasil yang bisa ditampilkan. Lihat status sumber di bawah.":"Belum menemukan hasil dari sumber yang merespons.");
 }catch(error){endError(op,error);}finally{finish(op);}
};
