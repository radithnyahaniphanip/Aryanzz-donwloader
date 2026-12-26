import {inlineReleaseTheme} from "./inline-release-theme.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const read = path => readFileSync(resolve(root, path), "utf8");
const write = (path, content) => writeFileSync(resolve(root, path), content);
const packageJson = JSON.parse(read("package.json"));
const [major, minor, patch] = String(packageJson.version || "2.0.0").split(".").map(value => Number(value) || 0);

let commit = String(process.env.CF_WORKER_BUILD_COMMIT || process.env.GITHUB_SHA || "").trim();
if (!commit) {
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {}
}
if (!/^[0-9a-f]{7,40}$/i.test(commit)) {
  commit = createHash("sha256").update(commit || read("package.json")).digest("hex");
}
const shortCommit = commit.slice(0, 8).toLowerCase();
const version = major + "." + minor + "." + patch + "-preview." + shortCommit;

const workerPath = resolve(root, "src/index.js");
const worker = readFileSync(workerPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
if (worker.includes("__ARYANZZ_VERSION__")) throw new Error("Worker preview build version was not stamped.");
writeFileSync(workerPath, worker);

const wranglerPath = resolve(root, "wrangler.toml");
const wrangler = readFileSync(wranglerPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
if (!wrangler.includes('ARYANZZ_BUILD_VERSION = "' + version + '"\n')) {
  throw new Error("Wrangler preview build version was not generated.");
}
writeFileSync(wranglerPath, wrangler);
write("src/build-version.js",
  'export const BUILD_VERSION = "' + version + '";\n' +
  'export const BUILD_COMMIT = "' + shortCommit + '";\n'
);

const publicRoot = resolve(root, "public");
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}
function stampHtml(path) {
  let html = readFileSync(path, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
  html = html.replace(/((?:src|href)=["']\/[^"']+\.(?:js|css))\?v=[^"']+(["'])/g,
    "$1?v=" + version + "$2");
  html = html.replace(/(serviceWorker\.register\(["']\/sw\.js)\?v=[^"']+(["'])/g,
    "$1?v=" + version + "$2");
  html = inlineReleaseTheme(html, publicRoot);
  writeFileSync(path, html);
}
const htmlFiles = walk(publicRoot).filter(path => path.toLowerCase().endsWith(".html"));
for (const path of htmlFiles) stampHtml(path);

const swPath = resolve(publicRoot, "sw.js");
let sw = readFileSync(swPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
sw = sw.replace(/(["']\/[^"']+\.(?:js|css))\?v=[^"']+(["'])/g, "$1?v=" + version + "$2");
writeFileSync(swPath, sw);

const manifestPath = resolve(publicRoot, "manifest.webmanifest");
const manifest = readFileSync(manifestPath, "utf8").replaceAll("__ARYANZZ_VERSION__", version);
writeFileSync(manifestPath, manifest);

const shellMatch = sw.match(/const SHELL=\[(.*?)\];/s);
if (!shellMatch) throw new Error("Service-worker shell asset list is missing.");
const shellUrls = [...shellMatch[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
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
  const assetPath = resolve(publicRoot, relativePath);
  if (!existsSync(assetPath)) throw new Error("Missing preview update asset: " + assetPath);
  return {
    url,
    name: relativePath.split("/").pop() || "index.html",
    bytes: statSync(assetPath).size,
    sha256: createHash("sha256").update(readFileSync(assetPath)).digest("hex")
  };
});
const totalBytes = releaseFiles.reduce((sum, file) => sum + file.bytes, 0);
writeFileSync(resolve(publicRoot, "release.json"), JSON.stringify({
  name: "ARYANZZ",
  release: packageJson.release || "V2",
  releaseName: "Private Preview",
  version: packageJson.release || "V2",
  publicVersion: packageJson.release || "V2",
  buildId: version,
  commit: shortCommit,
  builtAt: new Date().toISOString(),
  preview: true
}, null, 2) + "\n");
writeFileSync(resolve(publicRoot, "release-manifest.json"), JSON.stringify({
  name: "ARYANZZ",
  buildId: version,
  totalBytes,
  files: releaseFiles
}, null, 2) + "\n");

const requiredFiles = [workerPath, wranglerPath, swPath, manifestPath, ...htmlFiles];
for (const path of requiredFiles) {
  if (readFileSync(path, "utf8").includes("__ARYANZZ_VERSION__")) {
    throw new Error("Unresolved preview version placeholder in " + path);
  }
}
console.log("[ARYANZZ] Private preview assets stamped with " + version +
  "; " + htmlFiles.length + " HTML pages and " + releaseFiles.length + " shell assets verified.");
