# ARYANZZ · Remotion Tutorial Videos

Ini adalah **proyek sumber Remotion** untuk menghasilkan tutorial MP4 dari semua kartu menu Alat `data-panel` yang sudah ada pada `public/index.html`. Kartu yang ditambahkan nanti ikut terdeteksi.

```sh
cd remotion-tutorials
npm install
npm run studio
npm run render:all
```

`render:all` membuat MP4 di `public/tutorials/<panel-id>.mp4`, kemudian situs secara otomatis memutarnya di tombol **Tonton cara pakai**. Sebelum MP4 dirender, situs menggunakan panduan animasi dengan narasi `speechSynthesis` bahasa Indonesia. File MP4 yang dirender tanpa `audioSrc` belum memiliki narasi; untuk suara profesional tambahkan rekaman voiceover milik sendiri dan pass `audioSrc` ke Remotion.

Penggunaan Remotion tunduk pada lisensi penyedia. Tidak semua panel memiliki alur yang sama; deskripsi bawaan adalah storyboard awal dan perlu direview sebelum dipublikasikan sebagai tutorial final. Jangan mengunggah data pengguna, token, atau kata sandi ke video.
