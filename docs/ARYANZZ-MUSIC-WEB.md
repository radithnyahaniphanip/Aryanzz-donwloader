# ARYANZZ Music Web Preview

## Entry point

- Preview page: /music-preview.html
- Main public Music landing: /youtube-app.html remains a maintenance page while ARYANZZ_MUSIC_PUBLIC_RELEASE = "false".
- The preview is noindex,nofollow and is not linked from the public homepage. It is not password-protected; anyone who knows the URL can open it, so do not put private data in this page.

## Features

- Search Audius, Openverse, Internet Archive, Wikimedia Commons, Apple Music, Spotify, and YouTube.
- Direct audio playback is limited to sources that expose a playable HTTPS stream and pass the source's availability/license checks.
- Apple Music, Spotify, and YouTube catalogue entries use their official embedded players inside ARYANZZ. Provider login, subscription, regional availability, and background-playback limits still apply.
- YouTube audio is never extracted. DRM, access controls, and provider restrictions are not bypassed.
- Queue, shuffle, repeat, favorites, playlists, and search history are stored locally in the browser.
- User-selected local audio files can be played in the current session. The file is not uploaded.
- LRCLIB lyrics are matched by title, artist, and duration where available. Synced LRC lines follow the native audio player's current position.
- Openverse, Internet Archive, and Wikimedia results retain their source page, creator attribution, and license URL. Only CC BY, CC BY-SA, CC0, and Public Domain results are eligible for direct playback.

## Release constraints

- The preview page is a development artifact, not a public release announcement.
- Keep ARYANZZ_MUSIC_PUBLIC_RELEASE = "false" until the website and Android app pass their live provider, signing, playback, and Android compatibility checks.
- Do not make catalogue metadata look like playable audio. When a provider offers only a catalogue entry, show its official embedded player or label it as catalogue-only.
- Do not add download buttons for commercial catalogue entries.
