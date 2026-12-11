/* Identity only: no repository scope, no stored provider token. */
const GH_FLOW="__Host-shiro-github-flow", GH_LOGIN="__Host-shiro-github";
const GH_CALLBACK=GOOGLE_ORIGIN+"/auth/github/callback";
function githubReady(env){
 return /^[a-z0-9_-]{10,180}$/i.test(env.SHIRO_GITHUB_CLIENT_ID||"")&&env.SHIRO_GITHUB_CLIENT_SECRET?.length>=20&&env.SHIRO_TASK_SESSION_KEY?.length>=48&&!!env.SHIRO_CHECK_LIMITER;
}
const authRng=()=>b64u(crypto.getRandomValues(new Uint8Array(32)));
const ghNonce=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{43}$/.test(x);
const anySessionCookie=(r,env,provider)=>openCookie(env,provider==="github"?"github-session":"session",oCookie(r,provider==="github"?GH_LOGIN:LOGIN),86400);
async function serveAccount(req,env,url){
 if(url.origin!==GOOGLE_ORIGIN||url.search)return json({ok:false},400);
 if(url.pathname==="/auth/session"&&req.method==="GET"){
  const providers={google:!!googleReady(env),github:!!githubReady(env)};
  const signedIn=providers.github&&await anySessionCookie(req,env,"github")?"github":providers.google&&await anySessionCookie(req,env,"google")?"google":null;
  return json({ok:true,providers,signedIn});
 }
 if(url.pathname==="/auth/logout"&&req.method==="POST"&&req.headers.get("Origin")===url.origin&&req.headers.get("Sec-Fetch-Site")!=="cross-site"){
  const h=new Headers({...shared,"Cache-Control":"no-store"});
  h.append("Set-Cookie",writeOCookie(LOGIN,"",0,"Strict"));
  h.append("Set-Cookie",writeOCookie(GH_LOGIN,"",0,"Strict"));
  return Response.json({ok:true},{headers:h});
 }
 return json({ok:false},405);
}
async function serveGitHub(request,env,url,fetcher=(u,o)=>fetch(u,o)){
 const step=url.pathname.split("/").pop();
 if(request.method!=="GET"||!["start","callback"].includes(step))return json({ok:false},405);
 if(url.origin!==GOOGLE_ORIGIN||!githubReady(env))return json({ok:false,summary:"Masuk dengan GitHub belum dikonfigurasi."},503);
 const limit=await env.SHIRO_CHECK_LIMITER.limit({key:"github-oauth:"+ (request.headers.get("CF-Connecting-IP")||"unknown")});
 if(!limit.success)return json({ok:false,summary:"Terlalu banyak percobaan masuk. Coba lagi sebentar."},429);
 if(step==="start"){
  if(url.search)return json({ok:false},400);
  const state=authRng(),verifier=authRng(),exp=Math.floor(Date.now()/1000)+600;
  const challenge=b64u(await crypto.subtle.digest("SHA-256",oe.encode(verifier)));
  const u=new URL("https://github.com/login/oauth/authorize");
  for(const [k,v] of Object.entries({client_id:env.SHIRO_GITHUB_CLIENT_ID,redirect_uri:GH_CALLBACK,state,scope:"",code_challenge:challenge,code_challenge_method:"S256"}))u.searchParams.set(k,v);
  return oRedirect(u.href,writeOCookie(GH_FLOW,await signedCookie(env,"github-flow",{state,verifier,exp}),600,"Lax"));
 }
 const flow=await openCookie(env,"github-flow",oCookie(request,GH_FLOW),600);
 const code=url.searchParams.get("code"),state=url.searchParams.get("state");
 if(!flow||!ghNonce(flow.state)||!ghNonce(flow.verifier)||url.searchParams.getAll("code").length!==1
 ||url.searchParams.getAll("state").length!==1||state!==flow.state||!code||!/^[a-z0-9_-]{8,1400}$/i.test(code))return oRedirect("/?signin=failed");
 const clear=writeOCookie(GH_FLOW,"",0,"Lax");
 try{
  const token=await providerJson(await fetcher("https://github.com/login/oauth/access_token",{
   method:"POST",redirect:"manual",signal:AbortSignal.timeout(8000),headers:{Accept:"application/json","Content-Type":"application/x-www-form-urlencoded"},
   body:new URLSearchParams({client_id:env.SHIRO_GITHUB_CLIENT_ID,client_secret:env.SHIRO_GITHUB_CLIENT_SECRET,code,redirect_uri:GH_CALLBACK,code_verifier:flow.verifier})
  }),14000);
  if(typeof token?.scope!=="string"||token.scope.trim()!==""||!/^bearer$/i.test(token.token_type||"")||!/^[A-Za-z0-9_.-]{12,512}$/.test(token.access_token||""))throw Error("token");
  const response=await fetcher("https://api.github.com/user",{redirect:"manual",signal:AbortSignal.timeout(7500),headers:{
   Accept:"application/vnd.github+json","User-Agent":"Shiro-Aryanzz-Login","X-GitHub-Api-Version":"2022-11-28",Authorization:"Bearer "+token.access_token
  }});
  if(response.headers.get("X-OAuth-Scopes")?.trim())throw Error("scope");
  const profile=await providerJson(response,18000);
  if(!Number.isSafeInteger(profile.id)||profile.id<=0)throw Error("account");
  const account=b64u(await crypto.subtle.digest("SHA-256",oe.encode("github:"+profile.id)));
  const cookie=await signedCookie(env,"github-session",{account,exp:Math.floor(Date.now()/1000)+86400});
  return oRedirect("/",clear,writeOCookie(LOGIN,"",0,"Strict"),writeOCookie(GH_LOGIN,cookie,86400,"Strict"));
 }catch{return oRedirect("/?signin=failed",clear);}
}
export {serveGitHub};
