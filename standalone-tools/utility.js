/* Reuse the actual browser-local PDF, QR, password and hash implementations. */
(()=>{'use strict';const id=document.body.dataset.utility,$=s=>document.getElementById(s);
 const art=$('heroArt');if(art){const c=art.querySelector('.ary-tool-cover')||document.createElement('span');c.classList.add('ary-tool-cover');c.setAttribute('aria-hidden','true');c.dataset.coverScene=id;if(!c.isConnected)art.append(c);window.ARYANZZModelCovers?.enhance(c,id);window.ARYANZZSemanticScenes?.attach?.(c,id)}
 // Never copy a previous password or text output after inputs change.
 if(id==='securityTools'){const len=$('passwordLength'),out=$('passwordOutput'),copy=$('passwordCopy');len.addEventListener('input',()=>{out.value='';copy.disabled=true;$('passwordMsg').textContent=''});$('passwordBtn').addEventListener('click',()=>{copy.disabled=!out.value})}
 if(id==='pdfTools'){const input=$('textInput'),mode=$('textMode'),out=$('textOutput'),copy=$('textCopy');const clear=()=>{out.value='';copy.disabled=true;$('textMsg').textContent=''};input.addEventListener('input',clear);mode.addEventListener('change',clear);$('textConvert').addEventListener('click',()=>{copy.disabled=!out.value})}
})();
