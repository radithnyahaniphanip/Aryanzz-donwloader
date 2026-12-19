# V3 full-release gate

Status: not a production replacement yet. V3 runs on its own Worker configuration. Do not promote the current V2 GitHub main build as a V3 release.

| Check | Observed result |
| --- | --- |
| Legacy platform URL recognition | 199 entries / 229 exact host route cases at 393 px in Chromium, excluding Vimeo by request. These are generated host tests, not 199 live platform-download tests. |
| Chrome file from mapped publisher post | Blender's official Sintel trailer watch URL opens the separately hosted Blender original. Tested 1080p, 14,621,544 bytes, original SHA-256, native in-app playback and Chrome save. Only that media ID is mapped; the full-film post is not substituted. |
| User TikTok examples and unmapped YouTube / Instagram / Facebook / Spotify cases | No downloadable file offered; no outside player, navigation or fake transfer. The TikTok examples are real supplied links; Instagram/Facebook cases here exercise URL shapes only. |
| Official direct originals | Previous live gate: MP4 480p/720p/1080p/2160p and Xiph FLAC → MP3 320 kbps; native Chromium download and full decode passed. |
| Physical Android and live V3 URL | Not signed off. |
| Full publisher-post coverage | Not met. |

A full release requires a real authorized source and an actual saved-file check for each platform presented as supporting downloads. For metadata-only platforms, keep their download state explicitly unavailable. Confirm the resulting Chromium build on Android and check the public Worker version after any approved promotion.
