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
 const render=()=>{
  if(!gate){
   gate=document.createElement("div");
   gate.className="ary-ai-access-gate";gate.setAttribute("role","region");
   gate.setAttribute("aria-label","Akun ARYANZZ diperlukan");
   const card=document.createElement("section");card.className="ary-ai-access-card";
   const mark=document.createElement("span");mark.className="ary-ai-access-mark";mark.textContent="✦";
   const heading=document.createElement("h3");heading.textContent="Daftar akun untuk menggunakan ARYANZZ AI";
   const description=document.createElement("p");
   description.textContent="Chat AI dan analisis lampiran memerlukan akun. Buat TXT atau CSV di perangkatmu tanpa akun.";
   const register=document.createElement("button");register.type="button";register.textContent="Daftar akun";
   register.addEventListener("click",()=>window.ARYANZZAccount?.open?.("register"));
   const login=document.createElement("button");login.type="button";login.className="ary-ai-gate-login";login.textContent="Sudah punya akun? Masuk";
   login.addEventListener("click",()=>window.ARYANZZAccount?.open?.("login"));
   const local=document.createElement("button");
   local.type="button";local.className="ary-ai-gate-login";local.textContent="Buat file lokal";
   local.disabled=typeof window.ARYANZZFileWorkspace?.openLocal!=="function";
   if(local.disabled)document.addEventListener("aryanzz:local-file-ready",()=>{local.disabled=false;},{once:true});
   local.addEventListener("click",()=>window.ARYANZZFileWorkspace?.openLocal?.());
   card.append(mark,heading,description,register,login,local);gate.append(card);root.append(gate);
  }
  gate.hidden=registered();
  root.classList.toggle("ary-ai-registration-required",!registered());
  if(!gate.hidden){
   root.querySelector("#aryAiStatus")?.replaceChildren(document.createTextNode("Daftar atau masuk akun sebelum menggunakan AI."));
   const send=root.querySelector("#aryAiSend");if(send)send.disabled=true;
  }else{
   root.querySelector("#aryAiSend")?.removeAttribute("disabled");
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
