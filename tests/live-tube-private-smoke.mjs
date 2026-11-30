import assert from "node:assert/strict";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const request=(path,init={})=>fetch(base+path,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000),...init});

for(const path of ["/youtube-app.html","/youtube-app","/youtube-app/"]){
  const response=await request(path);
  assert.equal(response.status,404,"Private Tube landing route must remain unavailable: "+path);
  assert.equal(response.headers.get("location"),null,"Private Tube route must not redirect to a public landing page: "+path);
}
console.log("✔ All ARYANZZ Tube landing-page aliases return 404 without redirects.");

const apk=await request("/api/tube/apk");
assert.equal(apk.status,404,"Public APK proxy must remain disabled");
const apkData=await apk.json();
assert.equal(apkData.available,false);
assert.equal(apkData.reason,"private_development");

const update=await request("/api/tube/update");
assert.equal(update.status,200,"Update endpoint should respond with a safe unavailable status");
const updateData=await update.json();
assert.equal(updateData.available,false,"Public update manifest must never advertise an APK during private development");
assert.equal(updateData.reason,"private_development");

for(const path of ["/youtube-app.html","/youtube-app","/api/tube/apk","/api/tube/update"]){
  const response=await request(path,{method:"HEAD"});
  assert.ok(response.status===404||response.status===200,"Unexpected HEAD status for private Tube route: "+path);
  if(path==="/api/tube/update")assert.equal(response.status,200);
  else assert.equal(response.status,404);
}

const robots=await request("/robots.txt");
assert.equal(robots.status,200);
const robotsText=await robots.text();
assert.match(robotsText,/Disallow: \/youtube-app(?:\.html)?/);
assert.match(robotsText,/Disallow: \/api\//);
console.log("✔ APK, update manifest, HEAD routes and crawler exclusions confirm Tube remains private.");
