/* A guest ID is NOT a registered account. Public downloader stays accessible,
 * but the ARYANZZ AI workspace requires a server-backed registered session. */
(()=>{
 "use strict";
 const root=document.getElementById("aiStudio");
 if(!root)return;
 let gate=null;
 const registered=()=>{
  const user=window.aryanzzAuthUser;
  return !!user&&user.role!=="guest"&&user.guest!==true&&user.localOnly!==true;
 };
 root.querySelector("#aryAiForm")?.addEventListener("submit",event=>{
  if(!registered()){event.preventDefault();event.stopImmediatePropagation();}
 },true);
 const render=()=>{
  if(!gate){
   gate=document.createElement("div");
   gate.className="ary-ai-access-gate";gate.setAttribute("role","region");
   gate.setAttribute("aria-label","Akun ARYANZZ diperlukan");
   const card=document.createElement("section");card.className="ary-ai-access-card";
   const mark=document.createElement("span");mark.className="ary-ai-access-mark";mark.textContent="✦";
   const heading=document.createElement("h3");heading.textContent="Masuk untuk mulai chat";
   const description=document.createElement("p");
   description.textContent="Kamu bisa melihat tampilan Shiro dan membuat file lokal tanpa akun.";
   const register=document.createElement("button");register.type="button";register.textContent="Daftar akun";
   register.addEventListener("click",()=>window.ARYANZZAccount?.open?.("register"));
   const login=document.createElement("button");login.type="button";login.className="ary-ai-gate-login";login.textContent="Masuk";
   login.addEventListener("click",()=>window.ARYANZZAccount?.open?.("login"));
   const local=document.createElement("button");
   local.type="button";local.className="ary-ai-gate-login";local.textContent="Buat file lokal";
   local.disabled=typeof window.ARYANZZFileWorkspace?.openLocal!=="function";
   if(local.disabled)document.addEventListener("aryanzz:local-file-ready",()=>{local.disabled=false;},{once:true});
   local.addEventListener("click",()=>window.ARYANZZFileWorkspace?.openLocal?.());
   card.append(mark,heading,description,login,register,local);gate.append(card);
   const routeShell=document.documentElement.dataset.aryWorkspacePage==="shiro";
   if(routeShell){
    gate.classList.add("ary-ai-access-inline");
    const composer=root.querySelector(".ary-ai-bottom");
    if(composer)composer.prepend(gate);else root.append(gate);
   }else root.append(gate);
  }
  gate.hidden=registered();
  root.classList.toggle("ary-ai-registration-required",!registered());
  if(!gate.hidden){
   root.querySelector("#aryAiStatus")?.replaceChildren(document.createTextNode("Daftar atau masuk akun sebelum menggunakan AI."));
   const send=root.querySelector("#aryAiSend");if(send)send.disabled=true;
  }else{
   if(!root.classList.contains("ai-generating"))root.querySelector("#aryAiSend")?.removeAttribute("disabled");
  }
 };
 // Guest bootstrap may run after auth initialization; listen to both.
 window.addEventListener("aryanzz:auth-change",()=>{const wasLocked=!!gate&&!gate.hidden;render();
  if(wasLocked&&registered()&&root.classList.contains("active")){
   document.dispatchEvent(new CustomEvent("aryanzz:panel-opened",{detail:{panelId:"aiStudio"}}));
  }
 });
 document.addEventListener("aryanzz:guest-ready",render);
 document.addEventListener("aryanzz:panel-opened",event=>{
  if(event.detail?.panelId==="aiStudio")render();
 });
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",render,{once:true});
 else render();
})();
