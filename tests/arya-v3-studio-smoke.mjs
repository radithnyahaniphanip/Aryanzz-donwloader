import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html");
const css=read("public/arya-v3-studio.css");
const sw=read("public/sw.js");
const theme=read("public/theme-studio.js");
const pwa=JSON.parse(read("public/manifest.webmanifest"));
const manifest=JSON.parse(read("public/workspace-manifest.json"));
const worker=read("src/index.js");

assert.match(html,/class="[^"]*arya-v3-studio/,"The shared V3 design class must be active on the app shell.");
assert.ok(html.includes('/arya-v3-studio.css?v=__ARYANZZ_VERSION__'),"The Studio V3 stylesheet must load in the live document.");
assert.ok(html.indexOf("/arya-v3-studio.css")>html.indexOf("/arya-mythos-legend.css"),"The V3 design layer must load after legacy feature styles.");
assert.ok(sw.includes("/arya-v3-studio.css?v=__ARYANZZ_VERSION__"),"The service worker must precache the V3 design layer.");
assert.ok(manifest.sharedLayout.css.includes("/arya-v3-studio.css"),"The ownership manifest must register V3 as a shared layout layer.");
assert.equal(pwa.theme_color,"#070c09");
assert.equal(pwa.background_color,"#070c09");
assert.ok(theme.includes('midnight:{accent:"#52dfa1",background:"#070c09",surface:"#111b15"}'),"The default theme preset must use the new obsidian/emerald palette.");
assert.ok(theme.includes('borderColor:"#355844"')&&theme.includes('bgA:"#101b15"'),"Advanced design defaults must align with the refreshed palette.");

for(const selector of [
 "#home>.v674-top","#home>.v89-welcome","#home .v674-download","#home .v674-download .v736-platforms",
 "#home #downloadResult","#toolsArea #allTools","#toolsArea #allTools .ary-catalog-list",
 "#toolsArea #allTools .ary-catalog-work","#toolsArea>.panel.active",".nav",
 "#toolsArea :is(#history,#profile,#owner,#membership,#colorStudio","#toolsArea #owner","#toolsArea #membership"
])assert.ok(css.includes(selector),"Missing Studio V3 UI coverage: "+selector);
assert.ok(css.includes("@media(max-width:680px)")&&css.includes("@media(min-width:900px)"),"Mobile and desktop layouts must both be explicit.");
assert.ok(css.includes("prefers-reduced-motion")&&css.includes('data-arya-effects="reduced"'),"The new visual layer must respect device and app reduced-motion settings.");
assert.ok(css.includes("ary-tool-cover")&&css.includes("ary-catalog-work"),"The new shell must preserve the original tool cover and live workspace modules.");
assert.ok(!css.includes("@import"),"The design layer must not add an external CSS dependency.");

const homeStart=html.indexOf('<section id="home"');
const toolsStart=html.indexOf('<section id="toolsArea"');
assert.ok(homeStart>=0&&toolsStart>homeStart);
const home=html.slice(homeStart,toolsStart);
const hrefs=[...home.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
const required=[
 ["/","public/index.html"],
 ["/youtube-app.html","public/youtube-app.html"],
 ["/panduan","public/panduan.html"],
 ["/download-video","public/download-video.html"],
 ["/download-mp3","public/download-mp3.html"],
 ["/download-gambar","public/download-gambar.html"]
];
for(const [href,file] of required){
 assert.ok(hrefs.includes(href),"Missing homepage destination: "+href);
 assert.ok(existsSync(new URL("../"+file,import.meta.url)),"Missing local target for homepage destination: "+href);
}
for(const file of ["download-video.html","download-mp3.html","download-gambar.html","panduan.html","youtube-app.html","aryanzz-music-privacy.html","aryanzz-tube-privacy.html"]){
 const page=read("public/"+file);
 assert.match(page,/<body[^>]*class="[^"]*arya-v3-studio/,file+" must use the same Studio V3 shell.");
 assert.ok(page.includes('/arya-v3-studio.css?v=__ARYANZZ_VERSION__'),file+" must load the shared Studio V3 stylesheet.");
}
assert.ok(css.includes("body.arya-v3-studio .shell")&&css.includes("body.arya-v3-studio .shell :is(.content-section")&&css.includes("body.arya-v3-music-page>main")&&css.includes("body.arya-v3-studio .wrap .card"),"Standalone guides, music notice and privacy pages must all use the redesigned layout.");
assert.ok(sw.includes("/aryanzz-tube-privacy.html?v=__ARYANZZ_VERSION__"),"The second privacy page must be cached with the shared visual layer.");
for(const route of ["/youtube-app.html","/panduan","/download-video","/download-mp3","/download-gambar"])
 assert.ok(worker.includes('"'+route+'"')||worker.includes("'"+route+"'")||worker.includes(route),"The Worker should explicitly route "+route);

const toolsFeature=manifest.workspaces.tools.features.join(" ");
assert.match(toolsFeature,/109-entry searchable tools directory/);
assert.match(toolsFeature,/47 of 102 original/);
assert.match(toolsFeature,/55 original tools remain pending/);
assert.ok(manifest.sharedLayout.purpose.includes("Studio V3"),"Shared layout ownership should describe the new design system.");

console.log("PASS Studio V3 shell, mobile/desktop UI coverage, PWA cache, theme presets, and six homepage link targets.");
