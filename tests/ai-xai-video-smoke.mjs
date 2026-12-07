import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {configuredXaiVideo,createXaiVideo} from "../src/aryanzz-external-video.js";

const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",XAI_VIDEO_ENABLED:"true",
 XAI_API_KEY:"test-xai-video-key",XAI_VIDEO_MODEL:"grok-imagine-video-1.5"};
assert.equal(configuredXaiVideo(env),true);
assert.equal(configuredXaiVideo({...env,XAI_VIDEO_ENABLED:"false"}),false);
const calls=[];
const generated=await createXaiVideo(env,"A cinematic ocean sunrise",{
 duration:10,aspectRatio:"9:16",resolution:"1080p",maxWaitMs:10000,pollIntervalMs:1000,wait:async()=>{},
 fetcher:async(url,options)=>{
  calls.push({url:String(url),options});
  if(options.method==="POST")return Response.json({request_id:"video-request-123456"});
  return Response.json({status:"done",model:"grok-imagine-video-1.5",
   video:{url:"https://vidgen.x.ai/aryanzz-test.mp4",duration:10,respect_moderation:true},progress:100});
 }
});
assert.equal(calls.length,2,"The adapter must submit once and poll the same request ID.");
assert.equal(calls[0].url,"https://api.x.ai/v1/videos/generations");
assert.equal(calls[0].options.headers.authorization,"Bearer test-xai-video-key");
const payload=JSON.parse(calls[0].options.body);
assert.equal(payload.model,"grok-imagine-video-1.5");
assert.equal(payload.duration,10);
assert.equal(payload.aspect_ratio,"9:16");
assert.equal(payload.resolution,"1080p");
assert.equal(calls[1].url,"https://api.x.ai/v1/videos/video-request-123456");
assert.equal(generated.url,"https://vidgen.x.ai/aryanzz-test.mp4");
assert.equal(generated.duration,10);
assert.equal(generated.moderationApproved,true);
await assert.rejects(createXaiVideo({...env,XAI_VIDEO_ENABLED:"false"},"A cat"),
 error=>error.category==="AUTH");
await assert.rejects(createXaiVideo(env,"A long clip",{duration:20}),
 error=>error.message==="XAI_VIDEO_DURATION_UNSUPPORTED");
await assert.rejects(createXaiVideo(env,"Bad ratio",{duration:5,aspectRatio:"5:5"}),
 error=>error.message==="XAI_VIDEO_RATIO_UNSUPPORTED");
await assert.rejects(createXaiVideo(env,"Moderated clip",{duration:5,fetcher:async(url,options)=>
 options.method==="POST"?Response.json({request_id:"video-request-123456"}):
 Response.json({status:"done",video:{url:"https://vidgen.x.ai/blocked.mp4",duration:5,respect_moderation:false}})
}),error=>error.message==="XAI_VIDEO_MODERATION_REJECTED");
await assert.rejects(createXaiVideo(env,"Failed clip",{duration:5,fetcher:async(url,options)=>
 options.method==="POST"?Response.json({request_id:"video-request-123456"}):
 Response.json({status:"failed",error:{code:"service_unavailable",message:"busy"}})
}),error=>error.category==="CAPACITY");

const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const server=read("src/ai-studio.js"),client=read("public/ai-studio.js");
assert.ok(server.includes("isGatewayOwner(user)&&configuredXaiVideo(env)&&duration<=15"),
 "Grok video must be Owner-only and limited to the documented clip length.");
assert.ok(server.includes("await verifyGeneratedMediaReady(video.href,\"video\")"),
 "Generated MP4 must be verified before it is saved or returned.");
assert.ok(server.includes("const shiroAnimationPrompt=")&&server.includes('callExternalChat(env,"anthropic"')&&
 server.includes("env.ANTHROPIC_API_KEY"),
 "Shiro animation prompts must use Claude when the Anthropic Worker secret is configured.");
assert.ok(server.includes("promptDirector,renderer:useXaiVideo?"),
 "The response must identify the prompt director separately from the video renderer.");
assert.ok(client.includes('videoProvider:"cloudflare"'),
 "Long stitched sequences must stay on one renderer.");
assert.ok(client.includes("Penyusun prompt:")&&client.includes("Perender:"),
 "The user must be able to see whether Claude or the fallback prompt director was used.");
console.log("PASS Shiro animation Claude prompt-director fallback plus Grok/Pruna video rendering, moderation, MP4 verification and renderer isolation.");
