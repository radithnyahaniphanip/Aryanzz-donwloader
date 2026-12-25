import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("../public/workspace-navigation.js",import.meta.url),"utf8");
const html=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const cardClick=source.slice(source.indexOf('const card=origin?.closest("#toolGrid .tool[data-panel]")'),source.indexOf('const navButton=origin?.closest("[data-nav]")'));
assert.match(cardClick,/if\(record\?\.panelId==="aiStudio"\)\{location\.assign\("https:\/\/shiro-aryanzz\.aryanz\.workers\.dev\/"\);return;\}/);
assert.ok(cardClick.indexOf('panelId==="aiStudio"')<cardClick.indexOf('const url="/tools/"'));
assert.match(source,/aiStudio:"shiro-aryanzz"/);assert.match(html,/id="aiStudio"/);
assert.match(html,/data-panel="aiStudio"[^>]*>[\s\S]{0,350}Buka Shiro ARYANZZ versi terbaru/);
console.log("PASS canonical Shiro launch and preserved legacy route.");
