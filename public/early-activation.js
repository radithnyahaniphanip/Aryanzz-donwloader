(()=>{
 const title=document.getElementById("downloadTitleMode");
 const status=document.getElementById("aryTitleActivationStatus");
 const retry=document.getElementById("aryTitleRetry");
 if(!title||!status||!retry)return;
 const waitMs=8000;
 let waitTimer=null,retryTimer=null,assetFailed=false,retryStarted=false,retryLoading=false;
 const pending=()=>title.dataset.controlReady!=="true"&&title.dataset.pendingActivation==="true";
 const clearWait=()=>{if(waitTimer!==null){clearTimeout(waitTimer);waitTimer=null;}};
 const showRecovery=()=>{
  clearWait();
  if(!pending()){retry.hidden=true;return;}
  status.hidden=false;
  status.textContent=retryLoading?"Mencoba memuat Cari judul lagi…":assetFailed
   ?"Cari judul belum bisa dimuat. Tempel tautan tetap bisa digunakan. Simpan pekerjaanmu sebelum memuat ulang halaman."
   :"Cari judul lebih lama dari biasanya. Kamu bisa menunggu atau memakai Tempel tautan. Simpan pekerjaanmu jika ingin memuat ulang halaman.";
  retry.hidden=!assetFailed||retryStarted;
 };
 // Only a failed request for this page's exact title controller permits retry.
 window.addEventListener("error",event=>{
  const controller=document.getElementById("aryTitleController");
  if(!controller||event.target!==controller)return;
  assetFailed=true;
  showRecovery();
 },true);
 retry.addEventListener("click",()=>{
  if(!pending()||!assetFailed||retryStarted)return;
  const original=document.getElementById("aryTitleController");
  if(!original)return;
  let source;
  try{source=new URL(original.getAttribute("src"),location.href);}catch{return;}
  if(source.origin!==location.origin||source.pathname!=="/v674.js"||!source.searchParams.get("v")||source.searchParams.size!==1)return;
  retryStarted=true;
  retryLoading=true;
  title.dataset.recoveringActivation="true";
  showRecovery();
  const script=document.createElement("script");
  script.src=source.href;
  const settled=()=>{
   clearWait();clearTimeout(retryTimer);retryLoading=false;
   if(title.dataset.controlReady==="true"){retry.hidden=true;return;}
   delete title.dataset.recoveringActivation;
   showRecovery();
  };
  script.addEventListener("load",settled,{once:true});
  script.addEventListener("error",settled,{once:true});
  document.head.append(script);
  retryTimer=setTimeout(()=>{
   if(!retryLoading)return;
   retryLoading=false;
   showRecovery();
  },waitMs);
 });
 title.parentElement.addEventListener("click",event=>{
  if(title.dataset.controlReady==="true")return;
  const id=event.target.closest?.("button")?.id;
  if(id==="downloadTitleMode"){
   if(pending())return; // Repeated taps do not extend the waiting state.
   title.dataset.pendingActivation="true";
   if(assetFailed){showRecovery();return;}
   status.hidden=false;
   status.textContent="Menyiapkan Cari judul…";
   waitTimer=setTimeout(showRecovery,waitMs);
  }else if(id==="downloadLinkMode"||id==="downloadPlaylistMode"){
   clearWait();
   delete title.dataset.pendingActivation;
   retry.hidden=true;
   status.hidden=true;
   status.textContent="";
  }
 });
})();

(() => {
  const button=document.getElementById("analyze"), input=document.getElementById("url");
  const status=document.getElementById("linkMediaKindHelp");
  if(!button||!input)return;
  let pending=null, timer=null;
  const originalStatus=status?.textContent;
  const capture=event=>{
    event.preventDefault();event.stopImmediatePropagation();
    pending={value:input.value};
    if(status)status.textContent="Memuat pemeriksa tautan…";
    if(timer===null)timer=setTimeout(()=>{
      if(status)status.textContent="Pemeriksa belum termuat. Jika tidak segera mulai, muat ulang halaman dan coba lagi.";
    },15000);
  };
  const onEnter=event=>{if(event.key==="Enter"&&!event.isComposing)capture(event);};
  button.addEventListener("click",capture,{capture:true});
  input.addEventListener("keydown",onEnter,{capture:true});
  button.aryanzzTakePendingAnalysis=()=>{
    button.removeEventListener("click",capture,{capture:true});
    input.removeEventListener("keydown",onEnter,{capture:true});
    clearTimeout(timer);
    if(pending&&status)status.textContent=originalStatus;
    return pending?.value===input.value?pending:null;
  };
})();
