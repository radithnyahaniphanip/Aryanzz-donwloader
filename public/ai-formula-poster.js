/* ARYANZZ formula sheets: render the actual AI solution to a downloadable PNG.
 * This is not a fake image-model output, and it never silently changes a proof. */
(()=>{
 "use strict";
 const intent=prompt=>{
  const t=String(prompt||"").toLowerCase();
  // An explicit request for a formula sheet, not a question about making one.
  const create=/^(?:(?:tolong|coba|please|bisa|bisakah|aku mau|aku ingin|saya mau)\s+){0,3}(?:buat(?:kan|in)?|bikin(?:kan|in)?|generate|gambarkan|gambarin|visualisasikan|desain|create)\s+/i;
  return create.test(t)&&/\b(?:gambar|poster|infografis|visualisasi|diagram|image|picture)\b/i.test(t)&&
   /\b(?:rumus|soal|matematika|mtk|persamaan|fisika|kimia|aljabar|geometri|formula|equation|math|trigonometri|integral|turunan)\b/i.test(t);
 };
 const clean=text=>String(text||"").replace(/\*\*|__|^#{1,5}\s+/gm,"")
  .replace(/\\\[|\\\]|\\\(|\\\)/g,"").trim();
 function wrap(ctx,line,maxWidth){
  const result=[];let row="";
  const words=line.split(/\s+/);
  for(const word of words){
   if(!word)continue;
   const candidate=row?row+" "+word:word;
   if(row&&ctx.measureText(candidate).width>maxWidth){result.push(row);row=word;}
   else row=candidate;
   if(ctx.measureText(row).width>maxWidth){
    let fragment="";
    for(const ch of [...row]){
     if(fragment&&ctx.measureText(fragment+ch).width>maxWidth){result.push(fragment);fragment=ch;}
     else fragment+=ch;
    }
    row=fragment;
   }
  }
  if(row)result.push(row);
  return result;
 }
 async function render(card,answer,prompt){
  if(!card||!String(answer||"").trim())return false;
  const W=1080,pad=84,contentWidth=W-pad*2;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Browser tidak mendukung Canvas PNG.");
  const lines=[];
  ctx.font="28px system-ui, sans-serif";
  const normalized=window.ARYANZZRichText?.mathText?
   String(answer).replace(/\\(?:frac|sqrt|boxed|text)\b[^\n]*/g,s=>window.ARYANZZRichText.mathText(s)):String(answer);
  for(const raw of clean(normalized).split(/\r?\n/)){
   if(!raw.trim()){lines.push("");continue;}
   lines.push(...wrap(ctx,raw.trim(),contentWidth));
  }
  const maxRows=140;
  const visible=lines.slice(0,maxRows);
  const clipped=lines.length>maxRows;
  const height=Math.max(1200,520+visible.length*54);
  canvas.width=W;canvas.height=height;
  ctx.fillStyle="#f5f8ff";ctx.fillRect(0,0,W,height);
  ctx.fillStyle="#15344f";ctx.fillRect(0,0,W,15);
  ctx.font="bold 42px system-ui, sans-serif";ctx.fillStyle="#12395a";
  ctx.fillText("ARYANZZ • RUMUS & PEMBAHASAN",pad,118);
  ctx.font="24px system-ui, sans-serif";ctx.fillStyle="#49718a";
  const heading=wrap(ctx,clean(prompt).slice(0,175),contentWidth).slice(0,2);
  let y=180;
  for(const line of heading){ctx.fillText(line,pad,y);y+=34;}
  y+=32;
  ctx.strokeStyle="#c8dceb";ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();y+=62;
  ctx.font="28px 'Cambria Math', system-ui, sans-serif";
  for(const line of visible){
   if(y>height-160)break;
   if(!line){y+=22;continue;}
   if(/^(?:Rumus|Diketahui|Ditanya|Pembahasan|Langkah|Jawaban|Kesimpulan)\s*:/i.test(line)){
    ctx.fillStyle="#e5edf8";ctx.fillRect(pad-16,y-35,contentWidth+32,44);ctx.fillStyle="#10657e";ctx.font="bold 29px system-ui, sans-serif";
   }else{ctx.fillStyle="#20364a";ctx.font="28px 'Cambria Math', system-ui, sans-serif";}
   ctx.fillText(line,pad,y);y+=54;
  }
  ctx.fillStyle="#54738a";ctx.font="21px system-ui, sans-serif";
  ctx.fillText(clipped?"Hasil panjang: lihat teks lengkap di percakapan.":"Dibuat dari pembahasan ARYANZZ AI.",pad,height-94);
  ctx.fillText("Periksa langkah dan hasil sebelum digunakan sebagai acuan.",pad,height-54);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Ekspor gambar gagal.")),"image/png"));
  const url=URL.createObjectURL(blob),box=document.createElement("section");
  box.className="ary-ai-formula-image";
  const image=document.createElement("img");image.src=url;image.alt="Lembar rumus dan pembahasan ARYANZZ AI";image.loading="lazy";
  const link=document.createElement("a");link.href=url;link.download="aryanzz-rumus-pembahasan.png";
  link.className="ary-ai-download-link";link.textContent="↓ Simpan gambar rumus PNG";
  const help=document.createElement("small");help.textContent="Gambar dibuat dari teks jawaban AI. Akurasi perhitungan tetap perlu diperiksa.";
  box.append(image,link,help);
  (card.querySelector(".ary-ai-bubble")||card).append(box);
  setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
  return true;
 }
 window.ARYANZZFormulaPoster=Object.freeze({intent,render});
})();
