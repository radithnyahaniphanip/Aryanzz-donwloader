/* Account-bound ARYANZZ Credits and AI personality. No public top-up endpoint:
   credits are a non-monetary beta allowance, not a payment ledger. */
export const CREDIT_COSTS=Object.freeze({chat:1,image:5,webExtra:0,welcome:0});
const ddl=[
 "CREATE TABLE IF NOT EXISTS ai_credit_wallet (user_id TEXT PRIMARY KEY,balance INTEGER NOT NULL CHECK(balance>=0),updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE IF NOT EXISTS ai_credit_ledger (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE INDEX IF NOT EXISTS ai_credit_ledger_user ON ai_credit_ledger(user_id,created_at DESC)",
 "CREATE TABLE IF NOT EXISTS ai_persona_settings (user_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',style TEXT NOT NULL DEFAULT 'adaptive',updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
];
const allowedStyles=new Set(["adaptive","friendly","gaul","concise","detailed","professional"]);
export async function ensureCreditSchema(db){
 const count=await db.prepare("SELECT count(*) AS c FROM sqlite_master WHERE type='table' AND name IN ('ai_credit_wallet','ai_credit_ledger','ai_persona_settings')").first();
 if(Number(count?.c)===3)return;
 for(const sql of ddl)await db.prepare(sql).run();
}
export async function creditBalance(db,userId){
 await ensureCreditSchema(db);
 const now=Date.now();
 const inserted=await db.prepare("INSERT OR IGNORE INTO ai_credit_wallet(user_id,balance,updated_at) VALUES(?1,?2,?3)").bind(userId,CREDIT_COSTS.welcome,now).run();
 if(Number(inserted?.meta?.changes||0)>0&&CREDIT_COSTS.welcome>0){
  await db.prepare("INSERT INTO ai_credit_ledger(id,user_id,amount,reason,created_at) VALUES(?1,?2,?3,'welcome_once',?4)").bind(crypto.randomUUID(),userId,CREDIT_COSTS.welcome,now).run();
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
 const style=allowedStyles.has(row?.style)?row.style:"adaptive";
 return {displayName:String(row?.display_name||""),style};
}
export async function savePersona(db,userId,body){
 const style=String(body?.style||"adaptive"),displayName=String(body?.displayName||"").trim().slice(0,48);
 if(!allowedStyles.has(style))return null;
 await ensureCreditSchema(db);
 await db.prepare("INSERT INTO ai_persona_settings(user_id,display_name,style,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,style=excluded.style,updated_at=excluded.updated_at").bind(userId,displayName,style,Date.now()).run();
 return {style,displayName};
}
export const personaInstruction=persona=>{
 const map={adaptive:"Sesuaikan tingkat formalitas, panjang jawaban, dan nada bicara dengan cara pengguna menulis tanpa mengasumsikan identitas, kondisi kesehatan, atau kepribadiannya.",
 friendly:"Gunakan bahasa yang santai, hangat, dan tidak menggurui.",
 gaul:"Gunakan bahasa Indonesia gaul yang alami dan konsisten sepanjang percakapan ini, tidak kaku atau birokratis. Ikuti pilihan sapaan pengguna (aku/kamu atau gue/lo), jangan memaksakan slang dan jangan mengorbankan ketepatan fakta atau kode.",
 concise:"Jawab singkat, jelas, langsung ke tindakan yang berguna.",
 detailed:"Jawab terstruktur dengan analisis, contoh, dan penjelasan ketika membantu.",
 professional:"Gunakan bahasa profesional dan tepat, tetap manusiawi."};
 const name=String(persona?.displayName||"").replace(/[<>]/g,"").slice(0,48);
 return (map[persona?.style]||map.adaptive)+(name?" Pengguna memilih dipanggil "+JSON.stringify(name)+".":"");
};
export function conversationContext(rows,maxChars=34000){
 let count=0;const selected=[];
 for(const row of [...rows].reverse()){
  const content=String(row.content||"").slice(0,4500);
  if(!content)continue;
  if(count+content.length>maxChars)break;
  selected.push({role:row.role,content});
  count+=content.length;
 }
 return selected.reverse();
}
export async function searchCurrentWeb(env,text,prior){
 if(typeof env.AI?.websearch!=="function")throw Error("CLOUDFLARE_WEBSEARCH_NOT_AVAILABLE");
 // Automatic, task-scoped search after a current-information request.
 const latestUser=prior.find(row=>row.role==="user");
 const query=((String(latestUser?.content||"").slice(0,100)+" "+String(text||"")).trim()).slice(0,400);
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
