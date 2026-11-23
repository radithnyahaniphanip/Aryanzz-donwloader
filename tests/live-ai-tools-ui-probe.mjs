/* Public browser QA for all ARYANZZ AI toolbar cards and website panel
 * entrypoints. Uses Playwright to inspect/click UI only. Every /api/ai call
 * is intercepted with fixtures: ZERO real LLM, media, credit or billing calls.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {publicAiCatalog} from "../src/ai-models.js";
const source=process.env.PLAYWRIGHT_MODULE||"/tmp/aryanzz-qa/node_modules/playwright/index.mjs";
const {chromium}=await import(source.startsWith("/")?pathToFileURL(source).href:source);
const origin=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const toolsScript=readFileSync(new URL("../public/ai-tools-catalog.js",import.meta.url),"utf8");
const vm=await import("node:vm");
const registryWin={};vm.runInNewContext(toolsScript,{window:registryWin});
const known=registryWin.ARYANZZ_AI_TOOLS;
const entitlement={tier:"max",period:"yearly",active:true,testOnly:false};
const catalog=publicAiCatalog(entitlement);
const browser=await chromium.launch({headless:true});
async function check(width,height,isMobile){
 const ctx=await browser.newContext({viewport:{width,height},isMobile,hasTouch:isMobile,
  deviceScaleFactor:isMobile?2:1,serviceWorkers:"block"});
 const page=await ctx.newPage();
 // PR is still a Draft. Load its updated PWA/media scripts for browser QA,
 // rather than testing stale versions deployed on the public website.
 for(const script of ["update-manager","downloader"]){
  await page.route("**/"+script+".js?*",route=>route.fulfill({
   status:200,contentType:"application/javascript; charset=utf-8",
   body:readFileSync(new URL("../public/"+script+".js",import.meta.url),"utf8")
  }));
 }
 page.setDefaultTimeout(9000);
 const errors=[],paidAttempts=[],toolResults=[];
 page.on("pageerror",e=>errors.push(String(e.stack||e.message||e).slice(0,550)));
 await page.route("**/api/auth/guest/bootstrap",route=>route.fulfill({
  status:200,contentType:"application/json",body:JSON.stringify({ok:true,guest:true})
 }));
 await page.route("**/api/ai/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()!=="GET"){
   paidAttempts.push(url.pathname);
   return route.fulfill({status:403,contentType:"application/json",
    body:JSON.stringify({ok:false,error:"QA_BROWSER_NO_REAL_GENERATION"})});
  }
  const path=url.pathname;
  const data=path.endsWith("/status")?{
   ok:true,ready:true,providers:{auto:true,aryanzz:true,openai:false,anthropic:false,gemini:false},
   videoEnabled:true,voiceEnabled:true,musicEnabled:true,webSearchAvailable:false
  }:path.endsWith("/wallet")?{
   ok:true,balance:10000,membership:entitlement,catalog,
   moderation:{blocked:false,warnings:0,strikes:0},free:{remaining:10,max:10}
  }:path.endsWith("/threads")?{ok:true,threads:[]}
   :path.endsWith("/settings")?{ok:true,model:"hourfix",effort:"low",provider:"auto",providers:{auto:true,aryanzz:true},
    gatewayOwner:false,membership:"max"}
   :{ok:true};
  return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});
 });
 try{
  await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:90000});
  await page.locator("#url").waitFor({state:"visible",timeout:60000});
  const openAI=async()=>{
   await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
   await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:15000});
  };
  await openAI();
  await page.locator("#aryAiToolsToggle").waitFor({state:"visible",timeout:15000});
  for(let i=0;i<known.length;i++){
   const tool=known[i];
   await page.locator("#aryAiToolsToggle").click();
   await page.locator("#aryAiPlugins").waitFor({state:"visible",timeout:10000});
   const tiles=page.locator("#aryAiToolsList > button:not(.ary-ai-site-tool)");
   const count=await tiles.count();
   assert.equal(count,known.length,"AI catalog lost buttons in browser");
   const card=tiles.nth(i);
   assert.ok((await card.innerText()).includes(tool.name),"Wrong tool order "+tool.id);
   if(tool.open){
    // Navigation is a real UI action, not an AI generation or download.
    await card.click();
    await page.waitForURL(url=>url.pathname===tool.open,{timeout:15000});
    toolResults.push({id:tool.id,mode:tool.mode,behavior:"navigated",ok:true});
    await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:30000});
    await openAI();
   }else{
    await card.click();
    const selected=await page.locator("#aryAiMode").inputValue();
    const prompt=await page.locator("#aryAiPrompt").inputValue();
    const ok=selected===tool.mode&&prompt===tool.prompt;
    toolResults.push({id:tool.id,mode:tool.mode,behavior:"prompt-routing",ok,
     observedMode:selected,promptPresent:prompt.length>0});
    assert.ok(ok,"Broken AI tool button: "+tool.id+" expected "+tool.mode+" got "+selected);
   }
  }
  await page.locator("#aryAiToolsToggle").click();
  const websitePanels=await page.locator("#allTools .tool[data-panel]").evaluateAll(nodes=>[
   ...new Set(nodes.map(x=>x.dataset.panel).filter(x=>x&&x!=="aiStudio"))]);
  const siteToolCount=await page.locator("#aryAiToolsList > button.ary-ai-site-tool").count();
  assert.equal(siteToolCount,websitePanels.length,"AI toolbar omits first-party website panels");
  // Built-in tool entries were clicked one-by-one above. Inspect every
  // website panel by its actual control; log gated panels distinctly.
  const websiteTools=[];
  for(const panel of websitePanels){
   await page.evaluate(panel=>{
    const target=[...document.querySelectorAll("#allTools .tool[data-panel]")]
      .find(el=>el.dataset.panel===panel);
    target?.click();
   },panel);
   const outcome=await page.evaluate(panel=>({
    active:!!document.querySelector("#"+CSS.escape(panel)+".active"),
    found:!!document.querySelector("#"+CSS.escape(panel)),
    membershipMinimum:document.querySelector('#allTools .tool[data-panel="'+panel+'"]')?.dataset.membershipMin||null,
    authGateVisible:!!document.querySelector("#aryAuthGate:not([hidden])")
   }),panel);
   websiteTools.push({panel,...outcome});
  }
  assert.ok(websiteTools.filter(t=>!t.active).every(t=>t.found&&t.membershipMinimum),
   "A first-party website tool that is not membership-gated failed to open");
  // UI-only paid-member scenario. This overrides the local menu gate within
  // the disposable browser page; it does NOT grant any real server membership
  // or make requests to purchase/activate an account.
  await page.evaluate(()=>{
   if(!window.ARYANZZMembership?.canAccess)throw Error("Membership navigation missing");
   window.ARYANZZMembership.canAccess=()=>true;
  });
  const memberPanels=[];
  for(const panel of websitePanels){
   await page.evaluate(panel=>{
    const tile=[...document.querySelectorAll("#allTools .tool[data-panel]")]
     .find(x=>x.dataset.panel===panel);
    tile?.click();
   },panel);
   memberPanels.push({panel,active:await page.locator("#"+panel+".active").count()===1});
  }
  assert.equal(memberPanels.filter(x=>x.active).length,websitePanels.length,
   "All website tools must open under a simulated MAX membership menu gate");
  assert.equal(paidAttempts.length,0,"UI QA must never submit a paid AI request");
  const summary={viewport:width+"x"+height,publicWebsite:origin,
   aiToolRegistry:known.length,aiToolClicks:toolResults.length,
   aiToolPassed:toolResults.filter(t=>t.ok).length,aiToolFailed:toolResults.filter(t=>!t.ok),
   websitePanelButtons:websitePanels.length,websitePanelRoutesInspected:websiteTools.length,
   websitePanelActive:websiteTools.filter(t=>t.active).length,
   websitePanelMembershipGated:websiteTools.filter(t=>!t.active),
   simulatedMaxMemberPanelsOpened:memberPanels.filter(x=>x.active).length,
   simulatedMaxMemberFailures:memberPanels.filter(x=>!x.active),
   mockedApi:true,paidAiRequests:paidAttempts.length,
   pageErrors:errors.slice(0,10)};
  console.log("[ARYANZZ_BROWSER_TOOL_QA] "+JSON.stringify(summary));
  return summary;
 }finally{await ctx.close();}
}
try{
 const phone=await check(390,844,true);
 const desktop=await check(1366,900,false);
 assert.equal(phone.aiToolPassed,22);
 assert.equal(desktop.aiToolPassed,22);
 console.log("PASS all 22 ARYANZZ AI cards click/route in Android-like and desktop Chromium without paid requests");
}finally{await browser.close();}
