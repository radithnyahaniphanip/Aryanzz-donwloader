# Android Tube revamp

## OAuth release blocker
Google screenshot reports 403 access_denied, testing mode. Owner must review Google Auth Platform Audience, add testers for temporary testing, publish and verify required scopes for public access. Basic identity login should request only openid/email/profile; request YouTube permissions separately when needed. Validate sign-in on two different accounts and devices; do not bypass consent.

## Catalog
References: https://play.google.com/store/apps/details?id=com.donghua.app and https://play.google.com/store/apps/details?id=com.hxcorp.anibiplay . Use original UI and authorized metadata/playback sources. Separate Anime and Donghua catalogs, search, genre filters, episode schedules, details, resume, subtitle selection, favorites and player errors. Downloads only when authorized. Never infer streaming availability from metadata alone.

## Profile and settings
Premium minimal dark/light UI, grouped account, personalization, playback, subtitles, downloads, storage, notification, privacy and update settings. Retain existing account data and update signing identity. Test logout, session persistence, cross-device login, offline states and update migration. Preserve production until build and regression checks pass.
