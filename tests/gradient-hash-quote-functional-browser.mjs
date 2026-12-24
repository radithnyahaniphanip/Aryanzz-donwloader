import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile, mkdtemp, rm} from "node:fs/promises";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
import path from "node:path";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const folder=await mkdtemp(path.join(tmpdir(),"aryanzz-extra-tool-qa-"));
const mime={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json"};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,"http://localhost").pathname;
 if(pathname.startsWith("/api/")){res.setHeader("content-type","application/json");res.end(JSON.stringify({ok:true,items:[],data:[]}));return}
 const name=pathname==="/"||pathname.startsWith("/tools")?"index.html":pathname.slice(1),file=path.resolve(root,name);
 if(!file.startsWith(root))throw new Error();
 res.setHeader("content-type",mime[path.extname(file)]||"application/octet-stream");res.end(await readFile(file));
}catch{res.statusCode=404;res.end("not found")}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"}),page=await context.newPage();
 await page.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith("blob:")?route.continue():route.abort());
 const goto=async slug=>{
 await page.goto(base+"/tools/"+slug,{waitUntil:"domcontentloaded"});
 await page.evaluate(()=>window.aryanzzAuthReady).catch(()=>{});
 const close=page.locator("#aryAuthClose");if(await close.isVisible())await close.click();
};
 const save=async(id,name)=>{const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);const dest=path.join(folder,name);await download.saveAs(dest);assert.equal(await download.failure(),null);return dest};
 await goto("file-hash-checker");await page.locator("#hashCompute").waitFor({state:"visible"});
 const contents=Buffer.from("ARYANZZ SHA test only");
 await page.locator("#hashFile").setInputFiles({name:"known.txt",mimeType:"text/plain",buffer:contents});
 await page.locator("#hashCompute").click();
 await page.waitForFunction(()=>document.getElementById("hashOutput").value.length===64);
 assert.equal(await page.locator("#hashOutput").inputValue(),createHash("sha256").update(contents).digest("hex"));
 await page.locator("#hashAlgorithm").selectOption("SHA-512");assert.equal(await page.locator("#hashOutput").inputValue(),"");assert.equal(await page.locator("#hashCopy").isEnabled(),false);
 await page.locator("#hashCompute").click();
 await page.waitForFunction(()=>document.getElementById("hashOutput").value.length===128);
 assert.equal(await page.locator("#hashOutput").inputValue(),createHash("sha512").update(contents).digest("hex"));
 console.log("PASS File Hash Checker actual SHA-256/SHA-512 and clears stale output on change");
 await goto("gradient-studio");
 // Fixture-only entitlement mock after all API network is intercepted. No production account is modified.
 await page.waitForFunction(()=>window.ARYANZZMembership&&window.ARYANZZWorkspaceNavigation);
 await page.evaluate(()=>{window.ARYANZZMembership.canAccess=()=>true;window.ARYANZZWorkspaceNavigation.openRoute("gradient-studio","replace")});
 await page.locator("#gradientType").waitFor({state:"visible"});
 await page.locator("#gradientColor1").fill("#ff0000");await page.locator("#gradientColor2").fill("#00ff00");await page.locator("#gradientColor3").fill("#0000ff");
 await page.locator("#gradientAngle").evaluate(el=>{el.value=45;el.dispatchEvent(new Event("input",{bubbles:true}))});
 assert.match(await page.locator("#gradientCss").inputValue(),/45deg/);
 const file=await save("gradientPng","gradient.png");
 const rgba=execFileSync("ffmpeg",["-v","error","-i",file,"-f","rawvideo","-pix_fmt","rgba","-"],{maxBuffer:8*1024*1024});
 const pixel=(x,y)=>[...rgba.subarray((y*1600+x)*4,(y*1600+x)*4+4)];
 const start=pixel(1,898),end=pixel(1598,1),middle=pixel(800,450);
 assert.ok(start[0]>250&&start[1]<8&&start[2]<8,"45 degree gradient starts bottom left");
 assert.ok(end[2]>250&&end[0]<8&&end[1]<8,"45 degree gradient ends top right");
 assert.ok(middle[1]>250&&middle[0]<8&&middle[2]<8,"midpoint stop preserved");
 console.log("PASS Gradient Studio PNG matches CSS angle and all three real color stops");
 await goto("wa-quote-generator");
 await page.locator("#waqGenerate").waitFor({state:"visible"});
 // Synthetic mockup only; verify export and reset/edited-state invalidation.
 await page.locator("#waqName").fill("Test Mockup");await page.locator("#waqSize").selectOption("1:1");
 await page.locator("#waqGenerate").click();await page.locator("#waqPreview").waitFor({state:"visible"});
 const quote=await save("waqDownload","quote.png");const bytes=await readFile(quote);assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1080);
 await page.locator("#waqName").fill("Updated Mockup");assert.equal(await page.locator("#waqDownload").isEnabled(),false);
 await page.locator("#waqGenerate").click();await page.locator("#waqPreview").waitFor({state:"visible"});
 await page.locator("#waqReset").click();assert.equal(await page.locator("#waqDownload").isEnabled(),false);assert.equal(await page.locator("#waqPreview").isVisible(),false);
 await page.locator("#waqAdd").click();assert.equal(await page.locator("#waqMessages .waq-message").count(),2,"empty drafts must not disappear");
 await page.locator("#waqMessages [data-remove]").first().click();assert.equal(await page.locator("#waqMessages .waq-message").count(),1);
 console.log("PASS WA Quote actual 1080x1080 PNG, edits/reset invalidate old result and empty drafts persist");
}finally{await browser?.close();await new Promise(r=>server.close(r));await rm(folder,{recursive:true,force:true})}
