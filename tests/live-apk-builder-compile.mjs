import assert from "node:assert/strict";

// This is a one-time read-only QA of build infrastructure except for creating
// short-lived test APK jobs. No real accounts, credentials, or payments used.
const origin = "https://aryanzz-donwloader.aryanz.workers.dev";
const iconBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9TZ0YAAAAASUVORK5CYII=";
const cases = [
  {
    language: "html",
    appName: "ARYANZZ HTML QA",
    packageName: "app.aryanzz.qahtml",
    source: '<!doctype html><html lang="id"><meta charset="utf-8"><body style="color:white;background:#092340"><h1>ARYANZZ QA HTML</h1><button onclick="alert(123)">Test</button></body></html>',
  },
  {
    language: "java",
    appName: "ARYANZZ Java QA",
    packageName: "app.aryanzz.qajava",
    source: [
      "package app.aryanzz.qajava;",
      "import android.app.Activity;",
      "import android.os.Bundle;",
      "import android.widget.TextView;",
      "public class MainActivity extends Activity {",
      "  @Override public void onCreate(Bundle saved) {",
      "    super.onCreate(saved);",
      "    TextView label = new TextView(this);",
      '    label.setText("ARYANZZ QA Java");',
      "    label.setTextSize(22);",
      "    setContentView(label);",
      "  }",
      "}",
    ].join("\n"),
  },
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
  assert.ok(bytes.length > 20000, "APK suspiciously small, " + bytes.length + " bytes");
  assert.equal(bytes.subarray(0,4).toString("hex"), "504b0304",
    "APK must be a real ZIP-based Android package");
  assert.ok(bytes.includes(Buffer.from("AndroidManifest.xml")), "Missing AndroidManifest.xml");
  assert.ok(bytes.includes(Buffer.from("classes.dex")), "Missing classes.dex bytecode");
  assert.ok(bytes.includes(Buffer.from("resources.arsc")), "Missing compiled Android resources");
  console.log("SUCCESS: "+item.language+" APK signed debug artifact retrieved, bytes="+bytes.length);
}
console.log("PASS: end-to-end HTML and Java APK compilation and download through production ARYANZZ Cloudflare Worker.");
