import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
const path=p=>new URL("../"+p,import.meta.url);
const read=p=>readFileSync(path(p),"utf8");
for(const file of [
 "public/site-ads.js","public/site-ads.css",
 "docs/ADSENSE_MEMBERSHIP_ADFREE_SETUP.md",
 "tests/ad-cadence-smoke.mjs","tests/ads-entitlement-smoke.mjs"
]){
 assert.equal(existsSync(path(file)),false,"Removed advertising source should not exist: "+file);
}
const html=read("public/index.html"),sw=read("public/sw.js");
const worker=read("src/index.js"),membership=read("src/membership-store.js");
const ui=read("public/membership-ui.js"),privacy=read("public/privacy-controls.js");
const wrangler=read("wrangler.toml"),pkg=JSON.parse(read("package.json"));
const notice=read("public/notifications.js"),notes=JSON.parse(read("public/release-notes.json"));
for(const [name,source] of Object.entries({html,sw,worker,membership,ui,privacy,wrangler})){
 assert.doesNotMatch(source,/adsense|adsbygoogle|pagead2\.googlesyndication|site-ads|support-promo|adFreeForever|ads-entitlement|ADSENSE_|aryPrivacyHideAds|aryAdsDismissControl|adfree-grants|adFreeForeverPeriods|\/ads\.txt|\/api\/ads\/config/i,name+" should not contain advertising integrations");
}
assert.doesNotMatch(pkg.scripts["test:release"],/ad-cadence|ads-entitlement|site-ads/);
assert.ok(notes.notes.some(note=>note.id==="v2-20261122-site-ads-removed-completely"),
 "The new release should announce removal of advertising");
for(const oldId of ["v2-20261122-progressive-ad-display-2-to-180","v2-20261122-ads-three-hours-permanent-membership","v2-20261122-support-promo"]){
 assert.equal(notes.notes.some(note=>note.id===oldId),false,"Superseded ad update is no longer served");
 assert.ok(notice.includes(oldId),"Previously displayed ad notice can be purged locally");
}
for(const plan of ["starter","pro","ultra","max"]){
 assert.match(membership,new RegExp('id: "'+plan+'"'),"Preserve existing Membership plan "+plan);
}
assert.match(membership,/yearlyPrice: 1700000/,"Keep owner-approved Max yearly price");
assert.match(membership,/monthlyPrice: 469000/,"Keep owner-approved Max monthly price");
assert.match(membership,/async activateMembership\(order, paymentData/,"Keep verified payment activation");
assert.match(membership,/await this\.ctx\.storage\.put\("order:" \+ order\.id, order\)/,"Retain paid order storage");
assert.match(html,/\/membership-ui\.js/,"Membership user interface remains available");
assert.match(html,/\/privacy-controls\.js/,"Privacy security controls remain available");
assert.match(html,/\/notifications\.js/,"Notification center remains available");
console.log("ARYANZZ V2 has no advertising UI, network loader, routes or Membership ad-perk claims; core services and paid records remain intact.");