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
assert.ok(!track.includes("aryanzz-ytmusic://")
  && track.includes('return isHttpsUrl(streamUrl) ? streamUrl : "";')
  && track.includes("hasAllowedLocalScheme(streamUrl)"),
  "Only validated direct HTTPS audio URLs or local document URIs may enter the native audio player.");
assert.ok(!service.includes("ResolvingDataSource")&&!service.includes("resolveStream"),
  "The native playback service must not resolve unofficial YouTube stream URLs.");
assert.ok(main.includes("playFullLengthAlternative(track)")
  && main.includes("findDirectStreamAlternative")
  && main.includes("openOfficialPlayer(catalogueTrack)")
  && main.includes("InAppOfficialPlayerActivity.resolveTrackUrl")
  && !main.includes("openExternalUrl(track.sourceUrl)")
  && player.includes("youtube-nocookie.com/embed/")
  && player.includes("playsinline=1&controls=1&rel=0"),
  "YouTube Music selections must try direct native streams first, then use the official embedded player inside ARYANZZ.");

console.log("PASS YouTube Music catalogue discovery and official playback handoff; direct stream extraction is disabled.");
