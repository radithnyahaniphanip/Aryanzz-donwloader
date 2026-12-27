(() => {
  "use strict";
  const root = document.getElementById("membership");
  if (!root) return;

  const byId = id => document.getElementById(id);
  const state = {
    catalog: null,
    catalogVerified: false,
    membership: { tier: "free", planName: "Free", status: "free" },
    membershipOwnerId: "",
    orders: [],
    period: "monthly",
    selectedPlan: null,
    selectedOfferVersion: "",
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
  const publicPaymentText=value=>String(value??"").replace(/\b(?:AIRPAY|TRAKTEER|KASKUY)_[A-Z0-9_]+\b/g,"konfigurasi pembayaran")
    .replace(/\b(?:Trakteer|AirPay|Kaskuy)\b/gi,"penyedia pembayaran");

  function trakteerBreakdownRows(breakdown) {
    const b=breakdown||{};
    const rows=[["Harga membership",money(b.baseAmount??0)]];
    const total=b.totalAmount==null?null:Number(b.totalAmount);
    const fee=total===null?null:Math.max(0,total-Number(b.baseAmount??0));
    if(fee>0)rows.push(["Biaya pembayaran",money(fee)]);
    if(b.ppnAmount!=null&&Number(b.ppnAmount)>0){
      const label=Number(b.ppnRate)>0?"PPN ("+String(b.ppnRate)+"%)":"PPN";
      rows.push([label,money(b.ppnAmount)+" · termasuk dalam biaya di atas"]);
    }else if(Number(b.ppnRate)>0&&b.ppnAmount==null){
      rows.push(["Tarif PPN",String(b.ppnRate)+"% · nominal tidak dirinci penyedia pembayaran"]);
    }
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

  function usesQrisGateway(){return state.paymentMethods.some(item=>item.id===state.paymentMethod&&item.rail==="qris-gateway");}

  function syncTrakteerPayButton() {
    const button=byId("membershipTrakteerStart");
    if(!button)return;
    const phone=String(byId("membershipOvoPhone")?.value||"").replace(/[\\s-]/g,"");
    const validOvo=state.paymentMethod!=="ovo"||/^08\\d{8,12}$/.test(phone);
    button.disabled=state.checkoutBusy||state.quoteBusy||!state.paymentQuote||!validOvo;
    button.textContent=state.quoteBusy?"Menghitung total…":usesQrisGateway()?"Buat invoice QRIS":"Bayar Sekarang";
  }

  async function refreshTrakteerQuote() {
    if(!state.selectedPlan||!state.paymentMethod)return;
    const section=byId("membershipTrakteerQuote");
    const rows=byId("membershipTrakteerQuoteRows");
    const note=byId("membershipTrakteerQuoteNote");
    if(usesQrisGateway()){
      state.paymentQuote={method:"qris",baseAmount:priceForPeriod(state.selectedPlan,state.period),rail:"qris-gateway"};
      if(section)section.hidden=false;
      if(rows){
        const row=make("div","ary-auto-receipt-row");
        row.append(make("span","","Harga membership"),make("strong","",money(state.paymentQuote.baseAmount)));
        rows.replaceChildren(row);
      }
      if(note)note.textContent="Total akhir dan biaya tampil di invoice QRIS sebelum dibayar.";
      syncTrakteerPayButton();
      return;
    }
    state.quoteBusy=true;
    state.paymentQuote=null;
    if(section)section.hidden=false;
    if(rows)rows.replaceChildren(make("p","","Menghitung rincian biaya…"));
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
          ?"PPN termasuk dalam biaya pembayaran."
          :Number(state.paymentQuote.ppnRate)>0
            ?"Tarif PPN "+state.paymentQuote.ppnRate+"%; nilai pajak tidak dipisahkan sebagai nominal tersendiri pada respons."
            :"";
      }
      setMessage("Total pembayaran "+money(state.paymentQuote.totalAmount)+" untuk "+(trakteerMethodNames[state.paymentMethod]||state.paymentMethod)+".","info");
    }catch(error){
      state.paymentQuote=null;
      if(rows)rows.replaceChildren(make("p","","Rincian biaya gagal dimuat."));
      if(note)note.textContent=publicPaymentText(error.message)||"Coba pilih metode pembayaran kembali.";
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
    if(!result.response.ok||!result.data?.ok)throw new Error(result.data?.error||"Metode pembayaran belum dapat dimuat.");
    state.paymentMethods=Array.isArray(result.data.methods)?result.data.methods:[];
    if(!state.paymentMethods.length)throw new Error("Belum ada metode pembayaran yang tersedia.");
    if(!state.paymentMethods.some(item=>item.id===state.paymentMethod)){
      state.paymentMethod=state.paymentMethods[0].id;
    }
    state.paymentMethods.forEach(method=>{
      const button=make("button","ary-pay-method"+(method.id===state.paymentMethod?" selected":""));
      button.type="button";
      button.dataset.aryPayMethod=method.id;
      button.setAttribute("aria-pressed",String(method.id===state.paymentMethod));
      const title=make("strong","",trakteerMethodNames[method.id]||publicPaymentText(method.name)||method.id.toUpperCase());
      const description=make("small","",method.loginRequired?"Mungkin perlu masuk di halaman pembayaran":publicPaymentText(method.description||"Bayar langsung lewat metode ini"));
      button.append(title,description);
      button.addEventListener("click",async()=>{
        if(state.checkoutBusy||state.quoteBusy)return;
        state.paymentMethod=method.id;
        state.paymentQuote=null;
        grid.querySelectorAll("[data-ary-pay-method]").forEach(item=>{item.classList.toggle("selected",item===button);item.setAttribute("aria-pressed",String(item===button))});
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
    target.textContent = publicPaymentText(message);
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
    byId("membershipCheckoutErrorTitle").textContent = localCooldown
      ? "Tunggu sebelum mencoba lagi"
      : rateLimited ? "QRIS sementara dibatasi"
      : noIdentity ? "Sesi belum siap"
      : "Pembayaran belum tersedia";
    byId("membershipCheckoutErrorText").textContent = localCooldown||rateLimited
      ? "Paketmu tetap tersimpan. Coba lagi setelah jeda."
      : merchantBlocked||apiForbidden||invalidKey||sandboxBlocked||unconfigured||code==="TRAKTEER_NOT_CONFIGURED"
        ? "Tagihan belum dibuat. Gunakan metode lain yang tersedia atau coba lagi nanti."
        : noIdentity ? "Muat ulang halaman, lalu coba lagi."
        : publicPaymentText(error||"Tagihan belum berhasil dibuat.");
    panel.hidden = !error;
    byId("membershipCheckoutRetry").hidden = invalidKey || merchantBlocked || apiForbidden || sandboxBlocked || unconfigured || noIdentity;
    const supportLink = byId("membershipCheckoutSupport");
    if (supportLink) supportLink.hidden = true;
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
      "HTTP: 429 (Too Many Requests)",
      "Referensi ARYANZZ: " + (clean(details.diagnosticId) || "tidak tersedia"),
      "Referensi pembayaran: " + (clean(details.gatewayRequestId) || "tidak diberikan"),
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
        ? (state.rateLimitSource === "aryanzz" || state.rateLimitOrigin !== "provider" ? "Jeda keamanan " : "Jeda pembayaran ") + Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0")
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
      setCheckoutError(error.message || "Layanan pembayaran belum tersedia.", "AIRPAY_CREATE_FAILED");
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
    const badge=byId("membershipCurrentBadge");
    badge.textContent=state.identityReady?(active?(membership.planName||tier):"Free"):"Memeriksa…";
    badge.title=state.identityReady&&active?"Aktif sampai "+formatDate(membership.expiresAt):"";
    byId("membershipAccountTitle").textContent = active
      ? "Membership " + (membership.planName || tier) + " aktif"
      : "";
    const recent=state.orders.find(order=>order.id===membership.sourceOrderId);
    const days=Number(membership.durationDays||recent?.durationDays||
      (membership.billingPeriod==="weekly"?7:membership.billingPeriod==="yearly"?365:30));
    const paid=paidTimestamp(recent?.paidAt);
    const extended=active&&paid&&Number(membership.expiresAt)>paid+(days+0.1)*86400000;
    byId("membershipAccountExpiry").textContent = active
      ? "Aktif sampai " + formatDate(membership.expiresAt) +
        (extended?" · Termasuk perpanjangan sebelumnya; setiap pembelian "+periodDuration(membership.billingPeriod,membership.tier,membership.durationDays||recent?.durationDays)+".":"")
      : "";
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


  // A shared list for the plan rail and comparison. The layout is also
  // set on the element so a delayed/cached stylesheet cannot flatten it.
  function makeBenefitList(features) {
    const list=make("ul","ary-membership-benefits");
    list.style.setProperty("display","grid","important");
    list.style.setProperty("grid-template-columns","var(--membership-benefit-columns,repeat(2,minmax(0,1fr)))","important");
    list.style.setProperty("grid-auto-flow","row","important");
    list.style.setProperty("list-style","none","important");
    list.style.setProperty("padding","0","important");
    list.style.setProperty("gap","8px 12px","important");
    for(const feature of features)list.append(make("li","",feature));
    return list;
  }

  // Comparison uses the exact same server catalog, price and duration helpers
  // as checkout. It is informational only and never makes an order request.
  function renderPlanComparison(plans) {
    const grid=byId("membershipPlans");
    if(!grid || typeof grid.insertAdjacentElement !== "function")return;
    let comparison=byId("membershipComparison");
    if(!comparison){
      comparison=make("details","ary-membership-comparison");comparison.id="membershipComparison";
      const summary=make("summary","ary-membership-comparison-title","Bandingkan paket");
      const controls=make("div","ary-membership-compare-controls");
      for(const [id,label] of [["membershipCompareA","Paket pertama"],["membershipCompareB","Paket kedua"]]){
        const field=make("label","ary-membership-compare-field");field.htmlFor=id;
        field.append(make("span","",label));
        const select=make("select","");select.id=id;field.append(select);controls.append(field);
      }
      const results=make("div","ary-membership-compare-results");results.id="membershipCompareResults";
      results.setAttribute("aria-live","polite");
      comparison.append(summary,controls,results);grid.insertAdjacentElement("afterend",comparison);
    }
    comparison.hidden=plans.length<2;
    if(plans.length<2)return;
    const first=byId("membershipCompareA"),second=byId("membershipCompareB"),results=byId("membershipCompareResults");
    [first,second].forEach((select,i)=>{
      const previous=select.value;select.replaceChildren();
      plans.forEach(plan=>{const option=make("option","",plan.name);option.value=plan.id;select.append(option);});
      select.value=plans.some(plan=>plan.id===previous)?previous:plans[Math.min(i,plans.length-1)].id;
    });
    function compare(){
      results.replaceChildren();
      for(const select of [first,second]){
        const plan=plans.find(item=>item.id===select.value);if(!plan)continue;
        const card=make("article","ary-membership-compare-card");card.dataset.planId=plan.id;
        card.append(make("h4","",plan.name),make("strong","ary-membership-compare-price",money(priceForPeriod(plan,state.period))),
          make("small","ary-membership-compare-duration","Akses "+periodDuration(state.period,plan.id)));
        const list=makeBenefitList(plan.periodBenefits?.[state.period]||plan.features||[]);
        card.append(list);results.append(card);
      }
    }
    first.onchange=compare;second.onchange=compare;
    comparison.querySelector("summary").textContent="Bandingkan paket · "+periodLabel(state.period);
    compare();
  }

  // Original tier emblems; decorative only. Prices and benefit data remain catalog-driven.
  const planCoverShapes = Object.freeze({
    starter:'<path d="M248 109 Q198 103 203 55 Q252 48 268 16 Q290 77 248 109Z" fill="currentColor" fill-opacity=".26" stroke="currentColor" stroke-width="2"/><path d="M222 111 Q246 77 266 33 M240 87 L222 68 M249 66 L274 58" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M241 105 Q263 103 280 86" fill="none" stroke="currentColor" stroke-width="2"/>',
    pro:'<path d="M240 16 L290 56 L240 112 L190 56Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="2.5"/><path d="M190 56 H290 M240 16 L219 56 L240 112 L261 56Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M210 41 L240 16 L269 41" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    ultra:'<circle cx="240" cy="63" r="32" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="2.4"/><ellipse cx="240" cy="63" rx="66" ry="21" transform="rotate(-27 240 63)" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="240" cy="63" rx="61" ry="17" transform="rotate(32 240 63)" fill="none" stroke="currentColor" stroke-opacity=".55"/><path d="M240 40 L245 58 L263 63 L245 68 L240 86 L235 68 L217 63 L235 58Z" fill="currentColor"/><circle cx="189" cy="90" r="4.5" fill="currentColor"/>',
    max:'<path d="M186 42 L215 65 L240 23 L265 65 L294 42 L281 98 H199Z" fill="currentColor" fill-opacity=".24" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M200 108 H280 M215 65 L228 98 M265 65 L252 98" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M240 51 L246 67 L240 83 L234 67Z" fill="currentColor"/><circle cx="186" cy="42" r="4" fill="currentColor"/><circle cx="294" cy="42" r="4" fill="currentColor"/>'
  });
  const periodCoverShapes=Object.freeze({
    weekly:'<path d="M0 104 L160 6 M10 126 L170 28 M42 126 L186 38" stroke="currentColor" stroke-opacity=".35" stroke-width="1.2"/><path d="M18 111 H28 M34 111 H44 M50 111 H60 M66 111 H76 M82 111 H92 M98 111 H108 M114 111 H124" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    monthly:'<path d="M-45 125 Q82 -68 199 124 M-30 125 Q84 -43 183 125 M-15 125 Q84 -18 167 125" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.2"/><path d="M18 111 H46 M54 111 H82 M90 111 H118 M126 111 H154" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    yearly:'<circle cx="63" cy="66" r="49" fill="none" stroke="currentColor" stroke-opacity=".34"/><circle cx="63" cy="66" r="60" fill="none" stroke="currentColor" stroke-opacity=".2"/><path d="M63 12 V120 M9 66 H117 M25 28 L101 104 M101 28 L25 104" stroke="currentColor" stroke-opacity=".32"/><circle cx="63" cy="66" r="35" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 6"/>'
  });
  function makePlanCover(planId,period,motion) {
    const cover=make("div","ary-membership-cover");
    cover.setAttribute("aria-hidden","true");
    cover.dataset.coverMotion=motion||"none";
    const artwork=planCoverShapes[planId]||planCoverShapes.starter;
    const contour=periodCoverShapes[period]||periodCoverShapes.weekly;
    cover.innerHTML='<svg viewBox="0 0 320 128" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true"><g class="ary-cover-contours">'+contour+'</g><g class="ary-cover-emblem">'+artwork+'</g><path d="M305 15 V25 M300 20 H310 M178 99 V109 M173 104 H183" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    return cover;
  }

  function renderPlans(motion, selectedPlanId) {
    const grid = byId("membershipPlans");
    const plans = state.catalog && Array.isArray(state.catalog.plans) ? state.catalog.plans : [];
    // Keep the catalog's loading/error panel visible until the server has
    // actually returned an offer. A period tap during loading is safe.
    if (!plans.length) return;
    grid.setAttribute?.("aria-busy","false");
    grid.replaceChildren();
    plans.forEach(plan => {
      const price = priceForPeriod(plan, state.period);
      const card = make("article", "ary-membership-plan" + (plan.id === "pro" ? " is-popular" : ""));
      card.dataset.planId=plan.id;
      card.dataset.billingPeriod=state.period;
      card.append(makePlanCover(plan.id,state.period,motion==='select'&&selectedPlanId!==plan.id?'none':motion));
      const top = make("div", "ary-membership-plan-top");
      const identity=make("div","ary-membership-plan-identity");
      const mark=make("span","ary-membership-plan-mark");mark.setAttribute("aria-hidden","true");
      identity.append(mark,make("h3", "", plan.name));
      top.append(identity,make("span", "ary-membership-plan-label", periodLabel(state.period)));
      card.append(top);
      card.append(make("div", "ary-membership-plan-price", money(price)));
      card.append(make("div", "ary-membership-plan-period", "per paket · "+periodDuration(state.period,plan.id)));
      card.append(make("p", "ary-membership-plan-summary", plan.summary || ""));
      card.append(make("small","ary-membership-tool-label","ALAT & MANFAAT"));
      const list=makeBenefitList(plan.periodBenefits?.[state.period]||plan.features||[]);
      card.append(list);
      card.append(make("small","ary-membership-tool-note","Aktif setelah pembayaran terverifikasi."));

      const inCart = state.cart && state.cart.planId === plan.id && state.cart.period === state.period;
      card.dataset.cartSelected=String(!!inCart);
      const button = make("button", "ary-membership-select", inCart ? "✓ Di keranjang" : "＋ Tambah ke keranjang");
      button.setAttribute("aria-pressed",String(!!inCart));
      button.type = "button";
      button.disabled = false;
      button.addEventListener("click", () => addToCart(plan));
      card.append(button);
      grid.append(card);
    });
    renderPlanComparison(plans);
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
      if (plan && saved.offerVersion===state.catalog?.offerVersion && saved.offerVersion && ["weekly", "monthly", "yearly"].includes(saved.period)) state.cart = { planId: plan.id, period: saved.period, offerVersion:saved.offerVersion };
      else if(saved){state.cart=null;persistCart();}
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
    state.cart = { planId: plan.id, period: state.period, offerVersion:state.catalog?.offerVersion||"" };
    persistCart();
    renderCart();
    renderPlans("select",plan.id);
    byId("membershipCart").hidden = false;
    byId("membershipCartToggle").setAttribute("aria-expanded", "true");
    setMessage(replaced
      ? "Keranjang diperbarui. Satu pesanan Membership hanya berisi satu paket."
      : "Paket " + plan.name + " ditambahkan ke keranjang.", "success");
    byId("membershipCart").scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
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
        setMessage("Tagihan sebelumnya masih diperiksa. Lihat statusnya di Riwayat.", "warning");
      }
      return;
    }
    state.selectedPlan = plan;
    state.selectedOfferVersion=state.cart.offerVersion||"";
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
        setCheckoutError("Pembayaran belum siap.", "TRAKTEER_NOT_CONFIGURED");
        setMessage("", "warning");
      } else if (config.merchantBlocked) {
        setCheckoutError("AirPay menolak izin merchant membuat invoice.", "AIRPAY_MERCHANT_BLOCKED");
        setMessage("QRIS belum tersedia. Coba metode lain.", "warning");
      } else {
        setMessage("Pembayaran belum tersedia. Coba lagi nanti.", "warning");
      }
    } else {
      if (createButton) createButton.disabled = false;
      if (trakteerMode) {
        byId("membershipTrakteerStart").hidden = false;
        byId("membershipTrakteerStart").textContent = "Bayar Sekarang";
        byId("membershipMethodGrid").hidden = false;
        byId("membershipTrakteerQuote").hidden = false;
        byId("membershipCheckoutPaymentIntro").textContent = "Pilih metode pembayaran.";
        byId("membershipOvoPhoneField").hidden = state.paymentMethod !== "ovo";
        try{await loadTrakteerPaymentMethods();}
        catch(error){
          state.paymentMethods=[];state.paymentQuote=null;
          byId("membershipTrakteerQuoteRows").replaceChildren(make("p","","Metode pembayaran belum dapat dimuat."));
          byId("membershipTrakteerQuoteNote").textContent=publicPaymentText(error.message)||"Coba lagi nanti.";
          syncTrakteerPayButton();
          setMessage(error.message||"Metode pembayaran Trakteer belum tersedia.","warning");
        }
      } else {
        byId("membershipTrakteerStart").hidden = true;
        byId("membershipMethodGrid").hidden = false;
        byId("membershipTrakteerQuote").hidden = true;
        byId("membershipOvoPhoneField").hidden = true;
        setMessage("Pindai QRIS lewat e-wallet atau m-banking.", "info");
      }
    }
    if (!trakteerMode) syncAirPayCooldownUI();
    byId("membershipCheckout").scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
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
        byId("membershipPaymentExpiry").textContent = "Waktu bayar habis. Status pembayaran masih diperiksa.";
        byId("membershipPaymentBack").hidden = false;
        clearCart();
        setMessage("Waktu bayar habis. Status pembayaran masih diperiksa.", "warning");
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
      const methodName = trakteerMethodNames[method] || "Pembayaran online";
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
      if(caption)caption.textContent="Menunggu konfirmasi pembayaran";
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
    byId("membershipSelectedMethod").textContent = "Bayar dengan " + (methodNames[selected] || "QRIS");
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
      setMessage(provider==="Kaskuy"?"Menunggu pembayaran…":"Menunggu pembayaran…", "pending");
    }
    byId("membershipPayment").scrollIntoView({ behavior: "smooth", block: "nearest" });
    startPolling(order.id);
    renderCart();
  }

  async function submitCheckout(event) {
    event?.preventDefault?.();
    if (!state.selectedPlan || state.checkoutBusy || state.activeOrderId) return;
    if(!state.catalogVerified){setMessage("Perbarui daftar paket sebelum membuat tagihan.","warning");return;}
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
        setCheckoutError("Tagihan belum dapat dibuat.", code);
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
    setMessage(trakteerMode ? "Membuat checkout "+(trakteerMethodNames[state.paymentMethod]||"pembayaran online")+"…" : "Menyiapkan QRIS…", "info");

    try {
      const orderPath=trakteerMode
        ?usesQrisGateway()?"/api/membership/qris/orders":"/api/membership/trakteer/orders"
        :"/api/membership/orders";
      const result = await api(orderPath, {
        method: "POST",
        body: JSON.stringify({
          planId: state.selectedPlan.id,
          offerVersion:state.selectedOfferVersion,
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
      ["Aplikasi dipilih",({qris:"QRIS",dana:"DANA",gopay:"GoPay",linkaja:"LinkAja",ovo:"OVO",shopeepay:"ShopeePay",mobile_banking:"M-Banking"})[order.paymentMethod]||(isTrakteer?"Pembayaran online":"QRIS")],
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
      setMessage("QRIS sudah kedaluwarsa. Status pembayaran sebelumnya masih diperiksa.", "warning");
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
      setMessage(order.paymentProvider === "trakteer" ? "Pembayaran kedaluwarsa atau gagal. Buat pesanan baru." : "Invoice dibatalkan. Silakan pilih paket lainnya.", "warning");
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
        byId("membershipPaymentExpiry").textContent = "Waktu bayar habis. Jika sudah membayar, tunggu konfirmasi.";
        setMessage("Waktu bayar habis. Status pembayaran masih diperiksa.", "warning");
      } else {
        setMessage("Menunggu konfirmasi pembayaran.", "pending");
      }
      return true;
    }
    if (checkoutExpired) {
      byId("membershipPaymentBack").hidden = false;
      setMessage(result.data.checkError
        ? "QR lama ditutup. Status belum dapat dikonfirmasi: " + result.data.checkError
        : "QR ditutup. Status pembayaran masih diperiksa.", "warning");
    } else {
      setMessage(result.data.checkError
        ? "Pemeriksaan pembayaran terganggu: " + result.data.checkError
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

  let membershipReadEpoch=0;
  async function refreshMe() {
    const epoch=++membershipReadEpoch,userId=window.aryanzzAuthUser?.id||"";
    const result = await boundedRead("/api/membership/me");
    // A slow response from a previous account must never paint its package.
    const currentId=window.aryanzzAuthUser?.id||"";
    if(epoch!==membershipReadEpoch||userId!==currentId)return false;
    const foreignAccount=!!(result.data?.user?.id&&currentId&&result.data.user.id!==currentId);
    if (!result.response.ok || !result.data.ok || foreignAccount) {
      state.identityReady = false;
      state.checkoutEnabled=false;
      if(foreignAccount||(state.membershipOwnerId&&state.membershipOwnerId!==currentId)){
        state.membership={tier:"free",planName:"Free",status:"free"};
        state.membershipOwnerId="";
        state.orders=[];renderOrders();renderCart();
      }
      renderAccount();
      // Profile independently checks the account ID on this event. Without
      // notification it could retain a previous Pro status after rejection.
      window.dispatchEvent(new CustomEvent("aryanzz:membership-updated",{detail:{tier:"free",billingPeriod:"monthly",status:"unavailable"}}));
      return false;
    }
    state.identityReady = true;
    state.membershipOwnerId=result.data?.user?.id||currentId;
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
    const scanner = ({qris:"QRIS",dana:"DANA",gopay:"GoPay",linkaja:"LinkAja",ovo:"OVO",shopeepay:"ShopeePay",mobile_banking:"M-Banking"})[order.paymentMethod] || (isTrakteer?"Pembayaran online":"QRIS");
    const trakteerRows=trakteerBreakdownRows(order.paymentBreakdown||{baseAmount:order.amount,totalAmount:order.totalAmount||order.amount,feeAmount:order.feeAmount||0});
    const trakteerReceiptHtml=trakteerRows.map(([label,value],index)=>`<div class="line ${index===trakteerRows.length-1?"total":""}"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("");
    const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bukti Transaksi ARYANZZ</title>
    <style>body{font:15px/1.6 Arial,sans-serif;color:#2d3b33;margin:0;padding:28px;background:#d8ded2}.receipt{max-width:620px;margin:auto;padding:28px;background:#fbfaf5;border:1px solid #aebdaf;border-radius:18px}.brand{font-size:12px;letter-spacing:2px;font-weight:900;color:#45574f}.title{font-size:25px;margin:8px 0 3px}.status{display:inline-block;margin:14px 0;padding:6px 11px;border-radius:30px;background:#e4ebdc;color:#35613d;font-weight:800}.line{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid #d7ddd1}.line span{color:#536158}.total{font-size:19px;font-weight:900}.foot{margin-top:22px;color:#536158;font-size:11px}@media print{body{background:#fff;padding:0}.receipt{border:0;box-shadow:none}}</style>
    <main class="receipt"><div class="brand">ARYANZZ MEMBERSHIP</div><h1 class="title">Bukti Transaksi</h1><div>Dokumen pembayaran digital</div><div class="status">PEMBAYARAN BERHASIL</div>
    <div class="line"><span>ID Pesanan</span><b>${escapeHtml(order.id)}</b></div>
    <div class="line"><span>Paket</span><b>${escapeHtml(order.planName || order.planId || "Membership")}</b></div>
    <div class="line"><span>Periode</span><b>${periodLabel(order.billingPeriod)} · ${periodDuration(order.billingPeriod,order.planId,order.durationDays)}</b></div>
${isTrakteer
      ? trakteerReceiptHtml
      : `<div class="line"><span>Harga paket</span><b>${escapeHtml(money(order.amount))}</b></div><div class="line"><span>Biaya transaksi</span><b>${escapeHtml(money(order.feeAmount || 0))}</b></div><div class="line total"><span>Total dibayar</span><b>${escapeHtml(money(order.totalAmount || order.amount))}</b></div>`}
    <div class="line"><span>Waktu pembayaran</span><b>${escapeHtml(paidAt)}</b></div>
    <div class="line"><span>Aplikasi dipilih</span><b>${escapeHtml(scanner)}</b></div>
<p class="foot">Pembayaran terverifikasi. Simpan bukti ini untuk arsip.</p><button onclick="window.print()">Cetak / Simpan PDF</button></main></html>`;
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
      copy.append(make("small", "", (order.paymentProvider==="trakteer"?"Metode "+(trakteerMethodNames[order.paymentMethod]||"Pembayaran online")+": ":"") + money(order.totalAmount || order.amount) + " · " + formatDate(order.createdAt)));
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
            ? "QRIS kedaluwarsa. Status sebelumnya tetap diperiksa."
            : "Waktu bayar habis. Menunggu konfirmasi."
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
            if(order.offerVersion!==state.catalog?.offerVersion){clearCart();byId("membershipPlans").scrollIntoView({behavior:"smooth",block:"start"});setMessage("Manfaat paket telah berubah. Pilih paket terbaru untuk tagihan baru.","warning");return;}
            state.cart = { planId: order.planId, period: order.billingPeriod, offerVersion:state.catalog.offerVersion };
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
      // A blocked identity bootstrap must not indefinitely hold the catalog.
      let timeout;
      try {
        await Promise.race([window.aryanzzGuestReady,new Promise(resolve=>{timeout=setTimeout(resolve,8000)})]);
      } catch {} finally {clearTimeout(timeout)}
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

  async function boundedRead(path, timeoutMs=12000) {
    const controller=typeof AbortController==="function"?new AbortController():null;
    let timeout;
    try {
      return await Promise.race([
        api(path,{method:"GET",...(controller?{signal:controller.signal}:{})}),
        new Promise(resolve=>{timeout=setTimeout(()=>{
          controller?.abort();resolve({response:{ok:false},data:{},networkFailure:true});
        },timeoutMs)})
      ]);
    } catch {
      return {response:{ok:false},data:{},networkFailure:true};
    } finally {clearTimeout(timeout)}
  }

  let catalogFlight=null;
  function paintCatalogLoading(kind) {
    const notice=byId("membershipCatalogState"),retry=byId("membershipCatalogRetry");
    const grid=byId("membershipPlans"),manual=byId("membershipCatalogReload");
    grid?.setAttribute?.("aria-busy",String(kind==="loading"&&!state.catalog));
    if(!notice)return;
    notice.hidden=kind==="ready"||kind==="loading"&&!!state.catalog;
    const title=notice.querySelector("strong"),copy=notice.querySelector("p");
    if(title)title.textContent=kind==="error"?(state.catalog?"Daftar paket belum diperbarui":"Daftar paket belum bisa dimuat"):"Memuat daftar paket…";
    if(copy)copy.textContent=kind==="error"?(state.catalog?"Harga terakhir yang terverifikasi masih ditampilkan. Checkout menunggu pemeriksaan terbaru.":"Periksa koneksi lalu coba lagi. Harga dan manfaat tidak diganti dengan data lama."):"Harga dan manfaat diperiksa dari server ARYANZZ.";
    if(retry)retry.hidden=kind!=="error";
    if(manual)manual.hidden=true;
  }

  function ensureCatalog() {
    if(catalogFlight)return catalogFlight;
    paintCatalogLoading("loading");
    catalogFlight=(async()=>{
      const result=await boundedRead("/api/membership/catalog");
      if(result.response.ok&&result.data.ok&&Array.isArray(result.data.plans)&&result.data.plans.length){
        state.catalog=result.data;
        state.catalogVerified=true;
        restoreCart();
        renderPlans();
        paintCatalogLoading("ready");
        return true;
      }
      state.catalogVerified=false;
      state.checkoutEnabled=false;
      paintCatalogLoading("error");
      return false;
    })().finally(()=>{catalogFlight=null});
    return catalogFlight;
  }

  let loadEpoch=0;
  async function load() {
    const epoch=++loadEpoch;
    // Public catalog starts independently of guest/session/payment backends.
    // Don't make users wait for a slow payment-config response to see prices.
    const catalogPromise=ensureCatalog();
    await waitForGuestIdentity();
    if(epoch!==loadEpoch)return;
    const [catalogOk, configResult] = await Promise.all([
      catalogPromise,
      boundedRead("/api/membership/payment-config")
    ]);
    if(epoch!==loadEpoch)return;
    const config = configResult.data || {};
    state.paymentConfig = config;
    const trakteerMode = String(config.provider || "").toLowerCase() === "trakteer";
    byId("membership")?.classList.toggle("is-trakteer", trakteerMode);
    if (config.rateLimited && !trakteerMode) showAirPayCooldown(config);
    state.checkoutEnabled = !!(catalogOk && configResult.response.ok && config.checkoutEnabled && config.identityReady);
    renderCart();
    if (!state.catalog) {
      setMessage("Katalog membership belum dapat dimuat.", "error");
      return;
    }
    await refreshMe();
    if(epoch!==loadEpoch)return;
    if(!catalogOk){
      state.checkoutEnabled=false;
      renderCart();
      setMessage("Daftar paket belum dapat diperbarui. Coba lagi untuk verifikasi harga dan checkout.", "warning");
      return;
    }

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
      setMessage(configResult.networkFailure
        ? "Paket sudah ditampilkan. Sambungan checkout belum siap; coba lagi saat jaringan stabil."
        : config.merchantBlocked
          ? "QRIS sementara tidak tersedia. Coba metode lain atau kembali nanti."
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
    renderPlans("period");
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

  byId("membershipCatalogRetry")?.addEventListener("click",()=>{
    load().catch(()=>paintCatalogLoading("error"));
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
      document.querySelectorAll("#membershipMethodGrid [data-ary-pay-method]").forEach(item => {item.classList.toggle("selected", item === button);item.setAttribute("aria-pressed",String(item===button))});
      if (state.gatewayAttemptedForCart === state.selectedPlan?.id + ":" + state.period) {
        setMessage("Pilihan aplikasi tidak membuat invoice QRIS baru.", "info");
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
      setMessage("Salin rincian dari laporan secara manual.", "warning");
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
