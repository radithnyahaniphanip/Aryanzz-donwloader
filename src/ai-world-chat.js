import {creditBalance,reserveCredits} from "./ai-enhancements.js";
const MESSAGE_COST=5,MAX_MESSAGE=500,MAX_PER_MINUTE=8,WINDOW_MS=60_000;
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
});
async function bodyOf(request){
 const length=Number(request.headers.get("content-length")||0);
 if(length>6000)return null;
 try{const body=await request.json();return body&&typeof body==="object"&&!Array.isArray(body)?body:null;}catch{return null;}
}
export async function ensureWorldChatSchema(db){
 await db.prepare(
  "CREATE TABLE IF NOT EXISTS ai_world_chat_messages (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,display_name TEXT NOT NULL,content TEXT NOT NULL CHECK(length(content)<=500),created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
 ).run();
 await db.prepare("CREATE INDEX IF NOT EXISTS ai_world_chat_recent ON ai_world_chat_messages(created_at DESC,id DESC)").run();
 await db.prepare(
  "CREATE TABLE IF NOT EXISTS ai_world_chat_rate_limits (user_id TEXT PRIMARY KEY,window_started_at INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)"
 ).run();
}
async function reserveRate(db,userId,now){
 await db.prepare("INSERT OR IGNORE INTO ai_world_chat_rate_limits(user_id,window_started_at,used) VALUES(?1,?2,0)").bind(userId,now).run();
 await db.prepare("UPDATE ai_world_chat_rate_limits SET window_started_at=?2,used=0 WHERE user_id=?1 AND window_started_at<=?3")
  .bind(userId,now,now-WINDOW_MS).run();
 const changed=await db.prepare("UPDATE ai_world_chat_rate_limits SET used=used+1 WHERE user_id=?1 AND used<?2")
  .bind(userId,MAX_PER_MINUTE).run();
 if(Number(changed?.meta?.changes||0)!==1)return null;
 const row=await db.prepare("SELECT window_started_at AS windowStartedAt FROM ai_world_chat_rate_limits WHERE user_id=?1").bind(userId).first();
 return {windowStartedAt:Number(row?.windowStartedAt||now)};
}
async function releaseRate(db,userId,reservation){
 if(!reservation)return;
 await db.prepare("UPDATE ai_world_chat_rate_limits SET used=MAX(0,used-1) WHERE user_id=?1 AND window_started_at=?2")
  .bind(userId,reservation.windowStartedAt).run();
}
async function recentMessages(db,after,userId){
 if(after>0){
  const rows=await db.prepare(
   "SELECT rowid AS seq,id,user_id AS userId,display_name AS displayName,content,created_at AS createdAt FROM ai_world_chat_messages "+
   "WHERE rowid>?1 ORDER BY rowid ASC LIMIT 50"
  ).bind(after).all();
  return (rows.results||[]).map(({userId:owner,...row})=>({...row,isMine:owner===userId}));
 }
 const rows=await db.prepare(
  "SELECT rowid AS seq,id,user_id AS userId,display_name AS displayName,content,created_at AS createdAt FROM ai_world_chat_messages "+
  "ORDER BY rowid DESC LIMIT 60"
 ).all();
 return (rows.results||[]).reverse().map(({userId:owner,...row})=>({...row,isMine:owner===userId}));
}
export async function handleWorldChat(request,env,user,{moderate,moderationState}={}){
 const url=new URL(request.url),db=env?.AUTH_DB;
 if(!db||typeof db.prepare!=="function")return json({ok:false,code:"D1_UNAVAILABLE",error:"Obrolan Dunia belum terhubung ke database."},503);
 if(!user?.id||user.role==="guest")return json({ok:false,code:"AI_LOGIN_REQUIRED",error:"Masuk ke akun ARYANZZ untuk memakai Obrolan Dunia."},401);
 const origin=request.headers.get("origin");
 if(request.method==="POST"&&origin&&origin!==url.origin)return json({ok:false,code:"WORLD_CHAT_ORIGIN_BLOCKED",error:"Permintaan lintas situs ditolak."},403);
 await ensureWorldChatSchema(db);
 const state=moderationState?await moderationState():null;
 if(state?.permanentBanned)return json({ok:false,code:"AI_PERMANENT_BAN",warnings:6,maxWarnings:6,error:"Akses Shiro dan Obrolan Dunia diblokir permanen. Hubungi admin untuk peninjauan."},403);
 if(request.method==="GET"){
  const after=Math.max(0,Number(url.searchParams.get("after")||0));
  const [messages,credits]=await Promise.all([recentMessages(db,after,user.id),creditBalance(db,user.id).catch(()=>null)]);
  const last=messages[messages.length-1];
  return json({ok:true,messages,cost:MESSAGE_COST,credits,rateLimit:{max:MAX_PER_MINUTE,windowSeconds:60},
   moderation:state||null,cursor:last?{createdAt:Number(last.createdAt),id:last.id}:null});
 }
 if(request.method!=="POST")return json({ok:false,error:"Metode tidak didukung."},405);
 const body=await bodyOf(request);
 const content=String(body?.message||"").replace(/\u0000/g,"").trim();
 if(!content||content.length>MAX_MESSAGE)return json({ok:false,code:"WORLD_CHAT_MESSAGE_INVALID",error:"Pesan Obrolan Dunia harus 1–500 karakter."},400);
 if(typeof moderate!=="function")return json({ok:false,code:"WORLD_CHAT_MODERATION_UNAVAILABLE",error:"Pemeriksaan keamanan Obrolan Dunia belum tersedia."},503);
 const assessment=await moderate(content);
 if(!assessment?.ok){
  const status=assessment?.code==="AI_CHAT_MUTED"||assessment?.code==="AI_PERMANENT_BAN"||assessment?.muted?423:403;
  return json(assessment,status);
 }
 const now=Date.now(),rate=await reserveRate(db,user.id,now);
 if(!rate)return json({ok:false,code:"WORLD_CHAT_RATE_LIMIT",error:"Terlalu banyak pesan. Batas Obrolan Dunia adalah "+MAX_PER_MINUTE+" pesan per menit."},429);
 let reservation=null;
 try{
  reservation=await reserveCredits(db,user.id,MESSAGE_COST,"world_chat_message");
  if(!reservation){await releaseRate(db,user.id,rate);return json({ok:false,code:"AI_CREDITS_EMPTY",cost:MESSAGE_COST,error:"Kredit tidak cukup. Setiap pesan Obrolan Dunia memerlukan 5 Credits."},402);}
  const account=await db.prepare("SELECT full_name AS fullName FROM auth_users WHERE id=?1").bind(user.id).first();
  const displayName=String(account?.fullName||"Pengguna ARYANZZ").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,48)||"Pengguna ARYANZZ";
  const id=crypto.randomUUID();
  await db.prepare("INSERT INTO ai_world_chat_messages(id,user_id,display_name,content,created_at) VALUES(?1,?2,?3,?4,?5)")
   .bind(id,user.id,displayName,content,now).run();
  let seq=0;try{const saved=await db.prepare("SELECT rowid AS seq FROM ai_world_chat_messages WHERE id=?1").bind(id).first();seq=Number(saved?.seq||0);}catch{}
  let credits=null;try{credits=await creditBalance(db,user.id);}catch{}
  return json({ok:true,message:{id,seq,displayName,content,createdAt:now,isMine:true},spent:MESSAGE_COST,cost:MESSAGE_COST,credits});
 }catch(error){
  let creditsRefunded=true;
  if(reservation){try{await reservation.refund();}catch{creditsRefunded=false;}}
  await releaseRate(db,user.id,rate).catch(()=>{});
  console.error("[ARYANZZ_WORLD_CHAT] message_failed",String(error?.name||"StorageError").slice(0,40));
  return json({ok:false,code:"WORLD_CHAT_SAVE_FAILED",creditsRefunded,refundPending:!creditsRefunded,
   error:creditsRefunded?"Pesan gagal dikirim. Kredit dikembalikan.":"Pesan gagal dikirim dan pengembalian kredit masih perlu diproses."},503);
 }
}
export const WORLD_CHAT_MESSAGE_COST=MESSAGE_COST;
export const WORLD_CHAT_MAX_MESSAGE=MAX_MESSAGE;
