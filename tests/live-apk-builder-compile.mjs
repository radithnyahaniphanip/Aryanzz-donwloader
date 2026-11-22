import assert from "node:assert/strict";

// Verify HTML APK on Chaquopy-enabled Railway after single-JVM Gradle permissions fix.
// This is a one-time read-only QA of build infrastructure except for creating
// short-lived test APK jobs. No real accounts, credentials, or payments used.
const origin = "https://aryanzz-donwloader.aryanz.workers.dev";
const iconBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9TZ0YAAAAASUVORK5CYII=";
const cases = [
  {
    language: "html",
    appName: "ARYANZZ HTML Runtime QA",
    packageName: "app.aryanzz.qaruntime",
    source: '<!doctype html><html lang="id"><body><h1>Runtime Check</h1></body></html>'
  },
  {
    language: "python",
    appName: "ARYANZZ Python Runtime QA",
    packageName: "app.aryanzz.qapython",
    source: 'def main():\n    print("ARYANZZ QA Python")\n    print("Berhasil")\n\nif __name__ == "__main__":\n    main()\n'
  }
];

async function request(path, options = {}) {
  const response = await fetch(origin + path, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: { "cache-control": "no-store", ...(options.headers || {}) },
  });
  return response;
}
const configResponse = await request("/api/apk-builder/config");
assert.equal(configResponse.status, 200, "Builder config endpoint failed");
const config = await configResponse.json();
assert.equal(config.enabled, true, "Builder is disabled in public ARYANZZ Worker");
assert.equal(config.platform, "android-sdk", "Builder must use real Android SDK");
assert.ok(config.languages?.includes("python"),"Runtime Chaquopy Python 3.11 must be advertised by live compiler");
console.log("Compiler connected:", config.platform);

for (const item of cases) {
  const body = {
    ...item,
    versionName: "1.0.0",
    versionCode: 1,
    minSdk: 26,
    internet: false,
    iconBase64
  };
  const response = await request("/api/apk-builder/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const started = await response.json().catch(() => ({}));
  assert.equal(response.status, 202,
    "Compile request refused: " + item.language + " " + JSON.stringify(started));
  assert.match(String(started.jobId), /^[0-9a-f-]{36}$/i);
  console.log("Build job accepted:", item.language, started.jobId);

  let completed = null, lastPercent = -1, prevState = "";
  for (let attempt = 0; attempt < 100; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 3500));
    const statusResponse = await request("/api/apk-builder/build/" + started.jobId);
    const info = await statusResponse.json().catch(() => ({}));
    assert.equal(statusResponse.status, 200, "Build state endpoint error");
    if(info.percent !== lastPercent || info.state !== prevState) {
      console.log(item.language + ": " + info.percent + "% [" + info.state + "] " + (info.message || ""));
      lastPercent = info.percent;
      prevState = info.state;
    }
    if(info.state === "failed")
      throw new Error("Compiler failed for " + item.language + ": " + info.error);
    if(info.state === "completed") { completed = info; break; }
  }
  assert.ok(completed, "Build timed out: " + item.language);
  assert.equal(completed.percent, 100, "Compiler did not reach real 100%");
  assert.match(completed.downloadUrl, /^\/api\/apk-builder\/download\/[0-9a-f-]{36}$/i);

  const apkResponse = await request(completed.downloadUrl);
  assert.equal(apkResponse.status, 200, "APK file unavailable: " + item.language);
  assert.match(apkResponse.headers.get("content-type") || "", /android.package-archive/);
  const bytes = Buffer.from(await apkResponse.arrayBuffer());
  assert.ok(bytes.length > 1024, "APK suspiciously small, " + bytes.length + " bytes");
  assert.equal(bytes.subarray(0,4).toString("hex"), "504b0304",
    "APK must be a real ZIP-based Android package");
  assert.ok(bytes.includes(Buffer.from("AndroidManifest.xml")), "Missing AndroidManifest.xml");
  assert.ok(bytes.includes(Buffer.from("classes.dex")), "Missing classes.dex bytecode");
  assert.ok(bytes.includes(Buffer.from("resources.arsc")), "Missing compiled Android resources");
  console.log("SUCCESS: "+item.language+" APK signed debug artifact retrieved, bytes="+bytes.length);
}
console.log("PASS: end-to-end HTML and Python Chaquopy APK compilation and download from production ARYANZZ.");
