(() => {
"use strict";
const cities = Object.freeze([
 ["Jakarta",-6.18,106.83],["Tokyo",35.68,139.69],["Bandung",-6.92,107.62],
 ["Surabaya",-7.25,112.75],["Denpasar",-8.65,115.22],["Medan",3.59,98.67],
 ["Makassar",-5.15,119.43],["Jayapura",-2.53,140.72],["Singapura",1.35,103.82],
 ["Seoul",37.57,126.98],["Sydney",-33.87,151.21],["Honolulu",21.31,-157.86],
 ["Dubai",25.20,55.27],["London",51.51,-0.13],["New York",40.71,-74.01]
]);
// 16:9 with even dimensions: AVC encoders may crop an odd frame size.
const W=768,H=432,DURATION=3000,MAX_BYTES=12*1024*1024;
const formats = [
 ["video/mp4;codecs=avc1.42001f","mp4","MP4"],
 ["video/mp4","mp4","MP4"],
 ["video/webm;codecs=vp8","webm","WebM"],
 ["video/webm","webm","WebM"],
];
const node=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e;};
const button=(label)=>{const b=node("button",label);b.type="button";b.className="tag";return b;};
function selectCity(label,index){
 const field=node("label",label),select=node("select");
 select.className="field";
 cities.forEach(([city],i)=>{const o=node("option",city);o.value=String(i);select.append(o);});
 select.value=String(index);field.append(select);return [field,select];
}
function route(a,b){
 // Choose the shorter longitude wrap, then fit the points to the schematic.
 const lon=((b[2]-a[2]+540)%360)-180,lat=b[1]-a[1];
 const scale=Math.min(3.5,440/Math.max(1,Math.abs(lon)),190/Math.max(1,Math.abs(lat)));
 return {a:{x:W/2-lon*scale/2,y:211+lat*scale/2},
  b:{x:W/2+lon*scale/2,y:211-lat*scale/2},c:{x:W/2,y:211-Math.max(65,Math.min(130,Math.hypot(lon,lat)*scale*.45))}};
}
function draw(ctx,start,end,t){
 const {a,b,c}=route(start,end);
 const p={x:(1-t)**2*a.x+2*(1-t)*t*c.x+t*t*b.x,y:(1-t)**2*a.y+2*(1-t)*t*c.y+t*t*b.y};
 const dx=2*(1-t)*(c.x-a.x)+2*t*(b.x-c.x),dy=2*(1-t)*(c.y-a.y)+2*t*(b.y-c.y);
 const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,"#101d33");gradient.addColorStop(1,"#060c18");
 ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 ctx.save();
 ctx.globalAlpha=.52;
 ctx.strokeStyle="#34526f";ctx.lineWidth=1;
 for(let x=40;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,72);ctx.lineTo(x,H-58);ctx.stroke();}
 for(let y=90;y<H-55;y+=30){ctx.beginPath();ctx.moveTo(32,y);ctx.lineTo(W-32,y);ctx.stroke();}
 ctx.restore();
 ctx.fillStyle="#edf5ff";ctx.font="700 24px system-ui, sans-serif";ctx.fillText(start[0]+" → "+end[0],32,49);
 ctx.font="600 13px system-ui, sans-serif";ctx.fillStyle="#9ab4cf";ctx.fillText("ARYANZZ  /  SKEMA ILUSTRASI • BUKAN PETA SATELIT",32,H-28);
 ctx.strokeStyle="#ffae54";ctx.lineWidth=4;ctx.setLineDash([7,7]);
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(c.x,c.y,b.x,b.y);ctx.stroke();ctx.setLineDash([]);
 for(const q of [a,b]){ctx.fillStyle="#fff5dd";ctx.beginPath();ctx.arc(q.x,q.y,6,0,Math.PI*2);ctx.fill();}
 ctx.fillStyle="#fff9e9";ctx.font="700 16px system-ui, sans-serif";
 ctx.textAlign="right";ctx.fillText(start[0],a.x-12,a.y+25);
 ctx.textAlign="left";ctx.fillText(end[0],b.x+12,b.y+25);
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));ctx.shadowColor="#ff9b47";ctx.shadowBlur=15;
 ctx.fillStyle="#ff9844";ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-9,9);ctx.lineTo(-5,0);ctx.lineTo(-9,-9);ctx.closePath();ctx.fill();ctx.restore();
}
function exportFormats(canvas){
 if(!canvas.captureStream||typeof MediaRecorder==="undefined")return [];
 return formats.filter(([mime])=>MediaRecorder.isTypeSupported?.(mime));
}
async function genuine(blob,ext){
 const u=new Uint8Array(await blob.slice(0,8).arrayBuffer());
 if(ext==="webm")return u[0]===26&&u[1]===69&&u[2]===223&&u[3]===163;
 return u[4]===102&&u[5]===116&&u[6]===121&&u[7]===112;
}
function mount(container){
 const title=node("h4","Animasi Rute Perjalanan");
 const note=node("p","Ilustrasi rute antarkota. Bukan peta satelit atau jalur penerbangan nyata. Video dibuat di perangkat ini tanpa audio.");
 const [fromLabel,from]=selectCity("Kota asal",0),[toLabel,to]=selectCity("Kota tujuan",1);
 const fields=node("div");fields.append(fromLabel,toLabel);
 const canvas=node("canvas");canvas.width=W;canvas.height=H;
 canvas.style.cssText="display:block;width:100%;height:auto;border-radius:12px;margin:12px 0;border:1px solid #34526f";
 canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Ilustrasi rute perjalanan");
 const status=node("p","Pilih dua kota, lalu putar pratinjau.");status.setAttribute("role","status");
 const play=button("Putar pratinjau"),pause=button("Jeda"),replay=button("Ulangi");
 const supported=exportFormats(canvas), extSelect=node("select");extSelect.className="field";
 const extLabel=node("label","Format video");extLabel.append(extSelect);
 for(const ext of new Set(supported.map(f=>f[1]))){
  const f=supported.find(x=>x[1]===ext),o=node("option",f[2]);o.value=ext;extSelect.append(o);
 }
 const output=button("Buat video"),abort=button("Batalkan rekaman");
 const controls=node("div");controls.style.cssText="display:flex;gap:6px;flex-wrap:wrap";
 controls.append(play,pause,replay,output,abort);
 const downloads=node("div");
 container.append(title,note,fields,canvas,controls,extLabel,status,downloads);
 const ctx=canvas.getContext("2d");if(!ctx){status.textContent="Pratinjau tidak didukung di browser ini.";controls.hidden=true;extLabel.hidden=true;return ()=>{};}
 let frame=0,time=0,stamp=null,mode="idle",encoder=null,tracks=[],parts=[],bytes=0,link="",disposed=false;
 const valid=()=>from.value!==to.value;
 const paint=()=>{if(valid())draw(ctx,cities[Number(from.value)],cities[Number(to.value)],Math.min(1,time/DURATION));else{ctx.fillStyle="#101d33";ctx.fillRect(0,0,W,H);}};
 const update=()=>{
  const busy=mode==="recording"||mode==="finishing";
  from.disabled=busy;to.disabled=busy;extSelect.disabled=busy;
  play.disabled=busy||mode==="playing"||!valid();pause.disabled=mode!=="playing";
  replay.disabled=busy||!valid();output.disabled=busy||!valid()||!supported.length;abort.hidden=!busy;
  extLabel.hidden=!supported.length;
 };
 const clear=()=>{if(link)URL.revokeObjectURL(link);link="";downloads.replaceChildren();};
 const stopTracks=()=>{for(const track of tracks)track.stop();tracks=[];};
 const cancelFrame=()=>{if(frame)cancelAnimationFrame(frame);frame=0;stamp=null;};
 function cancelRecording(message){
  cancelFrame();const current=encoder;encoder=null;parts=[];bytes=0;mode="idle";
  if(current&&current.state!=="inactive")current.stop();
  stopTracks();if(disposed)return;
  time=0;paint();update();status.textContent=message;
 }
 function step(now){
  if(disposed||!["playing","recording"].includes(mode))return;
  if(stamp===null)stamp=now-time;
  time=now-stamp;paint();
  if(mode==="recording"&&time>=DURATION+220){
   frame=0;mode="finishing";update();encoder.stop();return;
  }
  if(mode==="playing"&&time>=DURATION){frame=0;mode="idle";stamp=null;status.textContent="Pratinjau selesai.";update();return;}
  frame=requestAnimationFrame(step);
 }
 function playPreview(){
  if(mode==="recording"||mode==="finishing"||!valid())return;
  cancelFrame();if(time>=DURATION)time=0;
  mode="playing";status.textContent="Pratinjau diputar.";update();frame=requestAnimationFrame(step);
 }
 play.addEventListener("click",playPreview);
 replay.addEventListener("click",()=>{time=0;playPreview();});
 pause.addEventListener("click",()=>{cancelFrame();mode="pause";status.textContent="Pratinjau dijeda.";update();});
 for(const field of [from,to])field.addEventListener("change",()=>{
  cancelFrame();time=0;mode="idle";clear();paint();update();
  status.textContent=valid()?"Rute siap dipratinjau.":"Pilih kota asal dan tujuan yang berbeda.";
 });
 abort.addEventListener("click",()=>cancelRecording("Rekaman dibatalkan."));
 output.addEventListener("click",()=>{
  if(["recording","finishing"].includes(mode)||!valid())return;
  const ext=extSelect.value,format=supported.find(f=>f[1]===ext);if(!format)return;
  cancelFrame();clear();parts=[];bytes=0;time=0;paint();
  try{
   const stream=canvas.captureStream(30);tracks=stream.getTracks();
   const rec=new MediaRecorder(stream,{mimeType:format[0],videoBitsPerSecond:1_600_000});encoder=rec;
   rec.ondataavailable=event=>{
    if(encoder!==rec||!event.data.size)return;
    bytes+=event.data.size;
    if(bytes>MAX_BYTES){cancelRecording("File terlalu besar; rekaman dihentikan.");return;}
    parts.push(event.data);
   };
   rec.onerror=()=>{if(encoder===rec)cancelRecording("Gagal merekam video di browser ini.");};
   rec.onstop=async()=>{
    if(encoder!==rec)return;
    stopTracks();
    try{
     const mime=rec.mimeType.split(";")[0].toLowerCase();
     const blob=new Blob(parts,{type:mime});parts=[];
     const expected=ext==="mp4"?"video/mp4":"video/webm";
     const correct=blob.size>=512&&mime===expected&&await genuine(blob,ext);
     if(encoder!==rec||disposed)return;
     if(!correct){cancelRecording("Video tidak valid. Coba format lain bila tersedia.");return;}
     link=URL.createObjectURL(blob);
     const download=node("a","Unduh video "+format[2]);download.href=link;download.download="aryanzz-rute."+ext;download.className="tag";
     downloads.append(download);status.textContent="Video "+format[2]+" siap diunduh.";
     encoder=null;mode="idle";stamp=null;update();
    }catch{if(encoder===rec)cancelRecording("Gagal memeriksa hasil video.");}
   };
   rec.start(200);mode="recording";status.textContent="Merekam ilustrasi sekitar 3 detik…";update();frame=requestAnimationFrame(step);
  }catch{cancelRecording("Browser ini gagal menyiapkan format video tersebut.");}
 });
 const hide=()=>{if(document.hidden&&encoder)cancelRecording("Rekaman dibatalkan karena halaman tidak aktif.");};
 document.addEventListener("visibilitychange",hide);
 paint();update();
 if(!supported.length)status.textContent="Pratinjau tersedia. Ekspor video tidak didukung oleh browser ini.";
 return ()=>{disposed=true;document.removeEventListener("visibilitychange",hide);clear();cancelRecording("");};
}
window.ARYRouteMotion=Object.freeze({supports:slug=>slug==="rute-perjalanan",canExport:()=>exportFormats(node("canvas")).length>0,mount});
})();
