import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html=readFileSync("public/index.html","utf8");
const css=readFileSync("public/brand-system.css","utf8");
const favicon=readFileSync("public/favicon.svg","utf8");
const og=readFileSync("public/og-cover.svg","utf8");
const downloader=readFileSync("public/downloader.js","utf8");
const sw=readFileSync("public/sw.js","utf8");
const manifest=JSON.parse(readFileSync("public/manifest.webmanifest","utf8"));
assert.ok(html.includes('href="/brand-system.css?v=__ARYANZZ_VERSION__"'),"Premium design system must be loaded by the homepage");
assert.ok(html.indexOf('href="/brand-system.css')>html.indexOf('href="/brand-polish.css'),"Design system must load after legacy brand styles");
assert.ok(html.includes("Semua berawal")&&html.includes("dari satu tautan"),"Homepage must use approved ARYANZZ V2 hero copy");
assert.ok(html.includes('class="logo v674-logo" aria-hidden="true"><img src="/favicon.svg?v=aryanzz-mark-20261128-2"')&&html.includes('class="v89-welcome-mark" id="aryHeroReplay"')&&html.includes('src="/favicon.svg?v=aryanzz-mark-20261128-2"'),"Header and hero must use the refreshed unified SVG brand symbol");
assert.ok(css.includes("#downloadResult .youtube-result{")&&css.includes("width:100%!important"),"Download result must use the full available content width");
assert.ok(css.includes(".ary-tiktok-player")&&css.includes("--ary-tiktok-aspect")&&css.includes("aspect-ratio:var(--ary-tiktok-aspect,9/16)"),"TikTok video preview layout keeps intrinsic sizes with a portrait fallback");
assert.ok(downloader.includes("Number(preview.videoWidth)")&&downloader.includes("preview.style.aspectRatio"),"Native preview must size itself from its actual decoded dimensions");
assert.ok(css.includes(".ary-player-status")&&css.includes(".ary-player-note"),"TikTok preview status must use calm informational styling");
assert.ok(css.includes("#toolsArea #allTools .tool")&&css.includes(".nav button.active"),"Tools cards and main navigation must share the new visual system");
assert.ok(favicon.includes("ARYANZZ")&&favicon.includes("linearGradient"),"Favicon must contain the new original gradient monogram");
assert.ok(og.includes("DIGITAL WORKSPACE")&&og.includes("ARYANZZ"),"Social preview artwork must match the new ARYANZZ brand");
assert.ok(downloader.includes('make("div","ary-video-preview-wrap ary-tiktok-player")'),"Native TikTok player must use redesigned responsive wrapper");
assert.ok(downloader.includes("File asli belum dapat diverifikasi.")&&downloader.includes("previewWrap.remove()"),"Unavailable sources must have a compact notice rather than an empty player");
assert.ok(downloader.includes("playerClock(preview.duration)"),"Native media duration is read from playback metadata");
assert.ok(sw.includes("/brand-system.css?v=__ARYANZZ_VERSION__"),"New design stylesheet must be included in service-worker shell cache");
assert.equal(manifest.theme_color,"#090a10","PWA theme must match refreshed dark visual identity");
console.log("ARYANZZ premium visual-system smoke test passed.");

const identityCss=readFileSync("public/workspace-identities.css","utf8");
const toolThemes=["avatar","speed","checker","camera","bypass","queue","photo","developer","chatmock","theme","music","audio","media","gradient","document","qr","security","hash"];
const headerArt=new Set();
for(const theme of toolThemes){
 const signature=identityCss.split('\n').find(line=>line.startsWith('#toolsArea[data-ary-tool-theme="'+theme+'"]{--workspace-header-bg:'));
 assert.ok(signature,"Distinct dedicated header treatment missing for "+theme);
 const bg=signature.slice(signature.indexOf('--workspace-header-bg:')+22,signature.indexOf(';--workspace-header-radius:'));
 assert.ok(bg.length>20,"Header scenery must be defined for "+theme);headerArt.add(bg);
}
assert.equal(headerArt.size,toolThemes.length,"Each header must have a different scenic visual signature");
assert.ok(identityCss.includes('#toolsArea[data-view="tool"][data-ary-tool-theme]:not([data-ary-tool-theme="shiro"]):not([data-ary-tool-theme="motion"])'),"Preserve existing Shiro and Creator Studio treatment");
assert.ok(identityCss.includes('animation:var(--workspace-reveal,aryStageReveal)')&&identityCss.includes('@media(prefers-reduced-motion:reduce)')&&identityCss.includes('width:min(92px,32vw)'),"Motion and mobile sizing are scoped to dedicated tools");
console.log("Dedicated tool identities: 18 distinct header designs, scoped entry motion, responsive artwork.");

const sageBlock=identityCss.slice(identityCss.indexOf("/* Sage-era tool shells"));
const sageColors=[...sageBlock.matchAll(/--ary-identity-surface:(#[a-f0-9]{6});--ary-identity-accent:/g)].map(m=>m[1]);
assert.equal(sageColors.length,39,"All 39 tool presentations receive an eye-comfortable color; personal/held surfaces use their own modules.");
assert.equal(new Set(sageColors).size,39);
assert.ok(sageColors.every(hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return b>g&&g>r&&b>=55;}),"Navy-blue tool surfaces retain a cool hue.");
assert.ok(sageBlock.includes("--ary-design-bg-a:var(--ary-identity-surface)!important")&&sageBlock.includes("#toolsArea#toolsArea"),"Override the prior navy gradient at the actual tool root.");
console.log("Classic blue tool workspace color and scope regression passed.");
