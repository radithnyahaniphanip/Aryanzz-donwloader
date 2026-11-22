# ARYANZZ V2 — Iklan website dan Membership bebas iklan selamanya

## Jenis iklan yang benar

ARYANZZ tidak lagi membuat kartu promosi homepage, tombol Shopee/Lazada, atau iklan palsu. Integrasi berikut menggunakan **Google AdSense Auto ads** yang dipasang pada halaman dari jaringan periklanan resmi. Penempatan perangkat seluler, termasuk *anchor ads*, ditentukan oleh pemilik akun melalui pengaturan Auto ads dan penyedia iklan; ARYANZZ tidak bisa menjamin iklan dari satu brand tertentu (misalnya Itemku). Google menentukan kreatif, kelayakan, dan pemenuhan inventori.

## Aktivasi oleh pengelola

1. Daftar/login ke [Google AdSense](https://adsense.google.com/). Tambahkan website publik ARYANZZ yang kamu miliki dan selesaikan verifikasi/peninjauan situs.
2. Di AdSense, buka **Ads**, aktifkan Auto ads dan salin **Publisher ID** milik akunmu, bentuk `ca-pub-1234567890123456`. Jangan gunakan nomor contoh.
3. Cloudflare Dashboard → Workers & Pages → Worker **aryanzz-donwloader** → Settings → Variables and Secrets:
   - `ADSENSE_PUBLISHER_ID`: Publisher ID `ca-pub-XXXXXXXXXXXXXXXX` asli milikmu
   - `ADSENSE_AUTO_ADS_ENABLED`: `true`
   Tidak ada biaya API key untuk integrasi ini, tetapi akun AdSense dan kepatuhan kebijakannya tetap diperlukan.
4. Deploy bila perlu dan periksa `GET /api/ads/config`: `enabled: true` hanya jika kedua variabel valid. Periksa juga status persetujuan iklan pada akun AdSense.
5. Saat kedua variabel benar, Worker secara otomatis menerbitkan `/ads.txt` berisi baris seller AdSense dari Publisher ID yang terkonfigurasi (`google.com, pub-..., DIRECT, f08c47fec0942fa0`). Jangan menerbitkan nomor contoh. Jika belum diatur, `/ads.txt` mengembalikan HTTP 404. Pastikan verifikasi persetujuan situs berhasil di dashboard AdSense.

Worker menggunakan `keep_vars = true` agar variabel dashboard tetap dipertahankan saat rilis. Nilai publisher ID bersifat publik dan bukan API key pembayaran. **Jangan** kirim token pembayaran / API rahasia di chat.

## Frekuensi dan penolakan iklan

- Iklan pertama boleh dimuat **segera** saat pengguna membuka halaman, jika penayang disetujui, izin iklan aktif, dan hak Membership tidak bebas iklan. Setelah pemuatan skrip berhasil, kesempatan penayangan pada kunjungan pengguna berikutnya memakai jeda bertahap **2 → 4 → 7 → 12 → 20 → 30 → 45 → 60 → 90 → 120 → 180 menit**, lalu tetap **180 menit (3 jam)**. Jeda dihitung antar pemuatan skrip yang berhasil, disimpan pada browser yang sama, dan **bukan jaminan iklan tayang/impresi**.
- Tidak ada auto-refresh, pemuatan ulang iklan, atau refresh halaman terjadwal. Peluang berikutnya hanya terjadi ketika pengunjung **membuka/memuat ulang halaman dengan tindakannya sendiri** setelah masa jeda berlalu. Ini sesuai larangan auto-refresh iklan AdSense.
- **Jangan tampilkan ini** atau **Privacy → Jangan tampilkan ini · 3 jam** mengatur penyembunyian iklan selama 3 jam pada browser tersebut dan menavigasi ulang halaman agar skrip iklan tidak lagi dimuat.
- Browser lain, mode penyamaran, atau penghapusan data situs punya preferensi terpisah. Jaringan periklanan dapat memilih beberapa penempatan atau tidak menayangkan iklan sama sekali; ini bukan janji maksimum jumlah impresi.
- Tidak ada banner beranda palsu, redirect paksa, atau tombol ke marketplace.

## Bebas iklan selamanya dari Membership

Varian **Tahunan** untuk Starter, Pro, Ultra, Max; dan **Max Bulanan** memberikan hak **bebas iklan selamanya** setelah pembayarannya benar-benar berstatus `paid` pada server AirPay. Harga paket yang sudah ditetapkan tidak berubah. Max Mingguan dan paket Bulanan Starter/Pro/Ultra tidak memberikan hak permanen. 

Server Durable Object menyimpan referensi pesanan berbayar. Untuk setiap halaman, browser membaca `/api/membership/ads-entitlement` dan hanya memuat iklan setelah status user terverifikasi tidak punya hak permanen. Jika layanan otorisasi tidak dapat diperiksa, iklan **tidak** dimuat (fail closed). Manfaat tetap berlaku setelah tanggal Membership habis, namun tidak berlaku jika transaksi dasarnya dibatalkan/direfund.

Riwayat pembelian yang memenuhi syarat juga dibaca dari catatan pembayaran server lama (backfill) dan dapat dimigrasikan dari perangkat ke akun yang ditautkan. Tidak ada tombol lokal untuk mengaktifkan status berbayar tanpa pembayaran.

## Verifikasi

Jalankan `npm run test:release`, lalu tinjau GitHub Actions rilis dan pembukaan laman pada Android/desktop. Cek `/api/ads/config`, `/api/membership/ads-entitlement`, dan kartu Membership. **Jangan** menyatakan iklan atau QRIS beroperasi tanpa verifikasi di akun penyedia masing-masing.

**Catatan domain:** nama `*.workers.dev` tidak dijamin diterima Google AdSense. Jika pemeriksaan situs tidak menerima subdomain tersebut, gunakan domain kustom yang kamu miliki dan selesaikan pemeriksaan ulang. Tidak ada mekanisme sah untuk mengakali verifikasi atau memaksa jaringan memilih iklan brand tertentu.
