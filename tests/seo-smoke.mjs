import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ORIGIN = "https://aryanzz-donwloader.aryanz.workers.dev";
const OLD_ORIGIN = "https://aryanzz-donwloader.radithnyahaniphanip.workers.dev";
const home = readFileSync("public/index.html", "utf8");
const guide = readFileSync("public/panduan.html", "utf8");
const video = readFileSync("public/download-video.html", "utf8");
const mp3 = readFileSync("public/download-mp3.html", "utf8");
const image = readFileSync("public/download-gambar.html", "utf8");
const youtubeApp = readFileSync("public/youtube-app.html", "utf8");
const youtubePrivacy = readFileSync("public/aryanzz-tube-privacy.html", "utf8");
const sitemap = readFileSync("public/sitemap.xml", "utf8");
const sitemapTxt = readFileSync("public/sitemap.txt", "utf8");
const robots = readFileSync("public/robots.txt", "utf8");
const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const serviceWorker = readFileSync("public/sw.js", "utf8");
const worker = readFileSync("src/index.js", "utf8");

function meta(html, key, attribute = "name") {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp('<meta[^>]+\\b' + attribute + '="' + escaped + '"[^>]+content="([^"]*)"', "i"));
  return match?.[1] ?? "";
}
function canonical(html) {
  return html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1] ?? "";
}
function title(html) {
  return html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
}
function jsonLd(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map(match => JSON.parse(match[1]));
}

assert.equal(canonical(home), ORIGIN + "/", "Homepage canonical must use the official production origin");
assert.match(title(home), /ARYANZZ Downloader V2|ARYANZZ Downloader/i);
assert.ok(title(home).length >= 45 && title(home).length <= 65, "Homepage title should be concise");
assert.equal(meta(home, "application-name"), "ARYANZZ");
assert.equal(meta(home, "apple-mobile-web-app-title"), "ARYANZZ");
assert.equal(meta(home, "og:site_name", "property"), "ARYANZZ");
assert.ok(home.includes('rel="icon" type="image/svg+xml" href="/favicon.svg'), "Google and browsers receive the custom ARYANZZ SVG favicon");
const homeDescription = meta(home, "description");
assert.ok(homeDescription.length >= 120 && homeDescription.length <= 165, "Homepage meta description should be a useful search snippet");
assert.ok(home.includes('class="ary-v1-hero-title"')&&home.includes("Semua berawal")&&home.includes("dari satu tautan"),"Homepage must display the approved V2 hero headline.");
assert.ok(home.includes('href="/panduan"'), "Homepage should link to the general guide");
assert.ok(home.includes('href="/youtube-app.html"')&&home.includes("Aplikasi Android")&&!home.includes("Dalam tahap perbaikan dan penyempurnaan"), "Homepage should link to the live ARYANZZ Tube app page instead of a maintenance placeholder");
assert.ok(youtubeApp.includes('<html lang="id" translate="no" class="notranslate">')&&youtubeApp.includes('<meta name="google" content="notranslate">'), "Tube landing page must preserve Indonesian labels from browser auto-translation.");
assert.ok(youtubeApp.includes('id="releaseVersion"')&&youtubeApp.includes('fetch("/api/tube/update"')&&youtubeApp.includes('id="downloadApk"'), "Tube landing page must display and use the latest official release metadata.");
assert.ok(youtubeApp.includes('href="/api/tube/apk"') && youtubeApp.includes('download.href=fallback'), "Tube landing page must keep a same-origin safe APK fallback URL without exposing direct GitHub navigation.");
for (const path of ["/download-video", "/download-mp3", "/download-gambar"]) {
  assert.ok(home.includes('href="' + path + '"'), "Homepage should link to " + path);
}
assert.ok(meta(home, "robots").includes("index,follow"));
assert.ok(meta(home, "og:image:alt", "property"), "Homepage social image should have descriptive alt text");

const homeSchemas = jsonLd(home).flatMap(schema => schema["@graph"] ?? [schema]);
const websiteSchema = homeSchemas.find(schema => schema["@type"] === "WebSite");
assert.ok(websiteSchema, "Homepage WebSite schema is required");
assert.equal(websiteSchema.name, "ARYANZZ");
assert.equal(websiteSchema.alternateName, "ARYANZZ Downloader");
const appSchema = homeSchemas.find(schema => schema["@type"] === "SoftwareApplication");
assert.ok(appSchema, "SoftwareApplication schema is required");
assert.equal(appSchema.softwareVersion, "V2");
assert.equal(appSchema.isAccessibleForFree, true);
assert.ok(Array.isArray(appSchema.featureList) && appSchema.featureList.length >= 4);

assert.equal(canonical(guide), ORIGIN + "/panduan", "Guide canonical must use the official production origin");
assert.match(title(guide), /Panduan ARYANZZ Downloader/i);
const guideDescriptionValue = meta(guide, "description");
assert.ok(guideDescriptionValue.length >= 120 && guideDescriptionValue.length <= 170);
assert.equal((guide.match(/<h1\b/gi) ?? []).length, 1);
const guideSchemas = jsonLd(guide).flatMap(schema => schema["@graph"] ?? [schema]);
assert.ok(guideSchemas.some(schema => schema["@type"] === "BreadcrumbList"));
const faq = guideSchemas.find(schema => schema["@type"] === "FAQPage");
assert.ok(faq && faq.mainEntity.length >= 6, "General guide FAQ schema is required");
for (const item of faq.mainEntity) {
  assert.ok(guide.includes(item.name), "FAQ question must also be visible: " + item.name);
  assert.ok(item.acceptedAnswer?.text?.length > 30);
}
for (const path of ["/download-video", "/download-mp3", "/download-gambar"]) {
  assert.ok(guide.includes('href="' + path + '"'), "General guide should link to " + path);
}

const landingPages = [
  { html: video, path: "/download-video", phrase: "Download Video Online", related: ["/download-mp3", "/download-gambar"] },
  { html: mp3, path: "/download-mp3", phrase: "Download Audio MP3", related: ["/download-video", "/download-gambar"] },
  { html: image, path: "/download-gambar", phrase: "Download Gambar Online", related: ["/download-video", "/download-mp3"] }
];
for (const page of landingPages) {
  assert.equal(canonical(page.html), ORIGIN + page.path, page.path + " canonical must match the clean public URL");
  assert.ok(title(page.html).length >= 35 && title(page.html).length <= 65, page.path + " title should be concise");
  const description = meta(page.html, "description");
  assert.ok(description.length >= 120 && description.length <= 170, page.path + " needs a unique useful description");
  assert.ok(meta(page.html, "robots").includes("index,follow"));
  assert.equal((page.html.match(/<h1\b/gi) ?? []).length, 1, page.path + " must have one primary heading");
  assert.ok(page.html.includes(page.phrase), page.path + " must use its primary search phrase naturally");
  assert.ok(page.html.includes('href="/#home"'), page.path + " must link to the working downloader");
  assert.ok(page.html.includes('href="/panduan"'), page.path + " must link to the general guide");
  for (const relatedPath of page.related) {
    assert.ok(page.html.includes('href="' + relatedPath + '"'), page.path + " should link to related media guides");
  }
  const schemas = jsonLd(page.html).flatMap(schema => schema["@graph"] ?? [schema]);
  assert.ok(schemas.some(schema => schema["@type"] === "WebPage"), page.path + " WebPage schema is required");
  assert.ok(schemas.some(schema => schema["@type"] === "BreadcrumbList"), page.path + " breadcrumb schema is required");
  assert.ok((page.html.match(/<details>/g) ?? []).length >= 4, page.path + " should include useful visible FAQs");
}

const expectedUrls = [ORIGIN + "/", ORIGIN + "/panduan", ORIGIN + "/download-video", ORIGIN + "/download-mp3", ORIGIN + "/download-gambar", ORIGIN + "/youtube-app.html"];
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.deepEqual(sitemapUrls, expectedUrls, "Static sitemap must list every public SEO page");
for (const url of expectedUrls) assert.ok(sitemapTxt.includes(url), "Text sitemap must include " + url);
assert.ok(robots.includes("Disallow: /api/"));
assert.ok(robots.includes("Sitemap: " + ORIGIN + "/sitemap.xml"));

assert.equal(canonical(youtubeApp), ORIGIN + "/youtube-app.html", "YouTube app page canonical must use the production origin");
assert.match(title(youtubeApp), /ARYANZZ Tube/i);
assert.equal((youtubeApp.match(/<h1/gi) ?? []).length, 1, "ARYANZZ Tube page must have one primary heading");
assert.ok(youtubeApp.includes("github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/latest/download/aryanzz-tube.apk"), "ARYANZZ Tube page must link directly to the latest published APK asset");
assert.ok(youtubeApp.includes(">↓ Unduh APK terbaru</a>") && !youtubeApp.includes("preview"), "ARYANZZ Tube page must label the public build as the final APK");
assert.ok(youtubeApp.includes('class="feature"') && youtubeApp.includes("Anime &amp; Donghua") && youtubeApp.includes("Koleksi &amp; riwayat") && youtubeApp.includes("Shiro AI"), "ARYANZZ Tube landing page must describe the real app sections including Shiro AI");
assert.ok(!youtubeApp.includes('class="device"') && !youtubeApp.includes("Kebijakan Privasi"), "ARYANZZ Tube landing page must not show a fake phone preview or duplicate the privacy policy");
assert.ok(youtubePrivacy.includes("youtube.readonly"), "ARYANZZ Tube privacy policy must disclose its limited YouTube account scope");
assert.ok(/tidak meminta izin kamera, mikrofon, kontak, lokasi/i.test(youtubePrivacy), "ARYANZZ Tube privacy policy must disclose sensitive permissions it does not request");
assert.ok(youtubePrivacy.includes("bingkai avatar") && youtubePrivacy.includes("Catatan pribadi"), "ARYANZZ Tube privacy policy must describe device-side personalization data");
assert.ok(youtubePrivacy.includes("Iklan YouTube dapat ditampilkan oleh pemutar resmi"), "ARYANZZ Tube privacy policy must be transparent that official YouTube ads may appear");
assert.ok(youtubePrivacy.includes("/youtube-app.html"), "ARYANZZ Tube privacy policy must link back to the app page");
assert.ok(!youtubeApp.includes("LibreTube") && !youtubeApp.includes("f-droid.org"), "ARYANZZ Tube page must not advertise a third-party APK");
assert.equal(manifest.lang, "id-ID");
assert.ok(manifest.description.includes("video, audio, dan gambar"));
for (const path of ["/panduan", "/download-video", "/download-mp3", "/download-gambar"]) {
  assert.ok(serviceWorker.includes('"' + path + '"'), "PWA shell should include " + path);
}

const sitemapStart = worker.indexOf('if(url.pathname==="/sitemap.xml"');
const sitemapEnd = worker.indexOf('if(url.pathname==="/sitemap.txt"', sitemapStart);
const sitemapRoute = worker.slice(sitemapStart, sitemapEnd);
assert.ok(sitemapStart >= 0 && sitemapEnd > sitemapStart, "Worker must expose a dedicated XML sitemap route");
for (const path of ["/", "/panduan", "/download-video", "/download-mp3", "/download-gambar", "/youtube-app.html"]) {
  assert.ok(sitemapRoute.includes('"' + path + '"'), "Worker-generated sitemap must include " + path);
}
assert.ok(sitemapRoute.includes("?>\\n<urlset"), "Worker sitemap must use real newline escapes");
assert.ok(!sitemapRoute.includes("?>\\\\n<urlset"), "Worker sitemap must not emit literal backslash-n text");
const robotsStart = worker.indexOf('if(url.pathname==="/robots.txt"');
const robotsEnd = worker.indexOf('if(request.method==="OPTIONS"', robotsStart);
const robotsRoute = worker.slice(robotsStart, robotsEnd);
assert.ok(robotsRoute.includes("User-agent: *\\nAllow: /"), "Worker robots response must use newline escapes");
assert.ok(!robotsRoute.includes("User-agent: *\\\\n"), "Worker robots response must not emit literal backslash-n text");

for (const [name, content] of [["homepage",home],["guide",guide],["video page",video],["MP3 page",mp3],["image page",image],["YouTube app page",youtubeApp],["sitemap",sitemap],["sitemap text",sitemapTxt],["robots",robots],["manifest",JSON.stringify(manifest)]]) {
  assert.ok(!content.includes(OLD_ORIGIN), name + " must not advertise the retired production origin");
}

console.log("SEO smoke test passed: homepage, guide and media landing pages, YouTube app page, canonical metadata, structured data, internal links, XML/text sitemap, robots, manifest, and PWA shell.");
