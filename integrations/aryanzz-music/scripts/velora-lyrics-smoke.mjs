import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/MainActivity.java", import.meta.url), "utf8");
const source = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/LyricsSource.java", import.meta.url), "utf8");
const section = (start, end) => {
  const i = main.indexOf(start), j = main.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return main.slice(i, j);
};
const action = section("private void showLyrics()", "private static final class VeloraLyricsRequest");
assert.ok(action.indexOf("parseSyncedLyrics(saved)") < action.indexOf("startVeloraLyricsLookup(track, true)"));
assert.match(action, /if \(BuildConfig\.VELORA_STANDALONE\) startVeloraLyricsLookup\(track, true\);\s+else lookupCatalogLyrics\(track, false\)/);
const lookup = section("private void startVeloraLyricsLookup", "private void lookupCatalogLyrics");
assert.match(lookup, /showVeloraLyricsStatus\(dialog, track, "Mencari lirik…"[\s\S]*request\.task = veloraLyricsIo\.submit/);
assert.match(lookup, /postDelayed\(request\.timeout, 24000L\)/);
assert.match(lookup, /if \(request != veloraLyricsRequest\) return;[\s\S]*!isCurrentLyricsRecording\(request\.track\)/);
assert.match(lookup, /request\.key\.equals\(veloraLyricsScreenKey\)/);
assert.match(lookup, /!request\.key\.equals\(veloraLyricsKey\(request\.track, getEnabledLyricsProviders\(\)\)\)/);
assert.match(lookup, /"Lirik belum ditemukan"/);
assert.match(lookup, /"Sumber lirik nonaktif"/);
assert.match(main, /request\.task\.cancel\(true\)/);
assert.match(main, /"Lirik asli · tersinkron"[\s\S]*"Lirik asli · tanpa sinkron"/);
assert.match(main, /"Cuplikan bertimestamp"/);
assert.match(main, /setAccessibilityLiveRegion\(View\.ACCESSIBILITY_LIVE_REGION_POLITE\)/);
assert.match(source, /Thread\.currentThread\(\)\.isInterrupted\(\)/);
const auto = section("private void maybeStartAutomaticAiLyrics", "private void continueAiLyricsAfterConsent");
assert.match(auto, /BuildConfig\.VELORA_STANDALONE[\s\S]*startVeloraLyricsLookup\(track, false\)[\s\S]*return;[\s\S]*lookupCatalogLyrics\(track, true\)/);
console.log("Velora lyrics: isolated screen, exact request/screen identity, bounded/cancellable source lookup and honest timestamp labels");
