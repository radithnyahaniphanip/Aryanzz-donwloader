"use strict";
const $=s=>document.querySelector(s);
const avatar=(name,duration)=>window.ShiroAvatar?.set(name,duration);
const modes=[...document.querySelectorAll("[data-mode]")],feed=$("#feed"),welcome=$("#welcome"),prompt=$("#prompt"),status=$("#status"),accountDialog=$("#account-dialog"),attachmentDialog=$("#attachment-dialog");
const titles={github:"Cek GitHub",cloudflare:"Cek Cloudflare"};
const historyKey="shiro-public-task-v2";
const knownJobKey="shiro-command-jobs-v2";
function knownJobs(){try{const a=JSON.parse(localStorage.getItem(knownJobKey)||"[]");return Array.isArray(a)?a:[];}catch{return [];}}
function rememberJob(id){try{localStorage.setItem(knownJobKey,JSON.stringify([...new Set([id,...knownJobs()])].slice(0,5)));}catch{}}

let mode="chat", busy=false, chatActive=null, jobsActive=false;
const visibleTasks=new Map(),polling=new Set();
const convo=[];
let attached=null,accountStatus=null;
const archiveKey="shiro-local-threads-v1", prefKey="shiro-local-save-v1";
const activeThread={chat:null,tasks:null};
const activePairs={chat:[],tasks:[]};
const histDialog=$("#history-dialog"),histLocal=$("#history-local");
const validMode=v=>v==="chat"||v==="tasks";
const validId=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/.test(v);
const storeOn=()=>{try{return localStorage.getItem(prefKey)==="on";}catch{return false;}};
function listArchive(){
 if(!storeOn())return [];
 try{
  const x=JSON.parse(localStorage.getItem(archiveKey)||"[]");
  if(!Array.isArray(x))return [];
  return x.slice(0,6).filter(r=>validId(r?.id)&&validMode(r.view)&&Number.isFinite(r.updated)&&Array.isArray(r.turns)&&r.turns.length<=8&&r.turns.length>0&&r.turns.every(p=>typeof p?.user==="string"&&p.user.length<=1600&&typeof p.answer==="string"&&p.answer.length<=4800));
 }catch{return [];}
}
function archive(view){
 if(!storeOn()||!activePairs[view].length)return true;
 if(!activeThread[view])activeThread[view]=crypto.randomUUID();
 const row={id:activeThread[view],view,updated:Date.now(),turns:activePairs[view].slice(-8)};
 const all=[row,...listArchive().filter(r=>r.id!==row.id)].slice(0,6);
 try{localStorage.setItem(archiveKey,JSON.stringify(all));return true;}catch{return false;}
}
function saveTurn(view,user,answer){
 activePairs[view].push({user,answer});
 if(activePairs[view].length>8)activePairs[view].shift();
 if(!archive(view))status.textContent="Riwayat tidak bisa disimpan di browser ini.";
}
function resetDraft(view){
 for(const el of feed.querySelectorAll(".chat-line"))if(el.dataset.view===view)el.remove();
 for(let i=convo.length-1;i>=0;i--)if(convo[i].view===view)convo.splice(i,1);
 activeThread[view]=null;activePairs[view]=[];
}
function openHistory(row,focus=true){
 const current=mode;
 resetDraft(row.view);setMode(row.view);
 activeThread[row.view]=row.id;activePairs[row.view]=row.turns.slice();
 for(const pair of row.turns){
  line("user",pair.user);
  const answer=line("assistant",pair.answer);appendReplyActions(answer,pair.user,pair.answer);
  convo.push({role:"user",content:pair.user,view:row.view},{role:"assistant",content:pair.answer.slice(0,1600),view:row.view});
 }
 if(focus){histDialog.close();prompt.focus();}else setMode(current);
}
function drawArchive(){
 const enabled=storeOn(),all=listArchive(),list=$("#history-list"),empty=$("#history-empty");
 histLocal.checked=enabled;list.replaceChildren();
 $("#history-clear").hidden=!enabled||!all.length;$("#history-clear-form").hidden=true;
 empty.textContent=!enabled?"Penyimpanan dinonaktifkan.":!all.length?"Belum ada obrolan atau draf yang disimpan.":"";
 for(const row of all){
  const b=node("button","");b.type="button";
  b.append(node("strong",row.turns[0].user),node("span",(row.view==="tasks"?"Draf tugas":"Obrolan")+" · "+new Date(row.updated).toLocaleDateString("id-ID")));
  b.addEventListener("click",()=>openHistory(row));list.append(b);
 }
}
$("#history").addEventListener("click",()=>{if(busy)return;drawArchive();if(!histDialog.open)histDialog.showModal();});
histLocal.addEventListener("change",()=>{
 try{
  if(histLocal.checked){
   localStorage.setItem(prefKey,"on");for(const view of ["chat","tasks"])archive(view);
  }else{localStorage.removeItem(prefKey);localStorage.removeItem(archiveKey);}
  drawArchive();
 }catch{drawArchive();$("#history-empty").textContent="Browser ini tidak mengizinkan penyimpanan.";}
});
$("#history-clear").addEventListener("click",()=>{$("#history-clear").hidden=true;$("#history-clear-form").hidden=false;$("#history-clear-cancel").focus();});
$("#history-clear-cancel").addEventListener("click",()=>{drawArchive();$("#history-clear").focus();});
$("#history-clear-form").addEventListener("submit",e=>{
 e.preventDefault();
 try{localStorage.removeItem(archiveKey);for(const view of ["chat","tasks"])resetDraft(view);syncView();drawArchive();}
 catch{$("#history-empty").textContent="Belum bisa menghapus riwayat.";}
});

function chatCaption(){return chatActive===null?"Memeriksa kesiapan obrolan…":chatActive?"Uji AI terbatas. Pesan dikirim ke Cloudflare.":"Model obrolan belum tersedia. Tugas bisa dipakai.";}
function syncView(){
 let present=false;
 for(const el of feed.children){el.hidden=el.dataset.view!==mode;if(!el.hidden)present=true;}
 feed.hidden=!present;welcome.hidden=present;
 welcome.querySelector("h1").textContent=mode==="tasks"?"Apa yang mau dikerjakan?":"Mau mulai dari mana?";
}
function setMode(next){
 mode=next;
 for(const b of modes)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
 prompt.placeholder=mode==="tasks"?"Minta Shiro mengerjakan sesuatu…":"Tanya Shiro…";
 status.textContent="";
 syncView();
}
function node(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function card(kind){
 welcome.hidden=true;feed.hidden=false;
 const root=node("article","");root.className="task";root.dataset.view="tasks";
 const heading=node("h2",titles[kind]),list=node("ol",""),
 accepted=node("li","Permintaan diterima."),check=node("li","Menghubungi "+(kind==="github"?"GitHub":"website di Cloudflare")+"…"),record=node("li","Menunggu hasil dari sumber.");
 check.dataset.state=record.dataset.state="pending";list.append(accepted,check,record);root.append(heading,list);feed.append(root);syncView();
 return {root,check,record};
}
function finish(ui,result){
 ui.check.textContent=result.ok?"Respons dari sumber diterima.":"Pemeriksaan tidak berhasil.";ui.check.dataset.state=result.ok?"done":"error";
 ui.record.textContent=result.ok?"Bukti hasil dicatat.":"Tidak ada status yang bisa dipastikan.";ui.record.dataset.state=result.ok?"done":"error";
 ui.root.append(node("p",result.summary));
 if(result.ok){
  const a=node("a","Buka bukti sumber");a.href=result.evidenceUrl;a.rel="noopener noreferrer";a.target="_blank";ui.root.append(a,document.createElement("br"));
 }
 if(result.observedAt){const ts=node("time",new Date(result.observedAt).toLocaleString("id-ID"));ts.dateTime=result.observedAt;ui.root.append(ts);}
}
function validResult(result,kind){
 try{
  if(typeof result?.ok!=="boolean"||typeof result.summary!=="string"||result.summary.length>550)return false;
  if(!result.ok)return true;
  const u=new URL(result.evidenceUrl);
  return u.protocol==="https:"&&(kind==="github"?(u.hostname==="github.com"&&u.pathname.startsWith("/radithnyahaniphanip/Aryanzz-donwloader/")):u.href==="https://aryanzz-donwloader.aryanz.workers.dev/api/health");
 }catch{return false;}
}
function showJob(t,ui){
 ui.check.textContent=t.status==="queued"?"Masuk antrean di server.":t.status==="running"?"Server menghubungi sumber…":"Mengambil hasil.";
 ui.record.textContent="Kamu bisa tutup tab; hasil tersimpan di browser ini.";
 if((t.status==="succeeded"||t.status==="failed")&&validResult(t.result,t.kind)){
  finish(ui,t.result);return true;
 }
 return false;
}
async function pollJob(id,ui){
 if(polling.has(id))return;
 polling.add(id);
 try{
  for(let i=0;i<12;i++){
   if(!ui.root.isConnected)return;
   const r=await fetch("/api/tasks/"+encodeURIComponent(id),{cache:"no-store",signal:AbortSignal.timeout(6500)});
   const x=await r.json();
   if(!r.ok||x.ok!==true)break;
   if(showJob(x.task,ui)){
    if(!busy)avatar(x.task.status==="succeeded"?"success":"error",3000);
    if(!busy&&mode==="tasks")status.textContent=x.task.status==="succeeded"?"Tugas selesai. Buktinya ada di atas.":"Belum ada hasil yang bisa dipastikan.";
    return;
   }
   await new Promise(resolve=>setTimeout(resolve,i<3?900:1800));
  }
 }catch{}
 finally{polling.delete(id);}
 if(ui.root.isConnected)ui.record.textContent="Hasil belum terlihat. Buka ulang untuk melihat status terakhir.";
}
async function restoreJobs(){
 try{
  const r=await fetch("/api/tasks",{cache:"no-store"}),x=await r.json();
  if(!r.ok||!x.ok||!Array.isArray(x.tasks)||!x.tasks.length||mode!=="tasks")return;
  const known=knownJobs();
  for(const t of [...x.tasks].reverse()){
   if(!known.includes(t.id))continue;
   if(!Object.hasOwn(titles,t.kind)||visibleTasks.has(t.id))continue;
   const ui=card(t.kind);visibleTasks.set(t.id,ui);
   if(!showJob(t,ui))void pollJob(t.id,ui);
  }
 }catch{}
}
async function queue(kind,ui){
 try{
  const r=await fetch("/api/tasks",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind}),signal:AbortSignal.timeout(6500)});
  const x=await r.json();
  if(!r.ok||!x.ok||!x.task?.id)throw Error(typeof x.summary==="string"?x.summary:"Tugas belum diterima server.");
  rememberJob(x.task.id);visibleTasks.set(x.task.id,ui);showJob(x.task,ui);void pollJob(x.task.id,ui);
  try{localStorage.setItem("shiro-clean-last-mode","tasks");}catch{}
  status.textContent="Diterima server. Kamu boleh tutup tab.";
 }catch(e){finish(ui,{ok:false,summary:String(e.message||"Tugas belum diterima.").slice(0,300)});avatar("error",3000);}
 finally{
  busy=false;$("#send").disabled=$("#new").disabled=false;

 }
}
async function run(kind){
 if(busy||!titles[kind])return;
 setMode("tasks");prompt.value="";

 busy=true;$("#send").disabled=$("#new").disabled=true;

 const ui=card(kind);status.textContent="Pemeriksaan berjalan…";avatar("working");
 if(jobsActive){await queue(kind,ui);return;}
 let result;
 try{
  const r=await fetch("/api/check/"+kind,{method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000)});
  result=await r.json();
  if(!validResult(result,kind)||(!r.ok&&result.ok))throw Error("bad response");
 }catch{result={ok:false,summary:"Shiro belum mendapat respons yang bisa dipercaya. Coba lagi.",observedAt:new Date().toISOString()};}
 finish(ui,result);
 try{sessionStorage.setItem(historyKey,JSON.stringify({kind,result}));}catch{}
 busy=false;$("#send").disabled=$("#new").disabled=false;

 status.textContent=result.ok?"Pemeriksaan selesai. Lihat buktinya di atas.":"Pemeriksaan belum berhasil.";avatar(result.ok?"success":"error",3000);
 ui.root.scrollIntoView({block:"nearest"});
}
for(const b of modes)b.addEventListener("click",()=>{
 if(busy)return;setMode(b.dataset.mode);
 try{localStorage.setItem("shiro-clean-last-mode",mode);}catch{}
 if(mode==="tasks"&&jobsActive)void restoreJobs();
});
let signinFailed=new URLSearchParams(location.search).get("signin")==="failed";
function showAccount(){
 const p=$("#account-message"),out=$("#sign-out"),providers=accountStatus?.providers,signedIn=accountStatus?.signedIn;
 for(const provider of ["google","github"]){
  $("#"+provider+"-start").hidden=!!signedIn||providers?.[provider]!==true;
  $("#"+provider+"-pending").hidden=!!signedIn||!providers||providers[provider]===true;
 }
 $("#account-options").hidden=!!signedIn;
 out.hidden=!signedIn;
 const name=signedIn==="github"?"GitHub":"Google";
 p.textContent=signinFailed?"Masuk belum berhasil. Coba dari tombol akun.":signedIn?"Kamu sudah masuk dengan "+name+".":providers?"Pilihan masuk tidak memberi Shiro akses ke repo privat, Gmail, atau Drive.":"Memeriksa status masuk…";
}
$("#account").addEventListener("click",()=>{showAccount();if(!accountDialog.open)accountDialog.showModal();});
$("#sign-out").addEventListener("click",async()=>{
 const p=$("#account-message");
 try{
  const r=await fetch("/auth/logout",{method:"POST"});if(!r.ok)throw Error();
  accountStatus={...accountStatus,signedIn:null};signinFailed=false;showAccount();
 }catch{p.textContent="Belum berhasil keluar. Coba lagi.";}
});
$("#plus").addEventListener("click",()=>{if(!busy&&!attachmentDialog.open)attachmentDialog.showModal();});
$("#pick-file").addEventListener("click",()=>$("#file-picker").click());
function setAttachment(next){
 attached=next;$("#attachment-chip").hidden=!attached;$("#attachment-name").textContent=attached?.name||"";
}
$("#remove-attachment").addEventListener("click",()=>setAttachment(null));
async function stageImage(file){
 if(file.size>5*1024*1024)throw Error("Foto maksimal 5 MB.");
 const url=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=url;await im.decode();
  const w=im.naturalWidth,h=im.naturalHeight;
  if(!w||!h||w*h>24000000)throw Error("Dimensi foto terlalu besar.");
  const r=Math.min(1,880/Math.max(w,h)),c=document.createElement("canvas");
  c.width=Math.max(1,Math.round(w*r));c.height=Math.max(1,Math.round(h*r));
  const context=c.getContext("2d");if(!context)throw Error("Foto belum bisa diproses.");
  context.fillStyle="white";context.fillRect(0,0,c.width,c.height);context.drawImage(im,0,0,c.width,c.height);
  for(const quality of [.82,.7,.54]){
   const image=c.toDataURL("image/jpeg",quality);
   if(image.startsWith("data:image/jpeg;base64,")&&image.length<=268000)return image;
  }
  throw Error("Foto masih terlalu besar untuk dianalisis.");
 }finally{URL.revokeObjectURL(url);}
}
$("#file-picker").addEventListener("change",async event=>{
 const input=event.currentTarget,file=input.files?.[0],error=$("#attachment-error");input.value="";if(!file)return;
 try{
  const name=file.name.slice(0,120);
  if(/\.(?:jpe?g|png|webp)$/i.test(file.name)&&(!file.type||/^image\/(jpeg|png|webp)$/.test(file.type))){
   setAttachment({name,image:await stageImage(file)});
  }else{
   if(file.size>3600||!/[.](?:txt|md|csv|json|js|html|css|py|log)$/i.test(file.name))throw Error("Pilih foto JPG, PNG, WebP atau file teks hingga 3.600 byte.");
   const text=await file.text();
   if(!text.trim()||/[\u0000-\u0008\u000e-\u001f]/.test(text))throw Error("File ini tidak berisi teks yang bisa dibaca.");
   setAttachment({name,text});
  }
  error.hidden=true;attachmentDialog.close();prompt.focus();
 }catch(e){error.textContent=e.message||"Lampiran belum bisa diproses.";error.hidden=false;}
});
$("#new").addEventListener("click",()=>{
 resetDraft(mode);syncView();prompt.value="";setAttachment(null);window.ShiroAvatar?.stop();avatar("idle");
 try{sessionStorage.removeItem(historyKey);localStorage.removeItem("shiro-clean-last-mode");}catch{}
 setMode(mode);
});
function paintReply(target,value){
 if(window.ShiroFormat)window.ShiroFormat.renderReply(target,value);else target.replaceChildren(node("p",value));
}
function line(role,text){
 welcome.hidden=true;feed.hidden=false;
 const item=node("article","");item.className="chat-line";item.dataset.role=role;item.dataset.view=mode;
 const body=node("div","");body.className="reply-body";
 if(role==="assistant")paintReply(body,text);else body.append(node("p",text));
 item.append(node("strong",role==="user"?"Kamu":mode==="tasks"?"Shiro · Draf tugas":"Shiro"),body);feed.append(item);syncView();
 item.scrollIntoView({block:"nearest"});return item;
}
function modelHistory(extra){
 const h=convo.filter(x=>x.view===mode).slice(-6).map(({role,content})=>({role,content}));
 while(h.length&&new TextEncoder().encode(h.map(t=>t.content).join("")+prompt.value.trim()+extra).byteLength>4800)h.splice(0,2);
 return h;
}
async function talk(value){
 if(busy)return;
 if(!chatActive){line("assistant","Model belum bisa menjawab saat ini. Coba lagi sebentar.");avatar("error",3000);return;}
 const payloadAttachment=attached;
 const history=modelHistory(payloadAttachment?.text||"");
 busy=true;$("#send").disabled=$("#new").disabled=true;

 prompt.value="";line("user",value+(payloadAttachment?"\nLampiran: "+payloadAttachment.name:""));
 const pending=line("assistant","Sedang menyiapkan jawaban…");pending.setAttribute("aria-busy","true");
 status.textContent="Menunggu model Cloudflare…";
 window.ShiroAvatar?.stop();avatar("working");
 try{
  const r=await fetch("/api/chat",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:value,history,attachment:payloadAttachment?.text,image:payloadAttachment?.image,mode}),signal:AbortSignal.timeout(33000)});
  const x=await r.json();
  if(!r.ok||x.ok!==true||typeof x.answer!=="string"||!x.answer.trim()){
   paintReply(pending.querySelector(".reply-body"),typeof x.summary==="string"?x.summary:"Belum ada jawaban dari model.");
   prompt.value=value;avatar("error",3000);
  }else{
   paintReply(pending.querySelector(".reply-body"),x.answer);avatar("success",3200);
   if(x.truncated){const note=node("p","Jawaban ini belum lengkap. Minta Shiro melanjutkan.");note.className="reply-notice";pending.append(note);}
   appendReplyActions(pending,x.truncated?"":value,x.answer);
   setAttachment(null);
   saveTurn(mode,value,x.answer);
   convo.push({role:"user",content:value,view:mode},{role:"assistant",content:x.answer.slice(0,1600),view:mode});
   if(convo.length>12)convo.splice(0,convo.length-12);
  }
 }catch{paintReply(pending.querySelector(".reply-body"),"Koneksi terputus. Pesan belum mendapat jawaban.");prompt.value=value;avatar("error",3000);}
 finally{
  pending.removeAttribute("aria-busy");busy=false;$("#send").disabled=$("#new").disabled=false;

  status.textContent=chatCaption();pending.scrollIntoView({block:"nearest"});
 }
}
function appendReplyActions(target,user,answer){
 const actions=node("div","");actions.className="reply-actions";target.append(actions);
 if(navigator.clipboard){
  const copy=node("button","Salin jawaban");copy.type="button";copy.className="copy-reply";
  copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(answer);copy.textContent="Disalin";}catch{copy.textContent="Tidak bisa menyalin";}});
  actions.append(copy);
 }
 const save=node("button","Unduh jawaban");save.className="copy-reply";save.type="button";
 save.addEventListener("click",()=>downloadReply(user,answer));actions.append(save);window.ShiroAvatar?.addVoice(actions,answer);
}
function downloadReply(request,answer){
 const ext=request.match(/\.(html|css|js|py|json|csv|md|txt)\b/i)?.[1]?.toLowerCase()||"txt";
 const aliases={js:["js","javascript"],py:["py","python"],md:["md","markdown"],html:["html"],css:["css"],json:["json"],csv:["csv"],txt:["txt","text"]};
 const fence=answer.match(/^\s*```([a-z]*)\s*\n([\s\S]*?)\n```\s*$/i);
 const compatible=fence&&(!fence[1]||aliases[ext].includes(fence[1].toLowerCase()));
 const suffix=compatible?ext:"txt", contents=compatible?fence[2]+"\n":answer+"\n";
 const url=URL.createObjectURL(new Blob([contents],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="shiro-jawaban."+suffix;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
fetch("/auth/session",{cache:"no-store"}).then(async r=>{
 if(!r.ok)throw Error();
 accountStatus=await r.json();showAccount();
 if(signinFailed){history.replaceState(null,"",location.pathname);if(!accountDialog.open)accountDialog.showModal();}
}).catch(()=>{$("#account-message").textContent="Status akun belum bisa dimuat.";});
fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(x=>{chatActive=x.chat===true;jobsActive=x.backgroundTasks===true;
 if(jobsActive){try{if(localStorage.getItem("shiro-clean-last-mode")==="tasks"){setMode("tasks");void restoreJobs();}}catch{}}
 if(mode==="chat"&&!busy)status.textContent=chatCaption();}).catch(()=>{chatActive=false;if(mode==="chat"&&!busy)status.textContent=chatCaption();});
$("#compose").addEventListener("submit",e=>{
 e.preventDefault();
 const text=prompt.value.trim();if(!text||busy)return;
 const value=text.toLowerCase();
 if(!attached&&/^(?:(?:tolong|coba) )?(?:cek|periksa|lihat|uji) (?:(?:status|workflow) )?github[.!]?$/.test(value)){run("github");return;}
 if(!attached&&/^(?:(?:tolong|coba) )?(?:cek|periksa|lihat|uji) (?:status )?cloudflare[.!]?$/.test(value)){run("cloudflare");return;}
 void talk(text);
});
try{
 const saved=JSON.parse(sessionStorage.getItem(historyKey)||"null");
 if(Object.hasOwn(titles,saved?.kind)&&validResult(saved.result,saved.kind)){
  setMode("tasks");finish(card(saved.kind),saved.result);status.textContent="Ini hasil terakhir di tab ini.";
 }
}catch{}

const savedThreads=listArchive();
for(const view of ["chat","tasks"]){const last=savedThreads.find(x=>x.view===view);if(last)openHistory(last,false);}
