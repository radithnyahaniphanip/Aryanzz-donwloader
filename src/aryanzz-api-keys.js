/* Registered-user ARYANZZ API keys. Key hashes only are kept in D1; the secret
 * is returned once on creation. Upstream OpenAI/Claude API keys never pass
 * through this code path or a browser request.
 */
import {providerOf,providerStatus,selectChatProvider,isGatewayOwner,callExternalChat} from "./aryanzz-provider-router.js";
import {runChatInference} from "./ai-inference.js";
import {asksAboutAryanzzModels,aryanzzSelfKnowledge} from "./ai-self-knowledge.js";
import {classifyProtectedPromptRequest,AI_SECURITY_BLOCK_MESSAGE} from "./ai-prompt-security.js";
import {DOLA_STYLE_PROMPT,SECURITY_POLICY_PROMPT} from "./ai-persona-security.js";
import {reserveCredits} from "./ai-enhancements.js";
const reply=(data,status=200)=>new Response(JSON.stringify(data),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
  "x-content-type-options":"nosniff"}
});
const toHash=async v=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)))]
 .map(x=>x.toString(16).padStart(2,"0")).join("");
export async function ensureAryanzzKeys(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_gateway_keys(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,prefix TEXT NOT NULL,key_hash TEXT NOT NULL UNIQUE,daily_limit INTEGER NOT NULL DEFAULT 30,daily_used INTEGER NOT NULL DEFAULT 0,usage_day TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,last_used_at INTEGER,revoked_at INTEGER,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS ai_gateway_keys_owner ON ai_gateway_keys(user_id,created_at DESC)").run();
}
const publicRow=r=>({id:r.id,name:r.name,prefix:r.prefix,dailyLimit:Number(r.daily_limit),dailyUsed:r.usage_day===new Date().toISOString().slice(0,10)?Number(r.daily_used):0,createdAt:Number(r.created_at),lastUsedAt:r.last_used_at?Number(r.last_used_at):null,revoked:!!r.revoked_at});
export async function manageAryanzzKeys(request,env,user){
 if(!user||user.role==="guest")return reply({ok:false,code:"REGISTERED_ACCOUNT_REQUIRED",error:"Daftar atau masuk ke akun ARYANZZ untuk membuat API key pribadi."},403);
 const db=env.AUTH_DB;
 if(!db?.prepare)return reply({ok:false,error:"D1 belum dikonfigurasi."},503);
 if(request.method!=="GET"){
  const origin=request.headers.get("origin");
  if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,error:"Asal permintaan tidak sesuai."},403);
 }
 await ensureAryanzzKeys(db);
 if(request.method==="GET"){
  const data=await db.prepare("SELECT id,name,prefix,daily_limit,daily_used,usage_day,created_at,last_used_at,revoked_at FROM ai_gateway_keys WHERE user_id=?1 ORDER BY created_at DESC LIMIT 30").bind(user.id).all();
  return reply({ok:true,keys:(data.results||[]).map(publicRow),providers:providerStatus(env)});
 }
 let body;
 try{const raw=await request.text();if(raw.length>1800)return reply({ok:false,error:"Data terlalu panjang."},413);body=JSON.parse(raw);}catch{return reply({ok:false,error:"JSON tidak valid."},400);}
 // POST revoke is accepted as a same-origin fallback for mobile/browser
 // networks that block DELETE. The update remains account-scoped in D1.
 if((request.method==="POST"&&body?.action==="revoke")||request.method==="DELETE"){
  const id=String(body?.id||"");
  if(!/^[0-9a-f-]{36}$/i.test(id))return reply({ok:false,error:"ID API key tidak valid."},400);
  const result=await db.prepare("UPDATE ai_gateway_keys SET revoked_at=?1 WHERE id=?2 AND user_id=?3 AND revoked_at IS NULL").bind(Date.now(),id,user.id).run();
  return Number(result?.meta?.changes||0)===1?reply({ok:true,revoked:true}):reply({ok:false,error:"Kunci tidak ditemukan atau sudah dicabut."},404);
 }
 if(request.method==="POST"){
  const name=String(body?.name||"Kunci ARYANZZ").trim().slice(0,60);
  if(!name||name.length<2)return reply({ok:false,error:"Nama API key minimal 2 karakter."},400);
  const count=await db.prepare("SELECT COUNT(*) AS total FROM ai_gateway_keys WHERE user_id=?1 AND revoked_at IS NULL").bind(user.id).first();
  if(Number(count?.total||0)>=3)return reply({ok:false,error:"Maksimal tiga API key aktif per akun. Cabut kunci lama untuk rotasi."},409);
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  const secret="arz_live_"+[...bytes].map(x=>x.toString(16).padStart(2,"0")).join("");
  const id=crypto.randomUUID(),prefix=secret.slice(0,20);
  await db.prepare("INSERT INTO ai_gateway_keys(id,user_id,name,prefix,key_hash,daily_limit,daily_used,usage_day,created_at) VALUES(?1,?2,?3,?4,?5,30,0,'',?6)").bind(id,user.id,name,prefix,await toHash(secret),Date.now()).run();
  return reply({ok:true,key:secret,record:{id,name,prefix,dailyLimit:30},notice:"Simpan kunci sekarang. Kunci hanya ditampilkan satu kali dan tidak dapat dipulihkan."},201);
 }
 return reply({ok:false,error:"Metode tidak didukung."},405);
}
async function authenticateKey(db,header){
 const match=String(header||"").match(/^Bearer (arz_live_[a-f0-9]{64})$/i);
 if(!match)return null;
 const hash=await toHash(match[1]);
 const r=await db.prepare("SELECT k.*,u.role FROM ai_gateway_keys k JOIN auth_users u ON u.id=k.user_id LEFT JOIN auth_user_bans b ON b.user_id=u.id WHERE k.key_hash=?1 AND k.revoked_at IS NULL AND b.user_id IS NULL LIMIT 1").bind(hash).first();
 if(!r||String(r.role).toLowerCase()==="guest")return null;
 return r;
}
async function reserveKeyCall(db,key){
 const today=new Date().toISOString().slice(0,10);
 const result=await db.prepare("UPDATE ai_gateway_keys SET daily_used=CASE WHEN usage_day=?1 THEN daily_used+1 ELSE 1 END,usage_day=?1,last_used_at=?2 WHERE id=?3 AND revoked_at IS NULL AND (usage_day<>?1 OR daily_used<daily_limit)").bind(today,Date.now(),key.id).run();
 return Number(result?.meta?.changes||0)===1?today:null;
}
const safeMessages=messages=>{
 if(!Array.isArray(messages)||messages.length<1||messages.length>18)return null;
 let total=0,out=[];
 for(const m of messages){
  if(!["user","assistant"].includes(m?.role)||typeof m.content!=="string")return null;
  const content=m.content.trim();total+=content.length;
  if(!content||content.length>7000||total>14000)return null;
  out.push({role:m.role,content});
 }
 if(!out.some(x=>x.role==="user"))return null;
 return out;
};
export async function handleAryanzzPublicAPI(request,env){
 if(request.method!=="POST")return reply({ok:false,error:"Gunakan POST dengan Authorization: Bearer <ARYANZZ_KEY>."},405);
 if(new URL(request.url).pathname!=="/api/aryanzz/v1/chat/completions")
  return reply({ok:false,error:"Endpoint tidak ditemukan."},404);
 if(!env.AUTH_DB?.prepare)return reply({ok:false,error:"Layanan akun belum tersedia."},503);
 const token=await authenticateKey(env.AUTH_DB,request.headers.get("authorization"));
 if(!token)return reply({ok:false,code:"ARYANZZ_KEY_INVALID",error:"Kunci ARYANZZ tidak valid, sudah dicabut, atau pemilik diblokir."},401);
 let body;try{const raw=await request.text();if(raw.length>15500)return reply({ok:false,error:"Payload melebihi 15 KB."},413);body=JSON.parse(raw);}catch{return reply({ok:false,error:"JSON tidak valid."},400);}
 const requested=providerOf(body?.model||"auto"),messages=safeMessages(body?.messages);
 if(!requested||!messages)return reply({ok:false,error:"Model atau messages tidak valid."},400);
 const protectedRequest=messages.map(m=>classifyProtectedPromptRequest(m.content)).find(Boolean);
 if(protectedRequest){
  console.warn("[ARYANZZ_API] protected_prompt_rejected",protectedRequest.category);
  return reply({ok:false,code:"AI_SECURITY_BLOCKED",error:AI_SECURITY_BLOCK_MESSAGE},403);
 }
 const provider=selectChatProvider(env,requested,messages.at(-1)?.content||"",{allowExternal:true});
 if(!provider||!providerStatus(env)[provider])return reply({ok:false,code:"PROVIDER_NOT_CONFIGURED",error:"Penyedia belum diaktifkan oleh pemilik server."},503);
 const day=await reserveKeyCall(env.AUTH_DB,token);
 if(!day)return reply({ok:false,code:"ARYANZZ_KEY_RATE_LIMIT",error:"Batas API key 30 permintaan/hari tercapai."},429);
 const cost=provider==="aryanzz"?3:12;
 let charged;
 try{charged=await reserveCredits(env.AUTH_DB,token.user_id,cost,"api_"+provider);}catch{return reply({ok:false,error:"Dompet kredit AI tidak tersedia."},503);}
 if(!charged)return reply({ok:false,code:"ARYANZZ_CREDITS_EMPTY",error:"Kredit akun pemilik tidak mencukupi."},402);
 try{
  const maxTokens=Math.max(250,Math.min(2000,Number(body?.max_tokens)||900));
  const selfKnowledge=asksAboutAryanzzModels(messages.at(-1)?.content)?aryanzzSelfKnowledge(messages.at(-1)?.content):"";
  const sharedSystem=DOLA_STYLE_PROMPT+" Kamu adalah Shiro ARYANZZ dengan identitas percakapan Shiro ARYANZZ yang tunggal. Jawab permintaan pengguna secara relevan dan akurat. "+selfKnowledge+" "+SECURITY_POLICY_PROMPT;
  const answer=provider==="aryanzz"?await runChatInference(env,"@cf/zai-org/glm-4.7-flash",{
   messages:[{role:"system",content:sharedSystem},...messages],
   max_completion_tokens:maxTokens,temperature:0.4
  },{fallback:"@cf/google/gemma-4-26b-a4b-it"}):await callExternalChat(env,provider,messages,{system:sharedSystem,maxTokens});
  return reply({id:"aryz-"+crypto.randomUUID(),object:"chat.completion",created:Math.floor(Date.now()/1000),
   model:"aryanzz-ai",choices:[{index:0,message:{role:"assistant",content:answer.text},finish_reason:"stop"}],
   usage:{aryanzz_credits:cost},usingFallback:!!answer.fallback});
 }catch(error){
  try{await charged.refund();}catch{console.warn("[ARYANZZ_API] credit_refund_pending");}
  const category=error?.category||"INFERENCE";
  console.warn("[ARYANZZ_API] provider_failed",category);
  return reply({ok:false,code:"ARYANZZ_PROVIDER_FAILED",category,error:"Penyedia gagal. Jika kredit sempat dipotong, proses pengembalian sedang diperiksa."},category==="QUOTA"?429:502);
 }
}
