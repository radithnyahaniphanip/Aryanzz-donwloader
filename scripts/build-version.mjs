import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import {buildReleaseNotes} from "./build-release-notes.mjs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const root = process.cwd();
const packagePath = resolve(root, "package.json");
const packageJson = JSON.parse(readFileSync(packagePath, "utf8"));
const publicRelease = String(packageJson.release || "V2").trim() || "V2";
const [major, minor, patch] = String(packageJson.version || "95.0.0").split(".").map(value => Number(value) || 0);

// Production releases must come from the serialized GitHub Actions pipeline.
// Cloudflare's independent build hook can run without GitHub identity and must not
// silently deploy a lower "local" version over a verified production release.
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);
const githubSha = String(process.env.GITHUB_SHA || "").trim();
const isGitHubActionsBuild = process.env.GITHUB_ACTIONS === "true" &&
  Number.isSafeInteger(runNumber) && runNumber > 0 &&
  /^[0-9a-f]{7,40}$/i.test(githubSha);
const allowLocalBuild = process.env.ARYANZZ_ALLOW_LOCAL_BUILD === "1";
if (!isGitHubActionsBuild && !allowLocalBuild) {
  throw new Error("Refusing to create a production release without a verified GitHub Actions build. Use GitHub Actions for production deployment; set ARYANZZ_ALLOW_LOCAL_BUILD=1 only for an intentional local deployment.");
}
// Prepare the changelog using only actual committed product changes.
buildReleaseNotes();
const buildNumber = isGitHubActionsBuild ? runNumber : patch + 1;
const version = major + "." + minor + "." + buildNumber;
packageJson.version = version;
writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + "\n");
const commit = isGitHubActionsBuild ? githubSha.slice(0, 8) : "local";

const workerPath = resolve(root, "src/index.js");
let worker = readFileSync(workerPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
writeFileSync(workerPath, worker);
const wranglerPath = resolve(root, "wrangler.toml");
const wrangler = readFileSync(wranglerPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
if (!wrangler.includes('ARYANZZ_BUILD_VERSION = "' + version + '"\n')) throw new Error("Wrangler build version variable was not generated.");
writeFileSync(wranglerPath, wrangler);
writeFileSync(resolve(root, "src/build-version.js"), 'export const BUILD_VERSION = "' + version + '";\nexport const BUILD_COMMIT = "' + commit + '";\n');

const htmlPath = resolve(root, "public/index.html");
let html = readFileSync(htmlPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
// Every local JS/CSS asset gets the same release query, preventing old browser
// and service-worker caches from mixing assets from different releases.
html = html.replace(/((?:src|href)=["']\/[^"']+\.(?:js|css))\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
html = html.replace(/(serviceWorker\.register\(["']\/sw\.js)\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
writeFileSync(htmlPath, html);

const swPath = resolve(root, "public/sw.js");
let sw = readFileSync(swPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
sw = sw.replace(/(["']\/[^"']+\.(?:js|css))\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
writeFileSync(swPath, sw);

const manifestPath = resolve(root, "public/manifest.webmanifest");
const manifest = readFileSync(manifestPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
writeFileSync(manifestPath, manifest);
writeFileSync(resolve(root, "public/release.json"), JSON.stringify({ name: "ARYANZZ", release: publicRelease, releaseName: "Full Release", version: publicRelease, publicVersion: publicRelease, buildId: version, commit, builtAt: new Date().toISOString() }, null, 2) + "\n");

// Keep Google's homepage recrawl hint aligned with every production release.
// The first sitemap entry is the canonical homepage; other landing pages keep
// their own last-modified dates until their content changes.
const sitemapPath = resolve(root, "public/sitemap.xml");
if (existsSync(sitemapPath)) {
  const sitemap = readFileSync(sitemapPath, "utf8");
  const sitemapDate = new Date().toISOString().slice(0, 10);
  const homeStart = sitemap.indexOf("<url>");
  const homeEnd = sitemap.indexOf("</url>", homeStart);
  if (homeStart >= 0 && homeEnd > homeStart) {
    const homeEntry = sitemap.slice(homeStart, homeEnd);
    const lastmodStart = homeEntry.indexOf("<lastmod>");
    const lastmodEnd = homeEntry.indexOf("</lastmod>", lastmodStart);
    if (lastmodStart >= 0 && lastmodEnd > lastmodStart) {
      const valueStart = lastmodStart + "<lastmod>".length;
      const refreshedHomeEntry = homeEntry.slice(0, valueStart) + sitemapDate + homeEntry.slice(lastmodEnd);
      const refreshedSitemap = sitemap.slice(0, homeStart) + refreshedHomeEntry + sitemap.slice(homeEnd);
      writeFileSync(sitemapPath, refreshedSitemap);
    }
  }
}

const shellMatch = sw.match(/const SHELL=\[(.*?)\];/s);
if (!shellMatch) throw new Error("Service-worker shell asset list is missing.");
const shellUrls = [...shellMatch[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);

// Standalone HTML pages in the offline shell must receive the same release
// version as the homepage. Without this pass, Music can keep requesting the
// literal placeholder asset URL and retain stale CSS/JS after a deployment.
const shellPagePaths = new Set(shellUrls
  .map(url => new URL(url, "https://aryanzz.local").pathname)
  .filter(path => path.endsWith(".html") && path !== "/index.html"));
for (const pathname of shellPagePaths) {
  const assetPath = resolve(root, "public", pathname.replace(/^\\/+/, ""));
  if (!existsSync(assetPath)) throw new Error("Missing shell HTML page: " + assetPath);
  let page = readFileSync(assetPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
  page = page.replace(/((?:src|href)=["']\\/[^"']+\\.(?:js|css))\\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
  page = page.replace(/(serviceWorker\\.register\\(["']\\/sw\\.js)\\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
  writeFileSync(assetPath, page);
}
const shellAliases = new Map([
  ["/", "index.html"],
  ["/panduan", "panduan.html"],
  ["/download-video", "download-video.html"],
  ["/download-mp3", "download-mp3.html"],
  ["/download-gambar", "download-gambar.html"]
]);
const releaseFiles = shellUrls.map(url => {
  const pathname = url.split("?")[0];
  const relativePath = shellAliases.get(pathname) || pathname.replace(/^\/+/, "");
  const assetPath = resolve(root, "public", relativePath);
  if (!existsSync(assetPath)) throw new Error("Missing update asset: " + assetPath);
  return { url, name: relativePath.split("/").pop() || "index.html", bytes: statSync(assetPath).size,
    sha256: createHash("sha256").update(readFileSync(assetPath)).digest("hex") };
});
const totalBytes = releaseFiles.reduce((sum, file) => sum + file.bytes, 0);
writeFileSync(resolve(root, "public/release-manifest.json"), JSON.stringify({
  name: "ARYANZZ",
  buildId: version,
  totalBytes,
  files: releaseFiles
}, null, 2) + "\n");
console.log("[ARYANZZ] Release " + version + " built from commit " + commit + " with " + releaseFiles.length + " update assets (" + (totalBytes / 1048576).toFixed(2) + " MB).");
