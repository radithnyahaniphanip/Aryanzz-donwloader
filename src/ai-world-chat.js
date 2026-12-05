import {creditBalance,reserveCredits} from "./ai-enhancements.js";
import {memberEntitlement,FREE_MESSAGES} from "./ai-membership.js";
export const WORLD_CHAT_COST=5;
export const WORLD_CHAT_FREE_DAILY_MESSAGES=FREE_MESSAGES;
export const WORLD_CHAT_ROOMS=Object.freeze([
 {id:"global",label:"Global",subtitle:"Semua pemain"},
 {id:"lounge",label:"Santai",subtitle:"Obrolan komunitas"},
 {id:"party",label:"Party",subtitle:"Diskusi tim publik"},
 {id:"guild",label:"Guild",subtitle:"Diskusi guild publik"}
]);
const ROOM_IDS=new Set(WORLD_CHAT_ROOMS.map(room=>room.id));
const WIB_OFFSET_MS=7*60*60*1000;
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
export function worldChatWibState(now=Date.now()){
 const local=new Date(now+WIB_OFFSET_MS);
 const day=local.toISOString().slice(0,10);
 const hour=local.getUTCHours();
 const open=hour>=4&&hour<18;
 const resetAt=Date.parse(day+"T00:00:00+07:00")+86400000;
 const opensAt=open?null:hour<4?Date.parse(day+"T04:00:00+07:00"):resetAt+4*60*60*1000;
 return {day,hour,open,opensAt,closesAt:Date.parse(day+"T18:00:00+07:00"),resetAt};
}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
async function bodyOf(request){
 const size=Number(request.headers.get("content-length")||0);
 if(size>12000)return null;
 try{const value=await request.json();return value&&typeof value==="object"&&!Array.isArray(value)?value:null;}catch{return null;}
}
function normalizeRoom(value){const room=String(value||"global").trim().toLowerCase();return ROOM_IDS.has(room)?room:"global";}
async function ensureWorldChatTables(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS world_chat_messages (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 500),room_id TEXT NOT NULL DEFAULT 'global',created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 const columns=await db.prepare("PRAGMA table_info(world_chat_messages)").all();
 if(!(columns?.results||[]).some(column=>String(column.name)==="room_id")){
  try{await db.prepare("ALTER TABLE world_chat_messages ADD COLUMN room_id TEXT NOT NULL DEFAULT 'global'").run();}
  catch(error){
   const refreshed=await db.prepare("PRAGMA table_info(world_chat_messages)").all();
   if(!(refreshed?.results||[]).some(column=>String(column.name)==="room_id"))throw error;
  }
 }
 await db.prepare("CREATE INDEX IF NOT EXISTS world_chat_messages_latest ON world_chat_messages(room_id,created_at DESC)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS world_chat_messages_user_latest ON world_chat_messages(user_id,created_at DESC)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS world_chat_presence (user_id TEXT NOT NULL,room_id TEXT NOT NULL,last_seen_at INTEGER NOT NULL,PRIMARY KEY(user_id,room_id),FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS world_chat_presence_room_latest ON world_chat_presence(room_id,last_seen_at DESC)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS world_chat_free_daily_usage (user_id TEXT NOT NULL,day TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0),PRIMARY KEY(user_id,day),FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
}
async function messageRows(db,roomId,limit=60){
 const rows=await db.prepare(
  "SELECT m.id,m.user_id AS userId,m.message,m.room_id AS roomId,m.created_at AS createdAt,COALESCE(NULLIF(u.full_name,''),'Pengguna ARYANZZ') AS displayName "+
  "FROM world_chat_messages m JOIN auth_users u ON u.id=m.user_id WHERE m.room_id=?1 ORDER BY m.created_at DESC LIMIT ?2"
 ).bind(roomId,limit).all();
 return (rows?.results||[]).reverse();
}
async function freeUsage(db,userId,day){
 const row=await db.prepare("SELECT used FROM world_chat_free_daily_usage WHERE user_id=?1 AND day=?2 LIMIT 1").bind(userId,day).first();
 const used=Math.max(0,Number(row?.used||0));
 return {used,remaining:Math.max(0,WORLD_CHAT_FREE_DAILY_MESSAGES-used),max:WORLD_CHAT_FREE_DAILY_MESSAGES};
}
async function accessFor(db,user,now){
 const role=String(user?.role||"").toLowerCase();
 const privileged=["owner","admin","developer"].includes(role);
 const membership=privileged?{tier:"owner",active:true}:await memberEntitlement(db,user.id,now);
 if(membership?.active)return {isFree:false,canSend:true,tier:membership.tier||"member",daily:null,window:null};
 const window=worldChatWibState(now);
 const daily=await freeUsage(db,user.id,window.day);
 return {isFree:true,canSend:window.open&&daily.remaining>0,tier:"free",daily,window};
}
async function reserveFreeDailyMessage(db,userId,day){
 await db.prepare("INSERT OR IGNORE INTO world_chat_free_daily_usage(user_id,day,used) VALUES(?1,?2,0)").bind(userId,day).run();
 const result=await db.prepare("UPDATE world_chat_free_daily_usage SET used=used+1 WHERE user_id=?1 AND day=?2 AND used<?3")
  .bind(userId,day,WORLD_CHAT_FREE_DAILY_MESSAGES).run();
 if(Number(result?.meta?.changes||0)!==1)return null;
 let refunded=false;
 return {refund:async()=>{
  if(refunded)return true;
  await db.prepare("UPDATE world_chat_free_daily_usage SET used=MAX(0,used-1) WHERE user_id=?1 AND day=?2").bind(userId,day).run();
  refunded=true;return true;
 }};
}
async function touchPresence(db,userId,roomId,now){
 await db.prepare("INSERT INTO world_chat_presence(user_id,room_id,last_seen_at) VALUES(?1,?2,?3) ON CONFLICT(user_id,room_id) DO UPDATE SET last_seen_at=excluded.last_seen_at")
  .bind(userId,roomId,now).run();
 await db.prepare("DELETE FROM world_chat_presence WHERE last_seen_at<?1").bind(now-90000).run();
 const row=await db.prepare("SELECT COUNT(*) AS total FROM world_chat_presence WHERE room_id=?1 AND last_seen_at>?2").bind(roomId,now-60000).first();
 return Math.max(0,Number(row?.total||0));
}
export async function handleWorldChat(request,db,user,env={},now=Date.now()){
 await ensureWorldChatTables(db);
 const url=new URL(request.url);
 if(request.method==="GET"){
  const roomId=normalizeRoom(url.searchParams.get("room"));
  const [messages,balance,access,onlineCount]=await Promise.all([
   messageRows(db,roomId),creditBalance(db,user.id),accessFor(db,user,now),touchPresence(db,user.id,roomId,now)
  ]);
  return json({ok:true,messages,balance,cost:access.isFree?0:WORLD_CHAT_COST,ownUserId:user.id,roomId,rooms:WORLD_CHAT_ROOMS,onlineCount,access,updatedAt:now});
 }
 if(request.method!=="POST")return json({ok:false,code:"METHOD_NOT_ALLOWED",error:"Metode tidak didukung."},405);
 const body=await bodyOf(request);
 const message=String(body?.message||"").trim();
 const check=classifyWorldChatMessage(message);
 if(!check.ok)return json({ok:false,code:"WORLD_CHAT_MESSAGE_REJECTED",error:check.reason},400);
 const roomId=normalizeRoom(body?.room);
 const access=await accessFor(db,user,now);
 if(access.isFree&&!access.window.open){
  const opensAt=access.window.opensAt;
  return json({ok:false,code:"WORLD_CHAT_FREE_WINDOW_CLOSED",
   error:"Akses chat gratis tersedia pukul 04.00–18.00 WIB. Kuota direset pukul 00.00 WIB dan chat dibuka kembali pukul 04.00 WIB.",
   access,opensAt,resetAt:access.window.resetAt},403);
 }
 if(access.isFree&&access.daily.remaining<=0){
  return json({ok:false,code:"WORLD_CHAT_FREE_DAILY_LIMIT",
   error:"Batas 10 pesan gratis hari ini sudah habis. Kuota direset pukul 00.00 WIB; chat tersedia kembali pukul 04.00 WIB.",
   access,resetAt:access.window.resetAt},429);
 }
 const recent=await db.prepare("SELECT COUNT(*) AS total FROM world_chat_messages WHERE user_id=?1 AND created_at>?2").bind(user.id,now-60*1000).first();
 if(Number(recent?.total||0)>=12)return json({ok:false,code:"WORLD_CHAT_RATE_LIMIT",error:"Batas sementara 12 pesan per menit. Tunggu sebentar sebelum mengirim lagi."},429);
 let dailyReservation=null;
 if(access.isFree){
  dailyReservation=await reserveFreeDailyMessage(db,user.id,access.window.day);
  if(!dailyReservation)return json({ok:false,code:"WORLD_CHAT_FREE_DAILY_LIMIT",
   error:"Batas 10 pesan gratis hari ini sudah habis. Kuota direset pukul 00.00 WIB; chat tersedia kembali pukul 04.00 WIB.",
   access:await accessFor(db,user,now),resetAt:access.window.resetAt},429);
 }
 let reservation=null;
 if(!access.isFree){
  try{reservation=await reserveCredits(db,user.id,WORLD_CHAT_COST,"world_chat_message");}
  catch(error){if(dailyReservation)await dailyReservation.refund();throw error;}
  if(!reservation){
   if(dailyReservation)await dailyReservation.refund();
   return json({ok:false,code:"INSUFFICIENT_CREDITS",error:"Saldo tidak cukup. Setiap pesan Obrolan Dunia memerlukan 5 Credits.",balance:await creditBalance(db,user.id),cost:WORLD_CHAT_COST},402);
  }
 }
 const id=crypto.randomUUID();
 let inserted=false;
 try{
  await db.prepare("INSERT INTO world_chat_messages(id,user_id,message,room_id,created_at) VALUES(?1,?2,?3,?4,?5)").bind(id,user.id,message,roomId,now).run();
  inserted=true;
  const row=await db.prepare("SELECT m.id,m.user_id AS userId,m.message,m.room_id AS roomId,m.created_at AS createdAt,COALESCE(NULLIF(u.full_name,''),'Pengguna ARYANZZ') AS displayName FROM world_chat_messages m JOIN auth_users u ON u.id=m.user_id WHERE m.id=?1 LIMIT 1").bind(id).first();
  const [balance,onlineCount,nextAccess]=await Promise.all([
   creditBalance(db,user.id),touchPresence(db,user.id,roomId,now),accessFor(db,user,now)
  ]);
  return json({ok:true,message:row,balance,cost:access.isFree?0:WORLD_CHAT_COST,roomId,onlineCount,access:nextAccess});
 }catch(error){
  if(!inserted){
   const outcomes=await Promise.allSettled([reservation?.refund?.(),dailyReservation?.refund?.()]);
   for(const outcome of outcomes)if(outcome.status==="rejected")console.error("[ARYANZZ_WORLD_CHAT] refund_failed");
  }
  throw error;
 }
}
