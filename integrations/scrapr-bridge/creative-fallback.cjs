"use strict";
/* Local, explicitly labelled creative fallback. Never impersonate a premium
   generative video/music model. Bounded, original, ephemeral FFmpeg outputs. */
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process");
const {randomUUID,createHash}=require("node:crypto");
const ROOT=path.join(os.tmpdir(),"aryanzz-original-fallback");
const TTL=10*60*1000,MAX_BYTES=28*1024*1024;
const MAX_VIDEO_SECONDS=120;
const UUID=/^[a-f0-9-]{36}$/;
const success=(res,code,data)=>{res.writeHead(code,{"content-type":"application/json; charset=utf-8",
  "cache-control":"no-store","x-content-type-options":"nosniff"});res.end(JSON.stringify(data));return true;};
function command(program,args,ms=60000){
 return new Promise((resolve,reject)=>{
  const child=spawn(program,args,{stdio:["ignore","ignore","pipe"]});
  let stderr="",done=false;
  const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve();};
  const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Error("Pemrosesan media cadangan melebihi batas waktu."));},ms);
  child.stderr.on("data",part=>{stderr=(stderr+part.toString()).slice(-800);});
  child.on("error",()=>finish(Error(program+" tidak tersedia di server.")));
  child.on("close",code=>finish(code===0?null:Error("Generator media cadangan gagal: "+stderr.slice(-180))));
 });
}
function makeMusicWav(output,prompt,duration=20){
 const rate=22050,count=duration*rate,pcm=Buffer.allocUnsafe(44+count*2);
 pcm.write("RIFF",0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write("WAVEfmt ",8);
 pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);
 pcm.writeUInt32LE(rate,24);pcm.writeUInt32LE(rate*2,28);pcm.writeUInt16LE(2,32);
 pcm.writeUInt16LE(16,34);pcm.write("data",36);pcm.writeUInt32LE(count*2,40);
 const words=String(prompt||"");
 const seed=createHash("sha256").update(words).digest().readUInt16BE(0);
 const bpm=/(?:cepat|enerjik|upbeat|edm|dance|semangat)/i.test(words)?132:
  /(?:tenang|sedih|santai|slow|relax|ambient|romantis)/i.test(words)?84:108;
 const beat=60/bpm,roots=[220,164.81,196,146.83],offset=seed%7;
 const ambient=/ambient|tenang|santai|cinematic|relax/i.test(words);
 for(let i=0;i<count;i++){
  const t=i/rate,b=t/beat,step=Math.floor(b),bar=Math.floor(b/4)%4;
  const root=roots[bar]*Math.pow(2,offset/12);
  const chord=Math.sin(2*Math.PI*root*t)*.17+
   Math.sin(2*Math.PI*root*1.25*t)*.13+
   Math.sin(2*Math.PI*root*1.5*t)*.13;
  const sub=Math.sin(2*Math.PI*(root/2)*t)*.13;
  const arps=[1,1.25,1.5,2,1.5,1.25,2,1.5];
  const note=root*arps[step%arps.length];
  const within=(b-Math.floor(b))*beat;
  const lead=Math.sin(2*Math.PI*note*t)*Math.exp(-within*4)*.3;
  const kick=Math.sin(2*Math.PI*(58+32*Math.exp(-within*30))*within)*Math.exp(-within*15)*.27;
  const shaker=Math.sin(i*83.11)*Math.exp(-within*25)*.025;
  const fade=Math.min(1,t/.45,(duration-t)/1.15);
  const sample=Math.max(-1,Math.min(1,(ambient?chord*.85+sub*.52+lead*.5+kick*.08+shaker*.05:chord+sub+lead+kick+shaker)*Math.max(0,fade)));
  pcm.writeInt16LE(Math.round(sample*24500),44+i*2);
 }
 fs.writeFileSync(output,pcm,{mode:0o600});
}
// Original, deterministic scene art. No stock footage, text cards, or paid inference.
function landscapePlan(prompt){
 const p=String(prompt||"").toLowerCase();
 const nature=/pemandangan|alam\b|gunung|pegunungan|pantai|laut|hutan|danau|sawah|bukit|air terjun|sungai|salju|gurun|landscape|scenery|nature|mountain|beach|ocean|forest|lake|river|desert|sunset|sunrise/.test(p);
 if(!nature)return null;
 const theme=/pantai|laut|beach|ocean/.test(p)?"coast":/gurun|desert/.test(p)?"desert":/hutan|forest/.test(p)?"forest":/sawah|rice field/.test(p)?"fields":/salju|snow/.test(p)?"snow":"mountain";
 const dusk=/senja|sunset|sore|golden.hour/.test(p);
 const night=/malam|night|moon/.test(p);
 return {theme,night,dusk,seed:createHash("sha256").update(p).digest().readUInt32BE(0),title:({coast:"Pesisir",desert:"Gurun",forest:"Hutan",fields:"Sawah",snow:"Pegunungan bersalju",mountain:"Pegunungan dan danau"})[theme]};
}
// A bounded procedural 3D studio scene, not unrestricted text-to-video.
function visualPlan(prompt){
 const nature=landscapePlan(prompt);if(nature)return nature;
 const p=String(prompt||"").toLowerCase().trim();
 if(!/\b(?:cinematic|sinematik|3d|abstrak|abstract|sculpture|patung|tekstur|texture|geometris|geometric)\b/.test(p))return null;
 // Do not silently substitute a generic object for explicit subject matter.
 if(/\b(?:orang|manusia|kucing|anjing|mobil|motor|gedung|rumah|robot|hewan|karakter|person|woman|man|cat|dog|car|building|character|animal)\b/.test(p))return null;
 return {theme:"studio3d",seed:createHash("sha256").update(p).digest().readUInt32BE(0),title:"Studi bentuk 3D abstrak dengan material dan pencahayaan studio"};
}
function paintStudio(output,plan,shot,w=768,h=432){
 const rgb=Buffer.alloc(w*h*3);
 // Orthographic sphere geometry: per-pixel surface normals, textured
 // material, diffuse/specular lighting, floor and soft contact shadow.
 const hue=plan.seed%3,colors=[[166,106,57],[54,135,155],[145,91,166]],base=colors[hue];
 const cx=w*(.48+shot*.035),cy=h*.43,r=h*(.245+shot*.012);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const nx=(x-cx)/r,ny=(cy-y)/r,d=nx*nx+ny*ny;
  const floor=y>h*.65;
  const grain=Math.sin(x*17.13+y*31.17+plan.seed)*1.8;
  const glow=Math.max(0,1-Math.hypot((x-w*.46)/w,(y-h*.3)/h)*1.5);
  let c=[13+24*glow,22+29*glow,34+39*glow];
  if(floor){const t=(y-h*.65)/(h*.35);const tile=Math.sin(x*.055/(t+.3))*Math.sin(y*.13);const shadow=Math.exp(-(((x-cx)/(r*1.2))**2)-((y-h*.71)/(h*.055))**2);c=[42,48,57].map(v=>v*(.65+.25*t+.08*tile-.42*shadow));}
  if(d<=1){
   const nz=Math.sqrt(1-d),angle=Math.atan2(nx,nz)+shot*.65;
   const vein=Math.sin(angle*18+Math.sin(ny*13)*2.5)+.35*Math.sin(angle*52+ny*31);
   const lambert=Math.max(0,nx*(-.42)+ny*.66+nz*.61);
   const rim=Math.pow(1-nz,3)*Math.max(0,nx+.3);
   const spec=Math.pow(Math.max(0,nx*(-.24)+ny*.42+nz*.875),35);
   c=base.map((v,k)=>v*(.24+.72*lambert+.075*vein)+spec*112+rim*[70,100,160][k]);
  }
  const i=(y*w+x)*3;for(let k=0;k<3;k++)rgb[i+k]=Math.round(Math.max(0,Math.min(255,c[k]+grain)));
 }
 fs.writeFileSync(output,Buffer.concat([Buffer.from("P6\n"+w+" "+h+"\n255\n"),rgb]),{mode:0o600});
}
function paintLandscape(output,plan,shot,w=768,h=432){
 const rgb=Buffer.alloc(w*h*3),rnd=(n)=>{let x=(n+plan.seed+shot*7919)>>>0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967295;};
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*Math.max(0,Math.min(1,t)));
 const sky=plan.night?[[12,24,59],[83,109,141]]:plan.dusk||shot===2?[[46,85,130],[247,164,110]]:[[57,125,169],[226,220,177]];
 const horizon=.58*h,water=plan.theme==="coast"||plan.theme==="mountain"||plan.theme==="snow";
 const put=(x,y,c)=>{if(x<0||x>=w||y<0||y>=h)return;let i=(Math.floor(y)*w+Math.floor(x))*3;for(let k=0;k<3;k++)rgb[i+k]=Math.max(0,Math.min(255,Math.round(c[k])));};
 const disk=(cx,cy,r,c)=>{for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++)if((x-cx)**2+(y-cy)**2<=r*r)put(x,y,c);};
 const sx=w*(.24+shot*.22),sy=h*(.22+shot*.05),sr=h*.052;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let c=mix(sky[0],sky[1],y/horizon);
  const glow=Math.max(0,1-Math.hypot(x-sx,y-sy)/(h*.4))*.45;
  c=mix(c,plan.night?[174,202,231]:[255,210,130],glow);
  const cloud=Math.sin(x*.017+shot)*.5+Math.sin(x*.043+y*.026)*.25+Math.cos(y*.09+x*.008)*.25;
  if(y<horizon*.66&&cloud>.55)c=mix(c,[245,228,203],(cloud-.55)*.55);
  if(y>=horizon){
   const t=(y-horizon)/(h-horizon);
   const base=water?mix([79,132,143],[22,69,82],t):plan.theme==="desert"?mix([189,136,79],[99,63,50],t):mix([92,131,75],[26,70,49],t);
   const ripple=water?(Math.sin(y*.65+Math.sin(x*.031)*2)+Math.sin(y*.27+x*.035))*.065:Math.sin(x*.018+y*.07)*.06;
   c=base.map(v=>v*(1+ripple));
   if(water&&Math.abs(x-sx)<w*(.04+t*.12))c=mix(c,[240,184,122],.13*Math.max(0,Math.sin(y*1.2+x*.03)));
  }
  const grain=(rnd(y*w+x)-.5)*3;put(x,y,c.map(v=>v+grain));
 }
 disk(sx,sy,sr,plan.night?[221,231,230]:[255,225,166]);
 if(plan.night)for(let i=0;i<75;i++)disk(Math.floor(rnd(i*13)*w),Math.floor(rnd(i*13+1)*h*.28),rnd(i*13+2)>.9?1.5:.65,[191,213,231]);
 const colors=plan.theme==="desert"?[[170,123,98],[147,94,66],[113,72,54]]:[[111,143,151],[65,104,113],[34,76,83]];
 for(let layer=0;layer<3;layer++){
  const base=horizon+layer*h*.033,amp=h*(.19-layer*.025),off=shot*.7+layer*1.8;
  for(let x=0;x<w;x++){
   const f=x/w;let ridge=base-amp*(.55+.31*Math.sin(f*16+off)+.16*Math.cos(f*33+off)+.09*Math.sin(f*71+off));
   if(plan.theme==="coast")ridge=base-h*.075*(.6+.4*Math.sin(f*8+off));
   if(plan.theme==="desert")ridge=base-amp*(.5+.4*Math.sin(f*8+off));
   for(let y=Math.max(0,Math.floor(ridge));y<=Math.floor(base);y++){
    let c=mix(colors[layer],colors[layer].map(v=>v*.69),(y-ridge)/(base-ridge+1));
    if(plan.night)c=c.map(v=>v*.63);
    if(plan.theme==="snow"&&layer<2&&y-ridge<h*.035)c=mix(c,[229,235,236],.86);
    put(x,y,c);
   }
  }
 }
 if(plan.theme==="fields")for(let y=Math.floor(horizon+h*.08);y<h;y++)for(let x=0;x<w;x++){let wave=Math.sin((y-horizon)*.13+Math.sin(x*.009)*4);if(wave>.68)put(x,y,[135,155,78]);}
 if(plan.theme!=="desert"&&plan.theme!=="coast"){
  const count=plan.theme==="forest"?48:22;
  for(let i=0;i<count;i++){
   const side=i%2,xx=(side? .72+.28*rnd(i*9):.28*rnd(i*9))*w,yy=h*(.74+.27*rnd(i*9+1));
   const ht=h*(.05+.17*rnd(i*9+2)),ww=ht*.36;
   const c=plan.night?[13,32,40]:[19,53+Math.floor(rnd(i*9+3)*19),45];
   for(let y=Math.floor(yy-ht);y<yy;y++){let t=(y-(yy-ht))/ht;let width=ww*t*(.7+.3*Math.sin(t*24)**2);for(let x=Math.floor(xx-width);x<=xx+width;x++)put(x,y,c);}
   for(let y=Math.floor(yy-ht*.26);y<yy+4;y++)for(let x=Math.floor(xx-2);x<=xx+2;x++)put(x,y,[43,44,35]);
  }
 }
 fs.writeFileSync(output,Buffer.concat([Buffer.from("P6\n"+w+" "+h+"\n255\n"),rgb]),{mode:0o600});
}
const label=kind=>kind==="voice"?"Voice-over sintesis cadangan MP3":
 kind==="music"?"Instrumental original sintetis MP3":"Video ilustrasi lokal MP4 dengan musik original sintetis";
function createCreativeFallbackService(){
 const jobs=new Map(),buckets=new Map();let active=0;
 const timer=setInterval(()=>{
  const now=Date.now();
  for(const [id,j] of jobs)if(j.createdAt+TTL<now&&j.status!=="processing"){
   try{fs.rmSync(j.dir,{recursive:true,force:true});}catch{}
   jobs.delete(id);
  }
  for(const [ip,b] of buckets)if(b.start+60000<now)buckets.delete(ip);
 },60000);timer.unref?.();
 const data=job=>({ok:true,id:job.id,kind:job.kind,label:label(job.kind),status:job.status,
  fileReady:job.status==="ready",error:job.status==="failed"?job.error:null,
  bytes:job.status==="ready"?job.bytes:0,duration:job.duration||null});
 async function produce(job){
  active++;job.status="processing";
  try{
   fs.mkdirSync(ROOT,{recursive:true,mode:0o700});
   job.dir=fs.mkdtempSync(path.join(ROOT,"job-"));
   const wav=path.join(job.dir,"sound.wav"),mp3=path.join(job.dir,"sound.mp3");
   if(job.kind==="voice"){
    const textPath=path.join(job.dir,"text.txt");
    fs.writeFileSync(textPath,job.text,{encoding:"utf8",mode:0o600});
    await command("espeak-ng",["-v",job.lang,"-s","150","-f",textPath,"-w",wav],15000);
   }else{
    makeMusicWav(wav,job.kind==="video"?"ambient tenang cinematic "+job.prompt:job.prompt,job.kind==="video"?job.duration:20);
   }
   await command("ffmpeg",["-hide_banner","-loglevel","error","-nostdin",
    "-y","-i",wav,"-codec:a","libmp3lame","-b:a","128k",mp3],25000);
   if(job.kind==="video"){
    const plan=visualPlan(job.prompt);if(!plan)throw Error("Adegan tidak didukung mesin lokal. Pilih pemandangan alam atau studi bentuk 3D abstrak.");
    const args=["-hide_banner","-loglevel","error","-nostdin","-y"];
    const count=Math.max(1,Math.min(12,Math.ceil(job.duration/4)));
    const totalFrames=job.duration*24;
    const sceneFrames=Array.from({length:count},(_,i)=>Math.floor(totalFrames*(i+1)/count)-Math.floor(totalFrames*i/count));
    for(let i=0;i<count;i++){const frame=path.join(job.dir,"scene-"+i+".ppm");(plan.theme==="studio3d"?paintStudio:paintLandscape)(frame,plan,count===1?0:i*2/(count-1));args.push("-i",frame);}
    const output=path.join(job.dir,"result.mp4"),size=job.ratio==="9:16"?"480x854":job.ratio==="1:1"?"540x540":"854x480";
    const crop=job.ratio==="9:16"?"crop=ih*9/16:ih,":job.ratio==="1:1"?"crop=ih:ih,":"";
    const filters=sceneFrames.map((frames,i)=>{
     const seconds=frames/24,fade=Math.min(.35,seconds/4);
     return "["+i+":v]scale=1280:-1,"+crop+"zoompan=z='1.0+0.15*on/"+Math.max(1,frames-1)+"':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d="+frames+":s="+size+":fps=24,setsar=1,fade=t=in:st=0:d="+fade+",fade=t=out:st="+(seconds-fade)+":d="+fade+"[v"+i+"]";
    }).join(";")+";"+sceneFrames.map((_,i)=>"[v"+i+"]").join("")+"concat=n="+count+":v=1:a=0[v]";
    await command("ffmpeg",[...args,"-i",mp3,"-filter_complex_threads","1","-filter_complex",filters,"-map","[v]","-map",count+":a:0","-c:v","libx264","-threads","2","-preset","veryfast","-crf","24","-maxrate","1250k","-bufsize","2500k","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-t",String(job.duration),"-movflags","+faststart",output],Math.max(100000,job.duration*1800));
    job.file=output;job.mime="video/mp4";
   }else{job.file=mp3;job.mime="audio/mpeg";job.duration=job.kind==="music"?20:null;}
   const stat=fs.statSync(job.file);
   if(!stat.isFile()||stat.size<1000||stat.size>MAX_BYTES)throw Error("File hasil tidak valid.");
   job.bytes=stat.size;job.status="ready";
  }catch(error){
   job.status="failed";job.error=String(error?.message||error).slice(0,220);
   try{if(job.dir)fs.rmSync(job.dir,{recursive:true,force:true});}catch{}
  }finally{active--;}
 }
 async function handle(req,res,url){
  if(url.pathname==="/creative/health"&&req.method==="GET")
   return success(res,200,{ok:true,engine:"ffmpeg/espeak-ng",realFiles:true,premiumVideoAI:false,
    modes:["voice","music","video"],landscapeAnimation:true,studio3dAnimation:true,videoDurationRange:{min:1,max:MAX_VIDEO_SECONDS},activeJobs:active});
  if(url.pathname==="/creative/jobs"&&req.method==="POST"){
   const ip=String(req.socket?.remoteAddress||"unknown");
   const bucket=buckets.get(ip)||{start:Date.now(),uses:0};
   if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.uses=0;}
   bucket.uses++;buckets.set(ip,bucket);
   if(bucket.uses>3||active>=2)return success(res,429,{ok:false,code:"CREATIVE_BUSY",
    error:"Generator cadangan sedang sibuk. Coba lagi setelah jeda."});
   let body="",size=0;
   try{for await(const block of req){size+=block.length;if(size>2200)throw Error("Payload too large");body+=block.toString("utf8");}}
   catch{return success(res,413,{ok:false,error:"Permintaan terlalu besar."});}
   let input;try{input=JSON.parse(body);}catch{return success(res,400,{ok:false,error:"JSON invalid."});}
   const kind=String(input?.kind||""),prompt=String(input?.prompt||"").trim(),
    text=String(input?.text||"").trim(),lang=String(input?.language||"id");
   if(!["voice","music","video"].includes(kind)||prompt.length>950||text.length>1200||
      !(prompt||text)||!/^(?:id|en)$/.test(lang))
    return success(res,400,{ok:false,code:"CREATIVE_INVALID",error:"Jenis, bahasa, atau teks tidak didukung."});
   const duration=input?.duration===undefined?12:Number(input.duration);
   if(kind==="video"&&(!Number.isInteger(duration)||duration<1||duration>MAX_VIDEO_SECONDS))return success(res,422,{ok:false,code:"CREATIVE_DURATION_INVALID",error:"Durasi video lokal harus 1–120 detik."});
   if(kind==="video"&&!visualPlan(prompt))return success(res,422,{ok:false,code:"CREATIVE_VIDEO_UNSUPPORTED",error:"Mode lokal mendukung pemandangan dan studi bentuk 3D abstrak; belum mendukung semua objek atau adegan."});
   const job={id:randomUUID(),kind,prompt,text:text||prompt,lang,duration:kind==="video"?duration:null,ratio:["9:16","16:9","1:1"].includes(input.ratio)?input.ratio:"16:9",createdAt:Date.now(),
    status:"queued",error:null,file:null,dir:null,bytes:0};
   jobs.set(job.id,job);
   if(jobs.size>80){
    for(const [key,value] of jobs){if(value.status!=="processing"&&key!==job.id){jobs.delete(key);break;}}
   }
   void Promise.resolve().then(()=>produce(job));
   return success(res,202,data(job));
  }
  const match=url.pathname.match(/^\/creative\/jobs\/([a-f0-9-]{36})(?:\/file)?$/);
  if(!match)return false;
  const job=jobs.get(match[1]);
  if(!UUID.test(match[1])||!job||job.createdAt+TTL<Date.now())
   return success(res,404,{ok:false,code:"CREATIVE_EXPIRED",error:"File kadaluwarsa atau tidak ditemukan."});
  if(req.method!=="GET")return success(res,405,{ok:false,error:"Method not allowed."});
  if(!url.pathname.endsWith("/file"))return success(res,200,data(job));
  if(job.status!=="ready"||!job.file)return success(res,409,{ok:false,error:"File sedang diproses."});
  const size=fs.statSync(job.file).size;
  const raw=String(req.headers.range||"");let begin=0,end=size-1,status=200;
  if(raw){
   const m=/^bytes=(\d+)-(\d*)$/.exec(raw);
   if(!m)return success(res,416,{ok:false,error:"Invalid range."});
   begin=Number(m[1]);end=m[2]?Number(m[2]):end;
   if(begin<0||begin>=size||end<begin||end>=size)return success(res,416,{ok:false,error:"Range out of bounds."});
   status=206;
  }
  const ext=job.kind==="video"?"mp4":"mp3";
  const headers={"content-type":job.mime,"content-length":String(end-begin+1),
   "content-disposition":'attachment; filename="aryanzz-cadangan-'+job.kind+'.'+ext+'"',
   "cache-control":"private, no-store","x-content-type-options":"nosniff","accept-ranges":"bytes"};
  if(status===206)headers["content-range"]="bytes "+begin+"-"+end+"/"+size;
  res.writeHead(status,headers);
  fs.createReadStream(job.file,{start:begin,end}).on("error",()=>res.destroy()).pipe(res);
  return true;
 }
 return {handle,close:()=>clearInterval(timer)};
}
module.exports={createCreativeFallbackService,makeMusicWav,landscapePlan,paintLandscape,visualPlan,paintStudio};
