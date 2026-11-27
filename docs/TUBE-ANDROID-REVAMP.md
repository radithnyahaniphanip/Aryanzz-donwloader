# Android Tube revamp

## OAuth release blocker
Google screenshot reports 403 access_denied, testing mode. Owner must review Google Auth Platform Audience, add testers for temporary testing, publish and verify required scopes for public access. Basic identity login should request only openid/email/profile; request YouTube permissions separately when needed. Validate sign-in on two different accounts and devices; do not bypass consent.

## Catalog
References: https://play.google.com/store/apps/details?id=com.donghua.app and https://play.google.com/store/apps/details?id=com.hxcorp.anibiplay . Use original UI and authorized metadata/playback sources. Separate Anime and Donghua catalogs, search, genre filters, episode schedules, details, resume, subtitle selection, favorites and player errors. Downloads only when authorized. Never infer streaming availability from metadata alone.

## Profile and settings
Premium minimal dark/light UI, grouped account, personalization, playback, subtitles, downloads, storage, notification, privacy and update settings. Retain existing account data and update signing identity. Test logout, session persistence, cross-device login, offline states and update migration. Preserve production until build and regression checks pass.

## Playback and interaction boundaries

- Home and channel thumbnails must use the source frame without center-cropping. Shorts use a single-column vertical 9:16 feed.
- Public comment reading uses YouTube Data API v3 and is unavailable when the API key is not configured or the creator disables comments.
- The current Google OAuth scope is read-only. Local likes and local issue reports must be labelled as local; do not present them as YouTube likes or submitted YouTube abuse reports until the app has approved write/report authorization.
- YouTube IFrame quality choices must be limited to the quality levels returned by the player. 1440p/2160p and the highest available level are conditional; an app cannot force 8K when YouTube does not offer it for that video/device.
- The YouTube Data API does not provide third-party offline video downloads. Keep the collection/bookmark action separate from file downloads; only enable file downloads for sources that explicitly permit them.
- Keep every episode returned by the official Bilibili season catalog visible, including region-limited and premium entries; open its official page when in-app embedding is unavailable. For Anime, use the catalog's declared episode count to show explicit unavailable placeholders where a verified official episode source is missing. For Donghua discovered only through Kitsu/AniList, show exact individual official episode matches rather than fabricating a full episode list or playback URL.
