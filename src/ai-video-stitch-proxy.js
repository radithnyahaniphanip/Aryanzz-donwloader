/* Authenticated video stitching proxy. Accepts ONLY existing AI-generated video
 * message IDs already stored inside the caller's own D1 conversation. */
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const validId=v=>/^[a-f0-9-]{36}$/i.test(String(v||""));
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
const sha=async value=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value))));
const signable=(urls,ratio,duration)=>JSON.stringify([urls,ratio,Number(duration)]);
const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const AUTH_TTL=120000;

async function ensureJobs(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_video_stitch_jobs(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,thread_id TEXT NOT NULL,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_video_stitch_authorizations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,payload_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,consumed_at INTEGER,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS ai_video_stitch_auth_by_user ON ai_video_stitch_authorizations(user_id,expires_at)").run();
}
function config(env){
 const url=String(env.SCRAPR_BRIDGE_URL||"").trim(),token=String(env.SCRAPR_BRIDGE_TOKEN||"");
 if(token.length>0&&token.length<24)return null;
 try{
  const u=new URL(url);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.pathname!=="/"||u.search||u.hash)return null;
  return {origin:u.origin,token};
 }catch{return null}
}
async function relay(endpoint,options={},timeoutMs=12000){
 const signal=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(timeoutMs):undefined;
 return fetch(endpoint,{cache:"no-store",redirect:"manual",signal,...options});
}
export async function handleAiVideoStitch(request,env,user){
 const db=env.AUTH_DB;if(!db?.prepare)return json({ok:false,error:"Database akun tidak tersedia."},503);
 const cfg=config(env);
 if(!cfg)return json({ok:false,code:"AI_STITCH_BACKEND_NOT_CONFIGURED",
  error:"Penyatuan MP4 memerlukan SCRAPR_BRIDGE_URL yang valid. Akses diamankan dengan otorisasi sekali pakai."},503);
 await ensureJobs(db);
 const url=new URL(request.url),method=request.method;
 if(method==="POST"){
  const origin=request.headers.get("origin");if(origin&&origin!==url.origin)return json({ok:false,error:"Asal permintaan tidak sah."},403);
  let body;try{const raw=await request.text();if(raw.length>2000)return json({ok:false,error:"Data terlalu besar."},413);body=JSON.parse(raw);}catch{return json({ok:false,error:"JSON tidak valid."},400);}
  const ids=body?.messageIds;
  if(!Array.isArray(ids)||ids.length<2||ids.length>6||ids.some(v=>!validId(v))||new Set(ids).size!==ids.length)
   return json({ok:false,error:"Dibutuhkan 2–6 ID hasil klip asli."},400);
  const threadId=String(body?.threadId||"");
  if(!validId(threadId)||!["9:16","16:9","1:1"].includes(body?.ratio))
   return json({ok:false,error:"Percakapan dan rasio video tidak valid."},400);
  const duration=Number(body?.duration);
  if(!Number.isInteger(duration)||duration<ids.length||duration>120||Math.ceil(duration/20)!==ids.length)
   return json({ok:false,error:"Durasi harus sesuai jumlah klip, maksimal 120 detik."},400);
  const owned=await db.prepare("SELECT id FROM ai_threads WHERE id=?1 AND user_id=?2 LIMIT 1").bind(threadId,user.id).first();
  if(!owned)return json({ok:false,error:"Percakapan tidak dimiliki akun ini."},403);
  const count=await db.prepare("SELECT COUNT(*) AS n FROM ai_video_stitch_jobs WHERE user_id=?1 AND created_at>?2").bind(user.id,Date.now()-86400000).first();
  if(Number(count?.n||0)>=3)return json({ok:false,error:"Batas tiga penyatuan video per hari tercapai."},429);
  const placeholders=ids.map(()=>"?").join(",");
  const query="SELECT id,content FROM ai_messages WHERE thread_id=?1 AND role='assistant' AND id IN ("+ids.map((_,i)=>"?"+(i+2)).join(",")+")";
  const rows=(await db.prepare(query).bind(threadId,...ids).all()).results||[];
  if(rows.length!==ids.length)return json({ok:false,error:"Ada hasil klip yang tidak ditemukan dalam riwayat akun."},403);
  const map=new Map(rows.map(x=>[x.id,x.content])),urls=[];
  for(const id of ids){
   const value=String(map.get(id)||"");
   if(!value.startsWith("ARYANZZ_MEDIA_V1:"))return json({ok:false,error:"Sumber bukan media keluaran AI."},403);
   let media;try{media=JSON.parse(value.slice("ARYANZZ_MEDIA_V1:".length));}catch{}
   const clip=String(media?.url||"");
   let parsed;try{parsed=new URL(clip);}catch{}
   if(media?.kind!=="video"||!parsed||parsed.protocol!=="https:"||parsed.username||parsed.password)
    return json({ok:false,error:"Ada klip yang tidak mempunyai URL video terverifikasi."},403);
   urls.push(parsed.href);
  }
  // When the public media bridge has no shared token, mint an unguessable
  // short-lived authorization bound to the precise server-verified clip URLs,
  // aspect ratio and duration. The bridge must redeem it by calling Cloudflare.
  // Neither this token nor provider API credentials are returned to browsers.
  let authorizationToken="";
  if(!cfg.token){
   authorizationToken=randomToken();
   const now=Date.now(),nonce=crypto.randomUUID();
   await db.prepare("INSERT INTO ai_video_stitch_authorizations(id,user_id,token_hash,payload_hash,expires_at,consumed_at,created_at) VALUES (?1,?2,?3,?4,?5,NULL,?6)")
    .bind(nonce,user.id,await sha(authorizationToken),await sha(signable(urls,body.ratio,duration)),now+AUTH_TTL,now).run();
  }
  let response;
  try{response=await relay(cfg.origin+"/ai/video/stitch",{
   method:"POST",headers:{...(cfg.token?{"authorization":"Bearer "+cfg.token}:{}),"content-type":"application/json"},
   body:JSON.stringify({urls,ratio:body.ratio,duration,...(authorizationToken?{authorizationToken}:{})})
  },25000);}catch{return json({ok:false,error:"Server penggabung MP4 tidak merespons."},503);}
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.ok===false||!validId(data.jobId))
   return json({ok:false,error:data.error||"Server penyatuan video tidak tersedia.",code:"AI_STITCH_UPSTREAM_UNAVAILABLE"},response.status>=400?response.status:502);
  await db.prepare("INSERT INTO ai_video_stitch_jobs (id,user_id,thread_id,created_at) VALUES (?1,?2,?3,?4)")
   .bind(data.jobId,user.id,threadId,Date.now()).run();
  return json({...data,stitchUrl:"/api/ai/video/stitch?job="+data.jobId},202);
 }
 if(method!=="GET")return json({ok:false,error:"Metode tidak diizinkan."},405);
 const id=url.searchParams.get("job")||"";
 if(!validId(id))return json({ok:false,error:"ID proses tidak valid."},400);
 const job=await db.prepare("SELECT id,created_at FROM ai_video_stitch_jobs WHERE id=?1 AND user_id=?2").bind(id,user.id).first();
 if(!job)return json({ok:false,error:"Proses video bukan milik akun ini."},404);
 if(Date.now()-Number(job.created_at)>20*60*1000)return json({ok:false,error:"Video gabungan kedaluwarsa. Simpan segera setelah dibuat."},410);
 const wantFile=url.searchParams.get("file")==="1";
 let response;
 try{response=await relay(cfg.origin+"/ai/video/stitch/"+id+(wantFile?"/file":""),{
  headers:cfg.token?{"authorization":"Bearer "+cfg.token}:{}
 },wantFile?30000:10000);}catch{return json({ok:false,error:"Tidak dapat menghubungi server penyatuan video."},503);}
 if(!wantFile){
  const data=await response.json().catch(()=>({}));
  return json(data,response.status);
 }
 if(!response.ok||!response.body){
  const error=await response.json().catch(()=>({}));
  return json({ok:false,error:error.error||"File MP4 belum siap."},response.status);
 }
 const headers=new Headers({"content-type":"video/mp4","cache-control":"private, no-store","x-content-type-options":"nosniff",
  "content-disposition":(url.searchParams.get("inline")==="1"?"inline":"attachment")+'; filename="aryanzz-ai-video.mp4"'});
 const length=response.headers.get("content-length");if(length)headers.set("content-length",length);
 return new Response(response.body,{status:200,headers});
}

/* Called server-to-server by Railway. Auth is an unguessable one-use D1 token,
 * NOT an unauthenticated request and NOT a shared upstream provider secret.
 * A token cannot authorize different URLs or be replayed. */
export async function verifyAiVideoStitchAuthorization(request,env){
 if(request.method!=="POST")return json({ok:false,error:"Metode tidak diizinkan."},405);
 const db=env.AUTH_DB;
 if(!db?.prepare)return json({ok:false,error:"Layanan verifikasi tidak tersedia."},503);
 let body;
 try{
  const raw=await request.text();
  if(raw.length>17000)return json({ok:false,error:"Payload verifikasi terlalu besar."},413);
  body=JSON.parse(raw);
 }catch{return json({ok:false,error:"Permintaan verifikasi tidak valid."},400);}
 const token=String(body?.authorizationToken||"");
 const urls=body?.urls,ratio=body?.ratio,duration=body?.duration;
 if(!/^[0-9a-f]{64}$/.test(token)||!Array.isArray(urls)||urls.length<2||urls.length>6||
    urls.some(u=>typeof u!=="string"||u.length>2400)||!["9:16","16:9","1:1"].includes(ratio)||
    !Number.isInteger(duration)||duration<2||duration>120)
  return json({ok:false,authorized:false,code:"STITCH_AUTH_INVALID"},403);
 await ensureJobs(db);
 const now=Date.now();
 // Single atomic UPDATE is essential: concurrent redemptions may never both
 // succeed, even if they carry identical payloads.
 const result=await db.prepare("UPDATE ai_video_stitch_authorizations SET consumed_at=?1 WHERE token_hash=?2 AND payload_hash=?3 AND consumed_at IS NULL AND expires_at>?1")
  .bind(now,await sha(token),await sha(signable(urls,ratio,duration))).run();
 const ok=Number(result?.meta?.changes||0)===1;
 return json({ok,authorized:ok},ok?200:403);
}
