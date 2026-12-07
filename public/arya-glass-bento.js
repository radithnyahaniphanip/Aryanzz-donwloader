/* ARYANZZ Glass Bento — shared, live user-controlled motion layer */
(()=>{"use strict";
  const EFFECTS_KEY="aryanzz:visual-effects:v1",LEGACY_KEY="aryanzz.motion.enabled.v3";
  const root=document.documentElement;
  const prefersReduced=()=>{try{return !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches}catch{return false}};
  function storedMode(){
    try{
      const visual=localStorage.getItem(EFFECTS_KEY);
      if(visual==="full"||visual==="reduced")return visual;
      const legacy=localStorage.getItem(LEGACY_KEY);
      if(legacy==="1")return "full";
      if(legacy==="0")return "reduced";
    }catch{}
    return null;
  }
  const initialMode=()=>storedMode()||(prefersReduced()?"reduced":"full");
  const selector=[
    ".v6-download","#allTools .v674-tools-head","#allTools .v674-tool-grid>.tool",
    ".home-shortcuts .shortcut",".ary-seo-guide-card",
    ".music-hero-copy",".music-release-card",".music-feature-grid .music-card",
    ".music-source-card",".music-install","#musicFinder .music-card",
    "#musicFinder .music-result",".music-video-result","#musicYoutubePlayer","#musicSpotifyPlayer",
    ".ary-playlist-item",".ary-playlist-result","#downloadResult .youtube-result",
    ".content-section",".faq","#toolsArea>.panel.active",
    ".ary-profile2-card",".v25-profile-card",".owner-profile-card",
    ".audio-studio-panel",".image-studio-panel",".media-studio-panel"
  ].join(",");
  const pointerSelector=".v6-download,#allTools .tool,#musicFinder .music-card,.ary-playlist-item,.ary-seo-guide-card,.home-shortcuts .shortcut";
  let enabled=false,revealObserver=null,mutationObserver=null,revealIndex=0,pointerFrame=0,lastTarget=null,lastX=50,lastY=50;
  function isElement(node){return !!node&&node.nodeType===1&&typeof node.matches==="function"}
  function prepare(node){
    if(!enabled||!isElement(node)||!node.matches(selector)||node.classList.contains("ary-reveal"))return;
    node.classList.add("ary-reveal");
    node.style.setProperty("--arya-reveal-delay",(revealIndex++%6)*42+"ms");
    if(revealObserver)revealObserver.observe(node);else node.classList.add("ary-visible");
  }
  function collect(scope){
    if(!enabled||!scope)return;
    if(isElement(scope))prepare(scope);
    scope.querySelectorAll?.(selector).forEach(prepare);
  }
  function enable(){
    if(enabled)return;
    enabled=true;revealIndex=0;
    root.classList.add("arya-glass-bento","ary-motion-ready");
    if("IntersectionObserver" in window){
      revealObserver=new IntersectionObserver(entries=>{
        for(const entry of entries){
          if(!entry.isIntersecting)continue;
          entry.target.classList.add("ary-visible");
          revealObserver?.unobserve(entry.target);
        }
      },{threshold:.08,rootMargin:"0px 0px -28px 0px"});
    }
    collect(document);
    if("MutationObserver" in window&&document.body){
      mutationObserver=new MutationObserver(records=>{
        for(const record of records)for(const node of record.addedNodes)collect(node);
      });
      mutationObserver.observe(document.body,{childList:true,subtree:true});
    }
  }
  function disable(){
    if(!enabled){root.classList.remove("ary-motion-ready");return}
    enabled=false;root.classList.remove("ary-motion-ready");
    mutationObserver?.disconnect();mutationObserver=null;
    revealObserver?.disconnect();revealObserver=null;
    document.querySelectorAll(".ary-reveal").forEach(node=>{
      node.classList.remove("ary-reveal","ary-visible");
      node.style.removeProperty("--arya-reveal-delay");
    });
    document.querySelectorAll(".arya-pointer-active,.arya-tap").forEach(node=>node.classList.remove("arya-pointer-active","arya-tap"));
  }
  function applyMode(mode){if(mode==="full")enable();else disable()}
  root.classList.add("arya-glass-bento");
  applyMode(initialMode());
  window.addEventListener("arya:effects-change",event=>applyMode(event.detail?.mode||initialMode()));
  window.addEventListener("storage",event=>{
    if(event.key===EFFECTS_KEY||event.key===LEGACY_KEY)applyMode(initialMode());
  });
  const motionPreference=window.matchMedia?.("(prefers-reduced-motion: reduce)");
  motionPreference?.addEventListener?.("change",()=>{
    if(!storedMode())applyMode(initialMode());
  });
  document.addEventListener("pointermove",event=>{
    if(!enabled||event.pointerType==="touch"||!isElement(event.target))return;
    const target=event.target.closest(pointerSelector);if(!target)return;
    lastTarget=target;const rect=target.getBoundingClientRect();
    lastX=Math.max(0,Math.min(100,(event.clientX-rect.left)/Math.max(1,rect.width)*100));
    lastY=Math.max(0,Math.min(100,(event.clientY-rect.top)/Math.max(1,rect.height)*100));
    if(pointerFrame)return;
    pointerFrame=requestAnimationFrame(()=>{
      if(enabled&&lastTarget){
        lastTarget.style.setProperty("--arya-pointer-x",lastX+"%");
        lastTarget.style.setProperty("--arya-pointer-y",lastY+"%");
        lastTarget.classList.add("arya-pointer-active");
      }
      pointerFrame=0;
    });
  },{passive:true});
  document.addEventListener("pointerout",event=>{
    if(!enabled||!isElement(event.target))return;
    const target=event.target.closest(pointerSelector);
    if(target&&!target.contains(event.relatedTarget))target.classList.remove("arya-pointer-active");
  },{passive:true});
  document.addEventListener("click",event=>{
    if(!enabled||!isElement(event.target))return;
    const control=event.target.closest("button:not(:disabled),a[href],[role='button']");
    if(!control)return;
    control.classList.remove("arya-tap");
    requestAnimationFrame(()=>{if(enabled)control.classList.add("arya-tap")});
    window.setTimeout(()=>control.classList.remove("arya-tap"),260);
  },{passive:true});
})();