import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const html=await readFile(new URL("../public/index.html",import.meta.url),"utf8");
const css=await readFile(new URL("../public/modern-home.css",import.meta.url),"utf8");
const downloader=await readFile(new URL("../public/downloader.js",import.meta.url),"utf8");
const modeController=await readFile(new URL("../public/v674.js",import.meta.url),"utf8");

assert.ok(html.includes('<link rel="stylesheet" href="/modern-home.css?v=1.2">'),
  "The new home stylesheet must be loaded from the existing public page.");
assert.ok(html.indexOf('/modern-home.css?v=1.2')>html.lastIndexOf('<link rel="stylesheet"'),
  "The home refresh must load after legacy styles so the new design wins the cascade.");
for(const id of ["downloadLinkMode","downloadTitleMode","downloadPlaylistMode","platformPicker","url","analyze","titleSearch","titleSearchBtn","playlistModePanel","downloadResult"]){
  assert.match(html,new RegExp('id="'+id+'"'),"Existing downloader control must remain in the DOM: "+id);
}
for(const selector of [
  "#home .v89-welcome",
  "#home .v674-download",
  "#home .v674-mode-switch",
  "#home #platformPicker.v736-platforms",
  "#home #linkModePanel .v674-input-row",
  "#home .home-shortcuts",
  "#home .ary-seo-guides",
  "@media(max-width:560px)",
  "@media(prefers-reduced-motion:reduce)"
]){
  assert.ok(css.includes(selector),"The premium responsive design must include "+selector);
}
assert.ok(css.includes("grid-template-columns:repeat(3,minmax(0,1fr))"),
  "The three downloader modes must be presented as equal tabs.");
assert.ok(css.includes("grid-template-columns:repeat(4,minmax(0,1fr))!important"),
  "The platform picker must remain readable on mobile.");
assert.ok(css.includes('#home .v674-download[data-mode="link"] #platformPicker.v736-platforms')&&
  css.includes("grid-template-columns:repeat(6,minmax(0,1fr))!important"),
  "The new desktop grid must override the legacy seven-column V1 selector.");

assert.ok(css.includes("body #home>.v89-welcome")&&css.includes("min-height:218px!important")&&
  css.includes("body #home .v674-download .v674-mode-switch button.active")&&
  css.includes("body #home .v674-download .v736-platform[aria-pressed=\"true\"]"),
  "The final cascade must override older high-specificity purple theme rules.");

assert.ok(modeController.includes('$("downloadLinkMode")')&&
  modeController.includes('$("downloadTitleMode")')&&
  modeController.includes('$("platformPicker")')&&
  downloader.includes("function downloadSelfHostedFile"),
  "The visual refresh must preserve the existing downloader mode controllers.");
console.log("PASS ARYANZZ premium home design: responsive visual layer added without removing downloader controls.");
