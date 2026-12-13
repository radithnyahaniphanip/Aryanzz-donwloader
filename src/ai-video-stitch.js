/* Account-scoped Worker proxy for the trusted FFmpeg video stitch bridge.
 * Only clips already saved as assistant media messages in the caller's own
 * thread may be submitted. The browser never supplies arbitrary source URLs. */
const MARKER="ARYANZZ_MEDIA_V1:";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const STITCH_TTL_MS=7*24*60*60*1000;
const fail=(code,error,status=400)=>new Response(JSON.stringify({ok:false,code,error}),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
});
const ok=(data,status=200)=>new Response(JSON.stringify(data),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
});
function bridgeOrigin(env){
 try{
  const url=new URL(String(env?.SCRAPR_BRIDGE_URL||"").trim());
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.pathname!=="/"||url.search||url.hash)return "";
  return url.origin;
 }catch{return "";}
}
function bridgeToken(env){const value=String(env?.SCRAPR_BRIDGE_TOKEN||"").trim();return value.length>=24?value:"";}
function validSource(value){
 try{
  const url=new URL(String(value||""));
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.hostname.includes(".")&&url.href.length<=2400;
 }catch{return false;}
}
async function readJson(request){
 const length=Number(request.headers.get("content-length")||0);
 if(length>16000)return null;
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>16000){await reader.cancel();return null;}
   chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const value=JSON.parse(new TextDecoder().decode(bytes));
  return value&&typeof value==="object"&&!Array.isArray(value)?value:null;
 }catch{return null;}
}
async function ensureJobsTable(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_video_stitch_jobs(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,thread_id TEXT NOT NULL,prompt TEXT NOT NULL,duration INTEGER NOT NULL,ratio TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS ai_video_stitch_jobs_user ON ai_video_stitch_jobs(user_id,created_at DESC)").run();
}
async function bridgeFetch(env,path,{method="GET",body=null,timeoutMs=12000}={}){
 const origin=bridgeOrigin(env),token=bridgeToken(env);
 if(!origin||!token)throw Object.assign(Error("AI_STITCH_BRIDGE_NOT_CONFIGURED"),{status:503});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.max(1000,Math.min(30000,timeoutMs)));
 try{
  const response=await fetch(origin+path,{
   method,redirect:"manual",cache:"no-store",signal:controller.signal,
   headers:{accept:"application/json",authorization:"Bearer "+token,...(body?{"content-type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  return response;
 }catch(error){
  throw Object.assign(Error(error?.name==="AbortError"?"AI_STITCH_BRIDGE_TIMEOUT":"AI_STITCH_BRIDGE_UNREACHABLE"),{status:502});
 }finally{clearTimeout(timer);}
}
async function bridgeJson(response){
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data||data.ok===false){
  const error=String(data?.error||"Server penyatuan video gagal.").slice(0,220);
  throw Object.assign(Error(error),{status:response.status>=400&&response.status<=599?response.status:502,code:"AI_STITCH_BRIDGE_FAILED"});
 }
 return data;
}
export async function handleAiVideoStitch(request,env,db,user){
 const url=new URL(request.url),path=url.pathname;
 if(path!=="/api/ai/video/stitch")return fail("AI_STITCH_ROUTE_INVALID","Rute penyatuan video tidak valid.",404);
 if(!bridgeOrigin(env)||!bridgeToken(env))
  return fail("AI_STITCH_UNAVAILABLE","Server penyatuan video belum terhubung. Klip yang sudah selesai tetap tersimpan di riwayat.",503);
 if(request.method==="GET"&&url.searchParams.get("health")==="1"){
  try{
   const response=await bridgeFetch(env,"/ai/video/stitch/health",{timeoutMs:30000});
   const health=await response.json().catch(()=>null);
   if(!health||typeof health!=="object")
    return fail("AI_STITCH_RUNTIME_UNAVAILABLE","Server FFmpeg belum mengirim status yang valid.",503);
   if(env.AI_STITCH_REQUIRE_PERSISTENT_STORAGE==="true"&&health.persistentStorageReady!==true)
    return fail("AI_STITCH_PERSISTENT_STORAGE_REQUIRED","Penyimpanan video permanen Railway belum siap. Belum ada klip yang dibuat atau Credits yang digunakan.",503);
   if(!response.ok||health.ready!==true||health.features?.aiVideoStitch!==true||
    health.features?.ffmpeg!==true||health.features?.ffprobe!==true)
    return fail("AI_STITCH_RUNTIME_UNAVAILABLE","Server FFmpeg atau kapasitas penyimpanan belum siap. Belum ada klip yang dibuat atau Credits yang digunakan.",503);
   if(health.capacity?.queueAvailable===false)
    return fail("AI_STITCH_BUSY","Antrean FFmpeg sedang penuh. Coba lagi nanti; belum ada klip yang dibuat atau Credits yang digunakan.",429);
   return ok({ok:true,ready:true,capacity:health.capacity||null,limits:health.limits||null});
  }catch(error){
   return fail(error?.code||"AI_STITCH_UNAVAILABLE",
    "Pemeriksaan server FFmpeg gagal sebelum pembuatan klip: "+String(error?.message||"server tidak merespons").slice(0,160),
    Number(error?.status)||503);
  }
 }
 await ensureJobsTable(db);
 if(request.method==="POST"){
  const body=await readJson(request);
  if(!body)return fail("AI_STITCH_BODY_INVALID","Permintaan penyatuan video tidak valid.",400);
  const threadId=String(body.threadId||"");
  const messageIds=Array.isArray(body.messageIds)?body.messageIds:[];
  const duration=Number(body.duration),ratio=String(body.ratio||""),prompt=typeof body.prompt==="string"?body.prompt.trim().slice(0,1200):"";
  if(!UUID.test(threadId))return fail("AI_STITCH_THREAD_INVALID","Percakapan video tidak valid.",400);
  if(!prompt)return fail("AI_STITCH_PROMPT_INVALID","Prompt video tidak boleh kosong.",400);
  if(!Number.isInteger(duration)||duration<16||duration>120)
   return fail("AI_STITCH_DURATION_INVALID","Durasi gabungan harus 16–120 detik.",400);
  if(!["9:16","16:9","1:1","4:3","3:4","3:2","2:3"].includes(ratio))
   return fail("AI_STITCH_RATIO_INVALID","Rasio video tidak didukung.",400);
  const expected=Math.ceil(duration/15);
  if(messageIds.length!==expected||messageIds.length<2||messageIds.length>8||
    messageIds.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(messageIds).size!==messageIds.length)
   return fail("AI_STITCH_CLIPS_INVALID","Jumlah klip tidak sesuai durasi. Setiap klip maksimal 15 detik.",400);
  const thread=await db.prepare("SELECT id FROM ai_threads WHERE id=?1 AND user_id=?2 LIMIT 1").bind(threadId,user.id).first();
  if(!thread)return fail("AI_STITCH_THREAD_FORBIDDEN","Percakapan video bukan milik akun ini.",403);
  const urls=[],clipDurations=[];
  for(const messageId of messageIds){
   const row=await db.prepare("SELECT role,content FROM ai_messages WHERE id=?1 AND thread_id=?2 LIMIT 1").bind(messageId,threadId).first();
   if(!row||row.role!=="assistant"||typeof row.content!=="string"||!row.content.startsWith(MARKER))
    return fail("AI_STITCH_CLIP_NOT_FOUND","Klip tidak ditemukan pada percakapan ini.",404);
   let meta;try{meta=JSON.parse(row.content.slice(MARKER.length));}catch{return fail("AI_STITCH_CLIP_INVALID","Data klip tersimpan tidak valid.",409);}
   if(meta?.kind!=="video"||!validSource(meta.url))
    return fail("AI_STITCH_CLIP_INVALID","Klip bukan video MP4 HTTPS yang valid.",409);
   const clipDuration=Number(meta.duration);
   if(!Number.isInteger(clipDuration)||clipDuration<1||clipDuration>15||meta.ratio!==ratio)
    return fail("AI_STITCH_CLIP_METADATA_INVALID","Durasi atau rasio klip tidak sesuai dengan permintaan gabungan.",409);
   urls.push(meta.url);clipDurations.push(clipDuration);
  }
  if(clipDurations.reduce((sum,value)=>sum+value,0)!==duration)
   return fail("AI_STITCH_CLIP_DURATION_MISMATCH","Total durasi klip tidak sama dengan durasi video yang diminta.",409);
  if(new Set(urls).size!==urls.length)return fail("AI_STITCH_CLIPS_DUPLICATE","Klip video terduplikasi.",400);
  let created;
  try{
   const response=await bridgeFetch(env,"/ai/video/stitch",{method:"POST",timeoutMs:25000,
    body:{urls,duration,ratio,clipDurations}});
   created=await bridgeJson(response);
  }catch(error){
   return fail(error?.code||"AI_STITCH_UNAVAILABLE",
    error?.message==="AI_STITCH_BRIDGE_NOT_CONFIGURED"?"Server penyatuan video belum dikonfigurasi.":
    String(error?.message||"Server penyatuan video tidak dapat dijangkau.").slice(0,220),
    Number(error?.status)||502);
  }
  const jobId=String(created.jobId||"");
  if(!UUID.test(jobId)||!["processing","queued"].includes(created.status))
   return fail("AI_STITCH_JOB_INVALID","Server belum membuat pekerjaan penyatuan yang valid.",502);
  const now=Date.now();
  try{
   await db.prepare("INSERT INTO ai_video_stitch_jobs(id,user_id,thread_id,prompt,duration,ratio,created_at,expires_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
    .bind(jobId,user.id,threadId,prompt,duration,ratio,now,now+STITCH_TTL_MS).run();
  }catch{
   return fail("AI_STITCH_JOB_SAVE_FAILED","Pekerjaan dibuat, tetapi pengaitan ke akun gagal. Klip asli tetap tersimpan.",503);
  }
  return ok({ok:true,jobId,status:created.status,progress:Number(created.progress)||0,queuePosition:Number(created.queuePosition)||null,stage:String(created.stage||"Menyiapkan video")},202);
 }
 if(request.method!=="GET")return fail("AI_STITCH_METHOD_INVALID","Metode penyatuan video tidak didukung.",405);
 const jobId=String(url.searchParams.get("job")||"");
 if(!UUID.test(jobId))return fail("AI_STITCH_JOB_INVALID","ID pekerjaan video tidak valid.",400);
 const job=await db.prepare("SELECT id,thread_id,prompt,duration,ratio,expires_at FROM ai_video_stitch_jobs WHERE id=?1 AND user_id=?2 LIMIT 1").bind(jobId,user.id).first();
 if(!job)return fail("AI_STITCH_JOB_NOT_FOUND","Pekerjaan video tidak ditemukan untuk akun ini.",404);
 if(Number(job.expires_at)<=Date.now()){
  await db.prepare("DELETE FROM ai_video_stitch_jobs WHERE id=?1 AND user_id=?2").bind(jobId,user.id).run();
  return fail("AI_STITCH_JOB_EXPIRED","Tautan pekerjaan video sudah kedaluwarsa. Klip asli tetap ada di riwayat.",410);
 }
 const wantsFile=url.searchParams.get("file")==="1";
 let upstream;
 try{
  upstream=await bridgeFetch(env,"/ai/video/stitch/"+jobId+(wantsFile?"/file":""),{timeoutMs:wantsFile?30000:12000});
 }catch(error){
  return fail(error?.code||"AI_STITCH_UNAVAILABLE",String(error?.message||"Server video tidak dapat dijangkau.").slice(0,220),Number(error?.status)||502);
 }
 if(wantsFile){
  if(!upstream.ok){
   const data=await upstream.json().catch(()=>null);
   return fail("AI_STITCH_FILE_NOT_READY",String(data?.error||"MP4 belum siap diunduh.").slice(0,220),upstream.status||502);
  }
  const contentType=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  const length=Number(upstream.headers.get("content-length")||0);
  if(contentType!=="video/mp4"||!Number.isSafeInteger(length)||length<1000||length>330*1024*1024){
   await upstream.body?.cancel?.();
   return fail("AI_STITCH_FILE_INVALID","Hasil server bukan file MP4 yang valid atau ukurannya di luar batas.",502);
  }
  const headers=new Headers({
   "content-type":"video/mp4","cache-control":"private, no-store","x-content-type-options":"nosniff",
   "content-disposition":url.searchParams.get("inline")==="1"?'inline; filename="aryanzz-ai-video.mp4"':'attachment; filename="aryanzz-ai-video.mp4"',
   "content-length":String(length)
  });
  return new Response(upstream.body,{status:200,headers});
 }
 try{
  const data=await bridgeJson(upstream);
  let historySaved=null;
  if(data.status==="ready"&&data.fileReady===true){
   try{
    const mediaUrl=new URL("/api/ai/video/stitch?job="+encodeURIComponent(jobId)+"&file=1&inline=1",request.url).href;
    const marker=MARKER+JSON.stringify({kind:"video",url:mediaUrl,prompt:String(job.prompt||"").slice(0,1200),
     createdAt:Date.now(),permanent:false,retentionDays:7,duration:Number(job.duration),ratio:String(job.ratio),
     expiresAt:Number(job.expires_at),stitched:true});
    const savedAt=Date.now();
    await db.batch([
     db.prepare("INSERT OR IGNORE INTO ai_messages(id,thread_id,role,content,created_at) VALUES(?1,?2,'assistant',?3,?4)")
      .bind(jobId,job.thread_id,marker,savedAt),
     db.prepare("UPDATE ai_threads SET updated_at=?1 WHERE id=?2 AND user_id=?3")
      .bind(savedAt,job.thread_id,user.id)
    ]);
    historySaved=true;
   }catch(error){
    console.warn("[ARYANZZ_AI] stitched_video_history_not_saved",String(error?.name||"StorageError").slice(0,30));
    historySaved=false;
   }
  }
  return ok({ok:true,jobId,status:data.status,progress:Number(data.progress)||0,queuePosition:Number(data.queuePosition)||null,stage:String(data.stage||"Menggabungkan video"),
   fileReady:data.fileReady===true,size:Number(data.size)||null,error:data.error||null,expiresAt:data.expiresAt||Number(job.expires_at),historySaved});
 }catch(error){
  return fail("AI_STITCH_STATUS_FAILED",String(error?.message||"Status video belum bisa dibaca.").slice(0,220),Number(error?.status)||502);
 }
}
