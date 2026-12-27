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

// Actual selected button effects run in the shared effects-animation.js module.
