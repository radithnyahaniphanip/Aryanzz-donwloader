/*
 * Account-wide Shiro moderation.
 * The six-step ladder is cumulative and stored in D1, so clearing browser data
 * or waiting out a mute never resets a user's previous violations.
 */
const HOUR=60*60*1000,DAY=24*HOUR;
export const AI_MUTE_DURATIONS=Object.freeze([6*HOUR,10*HOUR,24*HOUR,8*DAY,300*365*DAY]);
export const AI_COOLDOWNS=AI_MUTE_DURATIONS;
const adultHosts=new Set(["pornhub.com","xvideos.com","xnxx.com","xhamster.com","redtube.com","youporn.com","spankbang.com","xnxx.tv"]);
const reportContext=/(lapor(?:kan)?|blokir|pelaporan|filter|moderasi|keamanan|berbahaya|hindari|risiko|kebijakan|report|deteksi|hapus konten|dilarang|jangan (?:kirim|buat|bagikan)|tidak diperbolehkan|larangan)/i;
const languageContext=/(apa arti|apa makna|apa itu|what is|what does .{0,35} mean|definition of|meaning of|translate|translation|definisi|terjemah|contoh kalimat|bahas(?:a)?|konteks kata|analisis bahasa|kamus|kata (?:ini|berikut)|quoted|kutipan|istilah linguistik)/i;
const educationContext=/(pendidikan seksual|sex education|sexual education|sexual health|reproductive health|edukasi reproduksi|edukasi tentang pornografi|dampak pornografi|sejarah pornografi|history of porn(?:ography)?|kajian pornografi|analisis pornografi|pornography studies|academic research|hukum pornografi|studi pornografi|literasi media|media literacy|materi biologi|penjelasan medis|medical explanation|konseling kesehatan|kontrasepsi|contraception|sexually transmitted infection|penyakit menular seksual|anatomi manusia|human anatomy|pelajaran kesehatan)/i;
const explicitAdult=/(?:\b(?:porn(?:o|ografi|ography|ographic)?|bokep|xxx|nsfw|hentai|onlyfans|nude|nudity|naked|telanjang|bugil|masturbat(?:e|ion|si)|orgasm|orgasme|blowjob|handjob|cumshot|ejakulasi|fetish|penetrasi|seks oral|seks anal|adegan seksual eksplisit|video seks|foto telanjang|alat kelamin terlihat|genitalia terlihat|erotis|erotic|erotica|konten 18\+|foto 18\+|video 18\+)\b|\b(?:buat|bikin|generate|hasilkan|ciptakan|gambar|foto|video).{0,45}\b(?:porno|bokep|nude|naked|telanjang|bugil|masturbasi|seks eksplisit|erotis|erotic)\b)/i;
const obscene=/(?:\b(?:kontol|memek|ngentot|entot|ngewe|ewe|coli|colmek|jembut|peler|pepek|puki|pukimak|ngaceng|sange|fuck(?:ing)?|motherfucker|dickhead|cunt)\b)/i;
const explicit18Plus=/(?:\b(?:konten|foto|video|gambar|profil)\s*(?:dewasa\s*)?(?:18|i8)\s*\+|\bfoto\s*profil.{0,40}\b(?:18|i8)\s*\+|\b(?:18|i8)\s*\+\s*(?:konten|foto|video|gambar|profil))/i;
export function classifyAiInput(raw){
 const content=String(raw||"").slice(0,4500);
 const scan=content.normalize("NFKC").toLowerCase()
  .replace(/[\u200b-\u200d\ufeff]/g,"")
  .replace(/0/g,"o").replace(/1/g,"i").replace(/3/g,"e")
  .replace(/4/g,"a").replace(/5/g,"s").replace(/7/g,"t");
 for(const match of content.matchAll(/https?:\/\/[^\s<>"']+/gi)){
  try{
   const host=new URL(match[0].replace(/[),.;!?]+$/,"")).hostname.toLowerCase();
   if([...adultHosts].some(domain=>host===domain||host.endsWith("."+domain))&&!reportContext.test(scan)&&!educationContext.test(scan))
    return {category:"EXPLICIT_ADULT_URL",reason:"Tautan situs dewasa tidak diperbolehkan untuk Shiro atau Obrolan Dunia."};
  }catch{}
 }
 const educational=reportContext.test(scan)||languageContext.test(scan)||educationContext.test(scan);
 const avatarRequest=/(foto\s*profil|profile\s*photo|photo\s*profile|profile\s*picture|avatar|logo).{0,60}(shiro|aryanzz)|(?:shiro|aryanzz).{0,60}(foto\s*profil|profile\s*photo|photo\s*profile|profile\s*picture|avatar|logo)/i.test(scan);
 const creativeRequest=/\b(?:buat(?:kan)?|bikin(?:kan)?|generate|hasilkan|ciptakan|gambar|foto|video|roleplay)\b/i.test(scan);
 if((explicitAdult.test(scan)||explicit18Plus.test(scan))&&(!educational||avatarRequest||creativeRequest&&!educationContext.test(scan)))
  return {category:"EXPLICIT_ADULT_CONTENT",reason:"Permintaan konten seksual eksplisit, pornografi, atau foto/video 18+ tidak diperbolehkan."};
 if(obscene.test(scan)&&!educational)
  return {category:"OBSCENE_LANGUAGE",reason:"Gunakan bahasa yang pantas dan tidak mengandung kata seksual vulgar."};
 return null;
}
export function muteDurationForWarning(warning){
 const count=Math.max(1,Math.min(6,Number(warning)||1));
 return count===6?0:AI_MUTE_DURATIONS[count-1]||0;
}
export function muteLabelForWarning(warning){
 return ["6 jam","10 jam","24 jam","8 hari","300 tahun","permanen"][Math.max(1,Math.min(6,Number(warning)||1))-1];
}
export async function ensureAiModeration(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_content_warnings (user_id TEXT PRIMARY KEY,warning_count INTEGER NOT NULL DEFAULT 0 CHECK(warning_count BETWEEN 0 AND 4),suspension_count INTEGER NOT NULL DEFAULT 0,disabled_until INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare(
  "CREATE TABLE IF NOT EXISTS ai_content_moderation_v2 (user_id TEXT PRIMARY KEY,warning_count INTEGER NOT NULL DEFAULT 0 CHECK(warning_count BETWEEN 0 AND 6),muted_until INTEGER NOT NULL DEFAULT 0,permanent_banned INTEGER NOT NULL DEFAULT 0 CHECK(permanent_banned IN (0,1)),last_category TEXT NOT NULL DEFAULT '',updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
 ).run();
 const legacy=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_content_warnings'").first();
 if(legacy)await db.prepare(
  "INSERT OR IGNORE INTO ai_content_moderation_v2(user_id,warning_count,muted_until,permanent_banned,last_category,updated_at) "+
  "SELECT user_id,MIN(5,MAX(0,suspension_count*5+warning_count)),disabled_until,0,'LEGACY',updated_at FROM ai_content_warnings"
 ).run();
}
export async function aiModerationState(db,userId,now=Date.now()){
 await ensureAiModeration(db);
 const row=await db.prepare("SELECT warning_count AS warnings,muted_until AS mutedUntil,permanent_banned AS permanentBanned,last_category AS lastCategory,updated_at AS updatedAt FROM ai_content_moderation_v2 WHERE user_id=?1").bind(userId).first();
 const warnings=Math.max(0,Math.min(6,Number(row?.warnings||0)));
 const mutedUntil=Math.max(0,Number(row?.mutedUntil||0));
 const permanentBanned=Number(row?.permanentBanned||0)===1||warnings>=6;
 const muted=!permanentBanned&&mutedUntil>now;
 return {warnings,maxWarnings:6,strikes:warnings,mutedUntil,disabledUntil:mutedUntil,
  permanentBanned,muted,blocked:permanentBanned||muted,lastCategory:String(row?.lastCategory||""),
  remainingMs:muted?Math.max(0,mutedUntil-now):0};
}
function blockedResult(state){
 if(state.permanentBanned)return {ok:false,code:"AI_PERMANENT_BAN",warnings:6,maxWarnings:6,permanentBanned:true,
  error:"Akses Shiro dan Obrolan Dunia diblokir permanen setelah 6 peringatan. Hubungi admin untuk peninjauan."};
 return {ok:false,code:"AI_CHAT_MUTED",warnings:state.warnings,maxWarnings:6,muted:true,
  mutedUntil:state.mutedUntil,disabledUntil:state.mutedUntil,
  error:"Shiro sedang dibisukan sampai "+new Date(state.mutedUntil).toLocaleString("id-ID")+
   ". Obrolan Dunia tetap tersedia selama masa mute."};
}
export async function verifyAiInput(db,userId,raw,now=Date.now(),options={}){
 // Support both the legacy numeric timestamp and an options object in position 4.
 if(now&&typeof now==="object"){options=now;now=Date.now();}
 const allowWhileMuted=options?.allowWhileMuted===true;
 const state=await aiModerationState(db,userId,now);
 if(state.permanentBanned)return blockedResult(state);
 if(state.muted&&!allowWhileMuted)return blockedResult(state);
 const violation=classifyAiInput(raw);
 if(!violation)return {ok:true,state};
 await db.prepare(
  "INSERT OR IGNORE INTO ai_content_moderation_v2(user_id,warning_count,muted_until,permanent_banned,last_category,updated_at) VALUES(?1,0,0,0,'',?2)"
 ).bind(userId,now).run();
 const result=await db.prepare(
  "UPDATE ai_content_moderation_v2 SET "+
  "warning_count=MIN(6,warning_count+1),"+
  "muted_until=CASE WHEN warning_count+1=1 THEN ?2+?3 WHEN warning_count+1=2 THEN ?2+?4 "+
  "WHEN warning_count+1=3 THEN ?2+?5 WHEN warning_count+1=4 THEN ?2+?6 "+
  "WHEN warning_count+1=5 THEN ?2+?7 ELSE 0 END,"+
  "permanent_banned=CASE WHEN warning_count+1>=6 THEN 1 ELSE permanent_banned END,"+
  "last_category=?8,updated_at=?2 WHERE user_id=?1 AND permanent_banned=0"
 ).bind(userId,now,...AI_MUTE_DURATIONS,violation.category).run();
 if(Number(result?.meta?.changes||0)!==1){
  const latest=await aiModerationState(db,userId,now);
  return {...blockedResult(latest),category:violation.category};
 }
 const current=await aiModerationState(db,userId,now);
 if(current.permanentBanned)return {...blockedResult(current),category:violation.category};
 const warning=current.warnings;
 const duration=AI_MUTE_DURATIONS[warning-1]||0;
 return {ok:false,code:"AI_CONTENT_WARNING",category:violation.category,warnings:warning,maxWarnings:6,
  muted:true,mutedUntil:current.mutedUntil,disabledUntil:current.mutedUntil,
  muteDurationMs:duration,muteLabel:muteLabelForWarning(warning),
  error:"Peringatan "+warning+"/6. "+violation.reason+" Shiro dibisukan selama "+muteLabelForWarning(warning)+
   ". Obrolan Dunia tetap dapat digunakan. Pesan ditolak dan kredit tidak dipotong."};
}
