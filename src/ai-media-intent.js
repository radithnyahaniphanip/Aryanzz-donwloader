/* Deterministic, no-inference intent handling for in-chat music discovery.
 * This does not generate or download copyrighted audio; it requests public
 * search results and lets a user play an official embedded player.
 */
const starter=/^(?:(?:tolong|coba|please|aku|saya|gue|gw|mau|pengen|pingin|boleh|bisa)\s+){0,4}(?:cari(?:in|kan)?|carikan|setel|puter|putar|play|dengar(?:in|kan)?|nyetel|search|find)\s+(.+)$/i;
const naturalWant=/^(?:(?:aku|saya|gue|gua|gw)\s+)?(?:mau|ingin|pengen|pingin|pengin|butuh)\s+((?:lagu|musik|music|song|playlist|video|vidio|reels|shorts|klip)\b.+)$/i;
const mediaNoun=/\b(?:lagu|musik|music|song|songs|playlist|audio|mp3|artis|penyanyi|video|vidio|reels|shorts|klip)\b/i;
const vague=/^(?:(?:lagu|musik|music|song|songs|audio|mp3|playlist|artis|penyanyi|video|vidio|reels|shorts|klip|yg|yang|dong|aja|saja|nih|deh|buat|untuk|aku|saya|gue|gw|rekomendasi|rekomendasikan|some|something|please)\s*)+$/i;
const noFollowup=/^(?:apa|kenapa|mengapa|bagaimana|gimana|jelaskan|tolong|bantuan|error|gagal|tidak|nggak|ga|hapus|stop|berhenti|udah|sudah|lanjutkan|buat|bikin|unduh|download|putar|cari)\b/i;
export function musicLookupIntent(text,previousUserText=""){
 const input=String(text||"").trim().replace(/\s+/g," ");
 if(!input||input.length>180)return null;
 // A request for newly generated music is not a lookup, and discussing
 // a bug mentioning music is not a playback request.
 if(/^(?:buat(?:kan)?|bikin(?:kan)?|generate|ciptakan)\b/i.test(input))return null;
 const match=starter.exec(input)||naturalWant.exec(input);
 const previous=starter.exec(String(previousUserText||"").trim())||naturalWant.exec(String(previousUserText||"").trim());
 let query="",followup=false;
 if(match&&mediaNoun.test(match[1])){
  query=match[1];
 }else if(previous&&mediaNoun.test(previous[1])&&input.length<=55&&
  /^[\p{L}\p{N} .,'&()\-]+$/u.test(input)&&!noFollowup.test(input)&&
  !/^(?:halo|hai|hello|oke|ok|ya|iya|makasih|terima kasih)$/i.test(input)){
  query=input;followup=true;
 }else return null;
 const specified=query.match(/(?:genre(?:\s*nya)?|judul(?:\s*lagu)?|lagu)\s*[:=-]\s*["\u201c]?([^"\u201d?.!]+)/i);
 if(specified)query=specified[1];
 query=query.replace(/^(?:(?:lagu|musik|music|song|songs|audio|mp3|playlist|artis|penyanyi|video|vidio|reels|shorts|klip|yang|yg|dari|judul|genre|tentang)\s+)+/i,"")
  .replace(/\b(?:dong|nih|deh|ya|aja|saja|tolong|please)\s*$/i,"").trim()
  .replace(/[?!.,;:]+$/g,"").trim().slice(0,100);
 const primary=String(match?.[1]||previous?.[1]||"");
 const kind=/\b(?:playlist|daftar putar)\b/i.test(primary)?"playlist":
  /\b(?:video|vidio|reels|shorts|klip)\b/i.test(primary)?"video":"media";
 const recommendations=!query||vague.test(query);
 const displayQuery=recommendations?(kind==="video"?"Rekomendasi video":kind==="playlist"?"Pilihan playlist":"Rekomendasi lagu"):query;
 const fallback=kind==="video"?"video populer menarik":kind==="playlist"?"playlist musik Indonesia":"lagu Indonesia official music";
 return {kind,query:recommendations?fallback:query,
  displayQuery,recommendations,followup};
}


// A direct URL and an explicit download verb are needed to start a media job.
// Never infer a download from a song mention or a question about how to do it.
export function mediaActionIntent(text){
 const input=String(text||"").trim();
 if(input.length<15||input.length>1700||/^(?:apa|kenapa|bagaimana|gimana|why|how|jelaskan)\b/i.test(input))return null;
 if(!/\b(?:unduh|download|ekstrak|extract|konversi|convert)\b/i.test(input))return null;
 const format=/\bmp3\b/i.test(input)?"mp3":/\bmp4\b/i.test(input)?"mp4":null;
 if(!format)return null;
 const match=input.match(/https:\/\/[^\s<>"']+/i);
 if(!match)return null;
 let url;try{url=new URL(match[0].replace(/[),.;!?]+$/g,""))}catch{return null;}
 if(url.protocol!=="https:"||url.username||url.password||url.port)return null;
 const host=url.hostname.toLowerCase();
 const trusted=["youtube.com","youtu.be","soundcloud.com","bandcamp.com","archive.org",
  "tiktok.com","instagram.com","vimeo.com","dailymotion.com","dai.ly",
  "audiomack.com","mixcloud.com","spreaker.com","podbean.com"];
 if(!trusted.some(d=>host===d||host.endsWith("."+d))||url.pathname==="/")return null;
 return {kind:"download",format,url:url.href};
}
