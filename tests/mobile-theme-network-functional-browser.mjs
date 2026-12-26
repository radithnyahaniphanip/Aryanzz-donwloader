import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,cpSync,mkdirSync,mkdtempSync,rmSync} from "node:fs";
import {resolve,extname} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
const root=fileURLToPath(new URL("../",import.meta.url)), src=resolve(root,"public");
const temp=mkdtempSync(resolve(tmpdir(),"aryanzz-mobile-theme-"));
let server,browser;
try {
  cpSync(src,resolve(temp,"public"),{recursive:true});
  mkdirSync(resolve(temp,"src"));
  for(const f of ["src/index.js","package.json","wrangler.toml"])cpSync(resolve(root,f),resolve(temp,f));
  execFileSync(process.execPath,[resolve(root,"scripts/build-version.mjs")],{cwd:temp,env:{...process.env,GITHUB_ACTIONS:"true",GITHUB_RUN_NUMBER:"9788",GITHUB_SHA:"eab7c7cfbd21a8f8f64376726f5a09ccc76ec6b6"},stdio:"inherit"});
  const built=resolve(temp,"public"), manifest=JSON.parse(readFileSync(resolve(built,"release-manifest.json"),"utf8"));
  for(const f of ["index.html","download-video.html","download-mp3.html","download-gambar.html","panduan.html"]){
    const html=readFileSync(resolve(built,f),"utf8");
    assert.match(html,/data-ary-release-theme="arya-glass-bento.css"/);
    assert.doesNotMatch(html,/href="\/arya-glass-bento.css\?/);
    if(f==="index.html"){assert.match(html,/data-ary-release-theme="ary-neutral-surfaces.css"/);assert.doesNotMatch(html,/href="\/ary-neutral-surfaces.css\?/);}
  }
  let baseline=false, failTheme=false, rejectCount=0, documents=0;
  const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml",".webp":"image/webp",".json":"application/json"};
  const guest={id:"ARY-FIXTURE123",role:"guest",guest:true,fullName:"Fixture"};
  server=createServer((req,res)=>{
    const path=new URL(req.url,"http://localhost").pathname;
    if(path.startsWith("/api/")){
      let d={ok:true,items:[],results:[]};
      if(path==="/api/auth/config")d={ok:true,ready:true,loginReady:true,registrationReady:true,captchaRequired:false};
      if(path==="/api/auth/me"||path==="/api/auth/guest/bootstrap")d={ok:true,user:guest};
      if(path==="/api/security/status")d={ok:true,security:{active:true,events:{}}};
      res.writeHead(200,{"content-type":"application/json"});return res.end(JSON.stringify(d));
    }
    if(path==="/ary-neutral-surfaces.css"||path==="/arya-glass-bento.css"){
      if(failTheme){rejectCount++;res.writeHead(503,{"content-type":"text/plain","cache-control":"no-store"});return res.end("simulated weak-network CSS error");}
    }
    let name=path==="/"||path.startsWith("/tools")?"index.html":path.slice(1);
    if(["panduan","download-video","download-mp3","download-gambar"].includes(name))name+=".html";
    if(name==="index.html")documents++;
    try {
      const bytes=readFileSync(resolve(baseline?src:built,name));
      res.writeHead(200,{"content-type":mime[extname(name)]||"application/octet-stream","cache-control":"no-store"});res.end(bytes);
    } catch {res.writeHead(404);res.end();}
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const base="http://127.0.0.1:"+server.address().port;
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  async function make(width){
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,serviceWorkers:"block"});
    await ctx.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await ctx.addInitScript(()=>localStorage.setItem("aryanzz.public.guest.id.v1","ARY-FIXTURE123"));
    return ctx.newPage();
  }
  const styles=p=>p.evaluate(()=>{
    const val=(s,k)=>getComputedStyle(document.querySelector(s))[k];
    return {body:val("body","backgroundColor"),hero:val("#v89Welcome","backgroundImage"),heroText:val("#v89Welcome h1 span","color"),nav:val("nav.nav [data-nav].active","backgroundColor"),tool:val("#allTools","backgroundImage")};
  });
  const ready=async p=>{await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});};
  const home=async p=>{await p.goto(base,{waitUntil:"domcontentloaded"});await ready(p);};
  baseline=true;failTheme=true;
  const failing=await make(393);
  await home(failing);
  const legacy=await styles(failing);
  assert.notEqual(legacy.nav,"rgb(233, 190, 160)","Old build reproduces mismatched theme when CSS fails");
  console.log("REPRO missing stylesheet: ",legacy);
  assert.ok(rejectCount>=2);
  await failing.context().close();
  baseline=false;
  for(const width of [320,360,393,430,768,1440]){
    const p=await make(width);
    // Three repeated online/weak-network reloads and actual menu navigation.
    for(const drop of [true,false,true]){
      failTheme=drop;
      const priorRejects=rejectCount;
      await home(p);
      let v=await styles(p);
      assert.equal(v.body,"rgb(56, 52, 59)",width+" body");
      assert.equal(v.nav,"rgb(233, 190, 160)",width+" nav");
      assert.equal(v.heroText,"rgb(250, 244, 237)",width+" title");
      assert.match(v.hero,/rgb\(85, 70, 79\)/,width+" hero");
      assert.equal(rejectCount,priorRejects,"No theme dependency request after build");
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4),"No Home horizontal overflow");
      const loaded=documents;
      await p.waitForTimeout(500);
      assert.equal(documents,loaded,"No unsolicited reload");
      if(drop){
        await p.locator("nav.nav [data-nav='allTools']").click();
        await p.locator("#allTools.active").waitFor();
        v=await styles(p);assert.equal(v.nav,"rgb(233, 190, 160)");assert.match(v.tool,/rgba?\((82, 65, 77|69, 64, 72)/);
        await p.locator("[data-guide-open='all']").first().click();
        await p.locator("#aryGuideOverlay").waitFor();
        assert.match(await p.locator(".ary-guide-dialog").evaluate(e=>getComputedStyle(e).backgroundImage),/rgb\(81, 67, 76\)/);
        await p.locator("#aryGuideClose").click();
        assert.equal(await p.locator("#aryGuideOverlay").isVisible(),false);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4),"No catalog horizontal overflow");
      }
    }
    if(width===393){
      // The same theme must survive direct entry into each public guide.
      failTheme=true;
      for(const slug of ["download-video","download-mp3","download-gambar","panduan"]){
        await p.goto(base+"/"+slug,{waitUntil:"domcontentloaded"});
        assert.match(await p.locator(".hero").first().evaluate(e=>getComputedStyle(e).backgroundImage),/rgb\(85, 70, 80\)/);
      }
      // Preserve genuinely explicit custom theme preferences on reload.
      await home(p);
      await p.evaluate(()=>localStorage.setItem("aryanzz.theme-studio.v94",JSON.stringify({accent:"#25b9df",background:"#061521",surface:"#102b40",explicit:true})));
      await p.reload({waitUntil:"domcontentloaded"});await ready(p);
      assert.equal(await p.locator("body").getAttribute("data-ary-theme"),"custom");
    }
    console.log("PASS",width,"repeated Home, catalog, guide, intermittent CSS outage");
    await p.context().close();
  }
} finally {
  await browser?.close();
  if(server)await new Promise(r=>server.close(r));
  rmSync(temp,{recursive:true,force:true});
}
