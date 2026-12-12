# Velora indexed music catalogue

The Worker exposes a read-only, searchable music catalogue backed by the dedicated D1 database velora-music-catalog. It complements the app's direct provider adapters; it does not replace the native playback checks.

## API

- GET /api/velora/catalog/search?q=<query>&limit=<1..50>&dj=1&genre=<genre>&cursor=<cursor>: full-text search with stable cursor pagination.
- GET /api/velora/catalog/dj?q=<query>: DJ/remix-only search.
- GET /api/velora/catalog/browse?limit=<1..50>: recently indexed catalogue entries.
- GET /api/velora/catalog/status: counts by provider, DJ count, sync queue state and counters.
- POST /api/velora/catalog/sync: bounded manual sync; requires Authorization: Bearer <VELORA_CATALOG_ADMIN_TOKEN>.

The app's indexed source is opt-in at build time with -PveloraCatalogApi=true. It remains disabled by default until the Worker deployment and provider smoke checks are complete. If it is disabled or unavailable, the existing direct provider search remains active.

## Sources and rights

- **Audius**: only public, streamable, non-gated and non-private tracks. These rows are labelled public streaming only; they are never marked as downloadable and no Creative Commons licence is inferred.
- **Openverse**: only full audio URLs with an explicit CC0, CC BY or CC BY-SA licence URL. NC and ND variants are excluded.
- **Internet Archive**: only playable audio files attached to items whose metadata declares a supported CC0, CC BY, CC BY-SA or Public Domain Mark URL. Restricted files and book/podcast collections are excluded.

Every result retains its source page, attribution and licence information where applicable. The catalogue never converts a stream URL into a download entitlement.

## Indexing

The Worker Cron trigger runs every ten minutes and processes up to four queued provider pages per tick. Seed searches cover Indonesian music, DJ/remix, breakbeat, koplo, dangdut, electronic, hip-hop, pop, rock, jazz, classical, ambient and other broad genres. Search requests can enqueue a higher-priority query when the local index is missing results.

D1 stores provider IDs, normalized searchable metadata, DJ classification, sync cursors, retry state, cache entries and basic counters. Expired job leases can be reclaimed after a Worker interruption. Provider errors use bounded exponential retry; individual Archive metadata failures do not block the rest of a page.

The migration at migrations/velora-music-catalog/0001_init.sql is idempotent so it can also be applied to the already-provisioned database. The Worker binding is named VELORA_MUSIC_CATALOG.

## DJ classification

DJ classification uses the track title, artist, genre and provider tags. The search phrase used to discover a result is deliberately not stored as track metadata, so a generic result returned by a broad seed such as "DJ Indonesia" is not automatically mislabeled as a DJ remix.
