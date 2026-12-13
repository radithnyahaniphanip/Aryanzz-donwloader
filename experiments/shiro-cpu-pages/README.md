# Shiro · Mode CPU (uji terpisah)
Halaman statis untuk menguji chat teks lokal melalui CPU/WebAssembly, sebagai jalur independen saat mesin utama tidak tersedia. Tidak mengganti deployment Shiro. Tidak memerlukan WebGPU, server inferensi, akun, atau kunci API. Performa dan kualitas tidak setara model server besar.

## Menjalankan
Dari folder ini, jalankan `python3 -m http.server 8080` lalu buka `http://localhost:8080/`. Alternatif: salin isi folder ke situs statis HTTPS, termasuk GitHub Pages bila repo dan visibilitasnya memang diizinkan untuk diterbitkan. Branch uji ini tidak menyalakan Pages otomatis.

Klik **Unduh & aktifkan model lokal**, tunggu status siap, lalu uji dengan pertanyaan pendek. Unduhan awal sekitar 512 MB untuk bobot, belum termasuk tokenizer dan runtime. Model bisa memakai memori jauh lebih besar daripada ukuran unduhan. Cache bergantung browser. Data unduhan dari CDN resmi dan Hub; pesan chat tidak dikirim ke mereka. Tidak ada clipboard, lampiran, browsing, atau tool eksternal. Tutup tab untuk membebaskan model dari memori.

## Verifikasi pengembang
`node --test contract.test.mjs` memeriksa batas konteks, pembacaan keluaran, dan indikator unduhan. Ini bukan benchmark model atau uji perangkat Android. Cara cek model nyata: aktifkan melalui browser, uji pertanyaan singkat, ulangi dengan WebGPU tidak tersedia, ukur waktu jawaban dan penggunaan memori.

## Sumber
- [Transformers.js 3.8.1](https://huggingface.co/docs/transformers.js/v3.8.1/en/index)
- [Bobot ONNX Qwen2.5 0.5B](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e/onnx)
- [GitHub Pages menjalankan situs statis, bukan server inferensi](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
