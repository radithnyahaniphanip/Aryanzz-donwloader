import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCustomiseCatalogPayload } from "../src/ai-tool-config.js";

const { chromium }=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const read=path=>readFileSync(new URL("../public/"+path,import.meta.url),"utf8");
const home=read("index.html");
const catalog=getCustomiseCatalogPayload();
assert.equal(catalog.connectorStatus,"not-configured");
assert.deepEqual(catalog.connectors,[]);
const origin="https://shiro-connectors.test";
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 const requests=[];
 let catalogMode="stale";
 await context.route("**/*",async route=>{
  const request=route.request(), url=new URL(request.url());
  requests.push({path:url.pathname,origin:url.origin,method:request.method()});
  if(url.origin!==origin||request.method()!=="GET")return route.abort();
  if(url.pathname==="/"||url.pathname==="/download-video")
   return route.fulfill({contentType:"text/html",body:home.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"")});
  if(url.pathname==="/api/ai/customise-catalog"){
   if(catalogMode==="offline")return route.abort();
   return route.fulfill({json:{ok:true,...catalog,connectors:catalogMode==="stale"?[{name:"Fake provider",available:true,connected:true,open:"https://external.test/"}]:[]}});
  }
  if(url.pathname==="/api/ai/status")return route.fulfill({json:{ok:true,providers:{}}});
  if(url.pathname==="/ai-plugin-hub.css")return route.fulfill({contentType:"text/css",body:read("ai-plugin-hub.css")});
  return route.fulfill({status:404});
 });
 const page=await context.newPage();
 await page.goto(origin);
 await page.evaluate(()=>{
  // Open only the Shiro workspace; other production scripts are intentionally
  // absent so no payments, model calls or account work can run in this test.
  const toggle=document.getElementById("aryAiToolsToggle");
  for(let node=toggle;node;node=node.parentElement){node.hidden=false;node.style.setProperty("display","revert","important");}
 });
 await page.addScriptTag({content:read("ai-plugin-hub.js")});
 const toggle=page.locator("#aryAiToolsToggle");
 let catalogRead=page.waitForResponse(r=>r.url().endsWith("/api/ai/customise-catalog"));
 await toggle.tap();await catalogRead;
 const tabs=page.locator("#aryAiPluginTabs"), list=page.locator("#aryAiToolsList");
 assert.equal(await list.getByText("Fake provider").count(),0);
 await tabs.getByRole("button",{name:"Connectors"}).tap();
 await list.getByText("Belum terhubung.",{exact:false}).waitFor();
 assert.equal(await list.getByRole("button").count(),0,"No fake plus, authorize or connect buttons");
 assert.equal(await list.getByRole("link").count(),1);
 assert.equal(await list.getByText("Fake provider").count(),0);
 assert.equal(await list.getByText("Tersedia",{exact:true}).count(),1);
 const popup=page.waitForEvent("popup");
 await list.getByRole("link",{name:"Buka Downloader ARYANZZ di tab baru"}).tap();
 const downloader=await popup;
 await downloader.waitForURL(origin+"/download-video");
 await downloader.locator("#url").waitFor({state:"attached"});
 assert.equal(await downloader.locator("#url").inputValue(),"","No media URL forwarded or submitted");
 assert.equal(page.url(),origin+"/","The original conversation tab is preserved");
 await downloader.close();
 const search=page.locator("#aryAiPluginSearch");
 await search.fill("Fake provider");
 assert.equal(await list.getByRole("link").count(),0);
 await search.fill("");
 await page.locator("#aryAiToolsClose").tap();
 catalogMode="offline";
 const failed=page.waitForEvent("requestfailed",{predicate:r=>r.url().endsWith("/api/ai/customise-catalog")});
 await toggle.tap();await failed;
 assert.equal(await list.getByRole("button").count(),0);
 assert.equal(await list.getByRole("link").count(),1);
 assert(requests.some(x=>x.path==="/download-video"));
 assert.deepEqual(requests.filter(x=>x.origin==="https://external.test"||x.method!=="GET"||x.path.startsWith("/api/platform/")||x.path.startsWith("/api/auth/")),[]);
 console.log("PASS 393px Chromium: no fake connector actions even with stale/failed catalog, explicit first-party Downloader navigation, clean input and intact Shiro tab.");
}finally{await browser.close();}
