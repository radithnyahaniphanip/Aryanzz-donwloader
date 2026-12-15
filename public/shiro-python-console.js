/* Experimental client-side Python console. No server execution.
 * The opaque-origin iframe has no access to Shiro's cookies or storage.
 * Only the pinned runtime CDN is allowed by its additional CSP.
 * This is not a hardened cloud sandbox; code consumes device resources.
 */
(function(root){
"use strict";
const BASE="https://cdn.jsdelivr.net/pyodide/v0.29.4/full/";
const MAX_CODE=20000,MAX_OUTPUT=16000;
let activeRun=false;
const workerSource=String.raw`
let started=false;
self.onmessage=async event=>{
 if(started)return;started=true;
 let output="",truncated=false;
 const append=value=>{
  const line=String(value)+"\n";
  const remaining=16000-output.length;
  if(line.length>remaining)truncated=true;
  if(remaining>0)output+=line.slice(0,remaining);
 };
 try{
  importScripts("https://cdn.jsdelivr.net/pyodide/v0.29.4/full/pyodide.js");
  const py=await loadPyodide({indexURL:"https://cdn.jsdelivr.net/pyodide/v0.29.4/full/",stdout:append,stderr:append});
  self.postMessage({kind:"ready"});
  const result=await py.runPythonAsync(event.data.code);
  if(result!==undefined){try{append(result);}finally{if(result&&typeof result.destroy==="function")result.destroy();}}
  self.postMessage({kind:"done",output,truncated});
 }catch(error){self.postMessage({kind:"error",output,truncated,error:String(error?.message||error).slice(0,2000)});}
};
`;
function frameDocument(){
 const policy="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: "+BASE+"; connect-src "+BASE+"; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
 const relay="("+function(source){
  "use strict";
  let used=false;
  addEventListener("message",event=>{
   if(used||event.source!==parent||event.data?.kind!=="start"||typeof event.data.code!=="string"||event.data.code.length>20000)return;
   used=true;
   const token=event.data.token;
   try{
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    const worker=new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage=e=>{
     const d=e.data;if(!d||!["ready","done","error"].includes(d.kind))return;
     parent.postMessage({token,kind:d.kind,output:String(d.output||"").slice(0,16000),error:String(d.error||"").slice(0,2000),truncated:!!d.truncated},"*");
     if(d.kind!=="ready")worker.terminate();
    };
    worker.onerror=()=>{worker.terminate();parent.postMessage({token,kind:"error",error:"Runtime Python gagal dimuat atau diblokir browser."},"*");};
    worker.postMessage({code:event.data.code});
   }catch{parent.postMessage({token,kind:"error",error:"Worker Python tidak tersedia pada browser ini."},"*");}
  });
 }.toString()+")("+JSON.stringify(workerSource).replace(/</g,"\\u003c")+");";
 return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>'+relay+'<\/script>';
}
function open(card,code){
 if(!card||typeof code!=="string"||!code.trim()||code.length>MAX_CODE)throw Error("Kode Python kosong atau melebihi 20.000 karakter.");
 if(card.querySelector(".ary-ai-python-console"))return;
 const panel=document.createElement("section");panel.className="ary-ai-generated-file ary-ai-python-console";
 const info=document.createElement("small");info.textContent="Eksperimental: Python lokal. Runtime diunduh dari jsDelivr, menggunakan data dan RAM perangkat. Tidak mengirim kode ke server Shiro. Jangan jalankan kode tidak tepercaya atau berisi rahasia.";
 const editor=document.createElement("textarea");editor.value=code;editor.rows=8;editor.maxLength=MAX_CODE;editor.setAttribute("aria-label","Kode Python yang akan dijalankan");editor.style.width="100%";
 const start=document.createElement("button");start.type="button";start.textContent="Unduh runtime & jalankan";
 const stop=document.createElement("button");stop.type="button";stop.textContent="Hentikan";stop.disabled=true;
 const output=document.createElement("pre");output.style.whiteSpace="pre-wrap";output.style.overflowWrap="anywhere";output.setAttribute("aria-live","polite");
 let cancel=null;
 start.onclick=()=>{
  if(cancel||!editor.value.trim()||editor.value.length>MAX_CODE)return;
  if(activeRun){output.textContent="Hentikan eksekusi Python lain terlebih dahulu.";return;}
  if(!confirm("Muat runtime Python dari jsDelivr dan jalankan kode di perangkat? Kode bisa menghabiskan memori. Periksa kode terlebih dahulu."))return;
  const codeSnapshot=editor.value;
  const frame=document.createElement("iframe");frame.hidden=true;frame.setAttribute("sandbox","allow-scripts");frame.referrerPolicy="no-referrer";frame.title="Runtime Python terisolasi";
  const token=crypto.randomUUID();let timer,finished=false;
  const finish=message=>{
   if(finished)return;finished=true;clearTimeout(timer);root.removeEventListener("message",receive);observer.disconnect();frame.remove();cancel=null;activeRun=false;editor.disabled=false;
   start.disabled=false;stop.disabled=true;output.textContent=String(message).slice(0,MAX_OUTPUT+2100);
  };
  const receive=event=>{
   if(event.source!==frame.contentWindow||event.origin!=="null"||event.data?.token!==token)return;
   const d=event.data;
   if(d.kind==="ready"){clearTimeout(timer);timer=setTimeout(()=>finish("Batas eksekusi 15 detik tercapai."),15000);output.textContent="Python berjalan…";return;}
   if(!["done","error"].includes(d.kind))return;
   finish((d.kind==="error"?"Gagal: "+String(d.error||"")+"\n":"Eksekusi selesai.\n")+String(d.output||"")+(d.truncated?"\n[Output dibatasi]":""));
  };
  const observer=new MutationObserver(()=>{if(!panel.isConnected)finish("Eksekusi dihentikan.");});
  observer.observe(document.body,{childList:true,subtree:true});
  cancel=()=>finish("Eksekusi dihentikan pengguna.");
  activeRun=true;editor.disabled=true;start.disabled=true;stop.disabled=false;output.textContent="Memuat runtime Python…";
  root.addEventListener("message",receive);
  timer=setTimeout(()=>finish("Runtime tidak siap dalam 90 detik."),90000);
  frame.onload=()=>{if(!finished)frame.contentWindow?.postMessage({kind:"start",token,code:codeSnapshot},"*");};
  frame.srcdoc=frameDocument();panel.append(frame);
 };
 stop.onclick=()=>cancel?.();
 panel.append(info,editor,start,stop,output);card.append(panel);
}
root.ShiroPythonConsole=Object.freeze({open});
})(window);
