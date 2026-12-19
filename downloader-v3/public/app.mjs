const $=id=>document.getElementById(id);
const result=$("result"),status=$("status");
const max=48*1024*1024;
const modes={link:["Periksa tautan","Gunakan tautan file yang kamu miliki atau boleh diunduh."],search:["Cari judul","Pencarian mencakup katalog berkas terbuka, bukan indeks semua platform."],playlist:["Buat playlist","Simpan hingga 12 tautan dalam daftar ini. Pilih tiap tautan untuk diperiksa."]};
const mimeByExt={mp4:"video/mp4",webm:"video/webm",mp3:"audio/mpeg",flac:"audio/flac",wav:"audio/wav",m4a:"audio/mp4",ogg:"audio/ogg"};
const platforms=[["TikTok","tiktok.com"],["YouTube","youtube.com","youtu.be","youtube-nocookie.com"],["Instagram","instagram.com"],["Facebook","facebook.com","fb.watch"],["Spotify","spotify.com","spotify.link"],["X","x.com","twitter.com"],["SoundCloud","soundcloud.com"],["Threads","threads.net","threads.com"],["Dailymotion","dailymotion.com","dai.ly"],["SnackVideo","snackvideo.com","kwai.com"]];
let session=0,controller=null,blobUrl="",encodedUrl="",encoder=null,catalogPromise;
const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
function say(text,warning=false){status.textContent=text;status.classList.toggle("warn",warning)}
function reset(){
 ++session;controller?.abort();controller=null;
 for(const media of result.querySelectorAll("video,audio")){media.pause();media.removeAttribute("src");media.load();}
 result.replaceChildren();if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl="";
 if(encodedUrl)URL.revokeObjectURL(encodedUrl);encodedUrl="";encoder?.terminate();encoder=null;say("");
 return session;
}
function selectMode(mode){
 reset();
 for(const [id] of Object.entries(modes))$(id).hidden=id!==mode;
 for(const b of document.querySelectorAll("[data-mode]"))b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
 $("mode-title").textContent=modes[mode][0];$("mode-help").textContent=modes[mode][1];
}
const chosen=()=>document.querySelector('[data-mode][aria-pressed="true"]').dataset.mode;
for(const b of document.querySelectorAll("[data-mode]"))b.addEventListener("click",()=>selectMode(b.dataset.mode));
const button=(title,action)=>{const b=node("button",title);b.type="button";b.addEventListener("click",action);return b;};
const fmt=n=>n>=1048576?(n/1048576).toFixed(n>=10485760?0:1)+" MiB":Math.round(n/1024)+" KiB";
function validUrl(text){
 const u=new URL(text.trim());
 const h=u.hostname.toLowerCase().replace(/\.$/,"");
 if(u.protocol!=="https:"||u.username||u.password||u.port||!h.includes(".")||
   /^\d+(?:\.\d+)+$|^(?:localhost|\[)/.test(h)||/\.(?:local|internal|localhost|lan|home|test)$/.test(h))throw Error("Gunakan tautan HTTPS dari host publik.");
 u.hash="";return u;
}
function isSocial(u){return platforms.find(([, ...domains])=>domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d)))?.[0];}
function extOf(name){return String(name).split(".").at(-1).toLowerCase();}
function safeName(name,ext){let n;try{n=decodeURIComponent(name)}catch{n=name}return String(n||"aryanzz."+ext).replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").slice(0,96)||"aryanzz."+ext;}
function matches(b,ext){
 const a=(p,n)=>String.fromCharCode(...b.subarray(p,p+n));
 if(ext==="mp4"||ext==="m4a")return a(4,4)==="ftyp";
 if(ext==="webm")return b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163;
 if(ext==="mp3")return a(0,3)==="ID3"||b[0]===255&&(b[1]&224)===224;
 if(ext==="flac")return a(0,4)==="fLaC";
 if(ext==="wav")return a(0,4)==="RIFF"&&a(8,4)==="WAVE";
 return ext==="ogg"&&a(0,4)==="OggS";
}
function safeApi(id,view=false){return "/api/v3/file?"+new URLSearchParams(view?{id,view:"1"}:{id});}
function nativeMedia(mime,src){
 const player=node(mime.startsWith("audio/")?"audio":"video");
 player.controls=true;player.playsInline=true;player.preload="metadata";player.src=src;
 return player;
}
function mountFile(box,{title,name,mime,player,download,credit,license,file=null,convert=true}){
 box.replaceChildren(node("h3",title));
 if(credit){const details=node("p",credit+" · ");const a=node("a","Sumber dan lisensi");a.href=license;a.rel="noopener";details.append(a);box.append(details);}
 const media=nativeMedia(mime,player), save=node("a","Unduh file asli"),note=node("p");
 save.className="save";save.href=download;save.download=name;
 media.addEventListener("error",()=>{note.textContent="Browser tidak bisa memutar format ini. File asli tetap tersedia untuk disimpan.";note.className="warn"});
 save.addEventListener("click",()=>say("Permintaan simpan diserahkan ke pengelola unduhan browser."));
 box.append(media,save,note);
 if(convert&&typeof OfflineAudioContext==="function")attachConverter(box,player,name,file,media);
}
function attachConverter(box,src,name,file,media){
 const wrap=node("details"),summary=node("summary","Buat MP3"),rate=node("select"),output=node("div");
 rate.setAttribute("aria-label","Bitrate MP3");
 for(const b of [128,192,256,320]){const opt=node("option",b+" kbps");opt.value=b;rate.append(opt);}
 rate.value="192";
 let ticket=0,current=null,localUrl="";
 const start=button("Proses MP3",async()=>{
  const job=++ticket,task=session,bitrate=Number(rate.value);
  if(localUrl){URL.revokeObjectURL(localUrl);localUrl="";}
  start.disabled=true;
  const label=node("p","Membaca trek audio…"),bar=node("progress"),stop=button("Batalkan MP3",()=>{
   ++ticket;current?.terminate();if(encoder===current)encoder=null;current=null;
   start.disabled=false;output.replaceChildren(node("p","Konversi dibatalkan."));
  });
  bar.max=1;bar.value=0;output.replaceChildren(label,bar,stop);
  const active=()=>job===ticket&&task===session&&box.isConnected;
  try{
   if(file&&file.size>max)throw Error("File melebihi batas konversi 48 MiB.");
   if(media.readyState<1&&!media.error)await new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);media.removeEventListener("loadedmetadata",finish);media.removeEventListener("error",finish);resolve();};
    const timer=setTimeout(finish,5000);
    media.addEventListener("loadedmetadata",finish);
    media.addEventListener("error",finish);
   });
   if(!active())return;
   if(!Number.isFinite(media.duration)||media.duration<=0)throw Error("Durasi belum bisa dipastikan. Pilih file audio atau video yang dapat diputar.");
   if(media.duration>600)throw Error("Konversi lokal dibatasi sampai 10 menit.");
   const bytes=await (async()=>{if(file)return file.arrayBuffer();
    const r=await fetch(src,{signal:AbortSignal.timeout(24000)});
    if(!r.ok)throw Error("Trek audio belum dapat diambil.");
    return r.arrayBuffer();
   })();
   if(bytes.byteLength>max)throw Error("File melebihi batas konversi 48 MiB.");
   if(!active())return;
   const context=new OfflineAudioContext(2,1,44100);
   const decoded=await context.decodeAudioData(bytes).catch(()=>{throw Error("Browser tidak menemukan trek audio yang bisa dibaca dari file ini.");});
   if(!active())return;
   if(decoded.duration>600)throw Error("Konversi lokal dibatasi sampai 10 menit.");
   const left=new Float32Array(decoded.getChannelData(0)),right=new Float32Array(decoded.getChannelData(decoded.numberOfChannels>1?1:0));
   if(encoder&&encoder!==current)throw Error("Satu konversi MP3 sedang aktif.");
   const w=new Worker("./encode.mjs",{type:"module"});current=w;encoder=w;label.textContent="Mengubah audio ke MP3 "+bitrate+" kbps…";
   const end=()=>{w.terminate();if(encoder===w)encoder=null;if(current===w)current=null;if(active())start.disabled=false;};
   w.onmessage=({data})=>{
    if(!active()){end();return;}
    if(data.progress!==undefined){bar.value=data.progress;return;}
    end();
    if(data.error){output.replaceChildren(node("p",data.error));return;}
    if(encodedUrl)URL.revokeObjectURL(encodedUrl);
    localUrl=URL.createObjectURL(data.blob);encodedUrl=localUrl;
    const save=node("a","Unduh MP3 "+bitrate+" kbps");save.className="save";
    save.href=localUrl;save.download=name.replace(/\.[^.]+$/,"")+"-"+bitrate+".mp3";
    output.replaceChildren(nativeMedia("audio/mpeg",localUrl),save);
   };
   w.onerror=()=>{end();if(active())output.replaceChildren(node("p","Mesin MP3 lokal tidak dapat dimuat."));};
   w.postMessage({left,right,rate:44100,bitrate},[left.buffer,right.buffer]);
  }catch(e){if(active()){start.disabled=false;output.replaceChildren(node("p",e.message));}}
 });
 wrap.append(summary,rate,start,output);box.append(wrap);
}
async function loadCatalog(){
 if(!catalogPromise)catalogPromise=fetch("/api/v3/catalog",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("Katalog belum tersedia.");return r.json()}).catch(e=>{catalogPromise=null;throw e});
 return catalogPromise;
}
function mountCatalog(s,initial,task){
 const box=node("article");box.append(node("h3",s.title));
 const chooser=node("select");chooser.setAttribute("aria-label","Format asli "+s.title);
 for(const f of s.formats){const opt=node("option",f.label+" · "+fmt(f.bytes));opt.value=f.id;chooser.append(opt);}
 if(initial)chooser.value=initial.id;
 const slot=node("div");let turn=0,prep;
 const run=button("Periksa file",()=>choose());
 const choose=async()=>{
  const step=++turn,format=s.formats.find(f=>f.id===chooser.value);prep?.abort();prep=new AbortController();
   encoder?.terminate();encoder=null;if(encodedUrl)URL.revokeObjectURL(encodedUrl);encodedUrl="";
  slot.querySelector("video,audio")?.pause();
  slot.replaceChildren(node("p","Memeriksa file asli…"));
  try{
   const r=await fetch(safeApi(format.id),{method:"HEAD",cache:"no-store",signal:AbortSignal.any([prep.signal,AbortSignal.timeout(26000)])});
   if(!r.ok||Number(r.headers.get("content-length"))!==format.bytes)throw Error("Sumber belum mengirim file asli yang cocok. Coba lagi.");
   if(step!==turn||session!==task)return;
   const name=new URL(format.url).pathname.split("/").at(-1);
   mountFile(slot,{title:format.label,name,mime:mimeByExt[extOf(name)],player:safeApi(format.id,true),download:safeApi(format.id),credit:s.credit,license:s.license,convert:s.id!=="earthrise"});
  }catch(e){
   if(step!==turn||session!==task)return;
   slot.replaceChildren(node("p",e.message),button("Periksa lagi",choose));
  }
 };
 chooser.addEventListener("change",choose);
 box.append(chooser,run,slot);result.append(box);
 if(initial)choose();
}
function fileBox(blob,name,mime){
 if(blobUrl)URL.revokeObjectURL(blobUrl);
 blobUrl=URL.createObjectURL(blob);
 const box=node("article");result.replaceChildren(box);
 mountFile(box,{title:name,name,mime,player:blobUrl,download:blobUrl,file:blob});
 say("File asli sudah siap diputar atau disimpan.");
}
async function readDirect(u,task){
 const leaf=u.pathname.split("/").at(-1),ext=extOf(leaf),mime=mimeByExt[ext];
 if(!mime)throw Error("Ini bukan tautan file MP4, WebM, MP3, FLAC, WAV, M4A, atau OGG.");
 controller=new AbortController();
 const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(65000)]);
 const r=await fetch(u.href,{signal,mode:"cors",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:"no-store"});
 if(!r.ok||!r.body)throw Error("Sumber tidak memberikan file (HTTP "+r.status+").");
 const type=String(r.headers.get("content-type")||"").split(";")[0];
 if(/^(text\/|application\/(?:json|xhtml|xml))/.test(type))throw Error("Sumber mengirim halaman, bukan file media.");
 const total=Number(r.headers.get("content-length"))||0;
 if(total>max){await r.body.cancel();throw Error("File dari host luar melebihi batas sesi 48 MiB.");}
 const wrapper=node("article"),label=node("p","Mengambil file asli…"),bar=node("progress");
 if(total){bar.max=total;bar.value=0;}
 wrapper.append(label,bar,button("Batalkan",()=>{reset();say("Pemeriksaan dibatalkan.")}));result.append(wrapper);
 const parts=[],reader=r.body.getReader();let count=0;
 try{
  for(;;){const v=await reader.read();if(v.done)break;count+=v.value.length;
   if(count>max||(total&&count>total))throw Error("Data melebihi ukuran yang diizinkan.");
   parts.push(v.value);if(total)bar.value=count;
   label.textContent="Menerima "+fmt(count)+(total?" / "+fmt(total):"");
  }
  if(total&&count!==total)throw Error("Transfer terputus. File tidak disimpan.");
  const data=new Blob(parts,{type:mime});
  if(data.size<8||!matches(new Uint8Array(await data.slice(0,32).arrayBuffer()),ext))throw Error("Isi file tidak cocok dengan formatnya.");
  if(task===session)fileBox(data,safeName(leaf,ext),mime);
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
async function inspect(raw){
 const task=reset();
 try{
  const u=validUrl(raw),social=isSocial(u);
  if(social){
   const box=node("article");box.append(node("h3",social+" terdeteksi"),node("p","Ini tautan postingan, bukan file yang dapat diambil oleh V3."),node("p","Gunakan file milikmu, tautan unduh dari kreator, atau cari judul yang tersedia di katalog Aryanzz."));
   result.append(box);say("Tidak ada file yang disiapkan.",true);return;
  }
  say("Memeriksa file…");
  const known=await loadCatalog().catch(()=>[]);
  if(task!==session)return;
  for(const item of known){const f=item.formats.find(v=>v.url===u.href);if(f){say("");mountCatalog(item,f,task);return;}}
  await readDirect(u,task);
 }catch(e){
  if(task!==session)return;result.replaceChildren();
  say(e instanceof TypeError?"Host sumber tidak mengizinkan akses file melalui browser, atau koneksinya gagal. Buka file asli dari perangkat.":e.message,true);
 }
}
$("link").addEventListener("submit",e=>{e.preventDefault();inspect($("url").value)});
$("url").addEventListener("input",reset);
async function showCatalog(query){
 const task=reset();say("Membuka katalog…");
 try{
  const rows=await loadCatalog();if(task!==session)return;
  const term=query.toLowerCase().trim(),hits=rows.filter(s=>(s.title+" "+s.credit+" "+s.group).toLowerCase().includes(term));
  say(hits.length?hits.length+" hasil dari katalog terbuka.":"Judul belum ada di katalog ini.");
  for(const s of hits)mountCatalog(s,null,task);
 }catch(e){if(task===session)say(e.message,true);}
}
$("search").addEventListener("submit",e=>{e.preventDefault();showCatalog($("query").value)});
$("catalog").addEventListener("click",()=>showCatalog(""));
$("playlist").addEventListener("submit",e=>{
 e.preventDefault();reset();
 const values=[...new Set($("urls").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
 if(values.length>12){say("Maksimal 12 tautan per daftar.",true);return;}
 const box=node("article"),list=node("ol");
 for(const v of values)try{
  const u=validUrl(v),li=node("li"),name=safeName(u.pathname.split("/").at(-1),extOf(u.pathname));
  li.append(button((isSocial(u)||u.hostname)+" · "+name,()=>{selectMode("link");$("url").value=u.href;inspect(u.href)}));list.append(li);
 }catch{}
 if(!list.childElementCount){say("Belum ada tautan HTTPS yang valid.",true);return;}
 box.append(node("h3","Daftar pemeriksaan"),list);result.append(box);
 say(list.childElementCount+" tautan valid"+(values.length!==list.childElementCount?" · "+(values.length-list.childElementCount)+" diabaikan":"")+".");
});
$("local").addEventListener("change",async e=>{
 const file=e.target.files?.[0];e.target.value="";if(!file)return;
 const task=reset(),ext=extOf(file.name),mime=mimeByExt[ext];
 if(!mime||!matches(new Uint8Array(await file.slice(0,32).arrayBuffer()),ext)){if(task===session)say("Isi file tidak cocok dengan format video atau audio yang didukung.",true);return;}
 if(task===session)fileBox(file,safeName(file.name,ext),mime);
});
