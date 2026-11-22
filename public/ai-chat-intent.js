/* Lightweight, deterministic opt-in command router for the ARYANZZ chat box.
 * A request is routed only when the user explicitly asks to CREATE media;
 * asking about an image/video or asking for code remains an ordinary chat.
 */
(function(root){
 "use strict";
 const creation=/^(?:(?:aku|saya|gue|gua|gw|kami)\s+(?:mau|ingin|pengen|pingin|pengin|butuh)\s+|(?:tolong|coba|mohon|please|bisa|bisakah|bantu\s+(?:aku|saya))\s+)?(?:buatkan|buat|bikinkan|bikin|hasilkan|ciptakan|generate|render|gambarkan|desainkan|desain|create|make)\s+(.+)$/i;
 const voiceStart=/^(?:tolong\s+|coba\s+)?(?:bacakan|ucapkan|narasikan|suarakan|read\s+aloud)\b([\s\S]*)$/i;
 const forbidden=/^(?:kode|coding|script|program|aplikasi|website|api|tutorial|cara|panduan|penjelasan|contoh|ide|daftar|rencana|naskah|prompt|storyboard)\b/i;
 function voiceText(text){
  const source=String(text||"").trim();
  const colon=source.match(/(?:\b(?:teks|kalimat|naskah|berikut)\b[^:\n]{0,50}|(?:voice\s*over|bacakan|ucapkan|narasikan)[^:\n]{0,65})\s*:\s*([\s\S]+)/i);
  if(colon)return colon[1].trim().replace(/^["“”']|["“”']$/g,"").trim();
  const quote=source.match(/["“]([^"”]{2,4500})["”]/);
  return quote?quote[1].trim():"";
 }
 function detect(message){
  const original=String(message||"").trim();
  if(!original||original.length>4500)return null;
  const directVoice=voiceStart.exec(original);
  if(directVoice)return {kind:"voice",text:original,voiceText:voiceText(original),automatic:true};
  const match=creation.exec(original);
  if(!match)return null;
  const request=match[1].trim();
  if(forbidden.test(request))return null;
  const lead=request.slice(0,100);
  // Prefer explicit media labels, not general question words later in a prompt.
  const mediaHeader=/^(?:(?:sebuah|satu|1|an|a|aku|saya|dong|yang)\s+){0,3}/i;
  const head=lead.replace(mediaHeader,"");
  let kind=null;
  if(/^(?:voice\s*over|suara\s*narasi|audio\s*narasi|tts|text.to.speech|rekaman\s*suara|pembacaan\s*teks)\b/i.test(head))kind="voice";
  else if(/^(?:musik|lagu|komposisi\s*musik|music|instrumental|backsound|jingle)\b/i.test(head))kind="music";
  else if(/^(?:video|klip|film\s*pendek|animasi|video\s*mp4)\b/i.test(head))kind="video";
  else if(/^(?:gambar|foto|potret|ilustrasi|poster|logo|stiker|avatar|image|picture|drawing|lukisan)\b/i.test(head))kind="image";
  if(!kind)return null;
  return {kind,text:original,voiceText:kind==="voice"?voiceText(original):"",automatic:true};
 }
 const api=Object.freeze({detect,voiceText});
 if(root)root.ARYANZZChatMediaIntent=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:null);
