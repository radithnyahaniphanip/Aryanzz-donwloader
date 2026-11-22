(()=>{"use strict";
const root=document.getElementById("aiStudio");
if(!root)return;
const $=id=>document.getElementById(id);
const status=$("aryAiStatus"),threadList=$("aryAiThreads"),messages=$("aryAiMessages");
const prompt=$("aryAiPrompt"),form=$("aryAiForm"),mode=$("aryAiMode");
let threadId=null,busy=false,lastAnswer="",lastImage="";
const asText=value=>String(value||"");
function note(message,bad=false){status.textContent=message;status.dataset.error=bad?"true":"false";}
async function api(path,options={}){
 const res=await fetch("/api/ai/"+path,{
  credentials:"same-origin",cache:"no-store",...options,
  ...(options.body?{headers:{"content-type":"application/json",...options.headers}}:{})
 });
 const data=await res.json().catch(()=>({}));
 if(!res.ok||data.ok===false)throw Error(data.error||"AI sedang tidak tersedia.");
 return data;
}
const post=(path,data)=>api(path,{method:"POST",body:JSON.stringify(data)});
function setBusy(value){
 busy=value;$("aryAiSend").disabled=value;
 $("aryAiSend").textContent=value?"Memproses…":mode.value==="image"?"Buat gambar":"Kirim pesan";
 $("aryAiNew").disabled=value;$("aryAiDelete").disabled=value;
 prompt.disabled=value;mode.disabled=value;
}
function emptyThread(){
 messages.replaceChildren();
 const p=document.createElement("div");p.className="ary-ai-empty";
 p.textContent="Hai! Aku ARYANZZ AI. Kita bisa ngobrol, membuat teks dan kode, menyusun file, atau membuat gambar. Pilih mode dan tulis permintaanmu.";
 messages.append(p);
}
function renderMessage(role,text){
 const wrap=document.createElement("article");wrap.className="ary-ai-message "+(role==="user"?"is-user":"is-assistant");
 const label=document.createElement("small");label.textContent=role==="user"?"Kamu":"ARYANZZ AI";
 const body=document.createElement("div");body.className="ary-ai-bubble";body.textContent=asText(text);
 wrap.append(label,body);messages.append(wrap);
 messages.scrollTop=messages.scrollHeight;
}
function renderImage(src,text){
 const card=document.createElement("article");card.className="ary-ai-message is-assistant";
 const label=document.createElement("small");label.textContent="ARYANZZ AI · Gambar";
 const bubble=document.createElement("div");bubble.className="ary-ai-bubble";
 const image=document.createElement("img");image.src=src;image.alt="Gambar AI: "+asText(text).slice(0,140);image.loading="lazy";
 const cap=document.createElement("p");cap.textContent=text;
 const link=document.createElement("a");link.href=src;link.download="aryanzz-ai-"+Date.now()+".jpg";link.className="ary-ai-file-action";link.textContent="Unduh gambar JPG";
 bubble.append(image,cap,link);card.append(label,bubble);messages.append(card);
 messages.scrollTop=messages.scrollHeight;
}
async function listThreads(){
 const data=await api("threads");
 threadList.replaceChildren();
 for(const row of data.threads||[]){
  const button=document.createElement("button");button.type="button";
  button.textContent=asText(row.title).slice(0,75);
  button.dataset.id=row.id;button.title=row.title;
  button.className=threadId===row.id?"active":"";
  button.addEventListener("click",()=>openThread(row.id));
  threadList.append(button);
 }
 if(!data.threads?.length){
  const msg=document.createElement("span");msg.className="ary-ai-thread-empty";msg.textContent="Belum ada percakapan tersimpan.";
  threadList.append(msg);
 }
}
async function openThread(id){
 if(busy)return;
 try{
  const data=await api("thread?id="+encodeURIComponent(id));
  threadId=data.thread.id;messages.replaceChildren();lastAnswer="";lastImage="";
  for(const item of data.messages||[]){
   renderMessage(item.role,item.content);
   if(item.role==="assistant")lastAnswer=item.content;
  }
  if(!(data.messages||[]).length)emptyThread();
  note("Percakapan tersimpan di Cloudflare D1. Jawaban baru menggunakan konteks chat sebelumnya.");
  await listThreads();
 }catch(error){note(error.message,true);}
}
function fresh(){
 if(busy)return;
 threadId=null;lastAnswer="";lastImage="";prompt.value="";emptyThread();
 Array.from(threadList.querySelectorAll("button")).forEach(b=>b.classList.remove("active"));
 note("Percakapan baru siap. Riwayat yang lama tidak terhapus.");
 prompt.focus();
}
async function send(){
 const text=prompt.value.trim();
 if(busy||!text)return;
 if(text.length>4500){note("Pesan terlalu panjang (maksimal 4.500 karakter).",true);return;}
 setBusy(true);note(mode.value==="image"?"Membuat gambar di Cloudflare…":"ARYANZZ AI sedang berpikir…");
 const empty=messages.querySelector(".ary-ai-empty");if(empty)empty.remove();
 renderMessage("user",text);
 try{
  if(mode.value==="image"){
   const data=await post("image",{prompt:text});
   lastImage=data.image;renderImage(data.image,text);
   note("Gambar selesai. Unduh sekarang; gambar tidak tersimpan permanen di server.");
  }else{
   const data=await post("chat",{threadId,message:text});
   threadId=data.threadId;lastAnswer=data.message.content;
   renderMessage("assistant",lastAnswer);
   note("Jawaban disimpan. Kamu bisa lanjut bertanya atau mengekspornya menjadi file.");
   await listThreads();
  }
  prompt.value="";
 }catch(error){
  note(error.message,true);
  // Keep the failed prompt in the editor so it can be retried.
  prompt.value=text;
 }finally{setBusy(false);}
}
function saveFile(){
 const type=$("aryAiFileFormat").value;
 const content=lastAnswer;
 if(!content){note("Belum ada jawaban teks AI untuk diekspor.",true);return;}
 const escapeHtml=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const typeData={
  txt:{mime:"text/plain",ext:"txt"},
  md:{mime:"text/markdown",ext:"md"},
  csv:{mime:"text/csv",ext:"csv"},
  json:{mime:"application/json",ext:"json"},
  html:{mime:"text/html",ext:"html"}
 }[type];
 if(!typeData)return;
 let text=content;
 if(type==="html")text='<!doctype html><html lang="id"><meta charset="utf-8"><title>ARYANZZ AI</title><body><pre style="white-space:pre-wrap;font:16px/1.6 system-ui">'+escapeHtml(content)+"</pre></body></html>";
 if(type==="json"){try{JSON.parse(content)}catch{note("Jawaban bukan JSON valid. Minta AI membuat JSON valid atau pilih TXT.",true);return;}}
 const blob=new Blob(["\ufeff",text],{type:typeData.mime+";charset=utf-8"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="aryanzz-ai-"+Date.now()+"."+typeData.ext;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
 note("File "+typeData.ext.toUpperCase()+" disiapkan untuk diunduh.");
}
function printPDF(){
 if(!lastAnswer){note("Belum ada jawaban AI yang bisa dicetak sebagai PDF.",true);return;}
 const escapeHtml=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const win=window.open("","_blank");
 if(!win){note("Izinkan pop-up untuk mencetak atau menyimpan PDF.",true);return;}
 win.document.open();win.document.write('<!doctype html><html lang="id"><meta charset="utf-8"><title>ARYANZZ AI</title><style>body{font:15px/1.6 system-ui;margin:48px;color:#172033}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}h1{font-size:20px}@media print{body{margin:18mm}}</style><h1>ARYANZZ AI</h1><pre>'+escapeHtml(lastAnswer)+"</pre></html>");
 win.document.close();win.focus();win.print();
}
async function remove(){
 if(!threadId||busy)return;
 if(!window.confirm("Hapus percakapan ini beserta seluruh pesannya secara permanen?"))return;
 try{await post("delete",{threadId});fresh();await listThreads();note("Percakapan dihapus dari database.");}
 catch(error){note(error.message,true);}
}
form.addEventListener("submit",event=>{event.preventDefault();void send();});
prompt.addEventListener("keydown",event=>{
 if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();void send();}
});
mode.addEventListener("change",()=>{
 $("aryAiSend").textContent=mode.value==="image"?"Buat gambar":"Kirim pesan";
 prompt.placeholder=mode.value==="image"?"Deskripsikan gambar yang kamu inginkan…":"Tanyakan apa saja atau minta dibuatkan file…";
 note(mode.value==="image"?"Mode gambar: hasil JPG dapat diunduh, tidak disimpan permanen.":"Mode percakapan: riwayat chat disimpan di akun D1.");
});
$("aryAiNew").addEventListener("click",fresh);
$("aryAiDelete").addEventListener("click",()=>void remove());
$("aryAiExport").addEventListener("click",saveFile);
$("aryAiPrint").addEventListener("click",printPDF);
document.addEventListener("aryanzz:panel-opened",event=>{
 if(event.detail?.panelId==="aiStudio")void listThreads().catch(e=>note(e.message,true));
});
async function init(){
 emptyThread();
 try{
  // Existing guest identity issues an HttpOnly account session cookie.
  await fetch("/api/auth/guest/bootstrap",{credentials:"same-origin",cache:"no-store"});
  const info=await api("status");
  if(!info.ready){note("Workers AI belum aktif di Cloudflare. Pengelola perlu mengaktifkan binding AI dan kuota.",true);return;}
  await listThreads();note("ARYANZZ AI siap. Percakapan tersambung dan tersimpan per akun.");
 }catch(error){note(error.message,true);}
}
void init();
})();