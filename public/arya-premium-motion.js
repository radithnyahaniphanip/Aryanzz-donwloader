/* ARYANZZ Premium Motion Runtime — accessible, dynamic-content aware */
(() => {
  "use strict";
  if (window.__ARYANZZ_PREMIUM_MOTION__) return;
  window.__ARYANZZ_PREMIUM_MOTION__ = true;
  const root = document.documentElement;
  const reduceQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const isReduced = () => root.dataset.aryaEffects === "reduced" || !!reduceQuery?.matches;
  root.classList.add("arya-premium-ui");
  const selectors = [
    ".v89-welcome", ".v674-download", "#allTools .v674-tools-head",
    "#allTools .v674-tool-grid>.tool", ".home-shortcuts .shortcut",
    ".ary-seo-guide-card", ".content-section", ".faq", ".ary-playlist-item",
    ".ary-playlist-result", "#downloadResult .youtube-result",
    "#downloadResult .aryanzz-result-card", "#musicFinder .music-card",
    "#musicFinder .music-result", ".music-hero", ".music-search-panel",
    ".music-results-panel", ".music-side-panel", ".music-track", ".music-mini-player"
  ].join(",");
  let observer = null;
  function revealNodes(scope = document) {
    if (isReduced()) return;
    const nodes = [];
    if (scope.nodeType === 1 && scope.matches?.(selectors)) nodes.push(scope);
    if (scope.querySelectorAll) nodes.push(...scope.querySelectorAll(selectors));
    nodes.forEach((node, index) => {
      if (node.dataset.aryaMotionBound === "1" || node.hidden || node.closest("[hidden]")) return;
      node.dataset.aryaMotionBound = "1";
      node.classList.add("arya-motion-reveal");
      node.style.setProperty("--arya-reveal-delay", Math.min(index % 5, 4) * 46 + "ms");
      if (observer) observer.observe(node);
      else node.classList.add("arya-motion-visible");
    });
  }
  if ("IntersectionObserver" in window && !isReduced()) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("arya-motion-visible");
        observer.unobserve(entry.target);
      });
    }, {threshold: .08, rootMargin: "0px 0px -28px 0px"});
  }
  function addScrollProgress() {
    if (document.getElementById("aryaScrollProgress")) return;
    const bar = document.createElement("div");
    bar.className = "arya-scroll-progress";
    bar.id = "aryaScrollProgress";
    bar.setAttribute("aria-hidden", "true");
    bar.append(document.createElement("span"));
    document.body.append(bar);
    const fill = bar.firstElementChild;
    let pending = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      fill.style.transform = "scaleX(" + (max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0) + ")";
      pending = false;
    };
    window.addEventListener("scroll", () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(update);
    }, {passive: true});
    window.addEventListener("resize", update, {passive: true});
    update();
  }
  function ripple(event) {
    if (isReduced() || event.button !== 0) return;
    const control = event.target.closest("button,.primary,.tag,.cta,.home-link");
    if (!control || control.disabled || control.matches("[aria-disabled='true']")) return;
    const rect = control.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "arya-ripple";
    dot.style.setProperty("--arya-ripple-x", (event.clientX - rect.left) + "px");
    dot.style.setProperty("--arya-ripple-y", (event.clientY - rect.top) + "px");
    control.append(dot);
    dot.addEventListener("animationend", () => dot.remove(), {once: true});
  }
  function spotlight(event) {
    if (isReduced() || !window.matchMedia?.("(hover:hover) and (pointer:fine)")?.matches) return;
    const card = event.target.closest("#allTools .tool,.music-track,.music-card,.v6-download,.youtube-result");
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--arya-spot-x", Math.round((event.clientX - rect.left) / Math.max(1, rect.width) * 100) + "%");
    card.style.setProperty("--arya-spot-y", Math.round((event.clientY - rect.top) / Math.max(1, rect.height) * 100) + "%");
  }
  function watchBusyState() {
    const update = node => {
      if (!(node instanceof Element)) return;
      if (node.getAttribute("aria-busy") === "true" || node.matches(".loading,.is-loading,.processing")) node.classList.add("arya-is-busy");
      else node.classList.remove("arya-is-busy");
    };
    document.querySelectorAll("[aria-busy],.loading,.is-loading,.processing").forEach(update);
    const mo = new MutationObserver(records => {
      records.forEach(record => {
        if (record.type === "attributes") update(record.target);
        record.addedNodes.forEach(node => {
          if (node.nodeType !== 1) return;
          update(node);
          node.querySelectorAll?.("[aria-busy],.loading,.is-loading,.processing").forEach(update);
        });
      });
    });
    mo.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ["aria-busy","class"]});
  }
  function bindAudioState() {
    const audio = document.getElementById("musicAudio");
    if (!audio || audio.dataset.aryaMotionAudio === "1") return;
    audio.dataset.aryaMotionAudio = "1";
    const sync = () => document.body.classList.toggle("arya-music-playing", !audio.paused && !audio.ended);
    ["play","pause","ended","emptied"].forEach(type => audio.addEventListener(type, sync));
    document.addEventListener("aryanzz:music-playback-state", event => {
      const playing = event.detail?.playing === true;
      document.body.classList.toggle("arya-music-playing", playing);
    });
    sync();
  }
  function init() {
    root.classList.add("arya-premium-ready");
    revealNodes();
    addScrollProgress();
    watchBusyState();
    bindAudioState();
    document.addEventListener("click", ripple, {passive: true});
    document.addEventListener("pointermove", spotlight, {passive: true});
    if ("MutationObserver" in window) {
      let queued = false;
      const mutations = new MutationObserver(records => {
        if (queued) return;
        if (!records.some(record => record.addedNodes.length || record.type === "attributes")) return;
        queued = true;
        requestAnimationFrame(() => {
          records.forEach(record => {
            if (record.type === "attributes" && record.target instanceof Element && !record.target.closest("[hidden]")) revealNodes(record.target);
            record.addedNodes.forEach(node => { if (node.nodeType === 1) revealNodes(node); });
          });
          bindAudioState();
          queued = false;
        });
      });
      mutations.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ["hidden","class"]});
    }
    if (reduceQuery?.addEventListener) reduceQuery.addEventListener("change", event => {
      if (!event.matches) return;
      root.dataset.aryaEffects = "reduced";
      document.querySelectorAll(".arya-motion-reveal").forEach(node => node.classList.add("arya-motion-visible"));
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, {once: true});
  else init();
})();