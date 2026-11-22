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
 if(/full.length|inline|playback|player|preview/i.test(subject)&&/audio|mp3|stream/i.test(subject))
   return "Pemutar MP3 diperbaiki agar audio dapat diputar utuh dan tombol unduh tetap menyimpan file.";
 if(/stale|cache|expired/i.test(subject)&&/audio|mp3|stream/i.test(subject))
   return "Tautan audio yang kedaluwarsa tidak lagi ditampilkan sebagai file unduhan siap.";
 if(/audio|mp3|spotify|bandcamp|soundcloud|platform|source/i.test(subject))
   return "Pencarian, sumber, dan unduhan audio diperbaiki agar identitas platform tetap sesuai.";
 if(/lang|translat|rtl|locale/i.test(subject))
   return "Sistem penerjemahan antarmuka dan tata letak berbagai bahasa diperbaiki.";
 if(/notification|release.note|bell/i.test(subject))
   return "Pusat notifikasi dan informasi pembaruan website diperbaiki.";
 if(/apk|gradle|android|code.to/i.test(subject))
   return "Fitur pembuatan APK dan pengolahan kode diperbaiki.";
 if(/membership|payment|checkout|member/i.test(subject))
   return "Fitur membership dan pembayaran diperbarui.";
 return (type==="feature"?"Fitur baru":type==="fix"?"Perbaikan":"Pembaruan")+" pada "+section+" telah diterbitkan.";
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
      notes.push({
        id:"v2-auto-"+hash.slice(0,16),
        type,
        title:CATEGORY_PREFIX[type]+" · "+section,
        body:summaryInIndonesian(subject,section,type),
        date:date.toISOString().slice(0,10),
        details:["Perubahan kode produk telah diterbitkan.","Referensi perubahan: "+hash.slice(0,10)],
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
