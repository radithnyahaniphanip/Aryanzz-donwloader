import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/MainActivity.java", import.meta.url), "utf8");
const source = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/LyricsSource.java", import.meta.url), "utf8");
const registry = readFileSync(new URL("../app/src/main/java/app/aryanzz/music/LyricsProviderRegistry.java", import.meta.url), "utf8");
const section = (start, end) => {
  const i = main.indexOf(start), j = main.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return main.slice(i, j);
};
const action = section("private void showLyrics()", "private static final class VeloraLyricsRequest");
assert.ok(action.indexOf("parseSyncedLyrics(saved)") < action.indexOf("startVeloraLyricsLookup(track, true)"));
assert.match(action, /if \(BuildConfig\.VELORA_STANDALONE\) startVeloraLyricsLookup\(track, true\);\s+else lookupCatalogLyrics\(track, false\)/);

const lookup = section("private void startVeloraLyricsLookup", "private void lookupCatalogLyrics");
assert.match(lookup, /showVeloraLyricsStatus\(veloraLyricsScreen, track, VeloraLyricsState\.LOADING\)[\s\S]*request\.task = veloraLyricsIo\.submit/);
assert.match(lookup, /postDelayed\(request\.timeout, 24000L\)/);
assert.match(lookup, /if \(request != veloraLyricsRequest\) return;[\s\S]*!isCurrentLyricsRecording\(request\.track\)/);
assert.match(lookup, /request\.key\.equals\(veloraLyricsScreenKey\)/);
assert.match(lookup, /!request\.key\.equals\(veloraLyricsKey\(request\.track, getVeloraLyricsProviders\(\)\)\)/);
assert.match(lookup, /LyricsSource\.findCatalogLyrics\(track, true\)/);
assert.match(lookup, /refusalOrTemporary\.shouldRetry\(\)/);
assert.doesNotMatch(lookup, /findWithProviders|findWithAi|requestAiLyricsFallback|Coba AI Lyrics/);
assert.match(lookup, /"Lirik belum tersedia"/);
assert.match(lookup, /"Provider lirik nonaktif"/);
assert.match(lookup, /if \(state == VeloraLyricsState\.TEMPORARY\)[\s\S]*startVeloraLyricsLookup\(track, true\)/);

const providers = section("private List<String> getVeloraLyricsProviders()", "private void startVeloraLyricsLookup");
assert.match(providers, /lyricsLrclibEnabled \? Collections\.singletonList\("LRCLIB"\) : Collections\.emptyList\(\)/);
assert.doesNotMatch(providers, /getEnabledLyricsProviders|YouTube|Paxsenix/);
const settings = section("private void showLyricsSettingsDialog()", "private void showLyricsProviderOrderDialog()");
assert.match(settings, /LyricsProviderRegistry\.all\(\)/);
assert.match(settings, /setLyricsProviderEnabled\(providers\.get\(which - 3\)\.id, enabled\)/);
assert.match(main, /LyricsProviderRegistry\.enabledProviders\(lyricsProviderOrder, enabled\)/);
assert.match(main, /LyricsProviderRegistry\.canonicalName\(provider\)/);

const registryIds = ["Zemer", "BetterLyrics", "LRCLIB", "LyricsPlus", "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"];
for (const id of registryIds) {
  assert.ok(registry.includes(`"${id}"`), `registry contains ${id}`);
  assert.ok(source.includes(`case "${id}"`), `lookup adapter contains ${id}`);
}
assert.match(registry, /public static List<String> enabledProviders/);
assert.match(registry, /LinkedHashSet<String>/);

assert.match(source, /ExecutorCompletionService/);
assert.match(source, /DEFAULT_PROVIDER_LOOKUP_BUDGET_MS = 20000L/);
assert.match(source, /LyricsProviderRegistry\.canonicalOrder\(providerOrder\)/);
assert.match(source, /bestQuality >= 3/);
assert.match(source, /findWithProvidersDetailed\(/);
assert.match(source, /if \(status >= 400 && status < 500\)[\s\S]*throw new LyricsException\(status/);
assert.match(source, /candidateTitle\.trim\(\)\.isEmpty\(\)[\s\S]*normalizeLyricsMetadata\(candidateArtist\)/);
assert.match(source, /if \(!error\.shouldRetry\(\) \|\| attempt >= Math\.max\(1, maxAttempts\) - 1\) throw error/);
assert.match(source, /Thread\.currentThread\(\)\.isInterrupted\(\)/);

const legacy = section("private void lookupCatalogLyrics", "private void maybeStartAutomaticAiLyrics");
assert.match(legacy, /LyricsSource\.findWithProviders\(track, getEnabledLyricsProviders\(\)\)/);
assert.match(main, /private void requestAiLyricsFallback\(MusicTrack track, boolean automatic\) \{\s*if \(BuildConfig\.VELORA_STANDALONE\) return;/);
assert.match(main, /request\.task\.cancel\(true\)/);
assert.match(main, /"Lirik asli · tersinkron"[\s\S]*"Lirik asli · tanpa sinkron"/);
assert.match(main, /"Cuplikan bertimestamp"/);
assert.match(main, /!elapsedLabel\.contentEquals\(elapsed\.getText\(\)\)/);
assert.match(main, /setAccessibilityLiveRegion\(View\.ACCESSIBILITY_LIVE_REGION_POLITE\)/);
assert.match(source, /if \(stopOnRefusal\) throw new LyricsException\(status/);
const auto = section("private void maybeStartAutomaticAiLyrics", "private void continueAiLyricsAfterConsent");
assert.match(auto, /BuildConfig\.VELORA_STANDALONE[\s\S]*startVeloraLyricsLookup\(track, false\)[\s\S]*return;[\s\S]*lookupCatalogLyrics\(track, true\)/);
console.log("Velora lyrics: eight-provider registry, saved enable/priority settings, bounded concurrent lookup, strict metadata checks, and cancellable UI state");
