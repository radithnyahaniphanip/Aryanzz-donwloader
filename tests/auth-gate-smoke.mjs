import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import fs from "node:fs";

const html=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const client=fs.readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
for(const id of ["aryRegPasswordConfirm","aryLoginIdentifier","aryAuthModeHint","aryForgotPassword","aryResetStartForm","aryResetVerifyForm","profileSummary","aryAccountOpen","aryAccountStatus","accountLogout","aryAuthClose"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing account/profile control: "+id);
}
assert.ok(client.includes("async function login")&&client.includes("config.ready")&&client.includes("localLogin"),"Login must support server authentication and a clearly scoped local-browser fallback");
assert.ok(client.includes("async function register")&&client.includes('post("/api/auth/guest/claim"'),"Manual signup must activate a locked guest ID with password, not use email/SMS OTP");
assert.ok(client.includes("const ownerMode = false;")&&!client.includes("if(!ownerMode){setUser(null);return;}"),"The retired administrator-only gate must not block public account access");
assert.ok(client.includes("function openAccount")&&client.includes("function closeAccount")&&client.includes("window.ARYANZZAccount"),"The public login dialog must open and close on demand");
assert.ok(client.includes('gate.hidden = !!user || (!ownerMode && !window.ARYANZZAccountOpen)'),"Guests must remain in public mode until they explicitly open the account dialog");
assert.ok(client.includes("setupLoginChallenge()")&&client.includes("turnstileToken:loginCaptchaToken"),"Login must integrate Turnstile token; signup remains a separate flow");
assert.ok(client.includes("window.aryanzzAuthReady"),"Guest identity bootstrap must wait for account restoration");
assert.ok(client.includes("const saved=localSession()")&&client.includes("localStorage.removeItem(SESSION_KEY)")&&client.includes("Login lokal dinonaktifkan")&&!client.includes("if(localUser){setUser(localUser,true);return;}"),"Legacy local accounts must remain available for explicit migration, but browser-stored local sessions must never be auto-restored");
assert.ok(client.includes("localOnly:!!localOnly}:null")&&client.includes("!localOnly&&!accountUser.guest"),"The client must label local-only accounts so Membership does not treat them as server accounts");
assert.ok(client.includes('post("/api/auth/login"')&&client.includes('post("/api/auth/guest/claim"'),"Online login and ID-password registration must use the account API");
assert.ok(client.includes('post("/api/auth/reset/device/start"')&&client.includes('post("/api/auth/reset/device/verify"'),"Online password reset must verify the previously registered device");
assert.ok(client.includes("currentDeviceHash")&&client.includes("deviceKeyHash"),"Password reset must match the registered browser device");
assert.ok(client.includes("/api/auth/legacy/start"),"Legacy accounts need a verified migration path");
assert.ok(client.includes("password !== confirm"),"Registration and reset must compare confirmation password");
assert.ok(client.includes("identifier"),"Login must accept email or account ID");
assert.ok(client.includes('get("/api/auth/config")'),"Auth client must detect server-backed account availability");
assert.ok(html.includes('id="aryAuthModeHint"'),"Local-only account mode must have a concise visible disclosure");
assert.ok(html.includes('class="ary-auth-shell ary-auth-layout"')&&html.includes('class="ary-auth-aside"')&&html.includes('class="ary-auth-main"'),"Account access must use the redesigned responsive Account Center layout");
assert.ok(html.includes("Cloudflare D1")&&html.includes("Semua pengguna dapat mendaftar"),"Account Center must clearly describe public signup and server-side storage");
assert.ok(client.includes("aryanzz.local.accounts.v94"),"Old local accounts must be preserved for migration");
assert.ok(!client.includes('value = "login"; }'),"Unavailable email delivery must not silently redirect users away from the registration form");
assert.ok(!html.includes('id="aryLoginPasswordConfirm"')&&!html.includes('id="aryLoginConfirmEye"'),"Login must not ask users to confirm the password a second time");
assert.ok(client.includes("registrationReady")&&client.includes("missingRegistration"),"Account readiness remains explicit in UI");
assert.ok(client.includes('window.aryanzzIsDeveloper = isDeveloper'),"Developer UI state must use the existing protected account ID");
assert.ok(html.includes('id="aryLoginCaptcha"')&&!html.includes('id="aryAuthCaptcha"'),"Login has a dedicated lazy widget, not an old global CAPTCHA");
assert.ok(!html.includes('id="aryRecoveryCodeDisplay"')&&!html.includes('id="aryResetRecoveryCode"'),"Recovery Code UI must remain absent");

const registrationCode=client.slice(client.indexOf("  function registrationUnavailableMessage"),client.indexOf("  function startOtpResendCooldown"));
const registerHandler=client.slice(client.indexOf("  async function register(event)"),client.indexOf("  async function verifyRegister(event)"));
function signupHarness(config, step="aryRegisterForm") {
  const nodes=new Map(["aryAuthModeHint","aryRegAssignedIdWrap","aryRegisterSubmit"].map(key=>[key,{style:{}}]));
  let notice="", requests=0;
  const gate={dataset:{authStep:step}};
  const factory=new Function("$","gate","config","say","post",`let registrationPending=false; ${registrationCode} ${registerHandler} return { syncRegistrationMode, register, setPending(value) {registrationPending=value;} };`);
  const flow=factory(key=>nodes.get(key),gate,config,(value)=>{notice=value;},()=>{requests++;});
  return {flow,nodes,notice:()=>notice,requests:()=>requests};
}
const disabledSignup=signupHarness({ready:true,registrationReady:false});
disabledSignup.flow.syncRegistrationMode();
assert.equal(disabledSignup.nodes.get("aryRegisterSubmit").disabled,true);
assert.match(disabledSignup.nodes.get("aryAuthModeHint").textContent,/masih bisa masuk/i);
await disabledSignup.flow.register({preventDefault(){}});
assert.match(disabledSignup.notice(),/tidak tersedia/i);
assert.equal(disabledSignup.requests(),0);
const enabledSignup=signupHarness({ready:true,registrationReady:true});
enabledSignup.flow.syncRegistrationMode();
assert.equal(enabledSignup.nodes.get("aryRegisterSubmit").disabled,false);
enabledSignup.flow.setPending(true);
enabledSignup.flow.syncRegistrationMode();
assert.equal(enabledSignup.nodes.get("aryRegisterSubmit").disabled,true);
assert.match(enabledSignup.nodes.get("aryRegisterSubmit").textContent,/Membuat akun/);
const unavailableLogin=signupHarness({ready:false,registrationReady:false},"aryLoginForm");
unavailableLogin.flow.syncRegistrationMode();
assert.equal(unavailableLogin.nodes.get("aryAuthModeHint").hidden,true);
assert.match(unavailableLogin.nodes.get("aryAuthModeHint").textContent,/Server akun belum siap/);

console.log("ARYANZZ V2 guarded login Turnstile and existing local-account checks passed.");

const engagementStart=client.indexOf("  function isStandaloneLocalEditor()");
const engagementEnd=client.indexOf("  const startAuthInit=",engagementStart);
assert.ok(engagementStart>=0&&engagementEnd>engagementStart);
const onboardingOpen=client.match(/    if\(!window\.aryanzzAuthUser[^\n]+\{\n\s*openAccount\("register"\);\n\s*say\([^\n]+\);\n    \}/)?.[0];
assert.ok(onboardingOpen,"the automatic onboarding branch must remain separately testable");
function shouldAutoOpenSignup({value="",focus="",resultVisible=false,panelHidden=false,accountOpen=false,hasUser=false,priorIdentity="",pathname="/"}={}){
  const elements={linkModePanel:{hidden:panelHidden},url:{value},analyze:{},downloadResult:{hidden:!resultVisible}};
  let opened=0;
  const sandbox={document:{activeElement:elements[focus]}, $:id=>elements[id],priorIdentity,location:{pathname},
    window:{aryanzzAuthUser:hasUser?{}:null,ARYANZZAccountOpen:accountOpen},
    openAccount:(mode)=>{assert.equal(mode,"register");opened++;},say(){}};
  runInNewContext(client.slice(engagementStart,engagementEnd)+"\n"+onboardingOpen,sandbox);
  return opened;
}
assert.equal(shouldAutoOpenSignup(),1,"untouched first visits retain optional onboarding");
for(const pathname of ["/tools","/tools/library","/tools/my-profile","/tools/owner-profile","/tools/avatar-studio","/tools/camera-lab","/tools/file-hash-checker","/tools/pdf-text-tools","/tools/qr-generator","/tools/photo-studio","/tools/photo-studio/","/tools/aryanzz-creator-studio","/tools/aryanzz-motion-studio"]){
  assert.equal(shouldAutoOpenSignup({pathname}),0,"standalone local editors do not interrupt work with signup: "+pathname);
}
assert.equal(shouldAutoOpenSignup({pathname:"/tools/photo-studio-other"}),1,"unrelated tool paths are not exempt from onboarding");
assert.equal(shouldAutoOpenSignup({value:"https://example.test/public.mp4"}),0,"late signup does not steal a pending link inspection");
assert.equal(shouldAutoOpenSignup({focus:"url"}),0,"late signup does not interrupt typing");
assert.equal(shouldAutoOpenSignup({focus:"analyze"}),0,"late signup does not steal a focused Periksa control");
assert.equal(shouldAutoOpenSignup({resultVisible:true}),0,"late signup leaves the result visible");
assert.equal(shouldAutoOpenSignup({panelHidden:true,value:"https://example.test/public.mp4"}),1,"hidden stale input does not suppress onboarding");
assert.equal(shouldAutoOpenSignup({accountOpen:true}),0,"do not replace an existing manually opened dialog");
assert.equal(shouldAutoOpenSignup({hasUser:true}),0,"signed-in sessions never get unsolicited signup");
assert.equal(shouldAutoOpenSignup({priorIdentity:"ARY-123456ABCD"}),0,"returning guests never get unsolicited signup");

/* The premium presentation must not replace the existing account engine. */
const authCss=fs.readFileSync(new URL("../public/auth-gate.css",import.meta.url),"utf8");
const profileCss=fs.readFileSync(new URL("../public/auth-profile-v1.css",import.meta.url),"utf8");
assert.match(authCss,/ary-auth-premium/);
assert.match(authCss,/prefers-reduced-motion:reduce/);
assert.match(authCss,/font-size:16px!important/,"Mobile text fields must avoid zoom");
assert.match(profileCss,/ary-profile-premium/);
assert.match(client,/installPremiumAccountDesign\(\);/);
assert.match(client,/if\(main&&!main\.disabled\)\{main\.click\(\);return;\}/,"Profile shortcut must open the real account flow");
const copyFn=client.slice(client.indexOf("  function updatePremiumAuthCopy("),client.indexOf("  function installPremiumAccountDesign("));
const copyNodes={span:{textContent:""},title:{textContent:""},p:{textContent:""}};
const copyContext={$:id=>id==="aryAuthTitle"?copyNodes.title:id==="aryAuthIntro"?{querySelector:key=>copyNodes[key]}:null};
for(const [step,title] of Object.entries({aryLoginForm:"Selamat datang kembali",aryRegisterForm:"Mulai dengan akun baru",aryResetStartForm:"Pulihkan akses",aryLegacyVerifyForm:"Pindahkan akun lama",aryRegisterVerifyForm:"Verifikasi akun",aryResetVerifyForm:"Buat password baru"})){
  runInNewContext(copyFn+";updatePremiumAuthCopy("+JSON.stringify(step)+");",copyContext);
  assert.equal(copyNodes.title.textContent,title);
  assert.ok(copyNodes.p.textContent.length>10);
}
assert.ok(!/oauth\/google|signInWithGoogle|accounts\.google\.com/.test(copyFn),"Do not imply Google sign-in is enabled without real OAuth configuration");
console.log("ARYANZZ Account Studio: six form introductions, native auth flow and premium style checks passed.");

/* Futuristic Glass account design: validate palette contrast and the UI rules
   against exactly the same password policy enforced by the existing form. */
const neutralCss=fs.readFileSync(new URL("../public/ary-neutral-surfaces.css",import.meta.url),"utf8");
assert.match(neutralCss,/--ary-comfort-canvas:#25252a/);
assert.match(neutralCss,/--ary-comfort-ivory:#35343a/);
assert.match(profileCss,/ary-profile-jump-nav/);
assert.match(client,/installProfileJumpLinks\(profile,header\)/);
assert.match(client,/event\.key==="Escape"/);
assert.match(client,/installPasswordGuidance/);
const policies=[client.slice(client.indexOf("  function validPassword("),client.indexOf("  function passwordStrength(")),client.slice(client.indexOf("  function passwordRuleResults("),client.indexOf("  function installPasswordGuidance("))].join("\n");
for(const input of ["Abcd1234!xyz","abcdefgh1234!","ABCDEFG1234!","Abcd!efghijk","Abcd1234xyz0","!A1a","A1a!"+ "x".repeat(126),"A1a!x"+ "x".repeat(120)]){
 const actual=runInNewContext(policies+";({policy:validPassword("+JSON.stringify(input)+"),visible:passwordRuleResults("+JSON.stringify(input)+").every(Boolean)})",{});
 assert.equal(actual.visible,actual.policy,"Checklist must agree with real password validation");
}
function luminance(hex){const rgb=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
for(const [fg,bg] of [["#f4eee6","#493b44"],["#c4bdba","#3b393f"],["#36251f","#e5b28e"],["#f4eee6","#35343a"],["#c4bdba","#35343a"],["#36251f","#e5b28e"],["#e5b28e","#35343a"],["#f4a3aa","#35343a"],["#9ad0a4","#35343a"]]){
 const a=luminance(fg),b=luminance(bg);
 assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,fg+" on "+bg+" must meet AA text contrast");
}
console.log("ARYANZZ Futuristic Glass: 8 password-policy equivalence checks and 9 AA design pairs passed.");
