import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const membership = read("src/membership-store.js");
const worker = read("src/index.js");
const wrangler = read("wrangler.toml");
const html = read("public/index.html");
const ui = read("public/membership-ui.js");
const navigation = read("public/workspace-navigation.js");
const membershipCss = read("public/membership.css");
const workflow = read(".github/workflows/deploy-cloudflare.yml");

assert.match(membership, /https:\/\/airpaygateway\.site\/api\/qris\/create/);
assert.match(membership, /https:\/\/airpaygateway\.site\/api\/qris\/status/);
assert.match(membership, /AIRPAY_API_KEY/);
assert.match(membership, /callback_url:/);
assert.match(membership, /X-AirPay-Signature/);
assert.match(membership, /safeAirPayUrl/);
assert.match(membership, /PENDING_ORDER_EXISTS/);
assert.match(membership, /10 \* 60 \* 1000/);
assert.match(membership, /AIRPAY_API_KEY/);
assert.match(workflow, /secrets\.AIRPAY_API_KEY/);
assert.match(workflow, /wrangler secret put "\$name"/);
assert.match(membershipCss, /ary-membership-qr-wrap[\s\S]*?background:transparent!important/);
assert.match(membershipCss, /ary-membership-payment-back/);
assert.match(membershipCss, /ary-membership-methods\{display:flex!important/);
assert.match(aryHtmlSection(html), /id="membershipPaymentBack"/);
assert.match(aryHtmlSection(html), /DANA/);
assert.match(aryHtmlSection(html), /GoPay/);
assert.match(aryHtmlSection(html), /LinkAja/);
assert.match(aryHtmlSection(html), /OVO/);
assert.match(aryHtmlSection(html), /ShopeePay/);
assert.ok([...membership.matchAll(/supportedApps: \["DANA", "GoPay", "LinkAja", "OVO", "ShopeePay", "Mobile Banking"\]/g)].length >= 2, "Both payment-method discovery and created invoices expose the supported QRIS apps");
assert.match(aryHtmlSection(html), /id="membershipMethodGrid"/);
for (const method of ["qris","dana","gopay","linkaja","ovo","shopeepay","mobile_banking"]) {
  assert.ok(aryHtmlSection(html).includes('data-ary-pay-method="'+method+'"'),"Payment selector must expose "+method);
}
assert.match(aryHtmlSection(html), /id="membershipReceipt"/);
assert.match(aryHtmlSection(html), /id="membershipPayLink"/);
assert.match(ui, /methodButtons\.forEach\(item => item\.disabled = true\)/);
assert.match(ui, /await submitCheckout\(\{ preventDefault\(\) \{\} \}\)/);
assert.match(ui, /function renderAutoReceipt\(order\)/);
assert.match(ui, /renderAutoReceipt\(order\)/);
assert.match(ui, /paymentMethod: state\.paymentMethod/);
assert.match(membership, /paymentMethod: order\.paymentMethod/);
assert.match(membership, /const paymentMethod = String\(body\.paymentMethod/);
assert.doesNotMatch(aryHtmlSection(html), /name="(?:bankAccount|bankNumber|walletPin|otp|password)"/i);
assert.match(aryHtmlSection(html), /id="membershipCheckoutError"/);
assert.match(aryHtmlSection(html), /id="membershipQrLoading"/);
assert.match(aryHtmlSection(html), /id="membershipQrError"/);
assert.match(aryHtmlSection(html), /id="membershipPaymentCountdown"/);
assert.match(ui, /AIRPAY_INVALID_API_KEY/);
assert.match(ui, /AIRPAY_MERCHANT_BLOCKED/);
assert.match(ui, /AIRPAY_SANDBOX_PRODUCTION_BLOCKED/);
assert.match(ui, /membershipCheckoutRetry"\)\.hidden = invalidKey \|\| merchantBlocked \|\| apiForbidden \|\| sandboxBlocked/);
assert.match(membership, /sandboxBlocked\(\)/);
assert.match(membership, /gatewayAuthorization: merchantBlocked \? "merchant-blocked" : "not-verified"/);
assert.match(membership, /AIRPAY_MERCHANT_BLOCKED/);
assert.match(membership, /async activeMerchantBlock\(\)/);
assert.match(membership, /"airpay-merchant-block"/);
assert.match(membership, /blockedUntil: Date\.now\(\) \+ 2 \* 60 \* 1000/);
assert.match(ui, /config\.merchantBlocked/);

assert.match(ui, /function closePaymentActions\(\)/);
assert.match(ui, /link\.removeAttribute\("href"\)/);
assert.match(ui, /closePaymentActions\(\);[\s\S]*?setMessage\("Pembayaran berhasil diverifikasi/);
assert.match(ui, /closePaymentActions\(\);[\s\S]*?byId\("membershipPaymentExpiry"\)\.textContent = "Invoice dibatalkan atau kedaluwarsa\."/);
assert.match(ui, /payLink\.hidden = !providerPage \|\| checkoutExpired/);
assert.match(ui, /AIRPAY_KEY_NOT_CONFIGURED/);
assert.match(ui, /ARYANZZ_IDENTITY_NOT_READY/);
assert.match(membership, /AirPay documents that this pair is idempotent/);
assert.match(membership, /attempt < 2/);
assert.match(ui, /qr\.onerror =/);
assert.match(ui, /qr\.onload =/);
assert.match(membership, /AIRPAY_INVALID_API_KEY/);
assert.doesNotMatch(aryHtmlSection(html), /AirPay yang terpasang mendukung QRIS, bukan transfer langsung/);
assert.doesNotMatch(aryHtmlSection(html), /Akses Pro membuka Media Studio Pro, Ultra membuka/);
assert.doesNotMatch(aryHtmlSection(html), /nomor rekening pembeli/);
assert.match(ui, /membershipPaymentBack/);
assert.match(ui, /Checkout dibatalkan\. Status akhir AirPay tetap diperiksa\./);
assert.match(ui, /renderCart\(\);[\s\S]*?renderPlans\(\);/);
assert.match(membership, /aryanzz_device_lock/);
assert.match(membership, /auth_device_lock_accounts/);
assert.doesNotMatch(membership, /poketo\.id/i);
assert.match(membership, /statusVerification: "webhook-and-server-side-polling"/);
assert.match(worker, /env\.MEMBERSHIP_STORE/);
assert.match(worker, /signedAirPayWebhook/);
assert.match(wrangler, /name = "MEMBERSHIP_STORE"/);
assert.match(html, /id="membership"/);
assert.match(html, /data-nav="membership"/);
assert.match(html, /membership-ui\.js/);
assert.match(ui, /\/api\/membership\/orders\/status/);
assert.match(ui, /waitForGuestIdentity/);
assert.match(html, /DANA/);
assert.match(html, /GoPay/);
assert.match(html, /LinkAja/);
assert.match(navigation, /candidate\.dataset\.membershipMin/);
assert.match(navigation, /!membership\|\|!membership\.canAccess/);

function aryHtmlSection(source) {
  const start = source.indexOf('id="membership"');
  const end = source.indexOf('id="members"', start);
  return start >= 0 && end > start ? source.slice(start, end) : "";
}

assert.match(aryHtmlSection(html), /id="membershipCart"/);
assert.doesNotMatch(html.slice(0, html.indexOf('id="membership"')), /id="membershipCart"/);
assert.match(html, /data-membership-min="pro"/);
assert.match(html, /data-membership-min="ultra"/);
assert.match(html, /data-membership-min="max"/);

assert.match(membership,/error\.code = blocked \? "AIRPAY_MERCHANT_BLOCKED" : "AIRPAY_API_FORBIDDEN"/,
  "AirPay 403 must distinguish explicit merchant ban from generic API access rejection");
assert.match(ui,/Akses API QRIS AirPay ditolak \(403\)/,
  "UI must explain QRIS permission refusal without inventing a payment");
assert.match(membership,/if \(error\?\.code === "AIRPAY_MERCHANT_BLOCKED"\)/,
  "Only explicitly classified merchant blocks should activate the temporary 2-minute circuit breaker");
assert.match(ui,/supportLink\.hidden = !\(merchantBlocked \|\| apiForbidden \|\| \(rateLimited && state\.rateLimitOrigin !== "provider"\)\)/,
  "Merchant dashboard must stay accessible after AirPay 403 and unconfirmed 429 without Retry-After");
console.log("ARYANZZ AirPay membership smoke tests passed.");
