import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const pages=[
  "public/index.html","public/download-mp3.html","public/download-video.html",
  "public/download-gambar.html","public/panduan.html","public/youtube-app.html",
  "public/aryanzz-music-privacy.html","public/aryanzz-tube-privacy.html"
];
for(const path of pages){
  const html=read(path);
  assert.ok(html.includes("/arya-glass-bento.css?v=__ARYANZZ_VERSION__"),path+" must load the glass bento stylesheet.");
  assert.ok(html.includes("/arya-glass-bento.js?v=__ARYANZZ_VERSION__"),path+" must load the motion layer.");
}
const css=read("public/arya-glass-bento.css");
const motion=read("public/arya-glass-bento.js");
const sw=read("public/sw.js");
assert.ok(css.includes("backdrop-filter:blur(20px) saturate(145%)")
  &&css.includes("feTurbulence")&&css.includes("#allTools .v674-tool-grid")
  &&css.includes("#musicFinder .music-grid")&&css.includes(".v6-download")
  &&css.includes(".v674-tool-filters")&&css.includes(".nav")
  &&css.includes("@media(max-width:560px)"),
  "Glassmorphism, grain, responsive bento layouts, downloader navigation and music cards must be styled.");
assert.ok(css.includes("prefers-reduced-motion:reduce")&&css.includes(".arya-tap")
  &&css.includes(".arya-pointer-active"),
  "Motion must respect reduced-motion preferences and include safe micro-interactions.");
assert.ok(motion.includes("IntersectionObserver")&&motion.includes("prefers-reduced-motion")
  &&motion.includes("requestAnimationFrame")&&motion.includes(".v6-download"),
  "The shared motion layer must use accessible reveal animations and efficient pointer updates.");
assert.ok(sw.includes("/arya-glass-bento.css?v=__ARYANZZ_VERSION__")
  &&sw.includes("/arya-glass-bento.js?v=__ARYANZZ_VERSION__"),
  "The new visual assets must be included in the PWA shell cache.");
console.log("PASS ARYANZZ glass bento UI, grain texture, glassmorphism, responsive layouts, accessible motion and PWA cache.");
