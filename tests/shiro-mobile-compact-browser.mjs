import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const read=name=>readFileSync("public/"+name,"utf8");
const html=read("index.html");
const start=html.indexOf('<section class="panel card ary-ai-studio-panel"');
const end=html.indexOf('<section class="panel card ary-world-chat"',start);
assert.ok(start>=0&&end>start);
const studio=html.slice(start,end).replace('aria-labelledby="aryAiTitle" hidden','aria-labelledby="aryAiTitle"');
const styles=["desktop-workspace.css","ai-studio.css","ai-plugin-hub.css","ai-composer-plus.css"].map(read).join("\n");
const scripts=["ai-plugin-hub.js","ai-composer-plus.js"];
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,393]){
  const page=await browser.newPage({viewport:{width,height:760},isMobile:true,hasTouch:true});
  let state={activeSkills:[],customSkills:[],activeAssistant:null,memory:{enabled:false,items:[]}};
  let writes=0;
  const skills=Array.from({length:7},(_,i)=>({
    id:"fixture_"+i,name:"Skill "+(i+1),description:"Fixture",
    source:"https://github.com/owner/repo/blob/"+"a".repeat(40)+"/SKILL.md",sourceLabel:"Fixture"
  }));
  await page.route("**/*",async route=>{
   const request=route.request();
   const path=new URL(request.url()).pathname;
   if(path==="/fixture")return route.fulfill({status:200,contentType:"text/html",body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+styles+
    '</style>'+studio+'<script>window.aryanzzAuthUser={id:"fixture-signed-in"};</script>'+
    scripts.map(name=>'<script src="/'+name+'"></script>').join("")});
   if(scripts.some(name=>path==="/"+name))return route.fulfill({contentType:"text/javascript",body:read(path.slice(1))});
   if(path==="/api/ai/tools/skills"){
    if(request.method()==="POST"){state=request.postDataJSON();writes++;}
    return route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,state,skills})});
   }
   const json=path==="/api/ai/customise-catalog"?{ok:true,connectors:[],sections:[
    {id:"discover",label:"Discover"},{id:"connectors",label:"Connectors"},{id:"skills",label:"Skills"}]
   }:{ok:true,providers:{}};
   return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(json)});
  });
  await page.goto("http://shiro.invalid/fixture",{waitUntil:"load"});
  await page.locator("#aryAiBalance").evaluate(el=>{el.textContent="1234567";});
  const dimensions=await page.locator(".ary-ai-topbar").evaluate(bar=>{
   const box=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
   const title=bar.querySelector("#aryAiTitle");
   return {head:box(bar),title:box(title),credit:box(bar.querySelector(".ary-ai-credit-pill")),
    full:title.scrollWidth<=title.clientWidth, controls:[...bar.querySelectorAll("button")].map(box)};
  });
  assert.ok(dimensions.full, width+" full title label");
  assert.ok(dimensions.title.bottom<=dimensions.credit.top,width+" no credit/title collision");
  assert.ok(dimensions.credit.right<=dimensions.head.right,width+" credit stays in header");
  for(const r of dimensions.controls){
   assert.ok(r.width>=44&&r.height>=44,width+" touch targets are at least 44px");
   assert.ok(r.left>=dimensions.head.left&&r.right<=dimensions.head.right,width+" control stays in header");
  }
  await page.locator("#aryAiComposerPlus").tap();
  await page.locator("#aryAiPlusPlugin").tap();
  await page.getByRole("button",{name:"Skills",exact:true}).first().tap();
  const rows=page.locator("[data-builtin-skill]");
  await rows.nth(6).waitFor({state:"visible"});
  assert.equal(await rows.count(),7);
  assert.equal(await page.locator(".ary-skill-source").count(),0);
  assert.equal(await page.getByText(/Isi perintah/).count(),0);
  for(let index=0;index<7;index++){
   const id="fixture_"+index;
   await rows.nth(index).tap();
   await page.locator('[data-builtin-skill="'+id+'"][aria-pressed="true"]').waitFor();
   assert.deepEqual(state.activeSkills,[id]);
   if(index===0){
    await rows.nth(index).focus();
    await page.keyboard.press("Enter");
   }else await rows.nth(index).tap();
   await page.locator('[data-builtin-skill="'+id+'"][aria-pressed="false"]').waitFor();
   assert.deepEqual(state.activeSkills,[]);
  }
  assert.equal(writes,14);
  await page.locator("#aryAiToolsClose").tap();
  await page.locator("#aryAiComposerPlus").tap();
  await page.locator("#aryAiPlusThink").tap();
  const choices=page.locator(".ary-ai-effort-option");
  assert.ok(await choices.count()>=7);
  assert.equal(await choices.locator("small").count(),0);
  assert.ok(await choices.nth(1).isDisabled(),"premium closed on unknown wallet");
  await page.evaluate(()=>{
   window.ARYANZZAiWalletReady=true;
   document.querySelector("#aryAiEffort").options[1].disabled=false;
   window.dispatchEvent(new Event("aryanzz:ai-wallet-updated"));
  });
  await choices.nth(1).tap();
  assert.equal(await choices.nth(1).getAttribute("aria-pressed"),"true");
  console.log(width+"px Shiro: header bounds and taps, seven signed-in skill toggles, and wallet-conditioned effort UI passed");
  await page.close();
 }
}finally{await browser.close();}
