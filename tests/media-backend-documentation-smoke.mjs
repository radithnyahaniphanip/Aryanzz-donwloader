import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=async path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [readme,render,docker,packageJson,server,worker,legacy]=await Promise.all([
  read("README.md"),read("render.yaml"),read("Dockerfile"),read("package.json"),
  read("server/index.js"),read("src/index.js"),read("integrations/scrapr-bridge/README.md")
]);
const pkg=JSON.parse(packageJson);
assert.ok(readme.toLowerCase().includes("optional self-hosted backend")&&readme.includes("not considered live merely because the blueprint exists"),
  "Documentation must distinguish optional backend code from a deployed, verified backend.");
assert.ok(readme.includes("Render")&&readme.includes("Railway is not part of this architecture"),
  "V2 docs must describe Render as the optional backend and must not imply Railway is required.");
assert.ok(readme.includes("same-origin `GET /api/download`")&&readme.includes("Download only content you own or are authorized to save."),
  "Docs must explain the browser download handoff and permitted-use boundary.");
assert.match(render,/runtime:\s*docker/);
assert.match(render,/plan:\s*free/,"The staging blueprint must not silently select a paid Render plan.");
assert.match(render,/healthCheckPath:\s*\/api\/health/);
assert.match(render,/key:\s*PLATFORM_API_TOKEN[\s\S]*?sync:\s*false/,"Backend token must be supplied as a secret, not committed.");
assert.match(docker,/ffmpeg/);
assert.match(docker,/yt-dlp/);
assert.equal(pkg.scripts.start,"node server/index.js");
assert.ok(server.includes('app.get("/api/health"')&&server.includes('app.post("/api/info"')&&server.includes('app.get("/api/download"')),
  "The extraction backend must expose health, metadata preflight and file streaming routes.");
assert.ok(server.includes("PLATFORM_API_TOKEN")&&server.includes("requirePlatformToken"),
  "All extraction endpoints must be protected by the private backend token.");
assert.ok(worker.includes('url.pathname==="/api/download"&&request.method==="GET"')&&worker.includes("PLATFORM_API_ORIGIN")&&worker.includes("PLATFORM_API_TOKEN"),
  "Cloudflare Worker must proxy the self-hosted stream without exposing the backend token to the browser.");
assert.ok(legacy.includes("disabled by default")&&legacy.includes("SCRAPR_BRIDGE_ENABLED=true"),
  "Legacy Scrapr bridge must remain disabled unless explicitly enabled.");
console.log("PASS V2 backend documentation: optional Render blueprint, private token, yt-dlp/FFmpeg stream, same-origin Worker handoff, legacy bridge off.");
