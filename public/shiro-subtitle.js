/* Explicit, client-only subtitle creation. Does not submit the AI form. */
(()=>{
"use strict";
if(document.documentElement.dataset.aryWorkspacePage!=="shiro")return;
const byId=id=>document.getElementById("aryShiroSubtitle"+id);
const dialog=byId(""),open=byId("Open"),input=byId("Input"),format=byId("Format"),output=byId("Result"),download=byId("Download"),status=byId("Status");
if(!dialog?.showModal||!open||!input||!format||!output||!download||!status)return;
const example="00:00.000 - 00:03.200 | Halo, selamat datang!\n00:03.500 - 00:06.000 | Mari kita mulai.";
const stamp="((?:\\d{2}:)?[0-5]\\d:[0-5]\\d(?:[.,]\\d{3})?)";
const linePattern=new RegExp("^\\s*"+stamp+"\\s*(?:-->|-)\\s*"+stamp+"\\s*\\|\\s*(.+?)\\s*$");
let generated=null,trigger=null;
function millis(value){
 const [main,fraction="000"]=value.split(/[.,]/);
 const seconds=main.split(":").reduce((sum,part)=>sum*60+Number(part),0);
 return seconds*1000+Number(fraction);
}
function renderStamp(ms,separator){
 const fixed=n=>String(n).padStart(2,"0");
 return fixed(Math.floor(ms/3600000))+":"+fixed(Math.floor(ms/60000)%60)+":"+fixed(Math.floor(ms/1000)%60)+separator+String(ms%1000).padStart(3,"0");
}
function invalidate(){
 generated=null;output.hidden=true;output.value="";download.disabled=true;status.textContent="";
}
function prepare(){
 invalidate();
 const lines=input.value.replace(/\r\n?/g,"\n").split("\n");
 const vtt=format.value==="vtt",separator=vtt?".":",";
 const blocks=[];let lastStart=-1;
 for(let i=0;i<lines.length;i++){
  if(!lines[i].trim())continue;
  const match=lines[i].match(linePattern);
  const problem=message=>{status.textContent="Baris "+(i+1)+": "+message;};
  if(!match||!match[3].trim()){problem("pakai format waktu mulai - waktu selesai | teks.");return;}
  if(blocks.length>=500){problem("maksimal 500 subtitle per file.");return;}
  const start=millis(match[1]),end=millis(match[2]);
  if(end<=start){problem("waktu selesai harus setelah waktu mulai.");return;}
  if(start<lastStart){problem("urutkan dari waktu mulai yang paling awal.");return;}
  const text=match[3].trim();
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)){problem("teks memuat karakter yang tidak didukung.");return;}
  if(!vtt&&/<[^>]+>/.test(text)){problem("pilih WebVTT jika teks memakai tanda < dan > sebagai pasangan.");return;}
  const caption=vtt?text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;"):text;
  blocks.push((vtt?"":blocks.length+1+"\n")+renderStamp(start,separator)+" --> "+renderStamp(end,separator)+"\n"+caption);
  lastStart=start;
 }
 if(!blocks.length){status.textContent="Isi minimal satu baris subtitle.";return;}
 generated={text:(vtt?"WEBVTT\n\n":"")+blocks.join("\n\n")+"\n\n",type:vtt?"text/vtt":"application/x-subrip",ext:vtt?"vtt":"srt"};
 output.value=generated.text;output.hidden=false;download.disabled=false;
 status.textContent=blocks.length+" subtitle siap diunduh.";
}
function show(button){
 if(dialog.open)return;
 trigger=button;dialog.showModal();input.focus();
}
open.hidden=false;
open.addEventListener("click",()=>{
 const plus=document.getElementById("aryAiComposerPlus");
 if(plus?.getAttribute("aria-expanded")==="true")plus.click();
 show(plus||open);
});
byId("Close").addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>{if(trigger?.isConnected)trigger.focus();trigger=null;});
byId("Example").addEventListener("click",()=>{
 if(input.value.trim())return;
 input.value=example;invalidate();input.focus();updateExample();
});
function updateExample(){byId("Example").disabled=!!input.value.trim();}
input.addEventListener("input",()=>{invalidate();updateExample();});
format.addEventListener("change",invalidate);
byId("Preview").addEventListener("click",prepare);
download.addEventListener("click",()=>{
 if(!generated)return;
 const url=URL.createObjectURL(new Blob([generated.text],{type:generated.type+";charset=utf-8"}));
 const link=document.createElement("a");link.href=url;link.download="shiro-subtitle."+generated.ext;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 status.textContent="File diserahkan ke browser untuk diunduh.";
});
function exposeGuestShortcut(){
 const card=document.querySelector("#aiStudio .ary-ai-access-inline .ary-ai-access-card");
 if(!card||card.querySelector("[data-ary-shiro-subtitle]"))return;
 const button=document.createElement("button");
 button.type="button";button.className="ary-ai-gate-login";button.textContent="Buat subtitle";
 button.dataset.aryShiroSubtitle="";button.addEventListener("click",()=>show(button));
 card.append(button);
}
const root=document.getElementById("aiStudio");
if(root){
 const observer=new MutationObserver(()=>{exposeGuestShortcut();if(root.querySelector(".ary-ai-access-inline [data-ary-shiro-subtitle]"))observer.disconnect();});
 observer.observe(root,{childList:true,subtree:true});
 exposeGuestShortcut();
}
})();
