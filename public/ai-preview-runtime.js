/* Shared preview diagnostics. Does not grant same-origin access to untrusted code. */
(function(global){"use strict";
 const runtimeScript=String.raw`
 (()=>{
  "use strict";
  function warn(message){
   if(!document.body)return;
   let panel=document.getElementById("aryPreviewRuntimeWarning");
   if(!panel){
    panel=document.createElement("div");panel.id="aryPreviewRuntimeWarning";
    panel.setAttribute("role","alert");
    panel.style.cssText="position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483646;background:#531a24;color:#fff;border:1px solid #ec8fa5;border-radius:10px;padding:12px;font:12px/1.5 system-ui;max-height:45vh;overflow:auto;white-space:pre-wrap";
    document.body.append(panel);
   }
   panel.textContent="Preview gagal menjalankan kode: "+String(message||"error").slice(0,380)+".\nPeriksa kode JavaScript, elemen HTML, dan file eksternal.";
  }
  window.addEventListener("error",e=>{
   if(e.target&&e.target!==window&&/^(SCRIPT|LINK|IMG)$/.test(e.target.tagName||"")){
    const address=e.target.src||e.target.href||"aset eksternal";
    warn("Gagal memuat "+address);return;
   }
   warn(e.message||"Runtime JavaScript error");
  },true);
  window.addEventListener("unhandledrejection",e=>{
   warn(e.reason?.message||e.reason||"Promise rejected");
  });
  window.addEventListener("load",()=>{
   setTimeout(()=>{
    if(!document.body||document.getElementById("aryPreviewRuntimeWarning"))return;
    const visible=[...document.body.querySelectorAll("*")].filter(el=>{
     if(["SCRIPT","STYLE","LINK","META","TITLE","BR"].includes(el.tagName))return false;
     const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
     return rect.width>1&&rect.height>1&&style.display!=="none"&&style.visibility!=="hidden";
    });
    if(!visible.length)warn("Tidak ada komponen HTML yang terlihat. Kode mungkin hanya berisi CSS/JavaScript atau belum lengkap");
   },850);
  });
 })();
 `;
 function prepare(value){
  const source=String(value||"");
  if(!source.trim())return source;
  const injection="<script>"+runtimeScript+"</"+"script>";
  if(/<head\b[^>]*>/i.test(source))return source.replace(/<head\b[^>]*>/i,m=>m+injection);
  if(/<body\b[^>]*>/i.test(source))return source.replace(/<body\b[^>]*>/i,m=>m+injection);
  if(/<html\b[^>]*>/i.test(source))return source.replace(/<html\b[^>]*>/i,m=>m+"<head>"+injection+"</head>");
  return injection+source;
 }
 global.ARYANZZPreviewRuntime=Object.freeze({prepare});
})(typeof window!=="undefined"?window:globalThis);
