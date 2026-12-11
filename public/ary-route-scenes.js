// Original schematic artwork. City/route seed varies the illustration, not its geographic accuracy.
const drawJourneyVignette = (() => {
  const cache = new Map();
  const palettes = {
    atlas: ['#0b253b','#39758f','#21485d','#326971','#2a5c6b','#4d8a9f','#e5d3a1','#d8e9ef'],
    malam: ['#10122d','#48436c','#262847','#3b446e','#252c50','#615796','#dab378','#dfdef7'],
    senja: ['#382643','#d17474','#5c3c58','#9a6a7f','#72465e','#b7788b','#ffe0a0','#ffe4d7']
  };
  function randomFor(key) {
    let n = 2166136261;
    for (const char of key) n = Math.imul(n ^ char.codePointAt(0), 16777619);
    return () => {
      n = (n + 0x6d2b79f5) | 0;
      let v = Math.imul(n ^ n >>> 15, n | 1);
      v ^= v + Math.imul(v ^ v >>> 7, v | 61);
      return ((v ^ v >>> 14) >>> 0) / 4294967296;
    };
  }
  function makeLayer(key, p) {
    const canvas = document.createElement('canvas');
    const w = canvas.width = 400, h = canvas.height = 184, c = canvas.getContext('2d');
    if (!c) return null;
    const rnd = randomFor(key);
    const rect = (color,x,y,a,b) => { c.fillStyle=color; c.fillRect(x,y,a,b); };
    function poly(color, points) {
      c.fillStyle=color; c.beginPath(); c.moveTo(...points[0]);
      for (const point of points.slice(1)) c.lineTo(...point);
      c.closePath(); c.fill();
    }
    const sky=c.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,p[0]); sky.addColorStop(1,p[1]); rect(sky,0,0,w,h);
    c.globalAlpha=.64; c.fillStyle=p[6]; c.beginPath();
    c.arc(45+rnd()*308,22+rnd()*18,9+rnd()*11,0,Math.PI*2); c.fill();
    c.globalAlpha=.18;
    for(let j=0;j<32;j++) rect(p[7],rnd()*w,rnd()*75,2+rnd()*11,1);
    c.globalAlpha=1;
    const ridge=[[0,102],[0,76]];
    for(let x=22;x<w;x+=22) ridge.push([x,60+rnd()*32]);
    ridge.push([w,70],[w,102]); poly(p[2],ridge);
    const skylineLeft=rnd()>.5, start=skylineLeft?4:207;
    for(let x=start;x<start+190;) {
      const bw=11+rnd()*24, bh=19+rnd()*53, y=111-bh;
      rect(p[3],x,y,bw,bh); rect(p[2],x+bw-4,y+2,4,bh-2);
      if(rnd()>.56) rect(p[7],x+bw*.5,y-6,1,6);
      c.globalAlpha=.68;
      for(let wx=x+3;wx<x+bw-5;wx+=5) for(let wy=y+5;wy<107;wy+=7)
        if(rnd()>.29) rect(p[6],wx,wy,2,3);
      c.globalAlpha=1; x+=bw+3;
    }
    const roofStart=skylineLeft?218:9;
    for(let j=0,x=roofStart;j<6;j++) {
      const bw=18+rnd()*13, y=92+rnd()*12;
      rect(p[5],x,y,bw,112-y);
      poly(p[2],[[x-2,y],[x+bw*(.35+rnd()*.3),y-7-rnd()*7],[x+bw+2,y]]);
      rect(p[6],x+4,y+3,4,4); rect(p[2],x+bw-8,y+4,4,8); x+=bw+3;
    }
    rect(p[4],0,112,w,48);
    for(let j=0;j<82;j++) {
      c.globalAlpha=.14+rnd()*.32; rect(j%3===0?p[6]:p[7],rnd()*w,114+rnd()*46,3+rnd()*34,1);
    }
    c.globalAlpha=1;
    poly(p[2],[[0,154],[106,152],[248,160],[400,152],[400,184],[0,184]]);
    c.globalAlpha=.35; rect(p[7],0,169,w,1);
    for(let j=0;j<68;j++) rect(p[4],rnd()*w,159+rnd()*24,2+rnd()*9,1);
    c.globalAlpha=1;
    return {canvas, people:Array.from({length:5},()=>[rnd(),rnd(),rnd()>.5]), boat:rnd()};
  }
  return function draw(ctx,{city,width,height,t=0,style='atlas',phase='arrival',route='',alpha=1,bounds}={}) {
    if (!city || !Number.isFinite(width) || !Number.isFinite(height) || width<150 || height<150 || alpha<=0) return;
    const styleKey=String(style).toLowerCase();
    const key=JSON.stringify([city,route,phase,styleKey]);
    if(!cache.has(key)) {
      if(cache.size>=24) cache.delete(cache.keys().next().value);
      cache.set(key,makeLayer(key,Object.hasOwn(palettes,styleKey)?palettes[styleKey]:palettes.atlas));
    }
    const layer=cache.get(key);
    if(!layer) return;
    const p=Object.hasOwn(palettes,styleKey)?palettes[styleKey]:palettes.atlas;
    const panelWidth=Math.min(width*.52,400), scale=panelWidth/400;
    const box=bounds || {x:width-panelWidth-16,y:height-184*scale-76,width:panelWidth,height:184*scale};
    if(![box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<=0||box.height<=0) return;
    const time=Number.isFinite(t)?Math.max(0,Math.min(1,t)):0;
    ctx.save(); ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));
    ctx.translate(box.x,box.y); ctx.scale(box.width/400, box.height/184);
    ctx.drawImage(layer.canvas,0,0);
    ctx.save(); ctx.beginPath(); ctx.rect(0,0,400,184); ctx.clip();
    ctx.fillStyle=p[7];
    for(let i=0;i<7;i++) {
      const x=(i*59 + 103*time)%400;
      ctx.globalAlpha*=.55; ctx.fillRect(x,119+(i*7)%34,10+(i*3)%20,1);ctx.globalAlpha/=.55;
    }
    const bx=14+(layer.boat*210+156*time)%340;
    ctx.fillStyle=p[2]; ctx.fillRect(bx,143,19,3);
    ctx.fillStyle=p[6]; ctx.fillRect(bx+4,139,8,4);
    for(const [pos,step,left] of layer.people) {
      const x=(pos*400+(left?-1:1)*time*(22+step*45)+400)%400,y=166+step*7;
      ctx.fillStyle=p[6];ctx.beginPath();ctx.arc(x,y-6,1.6,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=p[7];ctx.lineWidth=1.4;
      const walk=Math.sin(time*94+step*12)*2;
      ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x,y);ctx.lineTo(x+walk,y+3);
      ctx.moveTo(x,y);ctx.lineTo(x-walk,y+3);ctx.stroke();
    }
    ctx.restore(); ctx.strokeStyle=p[7]; ctx.lineWidth=1; ctx.strokeRect(.5,.5,399,183); ctx.restore();
  };
})();
