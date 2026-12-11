import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const origin="http://127.0.0.1:8277", assets=new URL("../public/",import.meta.url);
const markup=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
 <link rel="stylesheet" href="/theme-studio.css"><link rel="stylesheet" href="/arya-v3-studio.css">
 <body class="arya-v3-studio"><main id="home"><div class="v674-download">
 <div class="v736-platform-search-heading"><label class="v736-platform-search-label">CARI PLATFORM</label></div>
 <button class="v736-platform">YouTube</button><button class="v736-platform active">Semua video</button>
 </div></main><div id="toolsArea"><div id="allTools"><section class="ary-catalog-card ary-cover-tile">Kompres gambar</section></div></div>
 <div id="colorStudio"><div class="ary-theme-presets"><button data-theme-preset="midnight"><i></i><span>Midnight</span></button></div>
 <input id="aryThemeAccent" type="color"><input id="aryThemeBackground" type="color"><input id="aryThemeSurface" type="color">
 <button id="aryThemeApply">Terapkan</button><button id="aryThemeReset">Kembalikan warna awal</button>
 <p id="aryThemeStatus" role="status"></p></div><script src="/theme-studio.js"></script>`;
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:390,height:850},hasTouch:true,isMobile:true});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin)return route.abort();
  const body=u.pathname==="/"?markup:readFileSync(new URL(u.pathname.slice(1),assets));
  return route.fulfill({body,contentType:u.pathname==="/"?"text/html; charset=utf-8":u.pathname.endsWith(".css")?"text/css":"application/javascript"});
 });
 await page.goto(origin);
 const select=page.getByLabel("Warna tampilan");
 const background=async(selector,rgb)=>page.waitForFunction(({selector,rgb})=>{
  const el=document.querySelector(selector);
  return !!el&&getComputedStyle(el).backgroundColor===rgb;
 },{selector,rgb});
 await select.waitFor();
 assert.equal(await select.locator("option:not([disabled])").count(),7);
 assert.equal(await select.inputValue(),"midnight");
 for(const [name,rgb] of [["ocean","rgb(18, 30, 48)"],["violet","rgb(33, 26, 43)"],["slate","rgb(29, 32, 39)"],["ember","rgb(40, 28, 20)"],["rose","rgb(42, 26, 38)"]]){
  await select.selectOption(name);
  await background(".v736-platform:not(.active)",rgb);
  await background(".ary-catalog-card",rgb);
  assert.equal(await page.locator('[data-theme-preset="'+name+'"]').getAttribute("aria-pressed"),"true");
 }
 await page.reload();
 assert.equal(await select.inputValue(),"rose");
 for(const [key,color] of [["Accent","#e4b4fd"],["Background","#10101b"],["Surface","#251e31"]]) await page.locator("#aryTheme"+key).fill(color);
 await page.getByRole("button",{name:"Terapkan",exact:true}).tap();
 assert.equal(await select.inputValue(),"");
 await background(".v736-platform:not(.active)","rgb(37, 30, 49)");
 await page.locator("#aryThemeSurface").fill("#ffffff");
 await page.getByRole("button",{name:"Terapkan",exact:true}).tap();
 assert.match(await page.getByRole("status").textContent(),/Kontras terlalu rendah/);
 await page.reload();
 assert.equal(await page.locator("#aryThemeSurface").inputValue(),"#251e31");
 await page.getByRole("button",{name:"Kembalikan warna awal"}).tap();
 assert.equal(await select.inputValue(),"midnight");
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);
 console.log("PASS: seven mobile palettes, platform and tool-card recolor, custom safety, reset and persistence.");
}finally{await browser.close();}
