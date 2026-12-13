/* ARYANZZ direct-chat action classifier.
 * Only explicit creation requests route to an existing, authorized media API.
 * Coding and questions remain chat. Never infer file creation from vague text.
 */
(function(root){
 "use strict";
 const creation=/^(?:(?:aku|saya|gue|gua|gw|kami|lu|i)\s+(?:mau|ingin|pengen|pingin|pengin|butuh|minta|want|need|would\s+like)(?:\s+to)?\s+|(?:tolong|coba|mohon|please|bisa|bisakah|bantu\s+(?:aku|saya))\s+){0,3}(?:buatkan|buatin|buat|dibuatkan|bikinkan|bikinin|bikin|hasilkan|ciptakan|generate|render|gambarkan|gambarin|visualisasikan|desainkan|desain|cetak|create|make|draw)\s+([\s\S]+)$/i;
 const voiceStart=/^(?:tolong\s+|coba\s+|please\s+)?(?:bacakan|ucapkan|narasikan|suarakan|read\s+aloud)\b([\s\S]*)$/i;
 const forbidden=/^(?:kode|coding|script|program|aplikasi|website|web|api|tutorial|cara|panduan|penjelasan|contoh|ide|daftar|rencana|naskah|prompt|storyboard|teks\s+untuk|skrip)\b/i;
 const mediaHeader=/^(?:(?:sebuah|satu|1|an|a|aku|saya|dong|yang|original|orisinal|seperti)\s+){0,3}/i;
 function voiceText(text){
  const source=String(text||"").trim();
  const colon=source.match(/(?:\b(?:teks|kalimat|naskah|berikut)\b[^:\n]{0,50}|(?:voice[\s-]*over|bacakan|ucapkan|narasikan|suarakan)[^:\n]{0,65})\s*:\s*([\s\S]+)/i);
  if(colon)return colon[1].trim().replace(/^["“”']|["“”']$/g,"").trim();
  const quote=source.match(/["“]([^"”]{2,4500})["”]/);
  return quote?quote[1].trim():"";
 }
 function classifyHead(request){
  const head=String(request||"").trim().slice(0,125).replace(mediaHeader,"");
  if(forbidden.test(head))return null;
  if(/^(?:sound\s*effects?|sfx|efek\s+suara|suara\s+efek|foley|ambience)\b/i.test(head))return "sfx";
  if(/^(?:visual\s*effects?|vfx|efek\s+visual|compositing|green\s*screen)\b/i.test(head))return "vfx";
  if(/^(?:(?:model|objek|karakter|scene)\s*3d|3d\s+(?:model|object|character|scene|render|asset))\b/i.test(head))return "3d";
  if(/^(?:voice[\s-]*over|suara\s*narasi|audio\s*narasi|tts|text.to.speech|rekaman\s*suara|pembacaan\s*teks|audio\s*mp3\s*(?:narasi|voice)|narasi\s*(?:mp3|audio))\b/i.test(head))return "voice";
  if(/^(?:musik|lagu|komposisi\s*musik|music|instrumental|backsound|jingle|musik\s*mp3)\b/i.test(head))return "music";
  if(/^(?:video|klip|clip|film\s*pendek|animasi|video\s*mp4|shorts|reels|video\s*animasi)\b/i.test(head))return "video";
  if(/^(?:gambar|foto|potret|ilustrasi|poster|logo|stiker|avatar|image|picture|drawing|lukisan|wallpaper|thumbnail|cover|banner|infografis|infographic|diagram|flowchart)\b/i.test(head))return "image";
  return null;
 }
 function detect(message){
  const original=String(message||"").trim();
  if(!original||original.length>4500||isConversation(original)||/^(?:["“‘'`>]|(?:(?:tolong|coba|mohon|please)\s+)?(?:jangan(?:lah)?|tidak(?:\s+usah)?|bukan|do\s+not|don['’]t)\b)/i.test(original))return null;
  const directVoice=voiceStart.exec(original);
  if(directVoice)return {kind:"voice",text:original,voiceText:voiceText(original)||directVoice[1].replace(/^\s*[:：-]\s*/,"").trim(),automatic:true};
  // Covers natural commands like "Tolong jadikan teks ini voice over MP3: ..."
  if(/^(?:(?:tolong|coba|please)\s+)?(?:ubah|jadikan|konversi)\s+(?:teks|naskah|kalimat)[^:\n]{0,90}\b(?:voice[\s-]*over|audio\s*mp3|suara\s*mp3)\b/i.test(original))
   return {kind:"voice",text:original,voiceText:voiceText(original),automatic:true};
  const match=creation.exec(original);
  if(!match)return null;
  const request=match[1].trim();
  const kind=classifyHead(request);
  if(!kind)return null;
  return {kind,text:original,voiceText:kind==="voice"?voiceText(original):"",automatic:true};
 }
 function isConversation(text){
  const value=String(text||"").trim();
  return /^(?:(?:tolong|coba|please)\s+)?(?:apa|apakah|kenapa|mengapa|gimana|bagaimana|jelaskan|terangkan|analisis|bandingkan|berapa|siapa|kapan|cara|why|how|what|explain|analyze)\b/i.test(value)||
   /^(?:buat(?:kan)?|buatin|bikin(?:in)?|susun|tulis(?:kan)?)\s+(?:kode|script|program|website|aplikasi|naskah|prompt|storyboard|dokumen|file|makalah|laporan|proposal)\b/i.test(value);
 }
 // Only explicit edits or image creation with an actual attachment are routed
 // to image inference. Questions and analysis remain vision chat.
 function referenceEdit(text,{attached=false,previous=false}={}){
  const value=String(text||"").trim();
  if(!value||isConversation(value))return false;
  const edit=/^(?:(?:tolong|coba|mohon|please)\s+)?(?:edit|ubah|ganti|hapus|hilangkan|tambahkan|tambah|perbaiki|revisi|remove|replace|add|change)\b/i;
  const past=/\b(?:gambar|foto|hasil|image|picture)\s+(?:tadi|sebelumnya|terakhir|di atas|yang tadi|above|previous|last)\b/i;
  if(attached)return edit.test(value)||detect(value)?.kind==="image";
  return previous&&past.test(value)&&(edit.test(value)||/^(?:(?:tolong|coba|please)\s+)?(?:buat|bikin|generate|regenerate|create)\b/i.test(value));
 }
 const api=Object.freeze({detect,voiceText,isConversation,referenceEdit});
 if(root)root.ARYANZZChatMediaIntent=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:null);
