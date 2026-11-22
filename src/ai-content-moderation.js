/*
 * ARYANZZ AI chat/media moderation.
 * Do not punish benign safety reports, quoted language study, or ambiguous terms.
 * Four warning-only denials, fifth denial triggers a cooldown. New cycles after
 * each cooldown escalate 3d → 7d → 370d → 6 years. No permanent paid-wallet edits.
 */
const DAY=24*60*60*1000;
export const AI_COOLDOWNS=Object.freeze([3*DAY,7*DAY,370*DAY,6*365*DAY]);
const adultHosts=new Set(["pornhub.com","xvideos.com","xnxx.com","xhamster.com","redtube.com","youporn.com","spankbang.com"]);
const adultContext=/(lapor(?:kan)?|blokir|pelaporan|filter|keamanan|berbahaya|hindari|risiko|kebijakan|edukasi|report)/i;
const languageContext=/(apa arti|apa makna|definisi|terjemah|contoh kalimat|bahas(?:a)?|konteks kata|analisis bahasa|kamus|kata (?:ini|berikut)|quoted|kutipan)/i;
const obscene=/\b(?:kontol|memek|ngentot|bangsat|anjing|anjir|tolol|goblok|fuck(?:ing)?|motherfucker|bitch)\b/i;
export function classifyAiInput(raw){
 const content=String(raw||"").slice(0,4500);
 for(const match of content.matchAll(/https?:\/\/[^\s<>"']+/gi)){
  try{
   const host=new URL(match[0].replace(/[),.;!?]+$/,"")).hostname.toLowerCase();
   if([...adultHosts].some(domain=>host===domain||host.endsWith("."+domain))&&!adultContext.test(content))
    return {category:"EXPLICIT_ADULT_URL",reason:"Tautan situs dewasa tidak diperbolehkan untuk penggunaan AI."};
  }catch{}
 }
 if(obscene.test(content)&&!languageContext.test(content))
  return {category:"ABUSIVE_LANGUAGE",reason:"Gunakan bahasa yang tidak mengandung makian atau penghinaan."};
 return null;
}
export async function ensureAiModeration(db){
 const existing=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_content_warnings'").first();
 if(!existing)await db.prepare(
  "CREATE TABLE IF NOT EXISTS ai_content_warnings (user_id TEXT PRIMARY KEY,warning_count INTEGER NOT NULL DEFAULT 0 CHECK(warning_count BETWEEN 0 AND 4),suspension_count INTEGER NOT NULL DEFAULT 0,disabled_until INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
 ).run();
}
export async function aiModerationState(db,userId,now=Date.now()){
 await ensureAiModeration(db);
 const row=await db.prepare("SELECT warning_count AS warnings,suspension_count AS strikes,disabled_until AS disabledUntil FROM ai_content_warnings WHERE user_id=?1").bind(userId).first();
 return {warnings:Math.max(0,Math.min(4,Number(row?.warnings||0))),maxWarnings:5,
  strikes:Math.max(0,Number(row?.strikes||0)),disabledUntil:Math.max(0,Number(row?.disabledUntil||0)),
  blocked:Number(row?.disabledUntil||0)>now};
}
export async function verifyAiInput(db,userId,raw,now=Date.now()){
 const state=await aiModerationState(db,userId,now);
 if(state.blocked)return {ok:false,code:"AI_CHAT_COOLDOWN",warnings:5,maxWarnings:5,disabledUntil:state.disabledUntil,
  error:"Akses semua fitur ARYANZZ AI sedang ditangguhkan sampai "+new Date(state.disabledUntil).toISOString()+" karena 5 peringatan. Hubungi admin jika perlu peninjauan."};
 const violation=classifyAiInput(raw);
 if(!violation)return {ok:true,state};

 // Atomic conditional update ensures concurrent prompts cannot create a lost update.
 await db.prepare(
  "INSERT OR IGNORE INTO ai_content_warnings(user_id,warning_count,suspension_count,disabled_until,updated_at) VALUES(?1,0,0,0,?2)"
 ).bind(userId,now).run();
 const result=await db.prepare(
  "UPDATE ai_content_warnings SET warning_count=CASE WHEN warning_count>=4 THEN 0 ELSE warning_count+1 END,"+
  " suspension_count=CASE WHEN warning_count>=4 THEN suspension_count+1 ELSE suspension_count END,"+
  " disabled_until=CASE WHEN warning_count>=4 THEN ?2+CASE"+
  " WHEN suspension_count=0 THEN ?3 WHEN suspension_count=1 THEN ?4 WHEN suspension_count=2 THEN ?5 ELSE ?6 END"+
  " ELSE disabled_until END,updated_at=?2 WHERE user_id=?1 AND disabled_until<=?2"
 ).bind(userId,now,...AI_COOLDOWNS).run();
 if(Number(result?.meta?.changes||0)!==1)return {ok:false,code:"AI_MODERATION_RETRY",error:"Status peringatan berubah. Muat ulang sebelum mengirim ulang."};
 // In the unlikely event of overlapping fifth requests, re-read the authoritative state.
 const current=await aiModerationState(db,userId,now);
 if(current.blocked)return {ok:false,code:"AI_CHAT_COOLDOWN",warnings:5,maxWarnings:5,category:violation.category,
  disabledUntil:current.disabledUntil,error:"Peringatan 5/5. Seluruh fitur AI ditangguhkan hingga "+new Date(current.disabledUntil).toLocaleString("id-ID")+". Kamu bisa meminta peninjauan admin."};
 const count=current.warnings;
 return {ok:false,code:"AI_CONTENT_WARNING",category:violation.category,warnings:count,maxWarnings:5,
  error:"Peringatan "+count+"/5. "+violation.reason+" Pesan tidak diproses dan kredit tidak dipotong."};
}
