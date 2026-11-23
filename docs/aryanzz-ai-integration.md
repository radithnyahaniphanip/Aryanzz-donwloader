# ARYANZZ AI — menu, model dan koneksi ChatGPT / Claude

## Dua arah integrasi berbeda

1. **ChatGPT / Claude menjawab di dalam website ARYANZZ.** Ini berarti ARYANZZ memanggil OpenAI API atau Anthropic API dari Cloudflare Worker melalui router `src/aryanzz-provider-router.js`. Pemilik harus memasang secret `OPENAI_API_KEY` dan/atau `ANTHROPIC_API_KEY` lalu mengaktifkan `ARYANZZ_EXTERNAL_AI_ENABLED=true`. Jangan menaruh API key di JavaScript/browser/obrolan atau Git. Langganan ChatGPT/Claude biasa bukan API key developer; tagihan API terpisah. Buka ARYANZZ AI > Pengaturan > Penyedia percakapan untuk memilih `auto`, `openai`, atau `anthropic`. `auto` memilih *satu* penyedia yang tersedia (bukan menggabungkan model).
2. **ChatGPT / Claude memanggil ARYANZZ sebagai alat.** ARYANZZ sudah menyediakan endpoint server-to-server dan Owner dapat membuat key melalui Pengaturan ARYANZZ AI > API Key Owner. Gunakan OpenAPI `integrations/aryanzz-openapi.yaml` sebagai kontrak untuk adapter. Namun endpoint REST ini **belum otomatis menjadi plugin ChatGPT atau server MCP Claude**. Untuk pemakaian langsung dari ChatGPT/Claude perlu adapter plugin/MCP, autentikasi aman yang kompatibel, deployment, dan pengujian. Jangan memasukkan API key ARYANZZ permanen ke browser publik.

## Endpoint ARYANZZ yang sudah ada di kode

`POST https://aryanzz-donwloader.aryanz.workers.dev/api/aryanzz/v1/chat/completions`

Header: `Authorization: Bearer arz_live_...` dan `Content-Type: application/json`.

Contoh penggunaan dari **server tepercaya** (ganti token dengan secret dari pengelola secret):
```bash
curl -X POST 'https://aryanzz-donwloader.aryanz.workers.dev/api/aryanzz/v1/chat/completions' \
  -H "Authorization: Bearer $ARYANZZ_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"model":"auto","messages":[{"role":"user","content":"Jelaskan fungsi semua model ARYANZZ"}]}'
```

Model gateway yang tersedia: `auto`, `aryanzz`, `openai`, `anthropic`, `gemini`. Status tersedia tergantung konfigurasi secret dan binding Worker. Key adalah milik Owner, dibatasi 30 panggilan/hari/key, konsumsi kredit terjadi pada akun pemilik (3 kredit ARYANZZ atau 12 kredit eksternal per pesan menurut kode gateway terkini). Batas 18 pesan, maksimal 14.000 karakter total dan maksimum 2.000 token output.

## Cara menuju ChatGPT plugin dan Claude MCP

- ChatGPT: siapkan plugin developer dengan alat `askAryanzzAI` yang memanggil gateway melalui **backend adapter**; gunakan autentikasi per pengguna/organisasi alih-alih satu kunci Owner yang ditanam di client. Dokumen OpenAPI berguna untuk adapter. Custom GPT Actions adalah jalur lama; jadwal pensiun Custom GPT standar **11 Desember 2026**, jadi jangan membangun integrasi jangka panjang yang bergantung pada membuat Custom GPT baru.
- Claude: buat **server MCP remote** yang mengekspos tool `ask_aryanzz`, melakukan validasi input dan memanggil endpoint ARYANZZ melalui bearer token di penyimpanan secret server. Setelah HTTPS, authentication/OAuth yang disyaratkan klien, kebijakan izin, dan uji coba berhasil, barulah hubungkan sebagai custom connector atau MCP pada klien Claude yang mendukung.
- Jangan klaim sudah tersambung sebelum melakukan tes `/api/ai/status` untuk koneksi internal dan tes autentikasi + respons untuk gateway. Jangan menerbitkan endpoint yang memberi siapa pun akses ke kredit Owner.

## Menu AI yang dapat dikustomisasi

Owner membuka **ARYANZZ AI > ⚙ Pengaturan > Kelola Menu ARYANZZ AI**. Ia dapat memperbarui nama, ikon, deskripsi, urutan, dan visibilitas seluruh alat di menu AI. Untuk alat AI, Owner juga boleh memilih mode `chat`, `image`, `video`, `voice`, `music` dan mengubah prompt. Bisa membuat alat AI kustom atau meresetnya. Alat website tetap menggunakan handler lama; pengaturan hanya mengubah tampilan di menu ARYANZZ AI. Tidak boleh mengganti executable, URL, hak akses, pembayaran, plugin backend, atau provider melalui prompt — fitur backend baru memerlukan kode, pengujian, dan deployment. Konfigurasi bersama disimpan di D1 dengan validasi owner/server.

## Ringkasan kemampuan

Sumber kebenaran: `src/ai-models.js` — 12 profil ARYANZZ, 7 tingkat effort; endpoint `GET /api/ai/capabilities` membantu menampilkan katalog nyata per akun. Profil adalah routing ke model Cloudflare pihak lain, bukan 12 jaringan model yang dilatih sendiri. Status berjalannya video/gambar/voice/musik serta ketersediaan provider harus diperiksa di runtime. Jawaban tentang ARYANZZ memakai modul pengetahuan `src/ai-self-knowledge.js`.

## Pengujian

Jalankan `node tests/ai-tool-settings-smoke.mjs` dan `npm run test:release`. Sebelum production release uji Owner dan guest secara terpisah, pilihan alat dan setelan tersimpan antar-perangkat, limit kredit, status provider sesungguhnya, serta 401/402/403/429/503 gateway. Repo belum menyediakan jaminan bebas bug untuk seluruh platform/media.
