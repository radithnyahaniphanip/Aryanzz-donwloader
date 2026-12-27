/* Motion is controlled automatically by the device and existing accessibility
 * preference. The catalogue no longer constructs its redundant settings UI. */
(()=>{"use strict";
const KEY="aryanzz:visual-effects:v1",MOTION_KEY="aryanzz.motion.enabled.v3";
const media=window.matchMedia?.("(prefers-reduced-motion: reduce)");
function stored(){try{const v=localStorage.getItem(KEY);return v==="reduced"||(v!=="full"&&localStorage.getItem(MOTION_KEY)==="0")}catch{return false}}
let reduced=stored();
function apply(){
 const active=!reduced&&!media?.matches, mode=active?"full":"reduced";
 document.documentElement.dataset.aryaEffects=mode;
 if(document.body){document.body.dataset.aryaEffects=mode;document.body.dataset.motion=active?"on":"off";document.body.classList.toggle("ary-motion-enabled",active);document.body.classList.toggle("ary-reduced-motion",!active)}
 const motionToggle=document.getElementById("aryMotionToggle"),motionState=document.getElementById("aryMotionState");
 if(motionToggle)motionToggle.checked=!reduced;
 if(motionState)motionState.textContent=active?"Aktif":reduced?"Nonaktif":"Dibatasi perangkat";
 // No style-picker or cache/sound toggle is mounted in the catalogue.
 const host=document.getElementById("allTools");if(host)delete host.dataset.aryaToolsMotion;
 document.getElementById("aryCatalogEffects")?.remove();
 window.dispatchEvent(new Event("aryanzz:visual-effects-changed"))
}
function change(next){reduced=!!next;try{localStorage.setItem(KEY,reduced?"reduced":"full");localStorage.setItem(MOTION_KEY,reduced?"0":"1")}catch{}apply()}
function init(){reduced=stored();apply();document.addEventListener("change",e=>{if(e.target?.id==="aryMotionToggle")change(!e.target.checked)});window.addEventListener("storage",e=>{if(e.key===KEY||e.key===MOTION_KEY){reduced=stored();apply()}});media?.addEventListener?.("change",apply)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init()
})();

/* Passive, bounded click feedback. No changes to event propagation, form data,
 * navigation, account state, downloads or checkout. Existing motion preference
 * and reduced-motion OS settings remain authoritative. */
(()=>{"use strict";
 const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 const allow=()=>!reduced?.matches&&document.documentElement.dataset.aryaEffects==="full"&&document.body?.dataset.motion!=="off"&&!document.hidden;
 let overlay=null,last=0;
 const createLayer=()=>{
  if(overlay?.isConnected)return overlay;
  overlay=document.createElement("div");overlay.setAttribute("aria-hidden","true");overlay.setAttribute("data-ary-click-fx","");
  Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"2147483646",pointerEvents:"none",overflow:"hidden",contain:"strict"});
  document.body.append(overlay);return overlay;
 };
 function draw(layer,x,y,size,delay,frames,ms,bubble){
  while(layer.childElementCount>=26){const old=layer.firstElementChild;old.getAnimations?.().forEach(a=>a.cancel());old.remove()}
  const p=document.createElement("i");
  Object.assign(p.style,{position:"absolute",width:size+"px",height:size+"px",left:x-size/2+"px",top:y-size/2+"px",borderRadius:"50%",border:"1px solid #e9bea0bb",pointerEvents:"none",background:bubble?"radial-gradient(circle at 26% 23%,#fff9,transparent 26%), radial-gradient(circle at 70% 75%,#c89dbd66,transparent 70%)":"transparent",boxShadow:bubble?"inset 0 0 3px #fff6":"0 0 7px #e9bea070"});
  layer.append(p);const a=p.animate(frames,{duration:ms,delay,easing:"cubic-bezier(.19,.72,.24,1)",fill:"both"});
  a.onfinish=()=>p.remove();a.oncancel=()=>p.remove();
 }
 document.addEventListener("click",event=>{
  if(!event.isTrusted||event.button>0||!allow()||!Element.prototype.animate||performance.now()-last<85)return;
  const target=event.target instanceof Element?event.target.closest("button,a[href],[role=button],[role=tab]"):null;
  if(!target||target.matches(":disabled,[aria-disabled=true]")||target.closest("[hidden],[inert],#aryAuthGate,[role=dialog],form,[contenteditable=true]"))return;
  // Checkout, identity and other protected workflows keep their own feedback.
  if(target.closest("#membership,#profile,[data-payment],#aryAgeGate"))return;
  last=performance.now();const rect=target.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const x=event.detail?event.clientX:rect.left+rect.width/2,y=event.detail?event.clientY:rect.top+rect.height/2,l=createLayer();
  draw(l,x,y,14,0,[{opacity:.65,transform:"scale(.2)"},{opacity:0,transform:"scale(5.5)"}],380,false);
  for(let i=0;i<7;i++){const a=i*Math.PI*2/7,r=22+(i%3)*9,dx=Math.cos(a)*r,dy=Math.sin(a)*r-9;
   draw(l,x,y,5+(i%3)*3,i*10,[{opacity:.65,transform:"scale(.3)"},{opacity:.7,transform:"translate("+(dx*.55)+"px,"+(dy*.55)+"px) scale(1.1)",offset:.4},{opacity:0,transform:"translate("+dx+"px,"+(dy-8)+"px) scale(.7)"}],450+i*15,true)}
 },{capture:false,passive:true});
 window.addEventListener("aryanzz:visual-effects-changed",()=>{if(!allow()&&overlay){overlay.getAnimations?.({subtree:true}).forEach(a=>a.cancel());overlay.remove();overlay=null}});
})();
