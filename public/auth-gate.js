(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const gate = $("aryAuthGate"), message = $("aryAuthMessage");
  const ownerMode = false;
  window.ARYANZZAccountOpen = false;
  document.documentElement.classList.toggle("ary-owner-mode", ownerMode);
  const USERS_KEY = "aryanzz.local.accounts.v94", SESSION_KEY = "aryanzz.local.session.v94", DEVICE_KEY = "aryanzz.device.key.v1";
  let config = { ready: false, moderationReady:false }, pendingEmail = "", pendingPhone = "", pendingRegisterMethod = "", otpResendInterval = null, pendingLegacy = null, pendingResetToken = new URLSearchParams(location.search).get("resetToken") || "", resetVerifiedUserId = "", resetDeviceToken = "", resetUsesLocalAccount = false, resetUsesIdAccount = false, verifiedPostResetLoginId = "";

  // Lazy-load Turnstile ONLY while the Login form is actually visible.
  // Never initialize an iframe beneath a hidden Android account dialog.
  // Do not auto-loop on iframe/network errors: preserve the error code for diagnosis.
  let loginCaptchaWidgetId=null,loginCaptchaToken="",loginCaptchaLoader=null,loginCaptchaErrorCode="";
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
      script.onload=()=>window.turnstile?.render?resolve(window.turnstile):reject(Error("Turnstile tidak siap"));
      script.onerror=()=>reject(Error("Gagal memuat verifikasi Cloudflare"));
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
    loginCaptchaErrorCode="";
    loginCaptchaHelp("");
    loginCaptchaStatus("Memuat CAPTCHA Cloudflare…");
    target.setAttribute("aria-busy","true");
    try{
      const api=await loadTurnstileApi();
      if(gate?.hidden||$("aryLoginForm")?.hidden)return;
      if(loginCaptchaWidgetId===null){
        loginCaptchaWidgetId=api.render(target,{
          sitekey:config.captchaSiteKey,theme:"dark",size:"flexible",
          action:"aryanzz_login",retry:"never",
          "refresh-expired":"manual",
          callback:token=>{
            loginCaptchaErrorCode="";
            loginCaptchaToken=String(token||"");
            loginCaptchaHelp("");
            loginCaptchaStatus(loginCaptchaToken?"Verifikasi siap. Silakan masuk.":"Verifikasi belum berhasil.");
          },
          "expired-callback":()=>{
            loginCaptchaToken="";
            loginCaptchaStatus("CAPTCHA kedaluwarsa. Tekan Muat ulang CAPTCHA.");
          },
          "error-callback":code=>{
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
      if(!loginCaptchaErrorCode)
        loginCaptchaStatus(loginCaptchaToken?"Verifikasi siap. Silakan masuk.":"Selesaikan verifikasi Cloudflare sebelum login.");
    }catch{
      loginCaptchaToken="";
      loginCaptchaErrorCode="SCRIPT_LOAD_FAILED";
      loginCaptchaHelp(loginCaptchaErrorCode);
      loginCaptchaStatus("Script CAPTCHA Cloudflare gagal dimuat. Coba jaringan berbeda, lalu Muat ulang CAPTCHA.");
    }finally{target.removeAttribute("aria-busy");}
  }
  function resetLoginChallenge(hard=false){
    loginCaptchaToken="";
    if(hard){
      if(loginCaptchaWidgetId!==null&&window.turnstile?.remove){
        try{window.turnstile.remove(loginCaptchaWidgetId);}catch{}
      }
      loginCaptchaWidgetId=null;
      loginCaptchaErrorCode="";
      const target=$("aryLoginCaptcha");if(target)target.replaceChildren();
      loginCaptchaHelp("");
    }else if(loginCaptchaWidgetId!==null&&window.turnstile?.reset&&!loginCaptchaErrorCode){
      try{window.turnstile.reset(loginCaptchaWidgetId);}catch{}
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
  function setUser(user, localOnly = false) {
    const accountUser=user?{...user,localOnly:!!localOnly}:null;
    window.aryanzzAuthUser = accountUser;
    const isDeveloper=!!accountUser&&(String(accountUser.id||"").toUpperCase()==="ARY-ZFTLQPEX92"||["owner","admin","developer"].includes(String(accountUser.role||"").toLowerCase()));
    window.aryanzzIsDeveloper = isDeveloper;
    const id = $("profileRandomId"), copy = $("profileCopyId"), logout = $("accountLogout"), desc = $("profileIdDescription");
    if (id && user) { id.textContent = user.id; id.classList.toggle("ary-developer-id", isDeveloper); id.setAttribute("aria-label", "ID akun ARYANZZ"); }
    if (copy && user) copy.dataset.accountId = user.id;
    if (logout) logout.hidden = !user || user.role === "guest";
    const accountButton=$("aryAccountOpen"),accountStatus=$("aryAccountStatus");
    if(accountButton){accountButton.textContent=user?.role==="guest"?"Masuk / Daftar":user?"Akun aktif":"Masuk / Daftar";accountButton.disabled=!!user&&user.role!=="guest";}
    if(accountStatus)accountStatus.textContent=user?.role==="guest"?"Pengunjung · ID perangkat aktif":user?(localOnly?"Akun lokal · browser ini":"Akun tersinkron"):"Sesi akun belum aktif";
    if (desc) desc.textContent = localOnly ? "ID akun lokal pada browser ini." : "ID akun ARYANZZ.";
    const accountEmail = $("profileAccountEmail"), accountNote = $("profileAccountNote");
    if (accountEmail) accountEmail.textContent = user ? (storedEmail(user) || "Email belum tercatat pada akun ini") : "Belum terhubung";
    if (accountNote) accountNote.textContent = "● " + (user ? user.role==="guest"?"ID pengunjung ARYANZZ tersimpan":localOnly ? "Akun tersimpan di browser ini" : "Akun tersimpan di server ARYANZZ" : "Belum ada sesi akun aktif");
    const editor = $("ownerLinkEditor"), security = $("securityCenter"), ownerEdit = $("ownerEditProfile");
    if (editor) editor.hidden=!isDeveloper;
    if (security) security.hidden=!isDeveloper;
    if (ownerEdit) ownerEdit.hidden=!isDeveloper;
    document.body.classList.toggle("ary-developer-account", isDeveloper);
    if(user)window.ARYANZZAccountOpen=false;
    if (gate) {
      gate.hidden = !!user || (!ownerMode && !window.ARYANZZAccountOpen);
      gate.setAttribute("aria-hidden",String(gate.hidden));
    }
    document.body.classList.toggle("ary-authenticated", !!user);
    if ($("profileName") && user?.fullName && ["","Pengguna ARYANZZ","Anggota ARYANZZ"].includes($("profileName").value.trim())) $("profileName").value = user.fullName;
    if ($("profileSummary")) $("profileSummary").textContent = String(user?.fullName || "Anggota ARYANZZ");
    window.dispatchEvent(new CustomEvent("aryanzz:auth-change",{detail:{userId:String(user?.id||""),authenticated:!!user,localOnly:!!localOnly}}));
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
    $("aryAuthTitle").textContent = id === "aryRegisterForm" ? "Buat akun ARYANZZ." : id === "aryLoginForm" ? "Selamat datang kembali." : id === "aryResetStartForm" ? "Reset password." : "Verifikasi OTP.";
    const foot = $("aryAuthFoot");
    if (foot) foot.hidden = true;
    say("");
    if(id==="aryLoginForm")void setupLoginChallenge();
  }
  function mode(value) {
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
    const scrollBox = gate?.querySelector(".ary-auth-shell");
    if (scrollBox) scrollBox.scrollTop = 0;
  }
  async function post(path, data) {
    const response = await fetch(path, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(data) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) { const error = new Error(result.error || "Permintaan belum berhasil."); error.code = result.code || ""; error.status = response.status; error.retryAfterSeconds=Number(result.retryAfterSeconds||0); throw error; }
    return result;
  }
  async function get(path) {
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) { const error = new Error(result.error || "Permintaan belum berhasil."); error.code = result.code || ""; error.status = response.status; error.retryAfterSeconds=Number(result.retryAfterSeconds||0); throw error; }
    return result;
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
  function selectedRegisterMethod(){
    const selected=$("aryRegMethod")?.value;
    if(selected==="email"&&(config.publicEmailRegistrationReady===true||(config.registrationReady===true&&config.emailSandboxMode===true)))return "email";
    if(selected==="phone"&&config.phoneOtpReady===true)return "phone";
    return "id";
  }
  function syncRegistrationMode(){
    const method=$("aryRegMethod"),emailEnabled=config.publicEmailRegistrationReady===true||(config.registrationReady===true&&config.emailSandboxMode===true),phoneEnabled=config.phoneOtpReady===true;
    if(method){
      const emailOption=method.querySelector('option[value="email"]'),phoneOption=method.querySelector('option[value="phone"]');
      if(emailOption){emailOption.disabled=!emailEnabled;emailOption.textContent=config.emailSandboxMode?"Verifikasi email · OTP (khusus penguji)":"Verifikasi email · kode OTP";}
      if(phoneOption){phoneOption.disabled=!phoneEnabled;phoneOption.textContent=phoneEnabled?"Verifikasi nomor HP · SMS OTP":"Verifikasi nomor HP · SMS OTP (belum aktif)";}
      if((method.value==="email"&&!emailEnabled)||(method.value==="phone"&&!phoneEnabled))method.value="id";
      method.disabled=!config.ready;
    }
    const selected=selectedRegisterMethod(),idOnly=config.ready&&selected==="id";
    const assignedWrap=$("aryRegAssignedIdWrap");
    if(assignedWrap){assignedWrap.hidden=selected==="email";assignedWrap.style.display=selected==="email"?"none":"";}
    const emailInput=$("aryRegEmail");
    if(emailInput){
      emailInput.required=selected==="email";
      emailInput.disabled=selected!=="email";
      const wrapper=emailInput.closest("label");
      if(wrapper){wrapper.hidden=selected!=="email";wrapper.style.display=selected!=="email"?"none":"";}
    }
    const phoneInput=$("aryRegPhone"),phoneWrap=$("aryRegPhoneWrap");
    if(phoneInput){phoneInput.required=selected==="phone";phoneInput.disabled=selected!=="phone";}
    if(phoneWrap){phoneWrap.hidden=selected!=="phone";phoneWrap.style.display=selected!=="phone"?"none":"";}
    const hint=$("aryAuthModeHint");
    if(hint){
      hint.textContent=idOnly
        ?"Daftar tanpa email: ID pengunjung ARYANZZ di perangkat ini akan diaktifkan dengan password. Simpan ID dan password."
        :selected==="phone"?"Kami mengirim SMS OTP ke nomor HP kamu untuk memverifikasi kepemilikan nomor. ID ARYANZZ tetap sama."
        :config.emailSandboxMode
          ?"OTP email masih dalam mode uji. Hanya alamat penguji yang diizinkan dapat menerima kode; pengiriman publik memerlukan domain pengirim terverifikasi."
          :emailEnabled?"Kode OTP dikirim ke email aktif kamu. ID ARYANZZ tetap sama.":"Gunakan pendaftaran ID; OTP email belum dikonfigurasi.";
      hint.hidden=false;
    }
    const button=$("aryRegisterSubmit");
    if(button)button.textContent=idOnly?"Aktifkan ID ARYANZZ":selected==="phone"?"Kirim OTP lewat SMS":selected==="email"?"Kirim kode verifikasi email":"Buat akun lokal di HP ini";
  }
  function startOtpResendCooldown(seconds=60){
    if(otpResendInterval!==null)clearInterval(otpResendInterval);
    let remaining=Math.max(0,Math.ceil(seconds));
    const button=$("aryRegisterOtpResend");
    const paint=()=>{if(button){button.disabled=remaining>0;button.textContent=remaining>0?"Kirim ulang OTP ("+remaining+" detik)":"Kirim ulang OTP";}};
    paint();
    if(remaining>0)otpResendInterval=setInterval(()=>{remaining--;paint();if(remaining<=0){clearInterval(otpResendInterval);otpResendInterval=null;}},1000);
  }
  async function ensureAssignedId(){
    if(selectedRegisterMethod()==="email")return;
    const input=$("aryRegAssignedId");
    if(!input||/^ARY-[A-Z0-9]{10}$/.test(input.value))return;
    try{
      const guest=await window.ARYANZZGuestAccess?.restoreGuest?.();
      if(guest?.ok&&/^ARY-[A-Z0-9]{10}$/.test(String(guest.user?.id||"")))
        input.value=String(guest.user.id);
    }catch{}
  }
  async function register(event) {
    event.preventDefault();
    const fullName = $("aryRegName").value.trim(), email = normalizeEmail($("aryRegEmail").value), phone=String($("aryRegPhone")?.value||"").trim(), password = $("aryRegPassword").value, confirm = $("aryRegPasswordConfirm").value;
    const selected=selectedRegisterMethod();
    if (fullName.length < 2 || fullName.length > 80) return say("Nama lengkap harus 2–80 karakter.", true);
    const idOnly=config.ready&&selected==="id";
    if (selected==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say("Masukkan email yang valid.", true);
    if (selected==="phone"&&!/^(?:08\d{8,11}|628\d{8,11}|\+628\d{8,11})$/.test(phone.replace(/[\s().-]/g,"")))return say("Masukkan nomor HP Indonesia yang benar (08... atau +628...).",true);
    if (!validPassword(password)) return say("Password minimal 12 karakter, gunakan huruf besar, huruf kecil, angka, dan simbol.", true);
    if (password !== confirm) return say("Konfirmasi password harus sama persis dengan password utama.", true);
    const button = $("aryRegisterSubmit"); button.disabled = true; button.textContent = "Memproses pendaftaran…";
    try {
      const deviceHash = await currentDeviceHash();
      if(config.ready){
        // Both ID and email registration must start from the authenticated
        // guest session issued by the server on this same browser.
        const guest=await window.ARYANZZGuestAccess?.restoreGuest?.();
        if(!guest?.ok||guest.user?.role!=="guest")
          throw new Error("ID pengunjung belum siap atau sudah aktif. Muat ulang halaman; untuk akun yang sudah aktif gunakan Masuk.");
        if($("aryRegAssignedId")&&/^ARY-[A-Z0-9]{10}$/.test(String(guest.user.id||"")))
          $("aryRegAssignedId").value=String(guest.user.id);
      }
      if(idOnly){
        const result=await post("/api/auth/guest/claim",{
          fullName,password,passwordConfirm:confirm,deviceHash
        });
        setUser(result.user,false);
        $("aryRegPassword").value="";
        $("aryRegPasswordConfirm").value="";
        say(result.message||"ID ARYANZZ berhasil diaktifkan. Kamu sekarang dapat masuk dengan ID dan password.");
        return;
      }
      if(config.ready && config.phoneOtpReady===true && selected==="phone"){
        const result=await post("/api/auth/phone/register/start",{
          fullName,phone,password,passwordConfirm:confirm,deviceHash
        });
        pendingPhone=phone;pendingEmail="";pendingRegisterMethod="phone";
        $("aryRegisterVerifyEmail").textContent=phone.replace(/\d(?=\d{4})/g,"•");
        $("aryRegisterCodeLabel").firstChild.textContent="Kode OTP SMS";
        $("aryRegisterCode").value="";
        showStep("aryRegisterVerifyForm");
        startOtpResendCooldown(result.retryAfterSeconds||60);
        say(result.message||"SMS OTP dikirim ke nomor kamu.");
        return;
      }
      if (config.ready && (config.publicEmailRegistrationReady===true || (config.registrationReady===true && config.emailSandboxMode===true)) && selected==="email") {
        const result = await post("/api/auth/register/start", {
          fullName, email, password, passwordConfirm: confirm,
          deviceHash
        });
        pendingEmail = email;pendingPhone="";pendingRegisterMethod="email"; $("aryRegisterVerifyEmail").textContent = email;
        $("aryRegisterCodeLabel").firstChild.textContent="Kode OTP email";
        $("aryRegisterCode").value="";showStep("aryRegisterVerifyForm");
        startOtpResendCooldown(60);
        say(result.message || "Kode verifikasi pendaftaran telah dikirim ke email kamu.");
        return;
      }
      const users = readUsers();
      if (!Array.isArray(users)) return say("Penyimpanan browser tidak dapat dibaca. Periksa izin penyimpanan.", true);
      if (users.some(u => storedEmail(u) === email)) return say("Email tersebut sudah terdaftar pada browser ini.", true);
      if (users.some(u => u.deviceKeyHash === deviceHash)) return say("Dilarang! Pakai akun utama kamu yang sudah terhubung di perangkat ini.", true);
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const [hash, deviceKeyHash] = await Promise.all([passwordHash(password, salt, 100000), Promise.resolve(deviceHash)]);
      const user = {
        id:"ARY-" + Array.from(crypto.getRandomValues(new Uint8Array(5)), b => b.toString(16).padStart(2,"0")).join("").toUpperCase(),
        fullName, email, salt, passwordHash:hash, iterations:100000, deviceKeyHash,
        createdAt:Date.now(), localOnly:true
      };
      users.push(user); localStorage.setItem(USERS_KEY, JSON.stringify(users));
      saveLocalSession(user); setUser(user, true);
      say("Akun lokal berhasil dibuat pada browser ini. Untuk akun online lintas perangkat, aktifkan verifikasi email terlebih dahulu.");
    } catch (error) {
      const wait=Number(error.retryAfterSeconds||0);
      if(error.code==="ACCOUNT_ALREADY_ACTIVATED"||error.code==="NOT_A_GUEST"||error.code==="PRIMARY_DEVICE_ACCOUNT"){
        mode("login");
        return say("ID di perangkat ini sudah pernah diaktifkan. Masuk memakai ID dan password akun yang ada, jangan mendaftar ulang.",true);
      }
      say("Pendaftaran belum berhasil ("+(error.code||"UNKNOWN")+"): "+error.message+(wait>0?" · Coba lagi dalam "+Math.ceil(wait/60)+" menit.":""),true);
    }
    finally { button.disabled = false; syncRegistrationMode(); }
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
  async function login(event) {
    event.preventDefault();
    const enteredIdentifier=$("aryLoginIdentifier").value.trim(),password=$("aryLoginPassword").value;
    const validEntered=/^ARY-[A-Z0-9]{10}$/i.test(enteredIdentifier)||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enteredIdentifier)||/^(?:08\d{8,11}|628\d{8,11}|\+628\d{8,11})$/.test(enteredIdentifier.replace(/[\s().-]/g,""));
    // Mobile Chrome password managers can replace the ARY ID with the signup
    // full name when focus moves to the password field. A successful original-
    // device reset provides a server-verified ID; prefer that ID only if the
    // autofilled value is not a valid ID or email.
    const identifier=verifiedPostResetLoginId&&!validEntered
      ?verifiedPostResetLoginId:enteredIdentifier;
    if(identifier!==enteredIdentifier)$("aryLoginIdentifier").value=identifier;

    if (!identifier || !password) return say("Masukkan email/ID dan password.", true);
    if(!/^ARY-[A-Z0-9]{10}$/i.test(identifier)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)&&!/^(?:08\d{8,11}|628\d{8,11}|\+628\d{8,11})$/.test(identifier.replace(/[\s().-]/g,"")))
      return say("Masuk menggunakan ID ARYANZZ, email, atau nomor HP terverifikasi; bukan nama lengkap.",true);
    if(turnstileReady()&&!loginCaptchaToken){
      void setupLoginChallenge();
      return say("Selesaikan verifikasi Cloudflare (CAPTCHA) sebelum masuk.",true);
    }
    const button = $("aryLoginSubmit"); button.disabled = true; button.textContent = "Memeriksa…";
    try {
      if (config.ready) {
        try {
          const result = await post("/api/auth/login", { identifier, password, turnstileToken:loginCaptchaToken, deviceHash: await currentDeviceHash() });
          setUser(result.user, false); verifiedPostResetLoginId=""; $("aryLegacyMigrate").hidden = true;
          say(result.message || "Berhasil masuk. Akun ditemukan menggunakan email atau ID ARYANZZ.");
          return;
        } catch (error) {
          if(error.code==="GUEST_NEEDS_PASSWORD"){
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
      button.disabled = false; button.textContent = "Masuk ke ARYANZZ";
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
      const isId=/^ARY-[A-Z0-9]{10}$/i.test(email);
      if (!isId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return say("Masukkan ID ARYANZZ (ARY-XXXXXXXXXX) atau email akun yang terdaftar.", true);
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
        $("aryResetProgressResult").querySelector("small").textContent = (resetUsesIdAccount?"ID ":"Email/ID ") + resetVerifiedUserId + " dan perangkat terdaftar cocok.";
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
      const verifiedLoginIdentity = resetUsesIdAccount ? String(resetVerifiedUserId||"").toUpperCase() : email;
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
  function openAccount(initialMode="login"){
    window.ARYANZZAccountOpen=true;
    if(gate){gate.style.removeProperty("display");gate.hidden=false;gate.setAttribute("aria-hidden","false");}
    mode(initialMode==="register"?"register":"login");
    if(initialMode==="register")void ensureAssignedId();
    // Do not autofocus a hidden login field when opening registration on
    // Android: this could reopen the keyboard and obscure the active form.
  }
  function closeAccount(){
    window.ARYANZZAccountOpen=false;
    if(gate){gate.hidden=true;gate.setAttribute("aria-hidden","true");}
  }
  window.ARYANZZAccount=Object.freeze({open:openAccount,close:closeAccount,getUser:()=>window.aryanzzAuthUser||null});
  async function init() {
    if (!gate) return;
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
    $("aryAccountOpen")?.addEventListener("click",()=>openAccount("login"));
    $("aryAuthClose")?.addEventListener("click",closeAccount);
    gate.addEventListener("click",event=>{if(event.target===gate)closeAccount();});
    $("accountLogout")?.addEventListener("click", async () => {
      try { await post("/api/auth/logout", {}); } catch {}
      try { localStorage.removeItem(SESSION_KEY); } catch {}
      setUser(null);closeAccount();mode("login");
      if(window.ARYANZZGuestAccess?.restoreGuest){try{await window.ARYANZZGuestAccess.restoreGuest()}catch{}}
      say("Kamu sudah keluar dari akun.");
    });
    config = { ready:false, registrationReady:false, publicEmailRegistrationReady:false, phoneOtpReady:false, emailSandboxMode:false, moderationReady:false, captchaRequired:false, captchaSiteKey:"", missingLogin:[], missingRegistration:[] };
    try {
      const remoteConfig = await get("/api/auth/config");
      config = { ready: remoteConfig.loginReady === true || remoteConfig.ready === true, registrationReady: remoteConfig.registrationReady === true,
        publicEmailRegistrationReady:remoteConfig.publicEmailRegistrationReady===true,phoneOtpReady:remoteConfig.phoneOtpReady===true,
        emailSandboxMode:remoteConfig.emailSandboxMode===true, moderationReady:remoteConfig.moderationReady===true,
        captchaRequired:remoteConfig.captchaRequired===true,captchaSiteKey:String(remoteConfig.captchaSiteKey||""),
        missingLogin:Array.isArray(remoteConfig.missingLogin)?remoteConfig.missingLogin:[],
        missingRegistration:Array.isArray(remoteConfig.missingRegistration)?remoteConfig.missingRegistration:[] };
    } catch(error) {
      if(error.code==="ACCOUNT_BANNED"||error.code==="DEVICE_BANNED"){showModerationBlock(error.message);return;}
    }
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
    if(!authWasOpened&&$("aryAuthTitle"))$("aryAuthTitle").textContent="Masuk atau daftar ARYANZZ";
    if($("aryAuthIntro"))$("aryAuthIntro").querySelector("p")?.replaceChildren(document.createTextNode(
      "Aktifkan ID ARYANZZ tanpa email, atau pilih verifikasi email bila tersedia. Satu ID tersimpan untuk akun dan Membership."
    ));
    if(config.ready){
      try{
        const current=await get("/api/auth/me");
        if(current.user && current.user.role!=="guest"){setUser(current.user,false);return;}
        // Returning guest IDs already have a server session and device-lock
        // cookie. Do not show the signup modal again on every refresh.
        if(current.user?.role==="guest"){
          let known="";
          try{known=localStorage.getItem("aryanzz.public.guest.id.v1")||"";}catch{}
          if(known===current.user.id){setUser({...current.user,guest:true},false);return;}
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
    if($("aryRegisterSubmit")){$("aryRegisterSubmit").disabled=false;syncRegistrationMode();}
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
    if(!window.aryanzzAuthUser && !window.ARYANZZAccountOpen && !/^ARY-[A-Z0-9]{10}$/.test(priorIdentity)){
      openAccount("register");
      say("Buat akun dengan ID ARYANZZ, atau pilih Masuk jika sudah memiliki akun.");
    }
    if (!window.crypto?.subtle || !window.crypto?.getRandomValues) say("Browser ini tidak mendukung Web Crypto. Gunakan Chrome terbaru melalui HTTPS.", true);
  }
  const startAuthInit=()=>Promise.resolve(init()).catch(error=>{console.warn("[ARYANZZ_AUTH] init_failed",error?.message||"unknown");return null;});
  window.aryanzzAuthReady=new Promise(resolve=>{
    const start=()=>startAuthInit().then(resolve);
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
    else start();
  });
})();