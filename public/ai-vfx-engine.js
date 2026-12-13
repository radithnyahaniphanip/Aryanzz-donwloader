/* Local procedural VFX clip generator. Browser canvas + MediaRecorder; no remote provider. */
(function(root){
 "use strict";
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number(n)||0));
 const rand=(a,b)=>a+Math.random()*(b-a);
 const parseDuration=text=>{const m=String(text||"").match(/\b(\d{1,2})\s*(?:detik|seconds?|secs?)\b/i);return m?clamp(Number(m[1]),1,10):4;};
 const ratioOf=text=>/\b9\s*:\s*16\b/.test(text)?"9:16":/\b16\s*:\s*9\b/.test(text)?"16:9":/\b1\s*:\s*1\b/.test(text)?"1:1":"9:16";
 const PRESETS=[
  {id:"hologram",label:"Hologram",match:/\b(hologram|holografik|scan\s*line|sci[\s-]?fi\s*ui)\b/i},
  {id:"lightning",label:"Lightning",match:/\b(lightning|petir|kilat|electric|listrik)\b/i},
  {id:"glitch",label:"Glitch",match:/\b(glitch|distorsi|digital\s*corrupt|error\s*visual)\b/i},
  {id:"sparks",label:"Sparks",match:/\b(sparks?|percikan|percikan\s*api|partikel\s*api)\b/i},
  {id:"smoke",label:"Smoke",match:/\b(smoke|asap|kabut|mist)\b/i},
  {id:"magic",label:"Magic",match:/\b(magic|sihir|magis|rune|lingkaran\s*ajaib)\b/i},
  {id:"neon",label:"Neon",match:/\b(neon|glow|cahaya\s*neon|energi)\b/i},
  {id:"particles",label:"Particles",match:/\b(particles?|partikel|bintang|debu\s*cahaya)\b/i}
 ];
 function choose(text){const found=PRESETS.filter(p=>p.match.test(text));return (found.length?found:[PRESETS[0]]).slice(0,3);}
 function seededParticles(count,w,h,kind){
  return Array.from({length:count},()=>({x:rand(0,w),y:rand(0,h),r:rand(1,kind==="sparks"?5:2.5),speed:rand(.25,1.2),phase:rand(0,Math.PI*2),life:rand(.4,1)}));
 }
 function background(ctx,w,h,t,kind){
  const g=ctx.createLinearGradient(0,0,w,h);
  if(kind==="sparks"||kind==="lightning"){g.addColorStop(0,"#070b17");g.addColorStop(1,"#1a1020");}
  else if(kind==="smoke"){g.addColorStop(0,"#10121a");g.addColorStop(1,"#252a33");}
  else{g.addColorStop(0,"#020713");g.addColorStop(1,"#081c38");}
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.5,h*.48,4,w*.5,h*.48,Math.max(w,h)*.65);
  glow.addColorStop(0,kind==="sparks"?"rgba(255,120,38,.16)":"rgba(30,180,255,.13)");
  glow.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 }
 function hologram(ctx,w,h,t,particles){
  ctx.save();ctx.globalCompositeOperation="screen";
  const gap=Math.max(28,Math.round(w/18)),shift=(t*42)%gap;
  ctx.strokeStyle="rgba(45,210,255,.22)";ctx.lineWidth=1;
  for(let x=-gap;x<w+gap;x+=gap){ctx.beginPath();ctx.moveTo(x+shift,0);ctx.lineTo(x+shift,h);ctx.stroke();}
  for(let y=-gap;y<h+gap;y+=gap){ctx.beginPath();ctx.moveTo(0,y+shift);ctx.lineTo(w,y+shift);ctx.stroke();}
  const band=(t*180)%(h+200)-100,grad=ctx.createLinearGradient(0,band-90,0,band+90);
  grad.addColorStop(0,"rgba(0,210,255,0)");grad.addColorStop(.5,"rgba(20,220,255,.22)");grad.addColorStop(1,"rgba(0,210,255,0)");
  ctx.fillStyle=grad;ctx.fillRect(0,band-90,w,180);
  ctx.fillStyle="rgba(100,245,255,.9)";
  for(const p of particles){const y=(p.y-t*90*p.speed+h*2)%(h+20);ctx.globalAlpha=.25+.6*(.5+.5*Math.sin(t*3+p.phase));ctx.beginPath();ctx.arc(p.x,y,p.r,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=.45;for(let y=0;y<h;y+=5)ctx.fillRect(0,y,w,1);
  ctx.restore();
 }
 function lightning(ctx,w,h,t,particles){
  ctx.save();ctx.globalCompositeOperation="screen";
  const flash=Math.pow(Math.max(0,Math.sin(t*7.1+Math.sin(t*2.4)*2)),18);
  if(flash>.05){ctx.fillStyle="rgba(130,210,255,"+(.08+flash*.16)+")";ctx.fillRect(0,0,w,h);}
  function bolt(x1,y1,x2,y2,depth,spread){
   if(depth<=0){ctx.lineTo(x2,y2);return;}
   const mx=(x1+x2)/2+rand(-spread,spread),my=(y1+y2)/2+rand(-spread,spread);
   bolt(x1,y1,mx,my,depth-1,spread*.58);bolt(mx,my,x2,y2,depth-1,spread*.58);
  }
  if(flash>.02||Math.sin(t*3.7)>0.94){
   for(let i=0;i<3;i++){
    const x=rand(w*.18,w*.82);ctx.beginPath();ctx.moveTo(x,0);bolt(x,0,x+rand(-w*.15,w*.15),h*.78,7,w*.075);
    ctx.strokeStyle=i===0?"rgba(220,245,255,.95)":"rgba(45,160,255,.7)";ctx.lineWidth=i===0?4:10;ctx.shadowColor="#62cfff";ctx.shadowBlur=28;ctx.stroke();
   }
  }
  ctx.restore();
 }
 function glitch(ctx,w,h,t,particles){
  ctx.save();const pulse=Math.sin(t*11),bars=12;
  for(let i=0;i<bars;i++){const y=(i/bars)*h+Math.sin(t*9+i)*12,hh=rand(2,18),x=rand(-w*.12,w*.12);ctx.fillStyle=i%2?"rgba(255,30,120,.35)":"rgba(0,220,255,.38)";ctx.fillRect(x,y,w+Math.abs(x),hh);}
  if(Math.abs(pulse)>.35){ctx.globalCompositeOperation="screen";ctx.fillStyle="rgba(255,0,100,.15)";ctx.fillRect(pulse*12,0,w,h);ctx.fillStyle="rgba(0,220,255,.12)";ctx.fillRect(-pulse*14,0,w,h);}
  ctx.globalAlpha=.4;ctx.fillStyle="#d9faff";for(let y=0;y<h;y+=4)ctx.fillRect(0,y,w,1);
  ctx.restore();
 }
 function sparks(ctx,w,h,t,particles){
  ctx.save();ctx.globalCompositeOperation="lighter";
  for(const p of particles){const y=(p.y-t*(110+180*p.speed)+h*2)%(h+20),x=p.x+Math.sin(t*2+p.phase)*16,alpha=.25+.65*Math.abs(Math.sin(t*3+p.phase));
   ctx.strokeStyle="rgba(255,150,65,"+alpha+")";ctx.lineWidth=p.r;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.sin(p.phase)*p.r*5,y+p.r*7);ctx.stroke();
   ctx.fillStyle="rgba(255,225,160,"+alpha+")";ctx.beginPath();ctx.arc(x,y,p.r*.7,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 function smoke(ctx,w,h,t,particles){
  ctx.save();ctx.globalCompositeOperation="screen";
  for(const p of particles){const y=(p.y-t*28*p.speed+h)%(h+100)-50,x=p.x+Math.sin(t*.8+p.phase)*w*.035,r=p.r*18+Math.sin(t+p.phase)*8;
   const g=ctx.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,"rgba(190,205,220,.11)");g.addColorStop(1,"rgba(120,135,155,0)");
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 function magic(ctx,w,h,t,particles){
  ctx.save();ctx.translate(w/2,h/2);ctx.globalCompositeOperation="screen";
  const r=Math.min(w,h)*.28;
  for(let ring=0;ring<4;ring++){ctx.save();ctx.rotate(t*(ring%2?-.35:.35)*(ring+1));ctx.strokeStyle="rgba(80,215,255,"+(.35-ring*.05)+")";ctx.lineWidth=ring===0?3:1.5;ctx.shadowColor="#3cf";ctx.shadowBlur=18;
   ctx.beginPath();ctx.arc(0,0,r*(.55+ring*.19),0,Math.PI*2);ctx.stroke();
   for(let i=0;i<12+ring*4;i++){const a=i/(12+ring*4)*Math.PI*2,rr=r*(.55+ring*.19);ctx.beginPath();ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);ctx.lineTo(Math.cos(a)*(rr+12),Math.sin(a)*(rr+12));ctx.stroke();}
   ctx.restore();}
  ctx.fillStyle="rgba(120,235,255,.9)";for(const p of particles){const a=p.phase+t*(.3+p.speed),rr=r*(.35+.5*p.life);ctx.beginPath();ctx.arc(Math.cos(a)*rr,Math.sin(a)*rr,p.r+1,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 function neon(ctx,w,h,t,particles){
  ctx.save();ctx.translate(w/2,h/2);ctx.globalCompositeOperation="screen";
  const r=Math.min(w,h)*(.15+.04*Math.sin(t*1.5));
  for(let i=0;i<6;i++){ctx.beginPath();ctx.ellipse(0,0,r+i*18,r*.65+i*14,t*.25+i*.2,0,Math.PI*2);ctx.strokeStyle=i%2?"rgba(255,50,210,.55)":"rgba(40,220,255,.7)";ctx.lineWidth=3;ctx.shadowColor=i%2?"#f3c":"#3df";ctx.shadowBlur=22;ctx.stroke();}
  ctx.restore();
 }
 function particlesFx(ctx,w,h,t,particles){
  ctx.save();ctx.globalCompositeOperation="lighter";
  for(const p of particles){const x=(p.x+Math.sin(t*p.speed+p.phase)*35+w)%w,y=(p.y-t*24*p.speed+h)%h;ctx.globalAlpha=.2+.75*(.5+.5*Math.sin(t*2+p.phase));ctx.fillStyle="#8ceaff";ctx.shadowColor="#5df";ctx.shadowBlur=14;ctx.beginPath();ctx.arc(x,y,p.r,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 const DRAW={hologram,lightning,glitch,sparks,smoke,magic,neon,particles:particlesFx};
 function mimeType(){
  const options=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"];
  return options.find(type=>root.MediaRecorder?.isTypeSupported?.(type))||"";
 }
 async function verify(blob){
  if(!(blob instanceof Blob)||blob.size<1024||!/^video\/(?:webm|mp4)/i.test(blob.type))throw Error("VFX_VIDEO_INVALID");
  const bytes=new Uint8Array(await blob.slice(0,16).arrayBuffer());
  const text=(a,b)=>String.fromCharCode(...bytes.slice(a,b));
  const webm=bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
  const mp4=text(4,8)==="ftyp";
  if(!(webm||mp4))throw Error("VFX_CONTAINER_SIGNATURE_INVALID");
  return {container:webm?"webm":"mp4",signatureVerified:true};
 }
 async function generate(prompt,{duration=null,aspectRatio=null,width=null,height=null,fps=30}={}){
  const text=String(prompt||"").trim();if(!text||text.length>4500)throw Error("VFX_PROMPT_INVALID");
  if(!root.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error("VFX_MEDIA_RECORDER_UNSUPPORTED");
  const presets=choose(text),preset=presets[0],seconds=clamp(duration||parseDuration(text),1,10),ratio=aspectRatio||ratioOf(text);
  const dimensions=ratio==="16:9"?[960,540]:ratio==="1:1"?[720,720]:[540,960];
  const w=clamp(width||dimensions[0],320,1280),h=clamp(height||dimensions[1],320,1280),rate=clamp(fps,20,30);
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw Error("VFX_CANVAS_UNAVAILABLE");
  const particles=seededParticles(150,w,h,preset.id),stream=canvas.captureStream(rate),type=mimeType();
  if(!type){stream.getTracks().forEach(track=>track.stop());throw Error("VFX_VIDEO_CODEC_UNSUPPORTED");}
  const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4_000_000}),chunks=[];
  const completed=new Promise((resolve,reject)=>{recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};recorder.onerror=()=>reject(Error("VFX_RECORDING_FAILED"));recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||type}));});
  const start=performance.now();let stopped=false,timeoutId=null,frameId=0,rejectFrame=null;
  const stop=()=>{if(stopped)return;stopped=true;try{if(recorder.state!=="inactive")recorder.stop();}catch{}};
  recorder.start(250);
  const renderLoop=new Promise((resolve,reject)=>{
   rejectFrame=reject;
   const draw=now=>{
    if(stopped)return;
    const t=(now-start)/1000;
    try{
     background(ctx,w,h,t,preset.id);
     for(const layer of presets)DRAW[layer.id](ctx,w,h,t,particles);
     if(t>=seconds){stop();resolve();return;}
     frameId=requestAnimationFrame(draw);
    }catch(error){stop();reject(error);}
   };
   frameId=requestAnimationFrame(draw);
   timeoutId=setTimeout(()=>{if(!stopped){stop();reject(Error("VFX_RENDER_TIMEOUT"));}},(seconds+4)*1000);
  });
  completed.catch(error=>{if(!stopped){stop();rejectFrame?.(error);}});
  let blob;
  try{await renderLoop;blob=await completed;}
  catch(error){stop();await completed.catch(()=>{});throw error;}
  finally{if(timeoutId!==null)clearTimeout(timeoutId);if(frameId)cancelAnimationFrame(frameId);if(!stopped)stop();stream.getTracks().forEach(track=>track.stop());}
  const verification=await verify(blob),url=URL.createObjectURL(blob),ext=verification.container;
  const ids=presets.map(layer=>layer.id),labels=presets.map(layer=>layer.label);
  return {blob,url,mimeType:blob.type,format:ext,filename:"shiro-vfx-"+ids.join("-")+"-"+Date.now()+"."+ext,
   effect:ids.join("+"),label:labels.join(" + "),duration:seconds,width:w,height:h,fps:rate,hasAudio:false,
   sizeBytes:blob.size,engine:"procedural-canvas-vfx",verification:verification.signatureVerified?"container-signature":"unverified"};
 }
 function dispose(url){if(typeof url==="string"&&url.startsWith("blob:"))URL.revokeObjectURL(url);}
 root.ARYANZZVfxEngine=Object.freeze({generate,dispose,presets:PRESETS.map(({id,label})=>({id,label})),version:"1.0.0"});
})(window);
