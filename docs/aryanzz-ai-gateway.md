# ARYANZZ AI Gateway — panduan pemilik (2026)

Satu API key **ARYANZZ** dapat memilih penyedia percakapan `aryanzz`, `openai`, atau `anthropic` yang sudah dikonfigurasi server. Key ARYANZZ **bukan** API key ChatGPT/Claude dan tidak memberi akses berbayar pihak ketiga secara otomatis.

## Aktifkan koneksi OpenAI dan Claude

1. Siapkan akun API OpenAI dan Claude yang mempunyai akses model, pembatasan pemakaian, dan metode pembayaran.
2. Simpan **dua kunci API pihak ketiga hanya sebagai Cloudflare Worker Secrets** (bukan vars publik/JavaScript, GitHub commit, formulir pelanggan, atau kode HTML):
   ```sh
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler secret put ARYANZZ_EXTERNAL_AI_ENABLED
   ```
   Isikan nilai `true` ketika diminta untuk secret terakhir. Mengaktifkan ini memerlukan keputusan pemilik karena menimbulkan biaya API eksternal.
3. Opsional: konfigurasi `OPENAI_CHAT_MODEL` dan `ANTHROPIC_CHAT_MODEL` sebagai Worker vars/secret sesuai model yang diizinkan pada akun. Default kode: `gpt-4.1-mini` dan `claude-sonnet-4-6`. Tidak ada jaminan semua akun memiliki akses.
4. Deploy ulang Worker. Buka ARYANZZ AI → ikon ⚙ Pengaturan AI → pilih penyedia. Akun terdaftar dengan membership aktif (atau pemilik) dapat memilih OpenAI/Claude ketika terkonfigurasi. Biaya di aplikasi: 12 kredit per pesan, sebagai tarif produk internal, bukan tarif tagihan resmi OpenAI/Anthropic.
5. Atur **hard spending limits** dan rate limits di dashboard penyedia. UI ini tidak dapat mengatur penagihan penyedia. Jika secret belum dipasang, pilihannya nonaktif secara sengaja.

Dokumentasi resmi:
- OpenAI Responses API: https://platform.openai.com/docs/api-reference/responses
- Claude Messages API: https://platform.claude.com/docs/en/api/messages/create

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
- `aryanzz`: Workers AI dari Cloudflare — 3 kredit permintaan
- `openai`: OpenAI Responses API — 12 kredit permintaan, hanya jika diaktifkan pemilik
- `anthropic`: Claude Messages API — 12 kredit permintaan, hanya jika diaktifkan pemilik

Respons mengikuti bentuk kompatibel Chat Completions minimal (`choices[0].message.content`, `model`, `engine`, `usage.aryanzz_credits`). Ini **bukan** pengganti lengkap seluruh OpenAI API; hanya endpoint chat teks. Video, gambar, musik dan suara pada website tetap memakai endpoint internal dengan autentikasi akun/member.

Keamanan: kunci melalui header Bearer; tidak ada query token; tanpa CORS browser lintas domain; input maksimum 15 KB, maksimal 18 pesan, 30 panggilan/hari, key revocation; saldo berkurang setelah verifikasi permintaan dan dikembalikan ketika pemanggilan penyedia gagal. Tidak pernah menyimpan secret upstream di database. Jangan menaruh secret dalam chat dukungan atau laporan bug.

## Diagnostik

- `PROVIDER_NOT_CONFIGURED`: secret/flag belum ada; tidak memaksa request ke provider yang belum tersambung.
- `AI_PROVIDER_LOCKED`: provider belum aktif atau membership tidak valid.
- `ARYANZZ_KEY_INVALID`: token salah/dicabut/pemilik diblokir.
- `ARYANZZ_KEY_RATE_LIMIT`: batas 30/hari.
- `ARYANZZ_CREDITS_EMPTY`: dompet pemilik tidak cukup.
- `ARYANZZ_PROVIDER_FAILED`: pemanggilan API penyedia gagal; lihat kategori `AUTH`, `MODEL`, `QUOTA`, atau `CAPACITY` tanpa membocorkan kunci.

Jangan mengasumsikan langganan ChatGPT/Claude web sama dengan kredit API developer. API pihak ketiga membutuhkan akun, kredensial, model, kuota dan biaya masing-masing.
