/* Pruna P-Video supports one clip per request, 1-20 seconds at 720p/1080p.
   Long films require an explicit editing pipeline, not a silently shortened 5-second clip. */
import {effortOf,videoCostForEffort} from "./ai-models.js";
export const VIDEO_DURATION_CHOICES=Object.freeze([5,10,20]);
export const VIDEO_RATIOS=Object.freeze(["16:9","9:16","1:1","4:3","3:4","3:2","2:3"]);
const explicitSeconds=text=>{
 const value=String(text||"");
 const minutes=value.match(/(?:^|\D)(\d{1,3})(?:[\s-]*)(?:menit|minutes|minute|min)(?!\w)/i);
 if(minutes)return Number(minutes[1])*60;
 const clocks=[...value.matchAll(/\b(\d{1,2}):(\d{2})\b/g)];
 // 9:16 is a portrait aspect ratio, not nine minutes sixteen seconds.
 const clock=clocks.find(hit=>hit[0]!=="9:16"&&hit[0]!=="16:9");
 if(clock)return Number(clock[1])*60+Number(clock[2]);
 const seconds=value.match(/(?:^|\D)(\d{1,3})\s*(?:detik|seconds|secs|second)(?!\w)/i);
 return seconds?Number(seconds[1]):null;
};
export function requestedVideoSettings(input={}){
 const prompt=String(input.prompt||"");
 const askedSeconds=explicitSeconds(prompt);
 if(askedSeconds!==null&&askedSeconds>20)return {ok:false,code:"AI_VIDEO_LONG_REQUEST",error:
  "Pruna P-Video hanya dapat membuat klip 1–20 detik sekali proses. Permintaan "+askedSeconds+
  " detik membutuhkan "+Math.ceil(askedSeconds/20)+
  " klip (maksimal 20 detik per klip). Permintaan lewat antarmuka ARYANZZ memakai penggabungan otomatis bila server FFmpeg aktif. Endpoint satu-klip ini tidak menyatukan video, dan permintaan yang ditolak tidak ditagih."};
 // An explicit length in the prompt overrides the UI default, never silently shorten.
 const duration=Number(askedSeconds??input.duration??5);
 if(!Number.isInteger(duration)||duration<1||duration>20)
  return {ok:false,code:"AI_VIDEO_DURATION_INVALID",error:"Durasi klip harus 1–20 detik."};
 let ratio=String(input.aspectRatio||input.aspect_ratio||"").trim();
 if(!ratio){
  ratio=prompt.match(/(?:format|rasio|ratio|video|portrait|vertikal)[^\n]{0,32}?9\s*:\s*16/i)||/\b9\s*:\s*16\b/.test(prompt)?"9:16":"16:9";
 }
 if(!VIDEO_RATIOS.includes(ratio))return {ok:false,code:"AI_VIDEO_RATIO_INVALID",error:"Rasio video yang tersedia: "+VIDEO_RATIOS.join(", ")+ "."};
 const effort=typeof input.effort==="string"?
  effortOf(input.effort==="basic"?"low":input.effort):input.effort;
 const base=videoCostForEffort(effort);
 if(base===null)return {ok:false,code:"AI_VIDEO_EFFORT_INVALID",error:"Kemampuan video tidak valid."};
 return {ok:true,duration,ratio,credits:Math.ceil(base*duration/5)};
}
