(()=>{"use strict";
  const reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("arya-glass-bento");
  if(reduce){document.documentElement.dataset.aryaMotion="reduced";return;}
  document.documentElement.classList.add("ary-motion-ready");
  const selector=[
    ".v6-download","#allTools .v674-tools-head","#allTools .v674-tool-grid>.tool",
    ".home-shortcuts .shortcut",".ary-seo-guide-card",
    ".music-hero-copy",".music-release-card",".music-feature-grid .music-card",
    ".music-source-card",".music-install","#musicFinder .music-card",
    "#musicFinder .music-result",".music-video-result","#musicYoutubePlayer","#musicSpotifyPlayer",".ary-playlist-item",".ary-playlist-result",
    "#downloadResult .youtube-result",".content-section",".faq"
  ].join(",");
  const nodes=[...document.querySelectorAll(selector)];
  if("IntersectionObserver" in window){
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        entry.target.classList.add("ary-visible");
        observer.unobserve(entry.target);
      }
    },{threshold:.08,rootMargin:"0px 0px -28px 0px"});
    nodes.forEach((node,index)=>{
      node.classList.add("ary-reveal");
      node.style.transitionDelay=Math.min(index%6,5)*42+"ms";
      observer.observe(node);
    });
  }else nodes.forEach(node=>node.classList.add("ary-visible"));
  let pointerFrame=0,lastTarget=null,lastX=50,lastY=50;
  document.addEventListener("pointermove",event=>{
    if(event.pointerType==="touch")return;
    const target=event.target.closest(".v6-download,#allTools .tool,#musicFinder .music-card,.ary-playlist-item,.ary-seo-guide-card");
    if(!target)return;
    lastTarget=target;
    const rect=target.getBoundingClientRect();
    lastX=Math.max(0,Math.min(100,(event.clientX-rect.left)/Math.max(1,rect.width)*100));
    lastY=Math.max(0,Math.min(100,(event.clientY-rect.top)/Math.max(1,rect.height)*100));
    if(pointerFrame)return;
    pointerFrame=requestAnimationFrame(()=>{
      if(lastTarget){
        lastTarget.style.setProperty("--arya-pointer-x",lastX+"%");
        lastTarget.style.setProperty("--arya-pointer-y",lastY+"%");
        lastTarget.classList.add("arya-pointer-active");
      }
      pointerFrame=0;
    });
  },{passive:true});
  document.addEventListener("pointerout",event=>{
    const target=event.target.closest?.(".v6-download,#allTools .tool,#musicFinder .music-card,.ary-playlist-item,.ary-seo-guide-card");
    if(target&&!target.contains(event.relatedTarget))target.classList.remove("arya-pointer-active");
  },{passive:true});
  document.addEventListener("click",event=>{
    const control=event.target.closest("button,.primary,.tag,.cta,.home-link");
    if(!control||control.disabled)return;
    control.classList.remove("arya-tap");
    requestAnimationFrame(()=>control.classList.add("arya-tap"));
    window.setTimeout(()=>control.classList.remove("arya-tap"),240);
  },{passive:true});
})();