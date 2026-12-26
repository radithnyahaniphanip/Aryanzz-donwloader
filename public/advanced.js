(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const API = (window.ARYANZZ_API_BASE || location.origin).replace(/\/$/,"");
  const fmtSize = n => n ? (n/1048576).toFixed(2)+" MB" : "Ukuran tidak diketahui";
  function notify(message){const box=$("advancedNotice");if(box){box.hidden=false;box.textContent=message;}}
  function setPanel(id){
    document.body.dataset.view=id?"tool":"home";
    document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===id));
    document.querySelectorAll("[data-nav]").forEach(b=>b.classList.toggle("active",b.dataset.nav===id||(!id&&b.dataset.nav==="home")));
    (id?$("toolsArea"):$("home"))?.scrollIntoView({behavior:"smooth",block:"start"});
  }
  if(!document.querySelector('script[src*="v15.js"]'))document.querySelectorAll("[data-panel]").forEach(b=>b.addEventListener("click",()=>setPanel(b.dataset.panel)));
  function triggerSave(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  // V4: browser-local image compression; image bytes never leave this device.
  $("compressBtn")?.addEventListener("click",async()=>{
    const file=$("imageFile").files[0],out=$("compressResult");if(!file){out.textContent="Pilih gambar terlebih dahulu.";return;}
    try{const bitmap=await createImageBitmap(file);const max=Number($("imageMax").value)||1920,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);const type=$("imageFormat").value;const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,Number($("imageQuality").value)/100));if(!blob)throw new Error("Gagal mengolah gambar.");triggerSave(blob,"aryanzz-compressed."+(type==="image/webp"?"webp":"jpg"));out.textContent="Selesai. Ukuran awal "+fmtSize(file.size)+" · hasil "+fmtSize(blob.size)+". Pemrosesan dilakukan di perangkat.";}catch(e){out.textContent=e.message;}
  });
  $("imageQuality")?.addEventListener("input",e=>{$("imageQualityVal").textContent=e.target.value+"%";});
  // V4: password generator and text utilities.
  $("passwordBtn")?.addEventListener("click",()=>{const n=Number($("passwordLength").value);if(!Number.isInteger(n)||n<8||n>64){$("passwordMsg").textContent="Pilih panjang 8–64 karakter.";return}if(!globalThis.crypto?.getRandomValues){$("passwordMsg").textContent="Web Crypto tidak tersedia.";return}const groups=["ABCDEFGHJKLMNPQRSTUVWXYZ","abcdefghijkmnopqrstuvwxyz","23456789","!@#$%&*_-+"],chars=groups.join("");const randomIndex=len=>{const limit=256-(256%len),buf=new Uint8Array(1);do{crypto.getRandomValues(buf)}while(buf[0]>=limit);return buf[0]%len};const out=groups.map(g=>g[randomIndex(g.length)]);while(out.length<n)out.push(chars[randomIndex(chars.length)]);for(let i=out.length-1;i>0;i--){const j=randomIndex(i+1);[out[i],out[j]]=[out[j],out[i]]}$("passwordOutput").value=out.join("");$("passwordMsg").textContent="Password acak berhasil dibuat.";});
  $("passwordCopy")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("passwordOutput").value);$("passwordMsg").textContent="Password disalin.";window.ARYANZZGlassCopySuccess?.($("passwordCopy"));}catch{$("passwordMsg").textContent="Salin manual dari kolom password.";}});
  $("textConvert")?.addEventListener("click",()=>{const t=$("textInput").value,mode=$("textMode").value;const result=mode==="upper"?t.toUpperCase():mode==="lower"?t.toLowerCase():mode==="title"?t.toLowerCase().replace(/\b\p{L}/gu,c=>c.toUpperCase()):mode==="trim"?t.split("\n").map(x=>x.trim()).join("\n"):t.replace(/\s+/g," ").trim();$("textOutput").value=result;});
  $("textCopy")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("textOutput").value);$("textMsg").textContent="Teks disalin.";window.ARYANZZGlassCopySuccess?.($("textCopy"));}catch{$("textMsg").textContent="Salin manual dari hasil.";}});
  // Both libraries are shipped from the same origin; no file or QR content is sent to a third party.
  const localLibs=new Map();
  async function localLib(name,path){
    if(window[name])return window[name];
    if(!localLibs.has(name))localLibs.set(name,new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=path;script.onload=()=>window[name]?resolve(window[name]):reject(new Error("Pustaka lokal tidak tersedia."));script.onerror=()=>reject(new Error("Pustaka lokal gagal dimuat."));document.head.append(script)}).catch(e=>{localLibs.delete(name);throw e}));
    return localLibs.get(name);
  }
  const pdfLib=()=>localLib("PDFLib","/vendor/pdf-lib-1.17.1/pdf-lib.min.js");
  const pdfStatus=message=>{const e=$("pdfStatus");if(e)e.textContent=message;else notify(message)};
  const qrStatus=message=>{const e=$("qrStatus");if(e)e.textContent=message;};
  const fileLimit=60*1024*1024;
  async function pdfAction(id,run){const button=$(id);if(!button||button.disabled)return;button.disabled=true;pdfStatus("Memproses file di perangkat…");try{await run()}catch(e){pdfStatus(e.message||"Proses PDF gagal.")}finally{button.disabled=false}}
  function savePdf(data,name){triggerSave(new Blob([data],{type:"application/pdf"}),name)}
  function checkFiles(files){if(!files.length)throw new Error("Pilih file terlebih dahulu.");if(files.length>30||files.reduce((n,f)=>n+f.size,0)>fileLimit)throw new Error("Batas 30 file atau 60 MB per proses.")}
  $("imagePdfBtn")?.addEventListener("click",()=>pdfAction("imagePdfBtn",async()=>{
    const files=[...$("imagePdfFile").files];checkFiles(files);const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create();
    for(const file of files){
      const bitmap=await createImageBitmap(file);const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));const cv=document.createElement("canvas");cv.width=Math.max(1,Math.round(bitmap.width*scale));cv.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(bitmap,0,0,cv.width,cv.height);bitmap.close?.();
      const blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",.9));if(!blob)throw new Error("Gambar tidak dapat diproses.");const im=await doc.embedJpg(await blob.arrayBuffer());const landscape=im.width>im.height;const page=doc.addPage(landscape?[842,595]:[595,842]);const factor=Math.min((page.getWidth()-48)/im.width,(page.getHeight()-48)/im.height);const w=im.width*factor,h=im.height*factor;page.drawImage(im,{x:(page.getWidth()-w)/2,y:(page.getHeight()-h)/2,width:w,height:h});
    }
    savePdf(await doc.save(),"aryanzz-images.pdf");pdfStatus("PDF berhasil dibuat · "+doc.getPageCount()+" halaman.");
  }));
  $("pdfPrint")?.addEventListener("click",()=>pdfAction("pdfPrint",async()=>{
    const input=$("pdfText").value;if(!input.trim())throw new Error("Isi teks terlebih dahulu.");if(input.length>100000)throw new Error("Maksimal 100.000 karakter.");
    const {PDFDocument,StandardFonts,rgb}=await pdfLib(),doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);const fontSize=12,margin=42,maxWidth=595-2*margin;
    // Standard font is selectable when possible. For Unicode outside that font, use local canvas pages.
    let compatible=true;try{font.encodeText(input.replace(/[\r\n\t]/g," "))}catch{compatible=false}
    const wrap=(measure,width)=>{const lines=[];for(const paragraph of input.replace(/\r\n?/g,"\n").split("\n")){let line="";for(const ch of paragraph){if(measure(line+ch)>width&&line){lines.push(line);line=""}line+=ch==="\t"?"    ":ch}lines.push(line)}return lines};
    if(compatible){const lines=wrap(t=>font.widthOfTextAtSize(t,fontSize),maxWidth);let page,y;for(const line of lines){if(!page||y<margin){page=doc.addPage([595,842]);y=842-margin}page.drawText(line,{x:margin,y,size:fontSize,font,color:rgb(.08,.1,.14)});y-=17}}
    else{
      const cv=document.createElement("canvas");cv.width=1190;cv.height=1684;const ctx=cv.getContext("2d");ctx.font="24px Arial, sans-serif";const lines=wrap(t=>ctx.measureText(t).width,1022);for(let i=0;i<lines.length;i+=45){ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);ctx.font="24px Arial, sans-serif";ctx.fillStyle="#171c26";lines.slice(i,i+45).forEach((l,j)=>ctx.fillText(l,84,100+j*34));const blob=await new Promise(r=>cv.toBlob(r,"image/png"));const im=await doc.embedPng(await blob.arrayBuffer());doc.addPage([595,842]).drawImage(im,{x:0,y:0,width:595,height:842})}
    }
    savePdf(await doc.save(),"aryanzz-document.pdf");pdfStatus("PDF berhasil dibuat · "+doc.getPageCount()+" halaman"+(compatible?".":" · teks Unicode dirender sebagai gambar."));
  }));
  $("pdfMergeBtn")?.addEventListener("click",()=>pdfAction("pdfMergeBtn",async()=>{
    const files=[...$("pdfMergeFiles").files];checkFiles(files);if(files.length<2)throw new Error("Pilih minimal dua PDF.");
    const {PDFDocument}=await pdfLib(),out=await PDFDocument.create();for(const file of files){const d=await PDFDocument.load(await file.arrayBuffer());if(out.getPageCount()+d.getPageCount()>300)throw new Error("Maksimal 300 halaman.");const pages=await out.copyPages(d,d.getPageIndices());pages.forEach(p=>out.addPage(p))}
    savePdf(await out.save(),"aryanzz-merged.pdf");pdfStatus("PDF gabungan siap · "+out.getPageCount()+" halaman.");
  }));
  $("pdfSplitBtn")?.addEventListener("click",()=>pdfAction("pdfSplitBtn",async()=>{
    const file=$("pdfSplitFile").files[0];checkFiles(file?[file]:[]);const range=$("pdfSplitRange").value.trim(),{PDFDocument}=await pdfLib(),d=await PDFDocument.load(await file.arrayBuffer()),n=d.getPageCount(),selected=[];
    if(!range)throw new Error("Isi halaman, misalnya 2,1,4-6.");
    for(const term of range.split(",")){const m=/^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(term);if(!m)throw new Error("Format halaman tidak valid.");const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b<1||a>n||b>n)throw new Error("Halaman berada di luar rentang 1–"+n+".");for(let x=a;;x+=a<=b?1:-1){selected.push(x-1);if(selected.length>300)throw new Error("Maksimal 300 halaman.");if(x===b)break}}
    const out=await PDFDocument.create(),pages=await out.copyPages(d,selected);pages.forEach(p=>out.addPage(p));savePdf(await out.save(),"aryanzz-selected-pages.pdf");pdfStatus("PDF hasil urutan halaman siap · "+out.getPageCount()+" halaman.");
  }));
  let qrGeneration=0;
  $("qrText")?.addEventListener("input",()=>{qrGeneration++;$("qrCanvas").replaceChildren();$("qrDownload").disabled=true;qrStatus("");$("qrGenerate").disabled=false});
  $("qrGenerate")?.addEventListener("click",async()=>{
    const value=$("qrText").value,box=$("qrCanvas"),generation=++qrGeneration;$("qrDownload").disabled=true;box.replaceChildren();if(!value.trim()){qrStatus("Masukkan teks atau URL.");return;}$("qrGenerate").disabled=true;
    try{const QRCode=await localLib("QRCode","/vendor/qrcodejs-1.0.0/qrcode.min.js");if(generation!==qrGeneration)return;const temp=document.createElement("div");new QRCode(temp,{text:value,width:320,height:320,colorDark:"#07101e",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});const raw=temp.querySelector("canvas");if(!raw)throw new Error("Browser tidak mendukung canvas QR.");const c=document.createElement("canvas");c.width=c.height=400;const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,400,400);ctx.imageSmoothingEnabled=false;ctx.drawImage(raw,40,40,320,320);c.style.cssText="max-width:100%;height:auto;display:block";box.append(c);$("qrDownload").disabled=false;qrStatus("QR berhasil dibuat secara lokal.")}
    catch(e){if(generation===qrGeneration)qrStatus(e.message||"QR tidak dapat dibuat. Kurangi panjang teks.");}
    finally{if(generation===qrGeneration)$("qrGenerate").disabled=false}
  });
  $("qrDownload")?.addEventListener("click",()=>{const canvas=$("qrCanvas").querySelector("canvas");if(!canvas)return;canvas.toBlob(blob=>{if(blob)triggerSave(blob,"aryanzz-qr.png");else qrStatus("PNG gagal dibuat.")},"image/png")});
  const health=$("apiHealth");
  if(health)fetch(API+"/api/health").then(r=>r.json()).then(d=>{health.textContent=d.ok?"API tersedia · "+(d.version||"Worker"):"API tidak tersedia";health.className=d.ok?"status-ok":"status-warn";}).catch(()=>{health.textContent="API belum terhubung";health.className="status-warn";});
})();