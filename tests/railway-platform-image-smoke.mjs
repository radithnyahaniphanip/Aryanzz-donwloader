import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const folder="integrations/scrapr-bridge/";
assert.deepEqual(read("server/index.js"),read(folder+"platform-backend/index.mjs"),"The Railway root-directory bundle must stay in sync");
assert.deepEqual(read("server/shazam_recognize.py"),read(folder+"platform-backend/shazam_recognize.py"));
const docker=read(folder+"Dockerfile").toString();
assert.match(docker,/COPY platform-backend\/index\.mjs \.\/platform-backend\/index\.mjs/);
assert.match(docker,/ENV ARYANZZ_UNIFIED_DOWNLOADER=true/);
for(const name of ["express","cors","helmet","express-rate-limit"]){
 assert.ok(JSON.parse(read(folder+"package.json")).dependencies[name],"Dependency must be installed inside the Railway build context: "+name);
}
assert.match(read(folder+"server.cjs").toString(),/await import\("\.\/platform-backend\/index\.mjs"\)/);
console.log("PASS Railway integration-only Docker build context contains the authenticated platform backend and all its runtime dependencies.");
