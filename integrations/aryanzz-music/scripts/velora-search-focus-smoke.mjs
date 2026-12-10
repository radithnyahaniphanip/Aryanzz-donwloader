import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/MainActivity.java", import.meta.url), "utf8");
assert.match(src, /activeVeloraSearchInput = null;\s*veloraSearchRenderDeferred = false;\s*pageHost.removeAllViews\(\);/u);
assert.match(src, /if \(BuildConfig.VELORA_STANDALONE\) \{\s*activeVeloraSearchInput = query;\s*query.setOnFocusChangeListener/u);
assert.match(src, /if \(!veloraSearchRenderDeferred \|\| activeVeloraSearchInput != query[\s\S]{0,170}shouldDeferVeloraSearchRender\(\)\) return;/u);
assert.match(src, /input\.isAttachedToWindow\(\)\s*&& SearchInputRefreshPolicy.shouldDefer\(input.hasFocus\(\), searchQuery, input.getText\(\).toString\(\)\)/u);
const publish = src.slice(src.indexOf("    private void publishSearchResults("));
const stale = publish.indexOf("if (requestId != searchGeneration) return;");
const defer = publish.indexOf("boolean deferSearchRender =");
const account = publish.indexOf("completedSources[0]++;");
const render = publish.indexOf("if (deferSearchRender)");
assert.ok(stale >= 0 && stale < defer && defer < account && account < render,
    "Request generation check and source accounting must not move behind the UI gate");
assert.match(publish, /if \(deferSearchRender\) \{[\s\S]{0,300}veloraSearchRenderDeferred = true;\s*\} else if \(searchVisible\) \{\s*refreshCurrentPagePreservingScroll\(\);/u);
console.log("PASS: Velora UI defers async replacement without bypassing stale-generation/accounting checks");

assert.doesNotMatch(src, /VeloraRecordingMetadata|addVeloraReferenceResults|Rujukan:/u);
assert.match(src, /\(!compactSearch \|\| isVeloraAuthorizedSearchAudio\(track\)/u);
console.log("PASS: Cari surfaces only tracks that pass the authorized native audio gate");
