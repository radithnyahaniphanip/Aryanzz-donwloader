# ARYANZZ AI — Penguatan mesin dan API model (November 2026)

Integrasi yang sudah ada di Worker: Cloudflare Workers AI, OpenAI Responses API, Anthropic Messages API, Gemini generateContent API, Groq chat completion, dan OpenRouter. **Jangan memasukkan API key ke website, GitHub, percakapan, atau file publik.** Gunakan Cloudflare Workers > Settings > Variables and Secrets, tipe **Secret**, pada Worker yang benar.

## Status dan akses

Cek `GET /api/ai/status`: `providers` menyatakan koneksi dikonfigurasi, **bukan** tes bahwa model yang dipilih telah menghasilkan jawaban dan ditagih dengan benar. /api/ai/chat memvalidasi sesi dan membership. Kredit saja tidak membuka profil membership premium; itu aturan produk.

Kunci rahasia yang dikenal: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`. Kunci harus dikelola pemilik; koneksi Claude belum terdeteksi di pemeriksaan publik 24 November 2026.

## Upgrade model (opsional, mengikuti akun provider dan budget)

Konfigurasikan ID model sebagai variabel Worker (nilai teks, bukan API key):

- `OPENAI_CHAT_MODEL=gpt-6.2-astra` — pekerjaan penalaran/koding kompleks; API Responses. Alternatif yang lebih ekonomis: `gpt-6.2-sol`.
- `GEMINI_CHAT_MODEL=gemini-3.1-pro-preview` — studi, sains, analisis dokumen dan matematika.
- `ANTHROPIC_CHAT_MODEL=claude-opus-4-8` — pekerjaan koding/proyek sulit jika model tersedia pada akun, atau `claude-sonnet-4-6` untuk kompromi biaya.

Model-model ini **bukan rekomendasi untuk langsung ditagihkan ke seluruh akun gratis**. Verifikasi nama model, akses tier, kuota, dan harga terkini di portal resminya sebelum mengaktifkan. Perubahan model tidak melatih ulang AI ARYANZZ; itu hanya menentukan layanan inferensi di backend.

Jangan mengubah `ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED` menjadi true jika tidak mengizinkan API eksternal dipakai pengguna gratis dalam kuota yang sudah berlaku. Pertimbangkan batas permintaan dan anggaran harian provider. Paket tahunan/membership hanya memengaruhi hak akses profil ARYANZZ, tidak otomatis memberikan akun API eksternal.

## Pilihan otomatis

Untuk akun dengan akses yang sesuai: soal matematika mengutamakan OpenAI, lalu Gemini; IPA, PAI, bahasa, dan penjelasan model ARYANZZ mengutamakan Gemini, lalu OpenAI. Coding mengutamakan Anthropic jika ada, lalu OpenAI. Pengguna yang tidak memiliki hak akses ke provider premium **tetap dibatasi**; fallback memakai provider lain yang benar-benar diizinkan. API key tidak pernah dibaca oleh browser.

## Validasi jawaban

- Persamaan linear satu variabel sederhana memakai mesin eksak dan substitusi, bukan sekadar teks AI.
- Contoh SPLDV yang mengandung dua persamaan dan pasangan jawaban `(x,y)` diuji kembali; jawaban yang jelas salah ditolak, maksimal satu pemulihan dengan provider yang diizinkan.
- IPA, PAI, bahasa, dan IPS mendapatkan pedoman domain. Sumber dan nomor ayat/hadis tidak boleh dikarang. Ini **bukan** jaminan semua fakta atau jawaban kompleks benar: butuh referensi tepercaya, pemeriksaan manual, dan pengujian kasus yang nyata.

## Pengujian setelah penyetelan

1. Jalankan pengujian otomatis repository.
2. Dari akun uji terdaftar yang berhak: jawab satu soal MTK, satu konsep IPA, satu pertanyaan PAI, satu penjelasan fungsi model ARYANZZ, dan satu kode game.
3. Periksa biaya dan latensi API di dashboard penyedia, serta credit debit/refund di ARYANZZ.
4. Jika terjadi 401/403/404/429, periksa konfigurasi, akses model, kuota, atau izin billing pada provider; jangan mengklaim pengaturan berhasil hanya karena `status.providers` bernilai true.

Referensi: https://developers.openai.com/api/docs/models ; https://platform.claude.com/docs/en/models/overview ; https://ai.google.dev/gemini-api/docs/models/gemini-3.1-pro-preview

## Integrasi Grok / xAI

Grok menggunakan API resmi xAI Responses API dengan default `grok-4.7`, parameter reasoning native, output citations, dan riwayat teks yang terlihat. Pemilik dapat mengaktifkan `XAI_TOOLS_ENABLED=true` untuk mengizinkan `web_search`, `x_search`, dan `code_interpreter` pada tugas relevan. Fitur tersebut memiliki potensi biaya tambahan dari xAI. Kunci `XAI_API_KEY` hanya boleh berada di Cloudflare Worker Secrets. GroqCloud dan Grok/xAI adalah provider berbeda.

Dola AI tetap berstatus deferred sampai ada dokumentasi developer API resmi yang bisa diverifikasi. `DOLA_STYLE_PROMPT` bukan koneksi ke Dola.
