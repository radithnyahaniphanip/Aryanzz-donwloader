"use strict";
const $=s=>document.querySelector(s);
const modes=[...document.querySelectorAll("[data-mode]")],feed=$("#feed"),welcome=$("#welcome"),prompt=$("#prompt"),status=$("#status"),dialog=$("#connections");
const titles={github:"Cek GitHub",cloudflare:"Cek Cloudflare"};
const historyKey="shiro-public-task-v1";
let mode="chat", busy=false, chatActive=null, jobsActive=false;
const visibleTasks=new Map(),polling=new Set();
const convo=[];
function chatCaption(){return chatActive===null?"Memeriksa kesiapan obrolan…":chatActive?"Uji AI terbatas. Pesan dikirim ke Cloudflare.":"Model obrolan belum tersedia. Tugas bisa dipakai.";}
function setMode(next){
 mode=next;
 for(const b of modes)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
 $("#shortcuts").hidden=mode!=="tasks";
 prompt.placeholder=mode==="tasks"?"Contoh: cek GitHub":"Tanya Shiro…";
 status.textContent=mode==="tasks"?"Cek status tanpa mengubah proyek.":chatCaption();
}
function node(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function card(kind){
 welcome.hidden=true;feed.hidden=false;
 const root=node("article","");root.className="task";
 const heading=node("h2",titles[kind]),list=node("ol",""),
 accepted=node("li","Permintaan diterima."),check=node("li","Menghubungi "+(kind==="github"?"GitHub":"website di Cloudflare")+"…"),record=node("li","Menunggu hasil dari sumber.");
 check.dataset.state=record.dataset.state="pending";list.append(accepted,check,record);root.append(heading,list);feed.append(root);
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
  for(const t of [...x.tasks].reverse()){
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
  visibleTasks.set(x.task.id,ui);showJob(x.task,ui);void pollJob(x.task.id,ui);
  try{localStorage.setItem("shiro-last-mode","tasks");}catch{}
  status.textContent="Diterima server. Kamu boleh tutup tab.";
 }catch(e){finish(ui,{ok:false,summary:String(e.message||"Tugas belum diterima.").slice(0,300)});}
 finally{
  busy=false;$("#send").disabled=$("#new").disabled=false;
  for(const b of document.querySelectorAll("[data-task]"))b.disabled=false;
 }
}
async function run(kind){
 if(busy||!titles[kind])return;
 setMode("tasks");prompt.value="";
 if(dialog.open)dialog.close();
 busy=true;$("#send").disabled=$("#new").disabled=true;
 for(const b of document.querySelectorAll("[data-task]"))b.disabled=true;
 const ui=card(kind);status.textContent="Pemeriksaan berjalan…";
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
 for(const b of document.querySelectorAll("[data-task]"))b.disabled=false;
 status.textContent=result.ok?"Pemeriksaan selesai. Lihat buktinya di atas.":"Pemeriksaan belum berhasil.";
 ui.root.scrollIntoView({block:"nearest"});
}
for(const b of modes)b.addEventListener("click",()=>{
 if(busy)return;setMode(b.dataset.mode);
 try{localStorage.setItem("shiro-last-mode",mode);}catch{}
 if(mode==="tasks"&&jobsActive)void restoreJobs();
});
for(const b of document.querySelectorAll("[data-task]"))b.addEventListener("click",()=>run(b.dataset.task));
for(const id of ["#plus","#tools"])$(id).addEventListener("click",()=>{if(!dialog.open)dialog.showModal();});
$("#new").addEventListener("click",()=>{
 feed.replaceChildren();feed.hidden=true;welcome.hidden=false;prompt.value="";convo.length=0;
 try{sessionStorage.removeItem(historyKey);localStorage.removeItem("shiro-last-mode");}catch{}
 visibleTasks.clear();
 setMode("chat");
});
function line(role,text){
 welcome.hidden=true;feed.hidden=false;
 const item=node("article","");item.className="chat-line";item.dataset.role=role;
 item.append(node("strong",role==="user"?"Kamu":"Shiro"),node("p",text));feed.append(item);
 item.scrollIntoView({block:"nearest"});return item;
}
function modelHistory(){
 const h=convo.slice(-6);
 while(h.length&&new TextEncoder().encode(h.map(t=>t.content).join("")+prompt.value.trim()).byteLength>4800)h.splice(0,2);
 return h;
}
async function talk(value){
 if(busy)return;
 if(!chatActive){status.textContent=chatCaption();return;}
 const history=modelHistory();
 busy=true;$("#send").disabled=$("#new").disabled=true;
 for(const b of document.querySelectorAll("[data-task]"))b.disabled=true;
 prompt.value="";line("user",value);
 const pending=line("assistant","Sedang menyiapkan jawaban…");pending.setAttribute("aria-busy","true");
 status.textContent="Menunggu model Cloudflare…";
 try{
  const r=await fetch("/api/chat",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:value,history}),signal:AbortSignal.timeout(33000)});
  const x=await r.json();
  if(!r.ok||x.ok!==true||typeof x.answer!=="string"||!x.answer.trim()){
   pending.querySelector("p").textContent=typeof x.summary==="string"?x.summary:"Belum ada jawaban dari model.";
   prompt.value=value;
  }else{
   pending.querySelector("p").textContent=x.answer;
   if(navigator.clipboard){
    const copy=node("button","Salin jawaban");copy.type="button";copy.className="copy-reply";
    copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(x.answer);copy.textContent="Disalin";}catch{copy.textContent="Tidak bisa menyalin";}});
    pending.append(copy);
   }
   convo.push({role:"user",content:value},{role:"assistant",content:x.answer.slice(0,1600)});
   if(convo.length>6)convo.splice(0,convo.length-6);
  }
 }catch{pending.querySelector("p").textContent="Koneksi terputus. Pesan belum mendapat jawaban.";prompt.value=value;}
 finally{
  pending.removeAttribute("aria-busy");busy=false;$("#send").disabled=$("#new").disabled=false;
  for(const b of document.querySelectorAll("[data-task]"))b.disabled=false;
  status.textContent=chatCaption();pending.scrollIntoView({block:"nearest"});
 }
}
fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(x=>{chatActive=x.chat===true;jobsActive=x.backgroundTasks===true;
 if(jobsActive){try{if(localStorage.getItem("shiro-last-mode")==="tasks"){setMode("tasks");void restoreJobs();}}catch{}}
 if(mode==="chat"&&!busy)status.textContent=chatCaption();}).catch(()=>{chatActive=false;if(mode==="chat"&&!busy)status.textContent=chatCaption();});
$("#compose").addEventListener("submit",e=>{
 e.preventDefault();
 const text=prompt.value.trim();if(!text||busy)return;
 const value=text.toLowerCase();
 if(/^(?:cek|periksa|lihat|uji) (?:status )?github[.!]?$/.test(value)){run("github");return;}
 if(/^(?:cek|periksa|lihat|uji) (?:status )?cloudflare[.!]?$/.test(value)){run("cloudflare");return;}
 if(mode==="chat"){void talk(text);return;}
 status.textContent="Yang tersedia sekarang: cek GitHub atau cek Cloudflare.";
});
try{
 const saved=JSON.parse(sessionStorage.getItem(historyKey)||"null");
 if(Object.hasOwn(titles,saved?.kind)&&validResult(saved.result,saved.kind)){
  setMode("tasks");finish(card(saved.kind),saved.result);status.textContent="Ini hasil terakhir di tab ini.";
 }
}catch{}
