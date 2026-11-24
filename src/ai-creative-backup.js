/* ARYANZZ account-only, zero-credit fallbacks. These produce real media but
 * are explicitly labelled as simple synthesized files, never premium AI. */
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
 "content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const jobPath=/^jobs\/[a-f0-9-]{36}(?:\/file)?$/;
export async function creativeFallbackRoute(request,env,{moderate,reserve,release,scriptFromIdea,rememberJob,ownsJob}){
 const u=new URL(request.url),suffix=u.pathname.slice("/api/ai/creative/".length);
 const create=suffix==="jobs"&&request.method==="POST";
 const get=jobPath.test(suffix)&&request.method==="GET";
 if(!create&&!get)return response({ok:false,error:"Pekerjaan cadangan tidak dikenal."},404);
 if(get&&(!ownsJob||!await ownsJob(suffix.split("/")[1])))return response({ok:false,error:"Pekerjaan tidak ditemukan atau kedaluwarsa."},404);
 if(create&&!rememberJob)return response({ok:false,error:"Penyimpanan pekerjaan belum siap."},503);
 let base;try{
  base=new URL(String(env.SCRAPR_BRIDGE_URL||""));
  if(base.protocol!=="https:"||base.username||base.password||base.port||base.pathname!=="/"||
   base.search||base.hash||!base.hostname.includes(".")||
   /^(localhost|127\.|10\.|192\.168\.)|\.internal$|\.local$/i.test(base.hostname))throw Error("host");
 }catch{return response({ok:false,code:"CREATIVE_BACKEND_MISSING",error:"Mesin cadangan FFmpeg belum terhubung."},503);}
 const headers={accept:suffix.endsWith("/file")?"video/mp4, audio/mpeg":"application/json"};
 // Forward a single bounded byte range for inline playback and seeking.
 if(suffix.endsWith("/file")){
  const range=request.headers.get("range");
  if(range&&/^bytes=\d+-\d*$/.test(range))headers.range=range;
 }
 const token=String(env.SCRAPR_BRIDGE_TOKEN||"");
 if(token)headers.authorization="Bearer "+token;
 let input,debited=false;
 if(create){
  const origin=request.headers.get("origin");
  if(origin&&origin!==u.origin)return response({ok:false,error:"Permintaan lintas situs ditolak."},403);
  const raw=await request.text();
  if(raw.length>2500)return response({ok:false,error:"Permintaan terlalu besar."},413);
  try{input=JSON.parse(raw);}catch{return response({ok:false,error:"JSON tidak valid."},400);}
  const kind=String(input?.kind||""),prompt=String(input?.prompt||"").trim(),text=String(input?.text||"").trim();
  if(!["voice","music","video"].includes(kind)||(!prompt&&!text)||prompt.length>950||text.length>1200)
   return response({ok:false,code:"CREATIVE_INVALID",error:"Gunakan deskripsi maksimal 950 karakter atau naskah suara 1.200 karakter."},400);
  if(kind==="video"){
   const duration=input.duration===undefined?12:Number(input.duration);
   if(!Number.isInteger(duration)||duration<1||duration>120)return response({ok:false,code:"CREATIVE_DURATION_INVALID",error:"Durasi video lokal harus 1–120 detik."},422);
   input.duration=duration;
  }
  const denied=await moderate(text||prompt);if(denied)return denied;
  if(kind==="video"){
   // Never dispatch a visual job to an old title-card engine during rolling deployments.
   try{
    const check=await fetch(base.origin+"/creative/health",{headers,cache:"no-store",signal:AbortSignal.timeout(5000)});
    const capability=await check.json();
    if(!check.ok||capability.landscapeAnimation!==true||capability.studio3dAnimation!==true||capability.videoDurationRange?.min!==1||capability.videoDurationRange?.max<input.duration||!Number.isFinite(capability.videoDurationRange?.max))throw Error("old renderer");
   }catch{return response({ok:false,code:"CREATIVE_VISUAL_NOT_READY",error:"Mesin animasi visual belum aktif. Tidak ada kredit atau kuota yang dipotong."},503);}
  }
  if(!await reserve())return response({ok:false,code:"CREATIVE_DAILY_LIMIT",error:"Jatah 3 file cadangan gratis hari ini telah habis."},429);
  debited=true;headers["content-type"]="application/json";
  if(kind==="voice"&&!text){
   try{
    const script=String(await scriptFromIdea(prompt)).trim().slice(0,1000);
    if(script.length<20)throw Error("script-empty");
    const blocked=await moderate(script);
    if(blocked){await release();return blocked;}
    input.text=script;
   }catch{
    await release();
    return response({ok:false,code:"CREATIVE_SCRIPT_FAILED",
     error:"Naskah voice-over belum berhasil dibuat. Kredit tidak terpotong; coba dengan teks yang sudah kamu tulis."},503);
   }
  }
 }
 try{
  const upstream=await fetch(base.origin+"/creative/"+suffix,{
   method:create?"POST":"GET",cache:"no-store",headers,
   body:create?JSON.stringify({kind:input.kind,prompt:input.prompt||"",text:input.text||"",language:"id",...(input.kind==="video"?{duration:input.duration}:{}),ratio:["9:16","16:9","1:1"].includes(input.ratio)?input.ratio:"16:9"}):undefined,
   ...(suffix.endsWith("/file")?{}:{signal:AbortSignal.timeout(20000)})
  });
  if(suffix.endsWith("/file")&&upstream.ok&&upstream.body){
   const type=String(upstream.headers.get("content-type")||"").split(";")[0].toLowerCase();
   if(!["video/mp4","audio/mpeg"].includes(type))return response({ok:false,code:"CREATIVE_BAD_MEDIA",error:"Hasil bukan MP3 atau MP4 valid."},502);
   const headers=new Headers({"content-type":type,"cache-control":"private, no-store",
    "x-content-type-options":"nosniff","accept-ranges":"bytes"});
   for(const k of ["content-disposition","content-length","content-range"]){
    const value=upstream.headers.get(k);if(value)headers.set(k,value);
   }
   return new Response(upstream.body,{status:upstream.status,headers});
  }
  const raw=(await upstream.text()).slice(0,2500);
  let body;try{body=JSON.parse(raw)}catch{throw Error("JSON_INVALID");}
  if(debited&&!upstream.ok)await release();
  if(create&&upstream.ok){if(!/^[a-f0-9-]{36}$/.test(String(body.id||"")))throw Error("JOB_ID_INVALID");await rememberJob(body.id);}
  if(create&&input?.kind==="voice"&&input.text&&upstream.ok)
   body={...body,script:input.text.slice(0,1000)};
  return response(body,[200,202,400,401,403,404,409,413,416,422,429,502,503].includes(upstream.status)?upstream.status:502);
 }catch{
  if(debited)await release();
  return response({ok:false,code:"CREATIVE_BACKEND_UNAVAILABLE",
   error:"Mesin cadangan belum merespons. Tidak ada kredit AI terpotong."},503);
 }
}
