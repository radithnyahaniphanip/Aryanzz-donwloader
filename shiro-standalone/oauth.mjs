const GOOGLE_ORIGIN="https://shiro-aryanzz.aryanz.workers.dev";
const GOOGLE_CALLBACK=GOOGLE_ORIGIN+"/auth/google/callback";
const FLOW="__Host-shiro-google-flow", LOGIN="__Host-shiro-google";
const oe=new TextEncoder(),od=new TextDecoder();
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=+$/,"").replaceAll("+","-").replaceAll("/","_");
const un64=s=>{if(!/^[a-z0-9_-]+$/i.test(s))throw Error("token");return Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));};
function googleReady(e){
 return /^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(e.SHIRO_GOOGLE_CLIENT_ID||"")&&e.SHIRO_GOOGLE_CLIENT_SECRET?.length>=12&&e.SHIRO_TASK_SESSION_KEY?.length>=48;
}
function oCookie(r,n){const a=(r.headers.get("Cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(n+"="));return a.length===1?a[0].slice(n.length+1):"";}
const writeOCookie=(name,value,age,mode)=>name+"="+value+"; Max-Age="+age+"; Path=/; HttpOnly; Secure; SameSite="+mode;
const secretKey=(e,op)=>crypto.subtle.importKey("raw",oe.encode(e.SHIRO_TASK_SESSION_KEY),{name:"HMAC",hash:"SHA-256"},false,[op]);
const stamp=(scope,data)=>oe.encode("shiro-google:"+scope+":"+data);
async function signedCookie(e,scope,data){
 const v=b64u(oe.encode(JSON.stringify(data)));
 return v+"."+b64u(await crypto.subtle.sign("HMAC",await secretKey(e,"sign"),stamp(scope,v)));
}
async function openCookie(e,scope,value,maxAge){
 try{
  if(value.length>1800)return null;
  const [v,s,...rest]=value.split(".");
  if(!v||!s||rest.length||!await crypto.subtle.verify("HMAC",await secretKey(e,"verify"),un64(s),stamp(scope,v)))return null;
  const d=JSON.parse(od.decode(un64(v))),now=Math.floor(Date.now()/1000);
  return d&&Number.isInteger(d.exp)&&d.exp>now&&d.exp<=now+maxAge?d:null;
 }catch{return null;}
}
async function providerJson(r,max){
 if(!r.ok||!r.body||Number(r.headers.get("Content-Length"))>max)throw Error("provider");
 const rd=r.body.getReader(),dec=new TextDecoder("utf-8",{fatal:true});let size=0,value="";
 try{
  while(true){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>max)throw Error("provider");value+=dec.decode(x.value,{stream:true});}
  return JSON.parse(value+dec.decode());
 }finally{void rd.cancel().catch(()=>{});rd.releaseLock();}
}
async function verifyGoogle(token,client,nonce,fetcher){
 if(typeof token!=="string"||token.length>12000)throw Error("token");
 const parts=token.split(".");if(parts.length!==3)throw Error("token");
 const [h,p,s]=parts,head=JSON.parse(od.decode(un64(h))),d=JSON.parse(od.decode(un64(p)));
 if(head.alg!=="RS256"||typeof head.kid!=="string"||head.kid.length>100)throw Error("token");
 const keys=await providerJson(await fetcher("https://www.googleapis.com/oauth2/v3/certs",{redirect:"manual",signal:AbortSignal.timeout(6500)}),20000);
 const jwk=Array.isArray(keys.keys)?keys.keys.find(x=>x.kid===head.kid&&x.kty==="RSA"&&x.alg==="RS256"&&x.use==="sig"):null;
 if(!jwk)throw Error("token");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,un64(s),oe.encode(h+"."+p)))throw Error("token");
 const now=Math.floor(Date.now()/1000);
 if(!["accounts.google.com","https://accounts.google.com"].includes(d.iss)||d.aud!==client||(d.azp&&d.azp!==client)||d.nonce!==nonce
 ||!Number.isInteger(d.exp)||!Number.isInteger(d.iat)||d.exp<=now||d.iat>now+60||now-d.iat>600||!/^\d{6,40}$/.test(d.sub||""))throw Error("claims");
 return d.sub;
}
function oRedirect(to,...cookies){
 const h=new Headers({...shared,"Cache-Control":"no-store",Location:to});for(const cookie of cookies)h.append("Set-Cookie",cookie);
 return new Response(null,{status:303,headers:h});
}
async function serveGoogle(request,env,url,fetcher=(u,o)=>fetch(u,o)){
 const step=url.pathname.split("/").pop(),ready=!!googleReady(env)&&url.origin===GOOGLE_ORIGIN;
 if(step==="session"&&request.method==="GET"){
  const session=ready?await openCookie(env,"session",oCookie(request,LOGIN),86400):null;
  return json({ok:true,ready,signedIn:!!session});
 }
 if(step==="logout"&&request.method==="POST"&&request.headers.get("Origin")===url.origin)return json({ok:true},200,{"Set-Cookie":writeOCookie(LOGIN,"",0,"Strict")});
 if(request.method!=="GET"||!["start","callback"].includes(step))return json({ok:false},405);
 if(!ready)return json({ok:false,summary:"Masuk dengan Google belum dikonfigurasi."},503);
 if(step==="start"){
  if(url.search)return json({ok:false},400);
  const rnd=()=>b64u(crypto.getRandomValues(new Uint8Array(32)));
  const state=rnd(),nonce=rnd(),verifier=rnd(),exp=Math.floor(Date.now()/1000)+600;
  const f=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  for(const [k,v] of Object.entries({client_id:env.SHIRO_GOOGLE_CLIENT_ID,redirect_uri:GOOGLE_CALLBACK,response_type:"code",scope:"openid",state,nonce,code_challenge:b64u(await crypto.subtle.digest("SHA-256",oe.encode(verifier))),code_challenge_method:"S256",prompt:"select_account"}))f.searchParams.set(k,v);
  const value=await signedCookie(env,"flow",{state,nonce,verifier,exp});
  return oRedirect(f.href,writeOCookie(FLOW,value,600,"Lax"));
 }
 const f=await openCookie(env,"flow",oCookie(request,FLOW),600),code=url.searchParams.get("code"),state=url.searchParams.get("state");
 if(!f||url.searchParams.getAll("code").length!==1||url.searchParams.getAll("state").length!==1||state!==f.state||!code||code.length>1600)return oRedirect("/?signin=failed");
 const clear=writeOCookie(FLOW,"",0,"Lax");
 try{
  const t=await providerJson(await fetcher("https://oauth2.googleapis.com/token",{method:"POST",redirect:"manual",signal:AbortSignal.timeout(8000),headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:env.SHIRO_GOOGLE_CLIENT_ID,client_secret:env.SHIRO_GOOGLE_CLIENT_SECRET,redirect_uri:GOOGLE_CALLBACK,grant_type:"authorization_code",code_verifier:f.verifier})}),26000);
  const sub=await verifyGoogle(t.id_token,env.SHIRO_GOOGLE_CLIENT_ID,f.nonce,fetcher);
  const account=b64u(await crypto.subtle.digest("SHA-256",oe.encode("google:"+sub)));
  const value=await signedCookie(env,"session",{account,exp:Math.floor(Date.now()/1000)+86400});
  return oRedirect("/",clear,writeOCookie(GH_LOGIN,"",0,"Strict"),writeOCookie(LOGIN,value,86400,"Strict"));
 }catch{return oRedirect("/?signin=failed",clear);}
}

export {serveGoogle};
