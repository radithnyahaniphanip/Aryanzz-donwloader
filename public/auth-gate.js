(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const gate = $("aryAuthGate"), message = $("aryAuthMessage");
  function installAccountMotion() {
    if (!gate || !document.head?.append || !document.createElement) return;
    const style = document.createElement("style");
    style.textContent = `
@keyframes aryFormReveal {from {opacity:.35;transform:translateY(6px)}}
html body #aryAuthGate#aryAuthGate#aryAuthGate.ary-auth-compact:not([data-recovery-only="true"]):is([data-auth-step="aryLoginForm"],[data-auth-step="aryRegisterForm"]) {
  --glow:#ffd7b8;
  & .ary-auth-shell {background:linear-gradient(145deg,#42383f,#231f28 85%)!important;border:1px solid #ffdec52b!important;box-shadow:0 22px 80px #10091180!important}
  & .ary-auth-main {background:transparent!important}
  & :is(.ary-auth-intro,.ary-auth-aside-copy,.ary-auth-captcha-label,.ary-auth-captcha-panel button+p,.ary-auth-form-heading) {display:none!important}
  & #aryAuthTabs {display:grid!important;grid-template-columns:1fr 1fr!important;gap:0!important;padding:4px!important;border-radius:18px!important;background:#17141b88!important;isolation:isolate;margin:0 0 16px!important}
  & #aryAuthTabs::before {content:""!important;display:block!important;position:absolute;inset:4px auto 4px 4px;width:calc(50% - 4px);background:linear-gradient(110deg,#ffdab9,#eab69f);box-shadow:0 3px 12px #120b1140;border-radius:14px;transition:transform .29s cubic-bezier(.2,.8,.2,1);pointer-events:none}
  &[data-auth-step="aryRegisterForm"] #aryAuthTabs::before {transform:translateX(100%)}
  & #aryAuthTabs button {position:relative!important;z-index:1;background:transparent!important;box-shadow:none!important;border:0!important;color:#eedfdc!important;min-height:41px!important;transition:color .2s!important;font-size:15px!important}
  & #aryAuthTabs button.active {color:#38252a!important}
  & .ary-auth-form:not([hidden]) {animation:aryFormReveal .24s ease-out!important;gap:13px!important}
  & .ary-auth-form label {color:#e7d9d8!important;font-size:13px!important;transition:color .2s}
  & .ary-auth-form label:focus-within {color:var(--glow)!important}
  & .ary-auth-form input:not([type=hidden]) {min-height:47px!important;font-size:16px!important;background:#19161e87!important;border:1px solid #ffe3ce2b!important;border-radius:14px!important;transition:border-color .2s,background .2s,box-shadow .2s!important}
  & .ary-auth-form input:not([aria-invalid=true]):focus {background:#302730!important;border-color:var(--glow)!important;box-shadow:0 0 0 3px #f2bd991c!important;outline:none!important}
  & .ary-auth-password button {background:#ffffff09!important;color:var(--glow)!important;border-radius:13px!important}
  & .ary-auth-submit {background:linear-gradient(105deg,#ffdab9,#eab69f)!important;min-height:48px!important;border-radius:16px!important;transition:transform .16s!important}
  & button:active {transform:scale(.97)}
  & #aryAuthMessage:empty {display:none!important}
  & .ary-auth-strength-track i {transition:width .26s ease}
  @media(max-width:767px) {
    & .ary-auth-aside {min-height:78px!important;max-height:78px!important}
    & .ary-auth-aside .g-sculpture {height:94px!important;bottom:-8px!important;right:5%!important}
    & .ary-auth-main {padding:16px!important}
  }
  @media(prefers-reduced-motion:reduce) {
    & .ary-auth-form:not([hidden]), & #aryAuthTabs::before, & .ary-auth-form input:not([type=hidden]), & button {transition:none!important;animation:none!important;transform:none}
    &[data-auth-step="aryRegisterForm"] #aryAuthTabs::before {transform:translateX(100%)}
  }
}`;
    document.head.append(style);
    if (!$("aryLoginSubmit") || !$("aryRegisterSubmit") || !$("aryLoginIdentifier") || !$("aryRegName")) return;
    $("aryLoginSubmit").textContent = "Masuk";
    $("aryRegisterSubmit").textContent = "Buat akun";
    $("aryLoginIdentifier").placeholder = "Contoh: arya.design";
    $("aryRegName").placeholder = "Nama kamu";
    let pulse;
    gate.addEventListener("input", event => {
      const field = event.target;
      if (!field.matches("#aryLoginForm input, #aryRegisterForm input") ||
          !field.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      pulse?.cancel();
      pulse = field.animate([
        {filter:"brightness(1.15)", translate:"0 -1px"},
        {filter:"brightness(1)", translate:"0 0"}
      ], {duration:260, easing:"ease-out"});
    });
  }
  installAccountMotion();
  const ownerMode = false;
  window.ARYANZZAccountOpen = false;
  document.documentElement.classList.toggle("ary-owner-mode", ownerMode);
  const USERS_KEY = "aryanzz.local.accounts.v94", SESSION_KEY = "aryanzz.local.session.v94", DEVICE_KEY = "aryanzz.device.key.v1";
  let config = { ready: false, registrationReady:false, moderationReady:false }, registrationPending=false, pendingEmail = "", pendingPhone = "", pendingRegisterMethod = "", otpResendInterval = null, pendingLegacy = null, pendingResetToken = new URLSearchParams(location.search).get("resetToken") || "", resetVerifiedUserId = "", resetDeviceToken = "", resetUsesLocalAccount = false, resetUsesIdAccount = false, verifiedPostResetLoginId = "";

  // Lazy-load Turnstile ONLY while the Login form is actually visible.
  // Never initialize an iframe beneath a hidden Android account dialog.
  // Do not auto-loop on iframe/network errors: preserve the error code for diagnosis.
  let loginCaptchaWidgetId=null,loginCaptchaToken="",loginCaptchaLoader=null,loginCaptchaErrorCode="",loginCaptchaEpoch=0,loginCaptchaDeadline=null;
  function stopCaptchaDeadline(){if(loginCaptchaDeadline!==null)clearTimeout(loginCaptchaDeadline);loginCaptchaDeadline=null;}
  function startCaptchaDeadline(epoch){stopCaptchaDeadline();loginCaptchaDeadline=setTimeout(()=>{if(epoch!==loginCaptchaEpoch||loginCaptchaToken||gate?.hidden||$("aryLoginForm")?.hidden)return;loginCaptchaErrorCode="CHALLENGE_PENDING";loginCaptchaHelp(loginCaptchaErrorCode);loginCaptchaStatus("Verifikasi belum selesai. Jika tetap berputar, tekan Muat ulang CAPTCHA, buka di Chrome terbaru, atau ganti jaringan. Untuk mendaftar akun baru, pilih Daftar.");},30000);}
  function turnstileReady(){
    return config.ready===true&&config.captchaRequired===true&&!!config.captchaSiteKey;
  }
  function loginCaptchaStatus(value){
    const output=$("aryLoginCaptchaStatus");if(output)output.textContent=value;
  }
  function loginCaptchaHelp(code){
    const help=$("aryLoginCaptchaHelp");if(help)help.hidden=!code;
  }
  function turnstileFailureMessage(raw){
    if(raw==="CHALLENGE_PENDING")return "Verifikasi belum selesai. Muat ulang CAPTCHA atau buka di Chrome terbaru.";
    if(raw==="UNSUPPORTED_BROWSER")return "Browser ini tidak mendukung verifikasi. Buka website di Chrome terbaru.";
    const code=String(raw||"").match(/^\d{3,6}/)?.[0]||"";
    if(code==="110200")return "Kode 110200: domain ARYANZZ belum diizinkan untuk site key ini. Pengelola perlu menambah hostname di Cloudflare Turnstile.";
    if(["110100","110110","400020","400070"].includes(code))return "Kode "+code+": konfigurasi site key Turnstile bermasalah. Pengelola perlu memperbaikinya di Cloudflare.";
    if(code==="200500")return "Kode 200500: iframe Cloudflare tidak tersambung. Coba beralih Wi-Fi/data seluler, matikan VPN atau DNS pemblokir, lalu muat ulang CAPTCHA.";
    if(code==="200100")return "Kode 200100: ada masalah jam perangkat atau cache browser. Aktifkan tanggal otomatis, lalu buka ulang halaman.";
    if(code==="110600"||code==="110620")return "Kode "+code+": tantangan kedaluwarsa. Tekan Muat ulang CAPTCHA.";
    if(code.startsWith("300")||code.startsWith("600"))return "Kode "+code+": tantangan Cloudflare gagal. Coba jaringan atau browser lain.";
    return "CAPTCHA gagal tersambung"+(code?" (kode "+code+")":"")+". Tekan Muat ulang CAPTCHA. Jika berulang, coba jaringan lain atau cek konfigurasi Turnstile.";
  }
  function loadTurnstileApi(){
    if(window.turnstile?.render)return Promise.resolve(window.turnstile);
    if(loginCaptchaLoader)return loginCaptchaLoader;
    loginCaptchaLoader=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async=true;script.defer=true;script.dataset.aryanzzTurnstile="login";
      const timeout=setTimeout(()=>{script.onload=null;script.onerror=null;script.remove();reject(Error("TURNSTILE_SCRIPT_TIMEOUT"));},15000);
      script.onload=()=>{clearTimeout(timeout);window.turnstile?.render?resolve(window.turnstile):reject(Error("Turnstile tidak siap"));};
      script.onerror=()=>{clearTimeout(timeout);reject(Error("Gagal memuat verifikasi Cloudflare"));};
      document.head.append(script);
    }).catch(error=>{
      loginCaptchaLoader=null;
      document.querySelector('script[data-aryanzz-turnstile="login"]')?.remove();
      throw error;
    });
    return loginCaptchaLoader;
  }
  async function setupLoginChallenge(){
    const panel=$("aryLoginCaptchaPanel"),target=$("aryLoginCaptcha");
    if(!panel||!target)return;
    panel.hidden=!turnstileReady();
    if(!turnstileReady()||gate?.hidden||$("aryLoginForm")?.hidden)return;
    if(loginCaptchaWidgetId!==null){
      if(loginCaptchaErrorCode)loginCaptchaStatus(turnstileFailureMessage(loginCaptchaErrorCode));
      return;
    }
    const epoch=loginCaptchaEpoch;
    loginCaptchaErrorCode="";
    loginCaptchaHelp("");
    loginCaptchaStatus("Memuat CAPTCHA Cloudflare…");
    target.setAttribute("aria-busy","true");
    try{
      const api=await loadTurnstileApi();
      if(epoch!==loginCaptchaEpoch||gate?.hidden||$("aryLoginForm")?.hidden)return;
      if(loginCaptchaWidgetId===null){
        loginCaptchaWidgetId=api.render(target,{
          sitekey:config.captchaSiteKey,theme:"dark",size:gate?.dataset?.recoveryOnly==="true"&&target.clientWidth>0&&target.clientWidth<300?"compact":"flexible",
          action:"aryanzz_login",retry:"never",
          "refresh-expired":"manual",
          callback:token=>{
            if(epoch!==loginCaptchaEpoch)return;stopCaptchaDeadline();
            loginCaptchaErrorCode="";
            loginCaptchaToken=String(token||"");
            loginCaptchaHelp("");
            loginCaptchaStatus(loginCaptchaToken?"Verifikasi siap. Silakan masuk.":"Verifikasi belum berhasil.");
          },
          "expired-callback":()=>{
            if(epoch!==loginCaptchaEpoch)return;stopCaptchaDeadline();
            loginCaptchaToken="";
            loginCaptchaStatus("CAPTCHA kedaluwarsa. Tekan Muat ulang CAPTCHA.");
          },
          "timeout-callback":()=>{if(epoch!==loginCaptchaEpoch)return;stopCaptchaDeadline();loginCaptchaToken="";loginCaptchaErrorCode="CHALLENGE_PENDING";loginCaptchaHelp(loginCaptchaErrorCode);loginCaptchaStatus(turnstileFailureMessage(loginCaptchaErrorCode));},
          "unsupported-callback":()=>{if(epoch!==loginCaptchaEpoch)return;stopCaptchaDeadline();loginCaptchaToken="";loginCaptchaErrorCode="UNSUPPORTED_BROWSER";loginCaptchaHelp(loginCaptchaErrorCode);loginCaptchaStatus(turnstileFailureMessage(loginCaptchaErrorCode));},
          "error-callback":code=>{
            if(epoch!==loginCaptchaEpoch)return true;stopCaptchaDeadline();
            loginCaptchaToken="";
            loginCaptchaErrorCode=String(code||"").match(/^\d{3,6}/)?.[0]||"UNKNOWN";
            loginCaptchaHelp(loginCaptchaErrorCode);
            loginCaptchaStatus(turnstileFailureMessage(loginCaptchaErrorCode));
            return true; // The UI handles this; it does NOT skip server verification.
          }
        });
      }
      if(loginCaptchaWidgetId===undefined||loginCaptchaWidgetId===null)
        throw Error("Widget CAPTCHA tidak terpasang.");
      if(!loginCaptchaErrorCode&&!loginCaptchaToken)startCaptchaDeadline(epoch);
      if(!loginCaptchaErrorCode)
        loginCaptchaStatus(loginCaptchaToken?"Verifikasi siap. Silakan masuk.":"Selesaikan verifikasi Cloudflare sebelum login.");
    }catch(error){
      if(epoch!==loginCaptchaEpoch)return;stopCaptchaDeadline();
      loginCaptchaToken="";
      loginCaptchaErrorCode="SCRIPT_LOAD_FAILED";
      loginCaptchaHelp(loginCaptchaErrorCode);
      loginCaptchaStatus(error?.message==="TURNSTILE_SCRIPT_TIMEOUT"?"CAPTCHA tidak terhubung dalam 15 detik. Muat ulang atau buka website di Chrome. Daftar akun baru tidak memakai CAPTCHA login.":"Script CAPTCHA Cloudflare gagal dimuat. Coba jaringan berbeda, lalu Muat ulang CAPTCHA.");
    }finally{if(epoch===loginCaptchaEpoch)target.removeAttribute("aria-busy");}
  }
  function resetLoginChallenge(hard=false){
    loginCaptchaToken="";stopCaptchaDeadline();
    if(hard){
      loginCaptchaEpoch++;
      if(loginCaptchaWidgetId!==null&&window.turnstile?.remove){
        try{window.turnstile.remove(loginCaptchaWidgetId);}catch{}
      }
      loginCaptchaWidgetId=null;
      loginCaptchaErrorCode="";
      const target=$("aryLoginCaptcha");if(target){target.replaceChildren();target.removeAttribute("aria-busy");}
      loginCaptchaHelp("");
    }else if(loginCaptchaWidgetId!==null&&window.turnstile?.reset&&!loginCaptchaErrorCode){
      try{window.turnstile.reset(loginCaptchaWidgetId);if(!gate?.hidden&&!$("aryLoginForm")?.hidden)startCaptchaDeadline(loginCaptchaEpoch);}catch{}
    }
    if(turnstileReady()&&!loginCaptchaErrorCode)
      loginCaptchaStatus("Selesaikan verifikasi Cloudflare sebelum login.");
  }
  const say = (value, error = false) => { if (message) { message.textContent = value; message.classList.toggle("is-error", !!error); } };
  function showModerationBlock(reason){
    if(!gate)return;
    gate.replaceChildren();
    const card=document.createElement("section");card.className="ary-auth-blocked-card";
    const mark=document.createElement("div");mark.textContent="⛔";mark.className="ary-auth-blocked-mark";
    const title=document.createElement("h1");title.textContent="Akunmu diblokir";
    const detail=document.createElement("p");detail.textContent=String(reason||"Akses ARYANZZ dihentikan karena pelanggaran aturan.").slice(0,500);
    const help=document.createElement("a");help.href="https://wa.me/6282110767071?text=Halo%20pembuat%20ARYANZZ%2C%20saya%20ingin%20meminta%20peninjauan%20pemblokiran%20akun%20saya.";help.target="_blank";help.rel="noopener noreferrer";help.textContent="Hubungi pembuat · WhatsApp 082110767071";help.className="ary-auth-blocked-contact";
    card.append(mark,title,detail,help);gate.append(card);gate.hidden=false;
    document.body.classList.remove("ary-authenticated");
  }
  const readUsers = () => { try { const raw = localStorage.getItem(USERS_KEY); if (raw === null) return []; const value = JSON.parse(raw); return Array.isArray(value) ? value : null; } catch { return null; } };
  const saveLocalSession = user => { try { localStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, createdAt: Date.now() })); return true; } catch { return false; } };
  const localSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
  const hex = bytes => Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
  async function passwordHash(password, saltHex, iterations = 100000) {
    const salt = Uint8Array.from(String(saltHex).match(/.{2}/g) || [], value => parseInt(value, 16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
  }
  async function currentDeviceHash() {
    const cookieName = "aryanzz_device_id";
    const cookieToken = document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith(cookieName+"="))?.slice(cookieName.length+1)||"";
    let token = localStorage.getItem(DEVICE_KEY) || cookieToken;
    if (!/^[a-f0-9]{64}$/i.test(token)) token = hex(crypto.getRandomValues(new Uint8Array(32)));
    try { localStorage.setItem(DEVICE_KEY, token); } catch {}
    try { if (cookieToken !== token) document.cookie = cookieName+"="+token+"; Max-Age=63072000; Path=/; Secure; SameSite=Lax"; } catch {}
    return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  }
  async function rememberCurrentDevice(user) {
    const users = readUsers();
    if (!Array.isArray(users)) throw new Error("Data akun pada browser tidak dapat dibaca.");
    const index = users.findIndex(item => item.id === user.id);
    if (index < 0) throw new Error("Akun tidak ditemukan pada browser ini.");
    const deviceKeyHash = await currentDeviceHash();
    users[index] = { ...users[index], deviceKeyHash };
    delete users[index].recoverySalt;
    delete users[index].recoveryHash;
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    Object.assign(user, users[index]);
  }
  function equal(a, b) { if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false; let n = 0; for (let i = 0; i < a.length; i++) n |= a.charCodeAt(i) ^ b.charCodeAt(i); return n === 0; }
  function validPassword(value) { return typeof value === "string" && value.length >= 12 && value.length <= 128 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value); }
  function passwordStrength(value) { let n = 0; if (value.length >= 12) n++; if (value.length >= 16) n++; if (/[a-z]/.test(value) && /[A-Z]/.test(value)) n++; if (/[0-9]/.test(value)) n++; if (/[^A-Za-z0-9]/.test(value)) n++; if (/(.)\1{3,}|1234|abcd|qwerty|password/i.test(value)) n = Math.max(0, n - 2); return Math.min(4, n); }
  function initStrength(inputId, barId, labelId) {
    const input = $(inputId), bar = $(barId), label = $(labelId), names = ["Lemah", "Menengah", "Kuat", "Lebih kuat"], widths = ["18%", "42%", "72%", "100%"];
    input?.addEventListener("input", () => { const n = passwordStrength(input.value), i = Math.max(0, n - 1); if (bar) bar.style.width = input.value ? widths[i] : "0%"; if (label) label.textContent = input.value ? "Kekuatan password: " + names[i] : "Kekuatan password: belum diisi"; });
  }
  const eyeSvg = visible => visible
    ? '<svg class="ary-eye-svg is-open" viewBox="0 0 24 24" aria-hidden="true"><path class="ary-eye-outline" d="M2.2 12s3.4-6.2 9.8-6.2S21.8 12 21.8 12 18.4 18.2 12 18.2 2.2 12 2.2 12Z"/><circle class="ary-eye-pupil" cx="12" cy="12" r="3.1"/><path class="ary-eye-glint" d="M10.9 10.9a1.4 1.4 0 0 1 2.2 1.6"/></svg>'
    : '<svg class="ary-eye-svg is-closed" viewBox="0 0 24 24" aria-hidden="true"><path class="ary-eye-outline" d="M2.2 12s3.4-6.2 9.8-6.2S21.8 12 21.8 12 18.4 18.2 12 18.2 2.2 12 2.2 12Z"/><circle class="ary-eye-pupil" cx="12" cy="12" r="3.1"/><path class="ary-eye-slash" d="M3 3 21 21"/></svg>';
  function togglePassword(inputId, buttonId) {
    const input = $(inputId), button = $(buttonId); if (!input || !button) return;
    const paint = visible => {
      button.innerHTML = eyeSvg(visible);
      button.dataset.visible = visible ? "true" : "false";
      button.setAttribute("aria-pressed", visible ? "true" : "false");
      button.setAttribute("aria-label", visible ? "Sembunyikan password" : "Lihat password");
      button.title = visible ? "Sembunyikan password" : "Lihat password";
    };
    paint(input.type === "text");
    button.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      paint(visible);
      input.focus({ preventScroll: true });
    });
  }
  function validUsername(value){return /^[a-z][a-z0-9._-]{2,31}$/i.test(value)&&!/^ary-[a-z0-9]{10}$/i.test(value);}
  function setUser(user, localOnly = false) {
    const accountUser=user?{...user,guest:user.guest===true||String(user.role||"").toLowerCase()==="guest",localOnly:!!localOnly}:null;
    window.aryanzzAuthUser = accountUser;
    // A local/offline guest ID is not proof of administrator authentication.
    const isDeveloper=!!accountUser&&!localOnly&&!accountUser.guest&&(String(accountUser.id||"").toUpperCase()==="ARY-ZFTLQPEX92"||["owner","admin","developer"].includes(String(accountUser.role||"").toLowerCase()));
    window.aryanzzIsDeveloper = isDeveloper;
    const id = $("profileRandomId"), copy = $("profileCopyId"), logout = $("accountLogout"), desc = $("profileIdDescription");
    if (id && user) { id.textContent = user.id; id.classList.toggle("ary-developer-id", isDeveloper); id.setAttribute("aria-label", "ID akun ARYANZZ"); }
    if (copy && user) copy.dataset.accountId = user.id;
    if (logout) logout.hidden = !user || user.role === "guest";
    const accountButton=$("aryAccountOpen"),accountStatus=$("aryAccountStatus");
    if(accountButton){accountButton.textContent=user?.role==="guest"?"Masuk / Daftar":user?"Akun aktif":"Masuk / Daftar";accountButton.disabled=!!user&&user.role!=="guest";}
    if(accountStatus)accountStatus.textContent=user?.role==="guest"?"Pengunjung":user?(localOnly?"Akun lokal · browser ini":"Akun tersinkron"):"Sesi akun belum aktif";
    const googleLink=$("aryGoogleLink");if(googleLink)googleLink.hidden=!(Object.values(config?.socialProviders||{}).some(Boolean)&&user?.role==="member"&&!user?.googleConnected);
    const shortcut=$("aryProfileAccountShortcut");if(shortcut){const registered=!!user&&user.role!=="guest";shortcut.textContent=registered?"Kelola akun":"Masuk / Daftar";shortcut.setAttribute("aria-label",registered?"Lihat pengaturan akun":"Buka akses akun");}
    if (desc) desc.textContent = localOnly ? "ID akun lokal pada browser ini." : "ID akun ARYANZZ.";
    const accountEmail = $("profileAccountEmail"), accountNote = $("profileAccountNote");
    if (accountEmail) accountEmail.textContent = user ? (user.role==="guest"?"Belum masuk":user.username?"@"+user.username:storedEmail(user)||user.fullName||"Akun aktif") : "Belum terhubung";
    if (accountNote) accountNote.textContent = "● " + (user ? user.role==="guest"?"Sesi pengunjung aktif":localOnly ? "Akun tersimpan di browser ini" : "Akun tersimpan di server ARYANZZ" : "Belum ada sesi akun aktif");
    const editor = $("ownerLinkEditor"), security = $("securityCenter"), ownerEdit = $("ownerEditProfile");
    if (editor) editor.hidden=!isDeveloper;
    if (security) security.hidden=!isDeveloper;
    if (ownerEdit) ownerEdit.hidden=!isDeveloper;
    document.body.classList.toggle("ary-developer-account", isDeveloper);
    const registered=!!accountUser&&!accountUser.guest;
    if(registered){window.ARYANZZAccountOpen=false;resetLoginChallenge(true);}
    if (gate) {
      gate.hidden = registered || (!ownerMode && !window.ARYANZZAccountOpen);
      gate.setAttribute("aria-hidden",String(gate.hidden));
    }
    document.body.classList.toggle("ary-authenticated", !!user);
    if ($("profileName") && user?.fullName && user.role!=="guest") $("profileName").value = user.fullName;
    if ($("profileSummary")) $("profileSummary").textContent = String(user?.role==="guest"?"Pengunjung":user?.fullName||"Pengunjung");
    const setup=$("aryLoginNameSetup");if(setup)setup.hidden=!user||user.role==="guest"||localOnly||!!user.username;
    const mark=$("aryGlassProfileMark");if(mark)mark.textContent=user&&user.role!=="guest"?(String(user.fullName||"").trim().charAt(0)||"✦").toUpperCase():"✦";
    window.dispatchEvent(new CustomEvent("aryanzz:auth-change",{detail:{userId:String(user?.id||""),authenticated:!!user,localOnly:!!localOnly}}));
  }

  // Only presentational changes. Reuse the existing forms, state, endpoints,
  // identity and payment-linked account; never create a separate social session.

  let premiumAccountOpener=null;
  const premiumPasswordRefreshers=[];
  function passwordRuleResults(value){
    return [value.length>=12&&value.length<=128,/[A-Z]/.test(value),/[a-z]/.test(value),/[0-9]/.test(value),/[^A-Za-z0-9]/.test(value)];
  }
  function installPasswordGuidance(inputId,confirmId){
    const input=$(inputId),confirm=$(confirmId),label=input?.closest("label"),confirmLabel=confirm?.closest("label");
    if(!input||!confirm||!label||!confirmLabel||$(inputId+"Rules"))return;
    const list=document.createElement("ul");
    list.id=inputId+"Rules";list.className="ary-password-rules";list.setAttribute("aria-label","Syarat password");
    const labels=["12–128 karakter","Huruf besar","Huruf kecil","Angka","Simbol"];
    const entries=labels.map(text=>{
      const li=document.createElement("li"),mark=document.createElement("span");
      mark.setAttribute("aria-hidden","true");li.append(mark,document.createTextNode(text));list.append(li);return {li,mark,text};
    });
    label.insertAdjacentElement("afterend",list);
    input.setAttribute("aria-describedby",[input.getAttribute("aria-describedby"),list.id].filter(Boolean).join(" "));
    const result=document.createElement("p");result.id=confirmId+"Match";result.className="ary-password-match";result.setAttribute("role","status");
    confirmLabel.insertAdjacentElement("afterend",result);
    confirm.setAttribute("aria-describedby",[confirm.getAttribute("aria-describedby"),result.id].filter(Boolean).join(" "));
    const paint=()=>{
      const states=passwordRuleResults(input.value);
      entries.forEach((entry,i)=>{
        entry.li.dataset.passed=String(states[i]);entry.mark.textContent=states[i]?"✓":"○";
        entry.li.setAttribute("aria-label",entry.text+(states[i]?", terpenuhi":", belum terpenuhi"));
      });
      const has=confirm.value.length>0,match=has&&input.value===confirm.value;
      result.hidden=!has;result.dataset.match=String(match);
      const text=match?"Password cocok.":"Konfirmasi password belum sama.";
      if(result.textContent!==text) result.textContent=text;
    };
    input.addEventListener("input",paint);confirm.addEventListener("input",paint);
    premiumPasswordRefreshers.push(paint);paint();
  }
  function installCapsLockNotice(){
    const input=$("aryLoginPassword"),label=input?.closest("label");
    if(!input||!label||$("aryLoginCapsLock"))return;
    const note=document.createElement("p");note.id="aryLoginCapsLock";note.className="ary-caps-lock";note.setAttribute("role","status");
    note.textContent="Caps Lock aktif. Periksa huruf password.";note.hidden=true;label.insertAdjacentElement("afterend",note);
    const paint=event=>{if(typeof event.getModifierState==="function")note.hidden=!event.getModifierState("CapsLock");};
    input.addEventListener("keydown",paint);input.addEventListener("keyup",paint);input.addEventListener("blur",()=>{note.hidden=true;});
  }
  function installPremiumKeyboard(){
    gate.addEventListener("keydown",event=>{
      if(gate.hidden)return;
      if(event.key==="Escape"){event.preventDefault();closeAccount();return;}
      if(event.key!=="Tab")return;
      const focusable=Array.from(gate.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex="0"]'))
        .filter(el=>!el.closest("[hidden],[inert]")&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden");
      if(!focusable.length)return;
      const first=focusable[0],last=focusable[focusable.length-1],current=document.activeElement;
      if(event.shiftKey&&current===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&current===last){event.preventDefault();first.focus();}
    });
  }
  function installProfileJumpLinks(profile,header){
    if(!header||profile.querySelector(".ary-profile-jump-nav"))return;
    const hero=profile.querySelector(".ary-profile2-hero"),cover=profile.querySelector(".ary-profile2-cover-actions");
    const moveCover=()=>{if(hero&&cover&&cover.parentElement!==hero)hero.appendChild(cover);};
    moveCover();
    // The older profile script may move this same row to the header on startup.
    // Restore it to the cover without duplicating the file inputs or event listeners.
    if(hero&&cover&&typeof MutationObserver==="function")new MutationObserver(moveCover).observe(header,{childList:true});
    const jumps=document.createElement("nav");jumps.className="ary-profile-jump-nav";jumps.setAttribute("aria-label","Ke bagian profil");
    for(const [name,selector] of [["Edit profil",".ary-profile2-details"],["Perangkat",".ary-profile2-device"],["Akun",".ary-profile-signin-row"]]){
      const target=profile.querySelector(selector);if(!target)continue;
      const button=document.createElement("button");button.type="button";button.textContent=name;
      button.addEventListener("click",()=>{
        const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({behavior:reduced?"auto":"smooth",block:"start"});
        if(!target.hasAttribute("tabindex"))target.setAttribute("tabindex","-1");
        target.focus({preventScroll:true});
      });
      jumps.append(button);
    }
    header.insertAdjacentElement("afterend",jumps);
  }
  function updatePremiumAuthCopy(id){
    const copy={
      aryLoginForm:["MASUK","Masuk","Gunakan nama pengguna atau email dan password. Akun lama juga tetap dapat masuk."],
      aryRegisterForm:["DAFTAR","Buat akun","Pilih nama pengguna dan password pribadi."],
      aryResetStartForm:["PEMULIHAN","Pulihkan akses","Periksa nama pengguna atau email untuk memulihkan akun."],
      aryLegacyVerifyForm:["VERIFIKASI","Pindahkan akun lama","Verifikasi kode email agar ID dan data lama tetap dipertahankan."],
      aryRegisterVerifyForm:["VERIFIKASI","Verifikasi akun","Masukkan kode yang dikirim untuk menyelesaikan pendaftaran."],
      aryResetVerifyForm:["PEMULIHAN","Buat password baru","Simpan password baru untuk akun yang telah diverifikasi."]
    }[id];
    if(!copy)return;
    const intro=$("aryAuthIntro");
    if(intro?.querySelector("span"))intro.querySelector("span").textContent=copy[0];
    if($("aryAuthTitle"))$("aryAuthTitle").textContent=copy[1];
    if(intro?.querySelector("p"))intro.querySelector("p").textContent=copy[2];
  }
function glassAccountScene(kind){
 const sign='✦';
 return `<svg class="g-sculpture" viewBox="0 0 500 280" aria-hidden="true"><defs><linearGradient id="${kind}-g-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe0c6"/><stop offset=".33" stop-color="#b18f9c"/><stop offset=".68" stop-color="#795766"/><stop offset="1" stop-color="#cb967a"/></linearGradient><linearGradient id="${kind}-g-glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f5dfd8" stop-opacity=".62"/><stop offset=".55" stop-color="#c48caa" stop-opacity=".16"/><stop offset="1" stop-color="#e9bea0" stop-opacity=".5"/></linearGradient><radialGradient id="${kind}-g-glow"><stop stop-color="#e9bea0" stop-opacity=".65"/><stop offset="1" stop-color="#e9bea0" stop-opacity="0"/></radialGradient><filter id="${kind}-g-shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter></defs><ellipse cx="260" cy="240" rx="142" ry="20" fill="#25212b" opacity=".6" filter="url(#${kind}-g-shadow)"/><ellipse class="g-ring" cx="250" cy="140" rx="194" ry="101" transform="rotate(-17 250 140)" stroke="#e4c5b379" stroke-width="1" fill="none"/><ellipse cx="250" cy="140" rx="170" ry="75" transform="rotate(22 250 140)" stroke="#f0d0cd47" stroke-width="1" fill="none"/><circle cx="252" cy="141" r="124" fill="url(#${kind}-g-glow)" opacity=".52"/><g class="g-core"><path d="M250 30 352 86v108l-102 56-102-56V86z" fill="url(#${kind}-g-metal)" fill-opacity=".7" stroke="#f5d9c9" stroke-opacity=".66" stroke-width="1.7"/><path d="M250 43 340 93v94l-90 50-90-50V93z" fill="url(#${kind}-g-glass)" stroke="#fff4"/><path d="M250 30v111l102 53M148 86l102 55 102-55M250 141l-102 53" fill="none" stroke="#fff7" stroke-width="1.2"/><rect x="198" y="87" width="108" height="108" rx="35" fill="#49404c" fill-opacity=".72" stroke="#f5d4bd9e" stroke-width="2" transform="rotate(-7 252 141)"/><text x="251" y="166" fill="#f5d3b8" font-size="75" text-anchor="middle" font-weight="800" font-family="system-ui">${sign}</text></g><circle cx="104" cy="127" r="4" fill="#ffefd3"/><circle cx="381" cy="102" r="4" fill="#fff1df" opacity=".84"/></svg>`
}

  function installProfileSocial(profileAccess){
    if(!profileAccess||$("aryProfileSocial"))return;
    const group=document.createElement("div");group.id="aryProfileSocial";group.className="ary-social-options";group.hidden=true;group.setAttribute("aria-label","Masuk dengan akun sosial");
    for(const provider of ["google","github","discord","azure","gitlab","twitch","bitbucket"]){
      const original=document.querySelector('#aryLoginForm [data-social-provider="'+provider+'"]');if(!original)continue;
      const button=original.cloneNode(true);button.removeAttribute("id");button.dataset.profileSocial="true";button.hidden=true;group.append(button);
    }
    profileAccess.prepend(group);
    const style=document.createElement("style");style.textContent=`
      #aryCompactAccess{display:grid;gap:12px}
      #aryProfileSocial:not([hidden]){display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      #aryProfileSocial[hidden],#aryProfileSocial button[hidden]{display:none!important}
      #aryProfileSocial button{display:flex;align-items:center;justify-content:center;gap:9px;min-width:0;min-height:46px;border:1px solid #a18a9466;border-radius:14px;background:rgba(255,255,255,.075);color:#faf4ed;font:650 14px/1.25 system-ui,sans-serif;padding:9px;cursor:pointer;transition:background .2s,transform .18s}
      #aryProfileSocial [data-social-provider="google"]{grid-column:1/-1;background:linear-gradient(120deg,#ffd6b8,#e9bea0);color:#392b29;border-color:#f8d6b580}
      #aryProfileSocial button:active:not(:disabled){transform:scale(.98)}
      #aryProfileSocial button:focus-visible{outline:2px solid #e9bea0;outline-offset:2px}
      #aryProfileSocial button:disabled{opacity:.6}
      #aryCompactAccess #aryAccountOpen{background:transparent!important;border:0!important;box-shadow:none!important;color:#e9bea0!important;min-height:34px;font-size:12px;text-decoration:underline;padding:4px}
      /* Compact profile must remain complete when deferred profile/theme CSS
         is missing. These essentials match the regular warm glass layout. */
      html body #toolsArea#toolsArea #profile#profile.ary-profile-compact{box-sizing:border-box!important;padding:14px!important;border:0!important;border-radius:20px!important;background:#38343b!important;min-width:0!important;max-width:100%!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile{display:grid!important;gap:14px!important;min-width:0!important;color:#faf4ed!important;font-size:14px!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-title h1{font-size:clamp(25px,4vw,35px)!important;letter-spacing:-.045em!important;margin:0!important;color:#faf4ed!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile :is(.ary-compact-hero,.ary-compact-security,.ary-compact-account-rows){background:linear-gradient(140deg,#5c505a,#504751)!important;border:1px solid #9b83877a!important;border-radius:22px!important;box-shadow:inset 0 1px #ebd2c61f,0 10px 28px #52434b30!important;min-width:0!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile[data-mode="member"] .ary-compact-art{display:none!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-avatar:not([hidden]){width:91px!important;height:91px!important;margin:25px auto 0!important;border-radius:50%!important;display:grid!important;place-items:center!important;letter-spacing:-.04em!important;font-size:34px!important;font-weight:700!important;color:#fdf4eb!important;background:linear-gradient(140deg,#a48a96,#6e5766)!important;border:1px solid #d2b3b5b3!important;box-shadow:inset 0 1px #e8d4c8aa,0 8px 24px #382b3a40!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-identity{display:grid!important;gap:8px!important;padding:20px!important;min-width:0!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile[data-mode="member"] .ary-compact-identity{text-align:center!important;padding:14px 18px 19px!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-identity h2{font-size:clamp(24px,4vw,36px)!important;line-height:1.15!important;letter-spacing:-.035em!important;color:#faf4ed!important;margin:0!important;overflow-wrap:anywhere!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-identity p{margin:0!important;color:#ded5d0!important;line-height:1.45!important;overflow-wrap:anywhere!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-account-rows{padding:3px 16px!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-row{background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;text-align:left!important;color:#faf4ed!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-row:not(:last-child){border-bottom:1px solid #cbb6b233!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-row b{color:#faf4ed!important;font-weight:650!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-row span{color:#f2e5dd!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile #aryCompactMembershipOpen{padding:12px 0!important;background:transparent!important;border:0!important;border-radius:0!important;color:#ffe0c6!important;font-weight:700!important;text-align:left!important;box-shadow:none!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-security{padding:15px!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-security>summary{cursor:pointer;color:#ded5d0!important;font-weight:700!important;padding:5px!important;list-style-position:inside}
      html body #profile#profile.ary-profile-compact #aryCompactProfile #aryCompactSecurityBody{display:grid;gap:12px;margin-top:14px}
      html body #profile#profile.ary-profile-compact #aryCompactProfile #accountLogout{min-height:48px!important;border-radius:12px!important;background:#65525b!important;border:1px solid #9b83877a!important;color:#ffd3c9!important;box-shadow:none!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile [hidden]{display:none!important}
      /* Let account rows grow with their content, never overlap. */
      html body #profile#profile #aryCompactProfile .ary-compact-account-rows{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-auto-rows:minmax(54px,auto)!important;gap:0!important;height:auto!important;max-height:none!important;min-height:0!important;overflow:visible!important}
      html body #profile#profile #aryCompactProfile .ary-compact-account-rows[hidden]{display:none!important}
      html body #profile#profile #aryCompactProfile .ary-compact-row{display:grid!important;grid-template-columns:max-content minmax(0,1fr)!important;align-items:center!important;gap:12px!important;box-sizing:border-box!important;height:auto!important;min-height:54px!important;max-height:none!important;width:100%!important;max-width:100%!important;min-width:0!important;position:static!important;padding:12px 0!important;overflow:visible!important}
      html body #profile#profile #aryCompactProfile .ary-compact-row>span{position:static!important;display:block!important;min-width:0!important;max-width:100%!important;width:auto!important;height:auto!important;max-height:none!important;white-space:normal!important;word-break:normal!important;overflow-wrap:anywhere!important;line-height:1.45!important;text-overflow:clip!important;overflow:visible!important;transform:none!important;padding:0!important;font-size:clamp(12px,3.6vw,15px)!important;text-align:right!important}
      html body #profile#profile #aryCompactProfile .ary-compact-row>span[aria-hidden="true"]{font-size:23px!important}
      html body #profile#profile #aryCompactProfile .ary-compact-action{grid-column:1/-1!important;grid-template-columns:minmax(0,1fr) auto!important;justify-content:space-between!important;align-self:stretch!important;white-space:normal!important;margin:0!important}
      #arySocialRecoveryActions{display:flex;justify-content:flex-start;flex-wrap:wrap;gap:8px;margin:6px 0 14px}
      #arySocialRecoveryActions button{min-height:42px;padding:8px 12px;border-radius:12px;border:1px solid #e9bea088;background:#e9bea0;color:#3d3037;font:650 13px system-ui,sans-serif;cursor:pointer;overflow-wrap:anywhere}
      #arySocialRecoveryActions button+button{background:transparent;color:#f5e2d1}
      @media(max-width:360px){html body #profile#profile #aryCompactProfile .ary-compact-row{gap:8px!important;padding:11px 0!important}}
      html body #aryAuthGate#aryAuthGate#aryAuthGate#aryAuthGate#aryAuthGate[data-recovery-only="true"] #aryAuthTabs,html body #aryAuthGate#aryAuthGate#aryAuthGate#aryAuthGate#aryAuthGate[data-recovery-only="true"] .ary-social-options{display:none!important}
      @media(prefers-reduced-motion:reduce){#aryProfileSocial button{transition:none!important}}
    `;document.head.append(style);
  }
  function legacyRecoveryPage(){
    return location.pathname.replace(/\/+$/,"")==="/tools/my-profile"&&new URLSearchParams(location.search).get("recover")==="legacy";
  }
  function updateLegacyRecoveryAccess(user){
    const button=$("aryAccountOpen");if(!button)return;
    const member=!!user&&!user.guest&&user.role!=="guest";
    // Never show a generic password/login/registration entry on the normal
    // social profile. An explicitly requested recovery URL stays available
    // for old customers without affecting their stored account or payments.
    button.hidden=member||!legacyRecoveryPage();
    button.disabled=member;
  }
  function openLegacyRecovery(event){
    const paidLink=pendingSocialResult()==="link_required";
    const opener=event?.currentTarget;
    if(!paidLink&&!legacyRecoveryPage())return;
    openAccount("login",true);
    if(opener?.isConnected)premiumAccountOpener=opener;
    clearRecoverySecret();
    paintPendingSocialLink(paidLink);
  }
  let compactMembershipEpoch=0;
  let profileNewSlotRequested=false,profileSwitchActive=false;
  let sheetOwner="",sheetOpener=null,sheetHistory=false;
  const sheetOpen=()=>$("aryAccountSheet")?.open===true;
  function verifiedMember(user){return !!user?.id&&!user.guest&&!user.localOnly&&user.role!=="guest";}
  function updateProfileSocial(user){
    const group=$("aryProfileSocial");
    const target=sheetOpen()&&profileSwitchActive?$("arySheetProviders"):$("aryCompactAccess");
    if(!group||!target)return;
    if(group.parentElement!==target)target.prepend(group);
    const available=[...group.querySelectorAll("button")].filter(b=>!b.hidden).length;
    const member=!!user&&!user.guest&&user.role!=="guest";
    group.hidden=available===0||(member&&!profileSwitchActive);
    group.dataset.count=String(available);
    const unavailable=$("arySheetUnavailable");if(unavailable)unavailable.hidden=!profileSwitchActive||available>0;
    for(const id of ["aryCompactSwitch","aryCompactAdd"])$(id)?.setAttribute("aria-expanded",String(sheetOpen()));
  }
  function setPackageStatus(value){
    for(const id of ["aryCompactMembershipStatus","arySheetPackage"]){const node=$(id);if(node)node.textContent=value;}
  }
  const rememberedProfilesStorage="aryanzz.profile.remembered.v1";
  const rememberedProviderNames=Object.freeze({google:"Google",github:"GitHub",discord:"Discord",azure:"Microsoft",gitlab:"GitLab",twitch:"Twitch",bitbucket:"Bitbucket",facebook:"Facebook"});
  function safeRememberedName(value,provider){
    const name=String(value||"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,80);
    // A provider may use an email as the display name. Do not retain it.
    return name&&!/[^\s@]+@[^\s@]+/.test(name)?name:"Akun "+rememberedProviderNames[provider];
  }
  // A minimal masked hint distinguishes similarly named identities, without
  // retaining the full login email (or local/device/account credentials).
  function maskedRememberedEmail(value){
    const match=String(value||"").match(/^([a-z0-9])[^@]*@([a-z0-9])[^@]*\.([a-z]{2,12})$/i);
    return match?match[1]+"•••@"+match[2]+"•••."+match[3].toLowerCase():"";
  }
  function validMaskedRememberedEmail(value){return /^[a-z0-9]•••@[a-z0-9]•••\.[a-z]{2,12}$/i.test(String(value||""))?String(value):"";}
  function readRememberedProfiles(){
    try{
      const raw=JSON.parse(localStorage.getItem(rememberedProfilesStorage)||"[]");
      if(!Array.isArray(raw))return [];
      const seen=new Set(),out=[];
      for(const row of raw){
        if(!row||!Object.hasOwn(rememberedProviderNames,row.provider)||!/^([a-f0-9]{64})$/.test(row.key||"")||seen.has(row.key))continue;
        seen.add(row.key);
        out.push({key:row.key,name:safeRememberedName(row.name,row.provider),provider:row.provider,emailHint:validMaskedRememberedEmail(row.emailHint)});
        if(out.length===4)break;
      }
      return out;
    }catch{return [];}
  }
  function writeRememberedProfiles(rows){
    try{localStorage.setItem(rememberedProfilesStorage,JSON.stringify(rows.slice(0,4)));}catch{}
  }
  function rememberVerifiedProfile(user){
    // The authenticated server response adds this hint only for a live
    // member session and linked provider. Local/guest responses without
    // the server hint never add a remembered entry.
    if(!verifiedMember(user)||!/^([a-f0-9]{64})$/.test(user.rememberedProfileKey||"")||!Object.hasOwn(rememberedProviderNames,user.socialProvider))return;
    const row={key:user.rememberedProfileKey,name:safeRememberedName(user.fullName||user.username,user.socialProvider),provider:user.socialProvider,emailHint:maskedRememberedEmail(user.email)};
    const before=readRememberedProfiles(),after=[row,...before.filter(x=>x.key!==row.key)].slice(0,4);
    if(JSON.stringify(before)!==JSON.stringify(after))writeRememberedProfiles(after);
  }
  function renderRememberedProfiles(user){
    const wrap=$("arySheetRemembered"),list=$("arySheetRememberedList");if(!wrap||!list)return;
    list.replaceChildren();
    const verified=verifiedMember(user),key=String(user?.rememberedProfileKey||"");
    const others=verified?readRememberedProfiles().filter(row=>row.key!==key):[];
    wrap.hidden=!others.length;
    if(!others.length)return;
    for(const row of others){
      const providerName=rememberedProviderNames[row.provider],available=config?.socialProviders?.[row.provider]===true;
      const item=document.createElement("div");item.className="ary-sheet-remembered-row";
      const reauth=document.createElement("button");reauth.type="button";reauth.className="ary-sheet-reauth";reauth.dataset.socialProvider=row.provider;reauth.dataset.profileSocial="true";reauth.disabled=!available;
      reauth.setAttribute("aria-label","Masuk kembali untuk "+row.name+" melalui "+providerName);
      const avatar=document.createElement("span");avatar.className="ary-sheet-remembered-avatar";avatar.setAttribute("aria-hidden","true");avatar.textContent=row.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>Array.from(x)[0]).join("").toUpperCase()||"A";
      const copy=document.createElement("span");copy.className="ary-sheet-remembered-copy";
      const label=document.createElement("b");label.textContent=row.name;
      const hint=document.createElement("small");hint.textContent=available?"Masuk kembali · "+providerName:"Metode masuk belum tersedia · "+providerName;
      copy.append(label);if(row.emailHint){const email=document.createElement("small");email.textContent=row.emailHint;copy.append(email);}
      copy.append(hint);reauth.append(avatar,copy);
      reauth.addEventListener("click",()=>{if(config?.socialProviders?.[row.provider]===true){profileNewSlotRequested=false;void beginGoogle(reauth);}});
      const forget=document.createElement("button");forget.type="button";forget.className="ary-sheet-forget";forget.textContent="×";forget.title="Lupakan dari daftar perangkat ini (akun tidak dihapus)";forget.setAttribute("aria-label","Lupakan "+row.name+" dari daftar perangkat");
      forget.addEventListener("click",()=>{if(socialStartPending)return;writeRememberedProfiles(readRememberedProfiles().filter(x=>x.key!==row.key));renderRememberedProfiles(window.aryanzzAuthUser||null);const status=$("arySheetStatus");status.dataset.kind="info";status.setAttribute("role","status");status.textContent="Akun dilupakan di perangkat ini, bukan dihapus dari server.";});
      item.append(reauth,forget);list.append(item);
    }
  }
  function paintAccountSheet(user){
    if(!$("arySheetCurrent"))return;
    const verified=verifiedMember(user);
    $("arySheetCurrent").hidden=!verified;
    $("arySheetName").textContent=verified?String(user.fullName||user.username||"Pengguna ARYANZZ"):"";
    $("arySheetAvatar").textContent=verified?$("aryCompactAvatar")?.textContent||"A":"";
    $("arySheetPackage").textContent=verified?$("aryCompactMembershipStatus")?.textContent||"Memeriksa paket…":"";
    renderRememberedProfiles(user);
  }
  function showSheetStep(step){
    profileSwitchActive=step==="providers";
    $("arySheetTitle").textContent=profileSwitchActive?"Tambahkan akun":"Ganti akun";
    $("arySheetBack").hidden=!profileSwitchActive;
    $("arySheetAccount").hidden=profileSwitchActive;
    $("arySheetProviderPanel").hidden=!profileSwitchActive;
    $("arySheetStatus").textContent="";
    paintAccountSheet(window.aryanzzAuthUser||null);
    updateProfileSocial(window.aryanzzAuthUser||null);
    (profileSwitchActive?$("arySheetBack"):$("arySheetClose")).focus({preventScroll:true});
  }
  function openSheet(step,opener){
    const sheet=$("aryAccountSheet"),user=window.aryanzzAuthUser;
    if(!sheet||!verifiedMember(user)||socialStartPending)return;
    clearSocialNotice();profileNewSlotRequested=false;
    sheetOwner=String(user.id);sheetOpener=opener;
    if(!sheet.open){
      // One transient history entry: browser/Android Back dismisses the sheet
      // first. We never serialize a provider token, identity, or package.
      try{history.pushState({...history.state,aryProfileSheet:true},"",location.href);sheetHistory=true;}catch{sheetHistory=false;}
      sheet.showModal();
    }
    showSheetStep(step);
  }
  function closeSheet({fromHistory=false,navigating=false,restoreFocus=true}={}){
    const sheet=$("aryAccountSheet");if(!sheet?.open)return;
    sheet.close();profileSwitchActive=false;sheetOwner="";
    updateProfileSocial(window.aryanzzAuthUser||null);
    const opener=sheetOpener;sheetOpener=null;
    if(restoreFocus&&opener?.isConnected&&!opener.hidden)opener.focus({preventScroll:true});
    if(sheetHistory&&!fromHistory&&history.state?.aryProfileSheet){
      if(navigating){try{const {aryProfileSheet,...rest}=history.state;history.replaceState(rest,"",location.href);}catch{}}
      else history.back();
    }
    sheetHistory=false;
  }
  function installSheet(shell){
    const sheet=document.createElement("dialog");sheet.id="aryAccountSheet";sheet.setAttribute("aria-labelledby","arySheetTitle");
    sheet.innerHTML='<div class="ary-sheet-handle" aria-hidden="true"></div><header class="ary-sheet-header"><button type="button" id="arySheetBack" aria-label="Kembali ke pilihan akun" hidden>‹</button><h2 id="arySheetTitle">Ganti akun</h2><button type="button" id="arySheetClose" aria-label="Tutup pilihan akun">×</button></header><section id="arySheetAccount"><div id="arySheetCurrent" class="ary-sheet-current" hidden><span id="arySheetAvatar" aria-hidden="true"></span><div><b id="arySheetName"></b><small id="arySheetPackage" role="status"></small></div><span class="ary-sheet-check" aria-label="Akun aktif">✓</span></div><section id="arySheetRemembered" aria-label="Akun yang pernah masuk di browser ini" hidden><h3>Akun di perangkat ini</h3><div id="arySheetRememberedList"></div><p>Pilih akun yang benar pada halaman penyedia masuk.</p></section><button type="button" id="arySheetAdd"><span aria-hidden="true">＋</span>Tambahkan akun <span aria-hidden="true">›</span></button><p id="aryCompactSwitchHint">Maksimal 3 akun tambahan per browser. Pilih akun sosial untuk masuk kembali ke akun lain.</p></section><section id="arySheetProviderPanel" hidden><div id="arySheetProviders"></div><p id="arySheetUnavailable" role="status" hidden>Metode masuk belum tersedia. Coba lagi saat jaringan stabil.</p></section><p id="arySheetStatus" role="alert"></p>';
    shell.append(sheet);
    const style=document.createElement("style");style.id="aryAccountSheetStyle";style.textContent=`
      #aryAccountSheet{position:fixed!important;inset:auto 0 0!important;margin:0 auto!important;width:min(100%,480px)!important;max-width:100%!important;max-height:min(88vh,690px)!important;max-height:min(88dvh,690px)!important;overflow:auto!important;box-sizing:border-box!important;padding:12px 18px max(22px,env(safe-area-inset-bottom))!important;border:1px solid #bda2aa9c!important;border-radius:26px 26px 0 0!important;background:linear-gradient(145deg,#63545f,#433b45 86%)!important;color:#faf4ed!important;box-shadow:0 -8px 68px #26202675!important;overscroll-behavior:contain;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important;font-size:14px!important}
      #aryAccountSheet:not([open]){display:none!important}
      #aryAccountSheet[open]{display:block!important;animation:arySheetRise .22s cubic-bezier(.2,.8,.2,1) both}
      #aryAccountSheet::backdrop{background:#332b38a6;backdrop-filter:blur(4px)}
      #aryAccountSheet [hidden]{display:none!important}
      #aryAccountSheet .ary-sheet-handle{width:38px;height:4px;background:#d2b7b58c;border-radius:4px;margin:0 auto 12px}
      #aryAccountSheet .ary-sheet-header{display:grid;grid-template-columns:38px minmax(0,1fr) 38px;align-items:center;gap:6px;margin-bottom:16px}
      #arySheetTitle{grid-column:2;text-align:center;margin:0!important;font-size:19px!important;line-height:1.3;color:#faf4ed!important}
      #arySheetBack,#arySheetClose{grid-row:1;display:grid;place-items:center;min-width:38px;min-height:38px;border:1px solid #bda2aa60;border-radius:13px;background:#ead4ce18;color:#fff0e5;font-size:26px;line-height:1;cursor:pointer}
      #arySheetBack{grid-column:1}#arySheetClose{grid-column:3}
      #arySheetCurrent{display:grid;grid-template-columns:48px minmax(0,1fr) 29px;gap:12px;align-items:center;padding:14px;border:1px solid #c7adb07a;border-radius:17px;background:#d8b9bc19;min-width:0}
      #arySheetCurrent>div{display:grid;gap:4px;min-width:0}
      #arySheetName{font-weight:750;color:#fff4ea;overflow-wrap:anywhere;font-size:15px;line-height:1.35}
      #arySheetPackage{color:#e9d9d3;font-size:12px;line-height:1.45;overflow-wrap:anywhere}
      #arySheetAvatar{width:48px;height:48px;display:grid;place-items:center;border-radius:50%;background:linear-gradient(140deg,#af8f99,#785d70);color:#fff4ea;font-size:20px;font-weight:700;border:1px solid #e3c4be75}
      #aryAccountSheet .ary-sheet-check{display:grid;place-items:center;width:29px;height:29px;border-radius:50%;background:#e9bea0;color:#392b29;font-weight:800;font-size:16px}
      #arySheetRemembered{margin:14px 0 6px;min-width:0}
      #arySheetRemembered h3{font-size:12px;color:#efded7;margin:0 0 8px;font-weight:650}
      #arySheetRememberedList{display:grid;gap:7px}
      #arySheetRemembered p{margin:8px 0 0;font-size:11px;line-height:1.45;color:#e9d9d3;overflow-wrap:anywhere}
      .ary-sheet-remembered-row{display:grid;grid-template-columns:minmax(0,1fr) 34px;gap:6px;align-items:center;border:1px solid #c7adb055;border-radius:15px;background:#d8b9bc0f;padding:8px;min-width:0}
      .ary-sheet-reauth{display:grid;grid-template-columns:42px minmax(0,1fr);align-items:center;gap:10px;min-width:0;width:100%;background:transparent;border:0;padding:4px;text-align:left;color:#faf4ed;cursor:pointer}
      .ary-sheet-reauth:disabled{opacity:.65;cursor:default}
      .ary-sheet-remembered-avatar{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;font-size:16px;font-weight:750;color:#fff3e9;background:linear-gradient(140deg,#8d7888,#6e5a68);border:1px solid #e3c4be4c}
      .ary-sheet-remembered-copy{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
      .ary-sheet-remembered-copy b{font:650 14px/1.3 system-ui,sans-serif;color:#fff1e7}
      .ary-sheet-remembered-copy small{font:400 11px/1.4 system-ui,sans-serif;color:#ebd7d2}
      .ary-sheet-forget{width:34px;height:36px;border-radius:11px;background:#ead4ce10;border:1px solid #bda2aa45;color:#ebd5ce;font-size:20px;cursor:pointer}
      @media(max-width:360px){.ary-sheet-reauth{grid-template-columns:36px minmax(0,1fr);gap:7px}.ary-sheet-remembered-avatar{width:36px;height:36px;font-size:14px}}

      #arySheetAdd{display:grid;grid-template-columns:26px minmax(0,1fr) 20px;align-items:center;gap:9px;text-align:left;width:100%;min-height:50px;margin:12px 0 9px;padding:10px 12px!important;border:1px solid #e2c0ad66;border-radius:15px;background:linear-gradient(130deg,#e9bea035,#d1b0be15);color:#fff0e4;font:650 14px system-ui,sans-serif;cursor:pointer}
      #arySheetAdd span:last-child{text-align:right;font-size:24px;line-height:1}
      #aryCompactSwitchHint,#arySheetUnavailable,#arySheetStatus{font-size:12px;line-height:1.45;margin:10px 0 0;color:#e9d9d3;overflow-wrap:anywhere}
      #arySheetStatus:empty{display:none!important}
      #arySheetStatus:not(:empty){padding:10px 12px;border-radius:12px;border:1px solid #e7a7a970;background:#d7868622;color:#ffe1dc}
      #arySheetStatus[data-kind="info"]{border-color:#cbb6b25c;background:#cbb6b218;color:#f1e0d3}
      #aryAccountSheet button:focus-visible{outline:2px solid #ffe0c5!important;outline-offset:2px}
      #aryAccountSheet button:active:not(:disabled){transform:scale(.985)}
      @keyframes arySheetRise{from{opacity:.5;transform:translateY(18px)}to{opacity:1;transform:none}}
      @media(min-width:700px){#aryAccountSheet{inset:50% auto auto 50%!important;margin:0!important;transform:translate(-50%,-50%)!important;border-radius:25px!important;max-width:calc(100vw - 32px)!important;animation:none!important}}
      @media(max-width:360px){#aryAccountSheet{padding-left:12px!important;padding-right:12px!important}#arySheetCurrent{grid-template-columns:40px minmax(0,1fr) 26px;gap:8px;padding:12px}#arySheetAvatar{width:40px;height:40px;font-size:17px}}
      @media(prefers-reduced-motion:reduce){#aryAccountSheet[open]{animation:none!important}#aryAccountSheet button{transition:none!important}}
      html body #profile#profile.ary-profile-compact #aryCompactProfile #aryCompactLogout:not([hidden]){display:grid!important;grid-template-columns:minmax(0,1fr)!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile[data-mode="member"] .ary-compact-identity{padding:10px 18px 16px!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile[data-mode="member"] .ary-compact-identity h2{font-size:clamp(22px,4vw,30px)!important}
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-action#aryCompactAdd,
      html body #profile#profile.ary-profile-compact #aryCompactProfile .ary-compact-action#aryCompactSwitch{color:#ffe0c6!important;font-weight:700!important}
    `;document.head.append(style);
    $("arySheetClose").addEventListener("click",()=>closeSheet());
    $("arySheetBack").addEventListener("click",()=>showSheetStep("account"));
    $("arySheetAdd").addEventListener("click",()=>showSheetStep("providers"));
    sheet.addEventListener("cancel",event=>{event.preventDefault();closeSheet();});
    sheet.addEventListener("click",event=>{if(event.target!==sheet)return;const r=sheet.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeSheet();});
    window.addEventListener("popstate",()=>{if(sheetOpen()&&!history.state?.aryProfileSheet)closeSheet({fromHistory:true});});
    window.addEventListener("pageshow",event=>{if(event.persisted&&sheetOpen())closeSheet({navigating:true,restoreFocus:false});});
    window.addEventListener("storage",event=>{if(event.key===rememberedProfilesStorage&&sheetOpen())renderRememberedProfiles(window.aryanzzAuthUser||null);});
  }
  function paintCompactProfile(user){
    const shell=$("aryCompactProfile");if(!shell)return;
    const member=!!user&&!user.guest&&user.role!=="guest";
    shell.dataset.mode=member?"member":"guest";
    $("aryCompactName").textContent=member?String(user.fullName||"Pengguna ARYANZZ"):"Selamat datang";
    const avatar=$("aryCompactAvatar");if(avatar){const initials=String(user?.fullName||user?.username||"A").trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join("").toUpperCase();avatar.textContent=initials||"A";avatar.hidden=!member;}
    $("aryCompactHandle").textContent=member?(user.username?"@"+user.username:"Akun ARYANZZ"):(profileNewSlotRequested?"Pilih akun sosial untuk membuat akun baru. Paket lama tetap tersimpan.":"Lanjutkan dengan akun sosial.");
    $("aryAccountOpen").textContent="Pulihkan paket lama";
    if(sheetOpen()&&(!verifiedMember(user)||String(user.id)!==sheetOwner))closeSheet({restoreFocus:false});
    for(const id of ["aryCompactAdd","aryCompactSwitch"]){const action=$(id);if(action)action.hidden=!verifiedMember(user);}
    rememberVerifiedProfile(user);updateProfileSocial(user);paintAccountSheet(user);
    const mark=$("aryGlassProfileMark");if(mark)mark.textContent=member?(String(user.fullName||"").trim().charAt(0)||"✦").toUpperCase():"✦";
    updateLegacyRecoveryAccess(user);
    $("aryCompactMembership").hidden=!member;
    $("aryCompactSecurity").hidden=!member;
    $("aryCompactEmail").textContent=member?(storedEmail(user)||"Belum ditambahkan"):"";
    const age=Number(user?.age);
    $("aryCompactAge").textContent=member&&Number.isInteger(age)&&age>=1&&age<=100?age+" tahun":"Belum ditambahkan";
    $("aryCompactLogout").hidden=!member;
    setPackageStatus(member&&user.localOnly?"Belum tersinkron":"Memeriksa paket…");
    const epoch=++compactMembershipEpoch;
    if(member&&!user.localOnly)void refreshCompactMembership(epoch,user.id);
  }
  async function refreshCompactMembership(epoch,userId){
    try{
      const data=await get("/api/membership/me",8000);
      if(epoch!==compactMembershipEpoch||window.aryanzzAuthUser?.id!==userId)return;
      const m=data.user?.id===userId?data.membership:null;
      const active=m?.status==="active"&&(m.expiresAt==null||Number(m.expiresAt)>Date.now());
      setPackageStatus(active?(m.planName||m.tier||"Aktif"):(m?.status==="free"||m?.status==="expired"||(m?.status==="active"&&!active))?"Free":"Status belum tersedia");
    }catch{if(epoch===compactMembershipEpoch&&window.aryanzzAuthUser?.id===userId)setPackageStatus("Status belum tersedia");}
  }
  function installCompactProfile(profile){
    const cover=profile.querySelector(".ary-profile2-cover");
    // Small CI fixtures omit the full profile markup; don't create duplicates.
    if(!cover||!$("aryAccountOpen")||$("aryCompactProfile"))return;
    profile.classList.add("ary-profile-compact");
    const shell=document.createElement("section");shell.id="aryCompactProfile";shell.dataset.mode="guest";
    shell.innerHTML='<header class="ary-compact-title"><h1>Profil</h1></header><div class="ary-compact-hero"><div class="ary-compact-art"></div><div id="aryCompactAvatar" class="ary-compact-avatar" aria-hidden="true" hidden>A</div><div class="ary-compact-identity"><h2 id="aryCompactName">Selamat datang</h2><p id="aryCompactHandle">Masuk untuk menyambungkan akun dan paket.</p><div id="aryCompactAccess"></div></div></div><section id="aryCompactMembership" class="ary-compact-account-rows" hidden aria-label="Informasi akun"><div class="ary-compact-row"><b>Email</b><span id="aryCompactEmail"></span></div><div class="ary-compact-row"><b>Usia</b><span id="aryCompactAge">Belum ditambahkan</span></div><div class="ary-compact-row"><b>Paket</b><span id="aryCompactMembershipStatus" role="status">Memeriksa paket…</span></div><button type="button" class="ary-compact-row ary-compact-action" id="aryCompactMembershipOpen" aria-label="Lihat paket">Lihat paket <span aria-hidden="true">›</span></button><button type="button" class="ary-compact-row ary-compact-action" id="aryCompactAdd" aria-controls="aryAccountSheet" aria-expanded="false" hidden>Tambahkan akun <span aria-hidden="true">＋</span></button><button type="button" class="ary-compact-row ary-compact-action" id="aryCompactSwitch" aria-controls="aryAccountSheet" aria-expanded="false" hidden>Ganti akun <span aria-hidden="true">›</span></button></section><details id="aryCompactSecurity" class="ary-compact-security" hidden><summary>Keamanan & privasi</summary><div id="aryCompactSecurityBody"></div></details><div id="aryCompactLogout" hidden></div>';
    // Only existing nodes move. All saved profile/device data remain untouched.
    shell.querySelector(".ary-compact-art").append(cover);
    shell.querySelector("#aryCompactAccess").append($("aryAccountOpen"));
    installProfileSocial(shell.querySelector("#aryCompactAccess"));
    const security=shell.querySelector("#aryCompactSecurityBody");
    for(const node of [$("aryLoginNameSetup"),profile.querySelector(".ary-account-danger-zone")])if(node)security.append(node);
    if($("accountLogout"))shell.querySelector("#aryCompactLogout").append($("accountLogout"));
    // The deletion dialog needs to sit outside the disclosure, but keep it in
    // the compact subtree so the original modal handlers continue to work.
    if($("aryAccountDeleteDialog"))shell.append($("aryAccountDeleteDialog"));
    profile.prepend(shell);
    installSheet(shell);
    $("aryCompactSwitch").addEventListener("click",event=>openSheet("account",event.currentTarget));
    $("aryCompactAdd").addEventListener("click",event=>openSheet("providers",event.currentTarget));
    for(const node of [...profile.children])if(node!==shell){node.classList.add("ary-compact-retired");node.inert=true;}
    const authButton=$("aryAccountOpen");authButton.textContent="Pulihkan paket lama";
    $("aryCompactMembershipOpen")?.addEventListener("click",()=>{
      const nav=document.querySelector('[data-nav="membership"],[data-target="membership"],[data-tool="membership"],[href="/tools/membership"]');
      if(nav)nav.click();else location.href="/tools/membership";
    });
    window.addEventListener("aryanzz:membership-updated",()=>{
      const user=window.aryanzzAuthUser;if(verifiedMember(user)){setPackageStatus("Memeriksa paket…");void refreshCompactMembership(++compactMembershipEpoch,user.id);}
    });
    window.addEventListener("aryanzz:auth-change",()=>paintCompactProfile(window.aryanzzAuthUser||null));
    document.addEventListener("aryanzz:panel-opened",event=>{updateLegacyRecoveryAccess(window.aryanzzAuthUser||null);if(event.detail?.panelId!=="profile"&&sheetOpen())closeSheet({navigating:true,restoreFocus:false});});
    paintCompactProfile(window.aryanzzAuthUser||null);
  }
  function installPremiumAccountDesign(){
    const setText=(selector,label)=>{const el=gate?.querySelector(selector);if(el)el.textContent=label;};
    gate.classList.add("ary-auth-premium","ary-auth-compact");
    const aside=gate.querySelector(".ary-auth-aside");if(aside&&!aside.querySelector(".g-sculpture"))aside.insertAdjacentHTML("beforeend",glassAccountScene("auth"));
    const logo=gate.querySelector(".ary-auth-logo");if(logo)logo.textContent="A";
    installPremiumKeyboard();installCapsLockNotice();installRecoveryDesign();
    [["aryRegPassword","aryRegPasswordConfirm"],["aryResetPassword","aryResetPasswordConfirm"],["aryLegacyResetPassword","aryLegacyResetPasswordConfirm"]].forEach(pair=>installPasswordGuidance(...pair));
    setText(".ary-auth-brand small","RUANG AKUN");
    setText(".ary-auth-aside-kicker","RUANG AKUN PRIBADI");
    setText(".ary-auth-aside-copy h2","Satu ruang, seluruh aksesmu.");
    setText(".ary-auth-aside-copy>p","Masuk untuk mengelola akun, profil, dan membership ARYANZZ.");
    const benefits=gate.querySelectorAll(".ary-auth-benefit");
    const details=[
      ["01","Identitas akun","ID ARYANZZ tersimpan di server."],
      ["02","Akses lintas perangkat","Masuk menggunakan ID dan password."],
      ["03","Membership","Hak akun mengikuti identitas yang sama."]
    ];
    benefits.forEach((item,index)=>{
      const copy=details[index];if(!copy)return;
      ["span","b","small"].forEach((selector,i)=>{const el=item.querySelector(selector);if(el)el.textContent=copy[i];});
    });
    const foot=gate.querySelector(".ary-auth-aside-foot");
    if(foot){const dot=document.createElement("span");dot.setAttribute("aria-hidden","true");foot.replaceChildren(dot,document.createTextNode("Sesi dan identitas akun"));}
    setText(".ary-auth-main-foot","Akses akun dilindungi pemeriksaan keamanan.");
    const profile=$("profile");
    if(!profile)return;
    profile.classList.add("ary-profile-premium");
    const cover=profile.querySelector(".ary-profile2-cover");if(cover&&!cover.querySelector(".g-sculpture")){
      cover.insertAdjacentHTML("beforeend",glassAccountScene("profile"));
      const mark=cover.querySelector("svg text");if(mark){mark.id="aryGlassProfileMark";mark.textContent="✦";}
    }
    $("aryLoginNameForm")?.addEventListener("submit",async event=>{
      event.preventDefault();const form=event.currentTarget,button=form.querySelector("button"),result=$("aryLoginNameResult");
      button.disabled=true;try{const data=await post("/api/auth/username",{username:$("aryLoginNameNew").value,password:$("aryLoginNamePassword").value});$("aryLoginNamePassword").value="";setUser(data.user,false);result.textContent="Nama pengguna tersimpan.";}catch(error){result.textContent=error.message;}finally{button.disabled=false;}
    });
    installCompactProfile(profile);

  }
  // A dedicated visual only for the optional legacy recovery dialog. Keep
  // the same forms, security checks, handlers, field IDs and modal keyboard
  // behavior. Nothing here changes authentication or package entitlements.
  function installRecoveryDesign(){
    const intro=$("aryAuthIntro");
    if(!intro||$("aryRecoveryGlyph"))return;
    const glyph=document.createElement("div");glyph.id="aryRecoveryGlyph";glyph.setAttribute("aria-hidden","true");
    glyph.innerHTML='<svg viewBox="0 0 80 80" fill="none" aria-hidden="true"><circle class="ary-recovery-orbit" cx="40" cy="40" r="34" stroke="currentColor" stroke-width=".8" stroke-dasharray="3 5" opacity=".58"/><path d="M24 35V29a16 16 0 0 1 32 0v6" stroke="#ffe4cf" stroke-width="3.5" stroke-linecap="round"/><rect x="16" y="34" width="48" height="32" rx="11" fill="#e9bea0" fill-opacity=".21" stroke="#f5cfb0" stroke-width="2"/><path d="M40 44a4 4 0 0 0-2 7.5V56h4v-4.5A4 4 0 0 0 40 44Z" fill="#fae2cd"/><circle cx="67" cy="17" r="3" fill="#ffe4cf"/></svg>';
    intro.prepend(glyph);
    const style=document.createElement("style");style.id="aryRecoveryDesignCSS";
    style.textContent=`
      #aryRecoveryGlyph{display:none}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"]{display:grid!important;grid-template-columns:minmax(0,1fr)!important;place-items:center!important;align-items:center!important;justify-items:center!important;padding:max(12px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))!important;background:radial-gradient(ellipse at 50% 25%,#76556739,transparent 65%),rgba(38,32,40,.88)!important;backdrop-filter:blur(18px)!important;overflow:auto!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"][hidden]{display:none!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-shell.ary-auth-layout{position:relative!important;display:block!important;box-sizing:border-box!important;width:min(100%,430px)!important;max-width:430px!important;min-width:0!important;height:auto!important;min-height:0!important;max-height:calc(100dvh - 24px)!important;overflow:auto!important;grid-template-columns:none!important;padding:0!important;border-radius:27px!important;border:1px solid #ba9eaa90!important;background:radial-gradient(ellipse at 50% 0%,#906a8059,transparent 48%),linear-gradient(155deg,#524451,#3c3640 60%,#4b4047)!important;box-shadow:0 22px 90px #201922b0,inset 0 1px #e7c7bc35!important;animation:aryLegacyCardIn .34s cubic-bezier(.18,.78,.23,1) both;overscroll-behavior:contain}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-aside{position:absolute!important;z-index:4!important;inset:10px 10px auto auto!important;height:auto!important;min-height:0!important;max-height:none!important;width:auto!important;padding:0!important;margin:0!important;background:transparent!important;border:0!important;overflow:visible!important;pointer-events:none!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-brand,.ary-auth-main){background:transparent!important;border:0!important;box-shadow:none!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-brand{display:flex!important;justify-content:flex-end!important;padding:0!important;min-height:0!important;height:auto!important;width:auto!important;gap:0!important;margin:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-aside-copy,.ary-auth-aside-foot,.ary-auth-aside .g-sculpture,.ary-auth-brand>*:not(#aryAuthClose),.ary-auth-form-heading,.ary-auth-main-foot,#aryLoginCaptchaPanel>.ary-auth-step-note:not(#aryLoginCaptchaStatus),#aryResetStartForm>.ary-auth-step-note:not(#aryResetEmailHint)){display:none!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryAuthClose{position:static!important;display:grid!important;place-items:center!important;width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;margin:0!important;padding:0!important;pointer-events:auto!important;background:#f6ded514!important;border:1px solid #bfa1ad70!important;border-radius:14px!important;color:#faf4ed!important;font:24px/1 system-ui,sans-serif!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-main{display:block!important;min-height:0!important;height:auto!important;max-height:none!important;min-width:0!important;padding:22px 24px 22px!important;overflow:visible!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-main-inner{width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryRecoveryGlyph{display:grid!important;place-items:center;width:75px;height:75px;margin:0 auto 12px;border-radius:25px;background:radial-gradient(circle at 45% 22%,#e9bea035,transparent 65%),linear-gradient(145deg,#9f728b66,#54434f);border:1px solid #d6b5b198;box-shadow:inset 0 1px #ffddbd66,0 9px 27px #2019224a;color:#f8d5b8;animation:aryLegacyGlyphIn .48s .08s cubic-bezier(.2,.8,.2,1) both}
      #aryRecoveryGlyph svg{width:57px;height:57px;overflow:visible}
      #aryRecoveryGlyph .ary-recovery-orbit{transform-origin:40px 40px;animation:aryLegacyOrbit 1.1s .13s ease-out both}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-intro{display:block!important;text-align:center!important;margin:0 0 20px!important;padding:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryAuthTitle{font-size:clamp(23px,6vw,29px)!important;line-height:1.18!important;margin:0 0 7px!important;overflow-wrap:break-word!important;color:#faf4ed!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-intro p{font-size:13px!important;line-height:1.45!important;color:#e0d3d6!important;margin:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-form:not([hidden]){gap:12px!important;padding:0!important;animation:aryLegacyFormIn .25s ease-out both}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-form>label,.ary-auth-password){min-width:0!important;max-width:100%!important;gap:7px!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(input:not([type=hidden]),.ary-auth-password button){min-height:49px!important;border:1px solid #bf9eac6b!important;border-radius:15px!important;background:#efcfce11!important;color:#faf4ed!important;box-sizing:border-box!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-form input:not([type=hidden]){font-size:16px!important;max-width:100%!important;min-width:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-submit{min-height:51px!important;border-radius:15px!important;background:linear-gradient(135deg,#f3d3b8,#d6a3a3)!important;color:#332730!important;border:1px solid #ffe1c77a!important;box-shadow:0 8px 26px #21182052!important;font-size:15px!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryLoginCaptchaPanel{padding:8px 0 2px!important;border:0!important;background:transparent!important;border-radius:0!important;max-width:100%!important;min-width:0!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryLoginCaptcha{box-sizing:border-box!important;min-width:0!important;max-width:100%!important;width:100%!important;padding:0!important;border:0!important;background:transparent!important;overflow:auto!important;justify-content:center!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-captcha-label,#aryLoginCaptchaStatus){font-size:12px!important;line-height:1.4!important;overflow-wrap:anywhere!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryCreateSocialAccount{border:1px solid #bca1aa85!important;border-radius:13px!important;min-height:46px!important;background:#d9b9ba13!important;text-decoration:none!important;font-size:13px!important;color:#faf4ed!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-link,#aryForgotPassword){min-height:40px!important;padding:7px 3px!important;white-space:normal!important;overflow-wrap:anywhere!important;font-size:13px!important;color:#f5d0b7!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-inline-actions{display:flex!important;flex-wrap:wrap!important;justify-content:center!important;margin:0!important;gap:4px!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryAuthMessage:not(:empty){margin:12px 0 0!important;padding:10px 12px!important;border:1px solid #afc9ab50!important;border-radius:12px!important;background:#b9d9aa0e!important;color:#c2e7bc!important;font-size:13px!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryAuthMessage.is-error:not(:empty){border-color:#e9a1a56b!important;background:#efa5ae13!important;color:#ffe1e5!important}
      html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(input,button,a,select):focus-visible{outline:2px solid #ffe0c5!important;outline-offset:2px!important}
      @keyframes aryLegacyCardIn{from{opacity:.35;transform:translateY(13px) scale(.985)}to{opacity:1;transform:none}}
      @keyframes aryLegacyGlyphIn{from{opacity:.5;transform:scale(.82) rotate(-7deg)}to{opacity:1;transform:none}}
      @keyframes aryLegacyOrbit{from{transform:rotate(-64deg)}to{transform:rotate(0)}}
      @keyframes aryLegacyFormIn{from{opacity:.6;transform:translateY(5px)}to{opacity:1;transform:none}}
      @media(max-width:360px){html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] .ary-auth-main{padding:17px 15px 18px!important}html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] #aryRecoveryGlyph{width:65px;height:65px;margin-bottom:9px}#aryRecoveryGlyph svg{width:51px;height:51px}}
      @media(prefers-reduced-motion:reduce){html body #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-shell,.ary-auth-form,#aryRecoveryGlyph,.ary-recovery-orbit,.ary-auth-submit){animation:none!important;transition:none!important}}
      html body[data-motion=off] #aryAuthGate#aryAuthGate.ary-auth-premium.ary-auth-compact[data-recovery-only="true"] :is(.ary-auth-shell,.ary-auth-form,#aryRecoveryGlyph,.ary-recovery-orbit,.ary-auth-submit){animation:none!important;transition:none!important}
    `;document.head.append(style);
  }
  function recoveryActive(){return gate?.dataset.recoveryOnly==="true";}
  function recoverySubmitText(){return pendingSocialLink?"Hubungkan & masuk":recoveryActive()?"Pulihkan akun":"Masuk";}
  function clearRecoverySecret(){
    const input=$("aryLoginPassword"),eye=$("aryLoginEye");
    if(input){input.value="";input.type="password";}
    if(eye){eye.innerHTML=eyeSvg(false);eye.dataset.visible="false";eye.setAttribute("aria-pressed","false");eye.setAttribute("aria-label","Lihat password");eye.title="Lihat password";}
  }
  function setRecoveryFieldCopy(active){
    for(const id of ["aryLoginIdentifier","aryResetEmail"]){
      const input=$(id),label=input?.closest("label");
      if(!input||!label)continue;
      const node=Array.from(label.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());
      if(!node)continue;
      if(active){
        if(!input.dataset.recoveryLabel)input.dataset.recoveryLabel=node.textContent;
        if(!input.dataset.recoveryPlaceholder)input.dataset.recoveryPlaceholder=input.placeholder;
        node.textContent="Nama pengguna, email, atau ID";
        input.placeholder="Identitas akun lama";
      }else if(input.dataset.recoveryLabel){
        node.textContent=input.dataset.recoveryLabel;input.placeholder=input.dataset.recoveryPlaceholder||"";
        delete input.dataset.recoveryLabel;delete input.dataset.recoveryPlaceholder;
      }
    }
  }
  function updateRecoveryCopy(step){
    if(!recoveryActive())return;
    const copy={
      aryLoginForm:[pendingSocialLink?"Pulihkan paket lama":"Pulihkan akun lama",pendingSocialLink?"Konfirmasi password akun lama.":"Gunakan akun ARYANZZ lama."],
      aryResetStartForm:["Atur ulang password","Verifikasi akun dan perangkat asal."],
      aryLegacyVerifyForm:["Pindahkan akun lama","Masukkan kode verifikasi email."],
      aryResetVerifyForm:["Password baru","Buat password untuk akun terverifikasi."],
      aryRegisterVerifyForm:["Verifikasi akun","Masukkan kode verifikasi."]
    }[step];
    if(!copy)return;
    $("aryAuthTitle").textContent=copy[0];
    const note=$("aryAuthIntro")?.querySelector("p");if(note)note.textContent=copy[1];
    const submit=$("aryLoginSubmit");if(step==="aryLoginForm"&&submit&&!submit.disabled)submit.textContent=recoverySubmitText();
  }
  function showStep(id) {
    // One and only one active form: hidden HTML alone was overridden by
    // legacy layout rules on mobile. Explicit display/inert prevents a
    // "Daftar" tab with login fields still rendered underneath.
    for (const name of ["aryRegisterForm","aryLoginForm","aryResetStartForm","aryRegisterVerifyForm","aryLegacyVerifyForm","aryResetVerifyForm"]) {
      const form = $(name);
      if (!form) continue;
      const visible = name === id;
      form.hidden = !visible;
      form.inert = !visible;
      form.setAttribute("aria-hidden", String(!visible));
      form.style.setProperty("display", visible ? "grid" : "none", "important");
    }
    if (gate) gate.dataset.authStep = id;
    const tabs = $("aryAuthTabs");
    if (tabs) tabs.hidden = ["aryResetStartForm","aryRegisterVerifyForm","aryLegacyVerifyForm","aryResetVerifyForm"].includes(id);
    const localHint = $("aryAuthModeHint");
    if(localHint) localHint.hidden = id !== "aryRegisterForm";
    updatePremiumAuthCopy(id);updateRecoveryCopy(id);
    premiumPasswordRefreshers.forEach(refresh=>refresh());
    const foot = $("aryAuthFoot");
    if (foot) foot.hidden = true;
    say("");
    if(id!=="aryLoginForm")resetLoginChallenge(true);
    if(id==="aryRegisterForm")syncRegistrationMode();
    if(id==="aryLoginForm")void setupLoginChallenge();
  }
  function mode(value) {
    if(value==="register"&&recoveryActive())return say("Akun baru hanya dibuat melalui pilihan akun sosial di Profil.",true);
    if (value !== "reset") resetVerifiedUserId = "";
    
    if (value === "reset") {
      resetVerifiedUserId = ""; resetDeviceToken = ""; resetUsesLocalAccount = false; resetUsesIdAccount = false;
      if ($("aryResetCheckPanel")) $("aryResetCheckPanel").hidden = true;
      if ($("aryResetProgressFill")) $("aryResetProgressFill").style.width = "0%";
      if ($("aryResetProgressPercent")) $("aryResetProgressPercent").textContent = "0%";
      if ($("aryResetProgressResult")) $("aryResetProgressResult").hidden = true;
      if ($("aryResetPasswordStage")) $("aryResetPasswordStage").hidden = true;
      if ($("aryResetPassword")) { $("aryResetPassword").value = ""; $("aryResetPassword").disabled = true; }
      if ($("aryResetPasswordConfirm")) { $("aryResetPasswordConfirm").value = ""; $("aryResetPasswordConfirm").disabled = true; }
      if ($("aryResetStartSubmit")) $("aryResetStartSubmit").textContent = "Periksa ID/email dan perangkat";
    }
    showStep(value === "register" ? "aryRegisterForm" : value === "reset" ? "aryResetStartForm" : "aryLoginForm");
    document.querySelectorAll("[data-auth-mode]").forEach(button => {
      const active = button.dataset.authMode === value;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    const mainScrollBox = gate?.querySelector(".ary-auth-main");
    const shellScrollBox = gate?.querySelector(".ary-auth-shell");
    if (mainScrollBox) mainScrollBox.scrollTop = 0;
    if (shellScrollBox) shellScrollBox.scrollTop = 0;
    if(value==="register")void ensureAssignedId();
  }
  async function post(path, data) {
    const response = await fetch(path, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(data) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) { const error = new Error(result.error || "Permintaan belum berhasil."); error.code = result.code || ""; error.status = response.status; error.retryAfterSeconds=Number(result.retryAfterSeconds||0); throw error; }
    return result;
  }
  async function get(path,timeoutMs=0) {
    const controller=timeoutMs>0?new AbortController():null;
    const timer=controller?setTimeout(()=>controller.abort(),timeoutMs):null;
    try{
      const response = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" },...(controller?{signal:controller.signal}:{}) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) { const error = new Error(result.error || "Permintaan belum berhasil."); error.code = result.code || ""; error.status = response.status; error.retryAfterSeconds=Number(result.retryAfterSeconds||0); throw error; }
      return result;
    }finally{if(timer!==null)clearTimeout(timer);}
  }
  const normalizeEmail = value => String(value || "").normalize("NFKC").trim().toLowerCase();
  function storedEmail(user) { return normalizeEmail(user?.email || user?.emailAddress || user?.email_address || user?.gmail || user?.mail || user?.account?.email || ""); }
  function legacyAccount(identifier) {
    const users = readUsers(); if (!Array.isArray(users)) return null;
    const key = normalizeEmail(identifier);
    return users.find(user => storedEmail(user) === key || String(user.id || "").trim().toLowerCase() === key) || null;
  }
  async function validLegacyPassword(user, password) {
    if (!user?.salt || !user?.passwordHash) return false;
    const iterations = Math.max(100000, Math.min(1000000, Number(user.iterations) || 100000));
    return equal(await passwordHash(password, user.salt, iterations), String(user.passwordHash));
  }
  async function localLogin(identifier, password) {
    const user = legacyAccount(identifier);
    if (!user || !(await validLegacyPassword(user, password))) { say("Email/ID atau password tidak cocok.", true); return; }
    try { await rememberCurrentDevice(user); }
    catch (error) { return say(error.message, true); }
    if (!saveLocalSession(user)) { say("Sesi lokal tidak dapat disimpan. Aktifkan penyimpanan browser.", true); return; }
    setUser(user, true); say("Berhasil masuk ke akun ARYANZZ pada browser ini.");
  }
  // Single secure manual flow. Never request email or phone OTP during signup.
  function selectedRegisterMethod(){return "id";}
  function registrationUnavailableMessage(){
    if(config.registrationReady===true)return "";
    return config.ready
      ? "Pendaftaran akun baru sedang tidak tersedia. Akun yang sudah aktif masih bisa masuk."
      : "Server akun belum siap. Pendaftaran lokal palsu tidak digunakan agar ID dan saldo tidak hilang.";
  }
  function syncRegistrationMode(){
    const unavailable=registrationUnavailableMessage();
    const hint=$("aryAuthModeHint");
    if(hint){
      hint.hidden=gate?.dataset.authStep!=="aryRegisterForm";
      hint.textContent=unavailable||"Gunakan nama pengguna dan password untuk masuk kembali.";
    }
    const wrap=$("aryRegAssignedIdWrap");
    if(wrap){wrap.hidden=true;wrap.style.display="none";}
    const button=$("aryRegisterSubmit");
    if(button){
      button.disabled=registrationPending||!!unavailable;
      button.textContent=registrationPending?"Membuat akun…":"Buat akun";
    }
  }
  function startOtpResendCooldown(seconds=60){
    if(otpResendInterval!==null)clearInterval(otpResendInterval);
    let remaining=Math.max(0,Math.ceil(seconds));
    const button=$("aryRegisterOtpResend");
    const paint=()=>{if(button){button.disabled=remaining>0;button.textContent=remaining>0?"Kirim ulang OTP ("+remaining+" detik)":"Kirim ulang OTP";}};
    paint();
    if(remaining>0)otpResendInterval=setInterval(()=>{remaining--;paint();if(remaining<=0){clearInterval(otpResendInterval);otpResendInterval=null;}},1000);
  }
  let registrationGuestRequest=null;
  function restoreRegistrationGuest(){
    if(!registrationGuestRequest){
      registrationGuestRequest=Promise.resolve().then(()=>window.ARYANZZGuestAccess?.restoreGuest?.())
        .finally(()=>{registrationGuestRequest=null;});
    }
    return registrationGuestRequest;
  }
  let registrationNeedsNewSlot=false;
  function recoverExistingRegistration(error){
    if(!["ACCOUNT_LOGIN_REQUIRED","ACCOUNT_ALREADY_ACTIVATED","NOT_A_GUEST","PRIMARY_DEVICE_ACCOUNT"].includes(error?.code))return false;
    registrationNeedsNewSlot=true;
    if(!gate?.hidden&&gate?.dataset.authStep==="aryRegisterForm"){
      if($("aryRegAssignedId"))$("aryRegAssignedId").value="";
      say("Daftar akun baru di perangkat ini. Akun lama dan Paket yang sudah dibayar tetap disimpan.");
    }
    return true;
  }
  async function prepareSignupGuest(){
    let guest=null;
    try{guest=await restoreRegistrationGuest();}
    catch(error){if(!recoverExistingRegistration(error))throw error;}
    if(guest?.ok&&guest.user?.role==="member")registrationNeedsNewSlot=true;
    if(registrationNeedsNewSlot){
      const next=await post("/api/auth/guest/new",{confirm:true});
      if(!next?.ok||next.user?.role!=="guest")throw new Error("Sesi akun baru belum tersedia. Coba lagi.");
      registrationNeedsNewSlot=false;paintPendingSocialLink(false);clearPendingSocialUrl();
      // Update local UI to use only the newly issued guest, never the old
      // logged-in account or its package while signup is being completed.
      window.ARYANZZAccountOpen=gate?.hidden===false;setUser({...next.user,guest:true},false);
      try{localStorage.setItem("aryanzz.public.guest.id.v1",next.user.id);}catch{}
      return next;
    }
    return guest;
  }
  async function ensureAssignedId(){
    if(selectedRegisterMethod()==="email")return;
    const input=$("aryRegAssignedId");
    if(!input)return;
    try{
      const guest=await restoreRegistrationGuest();
      if(!gate?.hidden&&gate?.dataset.authStep==="aryRegisterForm"&&guest?.ok&&guest.user?.role==="guest"&&/^ARY-[A-Z0-9]{10}$/.test(String(guest.user?.id||""))){
        registrationNeedsNewSlot=false;input.value=String(guest.user.id);
      }else if(guest?.user?.role==="member"){recoverExistingRegistration({code:"ACCOUNT_ALREADY_ACTIVATED"});}
    }catch(error){recoverExistingRegistration(error);}
  }
  async function register(event){
    event.preventDefault();
    if(recoveryActive()||legacyRecoveryPage())return say("Akun baru hanya dibuat melalui pilihan akun sosial di Profil.",true);
    const unavailable=registrationUnavailableMessage();
    if(unavailable)return say(unavailable,true);
    if(registrationPending)return;
    const fullName=$("aryRegName")?.value?.trim()||"";
    const username=$("aryRegUsername")?.value?.trim().toLowerCase()||"";
    if(!validUsername(username))return say("Nama pengguna 3–32 karakter, diawali huruf, tanpa spasi.",true);
    const password=$("aryRegPassword")?.value||"";
    const confirm=$("aryRegPasswordConfirm")?.value||"";
    if(fullName.length<2||fullName.length>80)return say("Nama lengkap harus 2–80 karakter.",true);
    if(!validPassword(password))return say("Gunakan password minimal 12 karakter dengan huruf besar, kecil, angka, dan simbol.",true);
    if(password!==confirm)return say("Konfirmasi password belum sama.",true);
    registrationPending=true;syncRegistrationMode();
    try{
      const guest=await prepareSignupGuest();
      if(gate?.hidden||gate?.dataset.authStep!=="aryRegisterForm")return;
      if(guest?.ok&&guest.user?.role&&guest.user.role!=="guest"){
        recoverExistingRegistration({code:"ACCOUNT_ALREADY_ACTIVATED"});return;
      }
      if(!guest?.ok||guest.user?.role!=="guest")
        return say("Sesi perangkat belum siap. Periksa koneksi, lalu coba daftar kembali.",true);
      if($("aryRegAssignedId"))$("aryRegAssignedId").value=String(guest.user.id||"");
      const result=await post("/api/auth/guest/claim",{
        fullName,username,password,passwordConfirm:confirm,deviceHash:await currentDeviceHash()
      });
      setUser(result.user,false);
      $("aryRegPassword").value="";$("aryRegPasswordConfirm").value="";
      say(result.message||"Akun berhasil dibuat. Simpan nama pengguna dan password.");
    }catch(error){
      if(recoverExistingRegistration(error))return;
      if(!gate?.hidden&&gate?.dataset.authStep==="aryRegisterForm"){
        const category=error.code||"UNKNOWN";
        say(category==="UNKNOWN"?"Pendaftaran belum tersambung. Periksa koneksi, lalu coba lagi.":"Pendaftaran belum berhasil ("+category+"): "+error.message,true);
      }
    }finally{registrationPending=false;syncRegistrationMode();}
  }
  async function verifyRegister(event) {
    event.preventDefault(); const button=$("aryRegisterVerifySubmit");button.disabled=true;
    try{
      const usePhone=pendingRegisterMethod==="phone";
      const result=await post(usePhone?"/api/auth/phone/register/verify":"/api/auth/register/verify",{
        ...(usePhone?{phone:pendingPhone}:{email:pendingEmail}),
        code:$("aryRegisterCode").value.trim(),deviceHash:await currentDeviceHash()
      });
      setUser(result.user,false);pendingEmail="";pendingPhone="";pendingRegisterMethod="";
      if(otpResendInterval!==null){clearInterval(otpResendInterval);otpResendInterval=null;}
      $("aryRegisterCode").value="";
      say(result.message||"Verifikasi OTP berhasil. ID ARYANZZ dipertahankan.");
    }catch(error){say(error.message,true)}
    finally{button.disabled=false;}
  }
  async function resendRegisterOtp(){
    if(!["email","phone"].includes(pendingRegisterMethod))return;
    const button=$("aryRegisterOtpResend");if(!button||button.disabled)return;
    button.disabled=true;
    try{
      const payload={fullName:$("aryRegName").value.trim(),password:$("aryRegPassword").value,
        passwordConfirm:$("aryRegPasswordConfirm").value,deviceHash:await currentDeviceHash()};
      const isPhone=pendingRegisterMethod==="phone";
      const result=await post(isPhone?"/api/auth/phone/register/start":"/api/auth/register/start",{
        ...payload,...(isPhone?{phone:pendingPhone}:{email:pendingEmail})
      });
      startOtpResendCooldown(result.retryAfterSeconds||60);
      say(result.message||"Kode OTP baru dikirim.");
    }catch(error){
      if(error.retryAfterSeconds>0)startOtpResendCooldown(error.retryAfterSeconds);
      else button.disabled=false;
      say(error.message,true);
    }
  }
  let pendingSocialLink=false;
  function paintPendingSocialLink(active){
    pendingSocialLink=!!active;
    const identifier=$("aryLoginIdentifier"),label=identifier?.closest("label"),submit=$("aryLoginSubmit");
    if(label)label.hidden=pendingSocialLink;
    if(identifier)identifier.disabled=pendingSocialLink;
    if(submit)submit.textContent=recoverySubmitText();
    let cancel=$("aryCancelSocialLink");
    if(!cancel&&submit){
      cancel=document.createElement("button");cancel.id="aryCancelSocialLink";cancel.type="button";cancel.className="ary-auth-link";
      cancel.textContent="Masuk dengan akun lama lain";
      cancel.addEventListener("click",()=>{paintPendingSocialLink(false);clearPendingSocialUrl();clearSocialNotice();clearRecoverySecret();say("");$("aryLoginIdentifier")?.focus({preventScroll:true});});
      submit.insertAdjacentElement("afterend",cancel);
    }
    if(cancel)cancel.hidden=!pendingSocialLink;
    let fresh=$("aryCreateSocialAccount");
    if(!fresh&&submit){fresh=document.createElement("button");fresh.id="aryCreateSocialAccount";fresh.type="button";fresh.className="ary-auth-link";fresh.textContent="Lanjut tanpa memulihkan";fresh.addEventListener("click",continueNewSocialAccount);submit.insertAdjacentElement("afterend",fresh);}
    if(fresh)fresh.hidden=!pendingSocialLink;
    updateRecoveryCopy(gate?.dataset.authStep);
  }
  function clearSocialNotice(){
    $("arySocialResult")?.remove();
    $("arySocialRecoveryActions")?.remove();
  }
  function continueNewSocialAccount(){
    paintPendingSocialLink(false);clearPendingSocialUrl();clearSocialNotice();
    profileNewSlotRequested=true;closeAccount();paintCompactProfile(window.aryanzzAuthUser||null);
  }
  function clearPendingSocialUrl(){
    const url=new URL(location.href);if(url.searchParams.get("social")==="link_required"){url.searchParams.delete("social");history.replaceState(history.state,"",url.href);}
  }
  async function login(event) {
    event.preventDefault();
    const enteredIdentifier=$("aryLoginIdentifier").value.trim(),password=$("aryLoginPassword").value;
    const validEntered=validUsername(enteredIdentifier)||/^ARY-[A-Z0-9]{10}$/i.test(enteredIdentifier)||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enteredIdentifier)||/^(?:08\d{8,11}|628\d{8,11}|\+628\d{8,11})$/.test(enteredIdentifier.replace(/[\s().-]/g,""));
    // Mobile Chrome password managers can replace the ARY ID with the signup
    // full name when focus moves to the password field. A successful original-
    // device reset provides a server-verified ID; prefer that ID only if the
    // autofilled value is not a valid ID or email.
    const identifier=verifiedPostResetLoginId&&!validEntered
      ?verifiedPostResetLoginId:enteredIdentifier;
    if(identifier!==enteredIdentifier)$("aryLoginIdentifier").value=identifier;

    if ((!identifier&&!pendingSocialLink) || !password) return say(pendingSocialLink?"Masukkan password akun ARYANZZ lama.":"Masukkan nama pengguna atau email dan password.", true);
    if(!pendingSocialLink&&!validUsername(identifier)&&!/^ARY-[A-Z0-9]{10}$/i.test(identifier)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)&&!/^(?:08\d{8,11}|628\d{8,11}|\+628\d{8,11})$/.test(identifier.replace(/[\s().-]/g,"")))
      return say("Gunakan nama pengguna, email terverifikasi, atau identitas login lama.",true);
    if(turnstileReady()&&!loginCaptchaToken){
      void setupLoginChallenge();
      return say(recoveryActive()?"Selesaikan verifikasi keamanan terlebih dahulu.":"Selesaikan verifikasi keamanan sebelum masuk. Jika ingin mendaftar akun baru, pilih Daftar.",true);
    }
    const button = $("aryLoginSubmit"); button.disabled = true; button.textContent = "Memeriksa…";
    try {
      if (config.ready) {
        try {
          const result = await post("/api/auth/login", { identifier:pendingSocialLink?"":identifier, password, turnstileToken:loginCaptchaToken, deviceHash: await currentDeviceHash(),...(pendingSocialLink?{linkSocial:true}:{}) });
          // A successful authenticated account replaces the previous
          // callback notice, including a manual legacy-password login.
          paintPendingSocialLink(false);clearPendingSocialUrl();clearSocialNotice();
          if(recoveryActive())clearRecoverySecret();
          setUser(result.linkedSocial?{...result.user,googleConnected:true}:result.user, false); verifiedPostResetLoginId=""; $("aryLegacyMigrate").hidden = true;
          say(result.message || "Berhasil masuk.");
          return;
        } catch (error) {
          if(error.code==="GUEST_NEEDS_PASSWORD"){
            if(recoveryActive()||legacyRecoveryPage())return say("ID pengunjung bukan akun lama yang dapat dipulihkan. Lanjutkan melalui pilihan akun sosial di Profil.",true);
            mode("register");
            say("ID "+identifier.toUpperCase()+" masih akun pengunjung. Aktifkan password melalui Daftar akun di HP yang menyimpan ID ini. ID tersebut akan tetap sama.",true);
            return;
          }
          const localUser = error.code === "ACCOUNT_NOT_FOUND" ? legacyAccount(identifier) : null;
          if (localUser && await validLegacyPassword(localUser, password)) {
            if(config.registrationReady){
              pendingLegacy = localUser; $("aryLegacyMigrate").hidden = false;
              say("Akun lokal lama ditemukan. Pindahkan akun agar email, ID, dan Membership dapat tersimpan di server ARYANZZ.");
              return;
            }
            await localLogin(identifier,password);
            say("Berhasil masuk ke akun lokal. Akun ini hanya tersedia pada browser ini sampai layanan akun server diaktifkan.");
            return;
          }
          throw error;
        }
      }
      await localLogin(identifier, password);
    } catch (error) { if(error.code==="ACCOUNT_BANNED"||error.code==="DEVICE_BANNED")showModerationBlock(error.message);else say(error.message, true); }
    finally {
      if(config.ready&&turnstileReady())resetLoginChallenge();
      button.disabled = false; button.textContent = recoverySubmitText();
    }
  }
  async function startLegacyMigration() {
    if (!pendingLegacy) return;
    const button = $("aryLegacyMigrate"); button.disabled = true;
    try {
      const result = await post("/api/auth/legacy/start", { legacy: pendingLegacy });
      pendingEmail = String(pendingLegacy.email || "").toLowerCase(); $("aryLegacyVerifyEmail").textContent = pendingEmail; showStep("aryLegacyVerifyForm"); say(result.message || "Kode migrasi dikirim ke email kamu.");
    } catch (error) { say(error.message, true); } finally { button.disabled = false; }
  }
  async function verifyLegacy(event) {
    event.preventDefault(); const button = $("aryLegacyVerifySubmit"); button.disabled = true;
    try {
      const result = await post("/api/auth/legacy/verify", {
        email: pendingEmail, code: $("aryLegacyCode").value.trim(),
        deviceHash: await currentDeviceHash()
      });
      setUser(result.user, false); pendingLegacy = null; $("aryLegacyMigrate").hidden = true;
      say("Akun lama berhasil dipindahkan ke server. ID dan password tetap dipertahankan.");
    } catch (error) { say(error.message, true); }
    finally { button.disabled = false; }
  }
  const resetWait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function animateDeviceCheck() {
    const panel = $("aryResetCheckPanel"), fill = $("aryResetProgressFill"), percent = $("aryResetProgressPercent"), text = $("aryResetProgressText"), result = $("aryResetProgressResult");
    panel.hidden = false; result.hidden = true; fill.style.width = "0%"; percent.textContent = "0%";
    const steps = [
      ["Memeriksa email kamu…", 28],
      ["Mencari ID ARYANZZ yang terhubung…", 62],
      ["Mencocokkan perangkat yang pernah terdaftar…", 92]
    ];
    for (const [label, value] of steps) {
      text.textContent = label; fill.style.width = value + "%"; percent.textContent = value + "%";
      await resetWait(420);
    }
    text.textContent = "Mencocokkan data akun dan perangkat…";
    await resetWait(220);
  }
  async function startReset(event) {
    event.preventDefault();
    const email = normalizeEmail($("aryResetEmail").value), button = $("aryResetStartSubmit");
    if (!resetVerifiedUserId) {
      const isId=validUsername(email)||/^ARY-[A-Z0-9]{10}$/i.test(email);
      if (!isId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return say("Masukkan nama pengguna atau email akun.", true);
      if(isId&&!config.ready)return say("Reset ID memerlukan database akun ARYANZZ aktif. Coba login atau periksa koneksi.",true);
      const users = config.ready ? null : readUsers();
      if (!config.ready && !Array.isArray(users)) return say("Data akun pada browser tidak dapat dibaca.", true);
      button.disabled = true; button.textContent = "Memeriksa ID/email kamu…";
      try {
        // No simulated verification animation before a real server response.
        if ($("aryResetCheckPanel")) $("aryResetCheckPanel").hidden = true;
        if (config.ready && isId) {
          const result=await post("/api/auth/reset/id/start",{id:email});
          resetVerifiedUserId=result.userId;resetDeviceToken=result.token;
          resetUsesLocalAccount=false;resetUsesIdAccount=true;
        } else if (config.ready) {
          try {
            const result = await post("/api/auth/reset/device/start", {
              email, deviceHash: await currentDeviceHash()
            });
            resetVerifiedUserId = result.userId; resetDeviceToken = result.token;
            resetUsesLocalAccount = false;resetUsesIdAccount=false;
          } catch (serverError) {
            if (!["DEVICE_NOT_RECOGNIZED","ACCOUNT_NOT_FOUND"].includes(serverError.code)) throw serverError;
            const localUsers = readUsers();
            if (!Array.isArray(localUsers)) throw serverError;
            const localUser = localUsers.find(item => storedEmail(item) === email && item.localOnly !== false);
            if (!localUser) throw serverError;
            const deviceHash = await currentDeviceHash();
            if (!localUser.deviceKeyHash || !equal(String(localUser.deviceKeyHash), deviceHash)) {
              throw new Error("Email ditemukan pada akun lama yang tersimpan di browser, tetapi perangkat ini tidak cocok. Gunakan browser asal akun tersebut.");
            }
            resetVerifiedUserId = localUser.id;
            resetUsesLocalAccount = true;resetUsesIdAccount=false;
          }
        } else {
          const user = users.find(item => storedEmail(item) === email);
          if (!user) { say("Email ini belum terdaftar pada browser/perangkat ini.", true); return; }
          const deviceHash = await currentDeviceHash();
          if (!user.deviceKeyHash || !equal(String(user.deviceKeyHash), deviceHash)) {
            say("Perangkat ini tidak cocok dengan perangkat yang pernah digunakan untuk akun tersebut. Gunakan browser dan perangkat asal.", true);
            return;
          }
          resetVerifiedUserId = user.id;
          resetUsesLocalAccount = true;
        }
        $("aryResetProgressFill").style.width = "100%";
        $("aryResetProgressPercent").textContent = "100%";
        $("aryResetProgressText").textContent = "Pemeriksaan selesai";
        $("aryResetProgressResult").hidden = false;
        $("aryResetPasswordStage").hidden = false;
        $("aryResetPassword").disabled = false;
        $("aryResetPasswordConfirm").disabled = false;
        $("aryResetProgressResult").querySelector("small").textContent = "Akun dan perangkat terdaftar cocok.";
        button.textContent = "Simpan Password Baru";
        $("aryResetPassword").focus();
        say("Verifikasi berhasil. Sekarang buat password baru.");
      } catch (error) { say(error.message, true); }
      finally { button.disabled = false; if (!resetVerifiedUserId) button.textContent = "Periksa ID/email dan perangkat"; }
      return;
    }
    const password = $("aryResetPassword").value, confirm = $("aryResetPasswordConfirm").value;
    if (!validPassword(password)) return say("Password baru minimal 12 karakter, gunakan huruf besar, huruf kecil, angka, dan simbol.", true);
    if (password !== confirm) return say("Ulangi password baru belum sama.", true);
    try {
      button.disabled = true; button.textContent = "Menyimpan password…";
      if(config.ready&&resetUsesIdAccount){
        await post("/api/auth/reset/id/verify",{
          id:email,token:resetDeviceToken,password,passwordConfirm:confirm
        });
      }else if (config.ready && !resetUsesLocalAccount) {
        await post("/api/auth/reset/device/verify", {
          email, token: resetDeviceToken, password, passwordConfirm: confirm
        });
      } else {
        const users = readUsers();
        if (!Array.isArray(users)) return say("Data akun pada browser tidak dapat dibaca.", true);
        const index = users.findIndex(item => item.id === resetVerifiedUserId && storedEmail(item) === email);
        if (index < 0) { resetVerifiedUserId = ""; return say("Akun tidak ditemukan. Ulangi pemeriksaan email.", true); }
        const deviceHash = await currentDeviceHash();
        if (!users[index].deviceKeyHash || !equal(String(users[index].deviceKeyHash), deviceHash)) {
          resetVerifiedUserId = ""; return say("Perangkat berubah. Ulangi pemeriksaan dari perangkat yang terdaftar.", true);
        }
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        users[index].passwordHash = await passwordHash(password, salt, 100000);
        users[index].salt = salt; users[index].iterations = 100000;
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
      }
      // Preserve the verified, server-issued account identifier before clearing
      // reset state. Using normalizedEmail() here lowercased ID accounts and
      // could leave the login form pointing at the wrong identity.
      const verifiedLoginIdentity = resetUsesIdAccount&&/^ARY-[A-Z0-9]{10}$/i.test(email) ? email.toUpperCase() : email;
      verifiedPostResetLoginId=resetUsesIdAccount?verifiedLoginIdentity:"";
      resetVerifiedUserId = ""; resetDeviceToken = ""; resetUsesLocalAccount = false; resetUsesIdAccount = false;
      $("aryResetPassword").value = ""; $("aryResetPasswordConfirm").value = "";
      $("aryResetPassword").disabled = true; $("aryResetPasswordConfirm").disabled = true;
      $("aryLoginPassword").value = "";
      mode("login"); $("aryLoginIdentifier").value = verifiedLoginIdentity;
      say("✓ Reset password berhasil. Silakan masuk menggunakan ID/email dan password baru.");
    } catch (error) { say(error.message, true); }
    finally { button.disabled = false; if (resetVerifiedUserId) button.textContent = "Simpan Password Baru"; }
  }
  async function verifyReset(event) {
    event.preventDefault(); const password = $("aryResetPassword").value, confirm = $("aryResetPasswordConfirm").value;
    if (!validPassword(password)) return say("Password baru minimal 12 karakter, gunakan huruf besar, huruf kecil, angka, dan simbol.", true);
    if (password !== confirm) return say("Ulangi password belum sama.", true);
    if (!pendingResetToken) return say("Tautan reset tidak valid. Minta tautan baru melalui email.", true);
    const button = $("aryResetVerifySubmit"); button.disabled = true; button.textContent = "Menyimpan password…";
    try {
      const result = await post("/api/auth/reset/verify", { token: pendingResetToken, password, passwordConfirm: confirm });
      pendingResetToken = "";
      try { history.replaceState({}, "", location.pathname); } catch {}
      $("aryLoginPassword").value = ""; $("aryResetPassword").value = ""; $("aryResetPasswordConfirm").value = "";
      mode("login"); say(result.message || "Reset password berhasil. Silakan masuk menggunakan password baru.");
    } catch (error) { say(error.message, true); }
    finally { button.disabled = false; button.textContent = "Simpan password baru"; }
  }
  function openAccount(initialMode="login",legacyRecovery=false){
    if(legacyRecoveryPage()){legacyRecovery=true;initialMode="login";}
    if(gate?.hidden&&!gate.contains(document.activeElement))premiumAccountOpener=document.activeElement;
    window.ARYANZZAccountOpen=true;
    if(gate){if(legacyRecovery)gate.dataset.recoveryOnly="true";else delete gate.dataset.recoveryOnly;gate.style.removeProperty("display");gate.hidden=false;gate.setAttribute("aria-hidden","false");}
    setRecoveryFieldCopy(legacyRecovery);
    mode(initialMode==="register"?"register":"login");
    // Focus a non-input control to expose the dialog to keyboard and screen-reader users,
    // without summoning the Android keyboard prematurely.
    $("aryAuthClose")?.focus({preventScroll:true});
  }
  function closeAccount(){
    resetLoginChallenge(true);
    window.ARYANZZAccountOpen=false;
    if(recoveryActive()){clearRecoverySecret();paintPendingSocialLink(false);setRecoveryFieldCopy(false);}
    if(gate){delete gate.dataset.recoveryOnly;gate.hidden=true;gate.setAttribute("aria-hidden","true");}
    if(premiumAccountOpener?.isConnected&&!premiumAccountOpener.disabled)premiumAccountOpener.focus({preventScroll:true});
    premiumAccountOpener=null;
  }
  window.ARYANZZAccount=Object.freeze({open:openAccount,close:closeAccount,getUser:()=>window.aryanzzAuthUser||null});
  let socialStartPending=false,socialStartControls=[];
  function resetSocialStart(){socialStartPending=false;for(const [node,disabled] of socialStartControls)node.disabled=disabled;socialStartControls=[];}
  // Android Back can restore the pre-OAuth page out of the back/forward
  // cache. Re-enable its controls rather than leaving a permanently busy login.
  window.addEventListener("pageshow",event=>{if(event.persisted)resetSocialStart();});
  async function beginGoogle(button,intent="login",password=""){
    const provider=button.dataset.socialProvider||button.dataset.socialLink||"google";
    if(socialStartPending||!config?.socialProviders?.[provider])return;
    if(pendingSocialLink){paintPendingSocialLink(false);clearPendingSocialUrl();}
    clearSocialNotice();
    if(sheetOpen()){const sheetStatus=$("arySheetStatus");sheetStatus.textContent="";delete sheetStatus.dataset.kind;sheetStatus.setAttribute("role","alert");}
    socialStartPending=true;
    socialStartControls=[...document.querySelectorAll("[data-social-provider],[data-social-link]")].map(node=>[node,node.disabled]);
    if(!socialStartControls.some(([node])=>node===button))socialStartControls.push([button,button.disabled]);
    for(const [node] of socialStartControls)node.disabled=true;
    button.disabled=true;
    try{
      const current=window.aryanzzAuthUser;
      if(intent==="login"&&((!gate?.hidden&&gate?.dataset.authStep==="aryRegisterForm")||(button.dataset.profileSocial==="true"&&profileNewSlotRequested))){
        const guest=await prepareSignupGuest();
        if(!guest?.ok||guest.user?.role!=="guest"||guest.localOnly)throw new Error("Sesi akun baru belum siap. Coba lagi.");
        profileNewSlotRequested=false;
      }else if(intent==="login"&&(!current?.id||current.guest||current.role==="guest"||current.localOnly)){
        // A local guest ID is not a D1 session. Keep the genuine guest
        // cookie available for first-time social account activation.
        try{
          const restored=await restoreRegistrationGuest();
          if(!restored?.ok||restored.localOnly)throw new Error("Sesi belum siap. Coba masuk lagi saat jaringan stabil.");
        }catch(error){
          // Known devices may have an established account but no session.
          // Let the server validate the linked provider in that case.
          if(!["ACCOUNT_LOGIN_REQUIRED","ADMIN_SESSION_REQUIRED"].includes(error?.code))throw error;
        }
      }
      const result=await post("/api/auth/social/start",{provider,intent,...(intent==="link"?{password}:{})});
      const target=new URL(result.url);
      if(target.origin!=="https://pvyronpfhuirngqvmuhy.supabase.co"||target.pathname!=="/auth/v1/authorize")throw new Error("Tautan masuk tidak valid.");
      if(sheetOpen())closeSheet({navigating:true,restoreFocus:false});
      location.assign(target.href);
    }catch(e){if(intent==="link")$("aryGoogleLinkStatus").textContent=e.message;else if(sheetOpen())$("arySheetStatus").textContent=e.message;else if(button.dataset.profileSocial==="true"){let n=$("arySocialResult");if(!n){n=document.createElement("p");n.id="arySocialResult";n.setAttribute("role","alert");$("aryCompactProfile")?.append(n);}n.textContent=e.message;}else say(e.message,true);resetSocialStart();}
  }
  const socialResultMessages=Object.freeze({
    cancelled:"Proses masuk dibatalkan.",expired:"Sesi masuk kedaluwarsa. Silakan coba lagi.",
    unverified:"Email akun sosial belum terverifikasi. Verifikasi email melalui penyedia akun, lalu coba lagi.",
    existing:"Identitas sosial ini tidak dapat digabung otomatis. Gunakan akun sosial yang sudah terhubung.",
    device:"Gunakan akun utama yang sudah terhubung ke perangkat ini.",linked:"Identitas sosial sudah terhubung ke akun lain.",
    unavailable:"Metode masuk belum tersedia. Coba lagi nanti.",provider:"Penyedia akun menolak proses masuk. Silakan coba lagi.",
    exchange:"Kode masuk tidak berhasil diproses. Mulai masuk dari profil kembali.",
    link_required:"Masuk sosial berhasil diverifikasi. Jika ingin menghubungkan paket ARYANZZ dari akun lama, pulihkan secara terpisah. Kamu juga dapat melanjutkan dengan akun sosial baru.",
    switch_limit:"Batas 3 akun tambahan pada browser ini tercapai. Masuk dengan akun yang sudah terhubung.",
    session:"Browser tidak membawa sesi awal yang cocok. Buka ARYANZZ di tab Chrome yang sama, lalu mulai masuk kembali dari Profil. Jangan pindah aplikasi atau mode Samaran.",
    age:"Konfirmasi usia diperlukan untuk melanjutkan masuk. Kembali ke halaman pemeriksaan usia, lalu mulai proses masuk kembali.",
    success:"",connected:"Akun sosial berhasil terhubung."
  });
  function pendingSocialResult(){
    const result=new URL(location.href).searchParams.get("social");
    return Object.hasOwn(socialResultMessages,result)?result:"";
  }
  function showSocialResult(){
    let result=pendingSocialResult();if(!result)return;
    if(location.pathname==="/")window.ARYANZZWorkspaceNavigation?.openRoute("my-profile","replace");
    const url=new URL(location.href);if(result!=="link_required"){url.searchParams.delete("social");history.replaceState(history.state,"",url.href);}
    const member=!!window.aryanzzAuthUser?.id&&!window.aryanzzAuthUser.guest&&window.aryanzzAuthUser.role!=="guest"&&!window.aryanzzAuthUser.localOnly;
    if(["success","connected"].includes(result)&&!member)result="session";
    if(result==="success"){profileSwitchActive=false;clearSocialNotice();return;}
    const successful=result==="connected";
    const message=socialResultMessages[result],profile=$("aryCompactProfile")||$("aryAccountOpen")?.parentElement;
    if(profile){
      let notice=$("arySocialResult");
      if(!notice){notice=document.createElement("p");notice.id="arySocialResult";notice.style.cssText="padding:12px 16px;border:1px solid currentColor;border-radius:12px;line-height:1.5;font-size:.87rem;margin:12px 0";profile.append(notice);}
      notice.setAttribute("role",successful?"status":"alert");notice.textContent=message;
    }
    if(result==="link_required"){
      // Verified OAuth is not a password failure. Recovery is a deliberate
      // choice, not an unexpected form opening after the callback.
      if(member){clearPendingSocialUrl();clearSocialNotice();return;}
      $("arySocialRecoveryActions")?.remove();
      if(profile){
        const actions=document.createElement("div");actions.id="arySocialRecoveryActions";
        const recover=document.createElement("button");recover.type="button";recover.textContent="Pulihkan paket lama";
        recover.addEventListener("click",openLegacyRecovery);
        const fresh=document.createElement("button");fresh.type="button";fresh.textContent="Lanjutkan dengan akun sosial baru";
        fresh.addEventListener("click",continueNewSocialAccount);
        actions.append(recover,fresh);profile.append(actions);
      }
      return;
    }
    // Errors belong on Profile beside the three social choices. Only an
    // explicitly requested old-account recovery opens the password form.
  }
  async function init() {
    if (!gate) return;
    installPremiumAccountDesign();
    document.querySelectorAll("[data-social-provider]").forEach(b=>b.addEventListener("click",()=>void beginGoogle(b)));
    $("aryGoogleLinkForm")?.addEventListener("submit",e=>{e.preventDefault();const input=$("aryGoogleLinkPassword"),password=input.value;input.value="";if(e.submitter)void beginGoogle(e.submitter,"link",password);});
    gate.hidden = true;gate.setAttribute("aria-hidden","true");gate.style.removeProperty("display");
    [["aryRegPassword","aryRegEye"],["aryRegPasswordConfirm","aryRegConfirmEye"],["aryLoginPassword","aryLoginEye"],["aryResetPassword","aryResetEye"],["aryResetPasswordConfirm","aryResetConfirmEye"],["aryLegacyResetPassword","aryLegacyResetEye"],["aryLegacyResetPasswordConfirm","aryLegacyResetConfirmEye"]].forEach(pair => togglePassword(pair[0], pair[1]));
    initStrength("aryRegPassword","aryStrengthBar","aryStrengthLabel"); initStrength("aryResetPassword","aryResetStrengthBar","aryResetStrengthLabel");
    document.querySelectorAll("[data-auth-mode]").forEach(button => button.addEventListener("click", () => mode(button.dataset.authMode)));
    $("aryRegisterForm")?.addEventListener("submit", register); $("aryLoginForm")?.addEventListener("submit", login);
    $("aryLoginCaptchaRetry")?.addEventListener("click",()=>{
      resetLoginChallenge(true);
      void setupLoginChallenge();
    });
    $("aryRegMethod")?.addEventListener("change",()=>{syncRegistrationMode();void ensureAssignedId();});
    $("aryRegisterVerifyForm")?.addEventListener("submit", verifyRegister);
    $("aryRegisterOtpResend")?.addEventListener("click", resendRegisterOtp);
    $("aryLegacyVerifyForm")?.addEventListener("submit", verifyLegacy);
    $("aryResetStartForm")?.addEventListener("submit", startReset); $("aryResetVerifyForm")?.addEventListener("submit", verifyReset);
    $("aryForgotPassword")?.addEventListener("click", () => mode("reset")); $("aryBackToLogin")?.addEventListener("click", () => mode("login"));
    $("aryBackToLoginFromRegister")?.addEventListener("click", () => mode("login")); $("aryBackToLoginFromLegacy")?.addEventListener("click", () => mode("login"));
    $("aryLegacyMigrate")?.addEventListener("click", startLegacyMigration);
    if($("aryLegacyMigrate"))$("aryLegacyMigrate").hidden = true;
    $("aryAccountOpen")?.addEventListener("click",openLegacyRecovery);
    $("aryAuthClose")?.addEventListener("click",closeAccount);
    gate.addEventListener("click",event=>{if(event.target===gate)closeAccount();});
    $("accountLogout")?.addEventListener("click", async () => {
      try { await post("/api/auth/logout", {}); } catch {}
      try { localStorage.removeItem(SESSION_KEY); } catch {}
      profileSwitchActive=false;setUser(null);closeAccount();mode("login");
      if(window.ARYANZZGuestAccess?.restoreGuest){try{await window.ARYANZZGuestAccess.restoreGuest()}catch{}}
      say("Kamu sudah keluar dari akun.");
    });
    config = { ready:false, registrationReady:false, publicEmailRegistrationReady:false, phoneOtpReady:false, emailSandboxMode:false, moderationReady:false, captchaRequired:false, captchaSiteKey:"", missingLogin:[], missingRegistration:[] };
    try {
      const remoteConfig = await get("/api/auth/config");
      config = { ready: remoteConfig.loginReady === true || remoteConfig.ready === true, registrationReady: remoteConfig.registrationReady === true,
        publicEmailRegistrationReady:remoteConfig.publicEmailRegistrationReady===true,phoneOtpReady:remoteConfig.phoneOtpReady===true,
        emailSandboxMode:remoteConfig.emailSandboxMode===true, moderationReady:remoteConfig.moderationReady===true,
        socialProviders:remoteConfig.socialProviders||{},captchaRequired:remoteConfig.captchaRequired===true,captchaSiteKey:String(remoteConfig.captchaSiteKey||""),
        missingLogin:Array.isArray(remoteConfig.missingLogin)?remoteConfig.missingLogin:[],
        missingRegistration:Array.isArray(remoteConfig.missingRegistration)?remoteConfig.missingRegistration:[] };
    } catch(error) {
      if(error.code==="ACCOUNT_BANNED"||error.code==="DEVICE_BANNED"){showModerationBlock(error.message);return;}
    }
    document.querySelectorAll("[data-social-provider],[data-social-link]").forEach(b=>{b.hidden=config.socialProviders?.[b.dataset.socialProvider||b.dataset.socialLink]!==true;});
    document.querySelectorAll(".ary-social-options").forEach(group=>{const count=group.querySelectorAll("button:not([hidden])").length;group.hidden=count===0;group.dataset.count=String(count);});
    syncRegistrationMode();
    const registerTab = document.querySelector('[data-auth-mode="register"]'); if (registerTab) registerTab.hidden = false;
    const authTabs=$("aryAuthTabs");if(authTabs)authTabs.hidden=false;
    // /api/auth/config may resolve after a visitor has already selected
    // "Daftar akun" on a slow Android connection. Do not overwrite that
    // interaction with an asynchronous forced switch back to Login.
    const authWasOpened=window.ARYANZZAccountOpen===true&&gate?.hidden===false;
    const selectedAuthStep=gate?.dataset.authStep||"aryLoginForm";
    setUser(null);
    if(authWasOpened)showStep(selectedAuthStep);
    else mode("login");
    updatePremiumAuthCopy(authWasOpened?selectedAuthStep:"aryLoginForm");
    if(config.ready||pendingSocialResult()){
      try{
        let current;
        try{current=await get("/api/auth/me");}catch(error){
          if(!["success","connected"].includes(pendingSocialResult())||(error.status&&error.status<500))throw error;
          current=await get("/api/auth/me");
        }
        if(current.user && current.user.role!=="guest"){setUser(current.user,false);showSocialResult();return;}
        // Returning guest IDs already have a server session and device-lock
        // cookie. Do not show the signup modal again on every refresh.
        if(current.user?.role==="guest"){
          let known="";
          try{known=localStorage.getItem("aryanzz.public.guest.id.v1")||"";}catch{}
          if(known===current.user.id){setUser({...current.user,guest:true},false);showSocialResult();return;}
        }
      }catch(error){
        if(error.code==="ACCOUNT_BANNED"||error.code==="DEVICE_BANNED"){showModerationBlock(error.message);return;}
      }
    }
    const saved=localSession(),localUsers=readUsers();
    const localUser=Array.isArray(localUsers)&&saved?.id?localUsers.find(item=>item.id===saved.id):null;
    // Old local account records remain available for an explicit, verified
    // migration, but a browser-stored session is not trusted as proof of identity.
    // Never silently restore a local-only login after a reload.
    if(saved?.id){
      try{localStorage.removeItem(SESSION_KEY);}catch{}
      if(localUser)say("Login lokal dinonaktifkan untuk pemulihan sesi otomatis. Data akun lama tetap tersedia untuk login dan migrasi ke akun server.");
    }
    if($("aryLoginSubmit"))$("aryLoginSubmit").disabled=false;
    syncRegistrationMode();
    if ($("aryAuthFoot")) $("aryAuthFoot").textContent = "";
    say("");
    // First-time visitors see the actual signup/login UI immediately.
    // The guest bootstrap runs after auth initialization, so it cannot
    // silently hide the modal before an account is established.
    // Reopening the registration modal on every refresh made returning
    // visitors believe their account had disappeared. New visitors still get
    // the first-visit onboarding; existing accounts restore via the cookie.
    let priorIdentity="";
    try{priorIdentity=localStorage.getItem("aryanzz.public.guest.id.v1")||"";}catch{}
    // New visits remain public. Authentication is initiated from the three
    // provider choices on Profile, never an automatic registration dialog.
    // Legacy recovery is shown on the dedicated route or after a paid-link callback.
    showSocialResult();
    if (!window.crypto?.subtle || !window.crypto?.getRandomValues) say("Browser ini tidak mendukung Web Crypto. Gunakan Chrome terbaru melalui HTTPS.", true);
  }
  // Dedicated, local-only tools should not prompt for signup before use. This
  // only affects first-visit onboarding; explicit login and moderation remain.
  function isStandaloneLocalEditor(){
    const labId=location.pathname.match(/^\/tools\/lab-([a-z0-9-]+)\/?$/)?.[1];
    if(labId&&window.ARYANZZToolbox100?.catalog?.some(item=>item.id===labId))return true;
    return /^\/tools\/?$/.test(location.pathname)||/^\/tools\/(?:pusat-panduan-interaktif|my-profile|owner-profile|library|avatar-studio|internet-speed-test|website-checker|camera-lab|photo-studio|aryanzz-creator-studio|aryanzz-motion-studio|video-editor-studio|mp4-ke-mp3-converter|emote-studio|pdf-text-tools|qr-generator|password-generator|gradient-studio|file-hash-checker|100-tools-lab|wa-quote-generator|tema-pengalaman|code-to-apk|video-metadata-inspector|video-frame-extractor|video-contact-sheet|exif-inspector|color-palette-extractor|privacy-blur|sticker-maker|zip-creator-extractor|batch-file-renamer|duplicate-file-finder|file-splitter-joiner|csv-viewer-filter|jwt-decoder|regex-playground)\/?$/.test(location.pathname);
  }
  // Auth readiness may arrive between filling a URL and tapping Periksa.
  // Suppress only unsolicited onboarding; explicit account and moderation paths are unchanged.
  function downloaderEngagedDuringOnboarding(){
    const panel=$("linkModePanel"), input=$("url");
    if(!panel||panel.hidden||!input)return false;
    const result=$("downloadResult");
    return document.activeElement===input || document.activeElement===$("analyze") ||
      Boolean(input.value.trim()) || Boolean(result&&!result.hidden);
  }
  const startAuthInit=()=>Promise.resolve(init()).catch(error=>{console.warn("[ARYANZZ_AUTH] init_failed",error?.message||"unknown");return null;});
  window.aryanzzAuthReady=new Promise(resolve=>{
    const start=()=>startAuthInit().then(resolve);
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
    else start();
  });
})();