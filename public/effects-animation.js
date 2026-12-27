(()=>{"use strict";
if(window.ARYANZZClickEffects)return;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const FAMILIES=[
 {name:'Gelembung',icon:'◌',color:'#caa3cb',items:[['Bubble Burst','burst','bubble'],['Champagne Rise','rise','bubble'],['Bubble Fountain','fountain','bubble'],['Bubble Orbit','orbit','bubble'],['Bubble Rain','rain','bubble'],['Bubble Whirlpool','whirl','bubble'],['Pearl Trail','trail','bubble'],['Double Bubble','double','bubble'],['Ocean Drift','drift','bubble'],['Bubble Implosion','implode','bubble']]},
 {name:'Gelombang',icon:'◎',color:'#c7b9e3',items:[['Liquid Ripple','rings','ring'],['Double Ripple','double','ring'],['Water Echo','echo','ring'],['Droplet Crown','fountain','ring'],['Wave Sweep','sweep','ring'],['Tidal Spiral','whirl','ring'],['Moon Ripple','orbit','ring'],['Rain Resonance','rain','ring'],['Pulse Collapse','implode','ring'],['Sonic Fan','fan','ring']]},
 {name:'Percikan',icon:'✦',color:'#f0c08f',items:[['Golden Spark','burst','spark'],['Ember Rain','rain','spark'],['Firefly Rise','rise','orb'],['Phoenix Fountain','fountain','spark'],['Meteor Trail','trail','spark'],['Comet Fan','fan','spark'],['Twin Flare','double','star'],['Sunburst','radial','spark'],['Spark Vortex','whirl','spark'],['Ash Drift','drift','spark']]},
 {name:'Kosmik',icon:'✧',color:'#dab4ed',items:[['Cosmic Awakening','orbit','orb'],['Aurora Veil','sweep','mist'],['Celestial Crown','fountain','star'],['Nebula Bloom','burst','mist'],['Astral Ascension','rise','star'],['Lunar Eclipse','implode','orb'],['Cosmic Portal','rings','star'],['Stardust Spiral','whirl','star'],['Twin Constellation','double','star'],['Ethereal Passage','trail','mist']]},
 {name:'Kristal',icon:'◇',color:'#b7e5ee',items:[['Crystal Bloom','burst','shard'],['Diamond Rain','rain','shard'],['Prism Fan','fan','shard'],['Crystal Orbit','orbit','shard'],['Ice Shatter','radial','shard'],['Jewel Ascent','rise','shard'],['Glass Vortex','whirl','shard'],['Diamond Echo','echo','shard'],['Mirror Twin','double','shard'],['Prism Collapse','implode','shard']]},
 {name:'Organik',icon:'❋',color:'#eda6ba',items:[['Silk Petals','fountain','petal'],['Petal Wind','drift','petal'],['Sakura Shower','rain','petal'],['Rose Bloom','burst','petal'],['Lotus Halo','orbit','petal'],['Petal Spiral','whirl','petal'],['Butterfly Flight','double','petal'],['Leaf Ascension','rise','petal'],['Orchid Fan','fan','petal'],['Blossom Return','implode','petal']]},
 {name:'Geometri',icon:'▧',color:'#c7d5b5',items:[['Geometric Burst','burst','square'],['Tile Mosaic','grid','square'],['Cube Orbit','orbit','square'],['Pixel Fountain','fountain','square'],['Grid Rebuild','implode','square'],['Kinetic Fan','fan','square'],['Pixel Rain','rain','square'],['Tesselation','echo','square'],['Twin Prism','double','square'],['Polygon Vortex','whirl','square']]},
 {name:'Cahaya',icon:'✺',color:'#ffdfad',items:[['Glass Sweep','sweep','line'],['Light Ray','radial','line'],['Chasing Beam','trail','line'],['Halo Flash','rings','line'],['Velvet Glimmer','rise','orb'],['Spotlight Bloom','burst','orb'],['Prismatic Wave','echo','line'],['Laser Fan','fan','line'],['Luminous Orbit','orbit','line'],['Lightfall','rain','line']]},
 {name:'Portal',icon:'◉',color:'#e3a8a0',items:[['Rose Portal','rings','mist'],['Portal Dive','implode','ring'],['Infinity Loop','infinity','orb'],['Tornado Gate','whirl','mist'],['Twin Gateway','double','ring'],['Wormhole Trail','trail','orb'],['Portal Rain','rain','mist'],['Crown Gate','fountain','orb'],['Prism Door','grid','shard'],['Solar Portal','radial','orb']]},
 {name:'UI Motion',icon:'↝',color:'#e9bea0',items:[['Soft Spring','spring','ui'],['Magnetic Press','press','ui'],['Glass Flip','flip','ui'],['Elastic Stretch','stretch','ui'],['Slide Reveal','slide','ui'],['Focus Bloom','focus','ui'],['Success Check','check','ui'],['Wiggle','wiggle','ui'],['Pulse Glow','glow','ui'],['Morph Pill','morph','ui']]}
];
const EFFECTS=FAMILIES.flatMap((f,fi)=>f.items.map(([name,path,shape],vi)=>({id:fi*10+vi+1,name,path,shape,family:f.name,icon:f.icon,color:f.color,fi,vi})));

const EFFECT_BY_ID=new Map(EFFECTS.map(e=>[e.id,e]));
const PREF="aryanzz.button-effect.v1",MOTION_KEY="aryanzz.motion.enabled.v3",VISUAL_KEY="aryanzz:visual-effects:v1";
// Explicit opt-in applies only to user-triggered button feedback.
const tapOverride="aryanzz.tap-motion.opt-in";
function optedIn(){try{return localStorage.getItem(tapOverride)==="1"}catch{return false}}
const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
const readStored=()=>{try{const v=JSON.parse(localStorage.getItem(PREF)||"null");if(EFFECT_BY_ID.has(v?.id))return {id:v.id,intensity:Math.max(1,Math.min(3,Math.round(Number(v.intensity)||2)))};}catch{}return null};
let selection=readStored(),persisted=true,floatingUI=null;
function setSelection(id,intensity=2){
 selection=EFFECT_BY_ID.has(id)?{id,intensity:Math.max(1,Math.min(3,Math.round(Number(intensity)||2)))}:null;
 try{if(selection)localStorage.setItem(PREF,JSON.stringify(selection));else localStorage.removeItem(PREF);persisted=true}catch{persisted=false}
 refreshFloating();
}
function allowMotion(){
 if(document.hidden)return false;
 if(optedIn())return true;
 if(reduced.matches||document.body?.dataset.motion==="off")return false;
 try{return localStorage.getItem(VISUAL_KEY)!=="reduced"&&localStorage.getItem(MOTION_KEY)!=="0"}catch{return true}
}
const center=el=>[el.clientWidth/2,el.clientHeight/2],rand=(a,b)=>a+Math.random()*(b-a),TAU=Math.PI*2;
function particle(container,fx,x,y,size,frames,duration,delay=0,global=false){
 while(container.childElementCount>=(global?90:145)){const old=container.firstElementChild;old.getAnimations?.().forEach(a=>a.cancel());old.remove()}
 const el=document.createElement("i");el.className="fxparticle "+fx.shape;
 el.style.cssText="--pc:"+fx.color+";left:"+(x-size/2)+"px;top:"+(y-size/2)+"px;width:"+size+"px;height:"+size+"px";
 if(fx.shape==="line"){el.style.width=size*2.4+"px";el.style.height=Math.max(2,size*.15)+"px"}
 if(fx.shape==="mist")el.style.opacity=".8";
 container.append(el);try{const a=el.animate(frames,{duration,delay,easing:"linear",fill:"both"});a.onfinish=()=>el.remove();a.oncancel=()=>el.remove()}catch{el.remove()}
}
const uiFrames={
 spring:[{transform:'scale(1)'},{transform:'scale(.83)'},{transform:'scale(1.13)'},{transform:'scale(.98)'},{transform:'scale(1)'}],
 press:[{transform:'scale(1)'},{transform:'translateY(5px) scale(.94)',boxShadow:'0 0 0 #0000'},{transform:'translateY(-3px) scale(1.04)'},{transform:'scale(1)'}],
 flip:[{transform:'perspective(250px) rotateY(0)'},{transform:'perspective(250px) rotateY(180deg)',opacity:.4},{transform:'perspective(250px) rotateY(360deg)',opacity:1}],
 stretch:[{transform:'scale(1)'},{transform:'scaleX(1.23) scaleY(.78)'},{transform:'scaleX(.92) scaleY(1.1)'},{transform:'scale(1)'}],
 slide:[{transform:'translateX(0)',opacity:1},{transform:'translateX(45px)',opacity:0},{transform:'translateX(-45px)',opacity:0},{transform:'translateX(0)',opacity:1}],
 focus:[{filter:'blur(0)',transform:'scale(1)'},{filter:'blur(4px)',transform:'scale(.92)'},{filter:'blur(0)',transform:'scale(1.1)'},{transform:'scale(1)'}],
 check:[{transform:'scale(.9)',background:'#74957e'},{transform:'scale(1.07)',background:'#bad6b5'},{transform:'scale(1)',background:'#e9bea0'}],
 wiggle:[{transform:'rotate(0)'},{transform:'rotate(-8deg)'},{transform:'rotate(7deg)'},{transform:'rotate(-4deg)'},{transform:'rotate(0)'}],
 glow:[{boxShadow:'0 0 0 #e9bea000'},{boxShadow:'0 0 40px 8px #e9bea0bb',transform:'scale(1.05)'},{boxShadow:'0 0 0 #e9bea000',transform:'scale(1)'}],
 morph:[{borderRadius:'12px',transform:'scale(1)'},{borderRadius:'40px',transform:'scaleX(1.16) scaleY(.9)'},{borderRadius:'7px',transform:'scaleX(.96) scaleY(1.04)'},{borderRadius:'12px',transform:'scale(1)'}]
};

function drawParticles(fx,container,x,y,intensity=2,global=false){
 if(fx.shape==="ui")return;
 const base=fx.shape==='ring'?7:fx.shape==='mist'?14:23,n=Math.round(base*[.65,1,1.45][intensity-1]),spread=global?Math.max(45,Math.min(125,Math.min(container.clientWidth,container.clientHeight)*.32)):Math.min(container.clientWidth,container.clientHeight)*.46;
 const palette=[fx.color, '#ffe6c6', '#d7a6cf'];let duration=fx.fi===0?1000:fx.fi===3||fx.fi===8?1150:fx.fi===5?1050:760;
 for(let i=0;i<n;i++){let ratio=i/n,a=ratio*TAU+rand(-.08,.08),r=spread*rand(.48,1),size=fx.shape==='bubble'?rand(10,31):fx.shape==='mist'?rand(25,55):fx.shape==='ring'?24:fx.shape==='star'?rand(8,17):rand(6,16),delay=rand(0,70),frames=[],color=fx.vi%3===0?palette[i%palette.length]:fx.color,kind=fx.shape;
  if(fx.path==='sweep'&&kind==='line'){size=rand(30,60);a=0}
  if(fx.path==='rings'){kind=fx.shape;size=fx.shape==='mist'?36:22;delay=i*65;duration=850}
  if(fx.path==='echo')delay=i*75;
  if(fx.path==='trail')delay=i*28;
  if(fx.path==='rain')delay=i*28;
  if(fx.path==='grid')delay=(i%5)*35;
  for(let j=0;j<=12;j++){let t=j/12,dx=0,dy=0,k=1,angle=a,rotation=0,opacity=Math.min(1,t*9)*(1-Math.pow(t,3)),u=1-Math.pow(1-t,2);
   switch(fx.path){
    case 'burst':dx=Math.cos(a)*r*u;dy=Math.sin(a)*r*u+t*12;k=.35+u*.9;break;
    case 'rise':dx=Math.sin(a+t*5)*r*.25;dy=-r*t*1.5+18;k=.4+t*.95;break;
    case 'fountain':dx=Math.cos(a)*r*t;dy=-r*Math.sin(Math.PI*t)*1.1+t*30;k=.4+Math.sin(Math.PI*t)*.8;break;
    case 'orbit':angle=a+t*TAU*.85;dx=Math.cos(angle)*r*.75*u;dy=Math.sin(angle)*r*.6*u;rotation=angle*57;k=1-t*.6;break;
    case 'rain':dx=Math.cos(a)*r;dy=-r+r*2.1*t;k=.8+.2*Math.sin(t*3);rotation=t*120;break;
    case 'whirl':angle=a+t*TAU*1.25;dx=Math.cos(angle)*r*t;dy=Math.sin(angle)*r*t*.85;rotation=angle*57;k=.55+t*.6;break;
    case 'trail':dx=-r+2*r*t;dy=Math.sin(t*TAU+a)*r*.37;rotation=t*120;k=.9-t*.55;break;
    case 'double':angle=a*2+t*.5;dx=(i%2?-1:1)*r*.42+Math.cos(angle)*r*.48*u;dy=Math.sin(angle)*r*.65*u;k=.3+u*.8;break;
    case 'drift':dx=r*t*(i%2?1:-1);dy=Math.sin(a+t*5)*r*.55-r*.25*t;rotation=t*(i%2?160:-160);k=.5+t*.55;break;
    case 'implode':dx=Math.cos(a)*r*(1-u);dy=Math.sin(a)*r*(1-u);opacity=Math.sin(t*Math.PI)*.9;k=1.1-t*.8;break;
    case 'rings':dx=0;dy=0;k=.1+t*7;opacity=(1-t)*.9;break;
    case 'echo':dx=Math.cos(a)*r*.6;dy=Math.sin(a)*r*.4;k=.2+t*3;opacity=Math.sin(t*Math.PI);break;
    case 'sweep':dx=-spread*1.5+spread*3*t;dy=(ratio-.5)*spread*1.4;rotation=-20;k=.7+Math.sin(Math.PI*t)*.6;break;
    case 'fan':angle=-Math.PI*.9+ratio*Math.PI*.8;dx=Math.cos(angle)*r*u;dy=Math.sin(angle)*r*u;rotation=angle*57;k=.5+u;break;
    case 'radial':dx=Math.cos(a)*r*u;dy=Math.sin(a)*r*u;k=.3+u*.8;rotation=a*57;break;
    case 'grid':{let cols=Math.ceil(Math.sqrt(n));let gx=(i%cols-(cols-1)/2)*22,gy=(Math.floor(i/cols)-(cols-1)/2)*22;dx=gx*u;dy=gy*u;rotation=90*t;k=.2+Math.sin(t*Math.PI)*.9;break;}
    case 'infinity':angle=a+t*TAU;dx=Math.sin(angle)*r*.95;dy=Math.sin(2*angle)*r*.43;k=.65+.4*Math.sin(t*Math.PI);break;
   }
   if(fx.shape==='petal'){rotation+=t*200;dy+=t*t*35}
   if(fx.shape==='shard'){rotation+=t*180}
   if(fx.shape==='spark'&&fx.path!=='rain')dy+=t*t*25;
   if(fx.path!=='rings'&&kind==='ring')k*=2.1;
   if(fx.shape==='mist')opacity*=.7;
   frames.push({transform:'translate('+dx.toFixed(2)+'px,'+dy.toFixed(2)+'px) rotate('+rotation.toFixed(1)+'deg) scale('+k.toFixed(2)+')',opacity:Number(opacity.toFixed(3)),offset:t});
  }
  particle(container,{...fx,color,shape:kind},x,y,size,frames,duration+rand(-70,150),global?Math.min(delay,420):delay,global)
 }
}

const owned=new WeakMap(),running=new Set();
function animateControl(button,fx,preview=false){
 if(!button?.isConnected||typeof button.animate!=="function")return null;
 owned.get(button)?.cancel();
 const frames=fx.shape==="ui"?uiFrames[fx.path]:preview?uiFrames.press:null;if(!frames)return null;
 const options={duration:fx.shape==="ui"?650:330,easing:"ease-in-out",fill:"none"};
 let a;try{a=button.animate(frames,preview?options:{...options,composite:"add"});}catch{try{a=button.animate(frames,options);}catch{return null}}
 owned.set(button,a);running.add(a);
 const done=()=>{running.delete(a);if(owned.get(button)===a)owned.delete(button)};
 a.addEventListener("finish",done,{once:true});a.addEventListener("cancel",done,{once:true});
 return a;
}
let overlay=null,cleanTimer=0;
function clearGlobal(){clearTimeout(cleanTimer);if(overlay){overlay.getAnimations?.({subtree:true}).forEach(a=>a.cancel());overlay.remove();overlay=null}}
function cancelEffects(){clearGlobal();for(const a of [...running])a.cancel()}
function globalLayer(control){
 const parent=control.closest("dialog[open]")||document.body;
 if(overlay?.isConnected&&overlay.parentElement===parent)return overlay;
 clearGlobal();
 if(!document.getElementById("aryGlobalEffectStyles")){
  const style=document.createElement("style");style.id="aryGlobalEffectStyles";
  style.textContent="#aryGlobalEffectLayer{position:fixed;inset:0;z-index:2147483000;overflow:hidden;pointer-events:none;contain:strict}#aryGlobalEffectLayer .fxparticle{position:absolute;pointer-events:none;will-change:transform,opacity}#aryGlobalEffectLayer .fxparticle.bubble{border-radius:50%;border:1px solid #ffe7dbbd;background:radial-gradient(circle at 25% 25%,#fff9,transparent 23%),radial-gradient(circle at 75% 77%,var(--pc),transparent 63%);box-shadow:inset 0 0 7px #fff4,0 0 7px #ffb8d55c}#aryGlobalEffectLayer .fxparticle.ring{border-radius:50%;border:1.5px solid var(--pc);box-shadow:inset 0 0 5px var(--pc),0 0 10px var(--pc)}#aryGlobalEffectLayer .fxparticle.spark{border-radius:3px;background:var(--pc);box-shadow:0 0 7px var(--pc)}#aryGlobalEffectLayer .fxparticle.star{clip-path:polygon(50% 0,61% 38%,100% 50%,61% 62%,50% 100%,39% 62%,0 50%,39% 38%);background:var(--pc)}#aryGlobalEffectLayer .fxparticle.petal{border-radius:85% 0 85% 0;background:linear-gradient(140deg,#fff2dd,var(--pc))}#aryGlobalEffectLayer .fxparticle.shard{clip-path:polygon(50% 0,100% 60%,52% 100%,0 45%);background:linear-gradient(145deg,#ffffffcd,var(--pc))}#aryGlobalEffectLayer .fxparticle.orb{border-radius:50%;background:radial-gradient(circle at 30% 30%,#fff7d5,var(--pc) 55%,transparent 72%);filter:drop-shadow(0 0 5px var(--pc))}#aryGlobalEffectLayer .fxparticle.square{border:1px solid var(--pc);background:color-mix(in srgb,var(--pc) 25%,transparent);border-radius:3px}#aryGlobalEffectLayer .fxparticle.line{border-radius:5px;background:linear-gradient(90deg,transparent,var(--pc),transparent)}#aryGlobalEffectLayer .fxparticle.mist{border-radius:50%;background:radial-gradient(circle,var(--pc),transparent 70%);filter:blur(6px)}";
  document.head.append(style);
 }
 overlay=document.createElement("div");overlay.id="aryGlobalEffectLayer";overlay.setAttribute("aria-hidden","true");overlay.inert=true;overlay.style.pointerEvents="none";parent.append(overlay);return overlay;
}
const controls='button,input[type="button"],input[type="submit"],input[type="reset"],a[href],summary,[role="button"],[role="tab"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]';
const previewControls='#stage,#replay,#random,#motionToggle,#clearGlobalEffect,[data-effect]';
function realControl(target){
 const el=target instanceof Element?target.closest(controls):null;
 if(!el||el.closest("#aryEffectFloat")||el.matches(':disabled,[disabled],[aria-disabled="true" i]')||el.closest('[hidden],[inert],[aria-hidden="true" i],[aria-disabled="true" i],[contenteditable="true"],[data-captcha],.cf-turnstile,.g-recaptcha,[data-sitekey]'))return null;
 if(el.closest(previewControls)&&document.getElementById("effectsGrid"))return null;
 const r=el.getBoundingClientRect(),style=getComputedStyle(el);
 return r.width>0&&r.height>0&&style.visibility!=="hidden"&&style.display!=="none"&&style.pointerEvents!=="none"?el:null;
}
function playGlobal(control,event){
 if(!selection||!allowMotion()||typeof Element.prototype.animate!=="function")return;
 const fx=EFFECT_BY_ID.get(selection.id);if(!fx)return;
 const rect=control.getBoundingClientRect(),layer=globalLayer(control),lr=layer.getBoundingClientRect();
 const point=event.type==="click"&&event.detail>0&&event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom;
 const x=(point?event.clientX:rect.left+rect.width/2)-lr.left,y=(point?event.clientY:rect.top+rect.height/2)-lr.top;
 layer.dataset.effectId=String(fx.id);layer.dataset.effectPath=fx.path;layer.dataset.effectShape=fx.shape;
 if(fx.shape==="ui")animateControl(control,fx);else drawParticles(fx,layer,x,y,selection.intensity,true);
 clearTimeout(cleanTimer);cleanTimer=setTimeout(clearGlobal,1900);
}
document.addEventListener("click",event=>{
 if(!event.isTrusted||event.button>0)return;
 const control=realControl(event.target);if(control)playGlobal(control,event);
},{capture:true,passive:true});
// Real native keyboard activations generate one trusted click themselves.
// ARIA-only controls receive keyboard feedback, but their app handlers still
// own navigation/actions and the runner never synthesizes any click.
document.addEventListener("keydown",event=>{
 if(!event.isTrusted||event.repeat||event.altKey||event.ctrlKey||event.metaKey||!["Enter"," "].includes(event.key))return;
 const control=realControl(event.target);
 if(control&&!control.matches("button,input,a[href],summary"))playGlobal(control,event);
},{capture:true,passive:true});
window.addEventListener("aryanzz:visual-effects-changed",()=>{if(!allowMotion())cancelEffects()});
window.addEventListener("storage",event=>{
 if(event.key===PREF||event.key===null){selection=readStored();cancelEffects();refreshFloating();if(typeof updateStudio==="function")updateStudio();}
 if(!allowMotion())cancelEffects();
});
function syncEffect(){
 selection=readStored();refreshFloating();
 if(!allowMotion())cancelEffects();
 if(stage&&layer&&target&&$('#effectsGrid')&&selection){
  $('#intensity').value=String(selection.intensity);
  choose(EFFECT_BY_ID.get(selection.id));
 }else updateStudio();
}
window.addEventListener("pageshow",e=>{if(e.persisted)syncEffect()});
document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelEffects();else syncEffect()});
window.addEventListener("pagehide",cancelEffects);
reduced.addEventListener?.("change",()=>{if(!allowMotion())cancelEffects();if(typeof updateStudio==="function")updateStudio()});
window.ARYANZZClickEffects=Object.freeze({catalogSize:EFFECTS.length,getSelection:()=>selection?{...selection}:null});

// User-initiated floating control, deliberately absent from Beranda until the
// first tap on Alat. It is an independent preference; hiding or removing the
// launcher never clears the actual selected click effect.
const FLOAT_KEY="aryanzz.effect-floating.v1";
const WIGGLE=EFFECTS.find(e=>e.family==="UI Motion"&&e.name==="Wiggle");
function readFloating(){
 try{const v=JSON.parse(localStorage.getItem(FLOAT_KEY)||"null");if(v?.enabled===true)return {enabled:true,open:v.open===true,x:Number.isFinite(v.x)?Math.max(0,Math.min(1,v.x)):1,y:Number.isFinite(v.y)?Math.max(0,Math.min(1,v.y)):1}}catch{}
 return {enabled:false,open:false,x:1,y:1};
}
let floatPref=readFloating();
function saveFloating(){try{if(floatPref.enabled)localStorage.setItem(FLOAT_KEY,JSON.stringify(floatPref));else localStorage.removeItem(FLOAT_KEY)}catch{}}
function refreshFloating(){
 if(!floatingUI)return;
 const {select,wiggle,status}=floatingUI;
 select.value=selection?String(selection.id):"";
 wiggle.setAttribute("aria-pressed",String(selection?.id===WIGGLE.id));
 status.textContent=selection?EFFECT_BY_ID.get(selection.id).name+(allowMotion()?" · aktif":" · gerakan dibatasi"):"Efek nonaktif";
}
function buildFloating(){
 if(floatingUI)return floatingUI;
 const style=document.createElement("style");style.id="aryEffectFloatStyle";
 style.textContent=`
 #aryEffectFloat{position:fixed;z-index:3500;box-sizing:border-box;inset:auto;left:0;top:0;margin:0;width:min(286px,calc(100vw - 24px));max-width:calc(100vw - 24px);color:#faf4ed;font:500 13px/1.45 system-ui,sans-serif;pointer-events:none;touch-action:auto}
 #aryEffectFloat[hidden],#aryEffectFloat [hidden]{display:none!important}
 #aryEffectFloat *{box-sizing:border-box}
 #aryEffectFloat button,#aryEffectFloat select{font:inherit;pointer-events:auto;min-height:40px}
 #aryEffectFloat button:focus-visible,#aryEffectFloat select:focus-visible{outline:2px solid #ffe0c7;outline-offset:3px}
 #aryEffectFloat .ary-float-panel{pointer-events:auto;display:grid;gap:11px;padding:12px;border:1px solid #b69ba788;border-radius:20px;background:radial-gradient(ellipse at 12% 0%,#a5819250,transparent 62%),linear-gradient(145deg,#66505eea,#403943f5);box-shadow:0 16px 42px #261c29a0,inset 0 1px #f9e0ce28;backdrop-filter:blur(20px);max-height:calc(100dvh - 128px);overflow:auto;overscroll-behavior:contain;color:#faf4ed}
 #aryEffectFloat .ary-float-head{display:flex;align-items:center;gap:5px;min-width:0}
 #aryEffectFloat button{border:1px solid #a78e9c77;background:#61505c;color:#faf4ed;border-radius:11px;padding:7px 10px;cursor:pointer;box-shadow:none;text-align:center}
 #aryEffectFloat .ary-float-handle{display:flex;align-items:center;gap:6px;flex:1;min-width:0;touch-action:none;cursor:grab;text-align:left;padding:7px 8px;font-weight:750;white-space:nowrap;background:#4a3f49}
 #aryEffectFloat .ary-float-handle:active{cursor:grabbing}
 #aryEffectFloat .ary-float-mini,#aryEffectFloat .ary-float-remove{flex:0 0 40px;width:40px;padding:5px;font-size:20px;line-height:1}
 #aryEffectFloat label{display:grid;gap:6px;color:#f4ded0;font-size:12px;font-weight:700}
 #aryEffectFloat select{width:100%;min-width:0;border:1px solid #a78e9c77;border-radius:11px;background:#453b45;color:#faf4ed;padding:7px 8px;color-scheme:dark}
 #aryEffectFloat .ary-float-wiggle{display:flex;justify-content:space-between;align-items:center;gap:7px;text-align:left;background:#51424e}
 #aryEffectFloat .ary-float-wiggle[aria-pressed="true"]{background:#e9bea0;color:#392a24;border-color:#e9bea0;font-weight:750}
 #aryEffectFloat .ary-float-status{margin:0;min-height:18px;font-size:11px;color:#ead5dc}
 #aryEffectFloat[data-minimized="true"]{width:48px;max-width:48px}
 #aryEffectFloat .ary-float-launcher{display:grid;place-items:center;width:48px;height:48px;padding:0;border-radius:16px;background:radial-gradient(circle at 25% 20%,#d9b0a3,#6d5169 55%,#493b49);border:1px solid #dbb9c2;color:#fff5e7;font-size:23px;box-shadow:0 7px 22px #382b3999;touch-action:none}
 #aryEffectFloat .ary-float-launcher:focus-visible{outline-offset:4px}
 @media(prefers-reduced-motion:reduce){#aryEffectFloat *{transition:none!important;animation:none!important}}
 `;
 document.head.append(style);
 const host=document.createElement("aside");host.id="aryEffectFloat";host.hidden=true;host.setAttribute("aria-label","Kontrol Efek & Animasi");
 const panel=document.createElement("section");panel.className="ary-float-panel";panel.setAttribute("aria-label","Koleksi Gerak");
 const head=document.createElement("div");head.className="ary-float-head";
 const make=(id,cls,label,content)=>{const b=document.createElement("button");b.type="button";b.id=id;b.className=cls;b.setAttribute("aria-label",label);b.title=label;b.textContent=content;return b};
 const handle=make("aryEffectFloatHandle","ary-float-handle","Geser kontrol efek dengan sentuhan atau tombol panah","✧  Koleksi Gerak");
 const mini=make("aryEffectFloatHide","ary-float-mini","Sembunyikan kontrol efek","−");
 const remove=make("aryEffectFloatRemove","ary-float-remove","Hapus kontrol mengambang; efek tetap dipilih","×");
 head.append(handle,mini,remove);
 const label=document.createElement("label");label.textContent="Koleksi Gerak";
 const select=document.createElement("select");select.id="aryEffectFloatCollection";select.setAttribute("aria-label","Pilih gerak");
 const off=document.createElement("option");off.value="";off.textContent="Nonaktifkan efek";select.append(off);
 for(const family of FAMILIES){const group=document.createElement("optgroup");group.label=family.name;for(const e of EFFECTS.filter(e=>e.family===family.name)){const option=document.createElement("option");option.value=String(e.id);option.textContent=e.name;group.append(option)}select.append(group)}
 label.append(select);
 const wiggle=make("aryEffectFloatWiggle","ary-float-wiggle","Pilih UI Motion Wiggle","UI Motion · Wiggle   ↝");wiggle.setAttribute("aria-pressed","false");
 const status=document.createElement("p");status.className="ary-float-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 panel.append(head,label,wiggle,status);
 const launcher=make("aryEffectFloatLauncher","ary-float-launcher","Buka kembali Koleksi Gerak","✧");launcher.hidden=true;launcher.setAttribute("aria-expanded","false");launcher.setAttribute("aria-controls",panel.id="aryEffectFloatPanel");
 host.append(panel,launcher);document.body.append(host);
 floatingUI={host,panel,handle,mini,remove,select,wiggle,status,launcher};
 function updateSelection(id){cancelEffects();setSelection(id,selection?.intensity||2);if(stage&&layer&&target&&$('#effectsGrid')&&selection)choose(EFFECT_BY_ID.get(id));else if(stage&&layer&&target&&$('#effectsGrid'))updateStudio();refreshFloating()}
 select.addEventListener("change",()=>updateSelection(select.value?Number(select.value):null));
 wiggle.addEventListener("click",()=>{updateSelection(WIGGLE.id);if(allowMotion())animateControl(wiggle,WIGGLE,true)});
 mini.addEventListener("click",()=>setFloating(false,true));
 remove.addEventListener("click",()=>{floatPref={enabled:false,open:false,x:1,y:1};saveFloating();host.hidden=true;const entry=$('#aryEffectMenu');if(entry&&entry.getBoundingClientRect().height>0)entry.focus();else document.querySelector('nav [data-nav="allTools"]')?.focus()});
 launcher.addEventListener("click",()=>{if(!suppressLauncherClick)setFloating(true,true)});
 let drag=null,suppressLauncherClick=false;
 const bounds=()=>{
  const vv=window.visualViewport,vx=vv?.offsetLeft||0,vy=vv?.offsetTop||0,vw=vv?.width||innerWidth,vh=vv?.height||innerHeight;
  let left=vx+12,top=vy+12,right=vx+vw-12,bottom=vy+vh-12;
  const nav=document.querySelector('nav.nav:not([hidden])');if(nav&&getComputedStyle(nav).visibility!=="hidden"){
   const r=nav.getBoundingClientRect();
   if(r.width>0&&r.height>0&&r.right>vx&&r.left<vx+vw&&r.bottom>vy&&r.top<vy+vh){
    // Mobile uses a bottom bar; desktop uses a vertical sidebar. Reserve
    // the corresponding edge instead of treating a sidebar as the ceiling.
    if(r.width>=vw*.5&&r.height<=vh*.45){
     if(r.top>=vy+vh*.5)bottom=Math.min(bottom,r.top-10);
     else if(r.bottom<=vy+vh*.5)top=Math.max(top,r.bottom+10);
    }else if(r.height>=vh*.45&&r.width<vw*.5){
     if(r.left<=vx+vw*.25)left=Math.max(left,r.right+10);
     else if(r.right>=vx+vw*.75)right=Math.min(right,r.left-10);
    }
   }
  }
  return {left,top,right:Math.max(left,right-host.offsetWidth),bottom:Math.max(top,bottom-host.offsetHeight)}
 };
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function place(x,y,record=false){if(host.hidden)return;const b=bounds();x=clamp(x,b.left,b.right);y=clamp(y,b.top,b.bottom);host.style.left=x+"px";host.style.top=y+"px";if(record){floatPref.x=b.right===b.left?0:(x-b.left)/(b.right-b.left);floatPref.y=b.bottom===b.top?0:(y-b.top)/(b.bottom-b.top);saveFloating()}}
 function reflow(){if(host.hidden)return;const b=bounds();place(b.left+(b.right-b.left)*floatPref.x,b.top+(b.bottom-b.top)*floatPref.y)}
 floatingUI.reflow=reflow;
 function start(e){if(e.button!==0)return;const rect=host.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};suppressLauncherClick=false;try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}}
 function move(e){if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;place(drag.left+dx,drag.top+dy,true);if(e.cancelable)e.preventDefault()}
 function finish(e){if(!drag||drag.id!==e.pointerId)return;suppressLauncherClick=drag.moved;drag=null;setTimeout(()=>{suppressLauncherClick=false},0)}
 for(const control of [handle,launcher]){control.addEventListener("pointerdown",start);control.addEventListener("pointermove",move,{passive:false});control.addEventListener("pointerup",finish);control.addEventListener("pointercancel",finish);control.addEventListener("lostpointercapture",finish);control.addEventListener("keydown",e=>{const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const v=directions[e.key];if(!v)return;e.preventDefault();const r=host.getBoundingClientRect(),step=e.shiftKey?32:12;place(r.left+step*v[0],r.top+step*v[1],true)})}
 window.addEventListener("resize",reflow,{passive:true});window.visualViewport?.addEventListener("resize",reflow,{passive:true});window.visualViewport?.addEventListener("scroll",reflow,{passive:true});
 document.addEventListener("aryanzz:panel-opened",()=>requestAnimationFrame(reflow));
 if(window.ResizeObserver){const ro=new ResizeObserver(reflow);ro.observe(host);const nav=document.querySelector("nav.nav");if(nav)ro.observe(nav)}
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&floatPref.enabled&&floatPref.open&&host.contains(document.activeElement)){e.preventDefault();setFloating(false,true)}});
 return floatingUI;
}
function setFloating(open,focus=false){
 floatPref.enabled=true;floatPref.open=open;saveFloating();
 const ui=buildFloating();ui.host.hidden=false;ui.host.dataset.minimized=String(!open);ui.panel.hidden=!open;ui.launcher.hidden=open;ui.launcher.setAttribute("aria-expanded",String(open));
 refreshFloating();ui.reflow();if(focus)(open?ui.handle:ui.launcher).focus({preventScroll:true});
}
function initFloating(){
 // The real standalone href remains usable without JavaScript or with
 // modified clicks. Ordinary Alat clicks opt into floating controls.
 document.addEventListener("click",e=>{
  const link=e.target instanceof Element?e.target.closest('#aryEffectMenu[href="/effects-animation"]'):null;
  if(!link||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();setFloating(true,true)
 });
 if(floatPref.enabled)setFloating(floatPref.open);
 window.addEventListener("storage",e=>{if(e.key!==FLOAT_KEY)return;floatPref=readFloating();if(floatPref.enabled)setFloating(floatPref.open);else if(floatingUI)floatingUI.host.hidden=true});
}
const stage=$('#stage'),layer=$('#layer'),target=$('#target');
initFloating();
if(!stage||!layer||!target||!$('#effectsGrid'))return;
let active=selection?EFFECT_BY_ID.get(selection.id):EFFECTS[0],filter="Semua",onlyFavorites=false;
let favorites=new Set();try{const stored=JSON.parse(localStorage.getItem("aryanzz-effects-favorites-v1")||"[]");if(Array.isArray(stored))favorites=new Set(stored.filter(n=>EFFECT_BY_ID.has(n)))}catch{}
if(selection)$('#intensity').value=String(selection.intensity);
const saveFav=()=>{try{localStorage.setItem("aryanzz-effects-favorites-v1",JSON.stringify([...favorites]))}catch{}};
function updateStudio(){
 if(!stage||!layer||!target||!$('#effectsGrid'))return;
 const motion=allowMotion();document.body.classList.toggle("no-motion",!motion);
 const toggle=$('#motionToggle');toggle.setAttribute("aria-pressed",String(motion));toggle.setAttribute("aria-label",motion?"Nonaktifkan animasi":"Aktifkan animasi");toggle.title=reduced.matches?"Animasi dibatasi perangkat":motion?"Animasi aktif":"Animasi nonaktif";toggle.disabled=false;
 toggle.title=motion?"Nonaktifkan animasi":"Aktifkan efek sentuhan";
 let enable=$('#enableTapEffect');
 if(!enable){
  enable=document.createElement("button");enable.id="enableTapEffect";enable.type="button";
  enable.className="secondary";enable.textContent="Aktifkan efek sentuhan";
  enable.addEventListener("click",()=>toggle.click());
  $('#globalEffectStatus')?.after(enable);
 }
 enable.hidden=motion;
 if(!motion){layer.getAnimations?.({subtree:true}).forEach(a=>a.cancel());owned.get(target)?.cancel();layer.replaceChildren();target.textContent="Sentuh aku"}
 const status=$('#globalEffectStatus'),off=$('#clearGlobalEffect');
 if(status){status.textContent=selection?(EFFECT_BY_ID.get(selection.id).name+" · "+(!motion?(reduced.matches?"gerakan dikurangi perangkat. Aktifkan untuk efek sentuhan saja.":"animasi nonaktif"):persisted?"aktif di semua tombol ARYANZZ":"aktif hanya di sesi ini")):"Belum ada efek tombol yang dipilih."}
 if(off)off.disabled=!selection;
}
function runPreview(fx,x,y){
 if(!allowMotion()){target.textContent="Dipilih ✓";setTimeout(()=>{target.textContent="Sentuh aku"},450);return;}
 target.textContent="Sentuh aku";
 const a=animateControl(target,fx,true);
 if(fx.path==="check"&&a){target.textContent="✓ Berhasil";a.addEventListener("finish",()=>{target.textContent="Sentuh aku"},{once:true})}
 drawParticles(fx,layer,x,y,Number($('#intensity').value),false);
}
function choose(e,apply=false){
 active=e;
 if(apply){cancelEffects();setSelection(e.id,Number($('#intensity').value)||2)}
 $('#activeFamily').textContent=e.family.toUpperCase();$('#activeName').textContent=e.name;
 $('#favoriteActive').setAttribute("aria-pressed",String(favorites.has(e.id)));$('#favoriteActive').textContent=favorites.has(e.id)?"♥":"♡";
 $$('[data-effect]').forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.effect)===e.id)));
 updateStudio()
}
function filters(container,labels,get,set){container.replaceChildren(...labels.map(label=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.filter=label;b.classList.toggle("active",get()===label);b.setAttribute("aria-pressed",String(get()===label));b.addEventListener("click",()=>{set(label);[...container.children].forEach(c=>{c.classList.toggle("active",c.dataset.filter===label);c.setAttribute("aria-pressed",String(c.dataset.filter===label))})});return b}))}
function renderEffects(){
 const q=$('#effectSearch').value.trim().toLowerCase(),list=EFFECTS.filter(e=>(filter==="Semua"||e.family===filter)&&(!onlyFavorites||favorites.has(e.id))&&(e.name+" "+e.family).toLowerCase().includes(q)),frag=document.createDocumentFragment();
 for(const e of list){const b=document.createElement("button");b.type="button";b.className="effect-card";b.dataset.effect=String(e.id);b.setAttribute("aria-pressed",String(active.id===e.id));b.innerHTML='<span class="effect-sample" style="--sample:'+e.color+'" aria-hidden="true">'+e.icon+'</span><b>'+e.name+'</b><small>'+e.family+(favorites.has(e.id)?' · ♥':'')+'</small>';b.addEventListener("click",()=>{choose(e,true);runPreview(e,...center(stage))});frag.append(b)}
 $('#effectsGrid').replaceChildren(frag);$('#effectCount').textContent=list.length+" dari "+EFFECTS.length+" efek";
 if(!list.length){const p=document.createElement("p");p.className="empty";p.textContent="Tidak ada efek yang cocok.";$('#effectsGrid').append(p)}
}
filters($('#effectFilters'),["Semua",...FAMILIES.map(f=>f.name)],()=>filter,x=>{filter=x;renderEffects()});
$('#effectSearch').addEventListener("input",renderEffects);
$('#favoriteActive').addEventListener("click",()=>{favorites.has(active.id)?favorites.delete(active.id):favorites.add(active.id);saveFav();choose(active);renderEffects()});
$('#favoriteFilter').addEventListener("click",()=>{onlyFavorites=!onlyFavorites;$('#favoriteFilter').setAttribute("aria-pressed",String(onlyFavorites));renderEffects()});
$('#random').addEventListener("click",()=>{const v=EFFECTS.filter(e=>e.id!==active.id);choose(v[Math.floor(Math.random()*v.length)],true);runPreview(active,...center(stage))});
$('#replay').addEventListener("click",()=>runPreview(active,...center(stage)));
$('#intensity').addEventListener("change",()=>{if(selection)setSelection(selection.id,Number($('#intensity').value));updateStudio()});
$('#clearGlobalEffect')?.addEventListener("click",()=>{setSelection(null);cancelEffects();updateStudio()});
$('#motionToggle').addEventListener("click",()=>{const motion=!allowMotion();
 try{
  if(motion&&reduced.matches)localStorage.setItem(tapOverride,"1");
  else{
   localStorage.removeItem(tapOverride);
   localStorage.setItem(VISUAL_KEY,motion?"full":"reduced");
   localStorage.setItem(MOTION_KEY,motion?"1":"0");
  }
 }catch{}
 if(!motion)cancelEffects();updateStudio();
 if(motion)runPreview(active,...center(stage))});
stage.addEventListener("click",e=>{const r=stage.getBoundingClientRect(),[x,y]=e.detail===0?center(stage):[e.clientX-r.left,e.clientY-r.top];runPreview(active,x,y)});
choose(active);renderEffects();
})();
