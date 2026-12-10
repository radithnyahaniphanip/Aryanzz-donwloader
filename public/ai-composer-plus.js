/* Chat-first ARYANZZ composer: actual browser files/camera are user-selected.
   Images are sent only after Send is pressed; text files are inserted as text.
   Third-party plugins cannot run without separate OAuth. */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 let photos=[];
 const menu=$("aryAiComposerPlusMenu"),button=$("aryAiComposerPlus"),composer=$("aryAiPrompt");
 if(!menu||!button||!composer)return;
 const chip=$("aryAiAttachmentChip");
 const close=()=>{
  menu.hidden=true;button.setAttribute("aria-expanded","false");
  const sub=$("aryAiThinkingPanel");if(sub)sub.hidden=true;
 };
 const toggle=()=>{const show=menu.hidden;menu.hidden=!show;button.setAttribute("aria-expanded",String(show));};
 function clearImage(){
  photos=[];renderPhotos();
  for(const id of ["aryAiCameraInput","aryAiPhotoInput"]){if($(id))$(id).value="";}
 }
 function previewPhoto(photo){
  const existing=document.getElementById("aryAiPhotoPreview");existing?.remove();
  const overlay=document.createElement("div");overlay.id="aryAiPhotoPreview";
  overlay.className="ary-ai-photo-preview";overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Pratinjau foto");
  const closeButton=document.createElement("button");closeButton.type="button";
  closeButton.className="ary-ai-photo-preview-close";closeButton.textContent="✕ Tutup";
  closeButton.setAttribute("aria-label","Tutup pratinjau foto");
  const image=document.createElement("img");image.src=photo.dataUrl;
  image.alt=photo.name||"Foto yang dipilih";
  const closePreview=()=>{overlay.remove();document.removeEventListener("keydown",onKey);};
  const onKey=event=>{if(event.key==="Escape")closePreview();};
  closeButton.addEventListener("click",closePreview);
  overlay.addEventListener("click",event=>{if(event.target===overlay)closePreview();});
  overlay.append(closeButton,image);document.body.append(overlay);
  document.addEventListener("keydown",onKey);closeButton.focus({preventScroll:true});
 }
 function renderPhotos(){
  if(!chip)return;
  chip.replaceChildren();chip.hidden=!photos.length;
  if(!photos.length)return;
  const header=document.createElement("div");header.className="ary-ai-photo-head";
  const label=document.createElement("span");label.textContent="Foto siap dianalisis · "+photos.length+"/10";
  const remove=document.createElement("button");remove.type="button";remove.textContent="Hapus semua";
  remove.addEventListener("click",clearImage);header.append(label,remove);chip.append(header);
  const thumbs=document.createElement("div");thumbs.className="ary-ai-photo-grid";
  photos.forEach((photo,i)=>{
   const cell=document.createElement("div");cell.className="ary-ai-photo-tile";
   const view=document.createElement("button");view.type="button";
   view.className="ary-ai-photo-view";view.setAttribute("aria-label","Lihat foto "+(i+1));
   const img=document.createElement("img");img.src=photo.dataUrl;img.alt="Foto "+(i+1)+": "+photo.name;
   view.append(img);view.addEventListener("click",()=>previewPhoto(photo));
   const x=document.createElement("button");x.type="button";x.className="ary-ai-photo-remove";
   x.textContent="×";x.setAttribute("aria-label","Hapus foto "+(i+1));
   x.addEventListener("click",()=>{photos.splice(i,1);renderPhotos();});
   cell.append(view,x);thumbs.append(cell);
  });
  chip.append(thumbs);
 }
 const dataUrl=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||""));
  reader.onerror=()=>reject(Error("Gagal membaca foto."));reader.readAsDataURL(blob);
 });
 // Preserve small text, formulas and UI error codes. The previous 650px,
 // JPEG 0.58 cap made screenshots unreadable to the vision model.
 // Total encoded payload stays below the server's 2.85MB request budget.
 const MAX_TOTAL_PHOTO_DATA=2600000;
 const photoBudgetFor=count=>{
   const used=photos.reduce((sum,item)=>sum+String(item.dataUrl||"").length,0);
   return Math.min(440000,Math.floor(Math.max(0,MAX_TOTAL_PHOTO_DATA-used)/Math.max(1,count)));
 };
 async function compactImage(file,budget=440000){
  if(!/^image\/(?:jpeg|png|webp)$/.test(file.type))throw Error("Pilih foto JPG, PNG atau WebP.");
  if(file.size>12*1024*1024)throw Error("Foto maksimal 12 MB sebelum kompresi.");
  const maxEncoded=Math.min(440000,Math.max(0,Math.floor(Number(budget)||0)));
  if(maxEncoded<90000)throw Error("Batas total ukuran foto tercapai. Kurangi jumlah foto agar teks tetap terbaca.");
  if(!("createImageBitmap" in window)){
   if(file.size*1.4>maxEncoded)throw Error("Chrome perlu mendukung kompresi foto. Gunakan browser terbaru.");
   return dataUrl(file);
  }
  const bitmap=await createImageBitmap(file);
  try{
   const canvas=document.createElement("canvas");
   const ctx=canvas.getContext("2d",{alpha:false});
   if(!ctx)throw Error("Perangkat tidak dapat memproses foto.");
   for(const size of [1280,1120,960,800,650]){
    const ratio=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [0.78,0.64,0.48]){
     const encoded=canvas.toDataURL("image/jpeg",quality);
     if(encoded.length<=maxEncoded)return encoded;
    }
   }
   throw Error("Foto terlalu kompleks untuk batas unggah. Pilih foto lebih sedikit atau potong area soal.");
  }finally{bitmap.close?.();}
 }
 async function onPicture(event){
  const chosen=[...(event.target.files||[])];event.target.value="";
  if(!chosen.length)return;
  if(chosen.length+photos.length>10){window.alert("Maksimal 10 foto dalam satu percakapan.");return;}
  try{
   window.ARYANZZLocalMedia?.clear?.();
   const result=[];
   const perPhotoBudget=photoBudgetFor(chosen.length);
   for(const file of chosen)result.push({kind:"image",name:file.name,originalFile:file,dataUrl:await compactImage(file,perPhotoBudget)});
   photos.push(...result);renderPhotos();close();composer.focus({preventScroll:true});
  }catch(error){window.alert(String(error.message||"Foto gagal dibaca."));}
 }
 function updateFileProgress(event){
  const panel=$("aryAiFileProgress");if(!panel)return;
  const label=$("aryAiFileProgressLabel"),value=$("aryAiFileProgressValue"),fill=$("aryAiFileProgressFill");
  const numeric=typeof event?.value==="number"&&Number.isFinite(event.value);
  panel.hidden=false;panel.classList.toggle("is-indeterminate",!numeric);
  panel.classList.toggle("is-error",event?.stage==="error");
  if(label)label.textContent=String(event?.message||"Memproses file");
  if(value)value.textContent=numeric?Math.max(0,Math.min(100,Math.round(event.value)))+"%":"Memproses";
  if(fill)fill.style.width=numeric?Math.max(0,Math.min(100,event.value))+"%":"35%";
 }
 function finishFileProgress(message,isError=false){
  updateFileProgress({stage:isError?"error":"ready",message,value:isError?null:100});
  const panel=$("aryAiFileProgress");
  if(panel)setTimeout(()=>{panel.hidden=true;},isError?5000:2200);
 }
 async function onTextFile(event){
  const files=Array.from(event.target.files||[]);event.target.value="";
  if(!files.length)return;
  let parsingDocument=false;
  try{
   if(files.length===1){
    const file=files[0],name=String(file.name||"");
    if(/^image\/(?:png|jpeg|webp)$/.test(file.type)||/\.(?:png|jpe?g|webp)$/i.test(name)){
     if(photos.length>=10)throw Error("Maksimal 10 foto.");
     window.ARYANZZLocalMedia?.clear?.();
     photos.push({kind:"image",name:file.name,originalFile:file,dataUrl:await compactImage(file,photoBudgetFor(1))});
     renderPhotos();close();composer.focus({preventScroll:true});return;
    }
    if(window.ARYANZZLocalMedia?.typeOf?.(file)){
     if(photos.length)throw Error("Hapus dulu foto yang dilampirkan sebelum menambah video/audio.");
     window.ARYANZZLocalMedia.load(file);
     close();composer.focus({preventScroll:true});return;
    }
   }else if(files.some(file=>/^image\//.test(String(file.type||""))||window.ARYANZZLocalMedia?.typeOf?.(file))){
    throw Error("Untuk foto, video, atau audio, gunakan menu lampiran khusus. Pilih beberapa file hanya untuk dokumen.");
   }
   if(photos.length)throw Error("Kirim foto terlebih dahulu sebelum mengunggah file dokumen.");
   window.ARYANZZLocalMedia?.clear?.();
   parsingDocument=true;
   const parser=window.ARYANZZDocumentImport;
   if(!parser?.parse)throw Error("Pembaca dokumen belum siap. Muat ulang halaman.");
   const parsed=files.length>1
    ?await parser.parseMany(files,{onProgress:updateFileProgress})
    :await parser.parse(files[0],{onProgress:updateFileProgress});
   if(!parsed)throw Error("Dokumen tidak dapat dibaca.");
   if(!window.ARYANZZFileWorkspace?.fromUpload)throw Error("Lampiran file belum siap.");
   close();
   window.ARYANZZFileWorkspace.fromUpload(parsed);
   finishFileProgress(files.length>1?files.length+" dokumen siap dianalisis. Tekan Kirim untuk mulai.":"File siap dianalisis. Tekan Kirim untuk mulai.");
  }catch(error){
   if(parsingDocument)finishFileProgress(String(error?.message||"File tidak dapat diperiksa."),true);
   window.alert(String(error?.message||"File tidak dapat diperiksa."));
  }
 }

 const moveControls=()=>{
  const advanced=$("aryAiAdvanced"),holder=$("aryAiThinkingPanel");
  if(!advanced||!holder||holder.contains(advanced))return;
  holder.append(advanced);
  advanced.open=true;
  // Seven effort options are the same live controls as the existing AI model.
  // Premium-disabled options remain disabled and cannot be bypassed by UI.
  const control=$("aryAiEffort");
  const target=document.createElement("div");target.className="ary-ai-effort-options";target.id="aryAiEffortChoices";
  holder.append(target);
  const render=()=>{
   target.replaceChildren();
   for(const opt of control.options){
    const choice=document.createElement("button");choice.type="button";choice.className="ary-ai-effort-option";
    // Do not show premium thinking enabled before the authenticated wallet
    // confirms the account's entitlement. A slow mobile network must fail closed.
    const locked=opt.disabled||(window.ARYANZZAiWalletReady!==true&&opt.value!=="basic");
    const title=document.createElement("strong");
    const label=opt.textContent.trim().replace(/\s*(?:·\s*)?🔒\s*$/u,"");
    title.textContent=label+(locked?" · 🔒":"");
    choice.append(title);
    if(locked)choice.setAttribute("aria-label",label+" · Terkunci sesuai paket dan saldo");
    choice.disabled=locked;
    choice.setAttribute("aria-pressed",String(control.value===opt.value));
    choice.addEventListener("click",()=>{
     control.value=opt.value;control.dispatchEvent(new Event("change",{bubbles:true}));
     target.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    });
    target.append(choice);
   }
  };
  control.addEventListener("change",render);
  window.addEventListener("aryanzz:membership-updated",()=>setTimeout(render,100));
  window.addEventListener("aryanzz:ai-wallet-updated",render);
  render();
 };
 button.addEventListener("click",event=>{event.preventDefault();toggle()});
 $("aryAiPlusCamera")?.addEventListener("click",()=>$("aryAiCameraInput")?.click());
 $("aryAiPlusPhoto")?.addEventListener("click",()=>$("aryAiPhotoInput")?.click());
 $("aryAiPlusFile")?.addEventListener("click",()=>$("aryAiFileInput")?.click());
 $("aryAiPlusPlugin")?.addEventListener("click",()=>{
  close();$("aryAiToolsToggle")?.click();
 });
 $("aryAiPlusThink")?.addEventListener("click",()=>{
  moveControls();
  const area=$("aryAiThinkingPanel");area.hidden=!area.hidden;
  $("aryAiPlusThink").setAttribute("aria-expanded",String(!area.hidden));
  if(!area.hidden){$("aryAiAdvanced").open=true;$("aryAiEffort").dispatchEvent(new Event("change"));}
 });
 $("aryAiCameraInput")?.addEventListener("change",onPicture);
 $("aryAiPhotoInput")?.addEventListener("change",onPicture);
 $("aryAiFileInput")?.addEventListener("change",event=>{void onTextFile(event)});
 document.addEventListener("pointerdown",event=>{if(!menu.hidden&&!menu.contains(event.target)&&!button.contains(event.target))close()});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!menu.hidden)close()});
 document.addEventListener("aryanzz:panel-opened",()=>close());
 window.ARYANZZComposerAttachment=Object.freeze({current:()=>photos.length?{kind:"images",photos:photos.map(x=>({...x}))}:null,clear:clearImage});
})();