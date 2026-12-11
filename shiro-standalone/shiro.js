"use strict";
const $=s=>document.querySelector(s);
const modes=[...document.querySelectorAll("[data-mode]")],feed=$("#feed"),welcome=$("#welcome"),prompt=$("#prompt"),status=$("#status"),dialog=$("#connections");
const titles={github:"Cek GitHub",cloudflare:"Cek Cloudflare"};
const historyKey="shiro-public-task-v1";
let mode="chat", busy=false;
function setMode(next){
 mode=next;
 for(const b of modes)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
 $("#shortcuts").hidden=mode!=="tasks";
 prompt.placeholder=mode==="tasks"?"Contoh: cek GitHub":"Tanya Shiro…";
 status.textContent=mode==="tasks"?"Cek status tanpa mengubah proyek.":"Obrolan AI belum tersambung. Tugas bisa dicoba sekarang.";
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
async function run(kind){
 if(busy||!titles[kind])return;
 setMode("tasks");prompt.value="";
 if(dialog.open)dialog.close();
 busy=true;$("#send").disabled=$("#new").disabled=true;
 for(const b of document.querySelectorAll("[data-task]"))b.disabled=true;
 const ui=card(kind);status.textContent="Pemeriksaan berjalan…";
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
for(const b of modes)b.addEventListener("click",()=>{if(!busy)setMode(b.dataset.mode);});
for(const b of document.querySelectorAll("[data-task]"))b.addEventListener("click",()=>run(b.dataset.task));
for(const id of ["#plus","#tools"])$(id).addEventListener("click",()=>{if(!dialog.open)dialog.showModal();});
$("#new").addEventListener("click",()=>{
 feed.replaceChildren();feed.hidden=true;welcome.hidden=false;prompt.value="";
 try{sessionStorage.removeItem(historyKey);}catch{}
 setMode("chat");
});
$("#compose").addEventListener("submit",e=>{
 e.preventDefault();
 const value=prompt.value.trim().toLowerCase();
 if(/^(?:cek|periksa|lihat|uji) (?:status )?github[.!]?$/.test(value)){run("github");return;}
 if(/^(?:cek|periksa|lihat|uji) (?:status )?cloudflare[.!]?$/.test(value)){run("cloudflare");return;}
 status.textContent=mode==="chat"?"Model obrolan belum tersambung. Coba mode Tugas.":"Yang tersedia sekarang: cek GitHub atau cek Cloudflare.";
});
try{
 const saved=JSON.parse(sessionStorage.getItem(historyKey)||"null");
 if(Object.hasOwn(titles,saved?.kind)&&validResult(saved.result,saved.kind)){
  setMode("tasks");finish(card(saved.kind),saved.result);status.textContent="Ini hasil terakhir di tab ini.";
 }
}catch{}
