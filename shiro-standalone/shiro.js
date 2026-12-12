"use strict";
const $=s=>document.querySelector(s);
const avatar=(name,duration)=>window.ShiroAvatar?.set(name,duration);
const modes=[...document.querySelectorAll("[data-mode]")],feed=$("#feed"),welcome=$("#welcome"),prompt=$("#prompt"),status=$("#status"),accountDialog=$("#account-dialog"),attachmentDialog=$("#attachment-dialog");
const titles={github:"Cek GitHub",cloudflare:"Cek Cloudflare"};
const historyKey="shiro-public-task-v2";
const knownJobKey="shiro-command-jobs-v2";
function knownJobs(){try{const a=JSON.parse(localStorage.getItem(knownJobKey)||"[]");return Array.isArray(a)?a:[];}catch{return [];}}
function rememberJob(id){try{localStorage.setItem(knownJobKey,JSON.stringify([...new Set([id,...knownJobs()])].slice(0,5)));}catch{}}

let selectedGuide=null,guideCatalog=null;
let mode="chat", busy=false, chatActive=null, jobsActive=false, claudeActive=false, claudeSession=false;
const claudeDialog=$("#claude-dialog"),claudeCode=$("#claude-code");
const claudeHistory={chat:[],tasks:[]};
let claudeAccess="",queuedClaude=null;
const visibleTasks=new Map(),polling=new Set();
const convo=[];
let accountStatus=null,animationMode=false;
const animationViews=new WeakMap(), lastVisual={chat:null,tasks:null};
const attachedCount=()=>window.ShiroAttachments?.count()||0;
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
  return x.slice(0,6).filter(r=>validId(r?.id)&&validMode(r.view)&&Number.isFinite(r.updated)&&Array.isArray(r.turns)&&r.turns.length<=8&&r.turns.length>0&&r.turns.every(p=>typeof p?.user==="string"&&p.user.length<=1600&&typeof p.answer==="string"&&p.answer.length<=9500));
 }catch{return [];}
}
function archive(view){
 if(!storeOn()||!activePairs[view].length)return true;
 if(!activeThread[view])activeThread[view]=crypto.randomUUID();
 const row={id:activeThread[view],view,updated:Date.now(),turns:activePairs[view].slice(-8)};
 const all=[row,...listArchive().filter(r=>r.id!==row.id)].slice(0,6);
 try{localStorage.setItem(archiveKey,JSON.stringify(all));return true;}catch{return false;}
}
function saveTurn(view,user,answer,attachments){
 activePairs[view].push({user,answer,attachments:window.ShiroAttachments.metadata(attachments||[])});
 if(activePairs[view].length>8)activePairs[view].shift();
 if(!archive(view))status.textContent="Riwayat tidak bisa disimpan di browser ini.";
}
function resetDraft(view){
 if(view===mode)setGuide(null);
 lastVisual[view]=null;claudeHistory[view]=[];
 for(const el of feed.querySelectorAll(".chat-line"))if(el.dataset.view===view){window.ShiroAttachments?.releaseSent(el);animationViews.get(el)?.destroy();el.remove();}
 for(let i=convo.length-1;i>=0;i--)if(convo[i].view===view)convo.splice(i,1);
 activeThread[view]=null;activePairs[view]=[];
}
function openHistory(row,focus=true){
 const current=mode;
 resetDraft(row.view);setMode(row.view);
 activeThread[row.view]=row.id;activePairs[row.view]=row.turns.slice();
 for(const pair of row.turns){
  const restored=line("user",pair.user);if(Array.isArray(pair.attachments))window.ShiroAttachments?.mountSent(restored,pair.attachments);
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

function chatCaption(){return chatActive===null?"Memeriksa kesiapan obrolan…":chatActive?"Pesan dan lampiran dikirim setelah kamu menekan Kirim.":"Model obrolan belum tersedia. Tugas bisa dipakai.";}
function syncView(){
 let present=false;
 for(const el of feed.children){el.hidden=el.dataset.view!==mode;if(!el.hidden)present=true;}
 feed.hidden=!present;welcome.hidden=present;
 welcome.querySelector("h1").textContent=mode==="tasks"?"Apa yang mau dikerjakan?":"Mau mulai dari mana?";
}
function setMode(next){
 if(next!==mode)setGuide(null);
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
 for(const provider of ["github"]){
  $("#"+provider+"-start").hidden=!!signedIn||providers?.[provider]!==true;
  $("#"+provider+"-pending").hidden=!!signedIn||!providers||providers[provider]===true;
 }
 $("#account-options").hidden=!!signedIn;
 out.hidden=!signedIn;
 const name=signedIn==="github"?"GitHub":"Google";
 p.textContent=signinFailed?"Masuk belum berhasil. Coba dari tombol akun.":signedIn?"Kamu sudah masuk dengan "+name+".":providers?"Masuk dengan GitHub tidak memberi Shiro akses ke repo privat.":"Memeriksa status masuk…";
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
$("#new").addEventListener("click",()=>{
 resetDraft(mode);syncView();animationMode=false;prompt.value="";window.ShiroAttachments?.clear();window.ShiroAvatar?.stop();avatar("idle");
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
 const title=node("strong",role==="user"?"Kamu":mode==="tasks"?"Shiro · Draf tugas":"Shiro");
 if(role==="assistant"){
  const head=node("div","");head.className="reply-speaker";
  const face=node("span","");face.className="reply-face";face.setAttribute("aria-hidden","true");window.ShiroAvatar?.mountReply(face);
  head.append(face,title);item.append(head,body);
 }else item.append(title,body);
 feed.append(item);syncView();
 item.scrollIntoView({block:"nearest"});return item;
}
function modelHistory(extra){
 const h=convo.filter(x=>x.view===mode).slice(-6).map(({role,content})=>({role,content}));
 while(h.length&&new TextEncoder().encode(h.map(t=>t.content).join("")+prompt.value.trim()+extra).byteLength>4800)h.splice(0,2);
 return h;
}
async function talk(value, guide=null){
 if(busy)return;
 if(!chatActive){line("assistant","Model belum bisa menjawab saat ini. Coba lagi sebentar.");avatar("error",3000);return;}
 const wire=guide?"/skill "+guide.id+": "+value:value;
 if(wire.length>1600){status.textContent="Pesannya terlalu panjang untuk skill ini. Pendekkan sedikit.";prompt.focus();return;}
 const selected=window.ShiroAttachments?.snapshot()||[];
 let prepared={};
 const draft=prompt.value;
 busy=true;$("#send").disabled=$("#new").disabled=true;

 prompt.value="";const sent=line("user",value);if(guide){const label=node("small",guide.name);label.className="sent-skill";sent.querySelector(".reply-body").prepend(label);}if(selected.length)window.ShiroAttachments?.mountSent(sent,selected);
 const pending=line("assistant",selected.length?"Sedang menyiapkan lampiran…":"Sedang menyiapkan jawaban…");pending.setAttribute("aria-busy","true");
 const replyFace=pending.querySelector(".reply-face");if(replyFace)replyFace.dataset.replyExpression="working";
 status.textContent="Menunggu model Cloudflare…";
 window.ShiroAvatar?.stop();avatar("working");
 try{
  if(selected.length){
   try{prepared=await window.ShiroAttachments.prepare();}
   catch(e){paintReply(pending.querySelector(".reply-body"),e?.message||"Lampiran belum bisa disiapkan.");prompt.value=draft;avatar("error",3000);return;}
   paintReply(pending.querySelector(".reply-body"),"Sedang membaca lampiran…");
  }
  const history=modelHistory(prepared.attachment||"");
  const r=await fetch("/api/chat",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:wire,history,attachment:prepared.attachment,image:prepared.image,videoSamples:prepared.hasVideo||false,mode}),signal:AbortSignal.timeout(55000)});
  const x=await r.json();
  if(!r.ok||x.ok!==true||typeof x.answer!=="string"||!x.answer.trim()){
   paintReply(pending.querySelector(".reply-body"),typeof x.summary==="string"?x.summary:"Belum ada jawaban dari model.");
   prompt.value=value;avatar("error",3000);
  }else{
   paintReply(pending.querySelector(".reply-body"),x.answer);if(replyFace)replyFace.dataset.replyExpression="success";avatar("success",3200);
   if(x.truncated){const note=node("p","Jawaban ini belum lengkap. Minta Shiro melanjutkan.");note.className="reply-notice";pending.append(note);}
   appendReplyActions(pending,x.truncated?"":value,x.answer,true);
   if(guide)setGuide(null);
   window.ShiroAttachments?.clear();
   saveTurn(mode,value,x.answer,selected);
   convo.push({role:"user",content:value,view:mode},{role:"assistant",content:x.answer.slice(0,1600),view:mode});
   if(convo.length>12)convo.splice(0,convo.length-12);
  }
 }catch{paintReply(pending.querySelector(".reply-body"),"Koneksi terputus. Pesan belum mendapat jawaban.");prompt.value=value;avatar("error",3000);}
 finally{
  pending.removeAttribute("aria-busy");if(replyFace?.dataset.replyExpression==="working")replyFace.dataset.replyExpression="error";busy=false;$("#send").disabled=$("#new").disabled=false;

  status.textContent=chatCaption();pending.scrollIntoView({block:"nearest"});
 }
}
function appendReplyActions(target,user,answer,latest=false){
 const actions=node("div","");actions.className="reply-actions";target.append(actions);
 if(navigator.clipboard){
  const copy=node("button","Salin jawaban");copy.type="button";copy.className="copy-reply";
  copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(answer);copy.textContent="Disalin";}catch{copy.textContent="Tidak bisa menyalin";}});
  actions.append(copy);
 }
 const save=node("button","Unduh jawaban");save.className="copy-reply";save.type="button";
 save.addEventListener("click",()=>downloadReply(user,answer));actions.append(save);window.ShiroAvatar?.addVoice(actions,answer,target.querySelector(".reply-face"),latest);
}
function downloadReply(request,answer){
 const specified=request.match(/\.(html|css|js|ts|tsx|jsx|py|json|csv|md|txt|lua|luau|sh|c|cpp|h|java|kt|swift|go|rs|sql|ya?ml|xml|toml|ino|ps1)\b/i)?.[1]?.toLowerCase();
 const aliases={js:["js","javascript"],ts:["ts","typescript"],tsx:["tsx","typescript"],jsx:["jsx","javascript"],lua:["lua","luau"],luau:["lua","luau"],sh:["sh","bash","shell"],c:["c"],cpp:["cpp","c++"],h:["c","cpp","h"],java:["java"],kt:["kt","kotlin"],swift:["swift"],go:["go","golang"],rs:["rs","rust"],sql:["sql"],yaml:["yaml","yml"],yml:["yaml","yml"],xml:["xml"],toml:["toml"],ino:["ino","cpp","arduino","c++"],ps1:["powershell","ps1"],py:["py","python"],md:["md","markdown"],html:["html"],css:["css"],json:["json"],csv:["csv"],txt:["txt","text"]};
 const fence=answer.match(/^\s*```([a-z0-9_+#.()-]*)\s*\n([\s\S]*?)\n```\s*$/i);
 const lang=fence?.[1]?.toLowerCase(),ext=specified||(lang?Object.keys(aliases).find(k=>k===lang)||Object.keys(aliases).find(k=>aliases[k].includes(lang)):null)||"txt";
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
fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(x=>{chatActive=x.chat===true;jobsActive=x.backgroundTasks===true;claudeActive=x.claude===true;claudeSession=x.claudeSession===true||claudeSession;
 if(jobsActive){try{if(localStorage.getItem("shiro-clean-last-mode")==="tasks"){setMode("tasks");void restoreJobs();}}catch{}}
 if(mode==="chat"&&!busy)status.textContent=chatCaption();}).catch(()=>{chatActive=false;if(mode==="chat"&&!busy)status.textContent=chatCaption();});
$("#start-animation").addEventListener("click",()=>{
 if(busy)return;animationMode=true;if(attachmentDialog.open)attachmentDialog.close();
 prompt.placeholder="Animasi orbit, bola, atau hujan…";prompt.focus();
});
function animationRequest(text){
 return /^(?:\s*(?:tolong|coba|mau|aku mau)\s+)*(?:buat(?:kan)?|bikin(?:in)?|hasil(?:kan)?|generate|render)\b[^\n]{0,45}\b(?:animasi|animation|video)\b/i.test(text);
}
const claudeClaim=$("#claude-claim"),claudeClaimBtn=$("#claude-claim-confirm"),claudeClaimStatus=$("#claude-claim-status");
let claimToken=location.hash.match(/^#akses-claude=([a-f0-9]{64})$/)?.[1];
if(claimToken){
 history.replaceState(null,"",location.pathname+location.search);
 claudeClaim.showModal();
}
claudeClaim.addEventListener("close",()=>{claimToken="";});
claudeClaimBtn.addEventListener("click",async()=>{
 if(!claimToken||claudeClaimBtn.disabled)return;
 claudeClaimBtn.disabled=true;
 try{
  const r=await fetch("/api/claude/claim",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:claimToken}),signal:AbortSignal.timeout(12000)});
  const x=await r.json();
  if(!r.ok||!x.ok){claudeClaimStatus.textContent=x.summary||"Akses belum berhasil diaktifkan.";return;}
  claudeActive=claudeSession=true;claimToken="";claudeClaimBtn.hidden=true;
  claudeClaimStatus.textContent="Akses aktif di browser ini. Tutup, lalu ketik «Pakai Claude:» diikuti permintaanmu.";
 }catch{claudeClaimStatus.textContent="Koneksi terputus. Coba lagi sebentar.";}
 finally{claudeClaimBtn.disabled=false;}
});
claudeDialog.addEventListener("close",()=>{claudeCode.value="";queuedClaude=null;});
$("#claude-cancel").addEventListener("click",()=>claudeDialog.close());
$("#claude-access").addEventListener("submit",e=>{
 e.preventDefault();const pending=queuedClaude;
 if(!pending||busy)return;
 claudeAccess=claudeCode.value;claudeDialog.close();
 void talkClaude(pending.value,pending.message);
});
function startClaude(value,message){
 if(!claudeActive){line("assistant","Mode Claude belum aktif. Obrolan biasa tetap bisa dipakai.");return;}
 if(!message){line("assistant","Tulis permintaannya setelah «Pakai Claude:».");return;}
 if(attachedCount()){line("assistant","Mode Claude baru mendukung teks. Lepas lampiran dulu supaya nggak ikut terkirim.");return;}
 if(!claudeAccess&&!claudeSession){queuedClaude={value,message};claudeDialog.showModal();claudeCode.focus();return;}
 void talkClaude(value,message);
}
async function talkClaude(value,message){
 if(busy)return;
 const view=mode;
 busy=true;$("#send").disabled=$("#new").disabled=true;prompt.value="";
 line("user",value);
 const reply=line("assistant","Menunggu jawaban Claude…"),body=reply.querySelector(".reply-body");
 reply.setAttribute("aria-busy","true");avatar("working");
 try{
  const history=claudeHistory[view].slice(-4);
  while(history.length&&new TextEncoder().encode([...history.map(t=>t.content),message].join("\n")).length>4200)history.splice(0,2);
  const r=await fetch("/api/claude",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",...(claudeAccess?{"X-Shiro-Claude-Access":claudeAccess}:{})},body:JSON.stringify({message,history}),signal:AbortSignal.timeout(44500)});
  const data=await r.json();
  if(r.status===401){claudeAccess="";claudeSession=false;}
  if(!r.ok||!data.ok||typeof data.answer!=="string"){paintReply(body,data.summary||"Claude belum memberi jawaban.");prompt.value=value;avatar("error",2600);return;}
  paintReply(body,data.answer);
  if(data.truncated){const note=node("p","Jawaban terpotong. Kalau mau lanjut, awali lagi dengan «Pakai Claude:».");note.className="reply-notice";reply.append(note);}
  appendReplyActions(reply,data.truncated?"":message,data.answer,true);
  claudeHistory[view].push({role:"user",content:message},{role:"assistant",content:data.answer.slice(0,1600)});
  claudeHistory[view]=claudeHistory[view].slice(-4);
  avatar("success",2300);
 }catch{paintReply(body,"Koneksi ke Claude terputus. Aku nggak mengirim ulang otomatis.");prompt.value=value;avatar("error",2600);}
 finally{reply.removeAttribute("aria-busy");busy=false;$("#send").disabled=$("#new").disabled=false;reply.scrollIntoView({block:"nearest"});}
}
function researchRequest(text){
 const picked=text.match(/^(?:(?:tolong|coba) )?(?:cari(?:kan)?|telusuri|cek) (?:di )?(internet|web|online|wikipedia|github|crossref|jurnal|riset|referensi)(?: (?:soal|tentang|untuk))?[: ]+(.+)$/i);
 if(picked){
  const source={wikipedia:"wiki",github:"github",crossref:"papers",jurnal:"papers",riset:"papers",referensi:"papers"}[picked[1].toLowerCase()]||"all";
  return {source,query:picked[2].trim()};
 }
 const implicit=text.match(/^(?:(?:tolong|coba) )?(?:cari(?:kan)?|telusuri) (?:tentang|informasi (?:soal|tentang)|sumber (?:soal|tentang))[: ]+(.+)$/i);
 if(implicit)return {source:"all",query:implicit[1].trim()};
 return null;
}
function safeResearchLink(hit){
 try{
  const u=new URL(hit.url);
  if(u.protocol!=="https:"||u.username||u.password||u.hash)return null;
  if(hit.source==="Wikipedia"&&["id.wikipedia.org","en.wikipedia.org"].includes(u.hostname)&&u.pathname==="/"&&/^\?curid=\d+$/.test(u.search))return u.href;
  if(hit.source==="GitHub"&&u.hostname==="github.com"&&!u.search&&/^\/[\w.-]+\/[\w.-]+$/.test(u.pathname))return u.href;
  if(hit.source==="Crossref"&&u.hostname==="doi.org"&&!u.search&&/^\/10\.\d{4,9}\//.test(u.pathname))return u.href;
 }catch{}
 return null;
}
async function runResearch(value,query){
 if(busy)return;
 busy=true;$("#send").disabled=$("#new").disabled=true;prompt.value="";
 line("user",value);
 const pending=line("assistant","Lagi cari sumber publik…");pending.setAttribute("aria-busy","true");avatar("working");
 try{
  const r=await fetch("/api/research",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(query),signal:AbortSignal.timeout(22500)});
  const data=await r.json();
  const body=pending.querySelector(".reply-body");
  if(!r.ok||!data.ok){body.replaceChildren(node("p",data.summary||"Pencarian belum berhasil."));prompt.value=value;avatar("error",2200);return;}
  const hits=Array.isArray(data.results)?data.results.slice(0,9):[];
  body.replaceChildren(node("p",data.answer||(hits.length?"Ini sumber yang ketemu. Ringkasan AI belum tersedia.":"Belum ketemu hasil. Coba kata kunci yang lebih spesifik.")));
  if(hits.length){
   const list=node("ol","");list.className="research-hits";list.setAttribute("aria-label","Sumber hasil pencarian");
   hits.forEach((hit,i)=>{const url=safeResearchLink(hit);if(!url)return;
    const row=node("li",""),a=node("a",hit.title);row.value=i+1;a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    const label=node("small",hit.source);row.append(a,label);
    if(hit.snippet)row.append(node("p",hit.snippet));
    list.append(row);
   });
   body.append(list);
  }
  if(Array.isArray(data.unavailable)&&data.unavailable.length){const note=node("p","Belum merespons: "+data.unavailable.join(", ")+".");note.className="reply-notice";body.append(note);}
  if(data.answer){convo.push({role:"user",content:value,view:mode},{role:"assistant",content:data.answer.slice(0,1000),view:mode});if(convo.length>12)convo.splice(0,convo.length-12);}
  avatar(hits.length?"success":"idle",2400);
 }catch{pending.querySelector(".reply-body").replaceChildren(node("p","Koneksi pencarian terputus. Coba lagi sebentar."));prompt.value=value;avatar("error",2200);}
 finally{pending.removeAttribute("aria-busy");busy=false;$("#send").disabled=$("#new").disabled=false;pending.scrollIntoView({block:"nearest"});}
}
function musicRequest(text){
 return /^(?:(?:tolong|coba|aku mau) )?(?:bikin(?:in)?|buat(?:kan)?|hasilkan|generate)(?: aku)? (?:musik|instrumental|audio instrumental)\b/i.test(text);
}
function runMusic(value){
 if(busy)return;
 const x=window.ShiroMusic?.parse(value);
 if(!x?.ok){line("user",value);line("assistant",x?.summary||"Pembuat MP3 belum bisa dimuat.");return;}
 line("user",value);prompt.value="";
 const style={lofi:"Lo-fi",cinematic:"Sinematik",retro:"Retro 8-bit"}[x.plan.style];
 const reply=line("assistant",style+" · "+x.plan.seconds+" detik · Instrumental");
 const mounted=window.ShiroMusic.mount(reply,x.plan);
 if(!mounted){paintReply(reply.querySelector(".reply-body"),"MP3 belum bisa disiapkan.");return;}
 animationViews.set(reply,mounted);
 if(/\bmp3\b/i.test(value))mounted.render();
}
function mp4Followup(text){
 return /^(?:(?:tolong|coba|langsung) )?(?:(?:bikin(?:in)?|buat(?:kan)?)(?: (?:file|video))?|jadi(?:kan|in)|ubah|ekspor|export|render)(?: (?:itu|ini|yang tadi|animasi tadi|video tadi))?(?: (?:jadi|ke|format))? mp4(?: (?:ya|dong|aja))?[.!]?$/i.test(text);
}
async function runAnimation(value,{followup=false,exportNow=false}={}){

 if(busy)return;
 animationMode=false;setMode(mode);
 if(!window.ShiroAnimation){line("assistant","Pemutar animasi belum bisa dimuat.");return;}
 if(attachedCount()){line("assistant","Untuk animasi ini, ketik deskripsi tanpa lampiran. Video yang dilampirkan belum bisa diubah jadi animasi baru.");return;}
 busy=true;$("#send").disabled=$("#new").disabled=true;prompt.value="";
 line("user",value);
 const reply=line("assistant","Sebentar, aku siapkan adegannya…"),face=reply.querySelector(".reply-face");
 if(face)face.dataset.replyExpression="working";avatar("working");
 try{
  const x=followup?(lastVisual[mode]?{ok:true,plan:lastVisual[mode]}:{ok:false,summary:"Belum ada adegan yang bisa diekspor di obrolan ini. Coba ketik «Buat video hujan ungu 3 detik jadi MP4»."}):window.ShiroAnimation.parse(value);
  if(!x.ok){if(!followup)lastVisual[mode]=null;prompt.value=value;paintReply(reply.querySelector(".reply-body"),x.summary);if(face)face.dataset.replyExpression="error";avatar("error",2700);return;}
  const plan=window.ShiroAnimation.validate(x.plan);
  if(!plan)throw Error("Rencana animasi tidak valid.");
  const label={orbit:"Orbit planet",ball:"Bola memantul",rain:"Hujan"}[plan.theme];
  paintReply(reply.querySelector(".reply-body"),label+" · "+plan.seconds+" detik");
  const mounted=window.ShiroAnimation.mount(reply,plan);if(!mounted)throw Error("Browser belum bisa menampilkan animasi.");
  animationViews.set(reply,mounted);lastVisual[mode]=plan;if(exportNow)void mounted.render();if(face)face.dataset.replyExpression="success";avatar("success",2700);
 }catch{
  paintReply(reply.querySelector(".reply-body"),"Animasi belum bisa disiapkan. Coba lagi sebentar.");
  if(face)face.dataset.replyExpression="error";avatar("error",2700);
 }finally{busy=false;$("#send").disabled=$("#new").disabled=false;reply.scrollIntoView({block:"nearest"});}
}
$("#compose").addEventListener("submit",e=>{
 e.preventDefault();
 if(busy)return;
 const text=prompt.value.trim()||(attachedCount()?"Jelaskan hal penting dari lampiran ini.":"");if(!text)return;
 if(/^\/skills?(?:\s|$)/i.test(text)||/^(?:(?:tampilkan|lihat)\s+)?daftar skill(?: shiro)?[.!?]?$/i.test(text)){void talk(text);return;}
 if(selectedGuide){void talk(text,selectedGuide);return;}
 const value=text.toLowerCase();
 const claude=text.match(/^(?:pakai|gunakan) claude(?:\s*:\s*([\s\S]*))?$/i);
 if(claude){startClaude(text,claude[1]?.trim());return;}
 if(!attachedCount()&&!convo.some(turn=>turn.view===mode)){
  const obby=localShiroObby(text);
  if(obby){line("user",text);prompt.value="";const reply=line("assistant",obby);appendReplyActions(reply,text,obby,true);saveTurn(mode,text,obby,[]);convo.push({role:"user",content:text,view:mode},{role:"assistant",content:obby.slice(0,1600),view:mode});return;}
 }
 const research=attachedCount()?null:researchRequest(text);
 if(research){if(window.ShiroSettings?.searchEnabled()===false){line("assistant","Pencarian sumber publik dinonaktifkan di Pengaturan.");return;}void runResearch(text,research);return;}
 if(!attachedCount()&&musicRequest(text)){runMusic(text);return;}
 if(!attachedCount()&&mp4Followup(text)){void runAnimation(text,{followup:true,exportNow:true});return;}
 if(animationMode||(!attachedCount()&&animationRequest(text)&&!(/\b(?:kode|script|source code)\b/i.test(text)&&!window.ShiroAnimation?.parse(text)?.ok))){void runAnimation(text,{exportNow:/\bmp4\b/i.test(text)});return;}
 if(!attachedCount()&&/^(?:(?:tolong|coba) )?(?:cek|periksa|lihat|uji) (?:(?:status|workflow) )?github[.!]?$/.test(value)){run("github");return;}
 if(!attachedCount()&&/^(?:(?:tolong|coba) )?(?:cek|periksa|lihat|uji) (?:status )?cloudflare[.!]?$/.test(value)){run("cloudflare");return;}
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

const skillDialog=$("#skill-dialog"),skillFilter=$("#skill-filter"),skillList=$("#skill-list"),skillStatus=$("#skill-list-status");
function setGuide(guide){
 selectedGuide=guide;
 $("#chosen-skill-name").textContent=guide?.name||"";
 $("#chosen-skill").hidden=!guide;
}
$("#clear-skill").addEventListener("click",()=>{if(!busy){setGuide(null);prompt.focus();}});
function skillListMessage(message){
 skillStatus.textContent=message;skillStatus.hidden=!message;
}
function drawSkills(){
 skillList.replaceChildren();
 if(!guideCatalog)return;
 const q=skillFilter.value.toLowerCase().trim();
 const matches=guideCatalog.filter(g=>(g.name+" "+g.description).toLowerCase().includes(q));
 skillListMessage(matches.length?"":"Nggak ada skill yang cocok.");
 for(const g of matches){
  const button=node("button","");button.type="button";button.append(node("strong",g.name),node("small",g.description));
  button.addEventListener("click",()=>{animationMode=false;setGuide(g);skillDialog.close();prompt.focus();});
  skillList.append(button);
 }
}
skillFilter.addEventListener("input",drawSkills);
$("#open-skills").addEventListener("click",async()=>{
 if(busy||skillDialog.open)return;
 skillFilter.value="";skillDialog.showModal();
 if(guideCatalog){drawSkills();return;}
 skillListMessage("Memuat pilihan…");
 try{
  const r=await fetch("/api/skills",{signal:AbortSignal.timeout(7000)});
  const x=await r.json();
  if(!r.ok||!Array.isArray(x.skills)||x.skills.length!==13||x.skills.some(g=>!g||typeof g.id!=="string"||!/^([a-z_]{2,45})$/.test(g.id)||typeof g.name!=="string"||typeof g.description!=="string"))throw Error("skills");
  guideCatalog=x.skills;drawSkills();
 }catch{skillListMessage("Daftar belum bisa dimuat. Tutup lalu buka lagi untuk mencoba.");}
});
