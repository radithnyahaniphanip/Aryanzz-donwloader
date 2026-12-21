(() => {
  "use strict";
  const root = document.getElementById("membership");
  if (!root) return;

  const byId = id => document.getElementById(id);
  const state = {
    catalog: null,
    membership: { tier: "free", planName: "Free", status: "free" },
    orders: [],
    period: "monthly",
    selectedPlan: null,
    activeOrderId: "",
    pollTimer: null,
    pollCountdownTimer: null,
    activeOrderProvider: "",
    countdownTimer: null,
    receiptTimer: null,
    expiryTimer: null,
    cart: null,
    checkoutEnabled: false,
    identityReady: false,
    paymentConfig: null,
    paymentMethod: "qris",
    paymentMethods: [],
    paymentQuote: null,
    quoteBusy: false,
    checkoutBusy: false,
    gatewayAttemptedForCart: "",
    rateLimitUntil: 0,
    rateLimitAttempts: 0,
    rateLimitSource: "airpay",
    rateLimitOrigin: "local",
    rateLimitTimer: null
  };

  const rank = { free: 0, starter: 1, pro: 2, ultra: 3, max: 4 };
  const money = value => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(value || 0));

  const trakteerMethodNames={dana:"DANA",gopay:"GoPay",ovo:"OVO",qris:"QRIS"};
  function trakteerBreakdownRows(breakdown) {
    const b=breakdown||{};
    const rows=[["Harga membership",money(b.baseAmount??0)]];
    const components=[
      ["Biaya pembayaran",b.paymentFee],
      ["Biaya transfer",b.transferFee],
      ["Biaya platform",b.platformFee],
      ["Biaya platform tambahan",b.extraPlatformFee]
    ];
    let hasComponent=false;
    components.forEach(([label,value])=>{
      if(value!==null&&value!==undefined){rows.push([label,money(value)]);hasComponent=true;}
    });
    if(b.ppnAmount!==null&&b.ppnAmount!==undefined){
      const taxLabel=Number(b.ppnRate)>0?"PPN ("+String(b.ppnRate)+"%)":"PPN";
      rows.push([taxLabel,money(b.ppnAmount)]);
    }else if(Number(b.ppnRate)>0){
      rows.push(["Tarif PPN",String(b.ppnRate)+"% · nominal tidak dirinci Trakteer"]);
    }
    if(!hasComponent&&Number(b.feeAmount)>0)rows.push(["Biaya pembayaran",money(b.feeAmount)]);
    rows.push(["Total pembayaran",money(b.totalAmount??b.baseAmount??0)]);
    return rows;
  }

  function renderTrakteerBreakdown(target, breakdown) {
    if(!target)return;
    target.replaceChildren();
    trakteerBreakdownRows(breakdown).forEach(([label,value])=>{
      const row=make("div","ary-auto-receipt-row");
      row.append(make("span","",label),make("strong","",value));
      target.append(row);
    });
  }

  function syncTrakteerPayButton() {
    const button=byId("membershipTrakteerStart");
    if(!button)return;
    const phone=String(byId("membershipOvoPhone")?.value||"").replace(/[\\s-]/g,"");
    const validOvo=state.paymentMethod!=="ovo"||/^08\\d{8,12}$/.test(phone);
    button.disabled=state.checkoutBusy||state.quoteBusy||!state.paymentQuote||!validOvo;
    button.textContent=state.quoteBusy?"Menghitung total…":"Bayar Sekarang";
  }

  async function refreshTrakteerQuote() {
    if(!state.selectedPlan||!state.paymentMethod)return;
    const section=byId("membershipTrakteerQuote");
    const rows=byId("membershipTrakteerQuoteRows");
    const note=byId("membershipTrakteerQuoteNote");
    state.quoteBusy=true;
    state.paymentQuote=null;
    if(section)section.hidden=false;
    if(rows)rows.replaceChildren(make("p","","Mengambil rincian biaya terbaru dari Trakteer…"));
    if(note)note.textContent="Total akan mengikuti tarif metode pembayaran yang dipilih.";
    syncTrakteerPayButton();
    try{
      const result=await api("/api/membership/payment-quote",{
        method:"POST",
        body:JSON.stringify({planId:state.selectedPlan.id,billingPeriod:state.period,paymentMethod:state.paymentMethod})
      });
      if(!result.response.ok||!result.data?.ok)throw new Error(result.data?.error||"Rincian pembayaran belum tersedia.");
      state.paymentQuote=result.data.quote;
      renderTrakteerBreakdown(rows,state.paymentQuote);
      if(note){
        note.textContent=state.paymentQuote.ppnAmount!==null&&state.paymentQuote.ppnAmount!==undefined
          ?"Biaya gateway, biaya transfer, dan PPN mengikuti rincian yang dikirim Trakteer."
          :Number(state.paymentQuote.ppnRate)>0
            ?"Trakteer melaporkan tarif PPN "+state.paymentQuote.ppnRate+"%; nilai pajak tidak dipisahkan sebagai nominal tersendiri pada respons."
            :"Rincian pajak terpisah tidak dilaporkan untuk metode ini oleh Trakteer.";
      }
      setMessage("Total pembayaran "+money(state.paymentQuote.totalAmount)+" untuk "+(trakteerMethodNames[state.paymentMethod]||state.paymentMethod)+".","info");
    }catch(error){
      state.paymentQuote=null;
      if(rows)rows.replaceChildren(make("p","","Rincian biaya gagal dimuat."));
      if(note)note.textContent=error.message||"Coba pilih metode pembayaran kembali.";
      setMessage(error.message||"Rincian pembayaran belum dapat dimuat.","warning");
    }finally{
      state.quoteBusy=false;
      syncTrakteerPayButton();
    }
  }

  async function loadTrakteerPaymentMethods() {
    const grid=byId("membershipMethodGrid");
    if(!grid)return;
    grid.hidden=false;
    grid.replaceChildren();
    const result=await api("/api/membership/payment-methods",{method:"GET"});
    if(!result.response.ok||!result.data?.ok)throw new Error(result.data?.error||"Metode pembayaran Trakteer belum dapat dimuat.");
    state.paymentMethods=Array.isArray(result.data.methods)?result.data.methods:[];
    if(!state.paymentMethods.length)throw new Error("DANA, GoPay, OVO, dan QRIS sedang tidak tersedia di Trakteer.");
    if(!state.paymentMethods.some(item=>item.id===state.paymentMethod)){
      state.paymentMethod=state.paymentMethods.some(item=>item.id==="qris")?"qris":state.paymentMethods[0].id;
    }
    state.paymentMethods.forEach(method=>{
      const button=make("button","ary-pay-method"+(method.id===state.paymentMethod?" selected":""));
      button.type="button";
      button.dataset.aryPayMethod=method.id;
      const title=make("strong","",method.name||trakteerMethodNames[method.id]||method.id.toUpperCase());
      const description=make("small","",method.loginRequired?"Mungkin memerlukan login Trakteer":method.description||"Checkout langsung melalui Trakteer");
      button.append(title,description);
      button.addEventListener("click",async()=>{
        if(state.checkoutBusy||state.quoteBusy)return;
        state.paymentMethod=method.id;
        state.paymentQuote=null;
        grid.querySelectorAll("[data-ary-pay-method]").forEach(item=>item.classList.toggle("selected",item===button));
        byId("membershipOvoPhoneField").hidden=method.id!=="ovo";
        await refreshTrakteerQuote();
      });
      grid.append(button);
    });
    byId("membershipOvoPhoneField").hidden=state.paymentMethod!=="ovo";
    await refreshTrakteerQuote();
  }
  const priceForPeriod = (plan, period) => period === "yearly" ? plan.yearlyPrice : period === "weekly" ? (plan.weeklyPrice || Math.max(1000, Math.round(plan.monthlyPrice * 7 / 3000) * 1000)) : plan.monthlyPrice;
  const periodLabel = period => period === "yearly" ? "Tahunan" : period === "weekly" ? "Mingguan" : "Bulanan";
  const periodUnit = period => period === "yearly" ? "tahun" : period === "weekly" ? "minggu" : "bulan";
  // Durations are tier-specific; old paid invoices keep their recorded days.
  const planDurationDays=(period,planId)=>{
    const plan=(state.catalog?.plans||[]).find(p=>p.id===planId);
    if(period==="yearly")return Number(plan?.yearlyDurationDays||365);
    const index={starter:0,pro:1,ultra:2,max:3}[planId]??0;
    if(period==="weekly")return Number(plan?.weeklyDurationDays||[7,14,21,28][index]);
    return Number(plan?.durationDays||[30,60,90,120][index]);
  };
  const periodDuration=(period,planId,recordedDays)=>String(Number(recordedDays)||planDurationDays(period,planId))+" hari";
  const RECEIPT_DISPLAY_MS=40000;
  const paidTimestamp=value=>typeof value==="number"?value:(Date.parse(String(value||""))||0);
  function membershipActive(){
    const m=state.membership;
    return !!(m&&m.status==="active"&&(m.expiresAt==null||Number(m.expiresAt)>Date.now()));
  }
  function checkMembershipExpiry(){
    if(membershipActive()||state.membership?.status!=="active")return;
    state.membership={...state.membership,status:"expired",tier:"free",planName:"Free"};
    renderAccount();renderPlans();renderCart();
    window.dispatchEvent(new CustomEvent("aryanzz:membership-updated",{
      detail:{tier:"free",billingPeriod:state.membership.billingPeriod||"monthly",status:"expired"}
    }));
    const open=document.querySelector("#toolsArea > .panel.active");
    const trigger=open&&document.querySelector('[data-panel="'+CSS.escape(open.id)+'"][data-membership-min]');
    if(trigger&&!canAccessTier(trigger.dataset.membershipMin))window.aryanzzShowPanel?.("membership");
    void refreshMe().catch(()=>{});
  }
  function armMembershipExpiry(){
    if(state.expiryTimer)clearTimeout(state.expiryTimer);
    state.expiryTimer=null;
    if(state.membership?.status!=="active"||state.membership.expiresAt==null)return;
    const left=Number(state.membership.expiresAt)-Date.now();
    if(left<=0){checkMembershipExpiry();return}
    state.expiryTimer=setTimeout(()=>{
      state.expiryTimer=null;
      if(Number(state.membership?.expiresAt)>Date.now())armMembershipExpiry();
      else checkMembershipExpiry();
    },Math.min(left,2147483647));
  }

  async function api(path, options) {
    const opts = options || {};
    const headers = new Headers(opts.headers || {});
    if (opts.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const response = await fetch(path, {
      ...opts,
      headers,
      credentials: "same-origin",
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  }

  function setMessage(message, kind) {
    const target = byId("membershipStatus");
    if (!target) return;
    target.textContent = String(message || "");
    target.dataset.kind = kind || "info";
  }

  function setCheckoutError(message, code) {
    const panel = byId("membershipCheckoutError");
    if (!panel) return;
    const error = String(message || "");
    const invalidKey = code === "AIRPAY_INVALID_API_KEY" || /invalid api key|kunci API AirPay ditolak/i.test(error);
    const merchantBlocked = code === "AIRPAY_MERCHANT_BLOCKED";
    const apiForbidden = code === "AIRPAY_API_FORBIDDEN";
    const sandboxBlocked = code === "AIRPAY_SANDBOX_PRODUCTION_BLOCKED";
    const unconfigured = code === "AIRPAY_KEY_NOT_CONFIGURED";
    const noIdentity = code === "ARYANZZ_IDENTITY_NOT_READY";
    const localCooldown = code === "ARYANZZ_CHECKOUT_COOLDOWN";
    const rateLimited = code === "AIRPAY_RATE_LIMITED";
    const report = byId("membershipAirPayDiagnostic");
    if (report) { report.hidden = true; report.open = false; }
    byId("membershipCheckoutErrorTitle").textContent = localCooldown ? "Jeda keamanan ARYANZZ (20 detik)" : rateLimited
      ? "QRIS AirPay belum tersedia (429)" : merchantBlocked
      ? "AirPay menolak merchant (403)" 
      : apiForbidden
        ? "Akses API QRIS AirPay ditolak (403)"
      : sandboxBlocked
        ? "Key sandbox tidak boleh dipakai untuk Membership live"
        : invalidKey
          ? "API Key AirPay tidak valid (401)"
          : unconfigured
            ? "Gateway pembayaran belum dikonfigurasi"
            : noIdentity
              ? "Identitas perangkat belum siap"
              : "Invoice belum berhasil dibuat";
    byId("membershipCheckoutErrorText").textContent = localCooldown
      ? "Lima percobaan QRIS dalam waktu singkat. ARYANZZ memberi jeda 20 detik agar tombol tidak diklik berulang; ini berbeda dengan batas resmi AirPay."
      : rateLimited
      ? state.rateLimitOrigin === "provider"
        ? "AirPay menolak penerbitan tagihan dan memberikan jeda resmi. Paket tetap tersimpan. Jangan mencoba ulang selama pembatasan berlaku."
        : "AirPay menolak membuat QRIS. Tidak ada pembayaran yang terjadi dan paketmu tetap tersimpan. Percobaan berulang belum tentu berhasil; hubungi bantuan merchant AirPay bila terus ditolak." : merchantBlocked
      ? "AirPay menolak pembuatan invoice (HTTP 403). Dokumentasi AirPay menyebut kode ini sebagai status merchant dibanned. Status akun/izin API perlu diperiksa oleh dukungan AirPay; masuk dasbor saja tidak memastikan API QRIS live sudah aktif."
      : apiForbidden
        ? "AirPay belum menerbitkan invoice (HTTP 403), jadi belum ada QRIS yang bisa dipindai. Error ini datang dari gateway, bukan karena akun ARYANZZ diblokir. Minta dukungan AirPay memeriksa izin API QRIS untuk API Key live yang terpasang. Key sandbox berawalan ak_test_ hanya untuk simulasi dan tidak dapat menerima pembayaran sungguhan."
      : sandboxBlocked
        ? "Kunci ak_test_ hanya untuk pengujian tanpa uang sungguhan pada Worker staging. Jangan menggunakannya untuk membership produksi."
        : invalidKey
          ? "AirPay menolak kunci server. Pengelola website perlu memasang API Key live valid melalui Secret Cloudflare. Jangan kirim kunci lewat chat."
          : unconfigured
            ? "AIRPAY_API_KEY live harus tersedia sebagai Secret pada server. Tidak ada QR yang bisa ditampilkan sebelum invoice resmi dibuat."
            : noIdentity
              ? "Sesi perangkat belum siap. Muat ulang website dan coba lagi setelah ID ARYANZZ tersedia."
              : (error || "Ada kendala saat menghubungkan layanan pembayaran.");
    panel.hidden = !error;
    byId("membershipCheckoutRetry").hidden = invalidKey || merchantBlocked || apiForbidden || sandboxBlocked || unconfigured || noIdentity;
    const supportLink = byId("membershipCheckoutSupport");
    if (supportLink) supportLink.hidden = !(merchantBlocked || apiForbidden || rateLimited);
  }

  function showAirPayDiagnostic(details = {}) {
    const section = byId("membershipAirPayDiagnostic");
    const target = byId("membershipAirPayDiagnosticText");
    if (!section || !target) return;
    const clean = (value, max = 110) => String(value || "")
      .replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, max);
    const occurredAt = new Date().toISOString();
    const lines = [
      "Laporan masalah QRIS ARYANZZ",
      "Waktu (UTC): " + occurredAt,
      "API: POST /api/qris/create",
      "HTTP: 429 (Too Many Requests)",
      "Referensi ARYANZZ: " + (clean(details.diagnosticId) || "tidak tersedia"),
      "Referensi AirPay: " + (clean(details.gatewayRequestId) || "tidak diberikan"),
      "Kode provider: " + (clean(details.gatewayCode) || "tidak diberikan"),
      "Retry-After resmi: " + (details.rateLimitOrigin === "provider"
        ? Math.max(0, Number(details.retryAfterSeconds) || 0) + " detik"
        : "tidak diberikan"),
      "Catatan: kunci API dan data pribadi tidak disertakan."
    ];
    target.textContent = lines.join("\n");
    section.hidden = false;
  }

  function syncAirPayCooldownUI() {
    const remaining = Math.max(0, Math.ceil((state.rateLimitUntil - Date.now()) / 1000));
    const hasThrottle = state.rateLimitAttempts > 0;
    const retry = byId("membershipCheckoutRetry");
    const methods = document.querySelectorAll("#membershipMethodGrid [data-ary-pay-method]");
    // An AirPay-specific upstream cooldown must not lock an independently
    // configured Kaskuy gateway; ARYANZZ's own anti-spam cooldown still applies.
    const independentBackup=state.paymentConfig?.kaskuyFallbackReady===true&&state.rateLimitSource!=="aryanzz";
    const blocked = remaining > 0 && !independentBackup;
    if (hasThrottle && retry) {
      retry.hidden = false;
      retry.disabled = blocked || state.checkoutBusy || !!state.activeOrderId;
      retry.textContent = blocked
        ? (state.rateLimitSource === "aryanzz" || state.rateLimitOrigin !== "provider" ? "Jeda keamanan " : "Jeda AirPay ") + Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0")
        : "Coba terbitkan QRIS";
      const errorText = byId("membershipCheckoutErrorText");
      if (!blocked && state.rateLimitUntil > 0 && errorText && !state.checkoutBusy) {
        errorText.textContent = "Jeda selesai. QRIS belum dibuat. Tekan Coba terbitkan QRIS hanya jika ingin mengirim satu permintaan baru.";
      }
    }
    methods.forEach(button => {
      button.disabled = blocked || state.checkoutBusy || !!state.activeOrderId;
    });
    const submit = byId("membershipCreateInvoice");
    if (submit) submit.disabled = blocked || state.checkoutBusy || !!state.activeOrderId;
    if (!blocked && state.rateLimitTimer) {
      window.clearInterval(state.rateLimitTimer);
      state.rateLimitTimer = null;
    }
    return blocked;
  }

  function showAirPayCooldown(details = {}) {
    const seconds = Math.max(0, Number(details.retryAfterSeconds) || 0);
    if (seconds <= 0 && !(Number(details.rateLimitUntil) > Date.now())) {
      // Upstream 429 without a Retry-After is an ERROR, not a wait
      // obligation for every visitor. Do not invent a countdown.
      state.rateLimitAttempts = 0;
      state.rateLimitUntil = 0;
      state.rateLimitOrigin = "unconfirmed";
      state.rateLimitSource = "airpay";
      setCheckoutError(details.message || "AirPay belum menerbitkan QRIS (429).", "AIRPAY_RATE_LIMITED");
      showAirPayDiagnostic(details);
      const retry = byId("membershipCheckoutRetry");
      if (retry) { retry.hidden = false; retry.disabled = false; retry.textContent = "Coba satu kali lagi"; }
      syncAirPayCooldownUI();
      return;
    }
    const until = Number(details.rateLimitUntil) || Date.now() + seconds * 1000;
    state.rateLimitUntil = Math.max(Date.now(), until);
    state.rateLimitAttempts = Math.max(1, Number(details.rateLimitAttempts) || 1);
    state.rateLimitSource = details.rateLimitSource === "aryanzz" || details.code === "ARYANZZ_CHECKOUT_COOLDOWN" ? "aryanzz" : "airpay";
    state.rateLimitOrigin = details.rateLimitOrigin === "provider" ? "provider" : details.rateLimitOrigin === "unconfirmed" ? "unconfirmed" : "local";
    setCheckoutError(
      state.rateLimitSource === "aryanzz" ? "Jeda pengaman setelah 5 percobaan checkout." : "AirPay sedang membatasi pembuatan invoice QRIS.",
      state.rateLimitSource === "aryanzz" ? "ARYANZZ_CHECKOUT_COOLDOWN" : "AIRPAY_RATE_LIMITED"
    );
    if (state.rateLimitSource === "airpay") showAirPayDiagnostic(details);
    syncAirPayCooldownUI();
    if (state.rateLimitUntil > Date.now() && !state.rateLimitTimer) {
      state.rateLimitTimer = window.setInterval(syncAirPayCooldownUI, 1000);
    }
  }

  async function checkAirPayReadiness() {
    // Explicit manual retry only: after the countdown no QR is created until
    // a person taps this button. A GET first checks shared server cooldown.
    if (state.checkoutBusy || state.activeOrderId || syncAirPayCooldownUI()) return;
    const retry = byId("membershipCheckoutRetry");
    if (retry) retry.disabled = true;
    try {
      const result = await api("/api/membership/payment-config", { method: "GET" });
      if (!result.response.ok || !result.data.ok) throw new Error("Status checkout belum dapat diperiksa.");
      state.paymentConfig = result.data;
      state.checkoutEnabled = !!(result.data.checkoutEnabled && result.data.identityReady);
      if (result.data.rateLimited) {
        showAirPayCooldown(result.data);
        return;
      }
      if (!state.checkoutEnabled) {
        setCheckoutError("Konfigurasi pembayaran belum siap. Periksa AirPay atau Kaskuy cadangan.", "AIRPAY_KEY_NOT_CONFIGURED");
        return;
      }
      state.rateLimitAttempts = 0;
      state.rateLimitUntil = 0;
      state.rateLimitOrigin = "local";
      setCheckoutError("");
      // This performs at most one new create call from a deliberate tap.
      await submitCheckout({ preventDefault() {} });
    } catch (error) {
      setCheckoutError(error.message || "Koneksi AirPay belum tersedia.", "AIRPAY_CREATE_FAILED");
    } finally { syncAirPayCooldownUI(); }
  }

  function formatDate(value) {
    if (!value) return "Belum aktif";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium", timeStyle: "short"
    }).format(date);
  }

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }

  function canAccessTier(requiredTier) {
    const current = membershipActive()
      ? String(state.membership.tier || "free").toLowerCase()
      : "free";
    return (rank[current] || 0) >= (rank[String(requiredTier || "free").toLowerCase()] || 0);
  }

  function renderFeatureLocks() {
    document.querySelectorAll("[data-membership-min]").forEach(element => {
      const required = String(element.dataset.membershipMin || "free").toLowerCase();
      const locked = !canAccessTier(required);
      element.dataset.membershipLocked = locked ? "true" : "false";
      if (element.classList.contains("tool")) {
        let tag = element.querySelector(".ary-membership-lock-tag");
        if (locked && !tag) {
          tag = make("span", "ary-membership-lock-tag", "🔒 " + required.toUpperCase());
          element.append(tag);
        } else if (!locked && tag) tag.remove();
      }
    });
  }

  function renderAccount() {
    const membership = state.membership || { tier: "free", planName: "Free", status: "free" };
    const active = membershipActive();
    const tier = active ? String(membership.tier || "free").toUpperCase() : "FREE";
    byId("membershipCurrentBadge").textContent = tier;
    byId("membershipAccountTitle").textContent = active
      ? "Membership " + (membership.planName || tier) + " aktif"
      : "Kamu menggunakan ARYANZZ Free";
    const recent=state.orders.find(order=>order.id===membership.sourceOrderId);
    const days=Number(membership.durationDays||recent?.durationDays||
      (membership.billingPeriod==="weekly"?7:membership.billingPeriod==="yearly"?365:30));
    const paid=paidTimestamp(recent?.paidAt);
    const extended=active&&paid&&Number(membership.expiresAt)>paid+(days+0.1)*86400000;
    byId("membershipAccountExpiry").textContent = active
      ? "Aktif sampai " + formatDate(membership.expiresAt) +
        (extended?" · Termasuk perpanjangan sebelumnya; setiap pembelian "+periodDuration(membership.billingPeriod,membership.tier,membership.durationDays||recent?.durationDays)+".":"")
      : "Pilih paket untuk membuka fasilitas member.";
    renderFeatureLocks();
  }

  function syncPlanNavigation() {
    const rail = byId("membershipPlans");
    const controls = byId("membershipPlanNavigation");
    if (!rail || !controls) return;
    const desktop = !window.matchMedia || window.matchMedia("(min-width: 900px)").matches;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    controls.hidden = !desktop || maxScroll <= 3;
    byId("membershipPlanPrev").disabled = rail.scrollLeft <= 3;
    byId("membershipPlanNext").disabled = rail.scrollLeft >= maxScroll - 3;
  }

  function movePlanRail(direction) {
    const rail = byId("membershipPlans");
    const card = rail.querySelector(".ary-membership-plan");
    const gap = Number.parseFloat(getComputedStyle(rail).columnGap) || 14;
    const step = (card ? card.getBoundingClientRect().width : Math.max(230, rail.clientWidth * .7)) + gap;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({ left: direction * step, behavior: reducedMotion ? "auto" : "smooth" });
  }

  function renderPlans() {
    const grid = byId("membershipPlans");
    grid.replaceChildren();
    const plans = state.catalog && Array.isArray(state.catalog.plans) ? state.catalog.plans : [];
    plans.forEach(plan => {
      const price = priceForPeriod(plan, state.period);
      const card = make("article", "ary-membership-plan" + (plan.id === "pro" ? " is-popular" : ""));
      const top = make("div", "ary-membership-plan-top");
      top.append(make("h3", "", plan.name + " · " + periodLabel(state.period)));
      top.append(make("span", "ary-membership-plan-label", plan.badge || plan.name.toUpperCase()));
      card.append(top);
      card.append(make("div", "ary-membership-plan-price", money(price)));
      card.append(make("div", "ary-membership-plan-period", "per paket · "+periodDuration(state.period,plan.id)));
      card.append(make("p", "ary-membership-plan-summary", plan.summary || ""));
      card.append(make("div", "ary-membership-plan-duration", "Akses " + periodDuration(state.period,plan.id)));
      const list = make("ul", "");
      const aiCreditCount=Number(plan.aiCredits?.[state.period]);
      const aiBenefits=make("div","ary-membership-ai-benefits");
      const shiroAvailable=Number.isSafeInteger(aiCreditCount)&&aiCreditCount>0;
      const creditLabel=Number.isSafeInteger(aiCreditCount)&&aiCreditCount>0
        ?aiCreditCount.toLocaleString("id-ID")+" kredit Shiro"
        :"Tidak termasuk";
      const creditRow=make("div","ary-membership-ai-benefit");
      creditRow.append(make("small","","KREDIT PAKET"),make("strong","",creditLabel));
      const accessRow=make("div","ary-membership-ai-benefit");
      accessRow.append(make("small","","AKSES SHIRO"),make("strong","",
        shiroAvailable?"Shiro ARYANZZ · "+periodDuration(state.period,plan.id):"Mulai paket Pro"));
      aiBenefits.append(creditRow,accessRow);
      card.append(aiBenefits);
      card.append(make("small","ary-membership-ai-benefits-note","Akses Shiro dan kredit aktif setelah pembayaran lunas serta terverifikasi."));

      (plan.features || []).forEach(feature => list.append(make("li", "", feature)));
      if(state.period==="yearly"&&["ultra","max"].includes(plan.id)){
        list.append(make("li","","Akses unduh MP4 2K, 4K, sampai 8K hanya bila kualitas asli tersedia dari penyedia"));
      }
      const slots = Number(plan.queueSlots?.[state.period] || 0);
      if (slots) list.append(make("li", "", "Antrean lokal hingga " + slots + " tautan sekaligus"));
      if ((plan.apkWithoutBrandingPeriods || []).includes(state.period)) list.append(make("li", "", "APK dan proyek Android tanpa watermark Base ARYANZZ APK"));
      if (state.period === "weekly" && Number(plan.weeklyUpdateSnoozeDays) > 0) {
        list.append(make("li", "", "Jangan tampilkan lagi: jeda notifikasi pembaruan "+plan.weeklyUpdateSnoozeDays+" hari, sekaligus update otomatis"));
      }
      card.append(list);
      const inCart = state.cart && state.cart.planId === plan.id && state.cart.period === state.period;
      const button = make("button", "ary-membership-select", inCart ? "✓ Di keranjang" : "＋ Tambah ke keranjang");
      button.type = "button";
      button.disabled = false;
      button.addEventListener("click", () => addToCart(plan));
      card.append(button);
      grid.append(card);
    });
    window.requestAnimationFrame(syncPlanNavigation);
  }

  function persistCart() {
    try {
      if (state.cart) sessionStorage.setItem("aryanzz_membership_cart_v1", JSON.stringify(state.cart));
      else sessionStorage.removeItem("aryanzz_membership_cart_v1");
    } catch {}
  }

  function restoreCart() {
    try {
      const saved = JSON.parse(sessionStorage.getItem("aryanzz_membership_cart_v1") || "null");
      const plan = state.catalog?.plans?.find(item => item.id === saved?.planId);
      if (plan && ["weekly", "monthly", "yearly"].includes(saved.period)) state.cart = { planId: plan.id, period: saved.period };
    } catch {}
    renderCart();
  }

  function clearCart() {
    state.cart = null;
    persistCart();
    renderCart();
    renderPlans();
  }

  function renderCart() {
    const cart = byId("membershipCart");
    if (!cart) return;
    const count = state.cart ? 1 : 0;
    byId("membershipCartCount").textContent = String(count);
    const button = byId("membershipCartToggle");
    if (button) button.setAttribute("aria-expanded", String(!cart.hidden));
    const items = byId("membershipCartItems");
    items.replaceChildren();
    const plan = state.cart && state.catalog?.plans?.find(item => item.id === state.cart.planId);
    if (!plan) {
      items.append(make("p", "ary-membership-cart-empty", "Keranjang masih kosong. Tambahkan satu paket dari daftar Membership."));
      byId("membershipCartTotal").textContent = money(0);
      byId("membershipCartCheckout").disabled = true;
      const hint = byId("membershipCartCheckoutHint");
      if (hint) { hint.hidden = true; hint.textContent = ""; }
      return;
    }
    const price = priceForPeriod(plan, state.cart.period);
    const row = make("div", "ary-membership-cart-item");
    const copy = make("div", "ary-membership-cart-item-copy");
    copy.append(make("strong", "", plan.name + " · " + periodLabel(state.cart.period)));
    copy.append(make("small", "", "Masa aktif " + periodDuration(state.cart.period,plan.id)));
    row.append(copy, make("b", "ary-membership-cart-item-price", money(price)));
    const remove = make("button", "ary-membership-cart-remove", "Hapus");
    remove.type = "button";
    remove.addEventListener("click", clearCart);
    row.append(remove);
    items.append(row);
    byId("membershipCartTotal").textContent = money(price);
    // A prior pending invoice should never make the cart button appear broken.
    // Offer to reopen/check the same invoice instead of creating a duplicate.
    const checkoutButton = byId("membershipCartCheckout");
    checkoutButton.disabled = false;
    checkoutButton.textContent = state.activeOrderId ? "Lihat tagihan sebelumnya →" : "Lanjut checkout →";
    const hint = byId("membershipCartCheckoutHint");
    if (hint) {
      hint.hidden = !!state.identityReady && !state.activeOrderId;
      hint.textContent = state.activeOrderId
        ? "Ada tagihan yang belum berstatus final. Tekan tombol untuk melihat atau mengecek tagihan itu; tidak akan dibuat QRIS kedua."
        : !state.identityReady ? "Akun/ID perangkat di HP ini belum siap. Tombol tetap bisa dibuka untuk melihat penyebabnya." : "";
    }
  }

  function addToCart(plan) {
    const replaced = !!state.cart && state.cart.planId !== plan.id;
    state.cart = { planId: plan.id, period: state.period };
    persistCart();
    renderCart();
    renderPlans();
    byId("membershipCart").hidden = false;
    byId("membershipCartToggle").setAttribute("aria-expanded", "true");
    setMessage(replaced
      ? "Keranjang diperbarui. Satu pesanan Membership hanya berisi satu paket."
      : "Paket " + plan.name + " ditambahkan ke keranjang.", "success");
    byId("membershipCart").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function openCheckout() {
    const plan = state.cart && state.catalog?.plans?.find(item => item.id === state.cart.planId);
    if (!plan) {
      setMessage("Tambahkan paket Membership ke keranjang terlebih dahulu.", "warning");
      return;
    }
    if (state.activeOrderId) {
      const originalOrderId = state.activeOrderId;
      let previous = state.orders.find(order => order.id === originalOrderId && order.status === "pending");
      if (!previous) {
        try {
          const status = await api("/api/membership/orders/status?orderId=" + encodeURIComponent(originalOrderId), { method: "GET" });
          if (status.response.ok && status.data?.ok) previous = status.data.order;
        } catch {}
      }
      if (previous && previous.status === "pending" && previous.replacementAllowed) {
        stopPolling();
        stopCountdown();
        closePaymentActions();
        state.activeOrderId = "";
        await refreshMe().catch(() => {});
        renderCart();
        return openCheckout();
      }
      if (previous && previous.status === "pending") {
        showPayment(previous, {
          qrUrl: previous.qrUrl,
          payUrl: previous.payUrl,
          totalAmount: previous.totalAmount,
          feeAmount: previous.feeAmount,
          expiryAt: previous.expiresAt
        });
        setMessage("Menampilkan kembali tagihan yang sudah ada. Tidak ada invoice kedua yang dibuat.", "pending");
      } else if (previous && ["paid","expired","failed","rejected","cancelled"].includes(previous.status)) {
        state.activeOrderId = "";
        stopPolling();
        await refreshMe().catch(() => {});
        renderCart();
        setMessage("Status tagihan sebelumnya: " + previous.status.toUpperCase() + ". Silakan lanjut checkout paket yang dipilih.", "info");
      } else {
        setMessage("Tagihan sebelumnya masih diperiksa AirPay. Buka riwayat atau periksa statusnya sebelum checkout baru.", "warning");
      }
      return;
    }
    state.selectedPlan = plan;
    const trakteerMode = state.paymentConfig?.provider === "Trakteer";
    state.period = state.cart.period;
    byId("membershipMonthly").classList.toggle("active", state.period === "monthly");
    byId("membershipWeekly").classList.toggle("active", state.period === "weekly");
    byId("membershipYearly").classList.toggle("active", state.period === "yearly");
    byId("membershipMonthly").setAttribute("aria-pressed", String(state.period === "monthly"));
    byId("membershipWeekly").setAttribute("aria-pressed", String(state.period === "weekly"));
    byId("membershipYearly").setAttribute("aria-pressed", String(state.period === "yearly"));
    const price = priceForPeriod(plan, state.period);
    byId("membershipCheckoutTitle").textContent = "Checkout " + plan.name;
    byId("membershipCheckoutSummary").textContent =
      money(price) + " untuk " + periodDuration(state.period,plan.id) + ".";
    byId("membershipCart").hidden = true;
    byId("membershipCartToggle").setAttribute("aria-expanded", "false");
    byId("membershipCheckout").hidden = false;
    byId("membershipPayment").hidden = true;
    setCheckoutError("");
    if (state.rateLimitAttempts) showAirPayCooldown({
      rateLimitUntil: state.rateLimitUntil,
      rateLimitAttempts: state.rateLimitAttempts,
      rateLimitOrigin: state.rateLimitOrigin,
      rateLimitSource: state.rateLimitSource
    });
    const createButton = byId("membershipCreateInvoice");
    if (!state.checkoutEnabled) {
      const config = state.paymentConfig || {};
      const missing = Array.isArray(config.missing) ? config.missing.slice() : [];
      if (config.provider !== "Trakteer" && !config.apiKeyReady && !missing.includes("AIRPAY_API_KEY")) missing.push("AIRPAY_API_KEY");
      if (!state.identityReady && !missing.includes("ID perangkat/sesi")) missing.push("ID perangkat/sesi");
      if (createButton) createButton.disabled = false;
      if (config.provider === "Trakteer") {
        byId("membershipMethodGrid").hidden=true;
        byId("membershipTrakteerStart").hidden=true;
        byId("membershipTrakteerQuote").hidden=true;
        byId("membershipOvoPhoneField").hidden=true;
        setCheckoutError("Checkout Trakteer belum siap.", "TRAKTEER_NOT_CONFIGURED");
        setMessage("Konfigurasi Trakteer belum lengkap: " + (missing.join(", ") || "TRAKTEER_CREATOR_URL dan TRAKTEER_WEBHOOK_TOKEN") + ".", "warning");
      } else if (config.merchantBlocked) {
        setCheckoutError("AirPay menolak izin merchant membuat invoice.", "AIRPAY_MERCHANT_BLOCKED");
        setMessage("QRIS belum tersedia. Pengelola harus memulihkan akses merchant AirPay.", "warning");
      } else {
        setMessage("Metode pembayaran tersedia, tetapi pembuatan tagihan memerlukan konfigurasi: " + (missing.join(", ") || "layanan pembayaran AirPay") + ". Periksa ID perangkat dan muat ulang apabila akun sudah dikonfigurasi.", "warning");
      }
    } else {
      if (createButton) createButton.disabled = false;
      if (trakteerMode) {
        byId("membershipTrakteerStart").hidden = false;
        byId("membershipTrakteerStart").textContent = "Bayar Sekarang";
        byId("membershipMethodGrid").hidden = false;
        byId("membershipTrakteerQuote").hidden = false;
        byId("membershipCheckoutPaymentIntro").textContent = "Pilih DANA, GoPay, OVO, atau QRIS. Rincian biaya dan pajak diperbarui sebelum kamu menekan Bayar Sekarang.";
        byId("membershipOvoPhoneField").hidden = state.paymentMethod !== "ovo";
        try{await loadTrakteerPaymentMethods();}
        catch(error){
          state.paymentMethods=[];state.paymentQuote=null;
          byId("membershipTrakteerQuoteRows").replaceChildren(make("p","","Metode pembayaran belum dapat dimuat."));
          byId("membershipTrakteerQuoteNote").textContent=error.message||"Coba lagi nanti.";
          syncTrakteerPayButton();
          setMessage(error.message||"Metode pembayaran Trakteer belum tersedia.","warning");
        }
      } else {
        byId("membershipTrakteerStart").hidden = true;
        byId("membershipMethodGrid").hidden = false;
        byId("membershipTrakteerQuote").hidden = true;
        byId("membershipOvoPhoneField").hidden = true;
        setMessage("Pilih metode QRIS. DANA, GoPay, OVO, dan aplikasi bank akan membayar melalui QRIS AirPay.", "info");
      }
    }
    if (!trakteerMode) syncAirPayCooldownUI();
    byId("membershipCheckout").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function safeProviderLink(value) {
    try {
      const url = new URL(String(value || ""));
      const host=url.hostname.toLowerCase();
      const gatewayDomains=["midtrans.com","xendit.co","xendit.com","gopay.co.id","dana.id","ovo.id","ipay88.com"];
      const allowed=host === "airpaygateway.site" || host.endsWith(".airpaygateway.site") || host === "qris.kaskuy.com" || host === "trakteer.id" || host.endsWith(".trakteer.id") || gatewayDomains.some(domain=>host===domain||host.endsWith("."+domain));
      return url.protocol === "https:" && !url.username && !url.password && allowed ? url.href : "";
    } catch {
      return "";
    }
  }

  function closePaymentActions() {
    // Never leave a QR image or payment link active after the 10-minute
    // checkout window (or once AirPay reports a final order status).
    const qr = byId("membershipQr");
    if (qr) {
      qr.onload = null;
      qr.onerror = null;
      qr.removeAttribute("src");
      qr.hidden = true;
    }
    const loading = byId("membershipQrLoading");
    if (loading) loading.hidden = true;
    for (const id of ["membershipQrDownload", "membershipPayLink", "membershipTrakteerOpen"]) {
      const link = byId(id);
      if (!link) continue;
      link.hidden = true;
      link.removeAttribute("href");
    }
  }

  function stopCountdown() {
    if (state.countdownTimer) clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }

  function startCheckoutCountdown(order) {
    stopCountdown();
    const deadline = Number(order.checkoutExpiresAt || (Number(order.createdAt || Date.now()) + 10 * 60 * 1000));
    const display = byId("membershipPaymentCountdown");
    const caption = document.querySelector(".ary-membership-countdown-caption");
    const update = () => {
      const remaining = Math.max(0, deadline - Date.now());
      const minutes = String(Math.floor(remaining / 60000)).padStart(2, "0");
      const seconds = String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0");
      display.textContent = minutes + ":" + seconds;
      if (remaining <= 0) {
        stopCountdown();
        closePaymentActions();
        if (caption) caption.textContent = "Waktu checkout berakhir · status gateway tetap diperiksa";
        byId("membershipPaymentExpiry").textContent = "Checkout berakhir. Menunggu hasil akhir AirPay.";
        byId("membershipPaymentBack").hidden = false;
        clearCart();
        setMessage("Checkout dibatalkan. Status akhir AirPay tetap diperiksa.", "warning");
      }
    };
    update();
    if (deadline > Date.now()) state.countdownTimer = setInterval(update, 1000);
  }

  function showPayment(order, payment) {
    const data = payment || {};
    state.activeOrderId = order.id;
    const isTrakteer = order.paymentProvider === "trakteer" || data.provider === "Trakteer";
    state.activeOrderProvider = isTrakteer ? "trakteer" : String(order.paymentProvider || data.provider || "airpay").toLowerCase();
    const paymentLayout = byId("membershipPayment").querySelector(".ary-membership-payment-layout");
    const trakteerBox = byId("membershipTrakteerInstructions");
    if (paymentLayout) paymentLayout.hidden = isTrakteer;
    if (trakteerBox) trakteerBox.hidden = !isTrakteer;
    byId("membershipPayment").hidden = false;
    byId("membershipCheckout").hidden = true;
    byId("membershipCart").hidden = true;
    byId("membershipPaymentBack").hidden = false;
    setCheckoutError("");
    byId("membershipCartToggle").setAttribute("aria-expanded", "false");
    if (isTrakteer) {
      const checkoutExpired = isTrakteerCheckoutExpired(order);
      const payUrl = checkoutExpired ? "" : safeProviderLink(data.payUrl || order.payUrl);
      const method = String(order.paymentMethod || data.method || "qris").toLowerCase();
      const methodName = data.methodName || order.paymentBreakdown?.methodName || trakteerMethodNames[method] || "Trakteer";
      const breakdown = data.breakdown || order.paymentBreakdown || {
        baseAmount:order.amount,totalAmount:data.totalAmount||order.totalAmount||order.amount,
        feeAmount:data.feeAmount??order.feeAmount??0
      };
      byId("membershipPaymentTitle").textContent = "Selesaikan pembayaran " + methodName;
      byId("membershipPaymentAmountLabel").textContent = "TOTAL PEMBAYARAN";
      byId("membershipPaymentAmount").textContent = money(data.totalAmount || order.totalAmount || order.amount);
      byId("membershipPaymentBase").textContent = "Harga paket " + money(order.amount) +
        (Number(data.feeAmount ?? order.feeAmount ?? 0) > 0 ? " · biaya " + money(data.feeAmount ?? order.feeAmount) : "");
      byId("membershipPaymentExpiry").textContent = "Batas checkout ARYANZZ: " + formatDate(order.checkoutExpiresAt);
      byId("membershipSelectedMethod").textContent = "Metode pembayaran: " + methodName;
      byId("membershipPaymentCountdown").textContent = "5 dtk";
      const caption=document.querySelector(".ary-membership-countdown-caption");
      if(caption)caption.textContent="Pemeriksaan otomatis setiap 5 detik · menunggu webhook Trakteer";
      const summary=byId("membershipTrakteerPaymentSummary");
      if(summary)summary.textContent="Invoice "+order.id+" · selesaikan pembayaran melalui "+methodName+". Setelah membayar, kembali ke halaman ARYANZZ.";
      renderTrakteerBreakdown(byId("membershipTrakteerPaymentBreakdown"),breakdown);
      const reference=String(order.id||"");
      byId("membershipTrakteerReference").textContent=reference;
      const open=byId("membershipTrakteerOpen");
      if(open){
        open.hidden=!payUrl;
        open.textContent="Buka pembayaran "+methodName+" ↗";
        if(payUrl)open.href=payUrl;else open.removeAttribute("href");
      }
      const copy=byId("membershipTrakteerCopy");
      if(copy){copy.disabled=!reference;copy.textContent="Salin ID invoice";}
      byId("membershipCheckStatus").textContent="Periksa status pembayaran";
      byId("membershipPaymentBack").hidden=false;
      startPolling(order.id, "trakteer");
      byId("membershipPayment").scrollIntoView({behavior:"smooth",block:"nearest"});
      renderCart();
      return;
    }
    if (paymentLayout) paymentLayout.hidden = false;
    if (trakteerBox) trakteerBox.hidden = true;
    byId("membershipPayment").hidden = false;
    byId("membershipCheckout").hidden = true;
    byId("membershipCart").hidden = true;
    byId("membershipPaymentBack").hidden = false;
    setCheckoutError("");
    byId("membershipCartToggle").setAttribute("aria-expanded", "false");
    byId("membershipPaymentTitle").textContent = "Selesaikan pembayaran " + (order.planName || "membership");
    byId("membershipPaymentAmountLabel").textContent = "TOTAL PEMBAYARAN";
    byId("membershipPaymentAmount").textContent = money(data.totalAmount || order.totalAmount || order.amount);
    byId("membershipPaymentBase").textContent = "Harga paket " + money(order.amount) +
      (Number(data.feeAmount || order.feeAmount || 0) > 0 ? " · biaya " + money(data.feeAmount || order.feeAmount) : "");

    const checkoutDeadline = Number(order.checkoutExpiresAt || (Number(order.createdAt || Date.now()) + 10 * 60 * 1000));
    const checkoutExpired = Date.now() >= checkoutDeadline;
    byId("membershipPaymentExpiry").textContent = checkoutExpired
      ? "Sesi checkout berakhir. Menunggu konfirmasi final dari penyedia pembayaran."
      : data.expiryAt || order.gatewayExpiresAt || order.expiresAt
        ? "Berlaku sampai " + formatDate(data.expiryAt || order.gatewayExpiresAt || order.expiresAt)
        : "Selesaikan checkout dalam 10 menit.";

    const selected = String(order.paymentMethod || state.paymentMethod || "qris");
    const methodNames = { qris: "QRIS", dana: "DANA via QRIS", gopay: "GoPay via QRIS", linkaja: "LinkAja via QRIS", ovo: "OVO via QRIS", shopeepay: "ShopeePay via QRIS", mobile_banking: "M-Banking via QRIS" };
    const provider=order.paymentProvider==="trakteer"?"Trakteer":String(data.provider||"").includes("Kaskuy")||order.paymentProvider==="kaskuy"?"Kaskuy":"AirPay";
    byId("membershipSelectedMethod").textContent = "Bayar dengan " + (methodNames[selected] || "QRIS") + " · "+provider;
    const payLink = byId("membershipPayLink");
    const providerPage = safeProviderLink(data.payUrl || order.payUrl);
    if (payLink) { payLink.hidden = !providerPage || checkoutExpired; if (providerPage && !checkoutExpired) payLink.href = providerPage; else payLink.removeAttribute("href"); }
    const qr = byId("membershipQr");
    const loading = byId("membershipQrLoading");
    const qrError = byId("membershipQrError");
    const qrOpen = byId("membershipQrDownload");
    const qrUrl = safeProviderLink(data.qrUrl || order.qrUrl);
    if (qrOpen) {
      qrOpen.hidden = !qrUrl || checkoutExpired;
      if (qrUrl && !checkoutExpired) qrOpen.href = qrUrl;
      else qrOpen.removeAttribute("href");
    }
    qr.onload = () => {
      qr.hidden = false;
      if (loading) loading.hidden = true;
      if (qrError) qrError.hidden = true;
    };
    qr.onerror = () => {
      qr.hidden = true;
      if (loading) loading.hidden = true;
      if (qrError) qrError.hidden = false;
    };
    if (loading) loading.hidden = !qrUrl || checkoutExpired;
    if (qrError) qrError.hidden = true;
    if (qrUrl && !checkoutExpired) {
      qr.hidden = true;
      qr.src = qrUrl;
      if (qr.complete && qr.naturalWidth > 0) qr.onload();
    } else {
      qr.removeAttribute("src");
      qr.hidden = true;
    }
    const ref = byId("membershipOrderReference");
    if (ref) ref.textContent = "Pesanan: " + String(order.id || "");

    const checkButton = byId("membershipCheckStatus");
    checkButton.disabled = false;
    byId("membershipPaymentBack").hidden = !checkoutExpired;
    startCheckoutCountdown(order);
    if (checkoutExpired) {
      const caption = document.querySelector(".ary-membership-countdown-caption");
      if (caption) caption.textContent = "Waktu checkout berakhir · menunggu status final penyedia pembayaran";
      setMessage("Checkout berakhir. Menunggu status akhir penyedia pembayaran.", "warning");
    } else {
      setMessage(provider==="Kaskuy"?"Menunggu pembayaran QRIS cadangan Kaskuy…":"Menunggu pembayaran…", "pending");
    }
    byId("membershipPayment").scrollIntoView({ behavior: "smooth", block: "nearest" });
    startPolling(order.id);
    renderCart();
  }

  async function submitCheckout(event) {
    event?.preventDefault?.();
    if (!state.selectedPlan || state.checkoutBusy || state.activeOrderId) return;
    // Never reach the create endpoint during a known provider cooldown.
    // Timer expiry only re-enables a manual readiness check / one user choice.
    let trakteerMode = state.paymentConfig?.provider === "Trakteer";
    if (!trakteerMode && syncAirPayCooldownUI()) {
      showAirPayCooldown({
        rateLimitUntil: state.rateLimitUntil,
        rateLimitAttempts: state.rateLimitAttempts
      });
      return;
    }
    if (trakteerMode) {
      const expectedAmount=priceForPeriod(state.selectedPlan,state.period);
      if(!state.paymentQuote||state.paymentQuote.method!==state.paymentMethod||Number(state.paymentQuote.baseAmount)!==Number(expectedAmount))await refreshTrakteerQuote();
      if(!state.paymentQuote)return;
      const ovoPhone=String(byId("membershipOvoPhone")?.value||"").replace(/[\\s-]/g,"");
      if(state.paymentMethod==="ovo"&&!/^08\\d{8,12}$/.test(ovoPhone)){
        setMessage("Masukkan nomor HP OVO aktif dengan format 08xxxxxxxxxx sebelum melanjutkan.","warning");
        byId("membershipOvoPhone")?.focus();
        return;
      }
    }
    if (!state.checkoutEnabled) {
      await refreshMe().catch(() => false);
      const status = await api("/api/membership/payment-config", { method: "GET" }).catch(() => null);
      if (status?.response?.ok) state.paymentConfig = status.data;
      trakteerMode = state.paymentConfig?.provider === "Trakteer";
      byId("membership")?.classList.toggle("is-trakteer", trakteerMode);
      state.checkoutEnabled = !!(status?.response?.ok && status.data?.checkoutEnabled && state.identityReady);
      if (!state.checkoutEnabled) {
        const config = state.paymentConfig || {};
        const code = config.provider === "Trakteer" ? "TRAKTEER_NOT_CONFIGURED"
          : config.merchantBlocked ? "AIRPAY_MERCHANT_BLOCKED"
          : config.sandboxBlocked ? "AIRPAY_SANDBOX_PRODUCTION_BLOCKED"
          : !config.apiKeyReady ? "AIRPAY_KEY_NOT_CONFIGURED"
          : "ARYANZZ_IDENTITY_NOT_READY";
        const missing = Array.isArray(config.missing) ? config.missing.join(", ") : config.provider === "Trakteer" ? "TRAKTEER_CREATOR_URL + TRAKTEER_WEBHOOK_TOKEN" : "ID perangkat atau konfigurasi AirPay";
        setCheckoutError("Tagihan belum dapat dibuat: " + missing, code);
        setMessage("", "error");
        return;
      }
    }
    setCheckoutError("");
    // One automatic gateway-create attempt per selected plan/period.
    // Tapping seven wallet preference cards must not produce seven
    // separate requests to the SAME AirPay QRIS endpoint.
    if (!trakteerMode) state.gatewayAttemptedForCart = state.selectedPlan.id + ":" + state.period;
    state.checkoutBusy = true;
    const button = byId("membershipCreateInvoice");
    button.disabled = true;
    byId("membershipTrakteerStart").disabled = true;
    const methodButtons = [...document.querySelectorAll("#membershipMethodGrid [data-ary-pay-method]")];
    methodButtons.forEach(item => item.disabled = true);
    button.textContent = trakteerMode ? "Menyiapkan checkout…" : "Membuat invoice…";
    byId("membershipTrakteerStart").textContent = trakteerMode ? "Memproses pembayaran…" : "Bayar Sekarang";
    setMessage(trakteerMode ? "Membuat checkout "+(trakteerMethodNames[state.paymentMethod]||"Trakteer")+"…" : "Menyiapkan QRIS…", "info");

    try {
      const result = await api(trakteerMode ? "/api/membership/trakteer/orders" : "/api/membership/orders", {
        method: "POST",
        body: JSON.stringify({
          planId: state.selectedPlan.id,
          billingPeriod: state.period,
          paymentMethod: state.paymentMethod || "qris",
          customerName: byId("membershipCustomerName").value.trim(),
          customerEmail: byId("membershipCustomerEmail").value.trim(),
          ovoPhone: byId("membershipOvoPhone")?.value.trim()||""
        })
      });

      if (result.response.status === 409 && result.data.order) {
        clearCart();
        showPayment(result.data.order, result.data.payment || {});
        setMessage("Masih ada pesanan sebelumnya. ARYANZZ menampilkan kode dan status pesanan yang sama agar tidak membuat pembayaran ganda.", "pending");
        return;
      }
      if (!result.response.ok || !result.data.ok) {
        const error = new Error(result.data.error || "Invoice belum berhasil dibuat.");
        error.code = String(result.data.code || "AIRPAY_CREATE_FAILED");
        error.retryAfterSeconds = Number(result.data.retryAfterSeconds || 0);
        error.rateLimitUntil = Number(result.data.rateLimitUntil || 0);
        error.rateLimitAttempts = Number(result.data.rateLimitAttempts || 0);
        error.rateLimitSource = String(result.data.rateLimitSource || "airpay");
        error.rateLimitOrigin = String(result.data.rateLimitOrigin || "local");
        error.diagnosticId = String(result.data.diagnosticId || "");
        error.gatewayRequestId = String(result.data.gatewayRequestId || "");
        error.gatewayCode = String(result.data.gatewayCode || "");
        throw error;
      }

      clearCart();
      showPayment(result.data.order, result.data.payment);
      await refreshMe();
    } catch (error) {
      const code = error?.code || "AIRPAY_CREATE_FAILED";
      setCheckoutError(error?.message || "Tidak dapat membuat invoice.", code);
      if (code === "AIRPAY_RATE_LIMITED" || code === "ARYANZZ_CHECKOUT_COOLDOWN") showAirPayCooldown(error);
      // The descriptive error lives in the checkout card. Avoid repeating the
      // same text underneath the card, as observed in the user's screenshots.
      setMessage("", "error");
    } finally {
      state.checkoutBusy = false;
      button.disabled = false;
      methodButtons.forEach(item => item.disabled = false);
      button.textContent = trakteerMode ? "Bayar Sekarang" : "Buat invoice QRIS";
      byId("membershipTrakteerStart").textContent = "Bayar Sekarang";
      byId("membershipTrakteerStart").disabled = false;
      if (!trakteerMode) syncAirPayCooldownUI();
      else syncTrakteerPayButton();
    }
  }

  function renderAutoReceipt(order) {
    const section=byId("membershipReceipt"),details=byId("membershipReceiptDetails");
    if(!section||!details)return;
    if(state.receiptTimer)clearTimeout(state.receiptTimer);
    state.receiptTimer=null;
    const time=paidTimestamp(order?.paidAt);
    const remaining=time+RECEIPT_DISPLAY_MS-Date.now();
    if(!order||order.status!=="paid"||!time||remaining<=0){
      section.hidden=true;details.replaceChildren();return;
    }
    details.replaceChildren();
    const isTrakteer=order.paymentProvider==="trakteer";
    const rows=[
      ["ID Pesanan",order.id],["Paket",order.planName||order.planId||"Membership"],
      ["Periode",periodLabel(order.billingPeriod)+" · "+periodDuration(order.billingPeriod,order.planId,order.durationDays)],
      ...(Number(order.accessStartsAt)>0?[["Mulai akses transaksi ini",formatDate(order.accessStartsAt)]]:[]),
      ...(Number(order.accessEndsAt)>0?[["Akhir akses transaksi ini",formatDate(order.accessEndsAt)]]:[]),
      ...(isTrakteer?trakteerBreakdownRows(order.paymentBreakdown||{baseAmount:order.amount,totalAmount:order.totalAmount||order.amount,feeAmount:order.feeAmount||0}):[["Harga paket",money(order.amount)],["Biaya layanan",money(order.feeAmount||0)],["Total lunas",money(order.totalAmount||order.amount)]]),
      ["Aplikasi dipilih",({qris:"QRIS",dana:"DANA",gopay:"GoPay",linkaja:"LinkAja",ovo:"OVO",shopeepay:"ShopeePay",mobile_banking:"M-Banking"})[order.paymentMethod]||(isTrakteer?"Trakteer":"QRIS")],
      ["Waktu pembayaran",formatDate(order.paidAt)]
    ];
    rows.forEach(([label,value])=>{
      const row=make("div","ary-auto-receipt-row");
      row.append(make("span","",label),make("strong","",value));details.append(row);
    });
    const download=make("button","ary-membership-receipt","Simpan bukti pembayaran");
    download.type="button";download.addEventListener("click",()=>downloadReceipt(order));
    details.append(download);section.hidden=false;
    const shownId=order.id;
    state.receiptTimer=setTimeout(()=>{
      state.receiptTimer=null;
      if(!state.orders.some(item=>item.id===shownId&&item.status==="paid"))return;
      section.hidden=true;details.replaceChildren();
      if(!state.activeOrderId){
        const payment=byId("membershipPayment");if(payment)payment.hidden=true;
      }
    },Math.max(1,remaining));
  }

  function stopPollCountdown() {
    if (state.pollCountdownTimer) clearInterval(state.pollCountdownTimer);
    state.pollCountdownTimer = null;
  }

  function startPollCountdown(seconds = 5) {
    stopPollCountdown();
    const display = byId("membershipPaymentCountdown");
    if (!display) return;
    const deadline = Date.now() + Math.max(1, Number(seconds) || 5) * 1000;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      display.textContent = remaining + " dtk";
      if (remaining <= 0) stopPollCountdown();
    };
    update();
    state.pollCountdownTimer = setInterval(update, 1000);
  }

  function stopPolling() {
    if (state.pollTimer) clearTimeout(state.pollTimer);
    state.pollTimer = null;
    stopPollCountdown();
  }

  function isTrakteerCheckoutExpired(order, now = Date.now()) {
    const deadline = Number(order?.checkoutExpiresAt);
    return order?.paymentProvider === "trakteer" &&
      (order.checkoutExpired === true || (Number.isFinite(deadline) && deadline > 0 && now >= deadline));
  }

  async function pollOnce() {
    if (!state.activeOrderId) return false;
    const result = await api("/api/membership/orders/status?orderId=" + encodeURIComponent(state.activeOrderId), {
      method: "GET"
    });
    if (!result.response.ok || !result.data.ok) {
      setMessage(result.data.error || "Status pembayaran belum dapat diperiksa. Coba lagi sebentar.", "error");
      return true;
    }

    const order = result.data.order;
    if (result.data.membership) state.membership = result.data.membership;
    // The gateway-issued QR is no longer payable (expiry + settlement
    // grace). Release the *checkout* lock without pretending a pending
    // bank transaction is final; the server keeps reconciling it.
    if (order.status === "pending" && order.replacementAllowed) {
      stopPolling();
      stopCountdown();
      closePaymentActions();
      state.activeOrderId = "";
      byId("membershipPayment").hidden = true;
      byId("membershipCheckout").hidden = true;
      await refreshMe().catch(() => {});
      renderCart();
      renderPlans();
      setMessage("QRIS lama sudah kedaluwarsa. Kamu bisa memilih paket dan membuat checkout baru. Status pembayaran lama tetap diperiksa AirPay.", "warning");
      return false;
    }
    if (order.status === "paid") {
      stopPolling();
      stopCountdown();
      closePaymentActions();
      clearCart();
      if(order.paymentProvider==="trakteer"){
        const paidMethod=trakteerMethodNames[order.paymentMethod]||String(order.paymentMethod||"").toUpperCase();
        setMessage("Transaksi berhasil! Pembayaran "+paidMethod+" telah diverifikasi. Membership "+(order.planName||"")+" sudah aktif.","success");
      }else{
        setMessage("Pembayaran berhasil diverifikasi. Membership "+(order.planName||"")+" sudah aktif!","success");
      }
      await refreshMe();
      renderAutoReceipt(order);
      byId("membershipPaymentExpiry").textContent = "Membership aktif sampai " + formatDate(state.membership.expiresAt);
      byId("membershipPaymentCountdown").textContent = "LUNAS";
      if(order.paymentProvider==="trakteer")byId("membershipPayment").hidden=true;
      state.activeOrderId = "";
      byId("membershipPaymentBack").hidden = false;
      renderCart();
      renderPlans();
      return false;
    }
    if (order.status === "expired" || order.status === "failed" || order.status === "rejected") {
      stopPolling();
      stopCountdown();
      clearCart();
      closePaymentActions();
      byId("membershipPaymentExpiry").textContent = "Invoice dibatalkan atau kedaluwarsa.";
      setMessage(order.paymentProvider === "trakteer" ? "Checkout Trakteer kedaluwarsa atau gagal. Silakan buat pembayaran baru." : "Invoice dibatalkan. Silakan pilih paket lainnya.", "warning");
      await refreshMe();
      state.activeOrderId = "";
      byId("membershipPaymentBack").hidden = false;
      renderCart();
      renderPlans();
      return false;
    }
    const checkoutExpired = order.checkoutExpired === true ||
      Date.now() >= Number(order.checkoutExpiresAt || (Number(order.createdAt || Date.now()) + 10 * 60 * 1000));
    if (order.paymentProvider === "trakteer") {
      if (isTrakteerCheckoutExpired(order)) {
        closePaymentActions();
        byId("membershipPaymentExpiry").textContent = "Waktu bayar habis. Jika sudah membayar, tunggu konfirmasi Trakteer.";
        setMessage("Checkout Trakteer ditutup. Pembayaran lama masih diperiksa.", "warning");
      } else {
        setMessage("Menunggu konfirmasi pembayaran Trakteer. Status diperiksa otomatis setiap 5 detik; membership aktif setelah webhook memverifikasi transaksi.", "pending");
      }
      return true;
    }
    if (checkoutExpired) {
      byId("membershipPaymentBack").hidden = false;
      setMessage(result.data.checkError
        ? "QR lama ditutup. Status AirPay belum dapat dikonfirmasi: " + result.data.checkError
        : "QR checkout sudah ditutup. Status akhir AirPay masih diperiksa.", "warning");
    } else {
      setMessage(result.data.checkError
        ? "Pemeriksaan AirPay terganggu: " + result.data.checkError
        : "Menunggu pembayaran…", result.data.checkError ? "warning" : "pending");
    }
    return true;
  }

  async function pollLoop() {
    if (!state.activeOrderId) return;
    let keepGoing = true;
    try {
      keepGoing = await pollOnce();
    } catch (error) {
      setMessage(error.message || "Gangguan saat memeriksa pembayaran.", "error");
    }
    if (keepGoing && state.activeOrderId) {
      const isTrakteer = state.activeOrderProvider === "trakteer";
      if (isTrakteer) startPollCountdown(5);
      state.pollTimer = setTimeout(pollLoop, isTrakteer ? 5000 : 6000);
    }
  }

  function startPolling(orderId, provider = state.activeOrderProvider) {
    stopPolling();
    state.activeOrderId = orderId;
    state.activeOrderProvider = String(provider || "").toLowerCase();
    pollLoop();
  }

  async function refreshMe() {
    const result = await api("/api/membership/me", { method: "GET" });
    if (!result.response.ok || !result.data.ok) {
      state.identityReady = false;
      return false;
    }
    state.identityReady = true;
    state.membership = result.data.membership || state.membership;
    state.orders = Array.isArray(result.data.orders) ? result.data.orders : [];
    window.dispatchEvent(new CustomEvent("aryanzz:membership-updated", {detail:{tier: state.membership.tier || "free",billingPeriod:state.membership.billingPeriod || "monthly",status:state.membership.status || "free"}}));
    renderAccount();
    renderOrders();
    renderCart();
    renderAutoReceipt(state.orders.find(order => order.status === "paid" && order.paidAt) || null);
    armMembershipExpiry();
    return true;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    })[char]);
  }

  function downloadReceipt(order) {
    if (!order || order.status !== "paid" || !order.paidAt) return;
    const paidAt = formatDate(order.paidAt);
    const isTrakteer = order.paymentProvider==="trakteer";
    const scanner = ({qris:"QRIS",dana:"DANA",gopay:"GoPay",linkaja:"LinkAja",ovo:"OVO",shopeepay:"ShopeePay",mobile_banking:"M-Banking"})[order.paymentMethod] || (isTrakteer?"Trakteer":"QRIS");
    const trakteerRows=trakteerBreakdownRows(order.paymentBreakdown||{baseAmount:order.amount,totalAmount:order.totalAmount||order.amount,feeAmount:order.feeAmount||0});
    const trakteerReceiptHtml=trakteerRows.map(([label,value],index)=>`<div class="line ${index===trakteerRows.length-1?"total":""}"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("");
    const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bukti Transaksi ARYANZZ</title>
    <style>body{font:15px/1.6 Arial,sans-serif;color:#172033;margin:0;padding:28px;background:#f3f6fa}.receipt{max-width:620px;margin:auto;padding:28px;background:#fff;border:1px solid #dce4ee;border-radius:18px}.brand{font-size:12px;letter-spacing:2px;font-weight:900;color:#2766b4}.title{font-size:25px;margin:8px 0 3px}.status{display:inline-block;margin:14px 0;padding:6px 11px;border-radius:30px;background:#e6f8ef;color:#13784c;font-weight:800}.line{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid #e7edf4}.line span{color:#66758b}.total{font-size:19px;font-weight:900}.foot{margin-top:22px;color:#78869a;font-size:11px}@media print{body{background:#fff;padding:0}.receipt{border:0;box-shadow:none}}</style>
    <main class="receipt"><div class="brand">ARYANZZ MEMBERSHIP</div><h1 class="title">Bukti Transaksi</h1><div>Dokumen pembayaran digital</div><div class="status">PEMBAYARAN BERHASIL</div>
    <div class="line"><span>ID Pesanan</span><b>${escapeHtml(order.id)}</b></div>
    <div class="line"><span>Paket</span><b>${escapeHtml(order.planName || order.planId || "Membership")}</b></div>
    <div class="line"><span>Periode</span><b>${periodLabel(order.billingPeriod)} · ${periodDuration(order.billingPeriod,order.planId,order.durationDays)}</b></div>
${isTrakteer
      ? trakteerReceiptHtml
      : `<div class="line"><span>Harga paket</span><b>${escapeHtml(money(order.amount))}</b></div><div class="line"><span>Biaya transaksi</span><b>${escapeHtml(money(order.feeAmount || 0))}</b></div><div class="line total"><span>Total dibayar</span><b>${escapeHtml(money(order.totalAmount || order.amount))}</b></div>`}
    <div class="line"><span>Waktu pembayaran</span><b>${escapeHtml(paidAt)}</b></div>
    <div class="line"><span>Aplikasi dipilih</span><b>${escapeHtml(scanner)}</b></div>
${isTrakteer ? `<p class="foot">Bukti ini dibuat oleh ARYANZZ setelah webhook Trakteer memverifikasi transaksi. Rincian biaya dan total mengikuti respons perhitungan pembayaran Trakteer pada saat checkout.</p>` : `<p class="foot">Bukti ini dibuat oleh ARYANZZ berdasarkan status pembayaran yang telah diverifikasi oleh server. Simpan dokumen ini sebagai arsip transaksi.</p>`}<button onclick="window.print()">Cetak / Simpan PDF</button></main></html>`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = make("a", "");
    link.href = url;
    link.download = "ARYANZZ-Bukti-" + String(order.id || "transaksi").replace(/[^A-Za-z0-9-]/g, "") + ".html";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function renderOrders() {
    const list = byId("membershipOrdersList");
    list.replaceChildren();
    const clearFailed = byId("membershipClearFailed");
    const terminal = new Set(["expired", "failed", "rejected", "cancelled"]);
    if (clearFailed) clearFailed.hidden = !state.orders.some(order => terminal.has(String(order.status || "").toLowerCase()));
    if (!state.orders.length) {
      list.append(make("p", "ary-membership-order-empty", "Belum ada transaksi membership."));
      return;
    }
    state.orders.slice(0, 20).forEach(order => {
      const row = make("div", "ary-membership-order");
      const copy = make("div", "ary-membership-order-copy");
      copy.append(make("strong", "", (order.planName || order.planId || "Membership") + " · " +
        periodLabel(order.billingPeriod)));
      copy.append(make("small", "", (order.paymentProvider==="trakteer"?"Metode "+(trakteerMethodNames[order.paymentMethod]||"Trakteer")+": ":"") + money(order.totalAmount || order.amount) + " · " + formatDate(order.createdAt)));
      if(order.status==="paid"&&Number(order.accessStartsAt)>0&&Number(order.accessEndsAt)>0)
        copy.append(make("small","","Akses "+periodDuration(order.billingPeriod,order.planId,order.durationDays)+": "+formatDate(order.accessStartsAt)+" — "+formatDate(order.accessEndsAt)));
      if (order.transactionId) copy.append(make("small", "", "ID transaksi: " + order.transactionId));
      row.append(copy);
      const rawStatus = String(order.status || "pending").toLowerCase();
      const expiredCheckout = rawStatus === "pending" && (order.checkoutExpired ||
        Date.now() >= Number(order.checkoutExpiresAt || Number(order.createdAt || Date.now()) + 600000));
      const awaitingTrakteer = rawStatus === "pending" && isTrakteerCheckoutExpired(order);
      const shownStatus = awaitingTrakteer ? "MENUNGGU KONFIRMASI" : terminal.has(rawStatus) || expiredCheckout ? "CANCELLED" : rawStatus.toUpperCase();
      const chip = make("span", "ary-membership-order-status status-" + (shownStatus === "CANCELLED" ? "cancelled" : rawStatus), shownStatus);
      chip.title = expiredCheckout
        ? order.paymentProvider==="trakteer"
          ? "Waktu bayar habis. Cek konfirmasi sebelum membuat pembayaran baru."
          : order.replacementAllowed
            ? "QR AirPay kedaluwarsa. Boleh membuat checkout baru, tetapi status lama tetap dipantau."
            : "Sesi checkout ARYANZZ berakhir. Menunggu hasil akhir AirPay."
        : "";
      row.append(chip);
      if (order.status === "paid") {
        const receipt = make("button", "ary-membership-receipt", "Bukti transaksi ↓");
        receipt.type = "button";
        receipt.addEventListener("click", () => downloadReceipt(order));
        row.append(receipt);
      } else if (order.status === "pending") {
        const resume = make("button", "ary-membership-receipt",
          order.replacementAllowed ? "Checkout baru →" : "Periksa");
        resume.type = "button";
        resume.addEventListener("click", async () => {
          if (order.replacementAllowed) {
            stopPolling();
            stopCountdown();
            closePaymentActions();
            state.activeOrderId = "";
            byId("membershipPayment").hidden = true;
            state.cart = { planId: order.planId, period: order.billingPeriod };
            persistCart();
            renderCart();
            byId("membershipCart").hidden = false;
            byId("membershipCartToggle").setAttribute("aria-expanded", "true");
            setMessage("QR lama tidak dapat dibayar. Pilih metode checkout untuk tagihan baru; transaksi lama masih diperiksa oleh server.", "info");
            byId("membershipCart").scrollIntoView({ behavior: "smooth", block: "nearest" });
          } else {
            showPayment(order, {
              qrUrl: order.qrUrl,
              totalAmount: order.totalAmount,
              feeAmount: order.feeAmount,
              expiryAt: order.gatewayExpiresAt || order.expiresAt
            });
          }
        });
        row.append(resume);
      }
      list.append(row);
    });
  }

  async function waitForGuestIdentity() {
    if (window.aryanzzAuthUser && window.aryanzzAuthUser.id) return true;
    if (window.aryanzzGuestReady && typeof window.aryanzzGuestReady.then === "function") {
      try { await window.aryanzzGuestReady; } catch {}
      return !!(window.aryanzzAuthUser && window.aryanzzAuthUser.id);
    }
    return await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        document.removeEventListener("aryanzz:guest-ready", finish);
        resolve(!!(window.aryanzzAuthUser && window.aryanzzAuthUser.id));
      };
      const timer = setTimeout(finish, 8000);
      document.addEventListener("aryanzz:guest-ready", finish, { once: true });
    });
  }

  async function load() {
    await waitForGuestIdentity();
    const [catalogResult, configResult] = await Promise.all([
      api("/api/membership/catalog", { method: "GET" }),
      api("/api/membership/payment-config", { method: "GET" })
    ]);
    if (catalogResult.response.ok && catalogResult.data.ok) state.catalog = catalogResult.data;
    const config = configResult.data || {};
    state.paymentConfig = config;
    const trakteerMode = String(config.provider || "").toLowerCase() === "trakteer";
    byId("membership")?.classList.toggle("is-trakteer", trakteerMode);
    const providerIntro=byId("membershipProviderIntro");
    if(providerIntro)providerIntro.textContent=trakteerMode
      ?"Membership dibuka melalui Trakteer. Pilih DANA, GoPay, OVO, atau QRIS, lihat rincian biaya, lalu bayar. Akses aktif setelah webhook terverifikasi."
      :"Aktifkan fasilitas member melalui pembayaran yang tersedia. Status transaksi diperiksa server sebelum paket diaktifkan.";
    if (config.rateLimited && !trakteerMode) showAirPayCooldown(config);
    if (state.catalog) restoreCart();
    state.checkoutEnabled = !!(configResult.response.ok && config.checkoutEnabled && config.identityReady);
    renderCart();
    if (!state.catalog) {
      setMessage("Katalog membership belum dapat dimuat.", "error");
      return;
    }
    renderPlans();
    await refreshMe();

    if (!state.identityReady) {
      state.checkoutEnabled = false;
      renderPlans();
      renderCart();
      renderFeatureLocks();
      setMessage(window.aryanzzAuthUser?.localOnly
        ? "Akun lokal ini hanya tersimpan di browser. Checkout Membership memerlukan akun server ARYANZZ yang terverifikasi; layanan database akun dan keamanan server perlu diaktifkan terlebih dahulu."
        : "ID ARYANZZ belum tersinkron. Tunggu sebentar lalu muat ulang halaman agar membership terhubung ke ID perangkatmu.", "warning");
      return;
    }
    if (!state.checkoutEnabled) {
      const missing = Array.isArray(config.missing) ? config.missing.join(", ") : config.provider === "Trakteer" ? "TRAKTEER_CREATOR_URL + TRAKTEER_WEBHOOK_TOKEN" : "AIRPAY_API_KEY";
      setMessage(config.merchantBlocked
        ? "Checkout sementara belum tersedia: AirPay menolak merchant (403). Pengelola perlu memulihkan akses sebelum menerima pembayaran."
        : "Paket sudah ditampilkan, tetapi checkout belum aktif. Konfigurasi yang diperlukan: " + missing + ".", "warning");
    }

    if (config.rateLimited && !trakteerMode) {
      setMessage(config.rateLimitSource === "aryanzz"
        ? "Jeda keamanan ARYANZZ selama 20 detik setelah 5 percobaan checkout. Tidak ada permintaan QRIS otomatis."
        : "AirPay masih membatasi invoice QRIS (429). ARYANZZ tidak melakukan percobaan ulang otomatis.", "warning");
    }
    const pending = state.orders.find(order => order.status === "pending" && (order.transactionId || order.paymentProvider === "trakteer") && !order.replacementAllowed);
    if (!pending) {
      if (state.activeOrderId && state.orders.some(order => order.id === state.activeOrderId && order.replacementAllowed)) {
        stopPolling();
        stopCountdown();
        closePaymentActions();
        state.activeOrderId = "";
        byId("membershipPayment").hidden = true;
        renderCart();
      }
      if (state.orders.some(order => order.status === "pending" && order.replacementAllowed)) {
        setMessage("QR lama kedaluwarsa. Checkout baru sudah dapat dibuka; status pembayaran lama tetap diperiksa.", "info");
      }
    }
    if (pending && !state.activeOrderId) {
      showPayment(pending, {
        qrUrl: pending.qrUrl,
        payUrl: pending.payUrl,
        totalAmount: pending.totalAmount,
        feeAmount: pending.feeAmount,
        expiryAt: pending.expiresAt
      });
    }
  }

  function setPeriod(period) {
    state.period = period;
    if (state.cart) {
      state.cart.period = period;
      persistCart();
      renderCart();
    }
    byId("membershipMonthly").classList.toggle("active", period === "monthly");
    byId("membershipWeekly").classList.toggle("active", period === "weekly");
    byId("membershipYearly").classList.toggle("active", period === "yearly");
    byId("membershipMonthly").setAttribute("aria-pressed", String(period === "monthly"));
    byId("membershipWeekly").setAttribute("aria-pressed", String(period === "weekly"));
    byId("membershipYearly").setAttribute("aria-pressed", String(period === "yearly"));
    if (state.selectedPlan) {
      const plan = state.selectedPlan;
      const price = priceForPeriod(plan, period);
      byId("membershipCheckoutSummary").textContent =
        money(price) + " untuk " + periodDuration(period,plan.id) + ".";
      if(state.paymentConfig?.provider==="Trakteer"&&!byId("membershipCheckout").hidden)void refreshTrakteerQuote();
    }
    renderPlans();
    byId("membershipPlans").scrollLeft = 0;
    window.requestAnimationFrame(syncPlanNavigation);
  }

  byId("membershipClearFailed")?.addEventListener("click", async () => {
    if (!state.orders.some(order => ["expired","failed","rejected","cancelled"].includes(order.status))) return;
    if (!confirm("Hapus riwayat transaksi gagal? Catatan transaksi lunas dan yang masih diproses tetap disimpan.")) return;
    const button = byId("membershipClearFailed");
    button.disabled = true;
    try {
      const result = await api("/api/membership/orders/clear-failed", { method: "POST", body: "{}" });
      if (!result.response.ok || !result.data.ok) throw new Error(result.data.error || "Tidak dapat menghapus riwayat.");
      await refreshMe();
      setMessage(result.data.message || "Riwayat gagal dibersihkan.", "success");
    } catch (error) {
      setMessage(error.message || "Tidak dapat menghapus riwayat.", "error");
    } finally { button.disabled = false; }
  });

  byId("membershipMonthly").addEventListener("click", () => setPeriod("monthly"));
  byId("membershipWeekly").addEventListener("click", () => setPeriod("weekly"));
  byId("membershipYearly").addEventListener("click", () => setPeriod("yearly"));
  byId("membershipPlanPrev").addEventListener("click", () => movePlanRail(-1));
  byId("membershipPlanNext").addEventListener("click", () => movePlanRail(1));
  byId("membershipPlans").addEventListener("scroll", syncPlanNavigation, { passive: true });
  window.addEventListener("resize", syncPlanNavigation, { passive: true });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(syncPlanNavigation).observe(byId("membershipPlans"));
  }
  byId("membershipCartToggle").addEventListener("click", () => {
    const cart = byId("membershipCart");
    cart.hidden = !cart.hidden;
    byId("membershipCartToggle").setAttribute("aria-expanded", String(!cart.hidden));
  });
  byId("membershipCartClear").addEventListener("click", clearCart);
  byId("membershipCartCheckout").addEventListener("click", openCheckout);
  const allowedCheckoutMethods = new Set(["qris","dana","gopay","linkaja","ovo","shopeepay","mobile_banking"]);
  document.querySelectorAll("#membershipMethodGrid [data-ary-pay-method]").forEach(button => {
    button.addEventListener("click", async () => {
      const method = String(button.dataset.aryPayMethod || "");
      if (!allowedCheckoutMethods.has(method) || state.checkoutBusy || state.activeOrderId) return;
      state.paymentMethod = method;
      document.querySelectorAll("#membershipMethodGrid [data-ary-pay-method]").forEach(item => item.classList.toggle("selected", item === button));
      if (state.gatewayAttemptedForCart === state.selectedPlan?.id + ":" + state.period) {
        setMessage("DANA, GoPay, OVO dan bank menggunakan QRIS AirPay yang sama. Mengganti pilihan tidak membuat invoice baru; gunakan tombol di panel error bila ingin mencoba ulang.", "info");
        return;
      }
      await submitCheckout({ preventDefault() {} });
    });
  });
  byId("membershipCheckoutForm").addEventListener("submit", submitCheckout);
  byId("membershipCheckoutRetry")?.addEventListener("click", () => state.paymentConfig?.provider === "Trakteer" ? submitCheckout({preventDefault(){}}) : checkAirPayReadiness());
  byId("membershipTrakteerStart")?.addEventListener("click", () => submitCheckout({preventDefault(){}}));
  byId("membershipOvoPhone")?.addEventListener("input", syncTrakteerPayButton);
  byId("membershipTrakteerCopy")?.addEventListener("click", async () => {
    const value=byId("membershipTrakteerReference")?.textContent?.trim()||"";
    if(!value)return;
    try{await navigator.clipboard.writeText(value);byId("membershipTrakteerCopy").textContent="Kode disalin";}
    catch{setMessage("Penyalinan otomatis tidak tersedia. Salin kode pesanan secara manual.", "warning");}
  });
  byId("membershipAirPayCopyReport")?.addEventListener("click", async () => {
    const report = byId("membershipAirPayDiagnosticText")?.textContent || "";
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report);
      const button = byId("membershipAirPayCopyReport");
      if (button) button.textContent = "Laporan disalin";
    } catch {
      setMessage("Tidak dapat menyalin otomatis. Buka Detail untuk dukungan AirPay dan salin isi laporannya.", "warning");
    }
  });
  byId("membershipCheckStatus").addEventListener("click", async () => {
    if (!state.activeOrderId) return;
    stopPolling();
    const keepChecking = await pollOnce();
    if (keepChecking && state.activeOrderId) startPolling(state.activeOrderId);
  });
  byId("membershipPaymentBack").addEventListener("click", () => {
    byId("membershipPayment").hidden = true;
    byId("membershipCheckout").hidden = true;
    byId("membershipCart").hidden = true;
    if (state.activeOrderId) {
      setMessage("Tampilan pembayaran ditutup. Status pesanan lama tetap diperiksa di latar belakang; pesanan baru dapat dibuat setelah status sebelumnya final.", "warning");
    } else {
      setMessage("Pilih paket Membership dan periode pembayaran yang kamu inginkan.", "info");
    }
    byId("membershipPlans").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && (target.closest('[data-panel="membership"]') || target.closest('[data-nav="membership"]'))) {
      load().catch(error => setMessage(error.message || "Gagal memuat Membership.", "error"));
    }
  });

  window.ARYANZZMembership = {
    refresh: load,
    canAccess(requiredTier) {
      return canAccessTier(requiredTier);
    },
    canDownloadPremiumQuality() {
      const tier=String(state.membership.tier||"").toLowerCase();
      return membershipActive()&&state.membership.billingPeriod==="yearly"&&["ultra","max"].includes(tier);
    },
    setNotice(message) {
      setMessage(message, "warning");
    },
    queueLimit() {
      if (!membershipActive()) return 0;
      const plan = state.catalog?.plans?.find(item => item.id === state.membership.tier);
      return Number(plan?.queueSlots?.[state.membership.billingPeriod || "monthly"] || 0);
    }
  };

  load().then(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("membership") === "return" && params.get("order")) {
      const id = params.get("order");
      const order = state.orders.find(item => item.id === id);
      if (order) {
        showPayment(order, {
          qrUrl: order.qrUrl,
          payUrl: order.payUrl,
          totalAmount: order.totalAmount,
          feeAmount: order.feeAmount,
          expiryAt: order.expiresAt
        });
        startPolling(id);
      } else {
        state.activeOrderId = id;
        pollOnce().catch(() => {});
      }
      if (typeof window.aryanzzShowPanel === "function") window.aryanzzShowPanel("membership");
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete("membership");
      cleanUrl.searchParams.delete("order");
      history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
  }).catch(error => setMessage(error.message || "Gagal memuat Membership.", "error"));
  window.addEventListener("aryanzz:auth-change",()=>{load().catch(()=>{});});
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="visible"){
      checkMembershipExpiry();armMembershipExpiry();void refreshMe().catch(()=>{});
    }
  });
  window.addEventListener("focus",()=>{checkMembershipExpiry();armMembershipExpiry();});
  setInterval(checkMembershipExpiry,15000);
})();
