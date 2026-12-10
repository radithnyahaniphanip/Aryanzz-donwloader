/* Local ARYANZZ file workspace: explicit user-initiated create/open/edit/export.
 * Local file bytes are in memory only. An attached excerpt stays available
 * across follow-up turns in this browser session until the user removes it.
 * File bytes are never stored in D1 message history.
 */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const panel=$("aryAiFileWorkspace"),input=$("aryAiFileName"),editor=$("aryAiFileContent"),
  state=$("aryAiFileStatus"),chip=$("aryAiFileChip");
 if(!panel||!input||!editor||!state||!chip)return;
 const maxImport=256000,maxAttach=12000;
 const extPattern=/\.(?:txt|md|csv|json|js|ts|py|java|html|css|xml|sql|log|ya?ml)$/i;
 let buffer=null,attached=false;
 const notify=(s,isError=false)=>{state.textContent=s;state.dataset.error=isError?"true":"false";};
 const safeName=name=>{
  const normalized=String(name||"").trim().split(/[\\/]/).at(-1)?.replace(/[^\w.()\- ]/g,"_").slice(0,100)||"";
  return extPattern.test(normalized)?normalized:"";
 };
 const close=()=>{panel.hidden=true;};
 const open=()=>{panel.hidden=false;editor.focus({preventScroll:true});};
 const sync=()=>{
  if(buffer){buffer.name=safeName(input.value)||buffer.name;buffer.content=editor.value;}
  chip.hidden=!attached;
  if(attached){
   chip.replaceChildren();
   const title=document.createElement("span");title.textContent="▤ "+buffer.name+" · "+buffer.content.length+" karakter siap dikirim";
   const remove=document.createElement("button");remove.type="button";remove.textContent="✕";
   remove.setAttribute("aria-label","Lepas file dari percakapan");
   remove.addEventListener("click",()=>{attached=false;sync();});
   chip.append(title,remove);
  }
 };
 function newFile(filename="dokumen.md",content=""){
  const name=safeName(filename)||"dokumen.md";
  buffer={name,content:String(content)};attached=false;
  input.value=buffer.name;editor.value=buffer.content;
  sync();notify("File disimpan sementara di editor browser. Klik Unduh untuk menyimpannya di perangkat.");open();
 }
 async function load(file){
  if(!file)return;
  if(!safeName(file.name))throw Error("Hanya file teks/kode TXT, MD, CSV, JSON, JS, TS, PY, HTML, CSS, XML, SQL, LOG atau YAML yang didukung.");
  if(file.size>maxImport)throw Error("File maksimal 250 KB untuk editor browser.");
  const raw=await file.text();
  newFile(file.name,raw);
  notify("File "+file.name+" dibuka. Edit bebas, lalu Lampirkan ke chat atau Unduh file hasilnya.");
 }
 function fromUpload(payload){
  // Stage the file locally; only the user's separate Send action may submit it.
  if(!payload||!payload.name||!payload.content)throw Error("File tidak bisa dianalisis.");
  buffer={name:payload.name,content:String(payload.content),
   mimeType:payload.mimeType||"text/plain",base64:payload.base64||""};
  input.value=buffer.name;editor.value=buffer.content;attached=true;sync();close();
  notify("File "+buffer.name+" siap. Tekan Kirim untuk mulai.");
  const prompt=$("aryAiPrompt");
  if(prompt&&!prompt.value.trim())
   prompt.value="Periksa file ini, jelaskan masalahnya dan perbaiki bagian yang diperlukan. Keluarkan isi file hasil revisi secara lengkap, bukan hanya saran.";
  prompt?.dispatchEvent(new Event("input",{bubbles:true}));
  document.dispatchEvent(new CustomEvent("aryanzz:file-ready",{detail:{name:buffer.name}}));
 }
 function fileResult(source,answer,card){
  if(!source||!answer||!card)return false;
  const text=String(answer||"");
  const sourceExt=source.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()||"txt";
  if(["pdf","docx","xlsx"].includes(sourceExt)&&window.ARYANZZAutoArtifacts?.create){
   // Office output is a NEW valid document reconstructed from AI revisions.
   // Never silently overwrite the uploaded file or claim original formulas/styles survive.
   const content=String(answer||"").trim();
   if(!content)return false;
   try{
    const blob=window.ARYANZZAutoArtifacts.create(content,sourceExt);
    const url=URL.createObjectURL(blob);
    const base=source.name.replace(/\.[^.]+$/,"").replace(/[^\w.-]/g,"_").slice(0,60)||"dokumen";
    const name=base+"-revisi."+sourceExt;
    const target=card.querySelector(".ary-ai-bubble")||card;
    const box=document.createElement("div");box.className="ary-ai-result-file";
    const title=document.createElement("strong");title.textContent="▤ Berkas revisi: "+name;
    const link=document.createElement("a");link.href=url;link.download=name;
    link.textContent="↓ Unduh "+sourceExt.toUpperCase()+" hasil revisi";link.className="ary-ai-download-link";
    const warning=document.createElement("small");
    warning.textContent="File asli tetap aman. Berkas baru dibuat dari teks revisi AI; gaya, grafik, rumus dan tata letak asli mungkin tidak dipertahankan.";
    box.append(title,link,warning);target.append(box);
    setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
    return true;
   }catch(error){notify("Berkas revisi belum dapat dibuat: "+String(error?.message||error),true);return false;}
  }
  const editorSource=window.ARYANZZParseApkSource?.parse?.(text);
  const recognized=editorSource&&!editorSource.errors?.length&&editorSource.source;
  const fenced=text.match(/\x60\x60\x60(?:[a-z0-9_-]+)?\s*\n([\s\S]*?)\n\x60\x60\x60/i);
  const preserve=["html","css","js","ts","py","java","json","csv","txt","md","xml","sql","yaml","yml","log"].includes(sourceExt);
  const ext=preserve?sourceExt:"md";
  const content=recognized&&(editorSource.language==="html"&&ext==="html"||
   editorSource.language==="python"&&ext==="py"||
   editorSource.language==="java"&&ext==="java")?editorSource.source:
   preserve&&fenced?fenced[1].trim():text;
  const base=source.name.replace(/\.[^.]+$/,"").replace(/[^\w.-]/g,"_").slice(0,60)||"dokumen";
  const name=base+"-revisi."+ext;
  const url=URL.createObjectURL(new Blob([content],{type:ext==="html"?"text/html":"text/plain;charset=utf-8"}));
  const bubble=card.querySelector(".ary-ai-bubble")||card;
  const box=document.createElement("div");box.className="ary-ai-result-file";
  const title=document.createElement("strong");title.textContent="▤ File hasil AI: "+name;
  const link=document.createElement("a");link.href=url;link.download=name;
  link.textContent="↓ Unduh file hasil revisi";link.className="ary-ai-download-link";
  const note=document.createElement("small");
  note.textContent=preserve?"Periksa hasil AI sebelum dipakai; file asli tidak diganti.":
   "Dokumen Office/PDF diekspor sebagai Markdown. Tata letak/rumus asli tidak otomatis dipertahankan.";
  box.append(title,link,note);bubble.append(box);
  setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
  return true;
 }
 function attach(){
  if(!buffer)return notify("Buat atau buka file terlebih dahulu.",true);
  sync();
  if(buffer.content.length<1||buffer.content.length>maxAttach)
   return notify("Lampiran AI harus 1–12.000 karakter. Untuk file lebih panjang, pilih potongan teks yang ingin diproses, atau edit lalu unduh secara lokal.",true);
  if(!safeName(input.value))return notify("Nama file memerlukan ekstensi teks/kode yang didukung.",true);
  buffer.name=safeName(input.value);attached=true;sync();close();
  const prompt=$("aryAiPrompt");
  if(prompt){if(!prompt.value.trim())prompt.value="Periksa dan perbaiki file terlampir. Berikan isi file versi lengkap dalam satu blok kode.";prompt.focus({preventScroll:true});}
  notify("Lampiran siap. Tekan Kirim di chat untuk memproses.");
 }
 function download(){
  if(!buffer)return notify("Belum ada file yang dibuat.",true);
  sync();
  const filename=safeName(input.value);
  if(!filename)return notify("Nama file harus mempunyai ekstensi yang didukung.",true);
  const mime=/\.html$/i.test(filename)?"text/html":/\.json$/i.test(filename)?"application/json":"text/plain";
  const uri=URL.createObjectURL(new Blob([buffer.content],{type:mime+";charset=utf-8"}));
  const link=document.createElement("a");link.href=uri;link.download=filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(uri),30000);
  notify("File "+filename+" dikirim ke unduhan browser.");
 }
 function applyAnswer(answer){
  const text=String(answer||"").trim();if(!text)return;
  const parsed=window.ARYANZZParseApkSource?.parse?.(text);
  if(parsed?.source&&!parsed.errors?.length){
   const ext=parsed.language==="java"?"java":parsed.language==="python"?"py":"html";
   newFile(buffer?.name&&buffer.name.endsWith("."+ext)?buffer.name:"aryanzz-kode."+ext,parsed.source);
  }else newFile("aryanzz-jawaban.md",text);
  notify("Hasil AI dimuat ke editor. Periksa kode dahulu, lalu unduh; file lama tidak ditimpa di perangkat.");
 }
 // Separate free editor: opening it never replaces a pending AI attachment,
 // sends a request, or routes the user's content into any executable format.
 const localTypes=Object.freeze({
  txt:{name:"catatan",content:"Catatan\n\n",hint:"Tulis atau tempel catatan.",mime:"text/plain;charset=utf-8"},
  csv:{name:"daftar",content:"Item;Jumlah;Catatan\nContoh;1;\n",hint:"Pisahkan kolom dengan titik koma (;) atau tempel tabel dari spreadsheet.",mime:"text/csv;charset=utf-8"}
 });
 const localDrafts={};
 let localEditor=null;
 function localFileBlob(format,content){
  if(format==="txt")return new Blob([content],{type:localTypes.txt.mime});
  // This local editor accepts plain delimited text, not spreadsheet formulas.
  // Quote each cell and neutralize formula sigils even after invisible prefixes.
  const rows=content.replace(/^\uFEFF/,"").split(/\r\n?|\n/);
  if(rows.at(-1)==="")rows.pop();
  const csv=rows.map(row=>row.split(row.includes("\t")?"\t":";").map(cell=>{
   const lead=cell.normalize("NFKC").replace(/^[\s\p{Cf}]*/u,"");
   const safe=/^[=+\-@]/.test(lead)?"'"+cell:cell;
   return '"'+safe.replace(/"/g,'""')+'"';
  }).join(",")).join("\r\n");
  return new Blob(["\uFEFF",csv,"\r\n"],{type:localTypes.csv.mime});
 }
 function openLocal(){
  if(!localEditor){
   const node=(tag,text)=>{const element=document.createElement(tag);if(text)element.textContent=text;return element;};
   const button=text=>{const element=node("button",text);element.type="button";return element;};
   const dialog=node("dialog");dialog.id="aryAiLocalFileWorkspace";dialog.setAttribute("aria-labelledby","aryAiLocalFileTitle");
   const header=node("header"),title=node("h2","Buat file lokal"),dismiss=button("Tutup");
   title.id="aryAiLocalFileTitle";header.append(title,dismiss);
   const formats=node("div");formats.className="ary-ai-local-file-formats";formats.setAttribute("role","group");formats.setAttribute("aria-label","Format file");
   const picks={txt:button("TXT"),csv:button("CSV")};formats.append(picks.txt,picks.csv);
   const name=node("input");name.id="aryAiLocalFileName";name.maxLength=60;name.autocomplete="off";name.spellcheck=false;
   const nameLabel=node("label","Nama file (tanpa ekstensi)");nameLabel.htmlFor=name.id;
   const content=node("textarea");content.id="aryAiLocalFileContent";content.maxLength=65000;
   const guide=node("p");guide.id="aryAiLocalFileGuide";content.setAttribute("aria-describedby",guide.id);
   const contentLabel=node("label","Isi file");contentLabel.htmlFor=content.id;
   const footer=node("footer"),save=button("Unduh TXT"),status=node("p");
   status.setAttribute("role","status");footer.append(save,status);
   dialog.append(header,formats,nameLabel,name,contentLabel,content,guide,footer);
   document.body.append(dialog);
   let format="txt";
   const remember=()=>{localDrafts[format]={name:name.value,content:content.value};};
   const render=next=>{
    format=next;
    const draft=localDrafts[format]||localTypes[format];
    name.value=draft.name;content.value=draft.content;guide.textContent=localTypes[format].hint;
    save.textContent="Unduh "+format.toUpperCase();status.textContent="";
    for(const key of Object.keys(picks))picks[key].setAttribute("aria-pressed",String(key===format));
   };
   for(const key of Object.keys(picks))picks[key].addEventListener("click",()=>{
    if(key!==format){remember();render(key);}
   });
   dismiss.addEventListener("click",()=>dialog.close());
   dialog.addEventListener("close",remember);
   save.addEventListener("click",()=>{
    remember();
    const base=String(name.value).trim().replace(/[^\p{L}\p{N}_ -]+/gu,"_").slice(0,60);
    if(!base||!content.value.trim()||content.value.length>65000){status.textContent="Isi nama dan teks file, maksimal 65.000 karakter.";return;}
    const filename=base+"."+format;
    const url=URL.createObjectURL(localFileBlob(format,content.value));
    const link=node("a");link.href=url;link.download=filename;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent=filename+" dikirim ke unduhan browser.";
   });
   render(format);localEditor=dialog;
  }
  if(!localEditor.open)localEditor.showModal();
 }
 const localTrigger=$("aryAiPlusNewFile");
 if(localTrigger){
  localTrigger.hidden=false;localTrigger.removeAttribute("aria-hidden");
  const label=localTrigger.querySelector("span");if(label)label.textContent="Buat file lokal";
  localTrigger.addEventListener("click",()=>{const menu=$("aryAiComposerPlusMenu");if(menu)menu.hidden=true;$("aryAiComposerPlus")?.setAttribute("aria-expanded","false");openLocal();});
 }
 $("aryAiPlusEditFile")?.addEventListener("click",()=>{if(!buffer)newFile();else open();$("aryAiComposerPlusMenu").hidden=true;});
 $("aryAiFileClose")?.addEventListener("click",close);
 $("aryAiFileCreate")?.addEventListener("click",()=>newFile());
 $("aryAiFileAttach")?.addEventListener("click",attach);
 $("aryAiFileDownload")?.addEventListener("click",download);
 input.addEventListener("input",sync);editor.addEventListener("input",()=>{
  if(attached&&editor.value.length>maxAttach)attached=false;
  sync();
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!panel.hidden)close();});
 window.ARYANZZFileWorkspace=Object.freeze({
  load,newFile,applyAnswer,open,openLocal,fromUpload,fileResult,current:()=>attached&&buffer?{name:buffer.name,content:buffer.content,mimeType:buffer.mimeType||"text/plain",...(buffer.base64?{base64:buffer.base64}:{})}:null,
  clear:()=>{attached=false;sync();}
 });
 document.dispatchEvent(new Event("aryanzz:local-file-ready"));
})();
