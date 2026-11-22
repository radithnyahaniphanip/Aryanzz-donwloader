(()=>{"use strict";
const byId=id=>document.getElementById(id);
const root=byId("aiStudio"),launcher=byId("aryAiQaToggle"),panel=byId("aryAiQaPanel");
if(!root||!launcher||!panel)return;
const access=byId("aryAiQaAccess"),progress=byId("aryAiQaProgress"),results=byId("aryAiQaResults");
const mediaBox=byId("aryAiQaMedia"),stopButton=byId("aryAiQaStop");
let permission=false,available=false,running=false,stopRequested=false,account=null,records=[],accessCheckVersion=0;
const labels={models:"12 model",efforts:"7 tingkat kemampuan",tools:"Alat website",web:"Baca website",gaul:"Bahasa gaul",code:"Kode HTML/game",image:"Gambar AI",voice:"Voice-over MP3",music:"Musik original MP3",video:"Video MP4",config:"Konfigurasi"};
const costText={models:"91",efforts:"41",tools:"0",web:"1",gaul:"1",code:"13",image:"5",voice:"8",music:"60",video:"28",all:"248"};
const taskOrder=["config","tools","models","efforts","web","gaul","code","image","voice","music","video"];
function display(message){progress.textContent=message;}
async function request(path,method="GET",body){
 const response=await fetch("/api/ai/"+path,{method,credentials:"same-origin",cache:"no-store",
  ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.ok===false){
  const error=Object.assign(new Error(data.error||"Layanan AI gagal."),{
   status:response.status,code:data.code||"HTTP_"+response.status,
   refunded:data.creditsRefunded,refundPending:data.refundPending
  });
  throw error;
 }
 return data;
}
const post=(path,body)=>request(path,"POST",body);
function togglePanel(show){
 if(show&&!permission)return;
 panel.hidden=!show;
 if(show){
  byId("aryAiPlugins").hidden=true;byId("aryAiToolsToggle").setAttribute("aria-expanded","false");
  byId("aryAiAdvanced").open=false;
  void checkAccess();
 }
}
function row(title,state,detail,elapsed){
 const item=document.createElement("div");item.className="ary-ai-qa-result ary-ai-qa-"+state;
 const heading=document.createElement("strong");heading.textContent=(state==="pass"?"✓ ":state==="fail"?"✕ ":"… ")+title;
 const description=document.createElement("small");description.textContent=detail+(Number.isFinite(elapsed)?" · "+(elapsed/1000).toFixed(1)+" dtk":"");
 item.append(heading,description);results.append(item);
 results.scrollTop=results.scrollHeight;
 const record={name:title,status:state,detail,elapsedMs:Number(elapsed||0)};
 records.push(record);
 return item;
}
function elapsed(start){return Math.max(0,Date.now()-start);}
function recordFailure(name,error,start){
 const refund=error.refunded===true?" · Kredit berhasil dikembalikan":error.refundPending===true?
  " · Pengembalian kredit belum terkonfirmasi":"";
 row(name,"fail",String(error.code||"ERROR")+" · "+String(error.message||"Kegagalan tidak diketahui").slice(0,240)+refund,elapsed(start));
}
function verifiedLink(raw){
 try{const url=new URL(String(raw||""));return url.protocol==="https:"&&url.hostname.includes(".")?url.href:null;}
 catch{return null;}
}
function attachMedia(kind,url,title){
 const link=verifiedLink(url);
 if(!link)return;
 const card=document.createElement("div");card.className="ary-ai-qa-media-card";
 const caption=document.createElement("strong");caption.textContent=title+" · URL terverifikasi server";
 card.append(caption);
 const player=document.createElement(kind==="video"?"video":"audio");
 player.controls=true;player.preload="metadata";player.src=link;
 if(kind==="video"){player.playsInline=true;player.style.width="100%";}
 else player.style.width="100%";
 const state=document.createElement("small");state.textContent="Coba tekan Play untuk memastikan file dapat diputar pada perangkatmu.";
 player.addEventListener("error",()=>{state.textContent="Pemutar perangkat gagal membuka tautan ini. Simpan laporan tes dan laporkan ke admin.";});
 player.addEventListener("loadedmetadata",()=>{state.textContent="Metadata media diterima. Tekan Play untuk memastikan suara/gambar.";});
 const a=document.createElement("a");a.href=link;a.target="_blank";a.rel="noopener noreferrer";
 a.textContent="Buka / simpan file";
 card.append(player,a,state);mediaBox.append(card);
}
async function checkAccess(){
 // Wallet refreshes can overlap: page startup, panel-open, model change and billing events.
 // Ignore old responses so a stale non-QA guest session cannot hide an already authorized panel.
 const version=++accessCheckVersion;
 try{
  const data=await request("wallet");
  if(version!==accessCheckVersion)return;
  available=data.qaTestAvailable===true;
  account=data;
  launcher.hidden=!available;
  if(!available){permission=false;access.textContent="Pengujian hanya untuk ID QA MAX yang disetujui server. Masuk dengan akun uji terlebih dahulu.";if(!panel.hidden)panel.hidden=true;return;}
  permission=true;const qa=data.qaBalance||{};
  access.textContent="MAX QA aktif · sisa "+Number(qa.remaining||0).toLocaleString("id-ID")+" dari "+Number(qa.max||900).toLocaleString("id-ID")+
   " kredit uji hari ini · berakhir "+new Date(qa.expiresAt||Date.now()).toLocaleString("id-ID")+
   ". Saldo membership berbayar tidak digunakan oleh tombol tes.";
 }catch(error){
  if(version!==accessCheckVersion)return;
  // A temporary network failure is not evidence the account was revoked.
  // Keep the opened diagnostics visible, but the server still authorizes every test.
  available=false;permission=false;launcher.hidden=true;
  access.textContent="Tidak dapat memeriksa akses QA: "+error.message;
 }
}
async function testConfig(){
 const start=Date.now(),data=await request("status"),wallet=await request("wallet");
 const modes={chat:data.ready,image:!!data.imageModel,video:data.videoEnabled,voice:data.voiceEnabled,music:data.musicEnabled};
 const failures=Object.entries(modes).filter(([,ok])=>!ok).map(([name])=>name);
 if((wallet.catalog?.models||[]).filter(x=>x.unlocked).length!==12)failures.push("12 model MAX belum terbuka");
 const detail="Chat, gambar, video, voice, musik: "+Object.entries(modes).map(([name,ok])=>name+" "+(ok?"aktif":"nonaktif")).join(", ")+
  "; model terbuka "+(wallet.catalog?.models||[]).filter(x=>x.unlocked).length+"/12; kredit QA "+Number(wallet.qaBalance?.remaining||0)+
  ". Konfigurasi saja, bukan bukti generasi.";
 row("Konfigurasi server",failures.length?"fail":"pass",detail,elapsed(start));
}
async function testChat(model,effort,title,promptText,codeTest=false){
 const start=Date.now();let answer=null,response=null;
 try{
  response=await post("chat",{qaTest:true,model,effort,message:promptText});
  answer=String(response.message?.content||"");
  const valid=response.model===model&&answer.trim().length>0;
  if(!valid)throw Object.assign(new Error("Model tidak mengembalikan jawaban sesuai permintaan."),{code:"AI_REPLY_INVALID"});
  if(codeTest){
   const parsed=window.ARYANZZParseApkSource?.parse?.(answer);
   if(!parsed||parsed.errors?.length||parsed.language!=="html")
    throw Object.assign(new Error((parsed?.errors||["Jawaban bukan HTML siap uji."]).join("; ").slice(0,240)),{code:"AI_CODE_INCOMPLETE"});
   row(title,"pass","AI memberi HTML lengkap, parser siap preview; "+answer.length+" karakter. Jalankan game untuk menguji fungsi.",elapsed(start));
   const b=document.createElement("button");b.type="button";b.className="ary-ai-qa-apply-code";
   b.textContent="▶ Buka kode tes AI di Code to APK";
   b.addEventListener("click",()=>{
    if(window.ARYANZZCodeToAPK?.importSource?.(parsed.source)){
     togglePanel(false);window.aryanzzShowPanel?.("codeToApk");
    }else display("Editor Code to APK tidak menerima kode yang dihasilkan.");
   });
   mediaBox.append(b);
  }else{
   const pass=/\b5\b/.test(answer)||/\blima\b/i.test(answer);
   const direct=pass&&!response.usingFallback;
   row(title,direct?"pass":"fail",direct?"Jawaban benar dari model utama "+response.engine+" · "+answer.slice(0,120):
    response.usingFallback?"Model utama gagal; respons berasal dari fallback "+response.engine+".":"Jawaban ada tetapi hasil hitung tidak cocok: "+answer.slice(0,155),elapsed(start));
  }
 }catch(error){
  recordFailure(title,error,start);
 }finally{
  // A failed syntax check must not leave its successful AI response in history.
  if(response?.threadId){
   try{await post("delete",{threadId:response.threadId});}
   catch(error){row(title+" · pembersihan","fail","Chat uji tidak terhapus otomatis: "+error.message);}
  }
 }
}
async function testTools(){
 const start=Date.now(),tiles=[...document.querySelectorAll("#allTools .tool[data-panel]")];
 const linked=(window.ARYANZZ_AI_TOOLS||[]).length;
 const pass=tiles.length>=15&&linked>=12;
 row("Alat & Plugin",pass?"pass":"fail",
  tiles.length+" alat website terlihat dan "+linked+" alur alat AI terdaftar. Sebagian alat dibuka lewat UI, bukan dieksekusi model secara otomatis.",elapsed(start));
}
async function testStyleAndWebsite(kind){
 const start=Date.now();let response=null;
 const website=kind==="web",name=website?"Baca website ARYANZZ":"Bahasa Indonesia gaul";
 const message=website?
  "Baca situs web ini, jelaskan 3 fitur nyata yang terlihat dalam tiga paragraf singkat, jangan jawab terpotong: https://aryanzz-donwloader.aryanz.workers.dev/":
  "Jelasin dengan bahasa gaul yang natural pakai gue/lo: berapa 2 + 3 dan kenapa? Jawab dalam satu atau dua kalimat, jangan formal.";
 try{
  response=await post("chat",{qaTest:true,model:"topux",effort:"low",message});
  const content=String(response.message?.content||"").trim();
  const pass=website?(content.length>=100&&
   (response.sources||[]).some(s=>String(s.url||"").includes("aryanzz-donwloader.aryanz.workers.dev"))&&
   !/[.!?]\s+[A-Za-z]$/.test(content)):(/\b5\b|\blima\b/i.test(content)&&/\b(gue|lo|gak|nggak|nih|sip|oke|banget)\b/i.test(content));
  row(name,pass?"pass":"fail",(pass?"Jawaban terverifikasi: ":"Jawaban belum memenuhi tes: ")+
   content.slice(0,230)+(website?" · sumber "+(response.sources||[]).length:""),elapsed(start));
 }catch(error){recordFailure(name,error,start);}
 finally{
  if(response?.threadId){
   try{await post("delete",{threadId:response.threadId});}
   catch(error){row(name+" · pembersihan","fail","Riwayat tes tidak terhapus: "+error.message);}
  }
 }
}
async function testImage(){
 const start=Date.now();
 try{
  const data=await post("image",{qaTest:true,model:"topux",effort:"low",
   prompt:"A realistic bright red apple on a plain white background, centered studio product photo"});
  if(!String(data.image||"").startsWith("data:image/")||data.image.length<250)
   throw Object.assign(new Error("Server tidak menghasilkan data gambar valid."),{code:"AI_IMAGE_EMPTY"});
  const img=document.createElement("img");img.src=data.image;img.alt="Hasil uji gambar AI: apel merah";
  img.className="ary-ai-qa-image";mediaBox.append(img);
  row("Gambar AI","pass","Data gambar dihasilkan · "+Number(data.spent||5)+" kredit uji",elapsed(start));
 }catch(error){recordFailure("Gambar AI",error,start);}
}
async function testMedia(kind){
 const start=Date.now(),prompts={
  voice:{text:"Halo, ini tes voice over ARYANZZ AI. Satu, dua, tiga.",voice:"ara",language:"id"},
  music:{prompt:"Original upbeat instrumental lo-fi with warm piano and mellow drums; no borrowed melody or artist imitation."},
  video:{qaTest:true,model:"topux",effort:"high",prompt:"A small red toy car moving slowly across a clean white table, steady camera, daylight"}
 };
 try{
  const data=await post(kind,{qaTest:true,...prompts[kind]});
  const key=kind==="video"?"video":"audio",href=verifiedLink(data[key]);
  if(!href)throw Object.assign(new Error("Model tidak menghasilkan tautan unduhan HTTPS."),{code:"AI_MEDIA_MISSING"});
  row(labels[kind],"pass","Tautan "+(kind==="video"?"MP4":"MP3")+" lolos pemeriksaan server; "+
   Number(data.spent||0)+" kredit uji. Putar medianya di bawah untuk memastikan hasil.",elapsed(start));
  attachMedia(kind==="video"?"video":"audio",href,labels[kind]);
 }catch(error){recordFailure(labels[kind],error,start);}
}
async function execute(kind){
 const list=kind==="all"?taskOrder:[kind];
 if(!permission||running)return;
 if(!list.every(k=>taskOrder.includes(k)))return;
 const isPaid=list.some(k=>!["config","tools"].includes(k));
 if(isPaid){
  const amount=costText[kind]||"sejumlah";
  const permissionText="Tes sungguhan akan mengurangi sekitar "+amount+
   " kredit QA virtual (bisa lebih sedikit bila model gagal dan kredit dikembalikan)."+
   "\nPenyedia Cloudflare tetap dapat menagih biaya inferensi ke pemilik website."+
   "\nTes yang berhasil tidak dapat diulang terus-menerus setelah jatah hariannya habis."+
   "\n\nJalankan sekarang?";
  if(!window.confirm(permissionText))return;
 }
 running=true;stopRequested=false;records=[];results.replaceChildren();mediaBox.replaceChildren();
 stopButton.disabled=false;
 for(const button of panel.querySelectorAll("[data-ary-ai-qa]"))button.disabled=true;
 display("Tes berjalan. Jangan tutup tab sebelum laporan selesai; tes yang sudah diproses tetap dapat mengurangi jatah.");
 const begin=Date.now();
 try{
  for(const stage of list){
   if(stopRequested)break;
   if(stage==="config"){await testConfig();continue;}
   if(stage==="tools"){await testTools();continue;}
   if(stage==="web"||stage==="gaul"){display("Menguji "+labels[stage]+" dengan model nyata…");await testStyleAndWebsite(stage);continue;}
   if(stage==="models"){
    const models=(account?.catalog?.models||[]).filter(m=>m.unlocked);
    for(const item of models){
     if(stopRequested)break;
     display("Menguji "+item.name+" · Rendah…");
     await testChat(item.id,"low",item.name+" · Rendah",
      "Berapa 2 + 3? Jawab singkat dan sertakan angka hasil.");
    }
    continue;
   }
   if(stage==="efforts"){
    for(const level of account?.catalog?.efforts||[]){
     if(stopRequested)break;
     display("Menguji kemampuan "+level.label+"…");
     await testChat("topux",level.id,"Topux · "+level.label,
      "Berapa 2 + 3? Jawab singkat dan sertakan angka hasil.");
    }
    continue;
   }
   if(stage==="code"){
    display("Menguji kode HTML/game dari Throx Folr…");
    await testChat("throxfolr","low","Throx Folr · Kode HTML/game",
     "Buat satu halaman game HTML lengkap: tombol id=klik saat ditekan menambah angka pada elemen id=skor. Hasil hanya satu blok kode HTML lengkap dengan CSS dan JavaScript internal, tanpa placeholder.",true);
    continue;
   }
   display("Meminta "+labels[stage]+" dari penyedia sungguhan…");
   if(stage==="image")await testImage();else await testMedia(stage);
  }
 }finally{
  running=false;stopButton.disabled=true;
  for(const button of panel.querySelectorAll("[data-ary-ai-qa]"))button.disabled=false;
  const pass=records.filter(v=>v.status==="pass").length,fail=records.filter(v=>v.status==="fail").length;
  display("Selesai"+(stopRequested?" (dihentikan setelah tes terakhir)":"")+
   ": "+pass+" berhasil, "+fail+" gagal · "+(elapsed(begin)/1000).toFixed(1)+" dtk. "+
   "Hasil media perlu kamu putar untuk memverifikasi playback di perangkat.");
  await checkAccess();
 }
}
launcher.addEventListener("click",()=>togglePanel(true));
byId("aryAiQaClose").addEventListener("click",()=>togglePanel(false));
stopButton.addEventListener("click",()=>{stopRequested=true;display("Perintah berhenti diterima. Permintaan yang sedang berjalan tidak dibatalkan agar hasil dan kredit tidak hilang.");});
byId("aryAiQaCopy").addEventListener("click",async()=>{
 const textReport="Laporan ARYANZZ AI MAX — "+new Date().toLocaleString("id-ID")+"\n"+
  records.map(x=>(x.status==="pass"?"PASS":x.status==="fail"?"FAIL":"RUN")+" | "+x.name+
  " | "+x.elapsedMs+" ms | "+x.detail).join("\n");
 try{await navigator.clipboard.writeText(textReport);display("Laporan tes berhasil disalin.");}
 catch{display("Tidak dapat menyalin otomatis. Pilih teks hasil pengujian secara manual.");}
});
for(const button of panel.querySelectorAll("[data-ary-ai-qa]")){
 button.addEventListener("click",()=>void execute(button.dataset.aryAiQa));
}
document.addEventListener("aryanzz:panel-opened",event=>{
 if(event.detail?.panelId==="aiStudio")void checkAccess();
 else panel.hidden=true;
});
window.addEventListener("aryanzz:membership-updated",()=>void checkAccess());
void checkAccess();
})();