# ARYANZZ: akses AXIS, XL, Telkomsel tanpa DNS pribadi

## Masalah yang ditemukan — 22 November 2026

Alamat utama: `https://aryanzz-donwloader.aryanz.workers.dev/`.

Pada jaringan AXIS, pemilik melaporkan situs gagal dimuat di Chrome/Google kecuali perangkat memakai DNS Pribadi. Hal ini **konsisten dengan masalah DNS operator**, tetapi belum ada pengukuran dari jaringan operator yang membuktikan penyebab pastinya.

Kegagalan alternatif Pages sudah tercatat di GitHub Actions pada job *ARYANZZ — Free Pages alternate access*. Permintaan Cloudflare Pages API mendapat **HTTP 403 / authentication error 10000**. Workflow untuk alternatif sudah ada, tetapi token tidak mempunyai **Account → Cloudflare Pages → Edit**.

## Perbaikan permanen yang disarankan

1. Di [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens), buat **API token baru** untuk akun yang sama dengan Worker utama, dengan izin **Account → Cloudflare Pages → Edit**. Tidak perlu memberi izin D1 atau Secrets kepada token Pages ini.
2. Simpan token melalui [GitHub repository Actions secrets](https://github.com/radithnyahaniphanip/Aryanzz-donwloader/settings/secrets/actions) dengan nama `CLOUDFLARE_PAGES_API_TOKEN`. Jangan masukkan token ke chat, kode frontend, atau commit GitHub.
3. Di [GitHub Actions](https://github.com/radithnyahaniphanip/Aryanzz-donwloader/actions/workflows/deploy-pages-alternate.yml), jalankan **ARYANZZ — Free Pages alternate access** (Run workflow). Job akan menerapkan konten HTML versi sama beserta proxy server-side `/api/*` menggunakan Cloudflare Service Binding.
4. Tunggu status verifikasi sukses untuk HTML dan `/api/auth/config` serta `/api/membership/payment-config`. **Jangan memublikasikan URL Pages sebelum pemeriksaan ini lulus**; kegagalan bisa membuat login atau Membership tidak berfungsi.
5. Uji dengan perangkat AXIS, XL, Telkomsel, Wi-Fi, tanpa DNS Pribadi. Catat hasil di tabel.

| Operator | DNS otomatis | workers.dev | pages.dev / domain utama baru | Kesalahan yang terlihat |
| --- | --- | --- | --- | --- |
| AXIS | Ya | Dilaporkan gagal | Belum diuji | Perlu screenshot browser |
| XL | Ya | Belum diuji langsung | Belum diuji | — |
| Telkomsel | Ya | Belum diuji | Belum diuji | — |
| Wi-Fi | Ya | Belum diuji | Belum diuji | — |

## Jika punya domain sendiri (opsi paling stabil)

Hubungkan domain milik pemilik ke Cloudflare Workers menggunakan **Custom Domains**. Cloudflare menyiapkan DNS dan sertifikat HTTPS otomatis. Perbarui `ARYANZZ_PUBLIC_ORIGIN` untuk domain utama setelah domain terbukti aktif, lalu tinjau host Turnstile, QRIS callback, login, SEO, dan cookie. Jalankan tes `tests/custom-domain-origin-smoke.mjs`.

Alamat `pages.dev` juga bisa terpengaruh pembatasan operator. Tidak ada cara dari JavaScript website untuk mengganti atau memperbaiki DNS operator sebelum halaman pertama berhasil dimuat. Jika perangkat tidak bisa membuka domain, aplikasi tidak bisa mengatasi kegagalan itu dari dalam halaman.

## Diagnostik yang aman

- Pada HP yang gagal, catat **teks error Chrome persis** (misalnya `DNS_PROBE_FINISHED_NXDOMAIN`, `ERR_CONNECTION_TIMED_OUT`, atau Cloudflare 1010). Ketiganya memerlukan perbaikan berbeda.
- Buka alamat yang sama dengan Wi-Fi tanpa VPN/DNS pribadi; jika hanya jaringan operator gagal, kirim error ke operator.
- Jangan arahkan pengguna menonaktifkan Play Protect atau membagikan akun dan kata sandi.
