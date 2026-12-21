/* ARYANZZ APK Builder proxy: only the exact configured self-hosted HTTPS origin
 * and a secret stored on the Worker may compile Android projects.
 * Never send secrets to the browser or allow arbitrary target hosts. */
function result(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
}
function target(env){
  const raw=String(env.ARYANZZ_APK_BUILD_URL||"").trim();
  try{
    const url=new URL(raw);
    const basePath=url.pathname.replace(/\/+$/,"");
    if(url.protocol!=="https:"||!url.hostname||url.username||url.password||
      url.port||url.search||url.hash||(basePath!==""&&basePath!=="/apk"))return null;
    return {origin:url.origin,basePath};
  }catch{return null}
}
function route(request){
  const {pathname}=new URL(request.url);
  if(pathname==="/api/apk-builder/config" && request.method==="GET")return "/config";
  if(pathname==="/api/apk-builder/branding" && request.method==="GET")return "/branding";
  if(pathname==="/api/apk-builder/build" && request.method==="POST")return "/build";
  const job=pathname.match(/^\/api\/apk-builder\/build\/([0-9a-f-]{36})$/);
  if(job&&request.method==="GET")return "/build/"+job[1];
  const dl=pathname.match(/^\/api\/apk-builder\/download\/([0-9a-f-]{36})$/);
  if(dl&&request.method==="GET")return "/download/"+dl[1];
  return null;
}
// The server verifies paid access using the existing device/account membership session.
async function hasBrandingRemoval(request,env){
 try{
  const namespace=env.MEMBERSHIP_STORE;
  if(!namespace||typeof namespace.idFromName!=="function")return false;
  const stub=namespace.get(namespace.idFromName("aryanzz-membership-global-v1"));
  const url=new URL("/api/membership/me",request.url);
  const response=await stub.fetch(new Request(url.toString(),{
   method:"GET",headers:{"cookie":request.headers.get("cookie")||""}
  }));
  if(!response.ok)return false;
  const value=await response.json();
  const member=value&&value.membership;
  if(!member||member.status!=="active"||(member.expiresAt&&Number(member.expiresAt)<=Date.now()))return false;
  const tier=String(member.tier||"").toLowerCase(),period=String(member.billingPeriod||"").toLowerCase();
  return (tier==="starter"&&period==="monthly")||
   (tier==="pro"&&period==="monthly")||
   (tier==="max"&&(period==="weekly"||period==="yearly"));
 }catch{return false;}
}
export async function handleApkBuilderRequest(request,env){
  const path=route(request);
  if(!path)return result({ok:false,error:"Endpoint APK tidak ditemukan."},404);
  if(path==="/branding")return result({ok:true,brandingRemoved:await hasBrandingRemoval(request,env)});
  const upstream=target(env);
  const token=String(env.ARYANZZ_APK_BUILD_TOKEN||"");
  if(!upstream || token.length<32){
    return result({ok:true,enabled:false,platform:"not-configured",
      message:"Mesin Build APK menunggu konfigurasi server privat."},path==="/config"?200:503);
  }
  if(request.method==="POST"){
    const origin=request.headers.get("origin");
    if(origin&&origin!==new URL(request.url).origin)
      return result({ok:false,error:"Permintaan berasal dari situs lain."},403);
    const size=Number(request.headers.get("content-length")||"0");
    if(size>720000)return result({ok:false,error:"Kode atau ikon melebihi batas unggah."},413);
  }
  let body=request.method==="POST"?await request.text():undefined;
  if(body && new TextEncoder().encode(body).length>720000)
    return result({ok:false,error:"Ukuran proyek melebihi batas."},413);
  if(path==="/build"){
    let input;
    try{input=JSON.parse(body||"{}");if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid input");}
    catch{return result({ok:false,error:"Data build APK tidak valid."},400);}
    // Never trust brandingRemoved supplied by the browser.
    input.brandingRemoved=await hasBrandingRemoval(request,env);
    body=JSON.stringify(input);
  }
  const headers={
    "x-aryanzz-apk-token":token,
    "x-aryanzz-client-ip":String(request.headers.get("cf-connecting-ip")||"unknown").slice(0,100),
    "accept":path.startsWith("/download/")?"application/vnd.android.package-archive":"application/json"
  };
  if(request.method==="POST")headers["content-type"]="application/json";
  try{
    const resp=await fetch(upstream.origin+upstream.basePath+path,{
      method:request.method,body,headers,redirect:"manual",signal:AbortSignal.timeout(path.startsWith("/download/")?120000:18000)
    });
    // Job ownership is represented by a cryptographically random UUID, never a user path.
    if(resp.status>=300&&resp.status<400)
      return result({ok:false,error:"Pengalihan dari mesin build tidak diizinkan."},502);
    if(path.startsWith("/download/")&&resp.ok){
      const h=new Headers({
        "content-type":"application/vnd.android.package-archive",
        "cache-control":"private, no-store","x-content-type-options":"nosniff",
        "content-disposition":"attachment; filename=\"aryanzz-app.apk\""
      });
      if(resp.headers.has("content-length"))h.set("content-length",resp.headers.get("content-length"));
      return new Response(resp.body,{status:resp.status,headers:h});
    }
    const output=await resp.text();
    return new Response(output,{status:resp.status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  }catch(error){
    return result(path==="/config"?
      {ok:true,enabled:false,platform:"unavailable",message:"Mesin Android SDK belum dapat dihubungi."}:
      {ok:false,error:"Mesin APK sedang tidak tersedia. Coba lagi setelah layanan siap."},
      path==="/config"?200:503);
  }
}
