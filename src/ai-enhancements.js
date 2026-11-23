/* Account-bound ARYANZZ Credits and AI personality. No public top-up endpoint:
   credits are a non-monetary beta allowance, not a payment ledger. */
// One-time welcome credits apply to verified/activated accounts, including
// legacy members who joined before the offer. Guest IDs cannot spend bonus
// credits until their existing ID is activated, preventing guest-ID farming.
export const WELCOME_BONUS_CREDITS=1000;
export const WELCOME_BONUS_START=Date.parse("2026-11-23T00:00:00+07:00");
export const CREDIT_COSTS=Object.freeze({chat:1,image:5,webExtra:0,welcome:WELCOME_BONUS_CREDITS});
const ddl=[
 "CREATE TABLE IF NOT EXISTS ai_credit_wallet (user_id TEXT PRIMARY KEY,balance INTEGER NOT NULL CHECK(balance>=0),updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE IF NOT EXISTS ai_credit_ledger (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE INDEX IF NOT EXISTS ai_credit_ledger_user ON ai_credit_ledger(user_id,created_at DESC)",
 "CREATE TABLE IF NOT EXISTS ai_welcome_grants (user_id TEXT PRIMARY KEY,amount INTEGER NOT NULL CHECK(amount=1000),created_at INTEGER NOT NULL,applied_at INTEGER,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE IF NOT EXISTS ai_persona_settings (user_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',style TEXT NOT NULL DEFAULT 'adaptive',updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
];
const allowedStyles=new Set(["adaptive","friendly","gaul","concise","detailed","professional"]);
export async function ensureCreditSchema(db){
 const count=await db.prepare("SELECT count(*) AS c FROM sqlite_master WHERE type='table' AND name IN ('ai_credit_wallet','ai_credit_ledger','ai_persona_settings','ai_welcome_grants')").first();
 if(Number(count?.c)===4)return;
 for(const sql of ddl)await db.prepare(sql).run();
}
export async function creditBalance(db,userId){
 await ensureCreditSchema(db);
 const now=Date.now();
 // Preserve wallet balances and apply a one-time grant to every activated
 // account, including older members. The grant table prevents refresh abuse.
 await db.prepare("INSERT OR IGNORE INTO ai_credit_wallet(user_id,balance,updated_at) VALUES(?1,0,?2)").bind(userId,now).run();
 const owner=await db.prepare("SELECT created_at AS createdAt,role FROM auth_users WHERE id=?1").bind(userId).first();
 // Legacy visitor IDs that were actually stored before launch also qualify.
 // Brand-new disposable guest IDs do NOT: otherwise clearing browser storage
 // could mint unlimited credits. One grant per persisted D1 user ID only.
 const role=String(owner?.role||"").toLowerCase();
 const legacyGuest=role==="guest"&&Number(owner?.createdAt)>0&&Number(owner.createdAt)<WELCOME_BONUS_START;
 if(["member","owner","admin","developer"].includes(role)||legacyGuest){
  // The grant record and balance update are committed in the same D1 transaction.
  // A partially failed database call is safe to retry; applied_at is the guard.
  await db.prepare("INSERT OR IGNORE INTO ai_welcome_grants(user_id,amount,created_at,applied_at) VALUES(?1,?2,?3,NULL)")
   .bind(userId,WELCOME_BONUS_CREDITS,now).run();
  const statements=[
   db.prepare("UPDATE ai_credit_wallet SET balance=balance+?1,updated_at=?2 WHERE user_id=?3 AND EXISTS (SELECT 1 FROM ai_welcome_grants WHERE user_id=?3 AND applied_at IS NULL)")
    .bind(WELCOME_BONUS_CREDITS,now,userId),
   db.prepare("UPDATE ai_welcome_grants SET applied_at=?1 WHERE user_id=?2 AND applied_at IS NULL").bind(now,userId),
   db.prepare("INSERT OR IGNORE INTO ai_credit_ledger(id,user_id,amount,reason,created_at) SELECT 'welcome:'||user_id,user_id,amount,'welcome_once',?1 FROM ai_welcome_grants WHERE user_id=?2 AND applied_at IS NOT NULL")
    .bind(now,userId)
  ];
  if(typeof db.batch!=="function")throw Error("AI_WELCOME_REQUIRES_ATOMIC_D1");
  await db.batch(statements);
 }
 const record=await db.prepare("SELECT balance FROM ai_credit_wallet WHERE user_id=?1").bind(userId).first();
 return Math.max(0,Number(record?.balance||0));
}
async function modifyCredits(db,userId,amount,reason){
 if(!Number.isInteger(amount)||amount===0||Math.abs(amount)>500)throw Error("INVALID_AI_CREDITS_DELTA");
 const now=Date.now();
 const stmt=amount<0?
  db.prepare("UPDATE ai_credit_wallet SET balance=balance+?1,updated_at=?2 WHERE user_id=?3 AND balance>=?4").bind(amount,now,userId,-amount):
  db.prepare("UPDATE ai_credit_wallet SET balance=balance+?1,updated_at=?2 WHERE user_id=?3").bind(amount,now,userId);
 const result=await stmt.run();
 if(Number(result?.meta?.changes||0)<1)return false;
 try{
  await db.prepare("INSERT INTO ai_credit_ledger(id,user_id,amount,reason,created_at) VALUES(?1,?2,?3,?4,?5)").bind(crypto.randomUUID(),userId,amount,reason,now).run();
 }catch(error){
  await db.prepare("UPDATE ai_credit_wallet SET balance=balance+?1,updated_at=?2 WHERE user_id=?3").bind(-amount,Date.now(),userId).run();
  throw error;
 }
 return true;
}
export async function reserveCredits(db,userId,cost,reason){
 await creditBalance(db,userId);
 if(!await modifyCredits(db,userId,-cost,reason))return null;
 let refunded=false,inFlight=null;
 return {refund:async()=>{
  if(refunded)return true;
  if(inFlight)return inFlight;
  // Do not mark the refund complete before D1 confirms the wallet write.
  // If D1 temporarily fails, the caller can retry this same reservation.
  inFlight=(async()=>{
   const ok=await modifyCredits(db,userId,cost,"refund_"+reason);
   if(!ok)throw Error("AI_REFUND_WALLET_WRITE_FAILED");
   refunded=true;return true;
  })().finally(()=>{inFlight=null;});
  return inFlight;
 }};
}
export async function personaFor(db,userId){
 await ensureCreditSchema(db);
 const row=await db.prepare("SELECT display_name,style FROM ai_persona_settings WHERE user_id=?1").bind(userId).first();
 const style="adaptive"; // Legacy styles converge to one context-adaptive experience.
 return {displayName:String(row?.display_name||""),style};
}
export async function savePersona(db,userId,body){
 const style="adaptive",displayName=String(body?.displayName||"").trim().slice(0,48);
 if(!allowedStyles.has(style))return null;
 await ensureCreditSchema(db);
 await db.prepare("INSERT INTO ai_persona_settings(user_id,display_name,style,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,style=excluded.style,updated_at=excluded.updated_at").bind(userId,displayName,style,Date.now()).run();
 return {style,displayName};
}
export const personaInstruction=persona=>{
 const map={adaptive:"Gunakan satu gaya Adaptif yang menggabungkan keramahan, bahasa gaul yang natural bila cocok, ringkas untuk pertanyaan sederhana, mendetail dan analitis untuk persoalan kompleks, serta profesional ketika konteks formal. Ikuti pilihan bahasa dan sapaan pengguna, jangan mengarang fakta, dan jangan menebak kepribadian, kondisi kesehatan atau emosi pengguna.",
 friendly:"Gunakan bahasa yang santai, hangat, dan tidak menggurui.",
 gaul:"Gunakan bahasa Indonesia gaul yang alami dan konsisten sepanjang percakapan ini, tidak kaku atau birokratis. Ikuti pilihan sapaan pengguna (aku/kamu atau gue/lo), jangan memaksakan slang dan jangan mengorbankan ketepatan fakta atau kode.",
 concise:"Jawab singkat, jelas, langsung ke tindakan yang berguna.",
 detailed:"Jawab terstruktur dengan analisis, contoh, dan penjelasan ketika membantu.",
 professional:"Gunakan bahasa profesional dan tepat, tetap manusiawi."};
 const name=String(persona?.displayName||"").replace(/[<>]/g,"").slice(0,48);
 return (map[persona?.style]||map.adaptive)+(name?" Pengguna memilih dipanggil "+JSON.stringify(name)+".":"");
};
export function conversationContext(rows,maxChars=34000,{codeTask=false}={}){
 // D1 query supplies newest-first. Select the most recent turns within the
 // token budget, then reverse ONCE so the model sees chronological dialogue.
 // Previously we reversed twice, sending newest messages ahead of old ones
 // and making the model answer a previous question again.
 let count=0;const newest=[];
 for(const row of rows||[]){
  const original=String(row.content||"");
  // Large generated game files must remain visible for a later "gabungkan
  // kode yang tadi" request. Ordinary chat stays trimmed for low latency.
  const perTurn=codeTask?20000:4500;
  let content=original.length>perTurn?original.slice(0,perTurn)+
   (codeTask?"\n[Bagian akhir berkas ini tidak tersedia di konteks; jangan mengarang potongannya.]":""):original;
  if(row.role==="assistant"&&content.startsWith("ARYANZZ_MEDIA_V1:")){
   try{
    const item=JSON.parse(content.slice("ARYANZZ_MEDIA_V1:".length));
    const types={image:"gambar",video:"video",voice:"suara MP3",music:"musik original"};
    if(types[item.kind]){
     // Same conversation context across chat and media, without exposing
     // huge/expired URLs or mistaking serialized JSON for model instructions.
     const prompt=String(item.prompt||"").slice(0,500);
     content="Media "+types[item.kind]+" berhasil dibuat sebelumnya dengan permintaan: "+prompt+
      ". Media ini tercatat dalam riwayat; hasil visual/audio tidak sedang dianalisis oleh model teks.";
    }
   }catch{content="[Riwayat media tidak terbaca]";}
  }
  if(!content||!["user","assistant"].includes(row.role))continue;
  if(count+content.length>maxChars)break;
  newest.push({role:row.role,content});
  count+=content.length;
  if(newest.length>=26)break;
 }
 return newest.reverse();
}
export async function searchCurrentWeb(env,text,prior){
 if(typeof env.AI?.websearch!=="function")throw Error("CLOUDFLARE_WEBSEARCH_NOT_AVAILABLE");
 // Automatic, task-scoped search after a current-information request.
 const latestUser=prior.find(row=>row.role==="user");
 const query=String(text||"").trim().slice(0,400);
 if(!query)throw Error("EMPTY_WEB_QUERY");
 const result=await env.AI.websearch({gatewayId:"default",provider:"ceramic",query,limit:4});
 if(!result?.ok)throw Error("CLOUDFLARE_SEARCH_GATEWAY_REJECTED");
 const data=await result.json();
 const sources=[];
 for(const r of Array.isArray(data?.items)?data.items:[]){
  try{
   const u=new URL(String(r?.url||""));
   if(!["https:","http:"].includes(u.protocol)||u.username||u.password)continue;
   sources.push({title:String(r?.title||u.hostname).slice(0,140),url:u.href,
    description:String(r?.description||"").slice(0,400)});
  }catch{}
 }
 if(!sources.length)throw Error("CLOUDFLARE_SEARCH_NO_RESULTS");
 return sources.slice(0,4);
}
