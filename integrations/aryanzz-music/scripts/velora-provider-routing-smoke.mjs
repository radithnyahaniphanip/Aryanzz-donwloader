import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../app/src/main/java/app/aryanzz/music/", import.meta.url);
const read = name => readFileSync(new URL(name, root), "utf8");
const repository = read("MusicCatalogRepository.java");
const capabilities = read("ProviderPlaybackRegistry.java");
const matcher = read("MusicProviderFallbackMatcher.java");
const tests = readFileSync(new URL("../app/src/test/java/app/aryanzz/music/MusicProviderFallbackMatcherTest.java", import.meta.url), "utf8");
const main = read("MainActivity.java");

const providerIds = [
  "audius",
  "funkwhale",
  "ccmixter",
  "jamendo",
  "openverse",
  "internet_archive",
  "wikimedia_commons"
];

for (const id of providerIds) {
  assert.ok(repository.includes(`new FallbackProvider("${id}"`), `fallback registry includes ${id}`);
  assert.ok(capabilities.includes(`new ProviderInfo("${id}"`), `capability registry includes ${id}`);
}
assert.ok(!repository.includes('new FallbackProvider("apple_catalog"'),
  "metadata-only Apple catalogue must never enter native playback fallback");
assert.match(repository, /capability\.mode\s*!=\s*ProviderPlaybackRegistry\.PlaybackMode\.NATIVE_MEDIA3/);
assert.match(repository, /!capability\.isReady\(\)/);
assert.match(repository, /MusicProviderFallbackMatcher\.matches\(original, candidate\)/);
assert.match(repository, /MusicAudioUrlVerifier\.isAccessible\(candidate\)/);

function method(signature) {
  const start = main.indexOf(signature);
  assert.ok(start >= 0, `method exists: ${signature}`);
  const end = main.indexOf("\n    private ", start + signature.length);
  return main.slice(start, end < 0 ? main.length : end);
}
const fallback = method("private void handlePlaybackFallback(");
const chart = method("private void resolveShazamChartTrack(");
assert.match(fallback, /MusicCatalogRepository\.findExactPlayableAlternative\(failedTrack\)/);
assert.match(chart, /MusicCatalogRepository\.findExactPlayableAlternative\(chartTrack\)/);
assert.doesNotMatch(fallback, /findSameTitle|normalizeTrackTitle/);
assert.doesNotMatch(chart, /findSameTitle|normalizeTrackTitle/);

assert.match(matcher, /MAX_DURATION_DELTA_MS\s*=\s*12_000L/);
assert.match(tests, /rejectsSubstringArtistMatches/);
assert.match(tests, /rejectsDifferentRecordingEditOrRemix/);
assert.match(tests, /rejectsDurationMismatchBeyondTwelveSeconds/);
assert.match(repository, /findExactPlayableAlternative\(MusicTrack original\) \{\s*if \(!hasAuthorizedAutomaticFallback\(original\)\) return null;/);
for (const route of [chart, fallback]) {
  assert.match(route, /if \(!MusicCatalogRepository\.hasAuthorizedAutomaticFallback\(/);
  assert.match(route, /deferredPlayback\.attach\(request, io\.submit/);
  assert.match(route, /!deferredPlayback\.finish\(request\)/);
}
assert.match(fallback, /!controller\.getPlayWhenReady\(\)/);
assert.match(main, /onPlayWhenReadyChanged\(boolean playWhenReady, int reason\) \{\s*if \(!playWhenReady\) deferredPlayback\.invalidate\(\);/);
assert.match(main, /onMediaItemTransition\(MediaItem item, int reason\) \{\s*deferredPlayback\.invalidate\(\);/);
assert.match(method("private void togglePlayback("), /deferredPlayback\.invalidate\(\)/);
assert.match(method("private void playTrack("), /deferredPlayback\.invalidate\(\)/);
console.log("Velora provider routing: unverified replacement held, generation checked at playback, and direct routes preserved.");
