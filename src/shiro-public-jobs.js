// D1-backed manually resumed public repository jobs. No paid model or cron.
// Each POST tick claims exactly one bounded read; stale workers cannot commit.
import {parsePublicGitHubTarget,readPublicGitHubRepository} from "./ai-github-reader.js";
const TABLE="shiro_public_jobs",LEASE=120000;
const ddl="CREATE TABLE IF NOT EXISTS "+TABLE+" (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,thread_id TEXT NOT NULL,targets_json TEXT NOT NULL,results_json TEXT NOT NULL DEFAULT '[]',state TEXT NOT NULL CHECK(state IN ('queued','running','completed','failed','cancelled')),next_step INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,lease_token TEXT,lease_until INTEGER,last_error TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE,FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE)";
const idOk=id=>typeof id==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const fail=(code,status)=>json({ok:false,code,error:code},status);
export function validatePublicJobTargets(urls){
 if(!Array.isArray(urls)||!urls.length||urls.length>3)return null;
 if(urls.some(u=>typeof u!=="string"||u.length>500))return null;
 const parsed=urls.map(parsePublicGitHubTarget);
 if(parsed.some(x=>!x))return null;
 const targets=parsed.map(x=>x.url);
 return new Set(targets).size===targets.length?targets:null;
}
export function publicJobEvidence(result,url){
 if(result?.kind!=="github-repository"||result.url!==url)throw Error("INVALID_PUBLIC_RESULT");
 return {url,title:String(result.title||"").slice(0,180),branch:String(result.defaultBranch||"").slice(0,100),
 excerpt:String(result.text||"").slice(0,2200),truncated:String(result.text||"").length>2200};
}
function expose(row){
 if(!row)return null;
 return {id:row.id,threadId:row.thread_id,state:row.state,nextStep:row.next_step,attempts:row.attempts,
 targets:JSON.parse(row.targets_json),results:JSON.parse(row.results_json),lastError:row.last_error,updatedAt:row.updated_at};
}
async function boundedBody(request){
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("INVALID_CONTENT_TYPE");
 const reader=request.body?.getReader();if(!reader)throw Error("INVALID_BODY");
 let n=0,s="";const dec=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>4096){await reader.cancel();throw Error("BODY_TOO_LARGE");}s+=dec.decode(value,{stream:true});}s+=dec.decode();return JSON.parse(s);}
 finally{reader.releaseLock();}
}
export async function handlePublicJobs(request,db,user,{reader=readPublicGitHubRepository,clock=Date.now}={}){
 const url=new URL(request.url),method=request.method,owner=user.id;
 if(method!=="GET"&&method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 if(method==="POST"&&request.headers.get("origin")!==url.origin)return fail("ORIGIN_REQUIRED",403);
 await db.prepare(ddl).run();
 await db.prepare("CREATE INDEX IF NOT EXISTS shiro_public_jobs_owner_thread ON "+TABLE+"(user_id,thread_id,updated_at DESC)").run();
 const get=id=>db.prepare("SELECT * FROM "+TABLE+" WHERE id=?1 AND user_id=?2 AND EXISTS(SELECT 1 FROM ai_threads t WHERE t.id="+TABLE+".thread_id AND t.user_id=?2)").bind(id,owner).first();
 if(method==="GET"){
  const thread=url.searchParams.get("threadId");
  if(!idOk(thread))return fail("INVALID_THREAD",400);
  const rows=await db.prepare("SELECT * FROM "+TABLE+" WHERE user_id=?1 AND thread_id=?2 AND EXISTS(SELECT 1 FROM ai_threads WHERE id=?2 AND user_id=?1) ORDER BY updated_at DESC LIMIT 20").bind(owner,thread).all();
  return json({ok:true,jobs:(rows.results||[]).map(expose)});
 }
 let body;try{body=await boundedBody(request);}catch{return fail("INVALID_JOB_BODY",400);}
 const now=clock(),action=body?.action,id=body?.id;
 if(action==="create"){
  const thread=body.threadId,targets=validatePublicJobTargets(body.urls);
  if(!idOk(thread)||!targets)return fail("INVALID_PUBLIC_JOB",400);
  // Owner-scoped atomic limits: 3 active jobs, 8 creations/rolling day.
  const newId=crypto.randomUUID();
  const inserted=await db.prepare("INSERT INTO "+TABLE+"(id,user_id,thread_id,targets_json,state,created_at,updated_at) SELECT ?1,?2,?3,?4,'queued',?5,?5 WHERE EXISTS(SELECT 1 FROM ai_threads WHERE id=?3 AND user_id=?2) AND (SELECT COUNT(*) FROM "+TABLE+" WHERE user_id=?2 AND state IN ('queued','running'))<3 AND (SELECT COUNT(*) FROM "+TABLE+" WHERE user_id=?2 AND created_at>=?6)<8").bind(newId,owner,thread,JSON.stringify(targets),now,now-86400000).run();
  if(!inserted.meta?.changes)return fail("JOB_LIMIT_OR_THREAD_INVALID",409);
  return json({ok:true,job:expose(await get(newId))},201);
 }
 if(!idOk(id))return fail("INVALID_JOB",400);
 if(!await get(id))return fail("JOB_NOT_FOUND",404);
 if(action==="cancel"){
  await db.prepare("UPDATE "+TABLE+" SET state='cancelled',lease_token=NULL,lease_until=NULL,updated_at=?1 WHERE id=?2 AND user_id=?3 AND state IN ('queued','running')").bind(now,id,owner).run();
  return json({ok:true,job:expose(await get(id))});
 }
 if(action!=="tick")return fail("INVALID_ACTION",400);
 await db.prepare("UPDATE "+TABLE+" SET state='failed',last_error='RETRY_EXHAUSTED',lease_token=NULL,lease_until=NULL,updated_at=?1 WHERE id=?2 AND user_id=?3 AND state='running' AND lease_until<=?1 AND attempts>=3").bind(now,id,owner).run();
 const lease=crypto.randomUUID();
 const row=await db.prepare("UPDATE "+TABLE+" SET state='running',lease_token=?1,lease_until=?2,attempts=attempts+1,updated_at=?3 WHERE id=?4 AND user_id=?5 AND attempts<3 AND (state='queued' OR (state='running' AND lease_until<=?3)) RETURNING *").bind(lease,now+LEASE,now,id,owner).first();
 if(!row)return json({ok:true,job:expose(await get(id))});
 const targets=JSON.parse(row.targets_json),index=row.next_step;
 let evidence=null;
 try{const target=targets[index];if(!validatePublicJobTargets([target]))throw Error("INVALID_TARGET");evidence=publicJobEvidence(await reader({},target),target);}catch{}
 const doneAt=clock();
 if(evidence){
  const results=JSON.parse(row.results_json);results.push(evidence);
  await db.prepare("UPDATE "+TABLE+" SET state=?1,next_step=?2,results_json=?3,attempts=0,lease_token=NULL,lease_until=NULL,last_error=NULL,updated_at=?4 WHERE id=?5 AND user_id=?6 AND lease_token=?7 AND state='running' AND next_step=?8 AND lease_until>?4").bind(index+1===targets.length?"completed":"queued",index+1,JSON.stringify(results),doneAt,id,owner,lease,index).run();
 }else{
  await db.prepare("UPDATE "+TABLE+" SET state=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,last_error='PUBLIC_READ_FAILED',lease_token=NULL,lease_until=NULL,updated_at=?1 WHERE id=?2 AND user_id=?3 AND lease_token=?4 AND state='running' AND lease_until>?1").bind(doneAt,id,owner,lease).run();
 }
 return json({ok:true,job:expose(await get(id))});
}
