/* Kenney Interface Sounds click_003.wav (CC0 1.0). Source and license in assets/ui. */
(() => {
  "use strict";
  const key="aryanzz:tool-click-sfx:v1";
  let enabled=true;
  try { enabled=localStorage.getItem(key)!=="off"; } catch {}
  let player=null,last=0;
  const selector="#toolGrid .tool,#aryLocalToolGrid button,#allTools [data-lab-id],#allTools [data-tool-route],#toolbox100 [data-tool-id],#v1LightTools [data-v1lt-open],#toolsArea .ary-tools-back,nav.nav [data-nav]";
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
  window.addEventListener("storage",e=>{if(e.key===key){enabled=e.newValue!=="off";}});
})();
