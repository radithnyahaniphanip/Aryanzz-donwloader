import {readFileSync, writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";

/**
 * Generate a release feed from real code commits at build time.
 * A note becomes visible only after the Worker deploys the generated asset.
 * Never create notifications about failed or merely queued deployments.
 */
const ROOT=process.cwd();
const RELEASE_NOTES=resolve(ROOT,"public/release-notes.json");
const MAX_AUTOMATIC=55;
const CATEGORY_PREFIX={feature:"Fitur baru",fix:"Perbaikan bug",update:"Pembaruan"};
const SKIP=/^(?:test|tests|ci|chore|docs|build|merge|revert|release|bump)(?:[\s:(!-]|$)|\b(?:smoke test|regression test|assertion|workflow|github actions|deployment checks?|release qa|test suite|check syntax|snapshot)\b/i;
const SENSITIVE=/\b(?:secret|password|private key|api key|credentials?|access token|auth token)\b/i;
function category(subject){
  if(/^(?:fix|repair|correct|prevent|resolve|remove|hide|simplify|compact|streamline|improve|avoid|guard|clean up|harden|stabilize|reduce|fixes|fixing)(?:\b|[:(])/i.test(subject))return "fix";
  if(/^(?:add|enable|expose|introduce|support|implement|create|restore|wire|offer|integrate|build)(?:\b|[:(])/i.test(subject))return "feature";
  return "update";
}
function area(subject){
  if(/\b(?:ai|model|reasoning|thinking|vision|plugin|gemini|groq|topux|credit|kredit|chat)\b/i.test(subject))return "ARYANZZ AI";
  if(/\b(?:session|refresh|reload|guest|signup|sign.in|registration|auth)\b/i.test(subject))return "Akun & Login";
  if(/\b(?:mp3|audio|spotify|bandcamp|soundcloud|youtube|download|unduh)\b/i.test(subject))return "Audio & Unduhan";
  if(/\b(?:notif|bell|changelog|release notes)\b/i.test(subject))return "Notifikasi";
  if(/\b(?:apk|editor|webview|code to)\b/i.test(subject))return "Code to APK";
  if(/\b(?:music finder|lyrics|lyric)\b/i.test(subject))return "Music Finder";
  if(/\b(?:language|translate|rtl|bahasa)\b/i.test(subject))return "Bahasa";
  if(/\b(?:membership|member|payment)\b/i.test(subject))return "Membership";
  if(/\b(?:profile|login|signup|account|captcha)\b/i.test(subject))return "Akun & Profil";
  if(/\b(?:library|pustaka|history|favorite)\b/i.test(subject))return "Pustaka";
  if(/\b(?:mobile|layout|responsive|design|ui|button|style)\b/i.test(subject))return "Tampilan";
  return "Website";
}
function cleanSubject(subject){
  return String(subject||"").replace(/[\u0000-\u001f\u007f]+/g," ")
    .replace(/^(?:feat(?:ure)?|fix|update|refactor|perf)(?:\([^)]{1,32}\))?:\s*/i,"")
    .replace(/https?:\/\/\S+/g,"[tautan]").replace(/\s+/g," ").trim().slice(0,145);
}
function summaryInIndonesian(subject,section,type){
 const s=String(subject||"").toLowerCase();
 if(/session|reload|refresh/.test(s)&&/auth|login|guest|account|akun/.test(s))
  return "Sesi akun yang masih berlaku dipulihkan setelah refresh. Formulir Daftar tidak kembali menutup percakapan pengguna.";
 if(/1000|1[.,]000|credit|kredit|welcome/.test(s))
  return "Bonus kredit ARYANZZ ditata ulang: 1.000 kredit satu kali untuk akun terdaftar dan ID pengunjung lama yang memenuhi syarat, tanpa penggandaan.";
 if(/plugin|plus.menu|composer|unified.chat/.test(s))
  return "Pengaturan kemampuan dipusatkan di menu + pada percakapan. Direktori Plugin lebih ringkas, sedangkan koneksi eksternal tetap memerlukan otorisasi.";
 if(/media.*(retry|readiness|mp3|mp4)|audio.*video/.test(s))
  return "Pemeriksaan tautan hasil video, audio, dan musik diperbaiki agar file yang belum siap tidak langsung dinyatakan gagal.";
 if(/notification|notif|release.notes/.test(s))
  return "Notifikasi rilis kini merangkum penambahan, perbaikan, dan bagian yang terdampak tanpa daftar hash kode yang membingungkan.";
 // Every release is derived from its actual commit subject, instead of
 // assigning the same generic summary to all updates in a category.
 const topics=[
  [/receipt|bukti|invoice|qris|paid/, "bukti pembayaran dan konfirmasi transaksi"],
  [/expir|renew|duration|week|month|year|membership/, "masa aktif dan hak akses Membership"],
  [/notification|notif|release.note|changelog|bell/, "isi notifikasi dan catatan pembaruan"],
  [/desktop|responsive|layout|viewport|footer|mobile/, "tampilan responsif HP dan desktop"],
  [/language|translat|locale|rtl|arabic/, "penerjemahan dan arah teks berbagai bahasa"],
  [/stale|cache|offline/, "penyimpanan sementara dan data kedaluwarsa"],
  [/mp3|audio|player|playback|preview|stream/, "pemutar serta aliran audio asli"],
  [/search|title|keyword|lyrics|music.finder/, "pencarian judul dan pencocokan lagu"],
  [/platform|source|spotify|bandcamp|soundcloud|youtube/, "identitas platform dan sumber media"],
  [/download|save|file|storage/, "validasi file dan unduhan"],
  [/apk|android|gradle|webview|code/, "pembuatan aplikasi Android"],
  [/profile|login|auth|account|captcha/, "akun, autentikasi, dan profil"],
  [/security|privacy|permission/, "perlindungan keamanan dan privasi"],
  [/image|photo|gallery|thumbnail/, "foto, galeri, dan gambar"],
  [/video|tiktok|instagram|reels|mp4/, "video dan pemeriksaan format MP4"],
  [/queue|retry|fallback|timeout|limit/, "antrean, percobaan ulang, dan batas waktu"]
 ];
 const matched=topics.filter(([test])=>test.test(s)).map(([,label])=>label);
 const what=matched.slice(0,3);
 const verb=/^\s*(?:add|enable|introduce|implement|create|support)/i.test(subject)
  ?"penambahan":/^(?:fix|repair|correct|prevent|guard|harden|avoid|reject|remove|resolve)/i.test(subject)
  ?"perbaikan":"penyesuaian";
 const terms=what.length?what.join("; "):section.toLowerCase();
 const action=type==="feature"?"Fitur baru":type==="fix"?"Perbaikan":"Pembaruan";
 return action+" pada "+section+": "+verb+" terkait "+terms+".";
}
function headlineInIndonesian(subject,section,type,shortHash){
 const s=String(subject||"").toLowerCase();
 const focus=/receipt|invoice|qris|payment/.test(s)?"Bukti transaksi"
  :/expir|renew|duration|week|month|year|membership/.test(s)?"Masa aktif membership"
  :/notification|notif|release.note|changelog|bell/.test(s)?"Pusat notifikasi"
  :/desktop|layout|viewport|footer|responsive|mobile/.test(s)?"Layout responsif"
  :/language|translate|locale|rtl|arabic/.test(s)?"Bahasa website"
  :/stale|cache|offline/.test(s)?"Cache dan data lama"
  :/mp3|audio|playback|player|stream/.test(s)?"Pemutar audio"
  :/search|title|lyrics/.test(s)?"Pencarian judul"
  :/download|file/.test(s)?"File unduhan"
  :/apk|android|code/.test(s)?"Code to APK"
  :section;
 return CATEGORY_PREFIX[type]+" · "+focus;
}
function changedComponents(hash){
 try{
   const raw=execFileSync("git",["diff-tree","--root","--no-commit-id","--name-only","-r",hash],{
     cwd:ROOT,encoding:"utf8",timeout:3000,maxBuffer:200000
   });
   const fileToLabel=(file)=>{
     if(/membership-store\.js$/.test(file))return "masa aktif dan verifikasi membership";
     if(/membership-ui\.js$|membership\.css$/.test(file))return "halaman dan bukti membership";
     if(/notifications\.js$|release-notes/.test(file))return "Pusat Notifikasi";
     if(/ai-composer-plus|ai-plugin-hub/.test(file))return "Menu + dan Plugin";
     if(/ai-enhancements|ai-membership/.test(file))return "Saldo dan bonus kredit AI";
     if(/ai-media-probe/.test(file))return "Pemeriksaan file MP3 dan MP4";
     if(/auth-gate|guest-access|auth\.js$/.test(file))return "Daftar, Login dan sesi akun";
     if(/ai-studio|ai-tool-brain/.test(file))return "Percakapan dan generator ARYANZZ AI";
     if(/privacy-controls/.test(file))return "pengaturan privasi";
     if(/desktop-workspace|workspace-navigation/.test(file))return "tampilan desktop dan navigasi";
     if(/studio-avatar-language|i18n-translate/.test(file))return "pilihan dan terjemahan bahasa";
     if(/audio|scrapr|mp3/.test(file))return "pemutar dan pengunduh audio";
     if(/v674\.js|downloader\.js/.test(file))return "pencarian dan unduhan media";
     if(/index\.html/.test(file))return "halaman utama";
     return file.replace(/^(?:public|src|integrations)\//,"").replace(/\.(?:js|css|mjs|cjs)$/,"");
   };
   return [...new Set(raw.split("\n").map(x=>x.trim())
     .filter(x=>/^(?:public|src|integrations)\//.test(x)&&!/(?:secret|credential|\.env)/i.test(x))
     .map(fileToLabel))].slice(0,4);
 }catch{return [];}
}
function recentCodeCommits(){
  try{
    // Only changes to the actual app code count; exclude test/CI-only commits.
    const raw=execFileSync("git",["log","-n","180","--since=30 days ago","--format=%H%x09%aI%x09%s","--","public","src","integrations"],{
      cwd:ROOT,encoding:"utf8",timeout:12000,maxBuffer:1024*1024*2
    });
    const seen=new Set();
    const notes=[];
    for(const line of raw.split("\n")){
      const [hash,at,...subjectFields]=line.split("\t");
      const subject=cleanSubject(subjectFields.join(" "));
      if(!/^[a-f0-9]{40}$/i.test(hash||"")||!subject||seen.has(hash))continue;
      seen.add(hash);
      if(SKIP.test(subject)||SENSITIVE.test(subject)||subject.length<14)continue;
      const date=new Date(at);
      if(!Number.isFinite(date.getTime()))continue;
      const type=category(subject),section=area(subject);
      const components=changedComponents(hash);
      notes.push({
        id:"v2-auto-"+hash.slice(0,16),
        type,
        title:headlineInIndonesian(subject,section,type,hash),
        body:summaryInIndonesian(subject,section,type),
        date:date.toISOString().slice(0,10),
        details:[(type==="feature"?"Ditambahkan":type==="fix"?"Diperbaiki":"Diperbarui")+": "+summaryInIndonesian(subject,section,type),
          "Fitur terdampak: "+(components.length?components.join(", "):section)],
        commit:hash.slice(0,10),
        automatic:true
      });
      if(notes.length>=MAX_AUTOMATIC)break;
    }
    return notes;
  }catch(error){
    console.warn("[ARYANZZ] Git history unavailable for release-notes build:",String(error.message||error).slice(0,170));
    return [];
  }
}
export function buildReleaseNotes(){
  const current=JSON.parse(readFileSync(RELEASE_NOTES,"utf8"));
  const curated=(Array.isArray(current.notes)?current.notes:[])
    .filter(note=>note&&typeof note.id==="string"&&!note.automatic);
  const generated=recentCodeCommits();
  const ids=new Set();
  const notes=[];
  for(const note of [...generated,...curated]){
    if(ids.has(note.id))continue;
    ids.add(note.id);notes.push(note);
  }
  const payload={
    release:current.release||"V2",
    date:new Date().toISOString().slice(0,10),
    generatedAt:new Date().toISOString(),
    notes
  };
  writeFileSync(RELEASE_NOTES,JSON.stringify(payload,null,2)+"\n");
  console.log("[ARYANZZ] Release notification feed: "+generated.length+" code-change notes, "+curated.length+" curated entries.");
  return payload;
}
