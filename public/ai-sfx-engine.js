/* Local procedural sound-effects engine. It synthesizes WAV in the browser; no API, account credit or network call. */
(function(root){
 "use strict";
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
 const noise=(ctx,duration)=>{
  const length=Math.max(1,Math.ceil(ctx.sampleRate*duration)),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
  return buffer;
 };
 function envelope(param,start,duration,peak,attack=.008,release=.12){
  const end=start+duration,hold=Math.max(start+.002,end-release);
  param.setValueAtTime(.0001,start);
  param.linearRampToValueAtTime(Math.max(.0002,peak),Math.min(hold,start+Math.min(attack,duration*.35)));
  if(hold>end-.002)param.linearRampToValueAtTime(.0001,end);
  else{param.setValueAtTime(Math.max(.0002,peak),hold);param.exponentialRampToValueAtTime(.0001,end);}
 }
 function addOsc(ctx,dest,{start=0,duration=.3,frequency=440,endFrequency=null,type="sine",gain=.3,attack=.006,release=.1,detune=0}={}){
  const osc=ctx.createOscillator(),amp=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(Math.max(10,frequency),start);
  if(endFrequency!==null)osc.frequency.exponentialRampToValueAtTime(Math.max(10,endFrequency),start+duration);
  if(detune)osc.detune.setValueAtTime(detune,start);
  envelope(amp.gain,start,duration,gain,attack,release);osc.connect(amp);amp.connect(dest);osc.start(start);osc.stop(start+duration+.01);
 }
 function addNoise(ctx,dest,{start=0,duration=1,gain=.25,lowpass=9000,highpass=80,attack=.01,release=.2,bandpass=null}={}){
  const source=ctx.createBufferSource(),amp=ctx.createGain();source.buffer=noise(ctx,duration+.04);
  let last=source;
  if(highpass>0){const hp=ctx.createBiquadFilter();hp.type="highpass";hp.frequency.setValueAtTime(highpass,start);last.connect(hp);last=hp;}
  if(bandpass){const bp=ctx.createBiquadFilter();bp.type="bandpass";bp.frequency.setValueAtTime(bandpass,start);bp.Q.value=.8;last.connect(bp);last=bp;}
  else if(lowpass>0){const lp=ctx.createBiquadFilter();lp.type="lowpass";lp.frequency.setValueAtTime(lowpass,start);last.connect(lp);last=lp;}
  envelope(amp.gain,start,duration,gain,attack,release);last.connect(amp);amp.connect(dest);source.start(start);source.stop(start+duration+.01);
 }
 function explosion(ctx,dest,duration){
  addOsc(ctx,dest,{duration:Math.min(1.25,duration*.8),frequency:82,endFrequency:24,type:"sine",gain:.85,release:.7});
  addNoise(ctx,dest,{duration:Math.min(1.6,duration),gain:.65,lowpass:1250,highpass:28,attack:.002,release:.95});
  addNoise(ctx,dest,{start:.015,duration:Math.min(.45,duration*.35),gain:.24,highpass:2400,lowpass:9500,attack:.001,release:.35});
 }
 function impact(ctx,dest,duration){
  addOsc(ctx,dest,{duration:.24,frequency:155,endFrequency:42,type:"sine",gain:.82,release:.19});
  addNoise(ctx,dest,{duration:.18,gain:.42,lowpass:4200,highpass:180,attack:.001,release:.16});
  addOsc(ctx,dest,{start:.025,duration:.1,frequency:920,endFrequency:240,type:"triangle",gain:.12,release:.09});
 }
 function whoosh(ctx,dest,duration){
  const d=Math.min(1.8,duration*.8);
  addNoise(ctx,dest,{start:.04,duration:d,gain:.52,lowpass:8200,highpass:180,attack:d*.25,release:d*.45});
  addOsc(ctx,dest,{start:.06,duration:d*.7,frequency:95,endFrequency:42,type:"sine",gain:.14,release:d*.55});
 }
 function footsteps(ctx,dest,duration){
  const step=.48,count=Math.max(2,Math.floor(duration/step));
  for(let i=0;i<count;i++){const t=.12+i*step;addOsc(ctx,dest,{start:t,duration:.12,frequency:105,endFrequency:48,type:"sine",gain:.43,release:.1});addNoise(ctx,dest,{start:t,duration:.075,gain:.17,lowpass:1500,highpass:130,attack:.002,release:.065});}
 }
 function rain(ctx,dest,duration){
  addNoise(ctx,dest,{duration,gain:.23,lowpass:9000,highpass:650,attack:.2,release:.25});
  const count=Math.min(120,Math.floor(duration*18));
  for(let i=0;i<count;i++){const t=Math.random()*Math.max(.1,duration-.08);addOsc(ctx,dest,{start:t,duration:.025+Math.random()*.035,frequency:1400+Math.random()*2600,endFrequency:700+Math.random()*600,type:"sine",gain:.025+Math.random()*.035,attack:.001,release:.03});}
 }
 function wind(ctx,dest,duration){
  addNoise(ctx,dest,{duration,gain:.32,lowpass:520,highpass:35,attack:.7,release:.7});
  addOsc(ctx,dest,{duration,frequency:48,endFrequency:34,type:"sine",gain:.07,attack:.6,release:.6});
 }
 function laser(ctx,dest,duration){
  addOsc(ctx,dest,{duration:Math.min(.7,duration*.55),frequency:1450,endFrequency:95,type:"sawtooth",gain:.23,release:.2});
  addOsc(ctx,dest,{start:.04,duration:Math.min(.5,duration*.4),frequency:820,endFrequency:130,type:"sine",gain:.18,release:.25});
  addNoise(ctx,dest,{duration:.13,gain:.09,lowpass:7500,highpass:1900,attack:.001,release:.12});
 }
 function magic(ctx,dest,duration){
  const notes=[523.25,659.25,783.99,1046.5,1318.5];
  notes.forEach((hz,i)=>addOsc(ctx,dest,{start:i*.14,duration:Math.min(1.1,duration*.65),frequency:hz,endFrequency:hz*.72,type:"sine",gain:.16,release:.8}));
  addNoise(ctx,dest,{start:.05,duration:Math.min(1.1,duration*.65),gain:.07,lowpass:6500,highpass:1800,attack:.2,release:.7});
 }
 function fire(ctx,dest,duration){
  addNoise(ctx,dest,{duration,gain:.22,lowpass:2300,highpass:100,attack:.1,release:.3});
  const count=Math.min(100,Math.floor(duration*14));
  for(let i=0;i<count;i++){const t=Math.random()*Math.max(.1,duration-.04);addNoise(ctx,dest,{start:t,duration:.015+Math.random()*.035,gain:.05+Math.random()*.1,lowpass:6500,highpass:1400,attack:.001,release:.025});}
 }
 function water(ctx,dest,duration){
  addNoise(ctx,dest,{duration,gain:.2,lowpass:2300,highpass:220,attack:.15,release:.3});
  const count=Math.min(65,Math.floor(duration*9));
  for(let i=0;i<count;i++){const t=Math.random()*Math.max(.1,duration-.1);addOsc(ctx,dest,{start:t,duration:.035+Math.random()*.08,frequency:450+Math.random()*1300,endFrequency:180+Math.random()*500,type:"sine",gain:.045+Math.random()*.05,release:.07});}
 }
 function ui(ctx,dest){
  addOsc(ctx,dest,{duration:.12,frequency:880,type:"sine",gain:.2,release:.1});
  addOsc(ctx,dest,{start:.14,duration:.18,frequency:1320,type:"sine",gain:.17,release:.16});
 }
 function horror(ctx,dest,duration){
  addOsc(ctx,dest,{duration,frequency:48,endFrequency:43,type:"sine",gain:.22,attack:.8,release:.8});
  addOsc(ctx,dest,{duration,frequency:49.3,endFrequency:45,type:"sine",gain:.18,attack:.8,release:.8});
  addNoise(ctx,dest,{duration,gain:.09,lowpass:190,highpass:25,attack:.8,release:.8});
 }
 const PRESETS=[
  {id:"explosion",label:"Explosion",match:/\b(explosion|ledakan|bom|blast)\b/i,render:explosion},
  {id:"footsteps",label:"Footsteps",match:/\b(footsteps?|langkah(?:\s*kaki)?|berjalan|sepatu)\b/i,render:footsteps},
  {id:"rain",label:"Rain",match:/\b(rain|hujan|gerimis)\b/i,render:rain},
  {id:"wind",label:"Wind",match:/\b(wind|angin|hembusan)\b/i,render:wind},
  {id:"impact",label:"Impact",match:/\b(impact|pukulan|benturan|tabrakan|pintu\s*terbanting)\b/i,render:impact},
  {id:"laser",label:"Laser",match:/\b(laser|sci[\s-]?fi|tembakan\s*energi)\b/i,render:laser},
  {id:"magic",label:"Magic",match:/\b(magic|sihir|magis|spell|energi\s*ajaib)\b/i,render:magic},
  {id:"fire",label:"Fire",match:/\b(fire|api|kobaran|terbakar)\b/i,render:fire},
  {id:"water",label:"Water",match:/\b(water|air|ombak|sungai|percikan)\b/i,render:water},
  {id:"horror",label:"Horror ambience",match:/\b(horror|horor|mencekam|seram|dread)\b/i,render:horror},
  {id:"ui",label:"UI beep",match:/\b(ui|interface|klik|click|notifikasi|notification|beep)\b/i,render:ui},
  {id:"whoosh",label:"Whoosh",match:/\b(whoosh|swoosh|desiran|transisi|transition|gesekan\s*udara)\b/i,render:whoosh}
 ];
 function selectedPresets(prompt){
  const found=PRESETS.filter(p=>p.match.test(prompt));
  return (found.length?found:[PRESETS.at(-1)]).slice(0,3);
 }
 function requestedSeconds(prompt,explicit){
  if(Number.isFinite(explicit))return clamp(explicit,1,12);
  const m=String(prompt||"").match(/\b(\d{1,2})\s*(?:detik|seconds?|secs?)\b/i);
  return m?clamp(Number(m[1]),1,12):3.5;
 }
 function writeAscii(view,offset,text){for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));}
 function encodeWav(buffer){
  const channels=Math.min(2,buffer.numberOfChannels),frames=buffer.length,bits=16,bytes=bits/8,dataSize=frames*channels*bytes;
  const output=new ArrayBuffer(44+dataSize),view=new DataView(output);
  writeAscii(view,0,"RIFF");view.setUint32(4,36+dataSize,true);writeAscii(view,8,"WAVE");
  writeAscii(view,12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);
  view.setUint16(22,channels,true);view.setUint32(24,buffer.sampleRate,true);
  view.setUint32(28,buffer.sampleRate*channels*bytes,true);view.setUint16(32,channels*bytes,true);
  view.setUint16(34,bits,true);writeAscii(view,36,"data");view.setUint32(40,dataSize,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  let offset=44;
  for(let i=0;i<frames;i++)for(let ch=0;ch<channels;ch++){
   const sample=clamp(data[ch][i],-1,1),value=sample<0?sample*32768:sample*32767;
   view.setInt16(offset,Math.round(value),true);offset+=2;
  }
  return new Blob([output],{type:"audio/wav"});
 }
 function validateWav(blob){
  if(!(blob instanceof Blob)||blob.type!=="audio/wav"||blob.size<48)throw Error("SFX_WAV_INVALID");
  return blob.arrayBuffer().then(data=>{
   const view=new DataView(data);
   if(view.getUint32(0,false)!==0x52494646||view.getUint32(8,false)!==0x57415645||
      view.getUint16(20,true)!==1||view.getUint16(22,true)!==2||view.getUint16(34,true)!==16||
      view.getUint32(24,true)<22050||view.getUint32(40,true)!==blob.size-44)throw Error("SFX_WAV_INVALID");
   return true;
  });
 }
 async function generate(prompt,{duration=null}={}){
  const text=String(prompt||"").trim();if(!text||text.length>4500)throw Error("SFX_PROMPT_INVALID");
  const Context=root.OfflineAudioContext||root.webkitOfflineAudioContext;
  if(!Context)throw Error("SFX_OFFLINE_AUDIO_UNSUPPORTED");
  const seconds=requestedSeconds(text,duration),sampleRate=44100,frames=Math.ceil(sampleRate*seconds);
  const ctx=new Context(2,frames,sampleRate),master=ctx.createGain(),compressor=ctx.createDynamicsCompressor();
  master.gain.value=.72;compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=4;
  compressor.attack.value=.004;compressor.release.value=.18;master.connect(compressor);compressor.connect(ctx.destination);
  const presets=selectedPresets(text);
  for(const preset of presets)preset.render(ctx,master,seconds);
  const rendered=await ctx.startRendering(),blob=encodeWav(rendered);await validateWav(blob);
  const url=URL.createObjectURL(blob),ids=presets.map(x=>x.id);
  return {blob,url,mimeType:blob.type,format:"wav",filename:"shiro-sfx-"+ids.join("-")+".wav",
   preset:ids.join("+"),labels:presets.map(x=>x.label),duration:seconds,sampleRate,channels:2,bitsPerSample:16,
   sizeBytes:blob.size,engine:"procedural-browser-synthesis",verification:"riff-wave-pcm16"};
 }
 function dispose(url){if(typeof url==="string"&&url.startsWith("blob:"))URL.revokeObjectURL(url);}
 root.ARYANZZSfxEngine=Object.freeze({generate,dispose,presets:PRESETS.map(({id,label})=>({id,label})),version:"1.0.0"});
})(window);
