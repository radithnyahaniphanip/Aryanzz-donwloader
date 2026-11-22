import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
const path=name=>new URL("../"+name,import.meta.url);
const read=name=>readFileSync(path(name),"utf8");
const html=read("public/index.html");
const sw=read("public/sw.js");
const test=read("tests/native-apify-remotion-regression.mjs");
const live=read("tests/live-browser-compatibility.mjs");
const guides=read("public/workspace-guides.js");
const tools=read("public/toolbox-100.js");
for(const path of ["public/tool-video-guides.js","public/tool-video-guides.css"]){
 assert.equal(existsSync(new URL("../"+path,import.meta.url)),false,
  "Deleted automatic tutorial module must be physically absent: "+path);
}
for(const s of [html,sw]){
 assert.doesNotMatch(s,/tool-video-guides\.(?:css|js)/,
  "Do not load or precache automatic tool tutorial files");
 assert.doesNotMatch(s,/ary-tool-video-button|▶ Tonton cara pakai/,
  "Global page and PWA cache must not reference removed buttons");
}
assert.match(html,/id="history"/,"Pustaka must stay present");
assert.match(html,/id="membership"/,"Membership must stay present");
assert.match(html,/id="toolsArea"/,"Pusat Alat must stay present");
assert.match(html,/data-guide-open="all"/,"Separate optional Pusat Panduan Interaktif remains");
assert.match(guides,/Pusat Panduan Interaktif/,"Guide hub functionality remains usable");
assert.match(tools,/100 Tools Lab/,"All 100 tools stay usable");
assert.doesNotMatch(test,/read\("public\/tool-video-guides\.js"\)/,
 "Regression test must not import removed tutorial source");
assert.match(live,/Pustaka must not show Tonton cara pakai/);
assert.match(live,/legacy automatic tutorial controller is still mounted/);
console.log("Automatic Tonton cara pakai button removed globally, including every tool and Pustaka; independent tools and guide hub remain.");