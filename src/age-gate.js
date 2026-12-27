/** Self-declared eligibility, not proof of age. Never retain a minor's exact age. */
const COOKIE="__Host-aryanzz_eligibility";
const TTL=30*86400,MIN=17;
const DDL="CREATE TABLE IF NOT EXISTS auth_age_eligibility (user_id TEXT PRIMARY KEY, eligible INTEGER NOT NULL CHECK(eligible IN (0,1)), age INTEGER CHECK((eligible=0 AND age IS NULL) OR (eligible=1 AND age IS NOT NULL AND age BETWEEN 17 AND 100)), updated_at INTEGER NOT NULL, FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)";
const tables=new WeakSet();
const bytes=value=>new TextEncoder().encode(value);
const hex=value=>Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,"0")).join("");
const cookie=(request,name)=>String(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1)||"";
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow",...headers}});
const denied=()=>json({ok:false,code:"AGE_INELIGIBLE",error:"Akses hanya untuk usia yang memenuhi syarat. Hubungi dukungan jika terjadi kesalahan."},403);
// Reuse the existing deployment origin to stay within Workers Free's 64 variables.
const LIVE_ORIGINS=new Set(["https://aryanzz-donwloader.aryanz.workers.dev","https://aryanzz-backup.aryanz.workers.dev"]);
export const ageGateEnabled=env=>env.ARYANZZ_AGE_GATE!==undefined
 ?String(env.ARYANZZ_AGE_GATE).toLowerCase()==="enabled"
 :LIVE_ORIGINS.has(String(env.ARYANZZ_PUBLIC_ORIGIN||""));
function configured(env){return env.AUTH_DB?.prepare&&String(env.AUTH_SESSION_SECRET||"").length>=32}
async function key(env){return crypto.subtle.importKey("raw",bytes(env.AUTH_SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"])}
async function verifyCookie(request,env){
 const value=cookie(request,COOKIE),m=/^v1\.(0|[1-9][0-9]{0,2})\.(\d{10})\.([a-f0-9]{64})$/.exec(value);
 if(!m)return null;
 const age=+m[1],expiry=+m[2],now=Math.floor(Date.now()/1000);
 if((age!==0&&(age<MIN||age>100))||expiry<=now||expiry>now+TTL+10)return null;
 const signature=Uint8Array.from(m[3].match(/../g),s=>parseInt(s,16));
 if(!(await crypto.subtle.verify("HMAC",await key(env),signature,bytes(value.slice(0,-65)))))return null;
 return {eligible:age>=MIN,age:age||null,expiry};
}
async function issueCookie(age,env){
 const expiry=Math.floor(Date.now()/1000)+TTL,value="v1."+age+"."+expiry;
 return COOKIE+"="+value+"."+hex(await crypto.subtle.sign("HMAC",await key(env),bytes(value)))+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+TTL;
}
async function schema(db){
 if(!tables.has(db)){await db.prepare(DDL).run();tables.add(db);}
}
async function status(db,id){
 await schema(db);
 return db.prepare("SELECT eligible,age FROM auth_age_eligibility WHERE user_id=?1 LIMIT 1").bind(id).first();
}
async function activeUser(request,env){
 const token=cookie(request,"aryanzz_session");
 if(!/^[a-f0-9]{64}$/i.test(token))return null;
 const digest=hex(await crypto.subtle.digest("SHA-256",bytes(token)));
 return env.AUTH_DB.prepare("SELECT u.id,u.role FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1").bind(digest,Date.now()).first();
}
async function record(db,id,eligible,age,{replace=false}={}){
 await schema(db);
 await db.prepare("INSERT INTO auth_age_eligibility(user_id,eligible,age,updated_at) VALUES (?1,?2,?3,?4) ON CONFLICT(user_id) "+(replace?"DO UPDATE SET eligible=excluded.eligible,age=excluded.age,updated_at=excluded.updated_at WHERE auth_age_eligibility.eligible=1":"DO NOTHING"))
  .bind(id,eligible?1:0,eligible?age:null,Date.now()).run();
 return status(db,id);
}
// Called only after the existing authentication handler identifies the account.
export async function accountAgeEligibility(request,env,user){
 if(!ageGateEnabled(env))return {ok:true,age:null};
 if(!configured(env))return {ok:false,age:null};
 const declaration=request?await verifyCookie(request,env):null;
 if(!declaration?.eligible)return {ok:false,age:null};
 const prior=await status(env.AUTH_DB,user.id);
 if(prior?.eligible===0)return {ok:false,age:null};
 if(prior?.eligible===1)return {ok:true,age:Number(prior.age)};
 // A guest is a device-local identity. Associate age only upon promotion.
 if(user.role==="guest")return {ok:true,age:declaration.age};
 const saved=await record(env.AUTH_DB,user.id,true,declaration.age);
 return {ok:saved?.eligible===1,age:saved?.eligible===1?Number(saved.age):null};
}
export const accountAgeDenied=denied;
const EXEMPT=new Set(["/api/health","/api/maintenance/contact/whatsapp","/api/membership/webhook","/api/membership/kaskuy/webhook","/api/membership/trakteer/webhook","/api/tube/update","/api/tube/apk","/api/auth/logout","/api/auth/admin/ban","/api/auth/admin/unban","/api/auth/admin/visitors","/api/membership/admin/orders","/api/aryanzz/v1/chat/completions","/sw.js","/manifest.webmanifest","/release.json","/release-manifest.json","/robots.txt","/sitemap.xml"]);
// Separate installed apps use these existing public metadata endpoints.
// The Downloader HTML and its account/payment/download operations remain gated.
const APP_METADATA_GET=new Set(["/api/youtube/home-feed","/api/youtube/metadata","/api/youtube/hybrid/thumbnail","/api/youtube/channels/detail","/api/youtube/comments","/api/youtube/status","/api/donghua/catalog","/api/donghua/genres"]);
const APP_METADATA_POST=new Set(["/api/search","/api/youtube/channels/search"]);
const isAppMetadata=(request,path)=>((request.method==="GET"||request.method==="HEAD")&&APP_METADATA_GET.has(path))||(request.method==="POST"&&APP_METADATA_POST.has(path));
const staticAsset=/\.(?:css|js|mjs|svg|png|jpe?g|webp|gif|woff2?|ico|json|map|wav|mp3|mp4|webm|wasm|txt)$/i;
function safeReturn(raw,origin){
 try{if(!String(raw).startsWith("/")||String(raw).startsWith("//"))return "/";
  const u=new URL(raw,origin);
  if(u.origin!==origin||(u.pathname.startsWith("/api/")&&u.pathname!=="/api/ui/latest")||u.pathname==="/age-check")return "/";
  return u.pathname+u.search;
 }catch{return "/"}
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function gatePage(mode,returnTo="/",statusCode=428,headers={}){
 const blocked=mode==="blocked",unavailable=mode==="error";
 const choices=Array.from({length:100},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' tahun</option>').join("");
 const copy=blocked?"Akses tidak tersedia":"Selamat datang";
 const subtitle=blocked?"Usia yang dinyatakan belum memenuhi batas akses. Paket dan pembayaran yang sudah tercatat tidak dihapus.":unavailable?"Layanan pemeriksaan usia sedang tidak tersedia. Coba kembali nanti.":"Pilih usia Anda saat ini sebelum mengakses ARYANZZ.";
 const html='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+copy+' · ARYANZZ</title><style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;padding:24px;background:radial-gradient(ellipse at 20% 10%,#a49aaf 0,transparent 50%),linear-gradient(150deg,#403942,#6f6677);display:grid;place-items:center;color:#fff;font:16px/1.55 system-ui,sans-serif}.card{width:min(100%,420px);padding:28px;border-radius:24px;background:#ffffff17;border:1px solid #ffffff40;box-shadow:0 18px 60px #32293850;backdrop-filter:blur(18px)}h1{font-size:28px;line-height:1.2;margin:8px 0 12px}small,p{color:#f2eaf3}label{display:block;font-weight:600;margin:24px 0 8px}select,button{width:100%;min-height:48px;border-radius:14px;font:inherit;padding:12px;border:1px solid #ffffff50}select{background:#f2edf4;color:#332d38}button{background:#f2d7dc;color:#342932;font-weight:700;margin:16px 0;border:0}a{color:#fff;text-underline-offset:4px}a:focus,button:focus,select:focus{outline:3px solid #fff;outline-offset:3px}</style><main class="card"><small>ARYANZZ</small><h1>'+copy+'</h1><p>'+subtitle+'</p>'+
 (blocked||unavailable?'':'<form method="post" enctype="multipart/form-data" action="/api/age/declare"><input type="hidden" name="return" value="'+esc(returnTo)+'"><label for="age">Usia</label><select name="age" id="age" required><option value="" selected disabled>Pilih usia</option>'+choices+'</select><button>Lanjutkan</button><small>Usia ini berdasarkan pernyataan Anda sendiri, bukan verifikasi identitas. Untuk akun yang memenuhi syarat, usia yang Anda isi disimpan pada profil. Jika akses ditolak, sistem hanya menyimpan status pembatasan, bukan usia tepat Anda.</small></form>')+
 '<p><a href="/api/maintenance/contact/whatsapp">Bantuan dan koreksi usia</a></p></main></html>';
 return new Response(html,{status:statusCode,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow",...headers}});
}
async function declare(request,env,url){
 if(request.headers.get("origin")!==url.origin)return json({ok:false,code:"AGE_BAD_ORIGIN"},403);
 const prior=await verifyCookie(request,env);
 const user=await activeUser(request,env);
 const stored=user?await status(env.AUTH_DB,user.id):null;
 if(prior?.eligible===false||stored?.eligible===0)return gatePage("blocked","/",403);
 const reader=request.body?.getReader(),chunks=[];let length=0;
 if(!reader)return json({ok:false,code:"AGE_INVALID"},400);
 try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>16000){await reader.cancel();return json({ok:false,code:"AGE_INVALID"},413)}chunks.push(part.value)}}finally{reader.releaseLock()}
 const raw=new TextDecoder().decode(new Uint8Array(await new Blob(chunks).arrayBuffer()));
 let age,returnTo="/",form=false;
 try{
  if((request.headers.get("content-type")||"").startsWith("application/json")){const b=JSON.parse(raw);age=b?.age;returnTo=b?.return;}
  else{
   const reconstructed=new Request(request.url,{method:"POST",headers:request.headers,body:raw});
   const b=await reconstructed.formData();const input=b.get("age");age=typeof input==="string"&&/^\d{1,3}$/.test(input)?Number(input):NaN;returnTo=b.get("return");form=true;
  }
 }catch{return json({ok:false,code:"AGE_INVALID"},400)}
 if(!Number.isInteger(age)||age<1||age>100)return json({ok:false,code:"AGE_INVALID",error:"Pilih usia 1–100."},400);
 const eligible=age>=MIN;
 if(user&&user.role!=="guest")await record(env.AUTH_DB,user.id,eligible,age,{replace:true});
 const setCookie=await issueCookie(eligible?age:0,env);
 if(!eligible)return form?gatePage("blocked","/",403,{"set-cookie":setCookie}):json({ok:false,code:"AGE_INELIGIBLE"},403,{"set-cookie":setCookie});
 return form?new Response(null,{status:303,headers:{location:new URL(safeReturn(returnTo,url.origin),url.origin).href,"set-cookie":setCookie,"cache-control":"no-store"}}):json({ok:true,eligible:true},200,{"set-cookie":setCookie});
}
export async function ageGate(request,env){
 if(!ageGateEnabled(env))return null;
 const url=new URL(request.url),path=url.pathname;
 const doc=path==="/age-check"||path==="/api/ui/latest"||!path.startsWith("/api/");
 if(EXEMPT.has(path)||isAppMetadata(request,path)||(doc&&path!=="/age-check"&&path!=="/api/ui/latest"&&staticAsset.test(path)))return null;
 if(!configured(env))return doc?gatePage("error","/",503):json({ok:false,code:"AGE_UNAVAILABLE"},503);
 try{
  if((path==="/age-check"||path==="/api/age/declare")&&request.method==="POST")return await declare(request,env,url);
  const declaration=await verifyCookie(request,env);
  const user=await activeUser(request,env);
  const stored=user?await status(env.AUTH_DB,user.id):null;
  const blocked=declaration?.eligible===false||stored?.eligible===0;
  const eligible=!blocked&&declaration?.eligible===true;
  if(path==="/api/age/status"&&request.method==="GET")return json({ok:eligible,eligible,expiresAt:eligible?declaration.expiry*1000:null,code:blocked?"AGE_INELIGIBLE":eligible?"AGE_ELIGIBLE":"AGE_REQUIRED"},eligible?200:blocked?403:428);
  if(path==="/age-check")return eligible?new Response(null,{status:303,headers:{location:"/","cache-control":"no-store"}}):gatePage(blocked?"blocked":"form","/",blocked?403:428);
  if(eligible)return null;
  // Browser-to-browser handoff can drop age proof. Never process the OAuth
  // code in that case, and never place it into a page or a hidden return
  // field. Redirect to the normal age-gated Profile document instead; its
  // existing 428/403 HTML response explains the eligibility requirement.
  if(path==="/api/auth/social/callback"&&request.method==="GET"){
   const headers=new Headers({location:url.origin+"/tools/my-profile?social=age","cache-control":"no-store","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow"});
   headers.append("set-cookie","__Host-aryanzz_social_flow=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
   headers.append("set-cookie","aryanzz_social_flow=; Path=/api/auth/social; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
   return new Response(null,{status:303,headers});
  }
  return doc?gatePage(blocked?"blocked":"form",safeReturn(url.pathname+url.search,url.origin),blocked?403:428):blocked?denied():json({ok:false,code:"AGE_REQUIRED",error:"Konfirmasi usia sebelum menggunakan ARYANZZ.",url:"/age-check"},428);
 }catch(error){
  console.error("[ARYANZZ_AGE] unavailable",error?.name||"error");
  return doc?gatePage("error","/",503):json({ok:false,code:"AGE_UNAVAILABLE"},503);
 }
}

export async function ageNavigationExpiry(request,env){
 if(!ageGateEnabled(env)||!configured(env))return null;
 const declaration=await verifyCookie(request,env);
 return declaration?.eligible?declaration.expiry*1000:null;
}
