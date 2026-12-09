import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../app/src/main/java/app/aryanzz/music/", import.meta.url);
const read = name => readFileSync(new URL(name, root), "utf8");
const main = read("MainActivity.java");
const catalog = read("MusicCatalogRepository.java");
const youtube = read("YouTubeMusicSource.java");
const lyrics = read("LyricsSource.java");
const transforms = read("LyricsTransformSource.java");
const track = read("MusicTrack.java");
const offline = read("MusicOfflineDownloadManager.java");

const section = (source, start, end) => {
  const i = source.indexOf(start);
  const j = source.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, "Missing section: " + start);
  return source.slice(i, j);
};

const search = section(main,
  "private void searchAllSources(String query, boolean discoveryMode)",
  "private boolean shouldDeferVeloraSearchRender");
assert.match(search, /searchYouTubeMusicCatalog/);
assert.match(search, /searchAppleCatalog/);
assert.match(search, /publishCatalogSearchResults/);

assert.match(catalog, /searchYouTubeMusicCatalog\(String query\)/);
assert.match(catalog, /YouTubeMusicSource\.searchCatalog/);
assert.match(catalog, /AppleMusicSource\.search/);
assert.match(youtube, /searchCatalog\(String query, int limit\)/);
assert.match(youtube, /getCollectionTracks\(MusicCollection collection, int limit\)/);
assert.match(youtube, /new MusicCollection/);

const searchUi = section(main, "private LinearLayout buildSearchPage()", "private void addSearchScope(");
assert.match(searchUi, /catalogMetadataResults/);
assert.match(searchUi, /addCollectionRows/);
assert.match(main, /private void addCollectionRows\(/);
assert.match(main, /private void openMusicCollection\(/);
assert.match(main, /YouTubeMusicSource\.getCollectionTracks\(collection, 100\)/);
assert.match(main, /private void publishCatalogSearchResults\(/);
assert.match(main, /catalogMetadataResults\.add\(track\)/);
assert.match(main, /collectionResults\.add\(collection\)/);
assert.match(main, /"youtube_music"\.equals\(track\.source\)/);
const charts = section(main, "private void loadTrending()", "private void publishTrending(");
assert.match(charts, /ShazamSource\.discoverCharts\(20\)/);
assert.match(charts, /AppleMusicSource\.topCharts\(20\)/);
assert.match(charts, /YouTubeMusicSource\.trending\(\)/);
assert.match(main, /private void publishIndonesiaChartCollection\(/);
assert.match(main, /private void publishIndonesiaCharts\(List<MusicTrack> incoming, int generation/);
const discoveryShelf = section(main, "private void addDiscoveryTrackShelf(", "private LinearLayout horizontalTrackCard(");
assert.match(discoveryShelf, /isDiscoveryMetadataTrack\(track\)/);

const playbackGate = section(main,
  "private boolean isNativePlayableTrack(",
  "private boolean isDiscoveryMetadataTrack(");
assert.doesNotMatch(playbackGate, /youtube_music|apple_catalog|shazam_chart/,
  "catalogue metadata must not enter Media3 as a direct stream");

const resolver = section(main,
  "private void resolveCatalogMetadataTrack(",
  "private void loadShazamCharts(");
for (const provider of ["audius", "funkwhale", "jamendo", "ccmixter",
  "openverse", "internet_archive", "wikimedia_commons"]) {
  assert.ok(resolver.includes('"' + provider + '"'), "Missing exact-match resolver provider: " + provider);
}
assert.match(resolver, /findSameTitleProviderTrack/);
assert.match(resolver, /MusicAudioUrlVerifier\.isAccessible/);
assert.match(resolver, /isNativePlayableTrack/);

const importAudio = section(main,
  "private void openAudioPicker()",
  "private void showAddStreamDialog(");
assert.match(importAudio, /setType\("audio\/\*"\)/);
assert.match(importAudio, /MediaMetadataRetriever/);
assert.match(importAudio, /METADATA_KEY_TITLE/);
assert.match(importAudio, /METADATA_KEY_ARTIST/);
assert.match(importAudio, /METADATA_KEY_ALBUM/);
assert.match(importAudio, /getEmbeddedPicture/);
assert.match(importAudio, /saveTrack\(track\)/);
assert.match(offline, /static File download\(/);

const providerLookup = section(lyrics,
  "public static LyricsResult findWithProviders(",
  "private static LyricsResult findBetterLyrics(");
for (const provider of ["Zemer", "BetterLyrics", "LRCLIB", "LyricsPlus",
  "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"]) {
  assert.ok(providerLookup.includes('"' + provider + '"'), "Missing lyrics provider: " + provider);
}
assert.match(lyrics, /parseTtmlLyrics/);
assert.match(lyrics, /parseTimedWords/);
assert.match(lyrics, /parseSyncedLyrics/);
assert.match(transforms, /romanize\(List<String> lines\)/);
assert.match(transforms, /translate\(List<String> lines, String targetLanguage\)/);
assert.match(main, /launchLyricsImport/);
assert.match(main, /importLyricsFromUri/);
assert.match(main, /applyLyricsKaraokeMode/);
assert.match(main, /showLyricsShareStudioDialog/);
assert.match(track, /playableUrl\(\)/);

console.log("Velora catalogue engine: YouTube Music/Apple metadata search, album/artist/playlist browsing, exact-match stream resolution, local MP3 metadata import, offline audio and Auralys lyrics pipeline wiring passed.");
