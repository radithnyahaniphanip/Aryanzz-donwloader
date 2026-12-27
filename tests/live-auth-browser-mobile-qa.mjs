import {newEligibleContext} from "./live-age-qa-session.mjs";
/* One-shot synthetic UI QA against the public ARYANZZ website in mobile Chromium.
 * No real users, email OTP, purchases, credits, Owner privileges, or media calls.
 * Requires ARYANZZ_AUTH_BROWSER_QA=yes. Creates one QA member in D1.
 */
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
if(process.env.ARYANZZ_AUTH_BROWSER_QA!=="yes")throw Error("Explicit QA opt-in required");
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const origin=new URL(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").origin;
const rand=()=>randomBytes(16).toString("hex");
const password="Test!Qa"+rand()+"Zz1";
const newPassword="Reset!Qa"+rand()+"Zz1";
const log=(stage,message)=>console.log("[AUTH_BROWSER_QA]",stage,message);
const browser=await chromium.launch({headless:true});
const context=await newEligibleContext(browser,{
 viewport:{width:393,height:852},deviceScaleFactor:2,
 isMobile:true,hasTouch:true,locale:"id-ID",
 colorScheme:"dark",acceptDownloads:false,
});
const page=await context.newPage();
const pageErrors=[];
page.on("pageerror",error=>pageErrors.push(String(error?.name||"Error").slice(0,80)));
const apiResponse=route=>page.waitForResponse(response=>
 response.request().method()==="POST"&&new URL(response.url()).pathname==="/api/auth/"+route,
 {timeout:45000});
try{
 await page.goto(origin+"/tools/my-profile?auth-browser-qa=1",{waitUntil:"domcontentloaded",timeout:45000});
 await page.locator("#aryProfileSocial").waitFor({state:"visible",timeout:30000});
 assert.equal(await page.locator("#aryAuthGate").isVisible(),false,"Public Profile starts with social choices, not registration");
 // The explicit compatibility registration path is exercised only by QA;
 // the primary user UI stays social-first.
 await page.evaluate(()=>window.ARYANZZAccount.open("register"));
 await page.locator("#aryRegisterForm").waitFor({state:"visible",timeout:10000});
 assert.equal(await page.locator("#aryRegMethod").inputValue(),"id");
 assert.equal(await page.locator("#aryRegEmail").isVisible(),false,"ID-only signup must not require email");
 await page.waitForFunction(()=>/^ARY-[A-Z0-9]{10}$/.test(document.querySelector("#aryRegAssignedId")?.value||""),null,{timeout:20000});
 assert.equal(await page.locator("#aryRegAssignedId").getAttribute("name"),"username",
   "Password manager must pair the password with ARYANZZ ID, not the full name");
 log("opening","PASS mobile social-first Profile and explicit compatibility signup");
 const firstGuest=await page.locator("#aryRegAssignedId").inputValue();
 await page.reload({waitUntil:"domcontentloaded",timeout:45000});
 await page.waitForFunction(()=>window.aryanzzAuthUser?.role==="guest",null,{timeout:20000});
 await page.waitForFunction(()=>document.querySelector("#aryAuthGate")?.hidden===true,null,{timeout:20000});
 assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),firstGuest,
  "Returning guest must keep the exact server-backed device ID");
 log("guest-refresh","PASS returning guest ID restored without automatic signup modal");
 await page.evaluate(()=>window.ARYANZZAccount.open("register"));
 await page.locator("#aryRegisterForm").waitFor({state:"visible",timeout:10000});
 await page.waitForFunction(()=>/^ARY-[A-Z0-9]{10}$/.test(document.querySelector("#aryRegAssignedId")?.value||""),null,{timeout:16000});
 await page.locator("#aryRegName").fill("ARYANZZ MOBILE QA "+new Date().toISOString().slice(0,10));
 await page.locator("#aryRegPassword").fill(password);
 await page.locator("#aryRegPasswordConfirm").fill(password);
 const claimPending=apiResponse("guest/claim");
 await page.locator("#aryRegisterSubmit").click();
 const claim=await claimPending;
 let claimData=await claim.json().catch(()=>({}));
 assert.equal(claim.status(),200,"Real UI account activation failed: "+(claimData.code||claimData.error||claim.status()));
 await page.waitForFunction(()=>window.aryanzzAuthUser?.role==="member",null,{timeout:20000});
 const id=await page.evaluate(()=>window.aryanzzAuthUser?.id||"");
 assert.match(id,/^ARY-[A-Z0-9]{10}$/);
 log("activation","PASS ID activation via real mobile form, D1 and workerd PBKDF2");
 // Verify cookie-backed restoration through the same mobile browser and ensure
 // refresh does not reopen signup. Wallet must grant 1000 exactly once.
 await page.reload({waitUntil:"domcontentloaded",timeout:45000});
 await page.waitForFunction(()=>window.aryanzzAuthUser?.role==="member",null,{timeout:25000});
 assert.equal(await page.locator("#aryAuthGate").isVisible(),false,"A registered member must not see signup after refresh");
 const walletBefore=await page.evaluate(async()=>{const r=await fetch("/api/ai/wallet",{credentials:"same-origin"});return {status:r.status,data:await r.json()};});
 assert.equal(walletBefore.status,200,"Restored account must be able to access AI wallet");
 assert.equal(walletBefore.data.balance,1000,"Registered QA account must receive 1000 AI credits once");
 assert.equal(walletBefore.data.free.remaining,10,"Registered QA account starts with 10 free messages");
 await page.reload({waitUntil:"domcontentloaded",timeout:45000});
 await page.waitForFunction(()=>window.aryanzzAuthUser?.role==="member",null,{timeout:25000});
 const walletAgain=await page.evaluate(async()=>{const r=await fetch("/api/ai/wallet",{credentials:"same-origin"});return r.json();});
 assert.equal(walletAgain.balance,1000,"Refreshing must never grant duplicate credits");
 log("refresh","PASS account session + exactly 1000 credits + 10 free messages persist across two reloads");
 // Confirm the new Android + menu is an actual interaction, not a screenshot.
 await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
 await page.locator("#aryAiComposerPlus").waitFor({state:"visible",timeout:12000});
 await page.locator("#aryAiComposerPlus").click();
 await page.locator("#aryAiComposerPlusMenu").waitFor({state:"visible",timeout:10000});
 await page.locator("#aryAiPlusThink").click();
 await page.locator("#aryAiThinkingPanel").waitFor({state:"visible",timeout:10000});
 assert.equal(await page.locator("#aryAiEffortChoices button").count(),7,"Seven reasoning efforts must be displayed");
 // Test the fail-closed initial rendering and then the fully reconciled D1
 // membership. Neither state may expose Medium to a Free account.
 assert.equal(await page.locator("#aryAiEffortChoices button").first().isDisabled(),false);
 assert.equal(await page.locator("#aryAiEffortChoices button").nth(1).isDisabled(),true,
  "Premium thinking must not unlock before wallet entitlements load");
 await page.waitForFunction(()=>window.ARYANZZAiWalletReady===true,null,{timeout:20000});
 assert.equal(await page.locator("#aryAiEffortChoices button").nth(1).isDisabled(),true,
  "Premium thinking must remain locked after Free entitlement loads");
 await page.locator("#aryAiFileInput").setInputFiles({
  name:"aryanzz-qa.txt",mimeType:"text/plain",buffer:Buffer.from("UJI ARYANZZ: analisis file dari menu plus","utf8")
 });
 await page.waitForFunction(()=>document.querySelector("#aryAiPrompt")?.value.includes("UJI ARYANZZ: analisis file dari menu plus"),null,{timeout:12000});
 log("plus-file","PASS real text-file attachment is read into chat; thinking options enforce membership");
 await page.locator("#aryAiComposerPlus").click();
 await page.locator("#aryAiPlusPlugin").click();
 await page.locator("#aryAiPlugins").waitFor({state:"visible",timeout:10000});
 assert.ok(await page.locator("#aryAiPlugins .ary-plugin-entry").count()>=5);
 assert.equal(await page.locator("#aryAiPlugins .ary-plugin-text small").count(),0,
  "Plugin directory must not show verbose subtitles");
 await page.locator("#aryAiToolsClose").click();
 log("plus-plugin","PASS Plugin directory opens from composer and rows have names only");
 const logOut=async()=>{
  const resp=apiResponse("logout");
  await page.evaluate(()=>document.querySelector("#accountLogout")?.click());
  assert.equal((await resp).status(),200,"Logout request must succeed");
  await page.waitForFunction(()=>!window.aryanzzAuthUser,{timeout:12000});
 };
 const openLogin=async()=>{await page.evaluate(()=>window.ARYANZZAccount?.open("login"));await page.locator("#aryLoginForm").waitFor({state:"visible",timeout:10000});};
 await logOut();
 await openLogin();
 const liveCaptcha=await page.evaluate(async()=>{
  const r=await fetch("/api/auth/config",{credentials:"same-origin",cache:"no-store"});
  const data=await r.json();return data.captchaRequired===true;
 });
 if(liveCaptcha){
  assert.equal(await page.locator("#aryLoginCaptchaPanel").isVisible(),true,
   "Login CAPTCHA must appear only when opening the login dialog");
  const failure=await page.evaluate(async payload=>{
   const response=await fetch("/api/auth/login",{
    method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},
    body:JSON.stringify(payload)});
   return {status:response.status,data:await response.json()};
  },{identifier:id,password,deviceHash:"a".repeat(64)});
  assert.equal(failure.status,403,"Direct login without CAPTCHA must be denied");
  assert.equal(failure.data.code,"LOGIN_CAPTCHA_REQUIRED");
  log("captcha","PASS visible login widget and fail-closed server validation; human challenge not bypassed by QA");
 }else{
 await page.locator("#aryLoginIdentifier").fill(id);
 await page.locator("#aryLoginPassword").fill(password);
 let pending=apiResponse("login");
 await page.locator("#aryLoginSubmit").click();
 const firstLogin=await pending;
 const firstData=await firstLogin.json().catch(()=>({}));
 assert.equal(firstLogin.status(),200,"Real mobile login failed: "+(firstData.code||firstData.error||"unknown"));
 await page.waitForFunction(()=>window.aryanzzAuthUser?.role==="member",null,{timeout:20000});
 log("login","PASS login with registered ID/password");
 await logOut();
 await openLogin();
 await page.locator("#aryForgotPassword").click();
 await page.locator("#aryResetStartForm").waitFor({state:"visible",timeout:10000});
 await page.locator("#aryResetEmail").fill(id);
 pending=apiResponse("reset/id/start");
 await page.locator("#aryResetStartSubmit").click();
 const resetStart=await pending;
 const startData=await resetStart.json().catch(()=>({}));
 assert.equal(resetStart.status(),200,"Original-device reset check failed: "+(startData.code||startData.error||"unknown"));
 await page.locator("#aryResetPasswordStage").waitFor({state:"visible",timeout:12000});
 await page.locator("#aryResetPassword").fill(newPassword);
 await page.locator("#aryResetPasswordConfirm").fill(newPassword);
 pending=apiResponse("reset/id/verify");
 await page.locator("#aryResetStartSubmit").click();
 const resetDone=await pending;
 const resetData=await resetDone.json().catch(()=>({}));
 assert.equal(resetDone.status(),200,"UI password reset failed: "+(resetData.code||resetData.error||"unknown"));
 await page.locator("#aryLoginForm").waitFor({state:"visible",timeout:10000});
 const autoIdentity=await page.locator("#aryLoginIdentifier").inputValue();
 assert.equal(autoIdentity.toUpperCase(),id,"Password reset must prefill the exact verified account ID");
 log("reset","PASS original-device password reset through mobile UI");
 await page.locator("#aryLoginIdentifier").fill(id);
 await page.locator("#aryLoginPassword").fill(newPassword);
 const uiIdentity=await page.locator("#aryLoginIdentifier").inputValue();
 log("login-identity","matches="+(uiIdentity.toUpperCase()===id)+" length="+uiIdentity.length);
 pending=apiResponse("login");
 await page.locator("#aryLoginSubmit").click();
 const relogin=await pending;
 const lastSent=JSON.parse(relogin.request().postData()||"{}");
 const lastData=await relogin.json().catch(()=>({}));
 log("relogin","HTTP "+relogin.status()+" code="+(lastData.code||"ok")+
  " accountIdMatches="+(String(lastSent.identifier||"").toUpperCase()===id)+
  " outgoingKeys="+Object.keys(lastSent).sort().join(",")+
  " looksLikeId="+/^ARY-[A-Z0-9]{10}$/i.test(String(lastSent.identifier||""))+
  " outgoingLength="+String(lastSent.identifier||"").length);
 assert.equal(String(lastSent.identifier||"").toUpperCase(),id,
  "Browser sent the wrong account ID after reset");
 assert.equal(relogin.status(),200,"Login with new password failed: "+(lastData.code||lastData.error||"unknown"));
 await page.waitForFunction(()=>window.aryanzzAuthUser?.id, null,{timeout:12000});
 assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),id);
 await logOut();
 log("final","PASS complete mobile browser signup -> login -> logout -> reset -> login; synthetic QA account remains for admin cleanup");
 } // End no-CAPTCHA legacy QA; live CAPTCHA is never bypassed by automation.
}catch(error){
 const message=await page.locator("#aryAuthMessage").textContent().catch(()=>"");
 console.error("[AUTH_BROWSER_QA] FAILED",String(error?.message||error).slice(0,440),
  "UI:",String(message||"").slice(0,290),"pageErrors:",pageErrors.slice(-3));
 process.exitCode=1;
}finally{await context.close();await browser.close();}
