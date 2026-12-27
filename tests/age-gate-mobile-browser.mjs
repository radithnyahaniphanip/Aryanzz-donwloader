const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
import assert from "node:assert/strict";
import {createServer} from "node:http";
import worker from "../src/index.js";
const env={AUTH_SESSION_SECRET:"age-test-secret-".repeat(4),ARYANZZ_AGE_GATE:"enabled",AUTH_DB:{prepare(){throw Error("No auth expected");}},ASSETS:{fetch:async()=>new Response("<html><h1>Fixture app home</h1></html>",{headers:{"content-type":"text/html"}})}};
let counter=0;
const server=createServer(async(q,s)=>{
 try{const chunks=[];for await(const c of q)chunks.push(c);
 const headers=new Headers(q.headers);headers.set("cf-connecting-ip","198.51.100."+((counter++%200)+1));
 const body=Buffer.concat(chunks);
 const req=new Request("http://localhost:"+server.address().port+q.url,{method:q.method,headers,...(body.length?{body}:{} )});
 const r=await worker.fetch(req,env);
 for(const [k,v] of r.headers){if(k!=="set-cookie")s.setHeader(k,v)}
 if(r.headers.has("set-cookie"))s.setHeader("set-cookie",r.headers.getSetCookie());
 s.writeHead(r.status);s.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error(e);s.writeHead(500);s.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const origin="http://localhost:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--ignore-certificate-errors"]});
try{
 for(const width of [320,360,390,768]){
  for(const age of [1,16,17,100]){
   const context=await browser.newContext({viewport:{width,height:800},hasTouch:true,isMobile:width<768,reducedMotion:"reduce"});
   const page=await context.newPage();const errors=[];page.on("pageerror",err=>errors.push(err.message));
   await page.goto(origin+"/tools/my-profile");
   assert.equal(await page.locator("#age option").count(),101);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.equal(await page.locator("#age").inputValue(),"");
   assert.equal(await page.locator("#age-fallback").isVisible(),false);
   const slider=page.getByRole("slider",{name:"Geser untuk memilih usia"});
   const submit=page.getByRole("button",{name:"Lanjutkan"});
   assert.equal(await slider.isVisible(),true);
   assert.equal(await slider.getAttribute("min"),"1");assert.equal(await slider.getAttribute("max"),"100");
   assert.equal(await page.locator("#age-value").textContent(),"—");
   assert.equal(await submit.isDisabled(),true);
   assert.equal(await page.locator("a").count(),0);
   assert.equal(await page.locator("#age-visual").getAttribute("data-stage"),"unset");
   assert.equal(await page.locator('[data-life="unset"]').evaluate(el=>getComputedStyle(el).opacity),"1");
   assert.equal(await page.locator('[data-life="unset"]').evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
   const bounds=await slider.boundingBox();await slider.tap({position:{x:Math.round(bounds.width*.75),y:Math.round(bounds.height*.5)}});
   assert.ok(Number(await slider.inputValue())>1);assert.equal(await page.locator("#age").inputValue(),await slider.inputValue());
   assert.equal(await page.getByRole("heading",{name:"Berapa usia kamu?"}).isVisible(),true);
   // Native keyboard controls select the range; no submission on change.
   await slider.focus();await slider.press("Home");
   assert.equal(await page.locator("#age").inputValue(),"1");
   assert.equal(await page.locator("#age-visual").getAttribute("data-stage"),"baby");
   assert.equal(await page.getByRole("button",{name:"Kurangi satu tahun"}).isDisabled(),true);
   await page.getByRole("button",{name:"Tambah satu tahun"}).tap();assert.equal(await slider.inputValue(),"2");
   await page.getByRole("button",{name:"Kurangi satu tahun"}).tap();assert.equal(await slider.inputValue(),"1");
   // Real range interaction exercises the full scale and portrait transitions.
   for(const [n,life] of [[4,"child"],[12,"teen"],[20,"adult"],[40,"mature"],[60,"elder"]]){
    await slider.fill(String(n));assert.equal(await page.locator("#age").inputValue(),String(n));
    assert.equal(await page.locator("#age-visual").getAttribute("data-stage"),life);
    assert.equal(await page.locator('[data-life="'+life+'"]').evaluate(el=>getComputedStyle(el).opacity),"1");
   }
   if(age===100){await slider.press("End");assert.equal(await page.getByRole("button",{name:"Tambah satu tahun"}).isDisabled(),true);}
   else if(age===1){await slider.press("Home");}
   else{await slider.fill(String(age-1));await slider.press("ArrowRight");}
   assert.equal(await page.locator("#age-value").textContent(),String(age));assert.equal(await page.locator("#age").inputValue(),String(age));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.equal(await submit.isEnabled(),true);
   await submit.tap();
   if(age<17){
    await page.getByRole("heading",{name:"Akses tidak tersedia"}).waitFor({timeout:5000});
    assert.equal(await page.getByRole("link",{name:"Hubungi dukungan"}).getAttribute("href"),"/api/maintenance/contact/whatsapp");
    await page.goto(origin+"/");await page.getByRole("heading",{name:"Akses tidak tersedia"}).waitFor({timeout:5000});
   }else{await page.getByRole("heading",{name:"Fixture app home"}).waitFor({timeout:5000});}
   assert.deepEqual(errors,[]);
   await context.close();
  }
 }
 // No-script customers retain the real select, with no default age.
 for(const age of [16,17]){
  const context=await browser.newContext({viewport:{width:360,height:800},javaScriptEnabled:false});
  const page=await context.newPage();await page.goto(origin+"/tools/my-profile");
  assert.equal(await page.locator("#age-controls").isVisible(),false);
  assert.equal(await page.locator("#age").isVisible(),true);
  assert.equal(await page.locator("#age").inputValue(),"");await page.selectOption("#age",String(age));
  await page.getByRole("button",{name:"Lanjutkan"}).click();
  await page.getByRole("heading",{name:age===16?"Akses tidak tersedia":"Fixture app home"}).waitFor({timeout:5000});
  await context.close();
 }
 console.log("Age slider mobile: 320/360/390/768 × 1/16/17/100, six portraits, keyboard/touch, reduced motion, explicit no-default declaration, and 16/17 no-JS fallback passed");
}finally{await browser.close();server.close();}
