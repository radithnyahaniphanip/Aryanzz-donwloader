/* Local enhancement of a user-supplied picture. This is deterministic
 * image processing, not a claim of generative upscaling or new visual detail.
 */
(function(root){
 "use strict";
 function intent(text){
  const value=String(text||"").trim();
  if(!value||value.length>900)return false;
  if(/^(?:apa|kenapa|bagaimana|gimana|jelaskan|terangkan|analisis|analyze)\b/i.test(value))return false;
  return /(?:perjelas|jernihkan|pertajam|tingkatkan\s+kualitas|naikkan\s+resolusi|enhance|upscale|perbaiki\s+(?:foto|gambar|kualitas)|foto\s+(?:jadi|lebih)\s+(?:hd|jernih)|gambar\s+(?:jadi|lebih)\s+(?:hd|jernih))/i.test(value)&&
   /(?:foto|gambar|image|picture|resolusi|kualitas|hd|jernih|tajam|enhance|upscale)/i.test(value);
 }
 async function enhance(photo){
  const file=photo?.originalFile;
  if(!file||!/^image\/(?:jpeg|png|webp)$/.test(file.type))throw Error("Pilih foto JPG, PNG atau WebP.");
  if(file.size>12*1024*1024)throw Error("Foto lebih dari 12 MB. Pilih file lebih kecil.");
  if(typeof createImageBitmap!=="function")throw Error("Browser belum mendukung peningkatan gambar lokal.");
  const source=await createImageBitmap(file);
  try{
   const originalWidth=source.width,originalHeight=source.height;
   if(!originalWidth||!originalHeight)throw Error("Ukuran gambar tidak terbaca.");
   const factor=Math.min(1.6,2400/Math.max(originalWidth,originalHeight));
   const width=Math.max(1,Math.round(originalWidth*Math.max(1,factor)));
   const height=Math.max(1,Math.round(originalHeight*Math.max(1,factor)));
   const canvas=document.createElement("canvas");
   canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext("2d",{alpha:false});
   if(!ctx)throw Error("Perangkat tidak bisa memproses gambar.");
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
   ctx.filter="contrast(1.08) saturate(1.10) brightness(1.025)";
   ctx.drawImage(source,0,0,width,height);
   const output=await new Promise((resolve,reject)=>canvas.toBlob(
    blob=>blob?.size?resolve(blob):reject(Error("Hasil gambar kosong.")),
    "image/jpeg",0.93));
   return {blob:output,width,height,originalWidth,originalHeight};
  }finally{source.close?.();}
 }
 function render(card,result,name,auto=false){
  const target=card?.querySelector(".ary-ai-bubble")||card;
  if(!target||!result?.blob)return false;
  const url=URL.createObjectURL(result.blob);
  const box=document.createElement("section");box.className="ary-ai-enhanced-photo";
  const img=document.createElement("img");img.src=url;img.alt="Foto setelah penyesuaian kualitas lokal";
  img.loading="lazy";img.style.cssText="display:block;width:100%;max-height:430px;object-fit:contain;border-radius:12px";
  const dimensions=document.createElement("small");
  dimensions.textContent="Gambar disesuaikan: "+result.originalWidth+"×"+result.originalHeight+
   " → "+result.width+"×"+result.height+" piksel. Kontras, saturasi dan interpolasi ditingkatkan; detail asli tidak dibuat ulang oleh AI.";
  const a=document.createElement("a");
  a.href=url;a.download=String(name||"foto").replace(/\.[^.]+$/,"").replace(/[^\w.-]/g,"_").slice(0,50)+"-enhanced.jpg";
  a.className="ary-ai-download-link";a.textContent="↓ Unduh foto hasil";
  box.append(img,dimensions,a);target.append(box);
  if(auto){try{a.click();}catch{}}
  window.setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
  return true;
 }
 const api=Object.freeze({intent,enhance,render});
 if(root)root.ARYANZZPhotoEnhance=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
