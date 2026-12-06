# ARYANZZ Music Web Preview

## Entry point

- Preview page: /music-preview.html
- Main public Music landing: /youtube-app.html remains a maintenance page while ARYANZZ_MUSIC_PUBLIC_RELEASE = "false".
- The preview is noindex,nofollow and is not linked from the public homepage. It is not password-protected; anyone who knows the URL can open it, so do not put private data in this page.

## Features

- Search multiple catalogues through one search field. Provider filters and provider labels are not shown in the app chrome, result cards, mini player, or queue.
- Direct audio playback is limited to sources that expose a playable HTTPS stream and pass availability/license checks.
- Catalogue-only entries use official embedded players inside ARYANZZ. Provider-required branding and controls may remain inside those embeds; the ARYANZZ dock cannot control a cross-origin player.
- YouTube embeds request autoplay, but browser and provider policies may still require the user to press Play.
- YouTube audio is never extracted. DRM, access controls, and provider restrictions are not bypassed.
- The navigation separates Beranda, Cari, Pustaka, and Pengaturan. Home and Search use focused surfaces; Library and Settings hide the Home hero/search panel. Pustaka includes favorites, playlists, recently played history, and queue.
- Search results use a responsive asymmetric Bento card layout with glass surfaces, fine grain, and restrained motion.
- Queue, shuffle, repeat, favorites, playlists, and search history are stored locally in the browser.
- Sleep timer supports 15, 30, 45, 60, and 90 minutes, plus stop-at-end for direct audio streams.
- Equalizer presets include Flat, Bass Boost, Vocal, and Treble. Browser equalization is available only for direct streams that pass a CORS capability check; official cross-origin embeds keep their own player controls.
- User-selected local audio files can be played in the current session. The file is not uploaded.
- LRCLIB lyrics are matched by title, artist, and duration where available. Synced LRC lines follow the native audio player's current position.
- Openverse, Internet Archive, and Wikimedia results retain their source page, creator attribution, and license URL. Only CC BY, CC BY-SA, CC0, and Public Domain results are eligible for direct playback.

## Release constraints

- The preview page is a development artifact, not a public release announcement.
- Keep ARYANZZ_MUSIC_PUBLIC_RELEASE = "false" until the website and Android app pass their live provider, signing, playback, and Android compatibility checks.
- Do not make catalogue metadata look like playable audio. When a provider offers only a catalogue entry, show its official embedded player or label it as catalogue-only.
- Do not add download buttons for commercial catalogue entries.
