/* Parse real Workers AI partner media responses without pretending an
 * accepted/queued job is a ready MP3/MP4. Never log URLs or signed tokens. */
const failure=(code,category)=>Object.assign(new Error(code),{code,category});
export function generatedMediaUrl(output,kind){
 if(!["audio","video"].includes(kind))throw failure("AI_MEDIA_KIND_INVALID","MEDIA");
 const state=String(output?.state||output?.result?.state||"").trim().toLowerCase();
 if(["failed","error","cancelled","canceled"].includes(state))
  throw failure("AI_MEDIA_PROVIDER_FAILED","INFERENCE");
 const value=output?.result?.[kind]||output?.[kind]||output?.output?.[kind]||
  output?.data?.[kind]||output?.result?.output?.[kind];
 if(typeof value==="string"&&value.trim())return value.trim();
 if(["pending","queued","processing","running","in_progress","started"].includes(state))
  throw failure("AI_MEDIA_PROVIDER_NOT_COMPLETED","CAPACITY");
 throw failure("AI_MEDIA_PROVIDER_NO_FILE","INFERENCE");
}
// Keep the usual failure code unless the missing fallback is relevant to a quota failure.
export function videoUnavailableCode(category,fallbackMissing){
 return category==="QUOTA"&&fallbackMissing?"AI_VIDEO_PROVIDER_QUOTA":"AI_VIDEO_UNAVAILABLE";
}
export function publicMediaErrorCode(error){
 const safe=new Set([
  "AI_MEDIA_PROVIDER_FAILED","AI_MEDIA_PROVIDER_NOT_COMPLETED",
  "AI_MEDIA_PROVIDER_NO_FILE","AI_MEDIA_URL_INVALID",
  "AI_MEDIA_REDIRECT_UNSAFE","AI_MEDIA_LINK_UNREACHABLE",
  "AI_MEDIA_LINK_NOT_PLAYABLE","AI_MEDIA_LINK_UNVERIFIED",
  "AI_VOICE_UNSAFE_URL","AI_VIDEO_UNSAFE_URL",
 ]);
 const value=String(error?.code||error?.message||"");
 return safe.has(value)?value:null;
}
