# Menghubungkan API AI kuat ke ARYANZZ (pemilik)

ARYANZZ sudah memiliki router server-side untuk OpenAI, Anthropic Claude, Gemini, Groq dan OpenRouter. Menambahkan model tanpa API key **tidak** meningkatkan kualitas inferensi. Nama model ARYANZZ adalah profil aplikasi, bukan jaringan saraf yang dilatih terpisah.

## 1. Pilih model sesuai kebutuhan

- Coding/proyek rumit: OpenAI `gpt-6.2-astra` atau Anthropic `claude-opus-5-5` (jika akun API mendapat akses, dengan biaya penyedia).
- Matematika, IPA, PAI dan analisis: Gemini `gemini-3.1-pro-preview` dapat dipertimbangkan; model preview dapat berubah atau memiliki kuota.
- Obrolan cepat dan hemat: gunakan model ringan yang tersedia, tanpa menyalakan multi-provider untuk setiap pesan.

## 2. Set secret pada Cloudflare Worker

Gunakan terminal di komputer pemilik yang sudah login ke akun Cloudflare yang benar. Jangan menaruh API key ke GitHub, file JavaScript publik, localStorage, URL, atau chat pelanggan.

```bash
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GEMINI_API_KEY
```

Set hanya secret untuk penyedia yang benar-benar ingin dipakai dan memiliki saldo/izin. `wrangler.toml` sudah memiliki `ARYANZZ_EXTERNAL_AI_ENABLED = "true"`. Model juga dapat dikonfigurasi sebagai variabel Worker `OPENAI_CHAT_MODEL`, `ANTHROPIC_CHAT_MODEL`, dan `GEMINI_CHAT_MODEL` jika model diakses akun dan didukung endpoint-nya.

Contoh konfigurasi (bukan rahasia, dan jangan mengklaim sudah aktif):

```toml
OPENAI_CHAT_MODEL = "gpt-6.2-astra"
ANTHROPIC_CHAT_MODEL = "claude-opus-5-5"
GEMINI_CHAT_MODEL = "gemini-3.1-pro-preview"
```

Pertimbangkan kuota, batas waktu, cache, harga token dan pembatasan membership sebelum menggunakan model mahal untuk pengguna publik. Akses API ChatGPT/Claude/Gemini dibayar dan diberi izin terpisah dari langganan aplikasi konsumennya.

## 3. Pengiriman OTP publik

Saat `AUTH_EMAIL_FROM` memakai `onboarding@resend.dev`, pendaftaran email publik dinonaktifkan karena itu hanya mode pengujian. Gunakan **domain pengirim milik sendiri** dan verifikasi DNS di dashboard Resend. Setelah diverifikasi, atur `AUTH_EMAIL_FROM` ke contoh `ARYANZZ <no-reply@domain-milikmu.example>` dan gunakan secret `RESEND_API_KEY` dari akun yang sama. Jangan gunakan domain contoh ini secara literal.

Untuk QA internal di mode sandbox, pemilik dapat mengatur `AUTH_EMAIL_TEST_RECIPIENT` ke satu alamat yang secara resmi diotorisasi akun Resend. Browser publik tidak boleh memilih metode OTP selama sandbox aktif. Registrasi ID tetap tersedia.

## 4. Pengujian sebelum publik

- Pastikan `/api/auth/config` mengembalikan `publicEmailRegistrationReady: true` sebelum mengiklankan OTP publik.
- Uji pendaftaran di perangkat baru memakai alamat berbeda tanpa mencetak kode/password pada log.
- Uji 2 foto dan satu pertanyaan fungsi, manfaat, perbedaan dan kegunaan untuk memastikan ada sintesis, bukan hanya salinan caption.
- Uji matematika dengan substitusi dua persamaan dan format LaTeX `cases` serta `aligned`.
- Ukur waktu p95, biaya dan tingkat error model. Jangan klaim 100% akurat hanya dari smoke test.

Rujukan resmi: https://developers.openai.com/api/docs/models/ ; https://platform.claude.com/docs/en/models/overview ; https://ai.google.dev/gemini-api/docs/models ; https://resend.com/domains
