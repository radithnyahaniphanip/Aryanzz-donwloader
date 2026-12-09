import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const root="integrations/aryanzz-music/";
const source=read(root+"app/src/main/java/app/aryanzz/music/YouTubeMusicSource.java");
const track=read(root+"app/src/main/java/app/aryanzz/music/MusicTrack.java");
const main=read(root+"app/src/main/java/app/aryanzz/music/MainActivity.java");
const manifest=read(root+"app/src/main/AndroidManifest.xml");
const player=read(root+"app/src/main/java/app/aryanzz/music/InAppOfficialPlayerActivity.java");
const verifier=read(root+"app/src/main/java/app/aryanzz/music/MusicAudioUrlVerifier.java");
const readme=read(root+"README.md");

assert.ok(source.includes("YouTube Music metadata-only discovery adapter")
  &&source.includes("/youtubei/v1/search")
  &&source.includes("public static List<MusicTrack> searchSongs"),
  "Velora must query YouTube Music catalogue metadata for song discovery.");
assert.ok(source.includes("Innertube web endpoint is not a public or stable API")
  &&!source.includes("googlevideo.com")
  &&!source.includes("signatureCipher"),
  "YouTube Music discovery must be labelled best-effort and must not extract audio.");
assert.ok(main.includes("YouTubeMusicSource.searchSongs(normalizedQuery, 30)")
  &&main.includes("publishSearchResults(requestId, normalizedQuery, useDiscoveryMode, tracks, completedSources)"),
  "The live Velora search path must actually query and publish YouTube Music results.");
assert.ok(main.includes("private boolean isOfficialPlayerTrack")
  &&main.includes('"youtube_music".equals(track.source)')
  &&main.includes("verifiedTracks.addAll(officialPlayerCandidates)"),
  "Metadata-only YouTube results must bypass direct-audio URL verification without being mislabeled as native Media3 audio.");
assert.ok(main.includes("private boolean isDisplayableTrack")
  &&main.includes("return isNativePlayableTrack(track) || isOfficialPlayerTrack(track);")
  &&main.includes("openOfficialPlayer(track)")
  &&main.includes("InAppOfficialPlayerActivity.resolveTrackUrl"),
  "YouTube catalogue rows must remain visible and open the in-app official player.");
assert.ok(!main.includes('|| "youtube_music".equals(source)')
  &&!main.includes('|| "youtube_music".equals(track.source)'),
  "YouTube metadata must not be inserted into the native Media3 playback queue.");
assert.ok(manifest.includes('android:name=".InAppOfficialPlayerActivity"')
  &&manifest.includes('android:exported="false"'),
  "The embedded provider player must be a non-exported in-app Activity.");
assert.ok(player.includes("youtube-nocookie.com/embed/")
  &&player.includes("playsinline=1&controls=1&rel=0")
  &&player.includes("setMediaPlaybackRequiresUserGesture(true)")
  &&player.includes("MIXED_CONTENT_NEVER_ALLOW"),
  "Playback must use YouTube's visible official embedded player with user gesture and strict HTTPS settings.");
assert.ok(player.includes("setAllowFileAccess(false)")
  &&player.includes("setAllowContentAccess(false)")
  &&player.includes("Unduhan dari pemutar resmi dinonaktifkan."),
  "The WebView must disable file access and downloads.");
assert.ok(track.includes("return streamUrl;")
  &&!track.includes("googlevideo.com")
  &&!verifier.includes("youtube_music"),
  "No private YouTube audio stream may enter the native audio URL resolver.");
assert.ok(readme.includes("not a public, stable YouTube Music API")
  &&readme.includes("does not provide background audio-only playback"),
  "The user-facing technical notes must state the catalogue and playback limits.");

console.log("PASS Velora YouTube Music discovery is wired to the visible official in-app player; no audio extraction or provider downloads.");
