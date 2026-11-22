/* ARYANZZ Music Finder time and transcription quality helpers. */
(function(root){"use strict";
 const timeString=s=>{const n=Math.max(0,Math.floor(Number(s)||0));return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0")};
 function seconds(value){
  const s=String(value||"").trim();
  if(/^\d{1,5}$/.test(s))return Number(s);
  if(/^\d{1,3}:[0-5]\d$/.test(s)){
   const [m,sec]=s.split(":").map(Number);return m*60+sec;
  }
  return null;
 }
 function parseSegment(raw,duration=Infinity,clip=11){
  const text=String(raw??"").trim().replace(/[–—]/g,"-"),length=Number(clip)>0?Math.min(30,Number(clip)):11;
  const available=Number.isFinite(Number(duration))&&Number(duration)>0?Number(duration):Infinity;
  if(!text||text==="0"){return {start:0,seconds:Math.min(length,available),label:"Awal video (00:00)",range:false}}
  let left,right,range=false;
  if(text.includes("-")){
   const parts=text.split(/\s*-\s*/);
   if(parts.length!==2)throw Error("Rentang waktu harus seperti 0-30 atau 00:10-00:40.");
   left=seconds(parts[0]);right=seconds(parts[1]);range=true;
   if(left===null||right===null||right<=left)throw Error("Gunakan rentang yang benar, misalnya 0-30 atau 00:10-00:40.");
   if(right>available+1)throw Error("Batas akhir rentang melewati durasi file.");
   const space=right-left;
   if(space<2)throw Error("Pilih rentang minimal dua detik.");
   const sample=Math.min(length,space,available-left);
   // Choose the middle of a user-selected range to avoid intros and outros.
   const start=left+Math.max(0,(space-sample)/2);
   return {start,seconds:sample,label:"Rentang "+timeString(left)+"–"+timeString(right)+", sampel "+timeString(start)+"–"+timeString(start+sample),range};
  }
  left=seconds(text);
  if(left===null)throw Error("Waktu tidak dikenali. Gunakan 30, 00:30, atau 0-50.");
  if(left>=available)throw Error("Detik mulai melewati durasi file.");
  const sample=Math.min(length,available-left);
  if(sample<2)throw Error("Butuh setidaknya dua detik audio setelah waktu mulai.");
  return {start:left,seconds:sample,label:"Sampel "+timeString(left)+"–"+timeString(left+sample),range};
 }
 function unreliableTranscript(value){
  const text=String(value||"").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
  const words=text.split(" ").filter(Boolean);
  if(words.length<4)return true;
  const unique=new Set(words);
  if(unique.size<4||words.length>=8&&unique.size/words.length<.35)return true;
  const suspicious=[
   "thank you for watching","thanks for watching","subtitles by","subscribe to my channel",
   "i m not doing anything i m not doing anything","music playing music playing","you you you you"
  ];
  if(suspicious.some(p=>text.includes(p)))return true;
  for(let n=4;n<=Math.min(10,Math.floor(words.length/2));n++){
   for(let i=0;i+2*n<=words.length;i++){
    if(words.slice(i,i+n).join(" ")===words.slice(i+n,i+2*n).join(" "))return true;
   }
  }
  return false;
 }
 root.ARYANZZMusicTime=Object.freeze({parseSegment,timeString,unreliableTranscript});
})(typeof window!=="undefined"?window:globalThis);