# ARYANZZ AI Gateway — panduan pemilik (2026)

Satu API key **ARYANZZ** dapat memilih penyedia percakapan `auto`, `aryanzz`, `openai`, `anthropic`, atau `gemini` yang sudah dikonfigurasi server. Key ARYANZZ **bukan** API key ChatGPT/Claude dan tidak memberi akses berbayar pihak ketiga secara otomatis.

## Aktifkan koneksi OpenAI, Claude, dan Gemini

1. Siapkan akun API OpenAI, Claude, dan/atau Google Gemini yang mempunyai akses model, pembatasan pemakaian, dan metode pembayaran.
2. Simpan **kunci API pihak ketiga hanya sebagai Cloudflare Worker Secrets** (bukan vars publik/JavaScript, GitHub commit, formulir pelanggan, atau kode HTML):
   ```sh
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put ARYANZZ_EXTERNAL_AI_ENABLED
   ```
   Isikan nilai `true` ketika diminta untuk secret terakhir. Mengaktifkan ini memerlukan keputusan pemilik karena menimbulkan biaya API eksternal.
3. Opsional: konfigurasi `OPENAI_CHAT_MODEL`, `ANTHROPIC_CHAT_MODEL`, dan `GEMINI_CHAT_MODEL` sesuai akses akun. Default kode: `gpt-4.1-mini`, `claude-sonnet-4-6`, dan `gemini-2.5-flash`. Model tidak otomatis tersedia hanya karena ditulis di kode.
4. Deploy ulang Worker. Buka ARYANZZ AI → ikon ⚙ Pengaturan AI → pilih **Otomatis**, ARYANZZ, ChatGPT/OpenAI, Claude, atau Gemini. Akun member aktif atau pemilik dapat memilih penyedia eksternal jika telah dikonfigurasi. Otomatis memilih **satu** mesin aktif berdasarkan tugas, bukan memanggil semua mesin berbayar sekaligus. Pemakaian eksternal: 12 kredit/pesan (tarif internal), dengan tagihan asli dari penyedia dibayar terpisah.
5. Atur **hard spending limits** dan rate limits di dashboard penyedia. UI ini tidak dapat mengatur penagihan penyedia. Jika secret belum dipasang, pilihannya nonaktif secara sengaja.

Dokumentasi resmi:
- OpenAI Responses API: https://platform.openai.com/docs/api-reference/responses
- Claude Messages API: https://platform.claude.com/docs/en/api/messages/create
- Google Gemini API: https://ai.google.dev/gemini-api/docs/text-generation
- OpenAI Images API: https://platform.openai.com/docs/api-reference/images/create

## Jika menu API Key ARYANZZ tidak muncul
Menu pengaturan menampilkan alasan yang jelas. Hanya akun dengan role database `owner` atau ID Owner yang telah diverifikasi oleh backend yang boleh membuat/mencabut kunci. Login sebagai akun `member` atau `guest` **tidak memberikan hak Owner**, walaupun akun tersebut membeli Max. Gunakan jalur `/?owner=1` untuk masuk akun Owner. Jangan mengubah role menggunakan form publik atau membagikan cookie/sesi.

## Mesin gambar OpenAI untuk pemilik
1. Aktifkan `OPENAI_API_KEY` dan `ARYANZZ_EXTERNAL_AI_ENABLED=true`.
2. Tambahkan Worker Secret `ARYANZZ_EXTERNAL_IMAGE_ENABLED=true`, kemudian deploy ulang Worker.
3. (Opsional) set `OPENAI_IMAGE_MODEL` ke model gambar yang tersedia pada akun; default `gpt-image-2`. Biaya gambar ditagihkan penyedia terpisah dari kredit produk ARYANZZ.
4. Pada mode chat, pilih **Otomatis** atau **ChatGPT · OpenAI API**, lalu ketik misalnya `Buat gambar kucing putih di taman`. Hasil gambar akan ditampilkan dalam riwayat chat yang sama bila permintaan berhasil. Jika API OpenAI tidak aktif, fitur tetap memakai Cloudflare. Mode pemilihan tugas tidak melakukan pemeriksaan otomatis kesesuaian objek tingkat piksel—uji akurasi hasil dengan contoh nyata.

## Buat API key ARYANZZ untuk server/aplikasi lain

Masuk memakai akun **pemilik** (akun dengan role `owner` atau ID pemilik). Buka ikon ⚙ → area **API Key ARYANZZ**, tuliskan nama aplikasi, lalu **Buat API key**. Salin sekali: ARYANZZ hanya menyimpan hash SHA-256 token di D1, bukan token mentah.

Kunci berlaku untuk satu pemilik dan menghabiskan kredit dompet pemilik. Batas **30 permintaan per kunci per hari**, maksimal 5 kunci aktif. Kunci dapat dicabut seketika dari panel. Pastikan kunci disimpan sebagai environment secret pada aplikasi pemanggil; **jangan masukkan ke aplikasi frontend publik** atau URL.

Contoh (hanya server-to-server):

```sh
curl -X POST "https://aryanzz-donwloader.aryanz.workers.dev/api/aryanzz/v1/chat/completions" \
  -H "Authorization: Bearer $ARYANZZ_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"openai","messages":[{"role":"user","content":"Halo, bantu saya membuat rencana coding."}],"max_tokens":900}'
```

`model` yang dapat dipilih saat ini:
- `auto`: memilih satu penyedia yang siap sesuai tugas, biaya mengikuti mesin yang dipakai
- `aryanzz`: Workers AI dari Cloudflare — 3 kredit permintaan
- `openai`: OpenAI Responses API — 12 kredit permintaan, hanya jika diaktifkan pemilik
- `anthropic`: Claude Messages API — 12 kredit permintaan, hanya jika diaktifkan pemilik
- `gemini`: Gemini API — 12 kredit permintaan, hanya jika diaktifkan pemilik

Respons mengikuti bentuk kompatibel Chat Completions minimal (`choices[0].message.content`, `model`, `engine`, `usage.aryanzz_credits`). Ini **bukan** pengganti lengkap seluruh OpenAI API; hanya endpoint chat teks. Video, gambar, musik dan suara pada website tetap memakai endpoint internal dengan autentikasi akun/member. Khusus gambar, pemilik dapat mengaktifkan OpenAI Image API sebagai penyedia alternatif melalui `ARYANZZ_EXTERNAL_IMAGE_ENABLED=true` dan `OPENAI_API_KEY`, menggunakan prompt asli. Di mode Otomatis atau OpenAI, akun Owner yang terverifikasi dapat memakai penyedia gambar tersebut; bila tidak aktif, generator Cloudflare tetap digunakan. Video, musik dan suara tidak otomatis dijalankan melalui Claude/Gemini/OpenAI hanya karena penyedia teks dipilih.

Keamanan: kunci melalui header Bearer; tidak ada query token; tanpa CORS browser lintas domain; input maksimum 15 KB, maksimal 18 pesan, 30 panggilan/hari, key revocation; saldo berkurang setelah verifikasi permintaan dan dikembalikan ketika pemanggilan penyedia gagal. Tidak pernah menyimpan secret upstream di database. Jangan menaruh secret dalam chat dukungan atau laporan bug.

## Diagnostik

- `PROVIDER_NOT_CONFIGURED`: secret/flag belum ada; tidak memaksa request ke provider yang belum tersambung.
- `AI_PROVIDER_LOCKED`: provider belum aktif atau membership tidak valid.
- `ARYANZZ_KEY_INVALID`: token salah/dicabut/pemilik diblokir.
- `ARYANZZ_KEY_RATE_LIMIT`: batas 30/hari.
- `ARYANZZ_CREDITS_EMPTY`: dompet pemilik tidak cukup.
- `ARYANZZ_PROVIDER_FAILED`: pemanggilan API penyedia gagal; lihat kategori `AUTH`, `MODEL`, `QUOTA`, atau `CAPACITY` tanpa membocorkan kunci.

Jangan mengasumsikan langganan ChatGPT/Claude web sama dengan kredit API developer. API pihak ketiga membutuhkan akun, kredensial, model, kuota dan biaya masing-masing.

## Grok / xAI dan status Dola

Shiro dapat memakai Grok melalui endpoint resmi `POST https://api.x.ai/v1/responses`. Tambahkan Worker Secret `XAI_API_KEY`; opsional atur Worker variable `XAI_CHAT_MODEL=grok-4.7`. Alias API `grok` dan `grox` diarahkan ke provider `xai`. Grok adalah provider berbeda dari GroqCloud.

Built-in tools `web_search`, `x_search`, dan `code_interpreter` hanya digunakan ketika pemilik mengaktifkan Worker variable `XAI_TOOLS_ENABLED=true`, akses akun xAI tersedia, dan tugas memang memerlukan tool tersebut. Tool invocation dapat menambah biaya pada akun xAI di luar Credits ARYANZZ. Atur spending/rate limits pada konsol xAI sebelum mengaktifkannya. Chat Grok memakai `store:false` dan `include:["reasoning.encrypted_content"]`. Untuk menjaga kualitas percakapan multi-giliran, output Responses API—termasuk reasoning ciphertext—disimpan sebagai konteks provider per-thread di D1, tidak pernah dikirim ke browser, dan diputar ulang apa adanya pada giliran berikutnya. Konteks dihapus saat thread/pesan dihapus, diabaikan jika thread berubah, dan ditolak jika API key xAI berubah. Batas penyimpanan 800 KB mencegah konteks yang terlalu besar; jika terlampaui, Shiro melanjutkan dari riwayat teks biasa.

Dola AI belum dihubungkan: situs resmi menjelaskan fitur produk konsumennya, tetapi dokumentasi developer API publik yang dapat diverifikasi untuk Worker ini belum ditemukan. Jangan memakai endpoint privat, cookie, atau scraping sesi aplikasi. Nama `DOLA_STYLE_PROMPT` di kode adalah prompt gaya/persona, bukan koneksi API Dola.

Dokumentasi xAI: https://docs.x.ai/developers/rest-api-reference/inference/responses · https://docs.x.ai/developers/tools/overview · https://docs.x.ai/developers/tools/citations

## Grok image generation

Shiro also supports the official `image_generation` tool in xAI Responses API for text-to-image requests without reference images. Enable it only after the Owner has configured `XAI_API_KEY` and Worker variable `XAI_IMAGE_ENABLED=true`. This route is Owner-only, keeps the existing moderation, membership, Credits and output-delivery checks, and sends `store:false`. Model selection uses `XAI_IMAGE_MODEL`, then `XAI_CHAT_MODEL`, then `grok-4.7`. Image tool usage may add xAI API charges separate from ARYANZZ Credits. Requested ratios are expressed in the prompt; dimensions are not claimed as verified unless the returned file is actually inspected.

xAI stateless multi-turn implementation follows the official guidance: include `reasoning.encrypted_content`, keep every Responses API output item unchanged and in order, use `store:false`, and do not mix the stored reasoning across different xAI API keys. References: https://docs.x.ai/developers/advanced-api-usage/troubleshooting-reasoning and https://docs.x.ai/developers/model-capabilities/text/best-practices.

## Grok video generation

Shiro can use the official xAI asynchronous video API for Owner accounts when `XAI_API_KEY` and `XAI_VIDEO_ENABLED=true` are configured alongside `ARYANZZ_EXTERNAL_AI_ENABLED=true`. The default model is `grok-imagine-video-1.5`; it accepts text-to-video requests up to 15 seconds, with 720p or 1080p and supported aspect ratios. ARYANZZ submits one request, polls the returned request ID, rejects moderation-filtered results, verifies the completed HTTPS MP4, and only then saves the media result. The browser now splits stitched films into 1–15 second segments (up to eight segments for 120 seconds) and requests automatic provider selection for every segment. For Owner accounts, Shiro uses Grok Imagine Video when the xAI key and video feature are configured; otherwise it falls back to the configured Pruna P-Video renderer. Every segment in one film uses the same server-side provider configuration, and the independent Railway FFmpeg bridge assembles the final MP4. The bridge allowlist includes the official `vidgen.x.ai` output host. xAI usage is billed to the Owner's xAI account separately from ARYANZZ Credits; polling times out without automatic re-submission, but a timed-out upstream job may still incur provider charges.

Official references: https://docs.x.ai/developers/rest-api-reference/inference/videos · https://docs.x.ai/developers/model-capabilities/video/generation · https://docs.x.ai/developers/model-capabilities/video/overview

When xAI is one of the two providers in an ensemble, its encrypted Responses API history is preserved separately from the visible synthesized answer. The next Grok turn resumes its own provider context even if Claude or another provider produced the user-facing synthesis.


## Durable AI video storage (non-Cloudflare)

The long-video pipeline uses Railway for FFmpeg processing and a private S3-compatible object store for completed MP4 files and job state. The current starter target is Tigris at `https://t3.storage.dev`, not Cloudflare R2. Tigris's official pricing page lists 5 GB Standard storage, 10,000 Class A writes/list operations and 100,000 Class B reads per month, with zero egress fees. A third-party free-tier tracker reports no card required to start; verify the signup flow before relying on that. The bridge enforces a 5 GB storage ceiling and conservative 9,000 Class A / 90,000 Class B request caps (below the provider's 10,000 / 100,000 free allowances), and blocks paid generation when storage or request headroom is low; usage above the free allowance is not silently assumed to be free. The bucket and access keys must be created by the owner and stored as Railway service variables/secrets, never in GitHub or browser code. Completed MP4s and job metadata are retained for up to seven days; FFmpeg input clips and temporary work files are not durable.

Required Railway service variables: `S3_ENDPOINT=https://t3.storage.dev`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_MAX_STORAGE_BYTES=5368709120`, and `ARYANZZ_REQUIRE_PERSISTENT_MEDIA_STORAGE=true`. Production Worker preflight also requires `AI_STITCH_REQUIRE_PERSISTENT_STORAGE=true`. Until the private bucket and credentials are present, long-video generation fails before provider clips or Credits are used. Provider references: https://www.tigrisdata.com/pricing/ and https://www.tigrisdata.com/ (S3-compatible Node.js example).


## Video provider readiness and cost gate

A read-only audit of the production Worker secret *names* (never values) found `GEMINI_API_KEY` but no `XAI_API_KEY`. Therefore Grok Imagine Video is not active until the owner supplies the xAI key. The Gemini Developer API's Veo preview endpoints were shut down on October 22, 2026. Google's latest developer support guidance points to `gemini-omni-1.2-flash` through the Interactions API on Paid Tier 1; the current official pricing page lists Gemini Omni Flash video as paid-only and publishes an effective rate of about US$0.10 per second for 720p output for the listed Omni Flash model. Confirm the exact model ID and rate for the account before any paid integration. It is not a free replacement, so Shiro does not automatically route user video jobs through Gemini or risk unexpected API charges. The current configured fallback remains Pruna P-Video through Workers AI. If the owner later opts into paid Gemini video, add a separate explicit feature flag, credit/cost disclosure and provider-specific integration tests before enabling it.

References: [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing), [Google guidance on the Veo API shutdown and Gemini Omni replacement](https://discuss.ai.google.dev/t/request-veo-allowlist-access-for-project-paid-billing-active/205460).
