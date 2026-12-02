const HOUR=60*60*1000;
const DAY=24*HOUR;
export const SHIRO_PROFILE_MUTES=Object.freeze([6*HOUR,10*HOUR,24*HOUR,8*DAY,300*365*DAY]);
const PROFILE_INTENT=/(?:\b(?:profil|foto\s+profil|photo\s+(?:profil|profile)|avatar|gambar\s+profil|logo)\b.{0,70}\b(?:shiro|ai|pasang|buat|bikin|ganti|upgrade|perbarui|terapkan|jadikan)\b)|(?:\b(?:shiro|ai)\b.{0,70}\b(?:profil|foto|photo|avatar|gambar|logo)\b)|(?:\b(?:pasang|buat(?:kan)?|bikin(?:kan)?|upgrade|ganti|perbarui|terapkan|jadikan)\b.{0,70}\b(?:foto\s+profil|photo\s+(?:profil|profile)|avatar|logo)\b)/i;
const EXPLICIT_PROFILE_CONTENT=/(?:\b(?:porn(?:o|ografi)?|pornographic|xxx|nsfw|seks(?:ual)?\s+eksplisit|sexually\s+explicit|sexual\s+content|konten\s+dewasa|adult\s+content|telanjang|bugil|nude|naked|masturb\w*|fetish|alat\s+kelamin|genital|cabul|mesum|jorok|vulgar|lewd|obscene|erotis\s+eksplisit)\b|18\s*\+)/i;
const PROTECTIVE_CONTEXT=/(?:jangan|tidak|bukan)\s+(?:(?:buat|membuat|bikin|bikinkan|pasang|memasang|tampilkan|menampilkan|gunakan|menggunakan|hasilkan|menghasilkan|ada|memuat|mengandung)\b.{0,55})?(?:\b(?:porn(?:o|ografi)?|pornographic|xxx|nsfw|seks(?:ual)?|sexually\s+explicit|sexual\s+content|konten\s+dewasa|adult\s+content|telanjang|bugil|nude|naked|cabul|mesum|jorok|vulgar|lewd|obscene)\b|18\s*\+)|(?:hindari|tolak|blokir|filter|cegah|mencegah|moderasi|keamanan|lapor|report|tanpa|tidak\s+boleh)\b.{0,45}(?:\b(?:porn(?:o|ografi)?|pornographic|xxx|nsfw|seks(?:ual)?|sexually\s+explicit|sexual\s+content|konten\s+dewasa|adult\s+content|telanjang|bugil|nude|naked|cabul|mesum|jorok|vulgar|lewd|obscene)\b|18\s*\+)/i;
export function isShiroProfileAction(raw){
 return PROFILE_INTENT.test(String(raw||"").slice(0,4500));
}
export function classifyShiroProfileContent(raw,{forceProfile=false}={}){
 const content=String(raw||"").slice(0,4500);
 if(!content.trim()||(!forceProfile&&!isShiroProfileAction(content)))return null;
 if(PROTECTIVE_CONTEXT.test(content))return null;
 if(!EXPLICIT_PROFILE_CONTENT.test(content))return null;
 return {category:"EXPLICIT_ADULT_SHIRO_PROFILE",reason:"Profil Shiro tidak boleh memuat pornografi, ketelanjangan, atau konten seksual eksplisit."};
}
export function classifyShiroAvatarAssessment(raw){
 const value=String(raw||"").trim().toUpperCase();
 if(/^UNSAFE[.!]?$/.test(value))return {safe:false,category:"EXPLICIT_ADULT_SHIRO_AVATAR"};
 if(/^SAFE[.!]?$/.test(value))return {safe:true,category:null};
 return {safe:null,category:"SHIRO_AVATAR_REVIEW_UNCERTAIN"};
}
async function ensureTable(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS shiro_profile_moderation (user_id TEXT PRIMARY KEY,strike_count INTEGER NOT NULL DEFAULT 0 CHECK(strike_count BETWEEN 0 AND 6),muted_until INTEGER NOT NULL DEFAULT 0,banned_at INTEGER,last_category TEXT NOT NULL DEFAULT '',updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
}
export async function shiroProfileState(db,userId,now=Date.now()){
 await ensureTable(db);
 const row=await db.prepare("SELECT strike_count AS strikeCount,muted_until AS mutedUntil,banned_at AS bannedAt,last_category AS lastCategory FROM shiro_profile_moderation WHERE user_id=?1").bind(userId).first();
 const strikeCount=Math.max(0,Math.min(6,Number(row?.strikeCount||0)));
 const mutedUntil=Math.max(0,Number(row?.mutedUntil||0));
 const banned=!!row?.bannedAt;
 const muted=!banned&&mutedUntil>now;
 return {strikeCount,maxStrikes:6,mutedUntil,banned,muted,blocked:banned||muted,lastCategory:String(row?.lastCategory||"")};
}
export async function recordShiroProfileViolation(db,userId,category="EXPLICIT_ADULT_SHIRO_PROFILE",now=Date.now()){
 await ensureTable(db);
 await db.prepare("INSERT OR IGNORE INTO shiro_profile_moderation(user_id,strike_count,muted_until,banned_at,last_category,updated_at) VALUES(?1,0,0,NULL,'',?2)").bind(userId,now).run();
 const result=await db.prepare(
  "UPDATE shiro_profile_moderation SET strike_count=MIN(6,strike_count+1),"+
  "muted_until=CASE WHEN strike_count=0 THEN ?2+?3 WHEN strike_count=1 THEN ?2+?4 WHEN strike_count=2 THEN ?2+?5 WHEN strike_count=3 THEN ?2+?6 WHEN strike_count=4 THEN ?2+?7 ELSE muted_until END,"+
  "banned_at=CASE WHEN strike_count>=5 THEN ?2 ELSE banned_at END,last_category=?8,updated_at=?2 "+
  "WHERE user_id=?1 AND banned_at IS NULL AND muted_until<=?2"
 ).bind(userId,now,...SHIRO_PROFILE_MUTES,String(category||"EXPLICIT_ADULT_SHIRO_PROFILE").slice(0,80)).run();
 const state=await shiroProfileState(db,userId,now);
 return {...state,recorded:Number(result?.meta?.changes||0)===1};
}
