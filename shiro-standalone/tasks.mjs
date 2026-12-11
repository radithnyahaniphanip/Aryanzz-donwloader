const TASK_COOKIE="__Host-shiro-task";
const TASK_TTL=24*60*60*1000, TASK_LEASE=60*1000;
const allowedTask=kind=>kind==="github"||kind==="cloudflare";
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
const unhex=h=>Uint8Array.from(h.match(/../g),v=>parseInt(v,16));
const enc=new TextEncoder();
function jobsReady(env){return !!env.SHIRO_TASK_DB&&typeof env.SHIRO_TASK_SESSION_KEY==="string"&&env.SHIRO_TASK_SESSION_KEY.length>=48&&!!env.SHIRO_CHECK_LIMITER;}
async function signingKey(env){return crypto.subtle.importKey("raw",enc.encode(env.SHIRO_TASK_SESSION_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
async function getTaskTicket(request,env,make=false){
 const cookies=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(TASK_COOKIE+"="));
 if(cookies.length>1&&!make)return null;
 const raw=cookies.length===1?cookies[0].slice(TASK_COOKIE.length+1):"";
 const match=/^(\d{13})\.([0-9a-f]{64})\.([0-9a-f]{64})$/.exec(raw);
 if(match){
  const expires=Number(match[1]),now=Date.now();
  if(expires>now&&expires<=now+TASK_TTL&&await crypto.subtle.verify("HMAC",await signingKey(env),unhex(match[3]),enc.encode(match[1]+"."+match[2]))){
   return {owner:hex(await crypto.subtle.digest("SHA-256",enc.encode(match[2])))};
  }
 }
 if(!make)return null;
 const token=hex(crypto.getRandomValues(new Uint8Array(32))),input=(Date.now()+TASK_TTL)+"."+token;
 const mac=hex(await crypto.subtle.sign("HMAC",await signingKey(env),enc.encode(input)));
 return {owner:hex(await crypto.subtle.digest("SHA-256",enc.encode(token))),cookie:TASK_COOKIE+"="+input+"."+mac+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400"};
}
function viewTask(row){
 let result=null;
 if(row.result){try{result=JSON.parse(row.result);}catch{}}
 return {id:row.id,kind:row.kind,status:row.status,createdAt:new Date(row.created).toISOString(),updatedAt:new Date(row.updated).toISOString(),result};
}
async function doTask(env,id){
 const db=env.SHIRO_TASK_DB,now=Date.now(),lease=crypto.randomUUID();
 const row=await db.prepare("UPDATE shiro_tasks SET status='running',updated=?,lease=? WHERE id=? AND (status='queued' OR (status='running' AND updated<?)) AND created>? RETURNING id,kind").bind(now,lease,id,now-TASK_LEASE,now-TASK_TTL).first();
 if(!row||!allowedTask(row.kind))return;
 let result,status;
 try{
  const fetcher=row.kind==="cloudflare"&&env.ARYANZZ_DOWNLOADER?((target,init)=>env.ARYANZZ_DOWNLOADER.fetch(new Request(target,init))):((target,init)=>fetch(target,init));
  result=await checkShiroTask(row.kind,fetcher);status="succeeded";
 }catch(error){result={ok:false,summary:"Sumber tidak memberi hasil yang bisa diverifikasi. Coba jalankan ulang.",observedAt:new Date().toISOString()};status="failed";console.warn("shiro_task_source_failed",row.kind,error?.name);}
 await db.prepare("UPDATE shiro_tasks SET status=?,updated=?,result=?,lease=NULL WHERE id=? AND lease=?").bind(status,Date.now(),JSON.stringify(result),row.id,lease).run();
}
async function drainTasks(env){
 if(!jobsReady(env))return;
 const db=env.SHIRO_TASK_DB,now=Date.now();
 const found=await db.prepare("SELECT id FROM shiro_tasks WHERE (status='queued' OR (status='running' AND updated<?)) AND created>? ORDER BY created LIMIT 4").bind(now-TASK_LEASE,now-TASK_TTL).all();
 await Promise.allSettled((found.results||[]).map(r=>doTask(env,r.id)));
 await db.prepare("DELETE FROM shiro_tasks WHERE created<?").bind(now-TASK_TTL).run();
}
async function serveTasks(request,env,ctx,url,taskId){
 if(!jobsReady(env))return json({ok:false,summary:"Penyimpanan tugas belum siap."},503);
 if(url.search||request.headers.get("Sec-Fetch-Site")==="cross-site")return json({ok:false,summary:"Buka Shiro untuk melihat tugas."},403);
 const db=env.SHIRO_TASK_DB,now=Date.now();
 if(request.method==="POST"&&!taskId){
  if(request.headers.get("Origin")!==url.origin)return json({ok:false,summary:"Buka Shiro untuk memulai tugas."},403);
  const d=await shortJson(request,500);
  if(!d||!allowedTask(d.kind)||Object.keys(d).length!==1)return json({ok:false,summary:"Pilih GitHub atau Cloudflare."},400);
  const limited=await env.SHIRO_CHECK_LIMITER.limit({key:"task:"+ (request.headers.get("CF-Connecting-IP")||"unknown")});
  if(!limited.success)return json({ok:false,summary:"Terlalu banyak tugas. Coba lagi sebentar."},429,{"Retry-After":"60"});
  const ticket=await getTaskTicket(request,env,true),id=crypto.randomUUID(),owner=ticket.owner;
  const row=await db.prepare("INSERT INTO shiro_tasks(id,owner,kind,status,created,updated) SELECT ?,?,?,'queued',?,? WHERE (SELECT COUNT(*) FROM shiro_tasks WHERE created>?)<160 AND (SELECT COUNT(*) FROM shiro_tasks WHERE owner=? AND created>?)<12 RETURNING id,kind,status,created,updated,result").bind(id,owner,d.kind,now,now,now-TASK_TTL,owner,now-TASK_TTL).first();
  if(!row)return json({ok:false,summary:"Batas tugas harian preview sudah tercapai."},429);
  ctx.waitUntil(doTask(env,id).catch(()=>console.warn("shiro_task_run_deferred")));
  return json({ok:true,task:viewTask(row)},202,ticket.cookie?{"Set-Cookie":ticket.cookie}:{});
 }
 if(request.method!=="GET")return json({ok:false,summary:"Metode tidak didukung."},405,{"Allow":taskId?"GET":"GET, POST"});
 const ticket=await getTaskTicket(request,env);
 if(!ticket)return taskId?json({ok:false,summary:"Tugas tidak ditemukan."},404):json({ok:true,tasks:[]});
 if(!taskId){
  const list=await db.prepare("SELECT id,kind,status,created,updated,result FROM shiro_tasks WHERE owner=? AND created>? ORDER BY created DESC LIMIT 5").bind(ticket.owner,now-TASK_TTL).all();
  return json({ok:true,tasks:(list.results||[]).map(viewTask)});
 }
 const row=await db.prepare("SELECT id,kind,status,created,updated,result FROM shiro_tasks WHERE id=? AND owner=? AND created>?").bind(taskId,ticket.owner,now-TASK_TTL).first();
 if(!row)return json({ok:false,summary:"Tugas tidak ditemukan."},404);
 return json({ok:true,task:viewTask(row)});
}
