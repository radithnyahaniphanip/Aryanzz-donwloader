/* Kenney Interface Sounds click_003.wav (CC0 1.0). Source and license in assets/ui. */
(() => {
  "use strict";
  const key="aryanzz:tool-click-sfx:v1";
  let enabled=true;
  try { enabled=localStorage.getItem(key)!=="off"; } catch {}
  let player=null,last=0,toggle=null;
  const selector="#toolGrid .tool,#aryLocalToolGrid button,#allTools [data-lab-id],#allTools [data-tool-route],#toolbox100 [data-tool-id],#v1LightTools [data-v1lt-open],#toolsArea .ary-tools-back,nav.nav [data-nav]";
  function update(){
    if(toggle){toggle.setAttribute("aria-pressed",String(enabled));toggle.textContent=enabled?"Suara klik: Aktif":"Suara klik: Mati";}
  }
  function mount(){
    const actions=document.querySelector("#aryaEffectsControl .arya-effects-actions");
    if(!actions||document.getElementById("aryToolClickSfx"))return false;
    toggle=document.createElement("button");toggle.type="button";toggle.id="aryToolClickSfx";
    toggle.setAttribute("aria-label","Suara klik alat");
    toggle.addEventListener("click",()=>{
      enabled=!enabled;
      try{localStorage.setItem(key,enabled?"on":"off")}catch{}
      if(!enabled&&player){player.pause();player.currentTime=0;}
      update();
    });
    actions.append(toggle);update();return true;
  }
  document.addEventListener("click", e=>{
    if(!enabled||!e.isTrusted||e.defaultPrevented||document.hidden||e.button>0)return;
    const target=e.target instanceof Element?e.target.closest(selector):null;
    if(!target||target.matches(":disabled,[aria-disabled='true']")||target.closest("[inert],[hidden]"))return;
    const now=performance.now();if(now-last<100)return;last=now;
    try{
      if(!player){player=new Audio("/assets/ui/tool-click.wav");player.preload="none";player.volume=.16;}
      player.currentTime=0;
      const p=player.play();if(p?.catch)p.catch(()=>{});
    }catch{}
  },true);
  window.addEventListener("storage",e=>{if(e.key===key){enabled=e.newValue!=="off";update();}});
  const boot=()=>{if(mount())return;const observer=new MutationObserver(()=>{if(mount())observer.disconnect()});observer.observe(document.body,{childList:true,subtree:true});setTimeout(()=>observer.disconnect(),8000);};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();
