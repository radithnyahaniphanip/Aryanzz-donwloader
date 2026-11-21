# ARYANZZ V2 — Playlist metadata provider setup

Playlist discovery is metadata-only. It never converts Spotify streams into MP3 files, bypasses authorization, or promises that a YouTube track has a downloadable MP4.

## Public fallback (no credentials)

- YouTube: playlist/public search page, InnerTube search, and Piped/Invidious (best effort). A YouTube Atom playlist feed may return only about 15 recent items. Public endpoints may reject Cloudflare egress, or return no items.
- Spotify: public oEmbed can supply playlist name/cover, but not the track list or any playable MP3.
- On failed title search, the website offers a direct link to the source's official playlist search; the visitor can copy a publicly accessible playlist URL back into ARYANZZ.

## Tanpa API key (mode gratis utama)

- **YouTube Playlist:** ARYANZZ membaca metadata publik lewat halaman YouTube, InnerTube, Atom/RSS (biasanya maksimal 15 entri), Piped, dan Invidious tanpa API key. Sumber dapat menolak permintaan (502/429) atau memiliki daftar tidak lengkap. ARYANZZ tidak boleh mengarang video atau tautan MP3/MP4.
- **Pemutar playlist resmi:** Jika pengambilan metadata gagal, tab Playlist tetap menawarkan tombol putar YouTube melalui `youtube-nocookie.com` atau Spotify melalui `open.spotify.com/embed`. Pemutar hanya dibuat setelah pengguna menekan tombol. Pembatasan wilayah, akun, atau izin embed tetap berlaku; ini bukan ekspor file.
- **Spotify:** Playlist atau album publik dapat dibuka dan diputar dalam embed resmi tanpa kredensial API aplikasi. Daftar lagu lengkap di antarmuka ARYANZZ memerlukan akses metadata berizin; Spotify tidak menyediakan file MP3 unduhan lewat embed.
- **Pencarian judul:** Saat mesin publik gagal, gunakan tautan pencarian YouTube/Spotify resmi yang sudah ditampilkan UI, lalu tempel link playlist publik untuk pemutar tanpa API. Ini tidak disamakan dengan pencarian judul terintegrasi yang berhasil.
- **Optimasi:** Hindari polling berlebihan dan scraping paksa untuk mengakali pembatasan penyedia. Gunakan fallback pemutar resmi dan tampilkan status ketersediaan asli.

## Reliable YouTube Data API (optional)

1. Create/select a project at [Google Cloud Console](https://console.cloud.google.com/) that is authorized for this use.
2. Enable **YouTube Data API v3** and create a server-side API key. Restrict the key's allowed APIs and usage where possible. Comply with the YouTube API Services Terms.
3. Under GitHub repository **Settings → Secrets and variables → Actions**, create a repository secret named `YOUTUBE_DATA_API_KEY`.
4. Re-run the Cloudflare deployment workflow, or merge a subsequent commit to `main`. The deployment syncs the secret to Cloudflare Workers using `wrangler secret put` (without logging secret contents).
5. Test `GET /api/playlist/status` (returns only boolean readiness), then test a public YouTube playlist title and URL.

**Note:** YouTube Data API quota limits apply; this setting enables metadata search and playlist enumeration, not unrestricted downloading.

## Spotify metadata (optional)

1. Create an authorized Spotify app and obtain its application client ID and client secret.
2. Add GitHub Actions repository secrets `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`.
3. Re-run Cloudflare deployment. The Worker uses client-credentials authentication to request permitted Spotify metadata. API access, policy, and content restrictions still apply.
4. Check `GET /api/playlist/status` for `spotify.officialMetadataApi`.
5. Spotify content is **not** offered as downloadable MP3/MP4 by this metadata integration.

## Security and troubleshooting

Never embed API keys in HTML, JavaScript or links, upload them into chat/screenshots, or paste them into customer-facing forms. Existing Worker secrets are preserved when an optional GitHub secret is missing; deployment should not blank them.

If `GET /api/playlist/search?query=...` returns 502 while `youtube.officialApi` is false, free public source reachability is the likely blocker. If the official API is configured, inspect Cloudflare Worker logs for provider errors and quota/authentication restrictions; do not substitute invented playlist results.

The platform chooser currently has a 200-entry platform catalog, and the Scrapr live catalogue observed during implementation exposed 60 methods. Apify Store Actor listings are not equivalent to confirmed operational download integrations for 1,000 sites.
