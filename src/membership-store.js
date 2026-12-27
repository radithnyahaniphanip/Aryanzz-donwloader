import {grantVerifiedMembershipCredits} from "./ai-membership.js";
import {TrakteerPayment,TrakteerUser} from "@fomnn/trakteer";
import {kaskuyMode,kaskuyReady,createKaskuyPayment,readKaskuyPayment,verifyKaskuyWebhook} from "./kaskuy-qris.js";
import {shiroWebhookInvoice,forwardShiroLiveWebhook,shiroMembershipPaymentInternal425} from "./shiro-qris-bridge.js";
const DAY_MS = 24 * 60 * 60 * 1000;
const STATUS_POLL_MS = 30 * 1000;
const EXPIRED_RECHECK_MS = 5 * 60 * 1000;
const LATE_PAYMENT_RECHECK_WINDOW_MS = 24 * 60 * 60 * 1000;

// New storefront offer. Earlier paid and pending receipts preserve their
// benefits; new purchases grant tools only, not the legacy AI wallet.
export const MEMBERSHIP_OFFER_VERSION="tools-20261226";
const PLANS = [
  {
    id: "starter",name:"Starter",badge:"STARTER",
    monthlyPrice: 170000,weeklyPrice: 2000,yearlyPrice: 700000,
    weeklyDurationDays:7,durationDays:30,yearlyDurationDays:365,
    summary:"Desain warna dan aset visual.",
    queueSlots:{weekly:0,monthly:0,yearly:0},
    apkWithoutBrandingPeriods:["monthly"],
    features:["Gradient Studio: desain warna, salin CSS, dan ekspor PNG"],
    periodBenefits:{
      weekly:["Gradient Studio · buat gradasi linear dan radial","Pratinjau warna langsung sebelum mengekspor PNG","Salin CSS gradasi untuk website"],
      monthly:["Gradient Studio · sesuaikan arah dan kombinasi warna","Unduh desain PNG untuk proyek visual","Code to APK · hapus watermark Base ARYANZZ APK"],
      yearly:["Gradient Studio · buat aset warna sepanjang masa aktif","Salin CSS untuk proyek website berulang","Ekspor gradasi PNG langsung di browser"]
    }
  },
  {
    id: "pro",name:"Pro",badge:"PRO",
    monthlyPrice: 288000,weeklyPrice: 15000,yearlyPrice: 856000,
    weeklyDurationDays:14,durationDays:60,yearlyDurationDays:365,
    summary:"Ruang kerja untuk media dan unduhan.",
    queueSlots:{weekly:8,monthly:16,yearly:24},
    apkWithoutBrandingPeriods:["monthly"],
    features:["Media Studio Pro untuk pustaka dan pemutar file lokal","Smart Download Queue","Music Finder jika layanan pengenalan tersedia","Gradient Studio"],
    periodBenefits:{
      weekly:["Smart Download Queue · susun 8 tautan, proses satu per satu","Media Studio Pro · impor dan putar video/audio lokal","Gradient Studio · ekspor gradasi warna"],
      monthly:["Smart Download Queue · susun 16 tautan","Media Studio Pro · cari file, filter dan tandai favorit","Music Finder · pengenalan audio jika layanan tersedia","Code to APK · hapus watermark Base ARYANZZ APK"],
      yearly:["Smart Download Queue · susun 24 tautan","Media Studio Pro · screenshot frame, layar penuh dan PiP jika didukung perangkat","Music Finder · pengenalan audio jika layanan tersedia","Gradient Studio · desain warna"]
    }
  },
  {
    id: "ultra",name:"Ultra",badge:"ULTRA",
    monthlyPrice: 370000,weeklyPrice: 47000,yearlyPrice: 890000,
    weeklyDurationDays:21,durationDays:90,yearlyDurationDays:365,
    summary:"Produksi video dan audio.",
    queueSlots:{weekly:15,monthly:30,yearly:45},
    features:["Video Editor Studio","MP4 ke MP3 Converter untuk file milik pengguna","Media Studio Pro, Smart Queue, Music Finder dan Gradient Studio"],
    periodBenefits:{
      weekly:["Video Editor Studio · potong klip, filter dan teks","MP4 ke MP3 Converter · ubah file video milikmu","Smart Download Queue · susun 15 tautan","Media Studio Pro dan Gradient Studio"],
      monthly:["Video Editor Studio · pengaturan timeline, audio dan subtitle","MP4 ke MP3 Converter · konversi di perangkat","Smart Download Queue · susun 30 tautan","Media Studio Pro · pustaka, pemutar dan favorit"],
      yearly:["Akses kualitas MP4 2K–8K jika tersedia dari sumber yang sah","Video Editor Studio · edit dan ekspor video","Smart Download Queue · susun 45 tautan","MP4 ke MP3 Converter dan Media Studio Pro"]
    }
  },
  {
    id: "max",name:"Max",badge:"MAX",
    monthlyPrice: 469000,weeklyPrice: 140000,yearlyPrice: 1700000,
    weeklyDurationDays:28,durationDays:120,yearlyDurationDays:365,
    summary:"Studio kreatif lengkap dan antrean terbesar.",
    queueSlots:{weekly:30,monthly:60,yearly:90},
    apkWithoutBrandingPeriods:["weekly","yearly"],
    features:["Emote Studio untuk stiker dan GIF","Video Editor Studio dan MP4 ke MP3 Converter","Media Studio Pro, Smart Queue, Music Finder dan Gradient Studio"],
    periodBenefits:{
      weekly:["Emote Studio · edit stiker dan ekspor PNG/WebP","Video Editor Studio · edit klip dan audio","Smart Download Queue · susun 30 tautan","Code to APK · hapus watermark Base ARYANZZ APK"],
      monthly:["Emote Studio · buat GIF dan stiker video MP4 jika format browser mendukung","Video Editor Studio dan MP4 ke MP3 Converter","Smart Download Queue · susun 60 tautan","Media Studio Pro · kelola pustaka lokal"],
      yearly:["Akses kualitas MP4 2K–8K jika tersedia dari sumber yang sah","Smart Download Queue · susun 90 tautan","Emote Studio, Video Editor Studio dan MP4 ke MP3 Converter","Code to APK · hapus watermark Base ARYANZZ APK","Media Studio Pro dan Gradient Studio"]
    }
  }
];

const TIER_RANK = { free: 0, starter: 1, pro: 2, ultra: 3, max: 4 };

function json(data, status = 200, headers = {}) {
  const h = new Headers(headers);
  h.set("content-type", "application/json; charset=utf-8");
  h.set("cache-control", "no-store, no-cache, must-revalidate");
  h.set("pragma", "no-cache");
  return new Response(JSON.stringify(data), { status, headers: h });
}

function randomId() {
  return crypto.randomUUID().replace(/-/g, "").toUpperCase();
}

function readCookie(request, name = "aryanzz_device_lock") {
  const cookie = String(request.headers.get("cookie") || "");
  const prefix = name + "=";
  const part = cookie.split(";").map(value => value.trim()).find(value => value.startsWith(prefix));
  return part ? part.slice(prefix.length) : "";
}

function safeAirPayUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password ||
        !(host === "airpaygateway.site" || host.endsWith(".airpaygateway.site"))) return "";
    return url.href;
  } catch {
    return "";
  }
}

function planFor(id) {
  return PLANS.find(plan => plan.id === String(id || "")) || null;
}

function effectiveCheckoutExpiry(order) {
  // Never hide a paid-for gateway QR while AirPay still says it is valid.
  // Old ARYANZZ orders contained a shorter, arbitrary 10-minute UI deadline;
  // AirPay's returned expiry_at (often 15m) is the real QR expiration.
  const providerExpiry = Date.parse(String(order.expiryAt || ""));
  if (Number.isFinite(providerExpiry) && providerExpiry > 0) return providerExpiry;
  return Number(order.checkoutExpiresAt || (Number(order.createdAt || Date.now()) + 10 * 60 * 1000));
}

function publicOrder(order) {
  return {
    id: order.id,
    planId: order.planId,
    offerVersion: order.offerVersion || "legacy",
    planName: order.planName,
    billingPeriod: order.billingPeriod,
    paymentMethod: order.paymentMethod || "qris",
    paymentProvider: order.paymentProvider || "airpay",
    amount: order.amount,
    totalAmount: order.totalAmount || order.amount,
    feeAmount: order.feeAmount == null ? (order.paymentProvider==="trakteer" ? null : 0) : order.feeAmount,
    paymentBreakdown: order.paymentBreakdown || null,
    status: order.status,
    createdAt: order.createdAt,
    paidAt: order.paidAt || null,
    durationDays: order.durationDays || null,
    accessStartsAt: order.accessStartsAt || null,
    accessEndsAt: order.accessEndsAt || null,
    expiresAt: order.expiryAt || null,
    gatewayExpiresAt: order.expiryAt || null,
    checkoutExpiresAt: effectiveCheckoutExpiry(order),
    checkoutExpired: order.status === "pending" && Date.now() >= effectiveCheckoutExpiry(order),
    replacementAllowed: replacementAllowed(order),
    awaitingFinalSettlement: replacementAllowed(order),
    transactionId: order.transactionId || null,
    qrUrl: order.qrUrl || null,
    qrString: order.qrString || null,
    payUrl: order.payUrl || null,
    supportReference: order.supportReference || null,
    note: order.note || ""
  };
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyAirPaySignature(rawBody, signature, apiKey) {
  if (!signature || !apiKey) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  return constantTimeEqual(hex(digest), String(signature).trim().toLowerCase());
}

// Provider QRIS ceases being payable at its own expiry, independent of
// ARYANZZ's shorter 10-minute UI timer. Give AirPay two minutes to finish
// settlement before allowing a *new* checkout if status checks are delayed.
const GATEWAY_EXPIRY_GRACE_MS = 2 * 60 * 1000;
function replacementAllowed(order, now = Date.now()) {
  if (!order || order.status !== "pending" || !order.transactionId) return false;
  const gatewayDeadline = Date.parse(String(order.expiryAt || ""));
  return Number.isFinite(gatewayDeadline) && gatewayDeadline > 0
    && now >= gatewayDeadline + GATEWAY_EXPIRY_GRACE_MS;
}

function normalizedPaymentStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  if (["success", "paid", "settled", "lunas", "payment.success", "checkout.successful"].includes(status)) return "paid";
  if (["expired", "expire", "timeout", "payment.expired", "checkout.expired", "kedaluwarsa", "kadaluarsa", "expiry", "expired_payment"].includes(status)) return "expired";
  if (["cancelled", "canceled", "failed", "rejected", "refunded", "payment.failed", "checkout.cancelled", "dibatalkan", "gagal"].includes(status)) return "failed";
  return "pending";
}

export class MembershipStore {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.creatingCheckouts=new Set();
  }

  async session(request) {
    const deviceToken = readCookie(request, "aryanzz_device_lock");
    if (!/^[a-f0-9]{64}$/i.test(deviceToken)) return null;
    const lockHash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(deviceToken.toLowerCase())));
    const deviceId = "device-" + lockHash;
    const db = this.env.AUTH_DB;
    if (!db || typeof db.prepare !== "function" || String(this.env.AUTH_SESSION_SECRET || "").length < 32) {
      return { id: deviceId, cookie: null, deviceBound: true };
    }
    try {
      const row = await db.prepare("SELECT user_id FROM auth_device_lock_accounts WHERE lock_hash=?1 LIMIT 1").bind(lockHash).first();
      if (!row || !row.user_id) return { id: deviceId, cookie: null, deviceBound: true };
      const accountId = String(row.user_id);
      if (accountId !== deviceId) await this.migrateDeviceIdentity(deviceId, accountId);
      return { id: accountId, cookie: null, deviceBound: false };
    } catch (error) {
      console.warn("[ARYANZZ_MEMBERSHIP] identity_lookup_failed", error && error.name || "unknown");
      return { id: deviceId, cookie: null, deviceBound: true };
    }
  }

  async migrateDeviceIdentity(deviceId, accountId) {
    try {
      const deviceMembership = await this.ctx.storage.get("membership:" + deviceId);
      const accountMembership = await this.ctx.storage.get("membership:" + accountId);
      if (deviceMembership && (!accountMembership || accountMembership.status !== "active")) {
        await this.ctx.storage.put("membership:" + accountId, deviceMembership);
      }
      const deviceOrders = await this.ctx.storage.get("orders:" + deviceId) || [];
      if (deviceOrders.length) {
        const accountOrders = await this.ctx.storage.get("orders:" + accountId) || [];
        const known = new Set(accountOrders.map(order => order.id));
        for (const order of deviceOrders) {
          order.userId = accountId;
          await this.ctx.storage.put("order:" + order.id, order);
          if (!known.has(order.id)) await this.saveOrderList(accountId, order);
          if(order.status==="paid")await this.ensureAiCreditsForPaid(order);
        }
      }
    } catch (error) {
      console.warn("[ARYANZZ_MEMBERSHIP] device_membership_migration_failed", error && error.name || "unknown");
    }
  }

  apiKey() {
    return String(this.env.AIRPAY_API_KEY || "").trim();
  }

  kaskuyAvailable(){
    if(!kaskuyReady(this.env))return false;
    // TEST payments must not be sold as real memberships in production.
    if(kaskuyMode(this.env)==="TEST"){
      const production=/^https:\/\/aryanzz-(?:donwloader|backup)\.aryanz\.workers\.dev\/?$/i
       .test(String(this.env.ARYANZZ_PUBLIC_ORIGIN||""));
      return this.env.ARYANZZ_PAYMENT_MODE==="sandbox"&&!production;
    }
    return true;
  }

  async createKaskuyOrder(order,allowDefiniteAuthFallback=false){
    order.paymentProvider="kaskuy";
    try{
      const result=await createKaskuyPayment(this.env,order);
      order.paymentProvider="kaskuy";
      order.transactionId=result.paymentId;order.totalAmount=result.totalAmount;
      order.feeAmount=result.uniqueCode;order.qrUrl=result.qrUrl;order.payUrl=result.payUrl;
      order.expiryAt=result.expiresAt;order.checkoutExpiresAt=Date.parse(result.expiresAt);
      order.note="QRIS cadangan Kaskuy dibuat. Aktivasi setelah verifikasi pembayaran resmi.";
      await this.ctx.storage.put("order:"+order.id,order);
      await this.saveOrderList(order.userId,order);
      await this.scheduleStatusCheck();
      return json({ok:true,order:publicOrder(order),payment:{
        provider:"Kaskuy QRIS",transactionId:order.transactionId,
        qrUrl:order.qrUrl,payUrl:order.payUrl,baseAmount:order.amount,
        feeAmount:order.feeAmount,totalAmount:order.totalAmount,expiryAt:order.expiryAt,
        supportedApps:["DANA","GoPay","LinkAja","OVO","ShopeePay","Mobile Banking"]
      },message:"QRIS cadangan Kaskuy siap. Membership aktif setelah status PAID diverifikasi server."},201);
    }catch(error){
      // Permission refusal means this provider did not create a payment.
      if(allowDefiniteAuthFallback&&error?.code==="KASKUY_GATEWAY_FAILED"&&[401,403].includes(error.status)){
        order.paymentProvider="airpay";
        return null;
      }
      // If a network timeout occurred AFTER Kaskuy created the payment,
      // leave this order unresolved for safe manual/idempotent reconciliation.
      order.note="Pembuatan QRIS Kaskuy belum terkonfirmasi: "+String(error?.message||"Gateway gagal.").slice(0,155);
      await this.ctx.storage.put("order:"+order.id,order);
      await this.saveOrderList(order.userId,order);
      return json({ok:false,code:"KASKUY_CREATE_UNCONFIRMED",
       error:order.note+" Jangan membayar hingga QRIS resmi muncul."},502);
    }
  }

  async kaskuyWebhook(request){
    if(request.method!=="POST")return json({ok:false,error:"Method tidak diizinkan."},405);
    const raw=await request.text();
    if(raw.length>64000)return json({ok:false,error:"Webhook terlalu besar."},413);
    const event=await verifyKaskuyWebhook(request,this.env,raw);
    if(!event)return json({ok:false,error:"Tanda tangan, waktu atau payload webhook Kaskuy tidak valid."},401);
    if(event.type==="payment.test")return json({ok:true,test:true});
    if(shiroWebhookInvoice(event))return forwardShiroLiveWebhook(this.env,request,raw,event);
    const key="kaskuy-event:"+String(event.id);
    if(await this.ctx.storage.get(key))return json({ok:true,duplicate:true});
    const data=event.data||{},orderId=String(data.invoice||"").trim();
    const order=orderId?await this.ctx.storage.get("order:"+orderId):null;
    if(!order||order.paymentProvider!=="kaskuy"||
       String(data.payment_id||"")!==String(order.transactionId||""))
      return json({ok:false,error:"Pembayaran Kaskuy tidak cocok dengan pesanan."},404);
    try{await this.checkOrderStatus(order);}
    catch{return json({ok:false,error:"Status Kaskuy belum terverifikasi dari API resmi."},503);}
    const verified=await this.ctx.storage.get("order:"+orderId);
    if(event.type==="payment.paid"&&verified?.status!=="paid")
      return json({ok:false,error:"Status PAID belum terkonfirmasi oleh API Kaskuy."},503);
    await this.ctx.storage.put(key,{orderId,receivedAt:Date.now()});
    return json({ok:true,status:verified?.status||"pending"});
  }

  // Never accept simulated AirPay payments on the production Membership worker.
  // The staging Worker must have its own origin, state and explicit sandbox mode.
  sandboxBlocked() {
    if (!this.apiKey().startsWith("ak_test_")) return false;
    const origin = String(this.env.ARYANZZ_PUBLIC_ORIGIN || "");
    const productionOrigin = /^https:\/\/aryanzz-(?:donwloader|backup)\.aryanz\.workers\.dev\/?$/i.test(origin);
    return productionOrigin || this.env.ARYANZZ_PAYMENT_MODE !== "sandbox";
  }

  paymentConfigError() {
    if (!this.apiKey()) return "AIRPAY_API_KEY belum terpasang sebagai Secret Worker.";
    if (this.sandboxBlocked()) return "Kunci sandbox tidak boleh digunakan pada website produksi. Gunakan key LIVE di Worker utama; uji sandbox hanya pada Worker staging yang terpisah.";
    return "";
  }

  async airPayCooldown() {
    // Only an EXPLICIT upstream Retry-After is a merchant-wide pause.
    // Earlier ARYANZZ v2/v3 records included our own 20-360s artificial
    // cooldowns and must NEVER lock a newly registered user or device.
    const record = await this.ctx.storage.get("airpay-provider-retry-after-v4") || {};
    const until = Number(record.until) || 0;
    return {
      until,
      retryAfterSeconds: Math.max(0, Math.ceil((until - Date.now()) / 1000)),
      consecutive: Number(record.consecutive) || 0,
      origin: until > Date.now() ? "provider" : null
    };
  }

  async recordAirPay429(retryAfterHeader) {
    const now = Date.now();
    const raw = String(retryAfterHeader ?? "").trim();
    let providerSeconds = null;
    if (/^\d+$/.test(raw) && Number.isSafeInteger(Number(raw))) {
      providerSeconds = Number(raw);
    } else if (raw) {
      const date = Date.parse(raw);
      if (Number.isFinite(date)) providerSeconds = Math.max(0, Math.ceil((date - now) / 1000));
    }
    // HTTP 429 without Retry-After does NOT prove there is a merchant-wide
    // ban for all customers. Do not store a shared synthetic 20s wait.
    // Per-user 5-attempt/20s abuse controls remain in localCheckoutRateStatus.
    if (providerSeconds === null) {
      return { retryAfterSeconds: 0, rateLimitUntil: 0, consecutive: 1, rateLimitOrigin: "unconfirmed" };
    }
    const previous = await this.ctx.storage.get("airpay-provider-retry-after-v4") || {};
    const consecutive = Number(previous.last429At) > now - 60 * 60 * 1000
      ? Math.min(20, (Number(previous.consecutive) || 0) + 1) : 1;
    const until = Math.max(Number(previous.until) || 0, now + providerSeconds * 1000);
    await this.ctx.storage.put("airpay-provider-retry-after-v4", {
      until, last429At: now, consecutive, origin: "provider"
    });
    return { retryAfterSeconds: Math.max(0, Math.ceil((until - now) / 1000)),
      rateLimitUntil: until, consecutive, rateLimitOrigin: "provider" };
  }

  // ARYANZZ's own anti-spam guard is separate from AirPay's HTTP 429.
  // Five actual invoice-creation attempts in 5 minutes trigger a 20s pause.
  // It never shortens a provider-imposed Retry-After/circuit-breaker.
  async localCheckoutRateStatus(sessionId) {
    if (!sessionId) return { retryAfterSeconds: 0, until: 0, attempts: 0 };
    const record = await this.ctx.storage.get("airpay-local-attempts:" + sessionId) || {};
    const now = Date.now();
    const until = Number(record.until) || 0;
    const attempts = (Array.isArray(record.attempts) ? record.attempts : [])
      .filter(time => Number(time) > now - 5 * 60 * 1000);
    return { until, retryAfterSeconds: Math.max(0, Math.ceil((until - now) / 1000)), attempts: attempts.length };
  }

  async recordLocalCheckoutAttempt(sessionId) {
    const key = "airpay-local-attempts:" + sessionId;
    const now = Date.now();
    const record = await this.ctx.storage.get(key) || {};
    if (Number(record.until) > now) {
      return { until: Number(record.until), retryAfterSeconds: Math.ceil((record.until - now) / 1000), attempts: 5 };
    }
    const attempts = (Array.isArray(record.attempts) ? record.attempts : [])
      .filter(time => Number(time) > now - 5 * 60 * 1000);
    attempts.push(now);
    const until = attempts.length >= 5 ? now + 20 * 1000 : 0;
    await this.ctx.storage.put(key, { attempts: until ? [] : attempts, until });
    return { until, retryAfterSeconds: until ? 20 : 0, attempts: attempts.length };
  }

  async activeMerchantBlock() {
    // Only explicit gateway "merchant blocked" responses trigger a short
    // cooldown. An otherwise unexplained 403 is an API permission error,
    // not reliable evidence that the merchant account is banned.
    const record = await this.ctx.storage.get("airpay-merchant-block");
    return record && Number(record.blockedUntil) > Date.now() ? record : null;
  }

  async watchPartyApi(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const session = await this.session(request);
    if (!session) return json({ ok: false, error: "ID perangkat ARYANZZ belum siap. Coba lagi setelah aplikasi dimuat." }, 401);
    const now = Date.now();
    const roomPrefix = "tube-nobar:room:";
    const codePattern = /^[A-F0-9]{6}$/;

    const cleanName = (value, fallback = "Penonton") =>
      String(value || "").replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 32) || fallback;
    const safeEpisodeUrl = value => {
      try {
        const episode = new URL(String(value || "").trim());
        const host = episode.hostname.toLowerCase();
        if (episode.protocol !== "https:" ||
            !(host === "anichin.ro" || host.endsWith(".anichin.ro")) ||
            !/-episode-\d+\/?$/i.test(episode.pathname)) return "";
        episode.hash = "";
        return episode.href;
      } catch {
        return "";
      }
    };
    const roomSummary = room => ({
      code: room.code,
      title: room.title,
      seriesTitle: room.seriesTitle,
      episodeTitle: room.episodeTitle,
      hostName: room.hostName,
      status: room.status,
      participantCount: Array.isArray(room.participants) ? room.participants.length : 0,
      maxParticipants: room.maxParticipants,
      updatedAt: room.updatedAt,
      expiresAt: room.expiresAt
    });
    const publicRoom = room => ({
      ...roomSummary(room),
      isHost: room.hostId === session.id,
      episodeUrl: room.episodeUrl,
      positionMs: room.positionMs || 0,
      isPlaying: !!room.isPlaying,
      participants: (Array.isArray(room.participants) ? room.participants : []).map(person => ({
        name: person.name,
        role: person.role,
        joinedAt: person.joinedAt
      })),
      createdAt: room.createdAt
    });
    const readRoom = async code => {
      if (!codePattern.test(code)) return null;
      const key = roomPrefix + code;
      const room = await this.ctx.storage.get(key);
      if (!room || room.status === "closed" || Number(room.expiresAt || 0) <= now) {
        if (room) await this.ctx.storage.delete(key);
        return null;
      }
      const originalParticipants = Array.isArray(room.participants) ? room.participants : [];
      const active = originalParticipants.filter(person => Number(person.lastSeenAt || 0) > now - 60000);
      if (!active.length) {
        await this.ctx.storage.delete(key);
        return null;
      }
      let changed = active.length !== originalParticipants.length;
      room.participants = active;
      const currentParticipant = active.find(person => person.id === session.id);
      if (currentParticipant && Number(currentParticipant.lastSeenAt || 0) !== now) {
        currentParticipant.lastSeenAt = now;
        changed = true;
      }
      if (!active.some(person => person.id === room.hostId)) {
        room.hostId = active[0].id;
        room.hostName = active[0].name;
        active[0].role = "host";
        for (const person of active.slice(1)) person.role = "viewer";
        changed = true;
      }
      if (changed) {
        room.updatedAt = now;
        await this.ctx.storage.put(key, room);
      }
      return room;
    };
    const parseBody = async () => {
      const raw = await request.text();
      if (raw.length > 12000) throw new Error("Payload room terlalu besar.");
      const body = JSON.parse(raw || "{}");
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Payload room tidak valid.");
      return body;
    };

    if (path === "/api/tube/nobar/rooms" && request.method === "GET") {
      const entries = await this.ctx.storage.list({ prefix: roomPrefix, limit: 100 });
      const rooms = [];
      for (const [key, value] of entries.entries()) {
        const code = key.slice(roomPrefix.length);
        const room = await readRoom(code);
        if (room) rooms.push(roomSummary(room));
      }
      rooms.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      return json({ ok: true, rooms, count: rooms.length, updatedAt: now });
    }

    if (path === "/api/tube/nobar/room" && request.method === "GET") {
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Room tidak ditemukan, sudah penuh kedaluwarsa, atau semua peserta telah keluar." }, 404);
      if (!room.participants.some(person => person.id === session.id)) {
        return json({ ok: false, error: "Gabung ke room untuk melihat peserta dan chat." }, 403);
      }
      return json({ ok: true, room: publicRoom(room), messages: (room.messages || []).slice(-40) });
    }

    if (path === "/api/tube/nobar/rooms" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Data room tidak valid." }, 400); }
      const episodeUrl = safeEpisodeUrl(body.episodeUrl);
      if (!episodeUrl) return json({ ok: false, error: "Gunakan URL episode HTTPS dari sumber yang didukung." }, 400);
      const createKey = "tube-nobar:create:" + session.id;
      const previousCreate = Number(await this.ctx.storage.get(createKey) || 0);
      if (now - previousCreate < 30000) return json({ ok: false, error: "Tunggu 30 detik sebelum membuat room berikutnya." }, 429);
      const maxParticipants = Math.max(2, Math.min(12, Number.parseInt(body.maxParticipants || "8", 10) || 8));
      let code = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        code = randomId().slice(0, 6);
        if (!await this.ctx.storage.get(roomPrefix + code)) break;
        code = "";
      }
      if (!code) return json({ ok: false, error: "Kode room belum dapat dibuat. Coba lagi." }, 503);
      const hostName = cleanName(body.displayName, "Host");
      const room = {
        code,
        title: cleanName(body.title, "Nobar ARYANZZ"),
        seriesTitle: cleanName(body.seriesTitle, "Donghua"),
        episodeTitle: cleanName(body.episodeTitle, "Episode"),
        episodeUrl,
        hostId: session.id,
        hostName,
        status: "waiting",
        isPlaying: false,
        positionMs: 0,
        maxParticipants,
        participants: [{ id: session.id, name: hostName, role: "host", joinedAt: now, lastSeenAt: now, lastMessageAt: 0 }],
        messages: [],
        createdAt: now,
        updatedAt: now,
        expiresAt: now + 4 * 60 * 60 * 1000
      };
      await this.ctx.storage.put(roomPrefix + code, room);
      await this.ctx.storage.put(createKey, now);
      return json({ ok: true, room: publicRoom(room), messages: [] }, 201);
    }

    if (path === "/api/tube/nobar/join" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Data bergabung tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Kode room tidak ditemukan atau room sudah berakhir." }, 404);
      let person = room.participants.find(item => item.id === session.id);
      if (!person && room.participants.length >= room.maxParticipants) {
        return json({ ok: false, error: "Room sudah penuh." }, 409);
      }
      if (!person) {
        person = { id: session.id, name: cleanName(body.displayName), role: "viewer", joinedAt: now, lastSeenAt: now, lastMessageAt: 0 };
        room.participants.push(person);
      } else {
        person.lastSeenAt = now;
        person.name = cleanName(body.displayName, person.name);
      }
      room.updatedAt = now;
      await this.ctx.storage.put(roomPrefix + code, room);
      return json({ ok: true, room: publicRoom(room), messages: (room.messages || []).slice(-40) });
    }

    if (path === "/api/tube/nobar/leave" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Data keluar room tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: true, left: true });
      room.participants = room.participants.filter(person => person.id !== session.id);
      if (!room.participants.length) {
        await this.ctx.storage.delete(roomPrefix + code);
        return json({ ok: true, left: true, closed: true });
      }
      if (room.hostId === session.id) {
        room.hostId = room.participants[0].id;
        room.hostName = room.participants[0].name;
        room.participants[0].role = "host";
      }
      room.updatedAt = now;
      await this.ctx.storage.put(roomPrefix + code, room);
      return json({ ok: true, left: true, room: publicRoom(room) });
    }

    if (path === "/api/tube/nobar/heartbeat" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Heartbeat tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Room sudah tidak aktif." }, 404);
      const person = room.participants.find(item => item.id === session.id);
      if (!person) return json({ ok: false, error: "Kamu belum bergabung ke room ini." }, 403);
      person.lastSeenAt = now;
      room.updatedAt = now;
      await this.ctx.storage.put(roomPrefix + code, room);
      return json({ ok: true, room: publicRoom(room) });
    }

    if (path === "/api/tube/nobar/state" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Status pemutar tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Room sudah tidak aktif." }, 404);
      if (room.hostId !== session.id) return json({ ok: false, error: "Hanya host yang dapat mengubah status room." }, 403);
      const status = String(body.status || "").toLowerCase();
      if (!["waiting", "playing", "paused"].includes(status)) return json({ ok: false, error: "Status pemutar tidak valid." }, 400);
      const positionMs = Math.max(0, Math.min(24 * 60 * 60 * 1000, Number(body.positionMs) || 0));
      room.status = status;
      room.isPlaying = status === "playing";
      room.positionMs = positionMs;
      room.updatedAt = now;
      await this.ctx.storage.put(roomPrefix + code, room);
      return json({ ok: true, room: publicRoom(room) });
    }

    if (path === "/api/tube/nobar/chat" && request.method === "GET") {
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Room sudah tidak aktif." }, 404);
      if (!room.participants.some(person => person.id === session.id)) {
        return json({ ok: false, error: "Gabung ke room untuk membaca chat." }, 403);
      }
      return json({ ok: true, messages: (room.messages || []).slice(-40) });
    }

    if (path === "/api/tube/nobar/chat" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Pesan tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: false, error: "Room sudah tidak aktif." }, 404);
      const person = room.participants.find(item => item.id === session.id);
      if (!person) return json({ ok: false, error: "Gabung ke room untuk mengirim chat." }, 403);
      const message = String(body.message || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 280);
      if (!message) return json({ ok: false, error: "Pesan tidak boleh kosong." }, 400);
      if (now - Number(person.lastMessageAt || 0) < 900) return json({ ok: false, error: "Tunggu sebentar sebelum mengirim pesan berikutnya." }, 429);
      const entry = { id: randomId(), sender: person.name, message, sentAt: now };
      room.messages = (Array.isArray(room.messages) ? room.messages : []).concat(entry).slice(-40);
      person.lastMessageAt = now;
      person.lastSeenAt = now;
      room.updatedAt = now;
      await this.ctx.storage.put(roomPrefix + code, room);
      return json({ ok: true, message: entry }, 201);
    }

    if (path === "/api/tube/nobar/close" && request.method === "POST") {
      let body;
      try { body = await parseBody(); }
      catch (error) { return json({ ok: false, error: error.message || "Data tutup room tidak valid." }, 400); }
      const code = String(body.code || "").trim().toUpperCase();
      const room = await readRoom(code);
      if (!room) return json({ ok: true, closed: true });
      if (room.hostId !== session.id) return json({ ok: false, error: "Hanya host yang dapat menutup room." }, 403);
      await this.ctx.storage.delete(roomPrefix + code);
      return json({ ok: true, closed: true });
    }

    return json({ ok: false, error: "Endpoint Nobar tidak ditemukan." }, 404);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if(path==="/__shiro-payment-v1")return shiroMembershipPaymentInternal425(this.env,request);
    // The Worker calls this private route directly via its bound Durable
    // Object; the public dispatcher only forwards /api/membership/* and
    // /api/tube/nobar/*, never this path. Return a boolean only. No account,
    // invoice, migration, provider, or other payment data leaves the store.
    if(path==="/__aryanzz-oauth-legacy-paid"&&method==="POST"){
      const input=await request.json().catch(()=>null),userId=String(input?.userId||""),deviceHash=String(input?.deviceHash||"");
      if(!/^ARY-[A-Z0-9]{10}$/.test(userId)||!/^[a-f0-9]{64}$/.test(deviceHash))return json({ok:false},400);
      const keys=[userId,"device-"+deviceHash];
      const pairs=await Promise.all(keys.map(async key=>[
        await this.ctx.storage.get("membership:"+key),
        await this.ctx.storage.get("orders:"+key)
      ]));
      const paid=pairs.some(([membership,orders])=>{
        const tier=String(membership?.tier||"").toLowerCase();
        const held=tier&&tier!=="free"&&["active","expired","revoked"].includes(String(membership?.status||"").toLowerCase());
        const receipts=Array.isArray(orders)&&orders.some(order=>String(order?.status||"").toLowerCase()==="paid"||Number(order?.paidAt)>0);
        return Boolean(held||receipts);
      });
      return json({ok:true,paid});
    }
    if (path.startsWith("/api/tube/nobar/")) return this.watchPartyApi(request);

    if(path==="/api/membership/account/delete-self"&&method==="POST"){
      const origin=request.headers.get("origin");
      if(!origin||origin!==url.origin)return json({ok:false,error:"Asal permintaan penghapusan tidak sah."},403);
      const cookie=readCookie(request,"aryanzz_session");
      if(!/^[a-f0-9]{64}$/i.test(cookie)||!this.env.AUTH_DB?.prepare)return json({ok:false,error:"Sesi akun tidak ditemukan."},401);
      const hash=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(cookie)));
      const user=await this.env.AUTH_DB.prepare("SELECT u.id,u.role FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1")
        .bind(hash,Date.now()).first();
      if(!user||user.role==="guest"||["owner","admin","developer"].includes(String(user.role).toLowerCase()))
        return json({ok:false,error:"Hanya akun terdaftar milik sendiri yang dapat dihapus."},403);
      const id=String(user.id);
      const orders=await this.ctx.storage.get("orders:"+id)||[];
      if(orders.some(order=>["pending","created","processing"].includes(String(order.status||"").toLowerCase())))
       return json({ok:false,code:"ACTIVE_PAYMENT_PENDING",error:"Ada transaksi QRIS yang masih menunggu pembayaran/verifikasi. Batalkan atau selesaikan transaksi terlebih dahulu agar kredit dan pembukuan tidak salah."},409);
      // Keep minimal financial records for receipts/webhooks, but separate and
      // redact them from the deleted ARYANZZ identity and email/name.
      for(const order of orders){
        const stored=await this.ctx.storage.get("order:"+order.id);
        if(!stored)continue;
        const removed={...stored,userId:"deleted-account",customerName:"",customerEmail:"",
          qrUrl:null,payUrl:null,note:"Akun ARYANZZ ditutup.",accountDeletedAt:Date.now()};
        if(["pending","created","processing"].includes(String(removed.status)))removed.status="cancelled";
        await this.ctx.storage.put("order:"+order.id,removed);
      }
      await this.ctx.storage.delete("membership:"+id);
      await this.ctx.storage.delete("orders:"+id);
      await this.ctx.storage.delete("airpay-local-attempts:"+id);
      return json({ok:true,accountMembershipDeleted:true,transactionsAnonymized:orders.length});
    }

    if (path === "/api/membership/webhook") return this.webhook(request);
    if (path === "/api/membership/kaskuy/webhook") return this.kaskuyWebhook(request);
    if (path === "/api/membership/trakteer/webhook") return this.trakteerWebhook(request);

    if (path === "/api/membership/catalog" && method === "GET") {
      const trakteerSelected=this.trakteerSelected();
      const trakteerReady=this.trakteerReady();
      const plans=PLANS.map(p=>({...p,features:[...p.features],periodBenefits:Object.fromEntries(Object.entries(p.periodBenefits).map(([period,benefits])=>[period,[...benefits]]))}));
      return json({
        ok: true,
        pricingStatus: "active",
        offerVersion:MEMBERSHIP_OFFER_VERSION,
        provider: trakteerSelected ? "Trakteer" : "AirPay QRIS",
        paymentEnabled: trakteerSelected ? trakteerReady : ((!!this.apiKey() && !this.sandboxBlocked() && !await this.activeMerchantBlock()) || this.kaskuyAvailable()),
        plans,
        free: {
          id: "free",
          name: "Free",
          price: 0,
          summary: "Tetap bisa menggunakan fitur dasar ARYANZZ tanpa membayar."
        }
      });
    }

    if (path === "/api/membership/payment-config" && method === "GET") {
      const authReady = !!this.env.AUTH_DB && typeof this.env.AUTH_DB.prepare === "function" && String(this.env.AUTH_SESSION_SECRET || "").length >= 32;
      if(this.trakteerSelected()){
        const session=await this.session(request);
        const identityReady=!!session;
        const creatorUrl=this.trakteerCreatorUrl();
        const webhookReady=this.trakteerWebhookToken().length>=16;
        const ready=!!creatorUrl&&webhookReady;
        const webhookUrl=new URL("/api/membership/trakteer/webhook",url.origin).href;
        const missing=[];
        if(!creatorUrl)missing.push("TRAKTEER_CREATOR_URL · URL profil kreator Trakteer (slug)");
        if(!webhookReady)missing.push("TRAKTEER_WEBHOOK_TOKEN · secret webhook");
        if(!identityReady)missing.push("ID perangkat ARYANZZ belum tersedia");
        return json({
          ok:true,enabled:identityReady&&ready,checkoutEnabled:identityReady&&ready,
          identityReady,authReady,identityMode:session?.deviceBound?"device":"account",
          provider:"Trakteer",mode:ready?"live":"not-configured",creatorUrl,webhookUrl,
          webhookReady,statusVerification:"trakteer-webhook",
          methods:[],methodsDynamic:true,
          missing,
          message:!identityReady
            ?"ID perangkat ARYANZZ belum tersedia. Muat ulang halaman."
            :ready
              ?"Trakteer siap. Pembayaran dicocokkan menggunakan kode pesanan dan diverifikasi melalui webhook. Durasi akses mengikuti paket dan periode yang dipilih."
              :"Trakteer belum siap. Pengelola harus melengkapi tautan kreator dan secret webhook di Cloudflare."
        });
      }
      const apiKeyReady = !!this.apiKey();
      const kaskuyFallbackReady=this.kaskuyAvailable();
      const session = await this.session(request);
      const identityReady = !!session;
      const sandboxBlocked = this.sandboxBlocked();
      const merchantBlocked = !!await this.activeMerchantBlock();
      const throttle = await this.airPayCooldown();
      const localThrottle = await this.localCheckoutRateStatus(session?.id);
      const providerRateLimited = throttle.retryAfterSeconds > 0;
      const rateLimited = (providerRateLimited && !kaskuyFallbackReady) || localThrottle.retryAfterSeconds > 0;
      const primaryReady=apiKeyReady && !sandboxBlocked && !merchantBlocked;
      const ready = identityReady && (primaryReady || kaskuyFallbackReady);
      const missing = [];
      const optionalMissing = [];
      if (!apiKeyReady && !kaskuyFallbackReady) missing.push("AIRPAY_API_KEY atau KASKUY_QRIS_API_KEY + KASKUY_QRIS_WEBHOOK_SECRET di Cloudflare Worker");
      if (sandboxBlocked && !kaskuyFallbackReady) missing.push("API Key sandbox tidak diizinkan di website produksi");
      if (merchantBlocked && !kaskuyFallbackReady) missing.push("Akun merchant AirPay menolak permintaan (HTTP 403)");
      if (!identityReady) missing.push("ID perangkat ARYANZZ belum tersedia; muat ulang halaman");
      if (!authReady) optionalMissing.push("AUTH_DB + AUTH_SESSION_SECRET · sinkronisasi Membership lintas perangkat");
      return json({
        ok: true,
        enabled: ready,
        checkoutEnabled: ready,
        apiKeyReady,
        kaskuyFallbackReady,
        fallbackProvider:kaskuyFallbackReady?"Kaskuy QRIS":null,
        keyInstalledNotValidated: apiKeyReady,
        gatewayAuthorization: merchantBlocked ? "merchant-blocked" : "not-verified",
        merchantBlocked,
        rateLimited,
        rateLimitSource: providerRateLimited && !kaskuyFallbackReady ? "airpay" : localThrottle.retryAfterSeconds > 0 ? "aryanzz" : null,
        retryAfterSeconds: providerRateLimited && !kaskuyFallbackReady ? throttle.retryAfterSeconds : localThrottle.retryAfterSeconds,
        rateLimitUntil: providerRateLimited && !kaskuyFallbackReady ? throttle.until : localThrottle.until,
        rateLimitAttempts: providerRateLimited && !kaskuyFallbackReady ? throttle.consecutive : localThrottle.attempts,
        rateLimitOrigin: providerRateLimited && !kaskuyFallbackReady ? throttle.origin : localThrottle.retryAfterSeconds > 0 ? "local" : null,
        sandboxBlocked,
        authReady,
        identityReady,
        identityMode: session?.deviceBound ? "device" : identityReady ? "account" : "unavailable",
        provider:primaryReady?"AirPay QRIS":kaskuyFallbackReady?"Kaskuy QRIS":"Unavailable",
        mode: this.apiKey().startsWith("ak_test_") ? (sandboxBlocked ? "sandbox-blocked" : "sandbox") : apiKeyReady ? "live" : "not-configured",
        statusVerification: "webhook-and-server-side-polling",
        webhookAvailable: true,
        webhookUrl: new URL("/api/membership/webhook", url.origin).href,
        kaskuyWebhookUrl: new URL("/api/membership/kaskuy/webhook",url.origin).href,
        missing,
        optionalMissing,
        message: ready && !primaryReady && kaskuyFallbackReady
          ? "AirPay tidak tersedia; QRIS cadangan Kaskuy siap digunakan dengan verifikasi status pembayaran."
          : ready
          ? authReady
            ? "Kunci AirPay terpasang, tetapi status merchant belum diverifikasi oleh gateway. Jika invoice sukses, status pembayaran akan diverifikasi server dan tersimpan pada akun."
            : "Kunci AirPay terpasang, tetapi izin merchant belum diverifikasi. Jika invoice sukses, Membership terikat ke perangkat ini; D1 diperlukan untuk sinkronisasi lintas perangkat."
          : merchantBlocked
            ? "Checkout sementara ditutup karena AirPay mengembalikan HTTP 403. Pengelola perlu memulihkan akun merchant melalui dukungan AirPay."
            : sandboxBlocked
              ? "Checkout produksi dinonaktifkan: API Key sandbox hanya untuk lingkungan uji yang terisolasi."
              : "Checkout menunggu konfigurasi AirPay dan ID perangkat ARYANZZ."
      });
    }

    if (path === "/api/membership/payment-methods" && method === "GET") {
      if(this.trakteerSelected()){
        const methods=[];
        try{methods.push(...await this.trakteerPaymentMethods());}
        catch(error){console.warn("[ARYANZZ_TRAKTEER] method_discovery_failed",error?.name||"unknown");}
        if(!methods.some(item=>item.id==="qris")&&await this.qrisGatewayReady()){
          methods.unshift({id:"qris",name:"QRIS",rail:"qris-gateway",
            description:"Pindai dengan DANA, GoPay, OVO, ShopeePay, LinkAja, atau m-banking."});
        }
        return methods.length?json({ok:true,provider:"Trakteer",methods})
          :json({ok:false,error:"Belum ada metode pembayaran yang tersedia. Coba lagi sebentar."},502);
      }
      return json({
        ok: true,
        provider: this.kaskuyAvailable()?"AirPay + Kaskuy cadangan":"AirPay QRIS",
        methods: [{
          id: "qris",
          name: "QRIS",
          description: "Satu QR untuk aplikasi yang mendukung QRIS, termasuk DANA, GoPay, LinkAja, OVO, ShopeePay, dan mobile banking.",
          supportedApps: ["DANA", "GoPay", "LinkAja", "OVO", "ShopeePay", "Mobile Banking"]
        }]
      });
    }

    if (path === "/api/membership/payment-quote" && method === "POST") return this.trakteerPaymentQuoteRequest(request);

    if (path === "/api/membership/me" && method === "GET") {
      const session = await this.session(request);
      if (!session) return json({ ok: false, error: "ID ARYANZZ belum siap. Muat ulang halaman dan tunggu sinkronisasi identitas selesai." }, 401);
      const membership = await this.membershipFor(session.id);
      const orders = await this.ctx.storage.get("orders:" + session.id) || [];
      // Reconcile previously verified invoices after D1 was temporarily unavailable.
      for(const paid of orders.filter(item=>item.status==="paid").slice(0,50)){
        try{await this.ensureAiCreditsForPaid(paid);}catch(error){console.warn("[ARYANZZ_AI_CREDITS] paid_invoice_reconcile_failed",error?.name||"unknown");}
      }
      return json({
        ok: true,
        user: { id: session.id },
        membership,
        orders: orders.filter(order => !order.hiddenFromHistory).slice(0, 20).map(publicOrder)
      });
    }

    if (path === "/api/membership/trakteer/orders" && method === "POST") {
      if(!this.trakteerSelected())return json({ok:false,code:"TRAKTEER_NOT_CONFIGURED",error:"Checkout Trakteer belum aktif."},503);
      return this.withCheckoutLock(request,session=>this.createTrakteerOrder(request,session));
    }

    if (path === "/api/membership/qris/orders" && method === "POST") {
      return this.withCheckoutLock(request,session=>this.createOrder(request,session,true));
    }

    if (path === "/api/membership/orders" && method === "POST") {
      return this.withCheckoutLock(request,session=>this.trakteerSelected()
        ?this.createTrakteerOrder(request,session):this.createOrder(request,session));
    }

    if (path === "/api/membership/orders/clear-failed" && method === "POST") {
      return this.clearFailedOrders(request);
    }

    if (path === "/api/membership/orders/status" && method === "GET") {
      return this.orderStatus(request);
    }

    if (path === "/api/membership/admin/orders" && method === "GET") {
      return json({
        ok: false,
        error: "Riwayat seluruh pelanggan hanya tersedia melalui panel admin yang terautentikasi."
      }, 403);
    }

    return json({ ok: false, error: "Endpoint Membership tidak ditemukan." }, 404);
  }

  async clearFailedOrders(request) {
    const session = await this.session(request);
    if (!session) return json({ ok: false, error: "Sesi akun tidak ditemukan." }, 401);
    const orders = await this.ctx.storage.get("orders:" + session.id) || [];
    const terminal = new Set(["expired", "failed", "rejected", "cancelled"]);
    let hidden = 0;
    const next = orders.map(order => {
      if (!terminal.has(String(order.status || "").toLowerCase()) || order.hiddenFromHistory) return order;
      hidden++;
      return { ...order, hiddenFromHistory: true, hiddenAt: Date.now() };
    });
    await this.ctx.storage.put("orders:" + session.id, next);
    // Keep immutable payment/transaction records available for reconciliation,
    // receipts, audit and webhooks; this removes only failed history from view.
    for (const order of next.filter(item => item.hiddenFromHistory)) {
      const stored = await this.ctx.storage.get("order:" + order.id);
      if (stored && terminal.has(String(stored.status || "").toLowerCase()) && !stored.hiddenFromHistory) {
        await this.ctx.storage.put("order:" + order.id, { ...stored, hiddenFromHistory: true, hiddenAt: Date.now() });
      }
    }
    return json({ ok: true, hidden, message: hidden ? "Riwayat gagal disembunyikan." : "Tidak ada transaksi gagal yang dapat disembunyikan." });
  }

  async membershipFor(sessionId) {
    let membership = await this.ctx.storage.get("membership:" + sessionId) || {
      tier: "free",
      planName: "Free",
      status: "free",
      startedAt: null,
      expiresAt: null
    };

    if (membership.status === "active" && membership.expiresAt && Number(membership.expiresAt) <= Date.now()) {
      membership = { ...membership, status: "expired", expiredAt: Date.now() };
      await this.ctx.storage.put("membership:" + sessionId, membership);
    }

    if (membership.status !== "active") {
      return {
        ...membership,
        tier: "free",
        planName: "Free"
      };
    }

    return membership;
  }

  trakteerCreatorUrl() {
    try {
      const url=new URL(String(this.env.TRAKTEER_CREATOR_URL||"").trim());
      const host=url.hostname.toLowerCase();
      if(url.protocol!=="https:"||!(host==="trakteer.id"||host.endsWith(".trakteer.id")))return "";
      const segments=url.pathname.split("/").filter(Boolean);
      if(segments.length===1)url.pathname="/"+segments[0]+"/tip";
      else if(segments.length===2&&segments[1].toLowerCase()==="tip")url.pathname="/"+segments[0]+"/tip";
      else return "";
      url.search="";url.hash="";
      return url.href.replace(/\/+$/,"");
    } catch { return ""; }
  }

  trakteerWebhookToken() {
    return String(this.env.TRAKTEER_WEBHOOK_TOKEN||"").trim();
  }

  trakteerSelected() {
    const mode=String(this.env.MEMBERSHIP_PAYMENT_PROVIDER||"").trim().toLowerCase();
    if(mode==="trakteer-when-ready")return this.trakteerReady();
    return mode==="trakteer" || !!String(this.env.TRAKTEER_CREATOR_URL||"").trim() ||
      !!String(this.env.TRAKTEER_WEBHOOK_TOKEN||"").trim();
  }

  trakteerReady() {
    return !!this.trakteerCreatorUrl() && this.trakteerWebhookToken().length>=16;
  }

  trakteerPaymentClient() {
    return this.env.TRAKTEER_PAYMENT_API || TrakteerPayment;
  }

  trakteerUserClient() {
    return this.env.TRAKTEER_USER_API || TrakteerUser;
  }

  trakteerPaymentFeeBySupporter() {
    const value=String(this.env.TRAKTEER_PAYMENT_FEE_BY_SUPPORTER??"true").trim().toLowerCase();
    return !["false","0","no","off"].includes(value);
  }

  trakteerCreatorSlug() {
    try {
      return new URL(this.trakteerCreatorUrl()).pathname.split("/").filter(Boolean)[0]||"";
    } catch { return ""; }
  }

  async trakteerCreatorId() {
    const configured=String(this.env.TRAKTEER_CREATOR_ID||"").trim();
    if(configured)return configured;
    const slug=this.trakteerCreatorSlug();
    if(!slug)throw new Error("Slug kreator Trakteer tidak tersedia.");
    const id=await this.trakteerUserClient().getUserId(slug);
    if(!id)throw new Error("ID kreator Trakteer tidak ditemukan.");
    return String(id);
  }

  safeTrakteerPaymentUrl(value) {
    try {
      const url=new URL(String(value||""));
      const host=url.hostname.toLowerCase();
      const gatewayDomains=["midtrans.com","xendit.co","xendit.com","gopay.co.id","dana.id","ovo.id","ipay88.com"];
      const allowed=host==="trakteer.id"||host.endsWith(".trakteer.id")||
        gatewayDomains.some(domain=>host===domain||host.endsWith("."+domain));
      return url.protocol==="https:"&&!url.username&&!url.password&&allowed?url.href:"";
    } catch { return ""; }
  }

  async trakteerRawPaymentMethods() {
    const cacheKey="trakteer-payment-methods-v1";
    const cached=await this.ctx.storage.get(cacheKey);
    if(cached&&Number(cached.expiresAt)>Date.now()&&cached.methods&&typeof cached.methods==="object")return cached.methods;
    const raw=await this.trakteerPaymentClient().getPaymentMethods();
    if(!raw||typeof raw!=="object")throw new Error("Daftar metode pembayaran Trakteer tidak valid.");
    const methods={};
    for(const id of ["dana","gopay","ovo","qris"]){
      const item=raw[id];
      if(!item||typeof item!=="object")continue;
      methods[id]={
        method:String(item.method||id),
        label:String(item.label||({dana:"DANA",gopay:"GoPay",ovo:"OVO",qris:"QRIS"}[id])),
        description:String(item.description||""),
        status:String(item.status||"disabled").toLowerCase(),
        min_price:item.min_price!=null&&Number.isFinite(Number(item.min_price))?Number(item.min_price):null,
        max_price:item.max_price!=null&&Number.isFinite(Number(item.max_price))?Number(item.max_price):null,
        ppn:item.ppn!=null&&Number.isFinite(Number(item.ppn))?Number(item.ppn):null,
        login_required:item.login_required===true,
        gateway:item.gateway==null?null:String(item.gateway),
        message:String(item.message||"")
      };
    }
    await this.ctx.storage.put(cacheKey,{expiresAt:Date.now()+5*60*1000,methods});
    return methods;
  }

  async trakteerPaymentMethods() {
    const raw=await this.trakteerRawPaymentMethods();
    return ["dana","gopay","ovo","qris"].map(id=>{
      const item=raw[id];
      if(!item||item.status!=="available")return null;
      return {
        id,name:item.label,description:item.description,status:item.status,
        minAmount:item.min_price,maxAmount:item.max_price,
        ppnRate:item.ppn,loginRequired:item.login_required,gateway:item.gateway,
        message:item.message
      };
    }).filter(Boolean);
  }

  async trakteerCheckoutQuantity(creatorId, amount) {
    const summary=await this.trakteerUserClient().getUserDetails(creatorId);
    const unitPrice=Number(summary?.active_unit?.data?.price);
    if(!Number.isSafeInteger(unitPrice)||unitPrice<1)
      throw new Error("Nominal metode ini belum bisa diverifikasi. Pilih QRIS.");
    if(!Number.isSafeInteger(amount)||amount<unitPrice||amount%unitPrice!==0)
      throw Object.assign(new Error("Nominal paket ini tidak tersedia untuk metode tersebut. Pilih QRIS."),{code:"WALLET_AMOUNT_UNAVAILABLE"});
    return amount/unitPrice;
  }

  async trakteerPaymentQuote(methodId, amount) {
    const methods=await this.trakteerRawPaymentMethods();
    const method=methods[methodId];
    if(!method||method.status!=="available")throw new Error("Metode "+methodId+" sedang tidak tersedia di Trakteer.");
    if(method.min_price!=null&&amount<method.min_price)throw new Error("Nominal paket berada di bawah batas minimum metode pembayaran ini.");
    if(method.max_price!=null&&amount>method.max_price)throw new Error("Nominal paket melebihi batas maksimum metode pembayaran ini.");
    const feeBySupporter=this.trakteerPaymentFeeBySupporter();
    const quoteCacheKey="trakteer-quote:"+methodId+":"+amount+":"+(feeBySupporter?"supporter":"creator");
    const cachedQuote=await this.ctx.storage.get(quoteCacheKey);
    if(cachedQuote&&Number(cachedQuote.expiresAt)>Date.now()&&cachedQuote.quote)return cachedQuote.quote;
    const raw=await this.trakteerPaymentClient().getTotalAmount(methodId,amount,feeBySupporter);
    const totalAmount=Number(raw?.total_price);
    if(!Number.isSafeInteger(totalAmount)||totalAmount<amount||totalAmount>20000000||raw?.price!=null&&Number(raw.price)!==amount)
      throw new Error("Rincian total pembayaran dari Trakteer tidak valid.");
    const moneyOrNull=value=>value!==undefined&&value!==null&&value!==""&&Number.isFinite(Number(value))
      ?Math.max(0,Math.round(Number(value))):null;
    const findTaxAmount=(value,depth=0)=>{
      if(!value||typeof value!=="object"||depth>4)return null;
      for(const [key,item] of Object.entries(value)){
        if(/(?:ppn|tax|vat).*(?:amount|nominal|value)|(?:amount|nominal|value).*(?:ppn|tax|vat)/i.test(key)){
          const amountValue=moneyOrNull(item);if(amountValue!==null)return amountValue;
        }
      }
      for(const item of Object.values(value)){
        if(item&&typeof item==="object"){const found=findTaxAmount(item,depth+1);if(found!==null)return found;}
      }
      return null;
    };
    const taxCandidates=[raw?.ppn_amount,raw?.tax_amount,raw?.vat_amount,
      raw?.transfer_fee_info,raw?.platform_fee_info];
    const directTax=taxCandidates.slice(0,3).find(value=>moneyOrNull(value)!==null);
    const ppnAmount=moneyOrNull(directTax)??findTaxAmount(taxCandidates[3])??findTaxAmount(taxCandidates[4]);
    const rawPpnRate=method.ppn;
    const ppnRate=rawPpnRate!=null&&Number.isFinite(Number(rawPpnRate))
      ?(Number(rawPpnRate)>0&&Number(rawPpnRate)<=1?Number(rawPpnRate)*100:Number(rawPpnRate)):null;
    const quote={
      method:methodId,methodName:method.label,baseAmount:amount,
      paymentFee:moneyOrNull(raw?.payment_fee),
      transferFee:moneyOrNull(raw?.transfer_fee),
      platformFee:moneyOrNull(raw?.supporter_platform_fee),
      extraPlatformFee:moneyOrNull(raw?.extra_platform_fee),
      ppnRate:ppnRate,
      ppnAmount:ppnAmount,
      totalAmount,feeAmount:totalAmount-amount,
      feePaidBySupporter:raw?.is_payment_fee_by_supporter===true
    };
    await this.ctx.storage.put(quoteCacheKey,{expiresAt:Date.now()+30*1000,quote});
    return quote;
  }

  async qrisGatewayReady() {
    if(this.kaskuyAvailable())return true;
    if(this.paymentConfigError()||await this.activeMerchantBlock())return false;
    return (await this.airPayCooldown()).retryAfterSeconds<=0;
  }

  async withCheckoutLock(request,create) {
    const session=await this.session(request);
    if(!session)return json({ok:false,error:"ID ARYANZZ belum tersinkron pada perangkat ini."},401);
    if(this.creatingCheckouts.has(session.id)){
      return json({ok:false,code:"CHECKOUT_IN_PROGRESS",error:"Pembayaran sebelumnya masih disiapkan. Tunggu sebentar."},409);
    }
    this.creatingCheckouts.add(session.id);
    try{return await create(session);}
    finally{this.creatingCheckouts.delete(session.id);}
  }

  async trakteerPaymentQuoteRequest(request) {
    if(!this.trakteerSelected())return json({ok:false,error:"Metode pembayaran Trakteer tidak aktif."},409);
    if(!this.trakteerReady())return json({ok:false,code:"TRAKTEER_NOT_CONFIGURED",error:"Konfigurasi Trakteer belum lengkap."},503);
    const session=await this.session(request);
    if(!session)return json({ok:false,error:"ID ARYANZZ belum tersinkron pada perangkat ini."},401);
    let body;
    try{body=await request.json();}catch{return json({ok:false,error:"Data perhitungan pembayaran tidak valid."},400);}
    const plan=PLANS.find(item=>item.id===String(body?.planId||""));
    const period=String(body?.billingPeriod||"monthly").toLowerCase();
    const methodId=String(body?.paymentMethod||"").toLowerCase();
    if(!plan||!["weekly","monthly","yearly"].includes(period)||!["dana","gopay","ovo","qris"].includes(methodId))
      return json({ok:false,error:"Paket, periode, atau metode pembayaran tidak valid."},400);
    const amount=Number(period==="weekly"?plan.weeklyPrice:period==="yearly"?plan.yearlyPrice:plan.monthlyPrice);
    try{
      const quote=await this.trakteerPaymentQuote(methodId,amount);
      await this.trakteerCheckoutQuantity(await this.trakteerCreatorId(),amount);
      return json({ok:true,provider:"Trakteer",quote});
    }catch(error){
      console.warn("[ARYANZZ_TRAKTEER] quote_failed",error?.name||"unknown");
      return json({ok:false,code:error?.code==="WALLET_AMOUNT_UNAVAILABLE"?error.code:undefined,error:error?.message||"Rincian pembayaran belum dapat dimuat."},error?.code==="WALLET_AMOUNT_UNAVAILABLE"?422:502);
    }
  }

  async createTrakteerOrder(request,verifiedSession) {
    const creatorUrl=this.trakteerCreatorUrl();
    if(!creatorUrl||this.trakteerWebhookToken().length<16)
      return json({ok:false,code:"TRAKTEER_NOT_CONFIGURED",error:"Trakteer belum siap. Pengelola perlu memasang URL profil kreator dan secret TRAKTEER_WEBHOOK_TOKEN di Cloudflare Worker."},503);
    const session=verifiedSession||await this.session(request);
    if(!session)return json({ok:false,error:"ID ARYANZZ belum tersinkron pada perangkat ini."},401);
    let body;
    try{body=await request.json();}catch{return json({ok:false,error:"Data checkout tidak valid."},400);}
    if(body?.offerVersion!==MEMBERSHIP_OFFER_VERSION)return json({ok:false,code:"MEMBERSHIP_OFFER_UPDATED",error:"Manfaat paket telah berubah. Muat ulang halaman dan pilih paket terbaru sebelum membayar."},409);
    const plan=PLANS.find(item=>item.id===String(body?.planId||""));
    const billingPeriod=String(body?.billingPeriod||"monthly").toLowerCase();
    const paymentMethod=String(body?.paymentMethod||"qris").toLowerCase();
    if(!plan||!["weekly","monthly","yearly"].includes(billingPeriod)||!["dana","gopay","ovo","qris"].includes(paymentMethod))
      return json({ok:false,error:"Pilih paket, periode, dan metode pembayaran Trakteer yang tersedia."},400);
    const amount=Number(billingPeriod==="weekly"?plan.weeklyPrice:billingPeriod==="yearly"?plan.yearlyPrice:plan.monthlyPrice);
    const durationDays=Number(billingPeriod==="weekly"?plan.weeklyDurationDays:billingPeriod==="yearly"?plan.yearlyDurationDays:plan.durationDays);
    if(!Number.isSafeInteger(amount)||amount<1000||amount>10000000||!Number.isSafeInteger(durationDays)||durationDays<1||durationDays>366)
      return json({ok:false,error:"Nominal paket tidak valid."},400);
    const customerName=String(body?.customerName||"").trim().slice(0,100);
    const customerEmail=String(body?.customerEmail||"").trim().slice(0,254);
    const ovoPhone=String(body?.ovoPhone||"").replace(/[\s-]/g,"");
    if(paymentMethod==="ovo"&&!/^08\d{8,12}$/.test(ovoPhone))
      return json({ok:false,code:"TRAKTEER_OVO_PHONE_REQUIRED",error:"Masukkan nomor HP OVO aktif dengan format 08xxxxxxxxxx."},400);
    const currentMembership=await this.membershipFor(session.id);
    if(currentMembership.status==="active"&&(TIER_RANK[plan.id]||0)<(TIER_RANK[currentMembership.tier]||0))
      return json({ok:false,code:"LOWER_TIER_WHILE_ACTIVE",error:"Membership yang lebih rendah hanya tersedia setelah masa aktif saat ini berakhir."},409);

    const priorOrders=await this.ctx.storage.get("orders:"+session.id)||[];
    for(const candidate of priorOrders.filter(item=>item.status==="pending"||item.status==="creating")){
      if(candidate.paymentProvider==="trakteer"){
        if(candidate.status==="creating"){
          if(Date.now()-Number(candidate.createdAt||0)>2*60*1000){
            candidate.status="failed";candidate.note="Pembuatan checkout Trakteer tidak selesai dalam batas waktu aman.";
            await this.ctx.storage.put("order:"+candidate.id,candidate);await this.saveOrderList(session.id,candidate);continue;
          }
          return json({ok:false,code:"TRAKTEER_ORDER_CREATING",error:"Checkout sebelumnya masih sedang dibuat. Tunggu beberapa detik dan buka kembali halaman membership agar tidak membuat pembayaran ganda."},409);
        }
        if(Date.now()>=Number(candidate.checkoutExpiresAt||0)){
          candidate.status="expired";candidate.note="Checkout Trakteer kedaluwarsa.";
          await this.ctx.storage.put("order:"+candidate.id,candidate);
          await this.saveOrderList(session.id,candidate);
          continue;
        }
        return json({ok:false,code:"PENDING_ORDER_EXISTS",error:"Masih ada pembayaran Trakteer yang belum selesai. Buka kembali transaksi yang sama agar tidak terjadi pembayaran ganda.",order:publicOrder(candidate),payment:{
          provider:"Trakteer",method:candidate.paymentMethod,methodName:candidate.paymentBreakdown?.methodName,
          payUrl:candidate.payUrl,supportReference:candidate.supportReference,totalAmount:candidate.totalAmount||candidate.amount,
          feeAmount:candidate.feeAmount,breakdown:candidate.paymentBreakdown
        }},409);
      }
      if(candidate.transactionId){
        try{await this.checkOrderStatus(candidate);}catch(error){console.warn("[ARYANZZ_MEMBERSHIP] prior_gateway_reconcile_failed",error?.name||"unknown");}
      }else if(Date.now()-Number(candidate.createdAt||0)>2*60*1000){
        candidate.status="rejected";candidate.note="Invoice lama tidak selesai dibuat.";
        await this.ctx.storage.put("order:"+candidate.id,candidate);await this.saveOrderList(session.id,candidate);continue;
      }
      const latest=await this.ctx.storage.get("order:"+candidate.id)||candidate;
      if(latest.status==="pending"&&!replacementAllowed(latest))
        return json({ok:false,code:"PENDING_ORDER_EXISTS",error:"Masih ada invoice pembayaran sebelumnya yang belum berstatus final. Selesaikan atau periksa invoice tersebut terlebih dahulu.",order:publicOrder(latest),payment:{provider:latest.paymentProvider==="kaskuy"?"Kaskuy QRIS":"AirPay QRIS",payUrl:latest.payUrl,qrUrl:latest.qrUrl,totalAmount:latest.totalAmount||latest.amount,feeAmount:latest.feeAmount||0}},409);
    }

    let quote;
    try{quote=await this.trakteerPaymentQuote(paymentMethod,amount);}
    catch(error){return json({ok:false,code:"TRAKTEER_QUOTE_FAILED",error:error?.message||"Rincian biaya Trakteer belum tersedia."},502);}
    const localThrottle=await this.localCheckoutRateStatus(session.id);
    if(localThrottle.retryAfterSeconds>0)return json({ok:false,code:"ARYANZZ_CHECKOUT_COOLDOWN",error:"Batas percobaan checkout ARYANZZ tercapai. Coba kembali setelah jeda keamanan.",retryAfterSeconds:localThrottle.retryAfterSeconds,rateLimitUntil:localThrottle.until,rateLimitSource:"aryanzz"},429,{"retry-after":String(localThrottle.retryAfterSeconds)});
    await this.recordLocalCheckoutAttempt(session.id);

    const now=Date.now();
    const id="ARYM-"+now.toString(36).toUpperCase()+"-"+randomId().slice(0,8);
    const supportReference="ARYANZZ-"+randomId().replace(/[^a-z0-9]/gi,"").slice(0,16).toUpperCase();
    let creatorId;
    try{creatorId=await this.trakteerCreatorId();}
    catch(error){return json({ok:false,code:"TRAKTEER_CREATOR_NOT_FOUND",error:"Akun kreator Trakteer belum dapat ditemukan. Periksa slug halaman kreator."},502);}
    let quantity;
    try{quantity=await this.trakteerCheckoutQuantity(creatorId,amount);}
    catch(error){
      const unavailable=error?.code==="WALLET_AMOUNT_UNAVAILABLE";
      return json({ok:false,code:unavailable?error.code:"WALLET_UNIT_UNVERIFIED",error:unavailable?error.message:"Nominal metode ini belum bisa diverifikasi. Pilih QRIS."},unavailable?422:502);
    }
    const order={
      id,offerVersion:MEMBERSHIP_OFFER_VERSION,userId:session.id,planId:plan.id,planName:plan.name+" · "+durationDays+" Hari",
      billingPeriod,durationDays,paymentMethod,
      amount,totalAmount:quote.totalAmount,feeAmount:quote.feeAmount,paymentBreakdown:quote,
      status:"creating",paymentProvider:"trakteer",
      customerName,customerEmail,createdAt:now,checkoutExpiresAt:now+24*60*60*1000,
      transactionId:null,providerTransactionId:null,qrUrl:null,payUrl:null,
      expiryAt:null,supportReference,
      note:"Menyiapkan checkout "+quote.methodName+" melalui Trakteer."
    };
    await this.ctx.storage.put("order:"+id,order);
    await this.ctx.storage.put("trakteer-reference:"+supportReference,id);
    await this.saveOrderList(session.id,order);
    try{
      const config={
        display_name:customerName||"ARYANZZ Member",
        is_private:true,
        is_anonym:false,
        is_showing_email:false,
        support_message:"Membership ARYANZZ "+supportReference,
        ...(customerEmail?{guest_email:customerEmail}:{}),
        ...(paymentMethod==="ovo"?{ovo_phone:ovoPhone}:{})
      };
      const created=await this.trakteerPaymentClient().createPayment(creatorId,paymentMethod,quantity,config);
      const payUrl=this.safeTrakteerPaymentUrl(created?.url?.href||created?.url);
      if(!payUrl)throw new Error("Trakteer tidak mengembalikan tautan checkout HTTPS yang dikenal.");
      const latest=await this.ctx.storage.get("order:"+id)||order;
      order.payUrl=payUrl;
      order.qrString=typeof created?.qrString==="string"?created.qrString:"";
      if(latest.status==="paid"){
        order.status="paid";order.paidAt=latest.paidAt;order.transactionId=latest.transactionId;
        order.providerTransactionId=latest.providerTransactionId;order.accessStartsAt=latest.accessStartsAt;
        order.accessEndsAt=latest.accessEndsAt;order.note=latest.note;
      }else{
        order.status="pending";
        order.note="Menunggu pembayaran "+quote.methodName+". Status membership aktif setelah webhook Trakteer memverifikasi transaksi.";
      }
      await this.ctx.storage.put("order:"+id,order);
      await this.saveOrderList(session.id,order);
      if(order.status!=="paid")await this.scheduleStatusCheck(order);
      return json({
        ok:true,order:publicOrder(order),
        payment:{
          provider:"Trakteer",method:paymentMethod,methodName:quote.methodName,
          payUrl,qrString:order.qrString||null,supportReference,
          baseAmount:amount,totalAmount:quote.totalAmount,feeAmount:quote.feeAmount,
          breakdown:quote,expiryAt:new Date(order.checkoutExpiresAt).toISOString()
        },
        message:order.status==="paid"?"Transaksi berhasil diverifikasi. Membership sudah aktif.":"Checkout "+quote.methodName+" berhasil dibuat. Selesaikan pembayaran; ARYANZZ akan memeriksa status setiap 5 detik dan mengaktifkan membership setelah webhook terverifikasi."
      },201);
    }catch(error){
      const latest=await this.ctx.storage.get("order:"+id);
      if(latest?.status==="paid")return json({ok:true,order:publicOrder(latest),message:"Transaksi berhasil diverifikasi. Membership sudah aktif."},201);
      order.status="failed";
      order.note="Checkout Trakteer tidak berhasil dibuat. Tidak ada tautan pembayaran yang dikonfirmasi.";
      await this.ctx.storage.put("order:"+id,order);
      await this.saveOrderList(session.id,order);
      console.warn("[ARYANZZ_TRAKTEER] create_payment_failed",error?.name||"unknown");
      return json({ok:false,code:"TRAKTEER_CREATE_FAILED",error:error?.message||"Trakteer gagal membuat checkout. Coba lagi nanti."},502);
    }
  }

  async trakteerWebhook(request) {
    if(request.method!=="POST")return json({ok:false,error:"Method tidak diizinkan."},405);
    const expected=this.trakteerWebhookToken();
    const supplied=String(request.headers.get("X-Webhook-Token")||"");
    if(!expected||!constantTimeEqual(supplied,expected))return json({ok:false,error:"Token webhook Trakteer tidak valid."},401);
    const raw=await request.text();
    if(raw.length>64000)return json({ok:false,error:"Webhook terlalu besar."},413);
    let event;
    try{event=JSON.parse(raw);if(!event||typeof event!=="object"||Array.isArray(event))throw new Error("invalid");}
    catch{return json({ok:false,error:"Payload webhook Trakteer tidak valid."},400);}
    const type=String(event.type||"").trim().toLowerCase();
    const transactionId=String(event.transaction_id||"").trim().slice(0,160);
    if(type!=="tip"||!transactionId)return json({ok:true,ignored:true});
    if(/^test-/i.test(transactionId))return json({ok:true,test:true});
    const eventKey="trakteer-event:"+transactionId;
    if(await this.ctx.storage.get(eventKey))return json({ok:true,duplicate:true});
    const supporterMessage=String(event.supporter_message||"").slice(0,1000);
    const referenceMatch=supporterMessage.match(/ARYANZZ-[A-Z0-9]{16}/i);
    const supportReference=referenceMatch?referenceMatch[0].toUpperCase():"";
    const orderId=supportReference?await this.ctx.storage.get("trakteer-reference:"+supportReference):null;
    const order=orderId?await this.ctx.storage.get("order:"+orderId):null;
    const amount=Number(event.price);
    const createdAt=Date.parse(String(event.created_at||""));
    if(!order){
      await this.ctx.storage.put(eventKey,{receivedAt:Date.now(),ignored:true,reason:"no_matching_order"});
      return json({ok:true,ignored:true});
    }
    const withinWindow=Number.isFinite(createdAt)&&createdAt>=Number(order.createdAt||0)-60000&&
      createdAt<=Date.now()+5*60*1000&&createdAt<=Number(order.checkoutExpiresAt||0)+5*60*1000;
    if(!order||order.paymentProvider!=="trakteer"||!["creating","pending","expired"].includes(order.status)||
      !withinWindow||!Number.isSafeInteger(amount)||amount!==Number(order.amount)){
      await this.ctx.storage.put(eventKey,{receivedAt:Date.now(),ignored:true,reason:!withinWindow?"outside_order_window":"amount_mismatch",orderId:order.id});
      return json({ok:true,ignored:true});
    }
    if(order.transactionId&&order.transactionId!==transactionId){
      await this.ctx.storage.put(eventKey,{receivedAt:Date.now(),ignored:true,reason:"transaction_already_bound",orderId:order.id});
      return json({ok:true,ignored:true});
    }
    order.transactionId=transactionId;
    order.providerTransactionId=transactionId;
    order.paymentProvider="trakteer";
    await this.activateMembership(order,{transaction_id:transactionId,provider:"trakteer"});
    await this.ctx.storage.put(eventKey,{receivedAt:Date.now(),orderId:order.id,status:"paid"});
    return json({ok:true,status:"paid",orderId:order.id});
  }

  async createOrder(request, verifiedSession, qrisOnly=false) {
    const configError = this.paymentConfigError();
    if (configError && !this.kaskuyAvailable()) {
      return json({
        ok: false,
        code: this.sandboxBlocked() ? "AIRPAY_SANDBOX_PRODUCTION_BLOCKED" : "AIRPAY_KEY_NOT_CONFIGURED",
        error: configError
      }, 503);
    }

    const session = verifiedSession || await this.session(request);
    if (!session) {
      return json({ ok: false, error: "ID ARYANZZ belum tersinkron. Muat ulang halaman dan tunggu identitas perangkat siap." }, 401);
    }
    const merchantBlockedPreflight=!!await this.activeMerchantBlock();
    if (merchantBlockedPreflight && !this.kaskuyAvailable()) {
      return json({
        ok: false,
        code: "AIRPAY_MERCHANT_BLOCKED",
        error: "Checkout sementara ditutup: AirPay menolak akun merchant (403). Hubungi dukungan resmi AirPay; jangan membuat invoice berulang kali."
      }, 503);
    }

    const throttle = await this.airPayCooldown();
    if (throttle.retryAfterSeconds > 0 && !this.kaskuyAvailable()) {
      return json({ ok: false, code: "AIRPAY_RATE_LIMITED",
        error: "AirPay masih membatasi pembuatan QRIS. ARYANZZ tidak mengirim permintaan ulang selama jeda.",
        retryAfterSeconds: throttle.retryAfterSeconds,
        rateLimitUntil: throttle.until,
        rateLimitAttempts: throttle.consecutive,
        rateLimitOrigin: throttle.origin,
        rateLimitSource: "airpay"
      }, 429, { "retry-after": String(throttle.retryAfterSeconds) });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "Data checkout tidak valid." }, 400);
    }

    if(body?.offerVersion!==MEMBERSHIP_OFFER_VERSION)return json({ok:false,code:"MEMBERSHIP_OFFER_UPDATED",error:"Manfaat paket telah berubah. Muat ulang halaman dan pilih paket terbaru sebelum membayar."},409);
    const plan = planFor(body && body.planId);
    const billingPeriod = String(body && body.billingPeriod || "monthly").toLowerCase();
    if (!plan || !["weekly", "monthly", "yearly"].includes(billingPeriod)) {
      return json({ ok: false, error: "Paket atau periode membership tidak valid." }, 400);
    }

    // AirPay currently exposes QRIS only. Wallet and m-banking options on the
    // frontend are scanner preferences, not unsupported direct-transfer rails.
    const paymentMethod = String(body.paymentMethod || "qris").trim().toLowerCase();
    if ((qrisOnly&&paymentMethod!=="qris")||!["qris","dana","gopay","linkaja","ovo","shopeepay","mobile_banking"].includes(paymentMethod)) {
      return json({ ok: false, error: "Metode QRIS tidak dikenali." }, 400);
    }
    const customerName = String(body.customerName || "").trim().replace(/\s+/g, " ").slice(0, 100);
    const customerEmail = String(body.customerEmail || "").trim().toLowerCase();
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return json({ ok: false, error: "Format email tidak valid." }, 400);
    }

    const amount = billingPeriod === "yearly" ? plan.yearlyPrice : billingPeriod === "weekly" ? plan.weeklyPrice : plan.monthlyPrice;
    if (!Number.isInteger(amount) || amount < 1000 || amount > 10000000) {
      return json({ ok: false, error: "Nominal paket tidak memenuhi batas transaksi AirPay." }, 400);
    }

    const currentMembership = await this.membershipFor(session.id);
    if (currentMembership.status === "active" &&
        (TIER_RANK[plan.id] || 0) < (TIER_RANK[currentMembership.tier] || 0)) {
      return json({
        ok: false,
        code: "LOWER_TIER_WHILE_ACTIVE",
        error: "Membership " + currentMembership.planName + " masih aktif. Kamu bisa memperpanjang paket yang sama atau upgrade ke tier lebih tinggi; paket lebih rendah tersedia setelah masa aktif berakhir."
      }, 409);
    }

    const priorOrders = await this.ctx.storage.get("orders:" + session.id) || [];
    let pending = null;
    for (const candidate of priorOrders.filter(order => order.status === "pending" || order.status === "creating")) {
      if(candidate.paymentProvider==="trakteer"){
        if(candidate.status==="creating"){
          if(Date.now()-Number(candidate.createdAt||0)<=2*60*1000)
            return json({ok:false,code:"CHECKOUT_IN_PROGRESS",error:"Checkout sebelumnya masih disiapkan."},409);
          candidate.status="failed";
          candidate.note="Pembuatan checkout sebelumnya tidak selesai.";
          await this.ctx.storage.put("order:"+candidate.id,candidate);
          await this.saveOrderList(session.id,candidate);
          continue;
        }
        if(Date.now()>=Number(candidate.checkoutExpiresAt||0))continue;
        return json({ok:false,code:"PENDING_ORDER_EXISTS",error:"Masih ada checkout yang menunggu pembayaran.",order:publicOrder(candidate),payment:{
          provider:"Trakteer",method:candidate.paymentMethod,payUrl:candidate.payUrl,
          supportReference:candidate.supportReference,totalAmount:candidate.totalAmount,
          feeAmount:candidate.feeAmount,breakdown:candidate.paymentBreakdown
        }},409);
      }
      if (candidate.transactionId) {
        try {
          // Reconcile with AirPay before allowing another invoice. The local
          // 10-minute checkout timer must never create a duplicate payable QR.
          await this.checkOrderStatus(candidate);
        } catch (error) {
          console.warn("[ARYANZZ_MEMBERSHIP] pending_order_reconcile_failed", error && error.name || "unknown");
        }
      }
      const latest = await this.ctx.storage.get("order:" + candidate.id) || candidate;
      if (latest.status !== "pending") continue;
      // AirPay's signed invoice expiry is authoritative for QR validity.
      // Do not pin the customer to an expired QR just because a late
      // settlement check returns Pending or its status endpoint errors.
      // The old order STAYS pending for alarms/webhooks and late-paid credits.
      if (replacementAllowed(latest)) continue;
      if (!latest.transactionId && Date.now() - Number(latest.createdAt || 0) > 2 * 60 * 1000) {
        latest.status = "rejected";
        latest.note = "Invoice tidak selesai dibuat oleh gateway dan ditutup otomatis.";
        await this.ctx.storage.put("order:" + latest.id, latest);
        await this.saveOrderList(session.id, latest);
        continue;
      }
      pending = latest;
      break;
    }
    if (pending) {
      return json({
        ok: false,
        code: "PENDING_ORDER_EXISTS",
        error: pending.checkoutExpiresAt && Date.now() >= Number(pending.checkoutExpiresAt)
          ? "Waktu checkout 10 menit sudah habis. ARYANZZ menutup QR dari halaman, tetapi tetap mencocokkan status invoice AirPay sampai gateway menyatakan transaksi berakhir agar tidak terjadi pembayaran ganda."
          : "Masih ada invoice yang menunggu pembayaran. Lanjutkan pembayaran sebelumnya terlebih dahulu.",
        order: publicOrder(pending),
        payment: {
          provider:pending.paymentProvider==="kaskuy"?"Kaskuy QRIS":"AirPay QRIS",
          qrUrl: pending.qrUrl || null,
          payUrl: pending.payUrl || null,
          totalAmount: pending.totalAmount || pending.amount,
          feeAmount: pending.feeAmount || 0,
          expiryAt: pending.expiryAt || null
        }
      }, 409);
    }

    const localThrottle = await this.localCheckoutRateStatus(session.id);
    if (localThrottle.retryAfterSeconds > 0) {
      return json({
        ok: false,
        code: "ARYANZZ_CHECKOUT_COOLDOWN",
        error: "Batas 5 percobaan checkout ARYANZZ tercapai. Jeda keamanan 20 detik berlaku tanpa mengirim permintaan ke AirPay.",
        retryAfterSeconds: localThrottle.retryAfterSeconds,
        rateLimitUntil: localThrottle.until,
        rateLimitSource: "aryanzz"
      }, 429, { "retry-after": String(localThrottle.retryAfterSeconds) });
    }
    // Only genuine gateway create attempts count; viewing/resuming a pending
    // invoice or checking its status never consumes the local limit.
    await this.recordLocalCheckoutAttempt(session.id);

    const now = Date.now();
    const id = "ARYM-" + now.toString(36).toUpperCase() + "-" + randomId().slice(0, 8);
    const order = {
      id,
      offerVersion:MEMBERSHIP_OFFER_VERSION,
      userId: session.id,
      planId: plan.id,
      planName: plan.name + " · " + (billingPeriod === "weekly" ? "Mingguan" : billingPeriod === "yearly" ? "Tahunan" : "Bulanan"),
      billingPeriod,
      paymentMethod,
      amount,
      totalAmount: amount,
      feeAmount: 0,
      status: "pending",
      paymentProvider: "airpay",
      customerName,
      customerEmail,
      createdAt: now,
      checkoutExpiresAt: now + 10 * 60 * 1000,
      transactionId: null,
      qrUrl: null,
      payUrl: null,
      expiryAt: null,
      note: "Menunggu pembuatan invoice AirPay."
    };

    await this.ctx.storage.put("order:" + id, order);
    await this.saveOrderList(session.id, order);

    // Only switch providers if AirPay cannot be contacted/configured or is
    // definitively blocked/rate-limited BEFORE a create request is issued.
    // Never create another gateway invoice after an ambiguous timeout.
    const airPayCanStart=!configError&&!merchantBlockedPreflight&&throttle.retryAfterSeconds===0;
    let kaskuyAttempted=false;
    if(this.kaskuyAvailable()&&(String(this.env.MEMBERSHIP_QRIS_PRIMARY||"").trim().toLowerCase()==="kaskuy"||!airPayCanStart)){
      kaskuyAttempted=true;
      const result=await this.createKaskuyOrder(order,airPayCanStart);
      if(result)return result;
      // A definite authorization refusal permits one attempt on the other
      // provider. A timeout, 5xx, bad response, or ambiguous result does not.
    }

    const returnUrl = new URL("/", request.url);
    returnUrl.searchParams.set("membership", "return");
    returnUrl.searchParams.set("order", id);

    try {
      // An interrupted connection can leave an AirPay invoice created but the
      // QR never received. Retry once with the SAME external_id and amount:
      // AirPay documents that this pair is idempotent and returns the old invoice.
      // Never generate a different order ID on an internal retry.
      const createBody = JSON.stringify({
        amount,
        external_id: id,
        description: "ARYANZZ Membership " + plan.name + " " + (billingPeriod === "yearly" ? "Tahunan" : billingPeriod === "weekly" ? "Mingguan" : "Bulanan"),
        callback_url: new URL("/api/membership/webhook", request.url).href,
        return_url: returnUrl.href
      });
      let response;
      let payload;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await fetch("https://airpaygateway.site/api/qris/create", {
            method: "POST",
            headers: {
              "X-API-Key": this.apiKey(),
              "Content-Type": "application/json",
              "Accept": "application/json"
            },
            body: createBody,
            signal: AbortSignal.timeout(15000),
            cache: "no-store"
          });
          payload = await response.json().catch(() => null);
          // A 401/403/409 is terminal and cannot be resolved by retrying.
          // Transient 5xx or a truncated gateway JSON can be retried safely.
          if (attempt === 0 && (response.status >= 500 || (response.ok && !payload))) continue;
          break;
        } catch (error) {
          if (attempt === 0 && (error?.name === "AbortError" || error?.name === "TimeoutError" || error instanceof TypeError)) continue;
          throw error;
        }
      }
      if (!response.ok || !payload || payload.success === false) {
        if (response.status === 429) {
          const cooldown = await this.recordAirPay429(response.headers.get("retry-after"));
          const providerCode = String(payload?.code || payload?.error_code || "").trim();
          const gatewayRequestId = String(response.headers.get("cf-ray") || response.headers.get("x-request-id") || "").trim();
          const diagnosticId = "ARYD-" + Date.now().toString(36).toUpperCase() + "-" + randomId().slice(0, 6);
          // All fields below are public-safe technical data, never API keys,
          // customer details, webhook signatures or payment instruments.
          console.warn("[ARYANZZ_AIRPAY_CREATE_REFUSED]", JSON.stringify({
            diagnosticId,
            httpStatus: 429,
            providerCode: /^[a-z0-9._-]{1,48}$/i.test(providerCode) ? providerCode : "",
            gatewayRequestId: /^[a-z0-9._-]{1,100}$/i.test(gatewayRequestId) ? gatewayRequestId : "",
            hasRetryAfter: !!response.headers.get("retry-after"),
            occurredAt: new Date().toISOString()
          }));
          const error = new Error(cooldown.rateLimitOrigin === "provider"
            ? "AirPay menolak QRIS (429) dan memberi batas tunggu resmi. Belum ada invoice yang dapat dibayar."
            : "AirPay belum menerbitkan QRIS (HTTP 429). Tidak ada batas tunggu resmi; ARYANZZ tidak akan mengunci pengguna baru atau menambah timer otomatis.");
          error.code = "AIRPAY_RATE_LIMITED";
          error.retryAfterSeconds = cooldown.retryAfterSeconds;
          error.rateLimitUntil = cooldown.rateLimitUntil;
          error.rateLimitAttempts = cooldown.consecutive;
          error.rateLimitOrigin = cooldown.rateLimitOrigin;
          error.diagnosticId = diagnosticId;
          error.gatewayRequestId = /^[a-z0-9._-]{1,100}$/i.test(gatewayRequestId) ? gatewayRequestId : "";
          error.gatewayCode = /^[a-z0-9._-]{1,48}$/i.test(providerCode) ? providerCode : "";
          error.gatewayHttpStatus = 429;
          throw error;
        }
        const gatewayMessage = String(payload?.message || payload?.error || "");
        if (response.status === 401 || /invalid[\\s_-]*(?:api[\\s_-]*)?key|unauthori[sz]ed|kunci.*tidak.*valid/i.test(gatewayMessage)) {
          const error = new Error("Kunci API AirPay ditolak. Pemilik website perlu mengganti Secret AIRPAY_API_KEY dengan key aktif dari dashboard AirPay, lalu deploy ulang. Jangan kirim key melalui chat.");
          error.code = "AIRPAY_INVALID_API_KEY";
          throw error;
        }
        if (response.status === 403) {
          // HTTP 403 alone indicates an API permission denial. Some providers
          // use it for banned merchants, others for live QRIS activation,
          // credentials or missing access rights. Only claim "merchant banned"
          // when the gateway explicitly names that reason. Never invent QRIS
          // or grant Membership just because a key exists.
          const gatewayCode = String(payload?.code || payload?.error_code || payload?.status_code || "").trim();
          const blocked = /(?:merchant|account|akun|pedagang).{0,48}(?:blocked|banned|suspend|diblokir|dibekukan)|(?:blocked|banned|suspend|diblokir|dibekukan).{0,48}(?:merchant|account|akun)/i.test(gatewayMessage) ||
            /^(?:MERCHANT_BANNED|MERCHANT_BLOCKED|ACCOUNT_BANNED|ACCOUNT_BLOCKED)$/i.test(gatewayCode);
          const error = new Error(blocked
            ? "AirPay secara eksplisit menolak akun merchant (HTTP 403, status diblokir). Periksa pusat bantuan AirPay untuk meminta peninjauan."
            : "AirPay menolak izin pembuatan QRIS melalui API (HTTP 403). Akun yang bisa masuk dasbor belum tentu sudah mendapat akses API QRIS live. Periksa izin produk QRIS, status merchant, kesesuaian API Key live, dan pengaturan pembayaran di dasbor AirPay.");
          error.code = blocked ? "AIRPAY_MERCHANT_BLOCKED" : "AIRPAY_API_FORBIDDEN";
          error.gatewayHttpStatus = 403;
          throw error;
        }
        throw new Error(response.status >= 500
          ? "Server AirPay sedang bermasalah. Coba lagi atau hubungi pengelola."
          : gatewayMessage.slice(0,180) || "AirPay gagal membuat invoice QRIS (HTTP " + response.status + ").");
      }

      const invoice = payload.data || payload;
      const transactionId = String(invoice.transaction_id || invoice.id || "").trim();
      const returnedExternalId = String(invoice.external_id || "").trim();
      const qrUrl = safeAirPayUrl(invoice.qr_url);
      const payUrl = safeAirPayUrl(invoice.pay_url);
      if (returnedExternalId && returnedExternalId !== id) {
        throw new Error("Referensi invoice yang dikembalikan AirPay tidak cocok dengan pesanan ARYANZZ.");
      }
      if (!transactionId || !qrUrl) {
        throw new Error("AirPay harus mengembalikan transaction_id dan qr_url resmi agar QR pembayaran dapat dipindai langsung di ARYANZZ.");
      }
      if (invoice.base_amount !== undefined && Number(invoice.base_amount) !== amount) {
        throw new Error("Nominal dasar invoice AirPay tidak cocok dengan harga paket.");
      }
      const gatewayTotal = Number(invoice.total_amount || amount);
      // AirPay's published MDR can exceed Rp999 on larger plans (0.7% + Rp295
      // below Rp150k, then 0.95%). Keep a conservative 1.5% + Rp500 ceiling
      // for provider rounding/fee changes without accepting an arbitrary total.
      const maxGatewayFee = Math.ceil(amount * 0.015 + 500);
      if (!Number.isSafeInteger(gatewayTotal) || gatewayTotal < amount || gatewayTotal > amount + maxGatewayFee) {
        throw new Error("Total pembayaran AirPay tidak valid atau biaya gateway melebihi batas wajar.");
      }

      order.transactionId = transactionId;
      order.qrUrl = qrUrl || null;
      order.payUrl = payUrl || null;
      order.totalAmount = gatewayTotal;
      order.feeAmount = Number(invoice.fee_amount ?? Math.max(0, order.totalAmount - amount));
      if (!Number.isSafeInteger(order.feeAmount) || order.feeAmount < 0 || order.amount + order.feeAmount !== order.totalAmount) {
        throw new Error("Rincian biaya invoice AirPay tidak konsisten.");
      }
      order.expiryAt = invoice.expiry_at || new Date(now + 15 * 60 * 1000).toISOString();
      const gatewayExpiry = Date.parse(order.expiryAt);
      order.checkoutExpiresAt = Number.isFinite(gatewayExpiry) && gatewayExpiry > now
        ? gatewayExpiry : now + 10 * 60 * 1000;
      order.note = "Invoice QRIS resmi dibuat. Kode dapat dipindai hingga expiry_at dari AirPay; pembayaran diverifikasi server.";
      await this.ctx.storage.delete("airpay-merchant-block");
      await this.ctx.storage.delete("airpay-provider-retry-after-v4");
      await this.ctx.storage.delete("airpay-create-rate-limit-v3");
      await this.ctx.storage.delete("airpay-create-rate-limit-v2");
      await this.ctx.storage.delete("airpay-create-rate-limit-until");
      await this.ctx.storage.put("order:" + id, order);
      await this.saveOrderList(session.id, order);
      await this.scheduleStatusCheck();

      return json({
        ok: true,
        order: publicOrder(order),
        payment: {
          provider: "AirPay QRIS",
          transactionId,
          qrUrl: order.qrUrl,
          payUrl: order.payUrl,
          baseAmount: amount,
          feeAmount: order.feeAmount,
          totalAmount: order.totalAmount,
          expiryAt: order.expiryAt,
          supportedApps: ["DANA", "GoPay", "LinkAja", "OVO", "ShopeePay", "Mobile Banking"]
        },
        message: "Invoice QRIS otomatis dibuat berdasarkan metode yang dipilih. Membership aktif setelah status lunas diverifikasi AirPay."
      }, 201);
    } catch (error) {
      // Definitive AirPay rejections mean no payable invoice was created.
      // Retain the SAME ARYANZZ order ID for Kaskuy and preserve audit trail.
      if(!kaskuyAttempted&&this.kaskuyAvailable()&&["AIRPAY_RATE_LIMITED","AIRPAY_API_FORBIDDEN",
          "AIRPAY_MERCHANT_BLOCKED","AIRPAY_INVALID_API_KEY"].includes(error?.code))
        return this.createKaskuyOrder(order);
      if (error?.code === "AIRPAY_MERCHANT_BLOCKED") {
        await this.ctx.storage.put("airpay-merchant-block", {
          blockedUntil: Date.now() + 2 * 60 * 1000,
          recordedAt: Date.now()
        });
      }
      order.status = "rejected";
      order.note = String(error && error.message || error).slice(0, 260);
      await this.ctx.storage.put("order:" + id, order);
      await this.saveOrderList(session.id, order);
      const code = error?.code || "AIRPAY_CREATE_FAILED";
      return json({
        ok: false,
        code,
        error: code === "AIRPAY_INVALID_API_KEY" || code === "AIRPAY_RATE_LIMITED" ? order.note : "Invoice AirPay gagal dibuat. " + order.note,
        ...(code === "AIRPAY_RATE_LIMITED" ? {
          retryAfterSeconds: error.retryAfterSeconds ?? 0,
          rateLimitUntil: error.rateLimitUntil ?? 0,
          rateLimitAttempts: error.rateLimitAttempts || 1,
          rateLimitSource: "airpay",
          rateLimitOrigin: error.rateLimitOrigin || "unconfirmed",
          diagnosticId: error.diagnosticId || null,
          gatewayRequestId: error.gatewayRequestId || null,
          gatewayCode: error.gatewayCode || null,
          gatewayHttpStatus: 429
        } : {})
      }, code === "AIRPAY_RATE_LIMITED" ? 429 : ["AIRPAY_INVALID_API_KEY", "AIRPAY_MERCHANT_BLOCKED", "AIRPAY_API_FORBIDDEN"].includes(code) ? 503 : 502);
    }
  }

  async saveOrderList(sessionId, order) {
    const current = await this.ctx.storage.get("orders:" + sessionId) || [];
    const previous = current.find(item => item.id === order.id);
    // Preserve an owner's "hide failed history" preference through late
    // gateway retries, but show any payment that was subsequently verified.
    if (previous?.hiddenFromHistory && order.status !== "paid") order.hiddenFromHistory = true;
    if (order.status === "paid") order.hiddenFromHistory = false;
    const next = [order, ...current.filter(item => item.id !== order.id)].slice(0, 50);
    await this.ctx.storage.put("orders:" + sessionId, next);
  }

  async orderStatus(request) {
    const session = await this.session(request);
    if (!session) return json({ ok: false, error: "ID ARYANZZ belum tersinkron pada perangkat ini." }, 401);

    const url = new URL(request.url);
    const orderId = String(url.searchParams.get("orderId") || "").trim();
    if (!/^ARYM-[A-Z0-9-]{8,80}$/.test(orderId)) {
      return json({ ok: false, error: "ID invoice tidak valid." }, 400);
    }

    const order = await this.ctx.storage.get("order:" + orderId);
    if (!order || order.userId !== session.id) {
      return json({ ok: false, error: "Invoice tidak ditemukan pada sesi ini." }, 404);
    }

    let checkError = "";
    if (order.status === "pending" || order.status === "expired") {
      try {
        await this.checkOrderStatus(order);
      } catch (error) {
        checkError = String(error && error.message || error).slice(0, 180);
        order.lastCheckError = checkError;
        order.lastCheckedAt = Date.now();
        await this.ctx.storage.put("order:" + order.id, order);
        await this.saveOrderList(order.userId, order);
      }
    }

    const updated = await this.ctx.storage.get("order:" + orderId) || order;
    if(updated.status==="paid"){
      try{await this.ensureAiCreditsForPaid(updated);}catch(error){console.warn("[ARYANZZ_AI_CREDITS] status_reconcile_failed",error?.name||"unknown");}
    }
    return json({
      ok: true,
      order: publicOrder(updated),
      membership: await this.membershipFor(session.id),
      checkError: checkError || updated.lastCheckError || null
    });
  }

  async checkOrderStatus(order) {
    // AirPay may turn an Expired invoice into Success after late settlement.
    // A final-looking QR expiry does not remove the need to verify a later
    // signed payment.success webhook or a recent expired status recheck.
    if (!order || !["pending", "expired"].includes(order.status)) return order;
    if(order.paymentProvider==="trakteer"){
      if(order.status==="pending"&&Number(order.checkoutExpiresAt||0)>0&&Date.now()>=Number(order.checkoutExpiresAt)){
        order.status="expired";
        order.note="Kode dukungan Trakteer kedaluwarsa sebelum pembayaran terverifikasi.";
        await this.ctx.storage.put("order:"+order.id,order);
        await this.saveOrderList(order.userId,order);
      }
      return await this.ctx.storage.get("order:"+order.id)||order;
    }
    if (!order.transactionId) return order;
    if(order.paymentProvider==="kaskuy"){
      const verified=await readKaskuyPayment(this.env,order);
      order.lastCheckError="";
      order.lastCheckedAt=Date.now();
      if(verified.status==="PAID"){
        await this.activateMembership(order,{transaction_id:verified.paymentId});
      }else if(verified.status==="EXPIRED"||verified.status==="FAILED"){
        order.status=verified.status.toLowerCase();
        order.note="Transaksi QRIS Kaskuy "+(verified.status==="EXPIRED"?"kedaluwarsa.":"gagal.");
        await this.ctx.storage.put("order:"+order.id,order);
        await this.saveOrderList(order.userId,order);
      }else{
        await this.ctx.storage.put("order:"+order.id,order);
        await this.saveOrderList(order.userId,order);
      }
      return await this.ctx.storage.get("order:"+order.id)||order;
    }
    if (this.paymentConfigError()) throw new Error(this.paymentConfigError());

    const endpoint = new URL("https://airpaygateway.site/api/qris/status");
    endpoint.searchParams.set("transaction_id", order.transactionId);

    const response = await fetch(endpoint.href, {
      method: "GET",
      headers: {
        "X-API-Key": this.apiKey(),
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(10000),
      cache: "no-store"
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.success === false) {
      throw new Error(payload && payload.message || "AirPay belum dapat memberikan status transaksi (HTTP " + response.status + ").");
    }

    const result = payload.data || payload;
    const returnedTransactionId = String(result.transaction_id || result.id || "").trim();
    if (returnedTransactionId && returnedTransactionId !== order.transactionId) {
      throw new Error("ID transaksi dari AirPay tidak cocok dengan invoice ARYANZZ.");
    }

    const externalId = String(result.external_id || "").trim();
    if (externalId && externalId !== order.id) {
      throw new Error("Referensi invoice AirPay tidak cocok dengan pesanan ARYANZZ.");
    }

    const baseAmount = Number(result.base_amount || result.requested_amount || 0);
    const totalAmount = Number(result.total_amount || result.paid_amount || 0);
    if (baseAmount && baseAmount !== Number(order.amount)) {
      throw new Error("Nominal dasar transaksi AirPay tidak cocok dengan paket membership.");
    }
    if (totalAmount && totalAmount !== Number(order.totalAmount)) {
      throw new Error("Total pembayaran transaksi AirPay tidak cocok dengan invoice ARYANZZ.");
    }

    const status = normalizedPaymentStatus(result.status || result.payment_status || result.transaction_status || payload.status);
    if (status === "paid") {
      order.lastCheckError = "";
      await this.activateMembership(order, result);
    } else if (status === "expired" || status === "failed") {
      order.status = status;
      order.note = status === "expired" ? "Invoice QRIS kedaluwarsa." : "Transaksi QRIS gagal atau dibatalkan.";
      order.lastCheckedAt = Date.now();
      order.lastCheckError = "";
      await this.ctx.storage.put("order:" + order.id, order);
      await this.saveOrderList(order.userId, order);
    } else {
      // Never revive a verified expired QR merely because the gateway
      // temporarily reports Pending during late reconciliation.
      order.lastCheckError = "";
      order.lastCheckedAt = Date.now();
      await this.ctx.storage.put("order:" + order.id, order);
      await this.saveOrderList(order.userId, order);
    }

    return await this.ctx.storage.get("order:" + order.id) || order;
  }

  async ensureAiCreditsForPaid(order){
    if(order?.status==="paid"&&order.offerVersion&&order.offerVersion!=="legacy")return {ok:true,skipped:true,reason:"TOOL_ONLY_OFFER"};
    if(!this.env.AUTH_DB||order?.status!=="paid")return {ok:false,reason:"NO_VERIFIED_INVOICE"};
    const plan=planFor(order.planId),paid=Number(order.paidAt);
    if(!plan||!Number.isFinite(paid)||paid<=0)return {ok:false,reason:"INVALID_LEGACY_RECEIPT"};
    const period=order.billingPeriod,days=Number(order.durationDays)||(period==="yearly"?plan.yearlyDurationDays:period==="weekly"?plan.weeklyDurationDays:plan.durationDays);
    const expiresAt=Number(order.accessEndsAt)||(paid+days*DAY_MS);
    return grantVerifiedMembershipCredits(this.env,order,{tier:plan.id,expiresAt});
  }

  async activateMembership(order, paymentData = {}) {
    if (!order || order.status === "paid") return order;

    const plan = planFor(order.planId);
    if (!plan) throw new Error("Paket pada invoice tidak ditemukan.");

    const now = Date.now();
    const previous = await this.membershipFor(order.userId);
    const previousRank = previous.status === "active" ? (TIER_RANK[previous.tier] || 0) : 0;
    const nextRank = TIER_RANK[plan.id] || 0;
    const effectivePlan = previousRank > nextRank ? planFor(previous.tier) || plan : plan;
    const base = previous.status === "active" && previous.expiresAt
      ? Math.max(now, Number(previous.expiresAt))
      : now;
    const durationDays = Number.isSafeInteger(Number(order.durationDays)) && Number(order.durationDays) > 0
      ? Number(order.durationDays)
      : order.billingPeriod === "yearly" ? plan.yearlyDurationDays : order.billingPeriod === "weekly" ? plan.weeklyDurationDays : plan.durationDays;
    const expiresAt = base + durationDays * DAY_MS;
    // The verified invoice grants this tier's duration (weekly: 7/14/21/28,
    // monthly: 30/60/90/120, yearly: 365). Stack with previously paid
    // remaining time and preserve original durations on old settled orders.
    order.durationDays=durationDays;
    order.accessStartsAt=base;
    order.accessEndsAt=expiresAt;

    order.status = "paid";
    order.paidAt = now;
    order.providerTransactionId = String(paymentData.transaction_id || order.transactionId || "");
    order.note = order.paymentProvider==="trakteer" ? "Dukungan Trakteer terverifikasi melalui webhook." : order.paymentProvider==="kaskuy" ? "Pembayaran QRIS terverifikasi oleh Kaskuy (API server)." : "Pembayaran QRIS terverifikasi oleh AirPay (webhook/status server).";
    order.lastCheckedAt = now;

    const membership = {
      tier: effectivePlan.id,
      planName: effectivePlan.name + " · " + (order.billingPeriod === "weekly" ? "Mingguan" : order.billingPeriod === "yearly" ? "Tahunan" : "Bulanan"),
      status: "active",
      startedAt: previous.status === "active" && previous.startedAt ? previous.startedAt : now,
      expiresAt,
      sourceOrderId: order.id,
      billingPeriod: order.billingPeriod,
      durationDays,
      updatedAt: now
    };

    await this.ctx.storage.put("order:" + order.id, order);
    await this.ctx.storage.put("membership:" + order.userId, membership);
    await this.saveOrderList(order.userId, order);
    try{
      await this.ensureAiCreditsForPaid(order);
    }catch(error){
      // Payment remains PAID: a database outage must not erase a real purchase.
      // Later authenticated /me or /orders/status requests retry idempotently.
      console.warn("[ARYANZZ_AI_CREDITS] deferred_verified_credit",error?.name||"unknown");
    }
    return order;
  }

  async scheduleStatusCheck(order = null) {
    try {
      const current = await this.ctx.storage.getAlarm();
      const now = Date.now();
      const requested = order?.paymentProvider === "trakteer"
        ? Number(order.checkoutExpiresAt || (Number(order.createdAt || now) + 24 * 60 * 60 * 1000))
        : now + STATUS_POLL_MS;
      const next = Number.isFinite(requested) && requested > now ? requested : now + STATUS_POLL_MS;
      if (!current || current > next) await this.ctx.storage.setAlarm(next);
    } catch (error) {
      console.warn("[ARYANZZ_MEMBERSHIP] alarm_schedule_failed", error && error.name || "unknown");
    }
  }

  async alarm() {
    try {
      const entries = await this.ctx.storage.list({ prefix: "order:", limit: 1000 });
      const now = Date.now();
      const pendingOrders = Array.from(entries.values()).filter(order => order && order.status === "pending");
      const pendingGateway = pendingOrders.filter(order => order.paymentProvider !== "trakteer");
      const pendingTrakteer = pendingOrders.filter(order => order.paymentProvider === "trakteer");
      const trakteerExpiry = order => Number(order.checkoutExpiresAt || (Number(order.createdAt || now) + 24 * 60 * 60 * 1000));
      const dueTrakteer = pendingTrakteer.filter(order => trakteerExpiry(order) <= now);

      // Expired AirPay invoices can still settle late. Check recent expired
      // invoices less frequently, for up to one day, even without a webhook.
      const recentExpired = Array.from(entries.values()).filter(order => {
        if (!order || order.status !== "expired" || !order.transactionId) return false;
        const expiry = Date.parse(String(order.expiryAt || ""));
        return Number.isFinite(expiry) && expiry <= now &&
          now - expiry < LATE_PAYMENT_RECHECK_WINDOW_MS &&
          now - Number(order.lastCheckedAt || 0) >= EXPIRED_RECHECK_MS;
      });
      const stillWithinWindow = Array.from(entries.values()).some(order => {
        const expiry = Date.parse(String(order?.expiryAt || ""));
        return order && order.status === "expired" && Number.isFinite(expiry) &&
          expiry <= now && now - expiry < LATE_PAYMENT_RECHECK_WINDOW_MS;
      });

      // Trakteer does not have a status-poll API. Its pending orders need only
      // one alarm at expiry; the webhook activates paid orders immediately.
      const orders = pendingGateway.concat(dueTrakteer, recentExpired);
      if (!orders.length) {
        const nextTrakteerExpiry = pendingTrakteer
          .map(trakteerExpiry)
          .filter(expiry => Number.isFinite(expiry) && expiry > now)
          .reduce((min, expiry) => Math.min(min, expiry), Infinity);
        const nextExpiredCheck = stillWithinWindow ? now + EXPIRED_RECHECK_MS : Infinity;
        const next = Math.min(nextTrakteerExpiry, nextExpiredCheck);
        if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
        else await this.ctx.storage.deleteAlarm();
        return;
      }

      // Serve gateway payments first; due Trakteer expirations and old expired
      // invoices are secondary and are processed in bounded batches.
      const cursor = String(await this.ctx.storage.get("membership-alarm-cursor") || "");
      let start = orders.findIndex(order => String(order.id) > cursor);
      if (start < 0) start = 0;
      const rotated = orders.slice(start).concat(orders.slice(0, start));
      const batch = rotated.slice(0, 20);

      const processedIds = new Set(batch.map(order => String(order.id)));
      const failedIds = new Set();
      for (const order of batch) {
        try {
          await this.checkOrderStatus(order);
        } catch (error) {
          failedIds.add(String(order.id));
          order.lastCheckError = String(error && error.message || error).slice(0, 180);
          order.lastCheckedAt = Date.now();
          await this.ctx.storage.put("order:" + order.id, order);
          await this.saveOrderList(order.userId, order);
        }
      }

      if (batch.length) await this.ctx.storage.put("membership-alarm-cursor", String(batch[batch.length - 1].id));
      const hasDueTrakteer = dueTrakteer.some(order => !processedIds.has(String(order.id)) || failedIds.has(String(order.id)));
      const nextGatewayPoll = pendingGateway.length ? Date.now() + STATUS_POLL_MS : Infinity;
      const nextTrakteerExpiry = hasDueTrakteer
        ? Date.now() + STATUS_POLL_MS
        : pendingTrakteer.map(trakteerExpiry)
          .filter(expiry => Number.isFinite(expiry) && expiry > Date.now())
          .reduce((min, expiry) => Math.min(min, expiry), Infinity);
      const nextExpiredCheck = stillWithinWindow ? Date.now() + EXPIRED_RECHECK_MS : Infinity;
      const next = Math.min(nextGatewayPoll, nextTrakteerExpiry, nextExpiredCheck);
      if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
      else await this.ctx.storage.deleteAlarm();
    } catch (error) {
      console.error("[ARYANZZ_MEMBERSHIP] alarm_failed", error && error.name || "unknown");
      await this.ctx.storage.setAlarm(Date.now() + STATUS_POLL_MS).catch(() => {});
    }
  }

  async webhook(request) {
    if (request.method !== "POST") return json({ ok: false, error: "Method tidak diizinkan." }, 405);

    const rawBody = await request.text();
    const signature = String(request.headers.get("X-AirPay-Signature") || "");
    let event;
    try {
      event = JSON.parse(rawBody);
      if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error("Expected an object");
    } catch {
      return json({ ok: false, error: "Payload webhook tidak valid." }, 400);
    }

    // The AirPay dashboard's "Kirim tes" signs webhook.test with a SANDBOX
    // key, even when production invoices use the LIVE key. A test notification
    // is acknowledged only after verifying that separate key. It must NEVER
    // be processed as a payment, looked up as an order, or activate Membership.
    const bodyEvent = String(event.event || event.type || "").trim().toLowerCase();
    const headerEvent = String(request.headers.get("X-AirPay-Event") || "").trim().toLowerCase();
    if (bodyEvent === "webhook.test" || headerEvent === "webhook.test") {
      const configuredTestKey = String(this.env.AIRPAY_WEBHOOK_TEST_KEY || "").trim();
      const stagingKey = this.apiKey().startsWith("ak_test_") && !this.sandboxBlocked() ? this.apiKey() : "";
      const testKey = configuredTestKey || stagingKey;
      if (!testKey.startsWith("ak_test_") || !await verifyAirPaySignature(rawBody, signature, testKey)) {
        return json({ ok: false, error: "Tanda tangan webhook tes AirPay tidak valid. Periksa AIRPAY_WEBHOOK_TEST_KEY." }, 401);
      }
      return json({ ok: true, event: "webhook.test", test: true });
    }

    if (this.paymentConfigError()) return json({ ok: false, error: this.paymentConfigError() }, 503);
    if (!await verifyAirPaySignature(rawBody, signature, this.apiKey())) {
      return json({ ok: false, error: "Tanda tangan webhook AirPay tidak valid." }, 401);
    }

    const data = event.data || event;
    const eventKey = "airpay-event:" + await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawBody)).then(hex);
    if (await this.ctx.storage.get(eventKey)) return json({ ok: true, duplicate: true });
    const orderId = String(data.external_id || data.externalId || "").trim();
    const order = orderId ? await this.ctx.storage.get("order:" + orderId) : null;
    if (!order) return json({ ok: false, error: "Pesanan ARYANZZ tidak ditemukan." }, 404);
    if (order.paymentProvider==="kaskuy") return json({ok:false,error:"Webhook provider tidak cocok dengan invoice."},409);

    const transactionId = String(data.transaction_id || data.id || "").trim();
    if (transactionId && order.transactionId && transactionId !== order.transactionId) {
      return json({ ok: false, error: "ID transaksi webhook tidak cocok." }, 409);
    }

    const status = normalizedPaymentStatus(data.status || request.headers.get("X-AirPay-Event"));
    if (status === "paid") {
      const amount = Number(data.base_amount || data.amount || 0);
      const totalAmount = Number(data.total_amount || 0);
      if (amount && amount !== Number(order.amount)) {
        return json({ ok: false, error: "Nominal dasar webhook tidak cocok dengan pesanan." }, 409);
      }
      if (totalAmount && totalAmount !== Number(order.totalAmount)) {
        return json({ ok: false, error: "Total pembayaran webhook tidak cocok dengan pesanan." }, 409);
      }
      try {
        await this.checkOrderStatus(order);
      } catch (error) {
        return json({ ok: false, error: "Webhook diterima, tetapi verifikasi status AirPay belum berhasil: " + String(error && error.message || error).slice(0, 140) }, 503);
      }
      const verifiedOrder = await this.ctx.storage.get("order:" + orderId);
      if (!verifiedOrder || verifiedOrder.status !== "paid") {
        return json({ ok: false, error: "Status AirPay belum terkonfirmasi lunas. Webhook akan dicoba kembali." }, 503);
      }
    } else if (status === "expired" || status === "failed") {
      order.status = status;
      order.note = "Status invoice diperbarui melalui webhook AirPay.";
      await this.ctx.storage.put("order:" + order.id, order);
      await this.saveOrderList(order.userId, order);
    }

    await this.ctx.storage.put(eventKey, { receivedAt: Date.now(), orderId });
    return json({ ok: true, status });
  }
}

