/* Original preset instrumentals. No recordings, prompts or audio leave the device. */
(() => {
"use strict";
const profiles={
 lofi:{bpm:88,root:48,chords:[[0,3,7,10],[5,8,12,15],[3,7,10,14],[7,10,14,17]], melody:[19,22,null,24,22,null,19,15,17,20,null,22,24,null,20,17]},
 cinematic:{bpm:76,root:45,chords:[[0,3,7,12],[8,12,15,20],[3,7,10,15],[10,14,17,22]],melody:[19,null,22,24,null,26,24,null,22,null,19,22,24,null,27,24]},
 retro:{bpm:126,root:48,chords:[[0,4,7,12],[7,11,14,19],[9,12,16,21],[5,9,12,17]],melody:[24,28,31,null,31,35,33,31,33,36,40,null,36,33,32,29]}
};
const parse=text=>{
 const summary="Aku bisa bikin instrumental original gaya lo-fi, sinematik, atau retro 8-bit, durasi 5–20 detik. Belum bisa bikin vokal atau meniru lagu dari judul.";
 const m=String(text||"").trim().replace(/\s+/g," ").match(/^(?:(?:tolong|coba|aku mau) )?(?:(?:buat(?:kan)?|bikin(?:in)?|hasilkan|generate)(?: aku)? )?(?:musik(?: instrumental)?|instrumental|audio instrumental)(?: original)?(?: (?:gaya )?(lo-fi|lofi|sinematik|cinematic|retro(?: 8-bit)?|8-bit))?(?: (?:selama )?(\d{1,4}) (?:detik|dtk))?(?: (?:(?:jadi|ke|format) )?mp3)?[.!]?$/i);
 if(!m)return {ok:false,summary};
 const style={"lo-fi":"lofi",lofi:"lofi",sinematik:"cinematic",cinematic:"cinematic",retro:"retro","retro 8-bit":"retro","8-bit":"retro"}[m[1]?.toLowerCase()]||"lofi";
 const seconds=Number(m[2]??10);
 return seconds>=5&&seconds<=20?{ok:true,plan:{style,seconds}}:{ok:false,summary:"Instrumental ini bisa 5 sampai 20 detik. Coba ubah durasinya, ya."};
};
function encode(plan, Encoder){
 if(!plan||!Object.hasOwn(profiles,plan.style)||!Number.isInteger(plan.seconds)||plan.seconds<5||plan.seconds>20)throw Error("Rencana musik tidak valid.");
 const {style,seconds}=plan,{bpm,root,chords,melody}=profiles[style],rate=44100,beat=60/bpm,N=rate*seconds,pcm=new Float32Array(N);
 let seed=0x6a17a229;
 const noise=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1};
 const tau=2*Math.PI;
 function note(start,duration,pitch,amp,type){
  const at=Math.round(start*rate),end=Math.min(N-at,Math.round(duration*rate)),freq=440*2**((pitch-69)/12);
  for(let i=0;i<end;i++){
   const t=i/rate,p=tau*freq*t;
   const env=Math.min(1,t/(type==="pad"?.13:.009),Math.max(0,(duration-t)/(type==="pad"?.23:.09)));
   const wave=type==="chip"?Math.sin(p)+.31*Math.sin(3*p)+.17*Math.sin(5*p):
    type==="pad"?Math.sin(p)+.22*Math.sin(p*1.003)+.09*Math.sin(p*2):
    type==="bass"?Math.sin(p)+.11*Math.sin(p*2):
    Math.sin(p)+.27*Math.sin(p*2)*Math.exp(-3*t)+.08*Math.sin(p*3)*Math.exp(-7*t);
   pcm[at+i]+=amp*env*wave*(type==="pad"?1:Math.exp(-2.1*t));
  }
 }
 function hit(start,kind){
  const at=Math.round(start*rate),len=Math.min(N-at,Math.round((kind===0?.19:kind===1?.12:.055)*rate));
  let last=0;
  for(let i=0;i<len;i++){
   const t=i/rate,r=noise(),env=Math.min(1,t/.003);
   const v=kind===0?.21*Math.sin(tau*(47*t+50*(1-Math.exp(-25*t))/25))*Math.exp(-20*t):
    kind===1?.072*(r-last*.37)*Math.exp(-29*t):
    .027*(r-last)*Math.exp(-56*t);
   pcm[at+i]+=v*env;last=r;
  }
 }
 for(let bar=0;bar*beat*4<seconds;bar++){
  const chord=chords[bar%4],base=bar*beat*4;
  if(style!=="retro")for(const p of chord)note(base,beat*3.98,root+p+12,style==="cinematic"?.042:.035,"pad");
  for(let step=0;step<8;step++){
   const at=base+beat*(step/2+(style==="lofi"&&step%2?.05:0));
   if(at>=seconds)break;
   const pitch=melody[(bar*8+step)%melody.length];
   if(pitch!==null)note(at,beat*(style==="cinematic"?.86:.49),root+pitch,style==="retro"?.082:.105,style==="retro"?"chip":"bell");
   if(step%2===0||style==="retro")note(at,beat*.48,root-12+chord[(step===0||step===4)?0:step%chord.length],.14,"bass");
   if(style!=="cinematic"||step%2===0)hit(at,2);
   if(step===0||step===4||(style==="retro"&&step===6))hit(at,0);
   if(step===2||step===6)hit(at,1);
  }
 }
 const enc=new Encoder(1,rate,128),parts=[],chunk=1152;
 for(let off=0;off<N;off+=chunk){
  const samples=new Int16Array(Math.min(chunk,N-off));
  for(let i=0;i<samples.length;i++){
   const t=(off+i)/rate,fade=Math.min(1,t/.018,(seconds-t)/.18);
   samples[i]=Math.round(32767*Math.tanh(pcm[off+i]*1.55)*fade);
  }
  const b=enc.encodeBuffer(samples);if(b.length)parts.push(b);
 }
 const tail=enc.flush();if(tail.length)parts.push(tail);
 const b=parts[0];
 if(!b||((b[0]&255)!==255||((b[1]&255)&0xe0)!==0xe0))throw Error("Encoder tidak menghasilkan MP3 yang valid.");
 return new Blob(parts,{type:"audio/mpeg"});
}
if(typeof document==="undefined"){
 self.onmessage=({data})=>{
  try{
   importScripts("/lame.min.js");
   if(typeof self.lamejs?.Mp3Encoder!=="function")throw Error("Encoder MP3 belum bisa dimuat.");
   self.postMessage({blob:encode(data,self.lamejs.Mp3Encoder)});
  }catch{self.postMessage({error:"MP3 belum bisa dibuat. Coba lagi."});}
 };
 return;
}
function mount(host,plan){
 if(!host||!plan||!Object.hasOwn(profiles,plan.style))return null;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 const wrap=el("div"),save=el("button","Buat MP3"),audio=el("audio"),download=el("a","Unduh MP3"),status=el("p");
 wrap.className="reply-actions";save.type="button";save.className=download.className="copy-reply";
 status.setAttribute("role","status");audio.controls=true;audio.preload="metadata";audio.style.maxWidth="100%";audio.hidden=download.hidden=true;
 download.download="shiro-"+plan.style+".mp3";const license=el("a","Lisensi encoder MP3");license.href="/lame-notice.txt";license.className="copy-reply";wrap.append(save,status,audio,download,license);host.append(wrap);
 let worker,url,timer,dead=false;
 const free=()=>{clearTimeout(timer);worker?.terminate();worker=null;};
 function fail(){free();if(!dead){save.disabled=false;status.textContent="MP3 belum bisa dibuat. Coba lagi.";}}
 const render=()=>{
  if(dead||worker||url)return;
  save.disabled=true;status.textContent="Lagi bikin musik…";
  try{
   worker=new Worker("/music.js?v=studio-1");timer=setTimeout(fail,35000);
   worker.onerror=fail;
   worker.onmessage=({data})=>{
    if(dead)return;
    const blob=data?.blob;
    if(!(blob instanceof Blob)||blob.type!=="audio/mpeg"||blob.size<4096){fail();return;}
    free();url=URL.createObjectURL(blob);audio.src=download.href=url;audio.hidden=download.hidden=false;save.hidden=true;
    status.textContent="MP3 siap diputar atau diunduh.";
   };
   worker.postMessage(plan);
  }catch{fail();}
 };
 save.addEventListener("click",render);
 return {render,destroy(){dead=true;free();audio.pause();if(url)URL.revokeObjectURL(url);wrap.remove()}};
}
window.ShiroMusic=Object.freeze({parse,mount});
})();