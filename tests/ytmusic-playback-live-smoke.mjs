import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const source=read("integrations/aryanzz-music/app/src/main/java/app/aryanzz/music/YouTubeMusicSource.java");
const track=read("integrations/aryanzz-music/app/src/main/java/app/aryanzz/music/MusicTrack.java");
const service=read("integrations/aryanzz-music/app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const main=read("integrations/aryanzz-music/app/src/main/java/app/aryanzz/music/MainActivity.java");
const player=read("integrations/aryanzz-music/app/src/main/java/app/aryanzz/music/InAppOfficialPlayerActivity.java");

assert.ok(source.includes("/youtubei/v1/search")&&source.includes("/youtubei/v1/browse"),
  "YouTube Music catalogue discovery should remain available.");
assert.ok(!source.includes("/youtubei/v1/player")&&!source.includes("googlevideo.com")
  &&!source.includes("racyCheckOk")&&!source.includes("signatureCipher"),
  "The app must not extract YouTube audio streams or work around provider playback controls.");
assert.ok(!track.includes("aryanzz-ytmusic://")&&track.includes("return streamUrl;"),
  "Only an explicit playable stream URL may enter the native audio player.");
assert.ok(!service.includes("ResolvingDataSource")&&!service.includes("resolveStream"),
  "The native playback service must not resolve unofficial YouTube stream URLs.");
assert.ok(main.includes("openOfficialPlayer(track)")
  &&main.includes("InAppOfficialPlayerActivity.resolveTrackUrl")
  &&!main.includes("openExternalUrl(track.sourceUrl)"),
  "Catalogue-only YouTube Music tracks must open the official player inside ARYANZZ, not an external app or browser.");
assert.ok(player.includes("youtube-nocookie.com/embed/")
  &&player.includes("playsinline=1&controls=1&rel=0")
  &&player.includes("setMediaPlaybackRequiresUserGesture(true)"),
  "YouTube music videos must use the visible official embedded player and require user-initiated playback.");
assert.ok(player.includes("isYouTubeWatch(uri)")&&player.includes("embedFromWatch(uri)"),
  "YouTube Music search results opened inside ARYANZZ must be converted to the in-app embedded player.");
assert.ok(player.includes("allowedHost")&&player.includes("MIXED_CONTENT_NEVER_ALLOW")
  &&player.includes("setAllowFileAccess(false)")&&player.includes("setAllowContentAccess(false)"),
  "The in-app player must only navigate to allowlisted HTTPS providers with WebView file access disabled.");
assert.ok(main.includes("openProviderInApp(")
  && main.includes("provider[1] + encoded + provider[2]")
  && main.includes("InAppOfficialPlayerActivity.class"),
  "Provider search chips must remain inside ARYANZZ.");

console.log("PASS YouTube Music catalogue discovery and official embedded playback inside ARYANZZ; no external app handoff, audio extraction or DRM bypass.");
