# ARYANZZ V2 — Akses XL/AXIS dan CAPTCHA Android

## Apa yang sudah dicek

- **Alamat utama:** https://aryanzz-donwloader.aryanz.workers.dev/
- **Alamat cadangan:** https://aryanzz-backup.aryanz.workers.dev/
- Kedua alamat berhasil diakses dari pemeriksaan eksternal, **bukan dari SIM AXIS/XL**. Tidak ada bukti spesifik bahwa XL/AXIS memblokir situs ARYANZZ; berbeda operator bisa berarti DNS, IPv4/IPv6, routing, filtering ISP, atau sinyal.
- Alamat cadangan saat pengecekan hanya siap untuk akses pengunjung. **Login online cadangan belum siap** karena `AUTH_SESSION_SECRET` dan `TURNSTILE_SECRET_KEY` belum terpasang di Worker cadangan. Jangan berpura-pura login cadangan berfungsi.
- Situs utama melaporkan `loginReady: true`; pendaftaran email online masih menunggu konfigurasi RESEND_API_KEY dan AUTH_EMAIL_FROM.
- Cloudflare Pages sebagai hostname independen (`pages.dev`) **belum dapat dibuat** karena API token GitHub Actions mengalami HTTP 403 dan kurang izin `Account / Cloudflare Pages / Edit`. Tanpa izin itu, belum ada URL `pages.dev` valid untuk ditawarkan.

## Uji pada kartu XL/AXIS

1. Putuskan Wi-Fi dan buka alamat utama secara lengkap di Chrome memakai data AXIS/XL.
2. Buka alamat cadangan di tab lain. Ini hanya pengujian jalur koneksi; gunakan utama untuk login.
3. Bandingkan hasil dengan Wi-Fi/operator lain, kemudian catat kesalahan yang persis: `ERR_NAME_NOT_RESOLVED` (DNS), `ERR_CONNECTION_TIMED_OUT` (rute/koneksi), `ERR_SSL_PROTOCOL_ERROR` (TLS/intersepsi), `403`/Cloudflare 1020 (aturan keamanan), atau situs muncul tetapi CAPTCHA blank (host `challenges.cloudflare.com` bermasalah).
4. Bila DNS bermasalah, uji pengaturan Android → Jaringan & internet → DNS Pribadi → Otomatis, atau jika perlu `dns.google` / `one.one.one.one`, kemudian bandingkan dan kembalikan pengaturan semula bila tidak membantu. Operator tertentu dapat mengintersep DNS, dan pengaturan ini tidak dijamin memperbaiki koneksi.
5. Uji mode Samaran Chrome dan matikan sementara ekstensi adblock/VPN/DNS pemblokir hanya untuk membedakan penyebab; tidak perlu mencabut perlindungan keamanan secara permanen.
6. Bila situs utama bisa dibuka tetapi CAPTCHA login kosong, tekan **Muat ulang CAPTCHA**. Setelah 12 detik tanpa widget yang dapat dipakai, halaman sekarang memberikan pesan dan langkah penanganan, bukan membiarkan indikator pemuatan terus berjalan.

## Perbaikan website yang diterapkan

- Turnstile tidak dibuat saat panel masuk/daftar belum terlihat, supaya iframe tidak terpasang ketika `display:none`.
- Bila skrip sebelumnya masih memuat, browser menyambungkan lagi handler `load` dan `error`; permintaan yang gagal bisa diulang. Form tidak pernah menganggap CAPTCHA terlewati tanpa token yang valid dari Cloudflare.
- CAPTCHA menggunakan ukuran fleksibel, pesan saat pemuatan, dan pengawasan 12 detik saat widget benar-benar kosong.
- Pustaka tidak melebar melewati tepi layar dan semua kolom filter menggunakan kotak responsif dengan jarak konsisten pada lebar 320–767px. Konten bisa digulir hingga bagian terakhir di atas dock menu HP.

## Agar punya hostname independen yang lebih cocok untuk tes ISP

Penyedia server lain bisa lebih mudah dijangkau dari jaringan operator tertentu, tetapi tidak ada jaminan. Untuk mencoba Cloudflare Pages (`*.pages.dev`) tanpa membeli domain, pemilik akun harus memberikan API token yang punya izin **Account → Cloudflare Pages → Edit** (pada akun Cloudflare yang sama). Simpan token baru hanya di GitHub repository → Settings → Secrets and variables → Actions → `CLOUDFLARE_API_TOKEN`. Jangan kirim API token dalam chat atau mengunggahnya ke source code. Workflow `ARYANZZ — Free Pages alternate access` sudah ada dan bisa dicoba lagi setelah izinnya lengkap.

Jangan melakukan redirect global ke backup karena login online di backup belum siap dan kedua hostname `workers.dev` bisa terkena pembatasan ISP yang sama.
