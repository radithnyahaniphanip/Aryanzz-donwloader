/* ARYANZZ Scrapr Bridge client.
 * Only calls the configured HTTPS bridge and its fixed, allowlisted API paths.
 * Provider output is metadata, not proof of a valid media file; the existing
 * same-origin media proxy remains responsible for file verification.
 */
const ALLOWED_PATHS = new Set(["/health", "/catalog", "/resolve"]);
const PLATFORM_METHODS = Object.freeze({
  tiktok:["tiktok"], tiktoklite:["tiktok"],
  instagram:["instagram"], instagramlite:["instagram"],
  facebook:["facebook"], facebooklite:["facebook"],
  x:["twitter"], threads:["threads"], pinterest:["pinterest"],
  reddit:["reddit"], soundcloud:["soundcloud"], bandcamp:["bandcamp"],
  bilibili:["bilibili"], douyin:["douyin"], xiaohongshu:["rednote"],
  pixiv:["pixiv"], applemusic:["applemusic"],
  terabox:["terabox"], mediafire:["resolver.mediafire"],
  googledrive:["resolver.gdrive"], pixeldrain:["resolver.pixeldrain"],
  catbox:["resolver.catbox"], krakenfiles:["resolver.krakenfiles"],
  doodstream:["resolver.doodstream"], sfile:["resolver.sfile"],
  safelinku:["resolver.safelinku"], sub2unlock:["resolver.sub2unlock"],
  rekonise:["resolver.rekonise"]
});
let cachedCatalog = null;
let cachedCatalogUntil = 0;

export function scraprBridgeOrigin(env) {
  try {
    const url = new URL(String(env?.SCRAPR_BRIDGE_URL || "").trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.pathname !== "/" || url.search || url.hash) return "";
    return url.origin;
  } catch { return ""; }
}

export function scraprBridgeConfigured(env) {
  return Boolean(scraprBridgeOrigin(env));
}

export async function scraprBridgeRequest(env, path, options = {}) {
  const origin = scraprBridgeOrigin(env);
  if (!origin) return {ok:false,status:503,data:{ok:false,error:"Scrapr Bridge URL belum dikonfigurasi."}};
  if (!ALLOWED_PATHS.has(path)) return {ok:false,status:400,data:{ok:false,error:"Endpoint Scrapr tidak diizinkan."}};
  const method = options.method || (path === "/resolve" ? "POST" : "GET");
  if ((path === "/resolve") !== (method === "POST")) return {ok:false,status:405,data:{ok:false,error:"Metode HTTP tidak sesuai."}};
  const headers = {accept:"application/json"};
  const token = String(env?.SCRAPR_BRIDGE_TOKEN || "").trim();
  if (path !== "/health" && token.length < 24) return {ok:false,status:503,data:{ok:false,error:"Token Scrapr Bridge belum dikonfigurasi di Cloudflare Worker."}};
  if (token) headers.authorization = "Bearer " + token;
  if (method === "POST") headers["content-type"] = "application/json";
  try {
    const response = await fetch(origin + path, {
      method, headers,
      ...(method === "POST" ? {body:JSON.stringify(options.body || {})} : {}),
      cache:"no-store", redirect:"manual",
      signal:AbortSignal.timeout(Math.max(1000,Math.min(35000,Number(options.timeoutMs)||12000)))
    });
    const data = await response.json().catch(() => ({}));
    return {ok:response.ok && data?.ok !== false,status:response.status,data};
  } catch (error) {
    return {ok:false,status:502,data:{ok:false,error:error?.name === "TimeoutError" ? "Scrapr Bridge timeout." : "Scrapr Bridge tidak dapat dijangkau."}};
  }
}

export async function scraprBridgeStatus(env) {
  if (!scraprBridgeConfigured(env)) return {configured:false,online:false,tokenConfigured:false,methodCount:0,error:"URL bridge belum diatur."};
  const tokenConfigured=String(env?.SCRAPR_BRIDGE_TOKEN||"").trim().length>=24;
  if(!tokenConfigured)return {configured:true,online:false,tokenConfigured:false,methodCount:0,error:"Token Scrapr Bridge belum dikonfigurasi di Cloudflare Worker."};
  const result = await scraprBridgeRequest(env,"/health",{timeoutMs:5000});
  return {
    configured:true,online:result.ok && result.data?.ok === true,
    version:String(result.data?.version || "").slice(0,40),
    methodCount:Math.max(0,Math.min(500,Number(result.data?.methodCount)||0)),
    tokenConfigured:true,
    authConfigured:true,
    error:result.ok ? "" : String(result.data?.error || "Bridge belum dapat diverifikasi.").slice(0,180)
  };
}

export async function scraprBridgeCatalog(env, {refresh=false} = {}) {
  if (!scraprBridgeConfigured(env)) return {ok:false,status:503,methods:[],error:"URL Scrapr Bridge belum dikonfigurasi."};
  if (String(env?.SCRAPR_BRIDGE_TOKEN||"").trim().length<24) return {ok:false,status:503,methods:[],error:"Token Scrapr Bridge belum dikonfigurasi di Cloudflare Worker."};
  if (!refresh && cachedCatalog && cachedCatalogUntil > Date.now()) return cachedCatalog;
  const result = await scraprBridgeRequest(env,"/catalog",{timeoutMs:8000});
  const methods = Array.isArray(result.data?.methods) ? result.data.methods.filter(item =>
    item && typeof item.method === "string" && /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/i.test(item.method) &&
    typeof item.group === "string" && item.enabled === true && item.inputType === "url"
  ).slice(0,180) : [];
  const output = {ok:result.ok && methods.length>0,status:result.status,methods,
    error:result.ok ? "" : String(result.data?.error || "Katalog Scrapr tidak tersedia.").slice(0,180)};
  if (output.ok) { cachedCatalog = output; cachedCatalogUntil = Date.now() + 60000; }
  return output;
}

export function scraprMethodCandidates(methods, platformId) {
  const allowed = PLATFORM_METHODS[String(platformId||"").toLowerCase()] || [];
  if (!allowed.length || !Array.isArray(methods)) return [];
  return methods.filter(item => {
    const id = String(item?.method || "");
    return item?.enabled === true && item?.inputType === "url" &&
      (allowed.includes(item.group) || allowed.includes(id));
  }).slice(0,2);
}

export async function scraprBridgeResolve(env, method, input, options = {}) {
  if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/i.test(String(method||""))) {
    return {ok:false,status:400,data:{ok:false,error:"Metode Scrapr tidak valid."}};
  }
  let url;
  try { url = new URL(String(input||"")); } catch {
    return {ok:false,status:400,data:{ok:false,error:"Tautan sumber tidak valid."}};
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g,"").replace(/\.$/,"");
  const isIpLiteral = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":");
  const isPrivateName = host === "localhost" || /\.(?:localhost|local|internal|test|invalid)$/.test(host);
  if (!["https:","http:"].includes(url.protocol) || url.username || url.password || url.port ||
      !host || isIpLiteral || isPrivateName) {
    return {ok:false,status:400,data:{ok:false,error:"Hanya domain publik HTTP/HTTPS yang diizinkan; alamat IP dan host internal ditolak."}};
  }
  return scraprBridgeRequest(env,"/resolve",{method:"POST",timeoutMs:options.timeoutMs||30000,
    body:{method,input:url.href,format:options.format==="mp3"?"mp3":"mp4",quality:String(options.quality||"320").slice(0,3)}});
}


/**
 * Trusted server-to-server AI video stitch bridge. Only fixed paths and UUID job
 * IDs are accepted; no browser-supplied host or arbitrary URL reaches fetch().
 */
export async function scraprBridgeVideoStitch(env, {
  method="GET", jobId="", body=null, file=false, timeoutMs=12000, fetcher=fetch
}={}) {
  const origin=scraprBridgeOrigin(env);
  if(!origin)return {ok:false,status:503,data:{ok:false,error:"Scrapr Bridge URL belum dikonfigurasi."}};
  const token=String(env?.SCRAPR_BRIDGE_TOKEN||"").trim();
  if(token.length<24)return {ok:false,status:503,data:{ok:false,error:"Token Scrapr Bridge belum dikonfigurasi di Cloudflare Worker."}};
  let path="";
  if(method==="POST"&&!file&&!jobId)path="/ai/video/stitch";
  else if(method==="GET"&&/^[a-f0-9-]{36}$/i.test(String(jobId||"")))
    path="/ai/video/stitch/"+jobId+(file?"/file":"");
  else return {ok:false,status:400,data:{ok:false,error:"Permintaan penggabungan video tidak valid."}};
  try{
    const response=await fetcher(origin+path,{
      method,headers:{authorization:"Bearer "+token,accept:file?"video/mp4":"application/json",
        ...(method==="POST"?{"content-type":"application/json"}:{})},
      ...(method==="POST"?{body:JSON.stringify(body||{})}:{}),
      cache:"no-store",redirect:"manual",
      signal:AbortSignal.timeout(Math.max(1000,Math.min(file?240000:35000,Number(timeoutMs)||12000)))
    });
    if(file)return {ok:response.ok,status:response.status,response};
    const data=await response.json().catch(()=>({}));
    return {ok:response.ok&&data?.ok!==false,status:response.status,data};
  }catch(error){
    return {ok:false,status:502,data:{ok:false,error:error?.name==="TimeoutError"?
      "Penggabung video melewati batas waktu jaringan.": "Scrapr Bridge penggabung video tidak dapat dijangkau."}};
  }
}
