import {creditBalance,reserveCredits} from "./ai-enhancements.js";
export const WORLD_CHAT_COST=5;
const MAX_MESSAGE=500;
const ADULT_URLS=/(?:pornhub\.com|xvideos\.com|xnxx\.com|xhamster\.com|redtube\.com|youporn\.com|spankbang\.com)/i;
const EXPLICIT_TEXT=/\b(?:pornografi|pornographic|pornhub|porno|xxx|nsfw|seksual\s+eksplisit|sexually\s+explicit|sexual\s+content|konten\s+dewasa|adult\s+content|telanjang|bugil|masturb\w*|alat\s+kelamin)\b/i;
export function classifyWorldChatMessage(raw){
 const text=String(raw||"").trim();
 if(!text)return {ok:false,reason:"Pesan tidak boleh kosong."};
 if(text.length>MAX_MESSAGE)return {ok:false,reason:"Pesan maksimal 500 karakter."};
 if(ADULT_URLS.test(text)||EXPLICIT_TEXT.test(text))return {ok:false,reason:"Obrolan Dunia tidak menerima tautan atau konten seksual eksplisit."};
 if(/(.)\1{18,}/u.test(text))return {ok:false,reason:"Pesan terlihat seperti spam."};
 return {ok:true};
}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
async function bodyOf(request){
 const size=Number(request.headers.get("content-length")||0);
 if(size>12000)return null;
 try{const value=await request.json();return value&&typeof value==="object"&&!Array.isArray(value)?value:null;}catch{return null;}
}
async function ensureWorldChatTables(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS world_chat_messages (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 500),created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS world_chat_messages_latest ON world_chat_messages(created_at DESC)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS world_chat_messages_user_latest ON world_chat_messages(user_id,created_at DESC)").run();
}
async function messageRows(db,limit=60){
 const rows=await db.prepare(
  "SELECT m.id,m.user_id AS userId,m.message,m.created_at AS createdAt,COALESCE(NULLIF(u.full_name,''),'Pengguna ARYANZZ') AS displayName "+
  "FROM world_chat_messages m JOIN auth_users u ON u.id=m.user_id ORDER BY m.created_at DESC LIMIT ?1"
 ).bind(limit).all();
 return (rows?.results||[]).reverse();
}
export async function handleWorldChat(request,db,user){
 await ensureWorldChatTables(db);
 if(request.method==="GET"){
  const now=Date.now();
  const [messages,balance,activity]=await Promise.all([
   messageRows(db),
   creditBalance(db,user.id),
   db.prepare("SELECT COUNT(DISTINCT user_id) AS total FROM world_chat_messages WHERE created_at>?1")
    .bind(now-5*60*1000).first()
  ]);
  return json({ok:true,messages,balance,cost:WORLD_CHAT_COST,ownUserId:user.id,
   activePlayers:Number(activity?.total||0),activityWindowSeconds:300,updatedAt:now});
 }
 if(request.method!=="POST")return json({ok:false,code:"METHOD_NOT_ALLOWED",error:"Metode tidak didukung."},405);
 const body=await bodyOf(request);
 const message=String(body?.message||"").trim();
 const check=classifyWorldChatMessage(message);
 if(!check.ok)return json({ok:false,code:"WORLD_CHAT_MESSAGE_REJECTED",error:check.reason},400);
 const now=Date.now();
 const recent=await db.prepare("SELECT COUNT(*) AS total FROM world_chat_messages WHERE user_id=?1 AND created_at>?2").bind(user.id,now-60*1000).first();
 if(Number(recent?.total||0)>=12)return json({ok:false,code:"WORLD_CHAT_RATE_LIMIT",error:"Batas sementara 12 pesan per menit. Tunggu sebentar sebelum mengirim lagi."},429);
 const reservation=await reserveCredits(db,user.id,WORLD_CHAT_COST,"world_chat_message");
 if(!reservation)return json({ok:false,code:"INSUFFICIENT_CREDITS",error:"Saldo tidak cukup. Setiap pesan Obrolan Dunia memerlukan 5 Credits.",balance:await creditBalance(db,user.id),cost:WORLD_CHAT_COST},402);
 const id=crypto.randomUUID();
 try{
  await db.prepare("INSERT INTO world_chat_messages(id,user_id,message,created_at) VALUES(?1,?2,?3,?4)").bind(id,user.id,message,now).run();
  const row=await db.prepare("SELECT m.id,m.user_id AS userId,m.message,m.created_at AS createdAt,COALESCE(NULLIF(u.full_name,''),'Pengguna ARYANZZ') AS displayName FROM world_chat_messages m JOIN auth_users u ON u.id=m.user_id WHERE m.id=?1 LIMIT 1").bind(id).first();
  return json({ok:true,message:row,balance:await creditBalance(db,user.id),cost:WORLD_CHAT_COST});
 }catch(error){
  await reservation.refund();
  throw error;
 }
}
