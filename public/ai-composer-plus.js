/* Chat-first ARYANZZ composer: actual browser files/camera are user-selected.
   Images are sent only after Send is pressed; text files are inserted as text.
   Third-party plugins cannot run without separate OAuth. */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 let image=null;
 const menu=$("aryAiComposerPlusMenu"),button=$("aryAiComposerPlus"),composer=$("aryAiPrompt");
 if(!menu||!button||!composer)return;
 const chip=$("aryAiAttachmentChip");
 const close=()=>{
  menu.hidden=true;button.setAttribute("aria-expanded","false");
  const sub=$("aryAiThinkingPanel");if(sub)sub.hidden=true;
 };
 const toggle=()=>{
  const show=menu.hidden;menu.hidden=!show;button.setAttribute("aria-expanded",String(show));
 };
 function clearImage(){
  image=null;if(chip){chip.replaceChildren();chip.hidden=true;}
  for(const id of ["aryAiCameraInput","aryAiPhotoInput"]){if($(id))$(id).value="";}
 }
 function showImage(filename){
  chip.replaceChildren();chip.hidden=false;
  const text=document.createElement("span");text.textContent="▧ "+filename+" · dikirim hanya saat kamu tekan Kirim";
  const remove=document.createElement("button");remove.type="button";remove.textContent="✕";remove.setAttribute("aria-label","Hapus foto");
  remove.addEventListener("click",clearImage);chip.append(text,remove);
 }
 const dataUrl=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result||""));reader.onerror=()=>reject(Error("Gagal membaca foto."));
  reader.readAsDataURL(blob);
 });
 async function compactImage(file){
  if(!/^image\/(?:jpeg|png|webp)$/.test(file.type))throw Error("Pilih foto JPG, PNG atau WebP.");
  if(file.size>12*1024*1024)throw Error("Foto maksimal 12 MB sebelum kompresi.");
  if(!("createImageBitmap" in window)) {
   if(file.size>1400000)throw Error("Browser ini tidak mendukung kompresi foto besar. Pilih gambar lebih kecil.");
   return dataUrl(file);
  }
  const bitmap=await createImageBitmap(file);
  try{
   const ratio=Math.min(1,1100/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
   canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
   canvas.getContext("2d",{alpha:false}).drawImage(bitmap,0,0,canvas.width,canvas.height);
   return canvas.toDataURL("image/jpeg",0.78);
  }finally{bitmap.close?.();}
 }
 async function onPicture(event){
  const file=event.target.files?.[0];if(!file)return;
  try{
   const encoded=await compactImage(file);
   if(encoded.length>2600000)throw Error("Foto masih terlalu besar. Pilih foto dengan resolusi lebih rendah.");
   image={kind:"image",name:file.name,dataUrl:encoded};
   showImage(file.name);close();composer.focus({preventScroll:true});
  }catch(error){clearImage();window.alert(String(error.message||"Foto gagal dibaca."));}
 }
 async function onTextFile(event){
  const file=event.target.files?.[0];if(!file)return;
  event.target.value="";
  if(file.size>512000){window.alert("File teks maksimal 500 KB. Pilih bagian yang ingin dianalisis.");return;}
  if(!/\.(?:txt|md|csv|json|js|ts|py|html|css|xml|sql|log|ya?ml)$/i.test(file.name)){
   window.alert("Saat ini lampiran File mendukung teks, CSV, JSON dan kode. PDF atau dokumen biner belum bisa dibaca otomatis.");return;
  }
  const raw=await file.text();
  const remain=4500-composer.value.length-80-file.name.length;
  if(remain<100){window.alert("Pesan terlalu panjang untuk menambahkan file.");return;}
  const content=raw.slice(0,Math.max(100,remain-40));
  composer.value=(composer.value?composer.value+"\n\n":"")+"Analisis isi file "+file.name+":\n"+content+
    (raw.length>content.length?"\n[Potongan file dibatasi agar pesan tetap aman.]":"");
  composer.dispatchEvent(new Event("input",{bubbles:true}));
  close();composer.focus({preventScroll:true});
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
    const locked=opt.disabled||(window.ARYANZZAiWalletReady!==true&&opt.value!=="low");
    choice.textContent=opt.textContent+(locked?" · 🔒":"");
    choice.disabled=locked;
    choice.setAttribute("aria-pressed",String(control.value===opt.value));
    choice.addEventListener("click",()=>{
     control.value=opt.value;control.dispatchEvent(new Event("change",{bubbles:true}));
     render();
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
 window.ARYANZZComposerAttachment=Object.freeze({current:()=>image?{...image}:null,clear:clearImage});
})();