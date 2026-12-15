import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {buildFfmpegArgs,ffmpegProgressPercent,createVideoStitchService,safePublicIp}=require("../integrations/scrapr-bridge/ai-video-stitch.cjs");
const service=createVideoStitchService({trustedProxy:true});
await service.ready;
assert.equal(safePublicIp("8.8.8.8"),true);
assert.equal(safePublicIp("1.1.1.1"),true);
assert.equal(safePublicIp("192.0.1.1"),true,"valid neighboring IPv4 ranges must not be overblocked");
assert.equal(safePublicIp("2606:4700:4700::1111"),true);
for(const address of ["0.0.0.0","10.1.2.3","127.0.0.1","100.64.0.1","169.254.1.1","172.16.0.1","192.0.0.1","192.0.2.1","192.168.1.1","198.18.0.1","198.51.100.1","203.0.113.1","240.0.0.1","::","::1","::ffff:127.0.0.1","fc00::1","fe80::1","ff02::1","2001:db8::1","2001:20::1","2002:c000:0201::1"])
 assert.equal(safePublicIp(address),false,"Reserved or private IP must be rejected: "+address);
assert.deepEqual(service.capacity(),{activeJobs:0,queuedJobs:0,maxConcurrentJobs:1,maxQueuedJobs:2,queueAvailable:true});
const files=["/tmp/clip-0.mp4","/tmp/clip-1.mp4"];
const clips=[
 {duration:15,expectedDuration:15,hasAudio:true},
 {duration:14.8,expectedDuration:15,hasAudio:false}
];
const args=buildFfmpegArgs(files,"/tmp/final.mp4","4:3",{expectedSeconds:30},clips);
const at=args.indexOf("-filter_complex");
assert.ok(at>=0);
const filter=args[at+1];
assert.ok(filter.includes("scale=1024:768"),"4:3 must render at a matching 4:3 frame");
assert.ok(filter.includes("settb=AVTB")&&filter.includes("format=yuv420p"),"mixed source timebases and pixel formats must be normalized before concat");
assert.ok(filter.includes("[0:a:0]"),"the first clip's original audio must be retained");
assert.ok(filter.includes("[2:a:0]"),"a silent fallback audio stream must be supplied for a silent clip");
assert.ok(args.includes("anullsrc=channel_layout=stereo:sample_rate=48000"),"a silent fallback audio input must be supplied outside the filter graph");
assert.ok(filter.includes("concat=n=2:v=1:a=1[outv][outa]"),"video and audio segments must be concatenated together");
assert.ok(filter.includes("tpad=stop_mode=clone:stop_duration=0.1999999999999993")||filter.includes("tpad=stop_mode=clone:stop_duration=0.2"),
 "a short final frame is padded to the requested segment duration");
assert.ok(args.includes("[outv]")&&args.includes("[outa]"));
assert.ok(args.includes("-c:a")&&args[args.indexOf("-c:a")+1]==="aac");
assert.ok(args.includes("-c:v")&&args[args.indexOf("-c:v")+1]==="libx264");
assert.ok(args.includes("-crf")&&args[args.indexOf("-crf")+1]==="23","the final MP4 uses a higher-quality H.264 encode");
assert.ok(args.includes("-b:a")&&args[args.indexOf("-b:a")+1]==="192k","the final MP4 preserves audio at 192 kbps AAC");
assert.ok(args.lastIndexOf("-t")>=0&&args[args.lastIndexOf("-t")+1]==="30","the output is capped at the requested total duration");
assert.ok(!args.includes("-an"),"the final MP4 must not discard audio");

const ratios={
 "16:9":"scale=1280:720",
 "9:16":"scale=720:1280",
 "1:1":"scale=1024:1024",
 "4:3":"scale=1024:768",
 "3:4":"scale=768:1024",
 "3:2":"scale=1200:800",
 "2:3":"scale=800:1200"
};
for(const [ratio,expected] of Object.entries(ratios)){
 const generated=buildFfmpegArgs(files,"/tmp/final.mp4",ratio,{expectedSeconds:30},clips);
 assert.ok(generated[generated.indexOf("-filter_complex")+1].includes(expected),ratio+" dimensions must match the requested ratio");
}
const allAudio=buildFfmpegArgs(files,"/tmp/final.mp4","16:9",{expectedSeconds:30},[
 {duration:15,expectedDuration:15,hasAudio:true},
 {duration:15,expectedDuration:15,hasAudio:true}
]);
assert.ok(!allAudio.includes("anullsrc"),"silent tracks are only added when a clip has no audio");
assert.equal(ffmpegProgressPercent("frame=120\nout_time_ms=10000000\nout_time=00:00:10.000000\n",20),50,
 "FFmpeg progress must convert its microsecond timestamp into a percentage");
assert.equal(ffmpegProgressPercent("out_time_ms=25000000\n",20),98,
 "FFmpeg progress must stay below 100 until the MP4 is validated");
assert.equal(ffmpegProgressPercent("frame=120\nprogress=continue\n",20),null,
 "missing timestamps must not invent progress");
assert.equal(ffmpegProgressPercent("out_time_ms=15000000\n",20),75,
 "progress must parse the most recent timestamp in a buffered stream");

assert.ok(args.includes("-progress")&&args.includes("pipe:2"),"FFmpeg progress is emitted for real-time polling");
const hd=buildFfmpegArgs(files,"/tmp/hd.mp4","16:9",{expectedSeconds:30},[
 {duration:15,expectedDuration:15,hasAudio:true,width:1920,height:1080},
 {duration:15,expectedDuration:15,hasAudio:true,width:1920,height:1080}
]);
assert.ok(hd[hd.indexOf("-filter_complex")+1].includes("scale=1920:1080"),
 "1080p source clips must not be silently downscaled to 720p");
console.log("PASS FFmpeg MP4 plan: preserves original audio, inserts silence only when missing, supports all seven ratios, pads short final frames and caps exact output duration.");
await service.dispose();
