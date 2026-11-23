# ARYANZZ AI — laporan QA pra-peluncuran (23 November 2026)

> **Status: belum lolos gerbang penerimaan produksi untuk semua model/media.** Tes unit, 800 ribu percakapan simulasi dan klik UI tidak membuktikan 800 ribu percakapan pelanggan maupun kemampuan generator berbayar. Jangan mengklaim nol kesalahan atau mempromosikan semua model dan media sebagai "teruji" sampai uji nyata dilakukan.

## Ruang lingkup dan hasil yang benar-benar diverifikasi

| Pemeriksaan | Bukti/hasil | Batas interpretasi |
| --- | --- | --- |
| 800.000 percakapan | Lulus, 0 kegagalan assertion; 800.000 pemanggilan **mock** Workers AI; sekitar 6,92 detik di runner | Bukan 800.000 HTTP, akun, pengguna, atau respons model nyata; bukan throughput produksi |
| 12 profil ARYANZZ × 7 tingkat kemampuan | 84 kombinasi konfigurasi/model; lintasan model tersebar pada 800.000 input uji | Nama ARYANZZ adalah profil produk yang memetakan ke model Cloudflare; bukan 12 jaringan saraf yang dimiliki/dilatih ARYANZZ |
| 22 Alat & Plugin AI | 22 entri katalog teruji statis, 22/22 tombol dipicu dan tepat menuju mode/tujuan pada browser Chromium Android 390×844 dan desktop 1366×900 | Pembuatan media/API/unduhan tidak dijalankan oleh klik ini; endpoint AI sengaja dimock |
| 29 pintasan alat website | 21 panel dapat dibuka sebagai guest, 8 menolak sesuai keanggotaan minimum dalam HTML | Fungsionalitas internal tiap alat berbayar belum diuji sesudah login member |
| Video | 252 kombinasi model × usaha × 5/10/20 detik lolos validasi input; 1–20 detik per proses | Belum membuat file MP4 lewat pruna/p-video pada akun penyedia yang sedang aktif |
| Gambar | Dua kasus fallback dan penanganan quota diuji dengan buffer PNG simulasi | Belum menguji akurasi objek/gambar final nyata terhadap permintaan pengguna |
| Voice MP3 & musik original | Rute, batas aktivasi, dan pemeriksaan URL/MIME audio diperiksa | Belum menghasilkan MP3 baru via xai/grok-tts atau google/lyria-3 pada akun penyedia aktif |
| Model premium gagal | Semua 12 profil pulih pada simulasi gangguan primer dan sekunder; gagal-kuota tidak diulang | Kesesuaian hasil dan akses upstream model premium nyata belum dibuktikan |
| Chat Topux nyata (riwayat CI produksi #327) | Satu probe HTTP 200, ada jawaban nyata via @cf/zai-org/glm-4.7-flash | Satu contoh sukses tidak menjamin latency/kualitas/semua 12 profil |
| Informasi status | `/api/ai/status` membedakan `configured-not-verified` dan pengujian nyata | `videoEnabled:true` hanya menyatakan binding dan feature flag, bukan render sukses |

Laporan uji sintetik: `tests/ai-800k-soak.mjs`; matriks: `tests/ai-model-media-matrix.mjs`; browser (mock API): `tests/live-ai-tools-ui-probe.mjs`.

## Perbaikan kode pra-rilis

1. Perbaikan kategori HTTP 503 `CAPACITY` agar tidak salah membaca frasa “capacity exceeded” sebagai `QUOTA`. HTTP 429 tetap berhenti segera.
2. Jika mesin Workers AI primer lalu cadangan pertama gagal karena model/kapasitas/kesalahan inference, satu mesin teks **ketiga yang berbeda** dicoba secara terbatas. Tidak membuat loop/duplikasi tak terbatas. Engine aktual dan fallback masih dilaporkan.
3. Video, voice, musik tidak diumumkan aktif bila binding Workers AI tidak tersedia. Status konfigurasi penyedia tidak disamakan dengan sukses pembuatan media.
4. Tes pra-deploy sekarang memanggil 800.000 simulasi dan seluruh 84 kombinasi. Jalur QA browser terpisah menjalankan Android dan desktop pada container Playwright yang kompatibel.

## Gerbang wajib sebelum fitur diumumkan lulus

Uji **staging terpisah dari pelanggan**, dengan akun QA berizin, saldo pengujian dan hard limit biaya penyedia:

- **Percakapan nyata:** setiap profil dan effort yang hendak dijual harus diuji di server dengan sedikitnya satu pertanyaan baru, satu percakapan lanjutan, satu coding/analisis, verifikasi nama engine sesungguhnya, durasi, kemunculan fallback dan jawaban yang tidak mengulang pertanyaan lama. Jangan membiarkan pengguna mengira profil bernama premium berarti mesin premium aktif bila hanya fallback.
- **Gambar nyata:** minta objek dan atribut spesifik (misalnya kucing putih dengan pita merah di taman); cek hasilnya benar-benar gambar valid, sesuai jumlah subjek, tidak diganti objek/orang lain; uji fallback dengan provider salah dan catat penggunaan serta refund.
- **Video MP4 nyata:** satu klip pendek (5 detik) untuk akun QA; periksa URL aktif, header video, container, durasi, playback HP/desktop dan bahwa permintaan durasi panjang ditolak tanpa pemotongan kredit.
- **Voice-over MP3 nyata:** satu kalimat singkat bahasa Indonesia; verifikasi file MP3, bahasa, suara dan durasi dengan pemutar aktual; bila provider gagal, kembalikan kredit dan jangan mengklaim telah membuat MP3.
- **Musik original MP3 nyata:** satu komposisi baru dengan petunjuk instrumen dan mood; validasi MP3, pemutaran, durasi dan ketidaksamaan dengan referensi yang tidak diizinkan.
- **Akun/membership/kredit:** uji guest, member Starter/Pro/Ultra/Max dengan data uji; verifikasi larangan fitur terkunci, idempotensi pemotongan dan refund, kuota serta limit retry. Jangan memakai saldo atau pembayaran pelanggan dalam pengujian.
- **Alat lokal & browser:** login sebagai member uji sesuai tier lalu periksa delapan alat yang terkunci sebagai guest. Periksa JavaScript console dan pesan “serviceWorker disabled in sandboxed iframe”: jangan biarkan error menyebar ke top-level UI.
- **Beban:** simulasi 800.000 tidak cukup untuk menaksir puncak koneksi D1/Workers. Lakukan uji beban HTTP bertahap ke staging dengan kuota rate dan batas biaya, bukan banjir 800.000 request ke website publik.

## Aturan go/no-go

**NO-GO** bila fungsi dijual tetapi belum satu pun output aslinya lolos, saldo dapat berkurang pada kegagalan tanpa kompensasi, sumber media dipalsukan, salah pengguna/percakapan, model upstream salah disebut, atau UI menyatakan hasil 100% padahal gagal. **GO terbatas** hanya untuk kemampuan yang nyata-nyata terverifikasi. Blokir atau beri label `belum terverifikasi` pada generator yang belum lolos.

### Cara mengulang tes tanpa biaya API

```sh
npm run test:ai:matrix
npm run test:ai:soak
npm run test:release
```

Browser QA: workflow `.github/workflows/ai-tools-browser-qa.yml`. Ia memblokir seluruh request mutasi `/api/ai/**` untuk memastikan tidak terjadi transaksi, bukan menguji pemrosesan AI. Hasil JSON bernama `[ARYANZZ_BROWSER_TOOL_QA]`.

**Catatan:** percobaan browser eksternal TinyFish tidak dimulai akibat saldo layanan penguji, lalu diganti workflow Playwright GitHub tanpa biaya API model. Delapan panel website yang tak terbuka sebagai guest terbukti mempunyai `data-membership-min` dan harus diuji menggunakan membership uji yang sesuai.


## QA tahap lanjutan — 23 November 2026

- Perbaikan **saldo QA tidak boleh menyentuh saldo biasa**: saat `membership.testOnly`, saldo yang dapat digunakan adalah sisa anggaran QA saja; transaksi yang melewati jumlah atau batas harian langsung ditolak. Saldo kredit biasa tetap dilaporkan terpisah namun tidak pernah menjadi fallback tersembunyi. Tes `tests/ai-qa-wallet-isolation.mjs` menggunakan in-memory D1 dan gagal apabila kode mencoba membaca/menulis wallet biasa.
- Perbaikan **refund batas kuota saat tengah malam UTC**: tanggal reservasi di-snapshot dan semua refund batas harian diarahkan ke tanggal itu (bukan tanggal saat refund dijalankan).
- QA browser terbaru pada Android 390×844 dan desktop 1366×900 mengklik 22/22 tombol katalog AI. Dari 29 panel alat web, 21 dibuka sebagai guest dan delapan memiliki membership minimum yang ditetapkan; setelah gating frontend diganti **hanya di browser QA disposable**, 29/29 panel berhasil dibuka. Pengujian ini tidak memberi akses membership server kepada akun nyata.
- Browser E2E `tests/live-ai-unified-media-e2e.mjs` menjalankan lima mode (chat, gambar, video, voice MP3, musik original MP3) dari kotak percakapan, menggunakan API mock. Menjaga naskah voice serta durasi video, menampilkan 100% hanya pada respons berhasil, dan mempertahankan input untuk retry ketika video gagal. Menampilkan 900 kredit QA sebagai saldo tersedia dan 600 kredit biasa sebagai saldo terlindungi. **Tidak memanggil penyedia media asli atau melakukan pengujian audio/video yang dapat diputar.**
- Perbaikan defensif Service Worker/PWA pada `public/update-manager.js`, `public/downloader.js`, `public/v15.js`, dan `public/index.html`: akses SW dalam konteks sandboxed iframe dibatasi agar tak menimbulkan SecurityError. **Masih ada error Service Worker dari skrip anonim pada log browser pra-deploy**, sehingga jangan menyebut semua kesalahan konsol telah hilang; diperlukan atribusi script dan pengujian ulang setelah rilis staging, tanpa melonggarkan isolasi iframe.
- Tes rilis otomatis dan browser dijalankan pada PR Draft (bukan proses deployment produksi). Tidak ada AirPay checkout, transaksi berbayar, perubahan akun pelanggan, maupun 800.000 panggilan ke penyedia.

### Kriteria sebelum PR dipromosikan ke rilis pelanggan

1. Jalankan smoke browser pada **versi staging yang benar-benar memuat commit PR**, bukan mencampur halaman produksi dan JavaScript PR. Pastikan tidak ada error JavaScript penting di Chrome Android dan desktop.
2. Gunakan akun QA sendiri yang sudah login dan persetujuan biaya/kuota eksplisit sebelum satu panggilan nyata untuk tiap provider Cloudflare/OpenAI/Claude/Gemini/Pruna/xAI/Lyria sesuai fitur yang memang aktif. Simpan bukti HTTP, ukuran/tipe/format hasil, durasi, playback, fallback, dan refund.
3. Jangan otomatis membuka fitur tertentu untuk pelanggan jika satu-satunya bukti hanyalah pengujian simulasi. Jika provider belum siap, tampilkan status belum tersedia dan jangan potong kredit.
4. Jangan menerbitkan PR Draft hanya karena tes unit dan browser UI lulus; verifikasi pembayaran, session, D1, serta kemampuan media nyata tetap merupakan gerbang wajib.
