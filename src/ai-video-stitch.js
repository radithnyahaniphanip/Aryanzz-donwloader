import {scraprBridgeVideoStitch} from "./scrapr-bridge.js";

const MEDIA_MARKER="ARYANZZ_MEDIA_V1:";
const JOB_TTL_MS=20*60*1000;
const PROOF_TTL_MS=2*60*1000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{
  status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",
    "x-content-type-options":"nosniff",...headers}
});
const safeText=(value,max=220)=>String(value??"").replace(/\s+/g," ").trim().slice(0,max);

export function safeVideoStitchSource(value){
  if(typeof value!=="string"||value.length>2400)return false;
  let url;try{url=new URL(value);}catch{return false;}
  const host=url.hostname.toLowerCase().replace(/\.$/,"");
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&
    host.includes(".")&&host!=="localhost"&&!host.endsWith(".localhost")&&
    !host.endsWith(".local")&&!host.endsWith(".internal")&&!host.endsWith(".test")&&
    !host.endsWith(".invalid")&&!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)&&!host.includes(":");
}
export async function sha256Hex(value){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}
function randomProof(){
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function ensureTables(db){
  await db.prepare("CREATE TABLE IF NOT EXISTS ai_video_stitch_jobs ("+
    "id TEXT PRIMARY KEY,user_id TEXT NOT NULL,thread_id TEXT NOT NULL,request_hash TEXT NOT NULL,"+
    "bridge_job_id TEXT,status TEXT NOT NULL DEFAULT 'starting',progress INTEGER NOT NULL DEFAULT 0,"+
    "stage TEXT NOT NULL DEFAULT '',error TEXT NOT NULL DEFAULT '',duration INTEGER NOT NULL,"+
    "ratio TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,"+
    "UNIQUE(user_id,request_hash),FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE) ").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_ai_video_stitch_user ON ai_video_stitch_jobs(user_id,created_at DESC)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS ai_video_stitch_authorizations ("+
    "token_hash TEXT PRIMARY KEY,job_id TEXT NOT NULL,user_id TEXT NOT NULL,urls_hash TEXT NOT NULL,"+
    "duration INTEGER NOT NULL,ratio TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER,"+
    "created_at INTEGER NOT NULL,FOREIGN KEY(job_id) REFERENCES ai_video_stitch_jobs(id) ON DELETE CASCADE)").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_ai_video_stitch_proof_expiry ON ai_video_stitch_authorizations(expires_at)").run();
}
function parseMediaMessage(content){
  const value=String(content||"");
  if(!value.startsWith(MEDIA_MARKER))return null;
  try{
    const data=JSON.parse(value.slice(MEDIA_MARKER.length));
    return data&&data.kind==="video"&&safeVideoStitchSource(data.url)?data:null;
  }catch{return null;}
}
function statusBody(job){
  return {ok:true,jobId:job.id,status:job.status==="ready"?"ready":job.status==="failed"?"failed":"processing",
    progress:Math.max(0,Math.min(100,Number(job.progress)||0)),
    stage:safeText(job.stage||"Menunggu server penggabung…"),
    fileReady:job.status==="ready",error:job.status==="failed"?safeText(job.error):null,
    expiresAt:Number(job.expires_at)||0};
}
async function loadOwnedJob(db,userId,id){
  return db.prepare("SELECT id,user_id,thread_id,bridge_job_id,status,progress,stage,error,duration,ratio,created_at,expires_at "+
    "FROM ai_video_stitch_jobs WHERE id=? AND user_id=? LIMIT 1").bind(id,userId).first();
}
async function bridgePoll(env,bridgeJobId){
  return scraprBridgeVideoStitch(env,{method:"GET",jobId:bridgeJobId,timeoutMs:12000});
}
async function handleStart(request,env,db,user,now,bridge){
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Permintaan video tidak valid."},400);}
  const threadId=String(body?.threadId||"");
  const messageIds=Array.isArray(body?.messageIds)?body.messageIds.map(x=>String(x||"")):[];
  const duration=Math.round(Number(body?.duration)||0),ratio=String(body?.ratio||"");
  if(!UUID.test(threadId)||messageIds.length<2||messageIds.length>6||
    messageIds.some(id=>!UUID.test(id))||new Set(messageIds).size!==messageIds.length||
    duration<2||duration>120||!["9:16","16:9","1:1"].includes(ratio))
    return json({ok:false,code:"AI_STITCH_REQUEST_INVALID",error:"Pilih 2–6 klip video yang valid; durasi maksimal 120 detik."},400);
  const thread=await db.prepare("SELECT id FROM ai_threads WHERE id=? AND user_id=? LIMIT 1")
    .bind(threadId,user.id).first();
  if(!thread)return json({ok:false,code:"AI_MEDIA_THREAD_INVALID",error:"Percakapan video bukan milik akun ini."},403);
  const placeholders=messageIds.map(()=>"?").join(",");
  const rows=await db.prepare("SELECT m.id,m.content FROM ai_messages m "+
    "JOIN ai_threads t ON t.id=m.thread_id WHERE m.thread_id=? AND t.user_id=? "+
    "AND m.role='assistant' AND m.id IN ("+placeholders+")")
    .bind(threadId,user.id,...messageIds).all();
  const byId=new Map((rows.results||[]).map(row=>[String(row.id),row]));
  const urls=[];
  for(const id of messageIds){
    const item=parseMediaMessage(byId.get(id)?.content);
    if(!item)return json({ok:false,code:"AI_STITCH_SOURCE_INVALID",
      error:"Salah satu klip tidak ditemukan, bukan video AI, atau tautannya tidak aman."},403);
    urls.push(item.url);
  }
  const requestHash=await sha256Hex(JSON.stringify({userId:user.id,threadId,messageIds,duration,ratio}));
  let job=await db.prepare("SELECT id,status,bridge_job_id,progress,stage,error,expires_at,created_at "+
    "FROM ai_video_stitch_jobs WHERE user_id=? AND request_hash=? LIMIT 1")
    .bind(user.id,requestHash).first();
  let ownsStart=false;
  if(job&&Number(job.expires_at)>now&&["processing","ready"].includes(String(job.status))){
    return json(statusBody(job),202);
  }
  if(job&&String(job.status)==="starting"&&now-Number(job.created_at)<30000){
    return json(statusBody(job),202);
  }
  if(job){
    const reset=await db.prepare("UPDATE ai_video_stitch_jobs SET bridge_job_id=NULL,status='starting',progress=0,"+
      "stage='Menyiapkan klip',error='',duration=?,ratio=?,created_at=?,expires_at=?,updated_at=? "+
      "WHERE id=? AND (status='failed' OR expires_at<=? OR (status='starting' AND created_at<=?))")
      .bind(duration,ratio,now,now+JOB_TTL_MS,now,job.id,now,now-30000).run();
    ownsStart=Number(reset.meta?.changes||0)===1;
    job=await db.prepare("SELECT id,status,bridge_job_id,progress,stage,error,expires_at,created_at "+
      "FROM ai_video_stitch_jobs WHERE id=? AND user_id=? LIMIT 1").bind(job.id,user.id).first();
    if(!ownsStart)return json(statusBody(job),202);
  }else{
    const id=crypto.randomUUID();
    const inserted=await db.prepare("INSERT OR IGNORE INTO ai_video_stitch_jobs "+
      "(id,user_id,thread_id,request_hash,bridge_job_id,status,progress,stage,error,duration,ratio,created_at,expires_at,updated_at) "+
      "VALUES(?,?,?,? ,NULL,'starting',0,'Menyiapkan klip','',?,?,?,?,?)")
      .bind(id,user.id,threadId,requestHash,duration,ratio,now,now+JOB_TTL_MS,now).run();
    ownsStart=Number(inserted.meta?.changes||0)===1;
    job=await db.prepare("SELECT id,status,bridge_job_id,progress,stage,error,expires_at,created_at "+
      "FROM ai_video_stitch_jobs WHERE user_id=? AND request_hash=? LIMIT 1").bind(user.id,requestHash).first();
    if(!job)return json({ok:false,error:"Pekerjaan video tidak dapat disimpan."},503);
    if(!ownsStart)return json(statusBody(job),202);
  }
  const token=randomProof(),tokenHash=await sha256Hex(token),urlsHash=await sha256Hex(JSON.stringify(urls));
  await db.prepare("INSERT INTO ai_video_stitch_authorizations "+
    "(token_hash,job_id,user_id,urls_hash,duration,ratio,expires_at,used_at,created_at) VALUES(?,?,?,?,?,?,?,NULL,?)")
    .bind(tokenHash,job.id,user.id,urlsHash,duration,ratio,now+PROOF_TTL_MS,now).run();
  const result=await bridge(env,{method:"POST",timeoutMs:20000,
    body:{urls,duration,ratio,authorizationToken:token}});
  const bridgeJobId=String(result?.data?.jobId||"");
  if(!result?.ok||!UUID.test(bridgeJobId)){
    const error=safeText(result?.data?.error||"Server penggabung video tidak tersedia.");
    await db.prepare("UPDATE ai_video_stitch_jobs SET status='failed',error=?,stage='Penggabung tidak tersedia',updated_at=? WHERE id=? AND user_id=?")
      .bind(error,now,job.id,user.id).run();
    await db.prepare("DELETE FROM ai_video_stitch_authorizations WHERE token_hash=?").bind(tokenHash).run();
    const status=[429,503].includes(Number(result?.status))?Number(result.status):502;
    return json({ok:false,code:"AI_STITCH_BRIDGE_UNAVAILABLE",error},status);
  }
  await db.prepare("UPDATE ai_video_stitch_jobs SET bridge_job_id=?,status='processing',progress=0,"+
    "stage='Menyiapkan klip di server FFmpeg',error='',updated_at=? WHERE id=? AND user_id=?")
    .bind(bridgeJobId,now,job.id,user.id).run();
  return json({ok:true,jobId:job.id,status:"processing",progress:0,
    stage:"Menyiapkan klip di server FFmpeg",fileReady:false,expiresAt:now+JOB_TTL_MS},202);
}
async function handleRead(request,env,db,user,now,bridge){
  const url=new URL(request.url),id=String(url.searchParams.get("job")||"");
  if(!UUID.test(id))return json({ok:false,error:"ID pekerjaan video tidak valid."},400);
  const job=await loadOwnedJob(db,user.id,id);
  if(!job)return json({ok:false,error:"Pekerjaan video tidak ditemukan untuk akun ini."},404);
  if(Number(job.expires_at)<=now)return json({ok:false,code:"AI_STITCH_EXPIRED",
    error:"Pekerjaan video telah kedaluwarsa. Gabungkan kembali klip yang masih tersimpan di riwayat."},410);
  if(!job.bridge_job_id){
    if(job.status==="failed")return json(statusBody(job),409);
    return json(statusBody(job),200);
  }
  if(url.searchParams.get("file")==="1"){
    if(job.status!=="ready")return json({ok:false,error:"MP4 belum selesai dirender."},409);
    const result=await bridge(env,{method:"GET",jobId:job.bridge_job_id,file:true,timeoutMs:240000});
    const response=result?.response;
    if(!result?.ok||!response?.body)return json({ok:false,code:"AI_STITCH_FILE_UNAVAILABLE",
      error:"MP4 gabungan belum dapat diunduh dari server."},502);
    const contentType=String(response.headers.get("content-type")||"").toLowerCase();
    const size=Number(response.headers.get("content-length")||0);
    if(!contentType.startsWith("video/mp4")||size<1000||size>330*1024*1024){
      await response.body.cancel().catch(()=>{});
      return json({ok:false,code:"AI_STITCH_FILE_INVALID",error:"File gabungan bukan MP4 valid atau ukurannya tidak aman."},502);
    }
    const disposition=url.searchParams.get("inline")==="1"?"inline":"attachment";
    return new Response(response.body,{status:200,headers:{
      "content-type":"video/mp4","content-length":String(size),
      "content-disposition":disposition+'; filename="aryanzz-ai-video.mp4"',
      "cache-control":"private, no-store","x-content-type-options":"nosniff",
      "accept-ranges":"none"
    }});
  }
  const result=await bridgePoll(env,job.bridge_job_id);
  const data=result?.data||{};
  if(!result?.ok&&data.status!=="failed"){
    if(Number(result?.status)===404||Number(result?.status)===410){
      const error="Server penggabung kehilangan pekerjaan ini. Klip asli tetap ada di riwayat dan dapat digabung ulang.";
      await db.prepare("UPDATE ai_video_stitch_jobs SET status='failed',stage='Pekerjaan server kedaluwarsa',error=?,updated_at=? WHERE id=?")
        .bind(error,now,id).run();
      return json({ok:true,jobId:id,status:"failed",progress:0,stage:"Pekerjaan server kedaluwarsa",fileReady:false,error},200);
    }
    return json({ok:false,code:"AI_STITCH_POLL_FAILED",
      error:safeText(data.error||"Status server penggabung belum dapat diperiksa.")},502);
  }
  const status=["ready","failed","processing"].includes(String(data.status))?String(data.status):"processing";
  const progress=Math.max(0,Math.min(100,Number(data.progress)||0));
  const stage=safeText(data.stage||"Menggabungkan MP4…");
  const error=status==="failed"?safeText(data.error||"Penggabungan video gagal."):"";
  await db.prepare("UPDATE ai_video_stitch_jobs SET status=?,progress=?,stage=?,error=?,updated_at=? WHERE id=? AND user_id=?")
    .bind(status,progress,stage,error,now,id,user.id).run();
  return json({ok:true,jobId:id,status,progress,stage,fileReady:status==="ready"&&data.fileReady===true,
    error:error||null,expiresAt:Number(job.expires_at)});
}

export async function handleAiVideoStitch(request,env,db,user,{now=Date.now,bridge=scraprBridgeVideoStitch}={}){
  if(!db||!user?.id)return json({ok:false,error:"Akun atau database tidak tersedia."},401);
  try{
    await ensureTables(db);
    await db.prepare("DELETE FROM ai_video_stitch_authorizations WHERE expires_at<? OR used_at IS NOT NULL").bind(now()-JOB_TTL_MS).run();
    if(request.method==="POST")return await handleStart(request,env,db,user,now(),bridge);
    if(request.method==="GET")return await handleRead(request,env,db,user,now(),bridge);
    return json({ok:false,error:"Metode penggabungan video tidak didukung."},405);
  }catch(error){
    console.error("[ARYANZZ_AI] video_stitch_failed",String(error?.name||"StitchError").slice(0,40));
    return json({ok:false,code:"AI_STITCH_INTERNAL",error:"Server penggabung video mengalami kesalahan. Klip asli tetap tersimpan di riwayat."},503);
  }
}

export async function verifyAiVideoStitchProof(request,db,{now=Date.now}={}){
  if(!db)return json({ok:false,authorized:false},503);
  try{
    await ensureTables(db);
    if(request.method!=="POST")return json({ok:false,authorized:false},405);
    const length=Number(request.headers.get("content-length")||0);
    if(length>16000)return json({ok:false,authorized:false},413);
    let body;try{body=await request.json();}catch{return json({ok:false,authorized:false},400);}
    const token=String(body?.authorizationToken||"");
    const urls=Array.isArray(body?.urls)?body.urls:[];
    const duration=Math.round(Number(body?.duration)||0),ratio=String(body?.ratio||"");
    if(!/^[a-f0-9]{64}$/.test(token)||urls.length<2||urls.length>6||
      urls.some(url=>!safeVideoStitchSource(url))||duration<2||duration>120||
      !["9:16","16:9","1:1"].includes(ratio))return json({ok:true,authorized:false},200);
    const tokenHash=await sha256Hex(token),urlsHash=await sha256Hex(JSON.stringify(urls)),timestamp=now();
    const proof=await db.prepare("SELECT token_hash,urls_hash,duration,ratio,expires_at,used_at "+
      "FROM ai_video_stitch_authorizations WHERE token_hash=? LIMIT 1").bind(tokenHash).first();
    if(!proof||proof.used_at!==null&&proof.used_at!==undefined||Number(proof.expires_at)<=timestamp||
      proof.urls_hash!==urlsHash||Number(proof.duration)!==duration||proof.ratio!==ratio)
      return json({ok:true,authorized:false},200);
    const updated=await db.prepare("UPDATE ai_video_stitch_authorizations SET used_at=? "+
      "WHERE token_hash=? AND used_at IS NULL AND expires_at>? AND urls_hash=? AND duration=? AND ratio=?")
      .bind(timestamp,tokenHash,timestamp,urlsHash,duration,ratio).run();
    return json({ok:true,authorized:Number(updated.meta?.changes||0)===1},200);
  }catch{
    return json({ok:false,authorized:false},503);
  }
}
