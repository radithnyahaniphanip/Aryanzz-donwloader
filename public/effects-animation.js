'use strict';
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
const reduced=matchMedia('(prefers-reduced-motion: reduce)');let motion=!reduced.matches&&(()=>{try{return localStorage.getItem('aryanzz:visual-effects:v1')!=='reduced'&&localStorage.getItem('aryanzz.motion.enabled.v3')!=='0'}catch{return true}})(),active=EFFECTS[0],filter='Semua',onlyFavorites=false;
let favorites=new Set();try{const stored=JSON.parse(localStorage.getItem('aryanzz-effects-favorites-v1')||'[]');if(Array.isArray(stored))favorites=new Set(stored.filter(n=>Number.isInteger(n)&&n>=1&&n<=100))}catch{}
const stage=$('#stage'),layer=$('#layer'),target=$('#target');
function saveFav(){try{localStorage.setItem('aryanzz-effects-favorites-v1',JSON.stringify([...favorites]))}catch{}}
function updateMotion(){document.body.classList.toggle('no-motion',!motion);$('#motionToggle').setAttribute('aria-pressed',String(motion));$('#motionToggle').setAttribute('aria-label',motion?'Nonaktifkan animasi':'Aktifkan animasi');$('#motionToggle').title=motion?'Animasi aktif':'Animasi nonaktif';if(!motion){layer.getAnimations({subtree:true}).forEach(a=>a.cancel());target.getAnimations().forEach(a=>a.cancel());layer.replaceChildren();target.textContent='Sentuh aku'}}
$('#motionToggle').addEventListener('click',()=>{motion=!motion&&!reduced.matches;try{localStorage.setItem('aryanzz:visual-effects:v1',motion?'full':'reduced');localStorage.setItem('aryanzz.motion.enabled.v3',motion?'1':'0')}catch{}updateMotion()});reduced.addEventListener('change',e=>{if(e.matches){motion=false;updateMotion()}});updateMotion();
function filters(container,labels,get,set){container.replaceChildren(...labels.map(label=>{let b=document.createElement('button');b.textContent=label;b.dataset.filter=label;b.classList.toggle('active',get()===label);b.setAttribute('aria-pressed',String(get()===label));b.addEventListener('click',()=>{set(label);[...container.children].forEach(c=>{c.classList.toggle('active',c.dataset.filter===label);c.setAttribute('aria-pressed',String(c.dataset.filter===label))})});return b}))}
function renderEffects(){const q=$('#effectSearch').value.trim().toLowerCase(),list=EFFECTS.filter(e=>(filter==='Semua'||e.family===filter)&&(!onlyFavorites||favorites.has(e.id))&& (e.name+' '+e.family).toLowerCase().includes(q));const frag=document.createDocumentFragment();for(const e of list){let b=document.createElement('button');b.className='effect-card';b.dataset.effect=String(e.id);b.setAttribute('aria-pressed',String(active.id===e.id));b.innerHTML='<span class="effect-sample" style="--sample:'+e.color+'" aria-hidden="true">'+e.icon+'</span><b>'+e.name+'</b><small>'+e.family+(favorites.has(e.id)?' · ♥':'')+'</small>';b.addEventListener('click',()=>{choose(e);run(e,layer,...center(stage),target);if(stage.getBoundingClientRect().bottom<0||stage.getBoundingClientRect().top>innerHeight-100)stage.scrollIntoView({behavior:motion?'smooth':'instant',block:'center'})});frag.append(b)}$('#effectsGrid').replaceChildren(frag);$('#effectCount').textContent=list.length+' dari '+EFFECTS.length+' efek';if(!list.length){let p=document.createElement('p');p.className='empty';p.textContent='Tidak ada efek yang cocok.';$('#effectsGrid').append(p)}}
function choose(e){active=e;$('#activeFamily').textContent=e.family.toUpperCase();$('#activeName').textContent=e.name;$('#favoriteActive').setAttribute('aria-pressed',String(favorites.has(e.id)));$('#favoriteActive').textContent=favorites.has(e.id)?'♥':'♡';$$('[data-effect]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.effect)===e.id)))}
filters($('#effectFilters'),['Semua',...FAMILIES.map(f=>f.name)],()=>filter,x=>{filter=x;renderEffects()});$('#effectSearch').addEventListener('input',renderEffects);
$('#favoriteActive').addEventListener('click',()=>{favorites.has(active.id)?favorites.delete(active.id):favorites.add(active.id);saveFav();choose(active);renderEffects()});$('#favoriteFilter').addEventListener('click',()=>{onlyFavorites=!onlyFavorites;$('#favoriteFilter').setAttribute('aria-pressed',String(onlyFavorites));renderEffects()});
$('#random').addEventListener('click',()=>{let v=EFFECTS.filter(e=>e.id!==active.id);choose(v[Math.floor(Math.random()*v.length)]);run(active,layer,...center(stage),target)});$('#replay').addEventListener('click',()=>run(active,layer,...center(stage),target));
const center=el=>[el.clientWidth/2,el.clientHeight/2],rand=(a,b)=>a+Math.random()*(b-a),TAU=Math.PI*2;
function particle(container,fx,x,y,size,frames,duration,delay=0){while(container.childElementCount>=145){const old=container.firstElementChild;old.getAnimations().forEach(a=>a.cancel());old.remove()}const el=document.createElement('i');el.className='fxparticle '+fx.shape;el.style.cssText='--pc:'+fx.color+';left:'+(x-size/2)+'px;top:'+(y-size/2)+'px;width:'+size+'px;height:'+size+'px';if(fx.shape==='line'){el.style.width=size*2.4+'px';el.style.height=Math.max(2,size*.15)+'px'}if(fx.shape==='mist'){el.style.opacity='.8'}container.append(el);const a=el.animate(frames,{duration,delay,easing:'linear',fill:'both'});a.onfinish=()=>el.remove();a.oncancel=()=>el.remove()}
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
function run(fx,container,x,y,button){if(!motion){if(button){button.textContent='Dipilih ✓';setTimeout(()=>{button.textContent='Sentuh aku'},450)}return}
 if(button){button.getAnimations().forEach(a=>a.cancel());button.textContent=button===target?'Sentuh aku':'Sentuh aku';const frames=fx.shape==='ui'?uiFrames[fx.path]:uiFrames.press;const a=button.animate(frames,{duration:fx.shape==='ui'?650:330,easing:'ease-in-out'});if(fx.path==='check'){button.textContent='✓ Berhasil';a.onfinish=()=>{button.textContent=button===target?'Sentuh aku':'Sentuh aku'}}}
 if(fx.shape==='ui')return;
 const intensity=Number($('#intensity').value),base=fx.shape==='ring'?7:fx.shape==='mist'?14:23,n=Math.round(base*[.65,1,1.45][intensity-1]),spread=Math.min(container.clientWidth,container.clientHeight)*.46;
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
  particle(container,{...fx,color,shape:kind},x,y,size,frames,duration+rand(-70,150),delay)
 }
}
stage.addEventListener('click',e=>{const r=stage.getBoundingClientRect(),[x,y]=e.detail===0?center(stage):[e.clientX-r.left,e.clientY-r.top];run(active,layer,x,y,target)});

choose(active);renderEffects();
