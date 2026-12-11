/* Local, silent 16:9 Canvas scenes. No model-supplied code is executed. */
(() => {
  "use strict";
  const themes = ["orbit", "ball", "rain"];
  const palettes = {
    violet: ["#151232", "#282063", "#fb83fd", "#94d7ff"],
    sea: ["#0b2334", "#184659", "#11eac3", "#d5ff8e"],
    sunset: ["#39142a", "#732e45", "#ff9c55", "#ffd192"]
  };
  function scene(value) {
    if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
        Object.keys(value).some(k => !["theme", "palette", "seconds"].includes(k)) ||
        !themes.includes(value.theme) || !Object.hasOwn(palettes, value.palette) ||
        !Number.isInteger(value.seconds) || value.seconds < 3 || value.seconds > 10) return null;
    return {theme: value.theme, palette: value.palette, seconds: value.seconds};
  }
  function draw(canvas, plan, t) {
    const g = canvas.getContext("2d");
    const {width:w, height:h} = canvas;
    const [dark, mid, accent, light] = palettes[plan.palette];
    const sky = g.createLinearGradient(0,0,w,h);
    sky.addColorStop(0,dark); sky.addColorStop(1,mid);
    g.fillStyle=sky; g.fillRect(0,0,w,h);
    const circle=(x,y,r,fill)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();};
    const ground = h*.79;
    const u = Math.max(0,Math.min(1,t/plan.seconds));
    if (plan.theme === "orbit") {
      for(let i=0;i<75;i++)circle((i*97)%w,(i*i*59)%h,1+i%2,(i%7===0?light:mid));
      const cx=w*.5,cy=h*.5,rx=w*.3,ry=h*.26;
      g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);g.strokeStyle=light;g.lineWidth=2;g.stroke();
      const a=u*2*Math.PI, x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;
      const orb = g.createRadialGradient(cx-12,cy-12,4,cx,cy,55);
      orb.addColorStop(0,light);orb.addColorStop(1,accent);
      circle(cx,cy,54,orb);circle(x,y,16,light);
    } else if (plan.theme === "ball") {
      g.fillStyle=dark;g.fillRect(0,ground,w,h-ground);
      const x=w*(.14+.72*u),p=Math.abs(Math.sin(u*Math.PI*3)), y=ground-25-p*h*.43;
      g.beginPath();g.ellipse(x,ground+8,31+p*23,8,0,0,Math.PI*2);g.fillStyle=mid;g.fill();
      const orb = g.createRadialGradient(x-8,y-10,2,x,y,25);
      orb.addColorStop(0,light);orb.addColorStop(1,accent);circle(x,y,25,orb);
    } else {
      g.fillStyle=dark;g.fillRect(0,ground,w,h-ground);
      for(let i=0;i<13;i++){
        const bh=35+(i*i*31)%135, x=i*(w/13);
        g.fillStyle=i%2?mid:dark;g.fillRect(x,ground-bh,36,bh);
        g.fillStyle=light;
        for(let j=0;j<4 && ground-bh+j*20+14<ground;j++)g.fillRect(x+9,ground-bh+j*20+8,4,6);
      }
      g.strokeStyle=accent;g.lineWidth=1.6;g.beginPath();
      for(let i=0;i<85;i++){
        const x=((i*47)%w), y=((i*113+t*(210+i%15*7))%(h+32))-27;
        g.moveTo(x,y);g.lineTo(x-5,y+18);
      }
      g.stroke();
      for(let i=0;i<8;i++){
        const f=(t*1.8+i/8)%1;
        g.globalAlpha=1-f;g.beginPath();g.ellipse((i*109+45)%w,ground+11+i%3*19,3+f*22,1+f*4,0,0,Math.PI*2);g.stroke();
      }
      g.globalAlpha=1;
    }
  }
  const types = ["video/mp4;codecs=avc1.42001E","video/mp4","video/webm;codecs=vp8","video/webm;codecs=vp9","video/webm"];
  async function record(canvas,plan,signal,progress) {
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") throw Error("Browser ini tidak mendukung ekspor video.");
    if (signal.aborted) throw new DOMException("Dibatalkan","AbortError");
    draw(canvas,plan,0);
    const stream = canvas.captureStream(24);
    let rec;
    try {
      for(const mimeType of types){
        if (!MediaRecorder.isTypeSupported(mimeType)) continue;
        try {rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:1800000});break;} catch {}
      }
      if (!rec) throw Error("Browser ini tidak mendukung ekspor MP4 atau WebM.");
      const pieces=[];
      return await new Promise((resolve,reject)=>{
        let timer, raf, ended=false;
        function finish(error,result){
          if(ended)return;
          ended=true;
          clearTimeout(timer);cancelAnimationFrame(raf);
          signal.removeEventListener("abort", abort);
          if(rec.state!=="inactive")try{rec.stop();}catch{}
          if(error)reject(error);else resolve(result);
        }
        const abort=()=>finish(new DOMException("Dibatalkan","AbortError"));
        signal.addEventListener("abort",abort,{once:true});
        rec.ondataavailable=e=>{if(!ended && e.data.size)pieces.push(e.data);};
        rec.onerror=()=>finish(Error("Perekam video gagal."));
        rec.onstop=async()=>{
          if(ended)return;
          try{
            const blob=new Blob(pieces);
            const sig=new Uint8Array(await blob.slice(0,12).arrayBuffer());
            const format=String.fromCharCode(...sig.slice(4,8))==="ftyp"?"mp4":
              [26,69,223,163].every((n,i)=>sig[i]===n)?"webm":"";
            if(!format || blob.size<1000)throw Error("File kosong atau format video tidak dikenal.");
            finish(null,{blob:new Blob([blob],{type:"video/"+format}),format});
          }catch(e){finish(e);}
        };
        try{
          rec.start();
          const start=performance.now();
          timer=setTimeout(()=>finish(Error("Ekspor terhenti. Buka tab ini dan coba lagi.")),(plan.seconds+5)*1000);
          const tick=(stamp)=>{
            if(ended)return;
            const elapsed=(stamp-start)/1000;
            draw(canvas,plan,elapsed);
            progress(Math.min(.99,Math.max(0,elapsed/plan.seconds)));
            if(elapsed>=plan.seconds){if(rec.state!=="inactive")rec.stop();}
            else raf=requestAnimationFrame(tick);
          };
          raf=requestAnimationFrame(tick);
        }catch(e){finish(e);}
      });
    } finally {stream.getTracks().forEach(t=>t.stop());}
  }
  function mount(host,value){
    const plan=scene(value);
    if(!plan)return null;
    const elm=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
    const root=elm("section");
    root.className="shiro-animation";
    const c=elm("canvas");c.width=640;c.height=360;
    c.setAttribute("aria-label","Pratinjau animasi tanpa suara");
    c.style.width="100%";c.style.maxWidth="640px";c.style.display="block";
    const play=elm("button","Putar pratinjau"), save=elm("button","Buat video"), cancel=elm("button","Batal");
    play.type=save.type=cancel.type="button";cancel.hidden=true;
    const download=elm("a");download.hidden=true;
    const status=elm("p");status.setAttribute("role","status");
    root.append(c,play,save,cancel,download,status);
    host.append(root);
    let raf, controller, url, disposed=false;
    const clear=()=>{if(url)URL.revokeObjectURL(url);url=null;download.removeAttribute("href");download.hidden=true;};
    draw(c,plan,0);
    play.onclick=()=>{
      cancelAnimationFrame(raf);
      const start=performance.now();
      function tick(stamp){
        const elapsed=(stamp-start)/1000;
        draw(c,plan,elapsed);
        if(elapsed<plan.seconds && root.isConnected)raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    };
    cancel.onclick=()=>controller?.abort();
    const render=save.onclick=async()=>{
      if(controller)return;
      cancelAnimationFrame(raf);clear();
      controller=new AbortController();play.disabled=save.disabled=true;cancel.hidden=false;
      let p=-1;
      try{
        const {blob,format}=await record(c,plan,controller.signal,f=>{
          const n=Math.floor(f*10)*10;
          if(n!==p){p=n;status.textContent="Merender "+n+"%";}
        });
        if(disposed || !root.isConnected)return;
        url=URL.createObjectURL(blob);
        download.href=url;download.download="shiro-"+plan.theme+"."+format;
        download.textContent="Unduh "+format.toUpperCase();download.hidden=false;
        status.textContent="Video tanpa suara siap.";
      }catch(e){
        if(!disposed)status.textContent=e.name==="AbortError"?"Render dibatalkan.":e.message||"Video gagal dibuat.";
      }finally{controller=null;play.disabled=save.disabled=false;cancel.hidden=true;}
    };
    return {render,destroy(){disposed=true;controller?.abort();cancelAnimationFrame(raf);clear();root.remove();}};
  }
  window.ShiroAnimation=Object.freeze({mount,parse:parseShiroPreset,validate:scene});
})();
