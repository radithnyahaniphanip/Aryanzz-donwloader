/** Self-declared eligibility, not proof of age. Never retain a minor's exact age. */
const COOKIE="__Host-aryanzz_eligibility";
const DEVICE_COOKIE="__Host-aryanzz_age_device",DEVICE_TTL=365*86400;
const TTL=30*86400,MIN=17;
const DDL="CREATE TABLE IF NOT EXISTS auth_age_eligibility (user_id TEXT PRIMARY KEY, eligible INTEGER NOT NULL CHECK(eligible IN (0,1)), age INTEGER CHECK((eligible=0 AND age IS NULL) OR (eligible=1 AND age IS NOT NULL AND age BETWEEN 17 AND 100)), updated_at INTEGER NOT NULL, FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)";
// Only a random, server-signed browser identifier is persisted. No fingerprint,
// IP address, exact rejected age, email, or payment data is written here.
const DEVICE_DDL="CREATE TABLE IF NOT EXISTS auth_age_device_denial (device_id TEXT PRIMARY KEY,updated_at INTEGER NOT NULL)";
const USAGE_DDL="CREATE TABLE IF NOT EXISTS auth_age_correction_usage (identity TEXT PRIMARY KEY,account_id TEXT REFERENCES auth_users(id) ON DELETE CASCADE,used_at INTEGER NOT NULL)";
const tables=new WeakSet();
const bytes=value=>new TextEncoder().encode(value);
const hex=value=>Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,"0")).join("");
const cookie=(request,name)=>String(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1)||"";
function responseHeaders(contentType,headers={}){
 const h=new Headers(headers);h.set("content-type",contentType);h.set("cache-control","no-store");h.set("x-robots-tag","noindex, nofollow");return h;
}
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:responseHeaders("application/json; charset=utf-8",headers)});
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
async function verifyAgeDevice(request,env){
 const value=cookie(request,DEVICE_COOKIE),m=/^v1\.([a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})$/.exec(value);
 if(!m)return null;
 const expiry=+m[2],now=Math.floor(Date.now()/1000);
 if(expiry<=now||expiry>now+DEVICE_TTL+10)return null;
 const signature=Uint8Array.from(m[3].match(/../g),x=>parseInt(x,16));
 if(!(await crypto.subtle.verify("HMAC",await key(env),signature,bytes(value.slice(0,-65)))))return null;
 return {id:hex(await crypto.subtle.digest("SHA-256",bytes(m[1]))),cookie:null};
}
async function newAgeDevice(env){
 const raw=hex(crypto.getRandomValues(new Uint8Array(32))),expiry=Math.floor(Date.now()/1000)+DEVICE_TTL;
 const value="v1."+raw+"."+expiry,signed=value+"."+hex(await crypto.subtle.sign("HMAC",await key(env),bytes(value)));
 return {id:hex(await crypto.subtle.digest("SHA-256",bytes(raw))),cookie:DEVICE_COOKIE+"="+signed+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+DEVICE_TTL};
}
function cookieHeaders(ageCookie,device){
 const headers=new Headers();if(ageCookie)headers.append("set-cookie",ageCookie);if(device?.cookie)headers.append("set-cookie",device.cookie);return headers;
}
async function schema(db){
 if(!tables.has(db)){
  await db.prepare(DDL).run();await db.prepare(DEVICE_DDL).run();await db.prepare(USAGE_DDL).run();tables.add(db);
 }
}
const accountKey=id=>id?"a:"+id:null;
const deviceKey=device=>device?"d:"+device.id:null;
async function deviceBlocked(db,device){
 if(!device)return false;
 await schema(db);
 return !!(await db.prepare("SELECT 1 AS blocked FROM auth_age_device_denial WHERE device_id=?1 LIMIT 1").bind(device.id).first());
}
async function setDeviceBlocked(db,device,blocked){
 await schema(db);
 if(blocked)await db.prepare("INSERT INTO auth_age_device_denial(device_id,updated_at) VALUES (?1,?2) ON CONFLICT(device_id) DO NOTHING").bind(device.id,Date.now()).run();
 else await db.prepare("DELETE FROM auth_age_device_denial WHERE device_id=?1").bind(device.id).run();
}
async function correctionUsed(db,device,id){
 await schema(db);
 return !!(await db.prepare("SELECT 1 AS used FROM auth_age_correction_usage WHERE identity IN (?1,?2) LIMIT 1").bind(deviceKey(device),accountKey(id)).first());
}
// One indivisible INSERT. Either all current trusted identity keys are
// reserved or none are. Concurrent submissions and multiple sessions for an
// account cannot both succeed. If a later write fails, consumption is retained
// (fail closed) and support remains available.
async function reserveCorrection(db,device,id){
 await schema(db);
 const result=await db.prepare("WITH candidates(identity,account_id) AS (VALUES (?1,NULL),(?2,?3)), wanted AS (SELECT identity,account_id FROM candidates WHERE identity IS NOT NULL) INSERT INTO auth_age_correction_usage(identity,account_id,used_at) SELECT identity,account_id,?4 FROM wanted WHERE NOT EXISTS(SELECT 1 FROM auth_age_correction_usage c JOIN wanted w ON w.identity=c.identity) RETURNING identity")
  .bind(deviceKey(device),accountKey(id),id||null,Date.now()).all();
 return (result.results||[]).length===(id?2:1);
}
// When an eligible anonymous declaration establishes a newly identified
// account's age, carry forward the browser's already-consumed correction.
// This runs only for a verified account, never from email or a user ID field.
async function carryCorrection(db,device,id){
 if(!device||!id)return;
 await schema(db);
 await db.prepare("INSERT INTO auth_age_correction_usage(identity,account_id,used_at) SELECT ?1,?2,used_at FROM auth_age_correction_usage WHERE identity=?3 ON CONFLICT(identity) DO NOTHING")
  .bind(accountKey(id),id,deviceKey(device)).run();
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
async function record(db,id,eligible,age,{replace=false,correct=false}={}){
 await schema(db);
 await db.prepare("INSERT INTO auth_age_eligibility(user_id,eligible,age,updated_at) VALUES (?1,?2,?3,?4) ON CONFLICT(user_id) "+(correct?"DO UPDATE SET eligible=excluded.eligible,age=excluded.age,updated_at=excluded.updated_at":replace?"DO UPDATE SET eligible=excluded.eligible,age=excluded.age,updated_at=excluded.updated_at WHERE auth_age_eligibility.eligible=1":"DO NOTHING"))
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
 await carryCorrection(env.AUTH_DB,request?await verifyAgeDevice(request,env):null,user.id);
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
// Self-contained progressive enhancement: a real native select is still usable
// if JavaScript is unavailable. The range itself never submits an implicit age.
const AGE_ART=`<svg viewBox="0 0 260 164" width="260" height="164" aria-hidden="true" focusable="false" class="portrait">
 <defs>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f7d6ba"/><stop offset="1" stop-color="#dba68b"/></linearGradient>
  <linearGradient id="coat" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#e0b9c4"/><stop offset="1" stop-color="#92798f"/></linearGradient>
  <radialGradient id="halo"><stop stop-color="#e9cace" stop-opacity=".42"/><stop offset="1" stop-color="#c9a2b7" stop-opacity="0"/></radialGradient>
 </defs>
 <ellipse cx="130" cy="78" rx="100" ry="77" fill="url(#halo)"/>
 <circle cx="130" cy="78" r="64" fill="none" stroke="#f2d8dc" stroke-opacity=".14"/>
 <circle cx="130" cy="78" r="75" fill="none" stroke="#f2d8dc" stroke-opacity=".08"/>
 <path d="M38 117h20m144 0h20" stroke="#e8d4df" stroke-opacity=".34" stroke-linecap="round"/>
 <circle cx="62" cy="42" r="2.5" fill="#e8d4df" opacity=".65"/><circle cx="198" cy="48" r="2" fill="#e8d4df" opacity=".6"/>
 <ellipse cx="130" cy="146" rx="58" ry="7" fill="#332938" opacity=".33"/>
 <g class="person" data-life="unset">
  <path d="M86 135v-11a44 44 0 0 1 88 0v11" fill="#b79aab" fill-opacity=".25" stroke="#f0d9dc" stroke-width="1.6"/>
  <circle cx="130" cy="63" r="30" fill="#c2a9b9" fill-opacity=".22" stroke="#f0d9dc" stroke-width="1.6"/>
  <path d="M123 80h14" stroke="#f0d9dc" stroke-width="2" stroke-linecap="round" opacity=".75"/>
 </g>
 <g class="person" data-life="baby">
  <path d="M111 104q-19 12-22 32l27 5 14-13 14 13 27-5q-3-20-22-32" fill="url(#coat)"/>
  <path d="M107 116q-12 5-17 10m63-10q12 5 17 10" fill="none" stroke="#e3b097" stroke-width="12" stroke-linecap="round"/>
  <circle cx="130" cy="80" r="30" fill="url(#skin)"/>
  <path d="M118 52q-4-11 8-11 11 2 6 10" fill="none" stroke="#665058" stroke-width="4" stroke-linecap="round"/>
  <path d="M118 79h3m18 0h3m-16 13q4 3 8 0" fill="none" stroke="#6e4b52" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="113" cy="88" r="4" fill="#d58a88" opacity=".54"/><circle cx="147" cy="88" r="4" fill="#d58a88" opacity=".54"/>
 </g>
 <g class="person" data-life="child">
  <path d="M102 137l8-18h40l8 18" fill="#756375"/>
  <path d="M103 94q27-12 54 0l9 26-15 6-4-12v9h-34v-9l-4 12-15-6z" fill="url(#coat)"/>
  <path d="M121 88v12h18V88" fill="url(#skin)"/>
  <ellipse cx="130" cy="66" rx="28" ry="29" fill="url(#skin)"/>
  <path d="M103 65q-5-34 28-34 30 0 29 35l-7-10-11-3-15-12q-7 14-24 17z" fill="#654d59"/>
  <path d="M117 67h3m20 0h3m-17 11q4 3 8 0" fill="none" stroke="#65454c" stroke-width="2.5" stroke-linecap="round"/>
 </g>
 <g class="person" data-life="teen">
  <path d="M84 139q5-32 35-38h22q29 6 35 38" fill="url(#coat)"/>
  <path d="M112 104l18 17 18-17m-18 17v18" fill="none" stroke="#f0cbd4" stroke-opacity=".65" stroke-width="2"/>
  <path d="M119 87v15q11 8 22 0V87" fill="url(#skin)"/>
  <ellipse cx="130" cy="65" rx="27" ry="32" fill="url(#skin)"/>
  <path d="M103 64q-9-22 1-32 19-23 42-11 23 9 13 43l-8-12-6-22q-15 29-38 17z" fill="#594552"/>
  <path d="M116 66h3m22 0h3m-19 13q5 2 10 0" fill="none" stroke="#65454c" stroke-width="2.3" stroke-linecap="round"/>
 </g>
 <g class="person" data-life="adult">
  <path d="M73 140q5-28 46-43h22q40 15 46 43" fill="#8c7486"/>
  <path d="M119 97l11 17 11-17 10 43h-42z" fill="#edc8d1"/>
  <path d="M119 82v18q11 9 22 0V82" fill="url(#skin)"/>
  <ellipse cx="130" cy="57" rx="28" ry="34" fill="url(#skin)"/>
  <path d="M102 54q-4-40 28-40 32 0 31 39l-9-23q-17 16-43 3z" fill="#584551"/>
  <path d="M115 57h4m22 0h4m-20 15q5 2 10 0" fill="none" stroke="#68484b" stroke-width="2.3" stroke-linecap="round"/>
 </g>
 <g class="person" data-life="mature">
  <path d="M74 140q7-29 44-43h24q38 14 44 43" fill="url(#coat)"/>
  <path d="M102 106l10 34m46-34-10 34" fill="none" stroke="#6b596f" stroke-width="4"/>
  <path d="M118 82v18q12 8 24 0V82" fill="url(#skin)"/>
  <ellipse cx="130" cy="57" rx="29" ry="34" fill="url(#skin)"/>
  <path d="M101 52q-2-37 29-37 31 0 30 37l-9-23q-20 15-40 5z" fill="#665760"/>
  <path d="M102 44l5 11m51-11-5 11" stroke="#b1a1b0" stroke-width="8" stroke-linecap="round"/>
  <path d="M115 56h4m22 0h4m-20 16q5 2 10 0m-23-10l3 2m33-2-3 2" fill="none" stroke="#805b5b" stroke-width="2" stroke-linecap="round"/>
 </g>
 <g class="person" data-life="elder">
  <path d="M78 140q8-30 41-44h22q34 14 41 44" fill="#9c899f"/>
  <path d="M118 83v17q12 8 24 0V83" fill="url(#skin)"/>
  <ellipse cx="130" cy="57" rx="29" ry="34" fill="url(#skin)"/>
  <path d="M100 53q-6-18 4-25 7-16 26-14 24-2 30 15 7 8 0 26l-7-15q-23-13-46 0z" fill="#d9cbd4"/>
  <g fill="none" stroke="#665765" stroke-width="1.8"><rect x="109" y="53" width="18" height="14" rx="6"/><rect x="133" y="53" width="18" height="14" rx="6"/><path d="M127 59h6"/></g>
  <path d="M115 59h3m24 0h3m-20 15q5 2 10 0m-18 11h4m18 0h4" stroke="#795b5e" fill="none" stroke-width="1.9" stroke-linecap="round"/>
  <path d="M118 99l12 19 12-19" fill="#dfc8d8"/>
 </g>
</svg>`;
const AGE_STYLE=`*{box-sizing:border-box}
:root{color-scheme:dark;--ink:#fdf7fc;--muted:#e9dde8;--accent:#eecfd1;--track:#352d39}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:15px max(14px,env(safe-area-inset-right)) max(15px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));background:radial-gradient(ellipse at 18% 5%,#a38fa3 0,transparent 52%),linear-gradient(150deg,#38313d,#675568);color:var(--ink);font:15px/1.45 system-ui,-apple-system,sans-serif}
.card{position:relative;width:min(100%,412px);padding:24px;border-radius:26px;background:linear-gradient(135deg,#ffffff22,#ffffff0c);border:1px solid #f0dfe14c;box-shadow:0 18px 60px #211d2d45,inset 0 1px 0 #fff2;backdrop-filter:blur(18px);text-align:center}
.wordmark{font-size:11px;font-weight:800;letter-spacing:.18em;color:#f3dce0;margin:0 0 8px}h1{font-size:clamp(24px,6.8vw,30px);line-height:1.15;letter-spacing:-.035em;margin:0 0 8px}
.desc{font-size:14px;color:var(--muted);margin:0 auto 16px;max-width:30ch}.notice{margin:13px auto 0;font-size:11px;color:#f0e5ed;line-height:1.55;max-width:34ch;display:block}
[hidden]{display:none!important}select,button{font:inherit}button{cursor:pointer}a,select,button,input{outline-offset:4px}a:focus-visible,select:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #fff}
label{font-weight:700}select{width:100%;min-height:48px;border-radius:12px;background:#f2edf4;color:#332d38;padding:12px;font-weight:600;border:1px solid #ffffff50}
.fallback{display:grid;gap:8px;text-align:left;margin:16px 0}
.age-visual{position:relative;overflow:hidden;border-radius:20px;background:radial-gradient(ellipse at 50% 35%,#d8b5be1a,#352e3b55);border:1px solid #f2e0e51c;padding:2px 10px 12px;margin:0 0 15px}
.portrait{display:block;width:100%;height:148px;margin:0 auto;overflow:visible}
.person{opacity:0;transform:translateY(4px) scale(.98);transform-origin:130px 146px;transition:opacity .2s ease,transform .3s cubic-bezier(.2,.75,.3,1)}
.age-visual[data-stage="unset"] [data-life="unset"],.age-visual[data-stage="baby"] [data-life="baby"],.age-visual[data-stage="child"] [data-life="child"],.age-visual[data-stage="teen"] [data-life="teen"],.age-visual[data-stage="adult"] [data-life="adult"],.age-visual[data-stage="mature"] [data-life="mature"],.age-visual[data-stage="elder"] [data-life="elder"]{opacity:1;transform:translateY(0) scale(1)}
output{font-size:35px;line-height:1.1;font-weight:750;letter-spacing:-.05em;font-variant-numeric:tabular-nums;display:inline-block;min-width:58px} .unit{font-size:13px;color:var(--muted);margin-left:5px}
.slider-label{display:block;text-align:left;font-size:13px;color:#f6edf3;margin-bottom:6px}
.slider-row{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:8px;align-items:center}
.step{width:44px;height:44px;padding:0;border-radius:12px;border:1px solid #f2dfe03d;background:#ffffff17;color:var(--ink);font-size:23px;font-weight:600;line-height:1}
.step:disabled{opacity:.36;cursor:default}
.slider-box{min-width:0;display:flex;align-items:center;height:48px}
input[type=range]{--fill:0%;width:100%;height:44px;margin:0;appearance:none;-webkit-appearance:none;cursor:pointer;background:transparent;touch-action:pan-y}
input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:99px;background:linear-gradient(to right,var(--accent) var(--fill),var(--track) var(--fill));box-shadow:inset 0 1px 2px #201b2480}
input[type=range]::-moz-range-track{height:8px;border-radius:99px;background:linear-gradient(to right,var(--accent) var(--fill),var(--track) var(--fill));box-shadow:inset 0 1px 2px #201b2480}
input[type=range]::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:25px;height:25px;margin-top:-8px;border-radius:50%;background:#f4d7d9;border:2px solid #fff;box-shadow:0 2px 10px #1e152c55}
input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#f4d7d9;border:2px solid #fff;box-shadow:0 2px 10px #1e152c55}
.range-legend{display:flex;justify-content:space-between;margin:0 52px;color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
.primary{width:100%;min-height:50px;margin:18px 0 0;border:0;border-radius:14px;background:linear-gradient(120deg,#f0d1d5,#efdcdc);color:#342932;font-size:15px;font-weight:750;box-shadow:0 6px 20px #35293e30;transition:opacity .2s,transform .2s}
.primary:disabled{opacity:.52;box-shadow:none;cursor:not-allowed}.primary:not(:disabled):active,.step:not(:disabled):active{transform:scale(.98)}
.help{margin:20px 0 0}a{color:#f6e3e5;text-underline-offset:4px}
.correction-link{display:flex;align-items:center;justify-content:center;min-height:50px;padding:9px 14px;border-radius:14px;background:#efd5dc;color:#342932;font-weight:750;text-decoration:none}
.confirm-age{display:flex;align-items:center;text-align:left;gap:10px;padding:10px 0 0;font-size:13px;color:var(--muted)}
.confirm-age input{flex:none;width:22px;height:22px;accent-color:#edcfd6}
@media(max-width:360px){.card{padding:18px}.portrait{height:126px}.age-visual{margin-bottom:12px}.slider-row{gap:7px;grid-template-columns:44px minmax(0,1fr) 44px}.range-legend{margin-inline:51px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`;
const AGE_UI=`(function(){
 var form=document.getElementById('age-form'), select=document.getElementById('age'), slider=document.getElementById('age-slider'), stage=document.getElementById('age-visual'), controls=document.getElementById('age-controls'), fallback=document.getElementById('age-fallback'), output=document.getElementById('age-value'), submit=document.getElementById('age-submit'), minus=document.getElementById('age-minus'), plus=document.getElementById('age-plus');
 if(!form||!select||!slider||!stage||!controls||!fallback||!output||!submit||!minus||!plus)return;
 var selected=false;
 function life(n){return n<4?'baby':n<11?'child':n<20?'teen':n<40?'adult':n<60?'mature':'elder'}
 function choose(value){
  var n=Math.max(1,Math.min(100,Math.round(Number(value)||1)));
  slider.value=String(n);select.value=String(n);selected=true;
  output.textContent=String(n);stage.dataset.stage=life(n);
  slider.style.setProperty('--fill',((n-1)/99*100)+'%');slider.setAttribute('aria-valuetext',n+' tahun');
  submit.disabled=false;minus.disabled=n===1;plus.disabled=n===100;
 }
 slider.addEventListener('input',function(){choose(slider.value)});
 slider.addEventListener('change',function(){choose(slider.value)});
 // A click at the first tick still constitutes an explicit choice, even if
 // the browser does not dispatch input/change for an unchanged range value.
 slider.addEventListener('click',function(){choose(slider.value)});
 slider.addEventListener('keyup',function(e){if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown',' ','Enter'].indexOf(e.key)!==-1&&!selected)choose(slider.value)});
 slider.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(slider.value)}});
 minus.addEventListener('click',function(){choose(selected?Number(slider.value)-1:1)});
 plus.addEventListener('click',function(){choose(selected?Number(slider.value)+1:1)});
 form.addEventListener('submit',function(e){if(!selected){e.preventDefault();slider.focus()}});
 // Restore an explicitly selected native value if the browser has it on Back.
 if(select.value)choose(select.value);else{slider.value='1';slider.setAttribute('aria-valuetext','Usia belum dipilih');submit.disabled=true}
 controls.hidden=false;fallback.hidden=true;
}());`;
function gatePage(mode,returnTo="/",statusCode=428,headers={}){
 const correctable=mode==="blocked",blocked=correctable||mode==="locked",correction=mode==="correction",unavailable=mode==="error";
 const choices=Array.from({length:100},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' tahun</option>').join("");
 const copy=blocked?"Akses tidak tersedia":unavailable?"Coba kembali nanti":correction?"Koreksi usia":"Berapa usia kamu?";
 const subtitle=blocked?(correctable?"Usia yang dinyatakan belum memenuhi batas akses. Jika salah memilih, koreksi hanya sekali. Paket yang tercatat tidak dihapus.":"Kesempatan koreksi telah digunakan. Akses tetap dibatasi. Paket dan pembayaran yang tercatat tidak dihapus."):unavailable?"Pemeriksaan usia sedang tidak tersedia.":correction?"Pastikan pilihan sesuai usia kamu yang sebenarnya. Koreksi ini hanya dapat dilakukan sekali.":"Pilih usia kamu saat ini untuk melanjutkan.";
 const form='<form id="age-form" method="post" enctype="multipart/form-data" action="'+(correction?"/api/age/correct":"/api/age/declare")+'"><input type="hidden" name="return" value="'+esc(returnTo)+'"><div id="age-fallback" class="fallback"><label for="age">Usia</label><select name="age" id="age" required><option value="" selected disabled>Pilih usia</option>'+choices+'</select></div><div id="age-controls" hidden><div id="age-visual" class="age-visual" data-stage="unset">'+AGE_ART+'<output id="age-value" for="age-slider" aria-label="Usia terpilih">—</output><span class="unit">tahun</span></div><label for="age-slider" class="slider-label">Geser untuk memilih usia</label><div class="slider-row"><button class="step" type="button" id="age-minus" aria-label="Kurangi satu tahun">−</button><div class="slider-box"><input id="age-slider" type="range" min="1" max="100" step="1" value="1" aria-valuetext="Usia belum dipilih"></div><button class="step" type="button" id="age-plus" aria-label="Tambah satu tahun">+</button></div><div class="range-legend" aria-hidden="true"><span>1 tahun</span><span>100 tahun</span></div></div>'+(correction?'<label class="confirm-age"><input type="checkbox" name="confirm" value="yes" required> Saya menyatakan usia sebenarnya.</label>':'')+'<button id="age-submit" class="primary" type="submit">'+(correction?"Konfirmasi koreksi":"Lanjutkan")+'</button><small class="notice">Usia dinyatakan sendiri, bukan verifikasi identitas. Jika akses ditolak, usia tepat tidak disimpan. Usia yang memenuhi syarat terkait dengan profil.</small></form>';
 const html='<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#4d4252"><title>'+copy+' · ARYANZZ</title><style>'+AGE_STYLE+'</style></head><body><main class="card"><div class="wordmark">ARYANZZ</div><h1>'+copy+'</h1><p class="desc">'+subtitle+'</p>'+
 (blocked||unavailable?(correctable?'<a class="correction-link" href="/age-check?correction=1">Koreksi usia (1 kesempatan)</a>':'')+'<p class="help"><a href="/api/maintenance/contact/whatsapp">Hubungi dukungan</a></p>':form)+'</main>'+
 (blocked||unavailable?'':'<script>'+AGE_UI+'</script>')+'</body></html>';
 return new Response(html,{status:statusCode,headers:responseHeaders("text/html; charset=utf-8",headers)});
}
async function declare(request,env,url,correct=false){
 if(request.headers.get("origin")!==url.origin)return json({ok:false,code:"AGE_BAD_ORIGIN"},403);
 const db=env.AUTH_DB,prior=await verifyCookie(request,env),user=await activeUser(request,env),id=user&&user.role!=="guest"?user.id:null;
 let device=await verifyAgeDevice(request,env);
 const stored=user?await status(db,user.id):null;
 const blocked=prior?.eligible===false||stored?.eligible===0||await deviceBlocked(db,device);
 const exhausted=blocked?await correctionUsed(db,device,id):false;
 if(blocked&&!correct)return gatePage(exhausted?"locked":"blocked","/",403);
 if(correct&&(!blocked||exhausted||!device))return json({ok:false,code:exhausted?"AGE_CORRECTION_USED":"AGE_CORRECTION_NOT_AVAILABLE"},403);
 const reader=request.body?.getReader(),chunks=[];let length=0;
 if(!reader)return json({ok:false,code:"AGE_INVALID"},400);
 try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>16000){await reader.cancel();return json({ok:false,code:"AGE_INVALID"},413)}chunks.push(part.value)}}finally{reader.releaseLock()}
 const raw=new TextDecoder().decode(new Uint8Array(await new Blob(chunks).arrayBuffer()));
 let age,returnTo="/",form=false,confirmed=false;
 try{
  if((request.headers.get("content-type")||"").startsWith("application/json")){const b=JSON.parse(raw);age=b?.age;returnTo=b?.return;confirmed=b?.confirm===true;}
  else{
   const reconstructed=new Request(request.url,{method:"POST",headers:request.headers,body:raw});
   const b=await reconstructed.formData();const input=b.get("age");age=typeof input==="string"&&/^\d{1,3}$/.test(input)?Number(input):NaN;returnTo=b.get("return");confirmed=b.get("confirm")==="yes";form=true;
  }
 }catch{return json({ok:false,code:"AGE_INVALID"},400)}
 if(!Number.isInteger(age)||age<1||age>100)return json({ok:false,code:"AGE_INVALID",error:"Pilih usia 1–100."},400);
 if(correct&&!confirmed)return form?gatePage("correction",safeReturn(returnTo,url.origin),400):json({ok:false,code:"AGE_CONFIRMATION_REQUIRED"},400);
 if(!device)device=await newAgeDevice(env);
 if(correct){
  if(!(await reserveCorrection(db,device,id)))return form?gatePage("locked","/",403):json({ok:false,code:"AGE_CORRECTION_USED"},403);
 }else if(await deviceBlocked(db,device)){
  return gatePage((await correctionUsed(db,device,id))?"locked":"blocked","/",403);
 }
 const eligible=age>=MIN;
 if(!eligible)await setDeviceBlocked(db,device,true);
 if(id){
  // A previously established account is independent of earlier anonymous
  // visitors on a shared browser. Only the declaration establishing a new
  // account age inherits that declaration's browser allowance.
  if(!correct&&!stored)await carryCorrection(db,device,id);
  await record(db,id,eligible,age,{replace:true,correct});
 }
 if(correct&&eligible)await setDeviceBlocked(db,device,false);
 // Check durable state again before issuing an eligible assertion; a
 // concurrent underage declaration must not be overwritten by normal retry.
 const finalStored=id?await status(db,id):null;
 const finalBlocked=await deviceBlocked(db,device)||finalStored?.eligible===0;
 const allow=eligible&&!finalBlocked;
 const headers=cookieHeaders(await issueCookie(allow?age:0,env),device);
 if(!allow){
  const used=await correctionUsed(db,device,id);
  return form?gatePage(used?"locked":"blocked","/",403,headers):json({ok:false,code:"AGE_INELIGIBLE",correctionAvailable:!used},403,headers);
 }
 if(form){headers.set("location",new URL(safeReturn(returnTo,url.origin),url.origin).href);headers.set("cache-control","no-store");return new Response(null,{status:303,headers});}
 return json({ok:true,eligible:true,...(correct?{corrected:true}:{})},200,headers);
}
export async function ageGate(request,env){
 if(!ageGateEnabled(env))return null;
 const url=new URL(request.url),path=url.pathname;
 const doc=path==="/age-check"||path==="/api/ui/latest"||!path.startsWith("/api/");
 if(EXEMPT.has(path)||isAppMetadata(request,path)||(doc&&path!=="/age-check"&&path!=="/api/ui/latest"&&staticAsset.test(path)))return null;
 if(!configured(env))return doc?gatePage("error","/",503):json({ok:false,code:"AGE_UNAVAILABLE"},503);
 try{
  if((path==="/age-check"||path==="/api/age/declare"||path==="/api/age/correct")&&request.method==="POST")return await declare(request,env,url,path==="/api/age/correct");
  const declaration=await verifyCookie(request,env);
  const user=await activeUser(request,env);
  const stored=user?await status(env.AUTH_DB,user.id):null;
  let device=await verifyAgeDevice(request,env);
  const blocked=declaration?.eligible===false||stored?.eligible===0||await deviceBlocked(env.AUTH_DB,device);
  const eligible=!blocked&&declaration?.eligible===true,id=user&&user.role!=="guest"?user.id:null;
  const exhausted=blocked?await correctionUsed(env.AUTH_DB,device,id):false;
  if(path==="/api/age/status"&&request.method==="GET")return json({ok:eligible,eligible,expiresAt:eligible?declaration.expiry*1000:null,code:blocked?"AGE_INELIGIBLE":eligible?"AGE_ELIGIBLE":"AGE_REQUIRED",...(blocked?{correctionAvailable:!exhausted}:{})},eligible?200:blocked?403:428);
  if(path==="/age-check"&&eligible)return new Response(null,{status:303,headers:{location:"/","cache-control":"no-store"}});
  if(eligible)return null;
  if(doc&&!device){
   device=await newAgeDevice(env);
   // A legacy v1 denial cookie did not identify a browser; establish a new
   // signed browser identity on first visit without attributing it to others.
   if(blocked)await setDeviceBlocked(env.AUTH_DB,device,true);
  }
  if(path==="/age-check"){
   const showCorrection=blocked&&!exhausted&&url.searchParams.get("correction")==="1";
   return gatePage(showCorrection?"correction":blocked?(exhausted?"locked":"blocked"):"form","/",showCorrection?200:blocked?403:428,cookieHeaders(null,device));
  }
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
  return doc?gatePage(blocked?(exhausted?"locked":"blocked"):"form",safeReturn(url.pathname+url.search,url.origin),blocked?403:428,cookieHeaders(null,device)):blocked?denied():json({ok:false,code:"AGE_REQUIRED",error:"Konfirmasi usia sebelum menggunakan ARYANZZ.",url:"/age-check"},428);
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
