const shared={"X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Content-Security-Policy":"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const cacheTime=90;
const served=new Map([
 ["/",[PAGE,"text/html; charset=utf-8"]],["/shiro.css",[CSS,"text/css; charset=utf-8"]],["/shiro.js",[JS,"text/javascript; charset=utf-8"]],["/avatar-variants.js",[AVATAR_VARIANTS,"text/javascript; charset=utf-8"]],["/avatar.js",[AVATAR,"text/javascript; charset=utf-8"]],["/reply-format.js",[FORMAT,"text/javascript; charset=utf-8"]],["/attachments.js",[ATTACHMENTS,"text/javascript; charset=utf-8"]],["/code-preview.js",[PREVIEW,"text/javascript; charset=utf-8"]],["/animation.js",[ANIMATION,"text/javascript; charset=utf-8"]],["/settings.js",[SETTINGS,"text/javascript; charset=utf-8"]],["/settings.css",[SETTINGS_CSS,"text/css; charset=utf-8"]],["/music.js",[MUSIC,"text/javascript; charset=utf-8"]],["/lame.min.js",[LAME,"text/javascript; charset=utf-8"]],["/lame-notice.txt",[LAMENOTICE,"text/plain; charset=utf-8"]]
]);
function json(data,status=200,headers={}){return Response.json(data,{status,headers:{...shared,"Cache-Control":"no-store",...headers}});}
export default {scheduled(_event,env,ctx){ctx.waitUntil(drainTasks(env).catch(()=>console.warn("shiro_task_tick_deferred")));},async fetch(request,env,ctx){
 const url=new URL(request.url),path=url.pathname;
 if(path==="/mcp")return mcpHandler(request,env,url).catch(()=>mcpError(null,-32603,"Request could not be handled",503));
 if(path==="/auth/session"||path==="/auth/logout")return serveAccount(request,env,url).catch(()=>json({ok:false,summary:"Akun belum dapat dimuat."},503));
 if(/^\/auth\/github\/(?:start|callback)$/.test(path))return serveGitHub(request,env,url).catch(()=>json({ok:false,summary:"Masuk dengan GitHub belum bisa diproses."},503));
 if(/^\/auth\/google\/(?:start|session|callback|logout)$/.test(path))return serveGoogle(request,env,url).catch(()=>json({ok:false,summary:"Masuk dengan Google belum dapat diproses."},503));
 const taskRoute=/^\/api\/tasks(?:\/([0-9a-f-]{36}))?$/.exec(path);
 if(taskRoute)return serveTasks(request,env,ctx,url,taskRoute[1]).catch(()=>json({ok:false,summary:"Penyimpanan tugas belum bisa diakses."},503));
 if(path==="/api/animation/plan")return serveAnimation(request,env,url);
 if(path==="/api/research")return serveResearch(request,env,url).catch(()=>json({ok:false,summary:"Pencarian sedang tidak tersedia."},503));
 if(path==="/api/claude/check")return checkClaudeModel(request,env,url).catch(()=>json({ok:false,state:"not_confirmed"},503));
 if(path==="/api/claude/claim")return claimClaude(request,env,url).catch(()=>json({ok:false,summary:"Akses Claude belum bisa diberikan."},503));
 if(path==="/api/claude")return serveClaude(request,env,url).catch(()=>json({ok:false,summary:"Mode Claude belum tersedia."},503));
 if(path==="/api/skills"&&request.method==="GET")return json({skills:SHIRO_LEGACY_GUIDES.map(({id,name,description})=>({id,name,description}))});
 if(path==="/api/chat")return serveChat(request,env,url);
 if(path==="/api/status"&&(request.method==="GET"||request.method==="HEAD"))return request.method==="HEAD"?new Response(null,{headers:shared}):json({app:"Shiro Aryanzz",separateSite:true,chat:chatReady(env),check:["github","cloudflare"],backgroundTasks:jobsReady(env),claude:claudeReady(env),claudeSession:await hasClaudeSession(request,env),release:"alpha-code-continuation-1"});
 const task=path==="/api/check/github"?"github":path==="/api/check/cloudflare"?"cloudflare":null;
 if(task){
  if(request.method!=="POST")return json({ok:false,summary:"Metode tidak didukung."},405,{"Allow":"POST"});
  if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return json({ok:false,summary:"Buka Shiro untuk memulai pemeriksaan."},403);
  if(url.search||request.headers.has("Content-Type")||Number(request.headers.get("Content-Length"))>0)return json({ok:false,summary:"Pemeriksaan ini tidak menerima URL, file, atau isi tambahan."},400);
  if(env.SHIRO_CHECK_LIMITER&&!(await env.SHIRO_CHECK_LIMITER.limit({key:request.headers.get("CF-Connecting-IP")||"unknown"})).success)return json({ok:false,summary:"Terlalu banyak permintaan. Coba lagi sebentar."},429,{"Retry-After":"60"});
  const key=new Request(url.origin+"/_internal/public-check-v1/"+task);
  const store=globalThis.caches?.default;
  const cached=store?await store.match(key).catch(()=>null):null;
  if(cached){const data=await cached.json();return json({...data,cached:true});}
  try{
   const fetcher=task==="cloudflare"&&env.ARYANZZ_DOWNLOADER?((target,init)=>env.ARYANZZ_DOWNLOADER.fetch(new Request(target,init))):((target,init)=>fetch(target,init));
   const data=await checkShiroTask(task,fetcher);
   if(store)ctx.waitUntil(store.put(key,json(data,200,{"Cache-Control":"public, max-age="+cacheTime})).catch(()=>{}));
   return json(data);
  }catch(error){
   console.warn("shiro_source_check",task,error?.name,String(error?.message).replace(/https?:\/\/[^ ]+/g,"[source]").slice(0,180));
   const msg=typeof error?.message==="string"&&/^(?:Sumber |Respons |Identitas build |Hasil GitHub )/.test(error.message)?error.message:"Tidak dapat memastikan respons dari sumber.";
   return json({ok:false,summary:msg,observedAt:new Date().toISOString()},502);
  }
 }
 const file=served.get(path);
 if(!file)return new Response("Halaman tidak ditemukan.",{status:404,headers:shared});
 if(request.method!=="GET"&&request.method!=="HEAD")return json({ok:false,summary:"Metode tidak didukung."},405,{"Allow":"GET, HEAD"});
 return new Response(request.method==="HEAD"?null:file[0],{headers:{...shared,"Content-Type":file[1],"Cache-Control":path==="/"?"no-store":"public, max-age=120"}});
}};
