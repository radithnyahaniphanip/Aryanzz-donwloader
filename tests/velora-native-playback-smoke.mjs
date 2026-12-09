import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const root="integrations/aryanzz-music/";
const main=read(root+"app/src/main/java/app/aryanzz/music/MainActivity.java");
const track=read(root+"app/src/main/java/app/aryanzz/music/MusicTrack.java");
const service=read(root+"app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const manifest=read(root+"app/src/main/AndroidManifest.xml");
const verifier=read(root+"app/src/main/java/app/aryanzz/music/MusicAudioUrlVerifier.java");
const registry=read(root+"app/src/main/java/app/aryanzz/music/ProviderPlaybackRegistry.java");
const youtube=read(root+"app/src/main/java/app/aryanzz/music/YouTubeMusicSource.java");
const readme=read(root+"README.md");

assert.ok(main.includes("private boolean isDisplayableTrack(MusicTrack track)")
  &&main.includes("return isNativePlayableTrack(track);"),
  "Only native-playable tracks may appear as playable results.");
assert.ok(main.includes("private boolean isNativePlayableTrack(MusicTrack track)")
  &&main.includes("MusicAudioUrlVerifier.filterVerified(tracks)"),
  "Online results must pass direct-media verification before they are shown.");
assert.ok(main.includes("if (isNativePlayableTrack(track)) {")
  &&main.includes("playTrack(track, queue);")
  &&main.includes("controller.setMediaItems(mediaItems, selected, 0L);")
  &&main.includes("controller.prepare();")
  &&main.includes("controller.play();"),
  "Selecting a playable result must start the in-app Media3 queue.");
assert.ok(!main.includes("InAppOfficialPlayerActivity")
  &&!main.includes("WebView")
  &&!main.includes("openOfficialPlayer"),
  "Track playback must not hand off to a website, WebView, or another player Activity.");
assert.ok(manifest.includes('android:name=".MusicPlaybackService"')
  &&manifest.includes("androidx.media3.session.MediaSessionService")
  &&!manifest.includes("InAppOfficialPlayerActivity"),
  "Android playback must be hosted by the app's MediaSessionService only.");
assert.ok(service.includes("extends MediaSessionService")
  &&service.includes("new ExoPlayer.Builder(this, renderers)")
  &&service.includes("new MediaSession.Builder(this, player).build()"),
  "The native background audio engine must be ExoPlayer inside the app.");
assert.ok(track.includes("new MediaItem.Builder().setMediaId(key()).setUri(Uri.parse(playableUrl()))")
  &&track.includes("return streamUrl;"),
  "Media3 must receive the verified direct stream URI, not a browser page.");
assert.ok(verifier.includes("Range")
  &&verifier.includes("isAudioResponse(contentType, prefix, length)")
  &&!verifier.includes("youtube_music"),
  "Only actual audio bytes should pass the bounded stream check.");
assert.ok(registry.includes('new ProviderInfo("youtube_music", "YouTube Music",')
  &&registry.includes("PlaybackMode.DISCOVERY_ONLY,")
  &&registry.includes("Readiness.METADATA_ONLY,")
  &&registry.includes("new ProviderInfo(\"audius\", \"Audius\",")
  &&registry.includes("PlaybackMode.NATIVE_MEDIA3,"),
  "YouTube Music must remain metadata-only while supported direct-stream sources use native Media3.");
assert.ok(youtube.includes("metadata and lyrics lookup only")
  &&!youtube.includes("googlevideo.com")
  &&!youtube.includes("signatureCipher"),
  "YouTube Music must not be used as an extracted audio source.");
assert.ok(readme.includes("does not open YouTube, Spotify, Apple Music, a browser, or an embedded provider website")
  &&readme.includes("native AndroidX Media3 player"),
  "The project documentation must promise in-app native playback, not web playback.");

console.log("PASS Velora plays only verified direct audio through its native Media3 MediaSessionService; no provider app or website handoff.");
