/* ARYANZZ Avatar + headless AI-language engine; no separate Language Studio UI. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const canvas = $("aryAvatarCanvas");
  const style = $("aryAvatarStyle"), tone = $("aryAvatarColor");
  const mood = $("aryAvatarMood"), accessory = $("aryAvatarAccessory");
  const status = $("aryAvatarStatus");
  // Language controls must work even if a browser disables Canvas.
  if (canvas && style && tone && mood && accessory) {
  const ctx=canvas.getContext("2d");
  if (ctx) {
  let seed=42;
  const palette=["#6d5df5","#29b6c8","#f59a58","#ef75ac","#3ac68a","#e4bb5f","#8fa9f8","#d86fe4"];
  const styles=["anime","voxel","pixel","comic","chibi","cyber","robot","minimal","fantasy"];
  const moods=["smile","cool","happy","calm","wink"];
  const accessories=["none","glasses","headphones","cap","halo","star"];
  const randomUint=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  function rnd(n){let x=(seed + n * 0x9e3779b9)>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}
  function hexToRgb(hex){
    const v=hex.replace("#","");return [parseInt(v.slice(0,2),16),parseInt(v.slice(2,4),16),parseInt(v.slice(4,6),16)];
  }
  function shade(hex,f){return "#"+hexToRgb(hex).map(v=>Math.max(0,Math.min(255,Math.round(v*f))).toString(16).padStart(2,"0")).join("")}
  function box(x,y,w,h,c,r=0){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  function ellipse(x,y,rx,ry,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
  function line(x1,y1,x2,y2,c,w=6){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  function polygon(points,c){ctx.fillStyle=c;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
  function background(){
    const p=tone.value,grad=ctx.createLinearGradient(0,0,512,512);
    grad.addColorStop(0,shade(p,.48));grad.addColorStop(.54,p);grad.addColorStop(1,shade(p,.3));
    box(0,0,512,512,grad);
    for(let i=0;i<16;i++){
      const x=40+rnd(i+1)*440,y=30+rnd(i+40)*380,r=6+rnd(i+80)*19;
      ellipse(x,y,r,r,"#ffffff"+(i%3===0?"44":"19"));
    }
    ellipse(256,510,226,77,"#0a153975");
  }
  function regularFace(type){
    const isRobot=type==="robot",isChibi=type==="chibi",isCyber=type==="cyber";
    const skin=["#efbe9b","#ca916d","#f2c6b2","#9e7254","#eed5af"][Math.floor(rnd(31)*5)];
    const hair=["#20283b","#593a3f","#293b52","#704b38","#d8c1a6"][Math.floor(rnd(17)*5)];
    ellipse(256,499,178,155,shade(tone.value,.62));
    box(204,369,104,85,skin,21);
    const rx=isChibi?153:134,ry=isChibi?161:172;
    ellipse(256,272,rx,ry,isRobot?"#b6cfdb":skin);
    if(isRobot){
      box(144,207,224,130,"#142744",30);box(164,223,183,86,"#73e1ff",22);
    }else{
      ellipse(128,280,22,40,skin);ellipse(384,280,22,40,skin);
      ellipse(189,244,23,28,shade(skin,.92));ellipse(322,244,23,28,shade(skin,.92));
    }
    polygon([[121,231],[132,170],[156,119],[204,101],[253,119],[315,98],[360,130],[390,178],[379,221],[351,197],[332,171],[300,185],[272,162],[231,201],[206,176],[166,217]],hair);
    if(type==="fantasy"){
      polygon([[126,264],[76,198],[159,233]],skin);
      polygon([[381,264],[436,198],[356,233]],skin);
    }
    const eyeY=isChibi?281:284,eyew=type==="anime"||isChibi?23:17;
    if(mood.value==="wink"){
      line(176,eyeY,218,eyeY+1,"#182037",8);
      ellipse(324,eyeY,eyew,21,"#172338");
    }else if(mood.value==="cool"){
      box(171,eyeY-1,53,9,"#172338",4);box(294,eyeY-1,53,9,"#172338",4);
    }else{
      ellipse(195,eyeY,eyew, type==="anime"||isChibi?30:22,"#172338");
      ellipse(323,eyeY,eyew,type==="anime"||isChibi?30:22,"#172338");
      ellipse(200,eyeY-10,5,7,"#ffffff");
      ellipse(329,eyeY-10,5,7,"#ffffff");
    }
    if(mood.value==="happy"){
      ctx.strokeStyle="#5d2d3d";ctx.lineWidth=9;ctx.beginPath();ctx.arc(256,336,38,0,Math.PI);ctx.stroke();
    }else if(mood.value==="calm"){
      line(234,348,279,348,"#753d4f",6);
    }else{
      ctx.strokeStyle="#76364b";ctx.lineWidth=8;ctx.beginPath();ctx.arc(258,328,29,.15,Math.PI-.15);ctx.stroke();
    }
    if(isCyber){
      box(176,271,158,8,"#84edff",3);
      line(356,208,394,162,"#66eaff",8);
      box(100,286,38,74,"#17213f",7);
    }
    if(type==="comic"){
      ctx.strokeStyle="#121f39";ctx.lineWidth=10;ctx.beginPath();ctx.ellipse(256,272,rx,ry,0,0,Math.PI*2);ctx.stroke();
    }
    if(type==="minimal"){
      box(156,129,200,22,hair,9);
    }
  }
  function pixelFace(){
    const c=document.createElement("canvas");c.width=64;c.height=64;
    const x=c.getContext("2d");x.imageSmoothingEnabled=false;
    const block=(a,b,w,h,color)=>{x.fillStyle=color;x.fillRect(a,b,w,h)};
    const skin=["#e9b48a","#c38f74","#f6cbb2","#a37758"][Math.floor(rnd(10)*4)];
    block(0,0,64,64,shade(tone.value,.7));
    for(let i=0;i<25;i++)block(Math.floor(rnd(i+5)*64),Math.floor(rnd(i+40)*64),2,2,"#ffffff44");
    block(9,49,46,16,shade(tone.value,.43));block(22,44,20,10,skin);
    block(15,18,34,34,skin);block(13,17,38,8,"#27283c");
    block(13,21,7,10,"#27283c");block(42,21,9,10,"#27283c");
    block(22,33,6,6,"#192139");block(37,33,6,6,"#192139");
    if(mood.value==="wink")block(36,36,8,2,"#192139");
    block(28,45,9,2,"#893b50");
    if(mood.value==="happy")block(27,43,11,5,"#7c3750");
    ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,512,512);ctx.imageSmoothingEnabled=true;
  }
  function voxelFace(){
    const p=tone.value,skin=["#e9b591","#b8845c","#f4c2aa"][Math.floor(rnd(24)*3)];
    ellipse(256,525,211,149,shade(p,.58));
    polygon([[109,195],[172,144],[355,144],[415,205],[415,386],[354,430],[176,430],[108,380]],shade(skin,.76));
    polygon([[109,195],[168,150],[352,150],[306,197]],shade(skin,1.12));
    box(130,201,262,199,skin,0);
    polygon([[392,201],[415,190],[415,381],[392,399]],shade(skin,.83));
    box(139,170,245,72,"#252d3f");
    box(140,180,60,99,"#252d3f");
    box(340,180,44,87,"#252d3f");
    box(177,298,48,19,"#23263a");
    box(299,298,48,19,"#23263a");
    if(mood.value==="wink")box(296,307,55,7,"#23263a");
    box(231,357,63,mood.value==="happy"?26:10,"#773d4a");
    if(mood.value==="happy")box(241,357,44,9,"#f5d6bd");
    box(189,420,133,47,skin,0);
    box(92,463,329,95,shade(p,.58),0);
  }
  function accessoriesDraw(){
    const a=accessory.value;
    if(a==="glasses"){
      ctx.strokeStyle="#102136";ctx.lineWidth=12;
      ctx.strokeRect(150,265,92,64);ctx.strokeRect(276,265,92,64);line(240,282,279,282,"#18223e",10);
    }else if(a==="headphones"){
      ctx.strokeStyle="#1b2442";ctx.lineWidth=21;ctx.beginPath();ctx.arc(256,258,171,Math.PI,Math.PI*2);ctx.stroke();
      box(76,266,44,109,"#c5e3ff",17);box(393,266,44,109,"#c5e3ff",17);
    }else if(a==="cap"){
      box(137,129,241,55,shade(tone.value,.5),16);box(220,177,206,23,shade(tone.value,.33),7);
    }else if(a==="halo"){
      ctx.strokeStyle="#ffe8a0";ctx.lineWidth=13;ctx.beginPath();ctx.ellipse(258,121,115,29,0,0,Math.PI*2);ctx.stroke();
    }else if(a==="star"){
      polygon([[413,113],[424,147],[461,147],[431,170],[441,207],[413,182],[380,205],[392,169],[364,147],[401,147]],"#fff0a1");
    }
  }
  function paint(){
    ctx.clearRect(0,0,512,512);
    background();
    if(style.value==="pixel")pixelFace();
    else if(style.value==="voxel")voxelFace();
    else regularFace(style.value);
    accessoriesDraw();
    box(18,468,139,25,"#0a153888",11);
    ctx.fillStyle="#e6f8ff";ctx.font="bold 13px system-ui";ctx.fillText("ARYANZZ AVATAR",32,485);
    if(status)status.textContent="Avatar "+style.options[style.selectedIndex].text+" siap. Seed #"+String(seed>>>0);
  }
  function vary(){
    seed=randomUint();
    style.value=styles[Math.floor(rnd(1)*styles.length)];
    mood.value=moods[Math.floor(rnd(2)*moods.length)];
    accessory.value=accessories[Math.floor(rnd(3)*accessories.length)];
    tone.value=palette[Math.floor(rnd(4)*palette.length)];
    paint();
  }
  function download(){
    const link=document.createElement("a");
    link.download="aryanzz-avatar-"+style.value+"-"+(seed>>>0)+".png";
    link.href=canvas.toDataURL("image/png");
    document.body.appendChild(link);link.click();link.remove();
  }
  function applyShiroProfile(){
    try{
      const dataUrl=canvas.toDataURL("image/jpeg",.82);
      window.dispatchEvent(new CustomEvent("aryanzz:shiro-avatar-selected",{detail:{dataUrl}}));
      if(status)status.textContent="Avatar dibuat dan dikirim ke profil Shiro.";
    }catch{
      if(status)status.textContent="Avatar Shiro tidak dapat dibuat pada perangkat ini.";
    }
  }
  function applyProfile(){
    const key="aryanzz.profile.design.v25";
    try{
      const record=JSON.parse(localStorage.getItem(key)||"{}");
      record.avatar=canvas.toDataURL("image/jpeg",.82);
      record.avatarAnimated=false;
      localStorage.setItem(key,JSON.stringify(record));
      window.dispatchEvent(new CustomEvent("aryanzz:profile-assets-updated"));
      if(status)status.textContent="Avatar tersimpan sebagai foto profil di browser ini.";
    }catch(e){
      if(status)status.textContent="Gagal menyimpan avatar. Periksa ruang penyimpanan browser.";
    }
  }
  for(const el of [style,tone,mood,accessory])el.addEventListener("change",paint);
  $("aryAvatarRandom")?.addEventListener("click",vary);
  $("aryAvatarDownload")?.addEventListener("click",download);
  $("aryAvatarApply")?.addEventListener("click",applyProfile);
  $("aryAvatarApplyShiro")?.addEventListener("click",applyShiroProfile);
  paint();
  }
  }

  const aiAvatarButton=$("aryAvatarAiCreate");
  aiAvatarButton?.addEventListener("click",()=>{
    const modeField=$("aryAiMode"),promptField=$("aryAiPrompt");
    if(!modeField||!promptField){
      if(status)status.textContent="Shiro AI belum siap. Buka kembali Avatar Studio setelah halaman selesai dimuat.";
      return;
    }
    if(promptField.value.trim()&&!window.confirm("Ganti pesan yang masih ada di composer Shiro dengan prompt avatar baru?"))return;
    const visualStyle=$("aryAvatarAiStyle")?.selectedOptions?.[0]?.textContent||"Fotorealistis";
    const extra=String($("aryAvatarAiPrompt")?.value||"").trim().slice(0,600);
    const expression=mood?.selectedOptions?.[0]?.textContent||"Ramah";
    const accessoryText=accessory?.selectedOptions?.[0]?.textContent||"Tanpa aksesori";
    const accent=tone?.value||"#6d5df5";
    const imagePrompt=[
      "Create one original profile portrait for Shiro ARYANZZ, a fictional virtual AI assistant character. The portrait should feel warm, approachable and expressive like a polished human-facing digital companion, while remaining clearly an original fictional character. Compose it for a clean profile crop.",
      "Visual style: "+visualStyle+".",
      "Composition: centered head-and-shoulders portrait, one face only, direct gentle eye contact, natural facial detail, balanced framing, clean uncluttered background, premium studio lighting and crisp professional finish.",
      "Color direction: deep midnight navy with cyan accents and restrained violet highlights; use "+accent+" as a subtle accent color.",
      "Expression: "+expression+". Accessories: "+accessoryText+".",
      "Do not depict or imitate a real person. No text, letters, logos, watermark, user interface, border, collage or extra faces.",
      extra?"Additional direction: "+extra:""
    ].filter(Boolean).join(" ");
    modeField.value="image";
    modeField.dispatchEvent(new Event("change",{bubbles:true}));
    promptField.value=imagePrompt;
    promptField.dispatchEvent(new Event("input",{bubbles:true}));
    window.aryanzzShowPanel?.("aiStudio");
    requestAnimationFrame(()=>{
      promptField.focus();
      promptField.scrollIntoView({block:"nearest"});
    });
    if(status)status.textContent="Prompt avatar AI sudah disiapkan di Shiro. Periksa biaya Credits pada composer, lalu tekan Kirim untuk membuat gambar.";
  });

  /* Full-site UI localization. Languages are sourced from the provider's
   * verified list, not a hand-written collection of abbreviated ISO codes.
   * The Worker owns the translation key; the browser never receives it.
   */
  // Language commands now live inside ARYANZZ AI. Detached DOM controls
  // preserve the existing translation/caching machinery without a settings UI.
  const lselect=$("aryLanguageSelect")||document.createElement("select");
  const search=$("aryLanguageSearch")||document.createElement("input");
  const info=$("aryLanguageStatus")||document.createElement("output");
  const apply=$("aryLanguageApply")||document.createElement("button");
  const reset=$("aryLanguageReset")||document.createElement("button");
  const retry=$("aryLanguageRetry")||document.createElement("button");
  const quick=[...document.querySelectorAll("#aryLanguageQuick [data-language-code]")];
  function updateQuick(lang){
    for(const button of quick){
      const active=button.dataset.languageCode===lang;
      button.classList.toggle("active",active);
      button.setAttribute("aria-pressed",String(active));
    }
  }
  const STORAGE_KEY="aryanzz.ui.language.v4"; // Reset stale pre-repair locale choices to Indonesian once.
  const originals=new WeakMap(),lastOutput=new WeakMap();
  const attrOriginals=new WeakMap();
  const textCache=new Map();
  // Human-reviewed offline fallback for common navigation and membership UI.
  // Useful when the public Google translation endpoint temporarily returns 429.
  const OFFLINE_UI={
    en:{
      "Pusat Alat":"Tool Center",
      "Temukan alat untuk mengelola media, membuat konten, dan menyelesaikan pekerjaan. Pilih kategori atau cari nama alat.":"Find tools to manage media, create content, and get things done. Choose a category or search for a tool.",
      "CARI ALAT":"SEARCH TOOLS",
      "Buat avatar anime, voxel, pixel, komik, robot, dan lainnya. Ekspor PNG lokal.":"Create anime, voxel, pixel, comic, and robot avatars. Export PNG locally.",
      "Pilih bahasa resmi dan terjemahkan tampilan seluruh website melalui layanan penerjemah.":"Choose a supported language to translate the website.",
      "Ukur kecepatan jaringan dan latensi.":"Measure network speed and latency.",
      "Validasi format tautan dan buka situs.":"Validate links and open websites.",
      "Periksa pengalihan shortlink SFL dan tampilkan tujuan.":"Check shortlink redirects and reveal destinations.",
      "Lihat sesi aktif dan ringkasan kunjungan.":"View active sessions and visitor summaries.",
      "Pilih paket Starter, Pro, Ultra, atau Max.":"Choose a Starter, Pro, Ultra, or Max plan.",
      "Pustaka media lokal, pemutar video, antrean unduhan, dan penyimpanan.":"Local media library, video player, download queue, and storage.",
      "Atur beberapa unduhan dalam antrean.":"Manage multiple queued downloads.",
      "Trim, filter, teks, audio, subtitle, dan ekspor.":"Trim, filter, add text, audio, and subtitles, then export.",
      "Kenali lagu dari audio, video, atau mikrofon.":"Find songs from audio, video, or microphone input.",
      "Ubah video MP4 menjadi audio MP3 langsung di perangkat.":"Convert MP4 video into MP3 audio directly on your device.",
      "Riwayat unduhan dan daftar favorit.":"Download history and favorites.",
      "Edit stiker secara manual, ekspor PNG dan WebP, buat GIF, serta tambahkan stiker ke video MP4.":"Edit stickers, export PNG/WebP, make GIFs, and add stickers to MP4 videos.",
      "Unduh, edit, atur rasio, resolusi, dan ekspor gambar.":"Download, edit, resize, and export images.",
      "Alat dokumen dan pengolah teks.":"Document and text-processing tools.",
      "Satu editor kode otomatis, preview, build APK, ikon, dan versi aplikasi.":"Code editor, preview, APK builder, icon, and version settings.",
      "Buat dan unduh kode QR.":"Create and download QR codes.",
      "Buat gradasi warna, salin CSS, dan ekspor PNG.":"Create color gradients, copy CSS, and export PNG.",
      "Profil, ID akun, dan data pribadi.":"Profile, account ID, and personal details.",
      "Ubah bahasa menu yang sedang digunakan. Terjemahan disimpan otomatis di perangkat agar lebih cepat dan hemat kuota.":"Change the language of the active menu. Translations are saved for faster, low-data use.",
      "Penerjemahan berjalan bertahap hanya pada menu yang dibuka. Koneksi ke penyedia gratis dapat dibatasi sementara; teks yang sudah diterjemahkan tetap tersimpan. Nama file, identitas akun, dan konten pribadi tidak dikirim.":"Only the active menu is translated. Free access may be limited, but saved translations remain available. Private files and account details are not submitted.",
      "Bagian video yang ingin diperiksa":"Video segment to analyze",
      "Kenali vokal dari file (AI lokal)":"Recognize vocals from file (local AI)",
      "Temukan Musik dari Lirik & Video":"Find Music from Lyrics and Video",
      "Ambil lirik dari video/audio":"Extract lyrics from video or audio",
      "Cari judul berdasarkan lirik":"Find a song from lyrics",
      "Cara mencari lagu":"How to search for a song",
      "Kata-kata lagu, judul atau nama artis":"Lyrics, title, or artist",
      "Riwayat pencarian":"Search history",
      "Lengkapi terjemahan yang tertunda":"Complete unfinished translations",
      "Beranda":"Home","Alat":"Tools","Pustaka":"Library","Pemilik":"Owner",
      "Profil":"Profile","Member":"Membership","Notifikasi":"Notifications",
      "Semua alat":"All tools","Kembali ke Pusat Alat":"Back to Tools",
      "Pilih level keanggotaanmu":"Choose your membership plan",
      "Bahasa Indonesia":"Indonesian","Terapkan bahasa":"Apply language",
      "Cari bahasa":"Search languages","Bahasa pilihan":"Selected language",
      "Pilihan cepat":"Quick choices","Riwayat unduhan":"Download history",
      "Cari judul":"Search by title","Buka":"Open","Unduh":"Download",
      "Tambah ke keranjang":"Add to cart","Lanjut checkout":"Proceed to checkout",
      "Kamu menggunakan ARYANZZ Free":"You are using ARYANZZ Free",
      "Pilih paket untuk membuka fasilitas member.":"Choose a plan to unlock member features.",
      "Status akun":"Account status","Akses 7 hari":"7-day access",
      "Bulanan":"Monthly","Mingguan":"Weekly","Tahunan":"Yearly",
      "Cari lagu dari lirik":"Find a song from lyrics",
      "Pilih video atau audio":"Choose a video or audio file",
      "Belum ada file dipilih":"No file selected",
      "Hapus riwayat":"Clear history",
      "Belum ada hasil tersimpan.":"No saved results.",
      "Music Finder":"Music Finder",
      "Buat APK":"Build APK","Jalankan preview":"Run preview",
      "Pilih Semua Kode":"Select all code","Hapus Seluruh Kode":"Clear all code",
      "Pilih bahasa":"Choose a language","Terjemahan":"Translation"
    },
    ms:{
      "Pusat Alat":"Pusat Alat",
      "Pilih bahasa resmi dan terjemahkan tampilan seluruh website melalui layanan penerjemah.":"Pilih bahasa yang disokong untuk menterjemah paparan laman web.",
      "Kenali lagu dari audio, video, atau mikrofon.":"Kenal pasti lagu daripada audio, video atau mikrofon.",
      "Bagian video yang ingin diperiksa":"Bahagian video yang hendak diperiksa",
      "Temukan Musik dari Lirik & Video":"Cari Muzik daripada Lirik dan Video",
      "Lengkapi terjemahan yang tertunda":"Lengkapkan terjemahan yang tertangguh",
      "Beranda":"Laman utama","Alat":"Alat","Pustaka":"Pustaka",
      "Pemilik":"Pemilik","Profil":"Profil","Member":"Keahlian",
      "Notifikasi":"Pemberitahuan","Semua alat":"Semua alat",
      "Kembali ke Pusat Alat":"Kembali ke Pusat Alat",
      "Pilih level keanggotaanmu":"Pilih pelan keahlian anda",
      "Bahasa Indonesia":"Bahasa Indonesia","Terapkan bahasa":"Gunakan bahasa",
      "Cari bahasa":"Cari bahasa","Bahasa pilihan":"Bahasa pilihan",
      "Pilihan cepat":"Pilihan pantas","Riwayat unduhan":"Sejarah muat turun",
      "Cari judul":"Cari tajuk","Buka":"Buka","Unduh":"Muat turun",
      "Tambah ke keranjang":"Tambah ke troli","Lanjut checkout":"Teruskan pembayaran",
      "Kamu menggunakan ARYANZZ Free":"Anda menggunakan ARYANZZ Free",
      "Pilih paket untuk membuka fasilitas member.":"Pilih pelan untuk membuka ciri keahlian.",
      "Status akun":"Status akaun","Akses 7 hari":"Akses 7 hari",
      "Bulanan":"Bulanan","Mingguan":"Mingguan","Tahunan":"Tahunan",
      "Cari lagu dari lirik":"Cari lagu melalui lirik",
      "Pilih video atau audio":"Pilih video atau audio",
      "Belum ada file dipilih":"Belum ada fail dipilih",
      "Hapus riwayat":"Padam sejarah",
      "Belum ada hasil tersimpan.":"Belum ada hasil disimpan.",
      "Music Finder":"Pencari Muzik",
      "Buat APK":"Bina APK","Jalankan preview":"Jalankan pratonton",
      "Pilih Semua Kode":"Pilih semua kod","Hapus Seluruh Kode":"Padam semua kod",
      "Pilih bahasa":"Pilih bahasa","Terjemahan":"Terjemahan"
    }
  };

   const TRANSLATION_CACHE_KEY="aryanzz.ui.translation-cache.v5"; // Discard stale/mixed translations from earlier releases.
   const LANGUAGE_CACHE_KEY="aryanzz.ui.language-catalog.v1";
   try {
     const rows=JSON.parse(localStorage.getItem(TRANSLATION_CACHE_KEY)||"[]");
     if(Array.isArray(rows))for(const entry of rows.slice(-2600))
       if(Array.isArray(entry)&&typeof entry[0]==="string"&&typeof entry[1]==="string")
         textCache.set(entry[0],entry[1]);
   }catch{}
   function saveTranslationCache(){
     try{localStorage.setItem(TRANSLATION_CACHE_KEY,JSON.stringify([...textCache].slice(-2600)))}catch{}
   }
  const excludedSelector=[
    "script","style","noscript","svg","canvas","code","pre","textarea",
    "[data-i18n-ignore]",
    "[contenteditable]","#aryLanguageSelect","#aryLanguageStatus",
    "#aryAiMessages","#aryAiPrompt","#aryAiThreads",
    "#profileAvatar","#profileAccountEmail","#profileRandomId",
    "#profileName","#profileDisplayName","#membershipQrCode","#membershipQrImage",
    ".ary-library-file-name",".download-filename",
    "#history .ary-library-item","#history .ary-library-card",
    "#membershipHistory",".ary-membership-history",
    "#profile .ary-profile2-name","#profile .ary-profile2-bio",
    "[data-user-generated]","[data-private]",
    ".v674-audio-inline-main b",".v674-search-result h3"
  ].join(",");
  let availableLanguages=[],serviceReady=false,freeTier=false,selected="id",generation=0;
  let running=false,observer=null,pendingTimer=null,precacheSerial=0,dirtyWhileRunning=false;
  const clean=raw=>String(raw||"").trim();
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function t(msg){info.textContent=msg;}
  function retryVisible(visible){if(retry)retry.hidden=!visible;}
  function eligible(str){
    const text=clean(str);
    if(text.length<2||text.length>400)return false;
    // Never send likely personal/account details, URLs, secrets or binary
    // contents to a paid third-party translator.
    if(/https?:\/\/|www\.|@[a-z0-9.-]+\.[a-z]{2,}|\bARY-[A-Z0-9-]{6,}\b|\b(?:ak_live|ak_test|sk_live|sk_test)_[A-Z0-9]+\b/i.test(text))return false;
    if(!/[\p{L}]/u.test(text))return false;
    if(/^[0-9\s.,:/#+%()_*-]+$/.test(text))return false;
    return true;
  }
  function excluded(node,includeHidden=false){
    const p=node.nodeType===Node.ELEMENT_NODE?node:node.parentElement;
    if(!p||p.closest(excludedSelector))return true;
    // The HTML root deliberately blocks browser auto-translation, but must
    // not block this site's own language engine. Honor nested opt-out regions.
    const protectedRegion=p.closest("[translate='no'],.notranslate");
    if(protectedRegion&&protectedRegion!==document.documentElement&&protectedRegion!==document.body)return true;
    if(includeHidden)return false;
    return !!(p.closest("[hidden],[aria-hidden='true']")||p.getClientRects().length===0);
  }
  function collectNodes(includeHidden=false){
    const refs=new Map(),roots=[document.body];
    for(const root of roots){
      if(!root)continue;
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      let node;
      while(node=walker.nextNode()){
        if(excluded(node,includeHidden))continue;
        if(!originals.has(node))originals.set(node,node.nodeValue);
        const original=originals.get(node);
        if(!eligible(original))continue;
        if(!refs.has(original))refs.set(original,[]);
        refs.get(original).push({node,kind:"text",original});
      }
      for(const el of root.querySelectorAll("[placeholder],[title],[aria-label],input[type=button],input[type=submit],input[type=reset]")){
        if(excluded(el,includeHidden))continue;
        let map=attrOriginals.get(el);
        if(!map){map={};attrOriginals.set(el,map);}
        for(const kind of ["placeholder","title","aria-label",...(el.matches("input[type=button],input[type=submit],input[type=reset]")?["value"]:[])]){
          if(!el.hasAttribute(kind))continue;
          if(!Object.hasOwn(map,kind))map[kind]=el.getAttribute(kind);
          const original=map[kind];
          if(!eligible(original))continue;
          if(!refs.has(original))refs.set(original,[]);
          refs.get(original).push({node:el,kind,original});
        }
      }
    }
    return refs;
  }
  function setLeafDirection(node,rtl){
    const el=node?.parentElement;
    // Do not invert document, navigation, grids or flex containers.
    if(!el||el.childElementCount||!["SPAN","P","SMALL","LABEL","H1","H2","H3","H4","B","STRONG","EM","LI","OUTPUT","BUTTON","A"].includes(el.tagName))return;
    if(rtl){
      if(!el.hasAttribute("data-ary-original-dir"))el.setAttribute("data-ary-original-dir",el.getAttribute("dir")??"");
      el.setAttribute("dir","rtl");el.classList.add("ary-rtl-copy");
    }else if(el.hasAttribute("data-ary-original-dir")){
      const before=el.getAttribute("data-ary-original-dir");
      if(before)el.setAttribute("dir",before);
      else el.removeAttribute("dir");
      el.removeAttribute("data-ary-original-dir");el.classList.remove("ary-rtl-copy");
    }
  }
  function commit(ref,value,rtl=false){
    if(ref.kind==="text"){
      if(!ref.node.isConnected)return;
      ref.node.nodeValue=value;
      lastOutput.set(ref.node,value);
      setLeafDirection(ref.node,rtl);
    }else if(ref.node.isConnected){
      ref.node.setAttribute(ref.kind,value);
    }
  }
  function restore(){
    // Reset hidden tabs too, otherwise Arabic/English remains after switching to Indonesian.
    const refs=collectNodes(true);
    for(const rows of refs.values())for(const ref of rows)commit(ref,ref.original);
  }
  async function translateBatch(lang,texts){
    const response=await fetch("/api/i18n/translate",{
      method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({to:lang,texts}),
      credentials:"same-origin"
    });
    const body=await response.json().catch(()=>({}));
    if(!response.ok||!body.ok||!Array.isArray(body.translations)||body.translations.length!==texts.length)
      throw Error(body.error||"Penerjemah tidak dapat dihubungi.");
    return body.translations;
  }
  async function translatePage(lang,token){
    const refs=collectNodes();
    const staged=new Map();
    const missing=[];
    for(const original of refs.keys()){
      const cacheKey=lang+"\u0000"+original;
      // Exact offline translations and previously verified cache entries are
      // staged, never painted until the complete visible batch is ready.
      const offline=OFFLINE_UI[lang]?.[original.trim()];
      if(offline&&!textCache.has(cacheKey))textCache.set(cacheKey,offline);
      const cached=textCache.get(cacheKey);
      if(cached)staged.set(original,cached);
      else missing.push(original);
    }

    const BATCH=12;
    let done=0,failed=false;
    for(let pos=0;pos<missing.length;pos+=BATCH){
      if(token!==generation)return;
      if(!serviceReady){failed=true;break;}
      const slice=missing.slice(pos,pos+BATCH);
      try{
        const result=await translateBatch(lang,slice);
        if(token!==generation)return;
        if(result.some(value=>!String(value||"").trim()))
          throw Error("Penerjemah mengembalikan teks kosong.");
        result.forEach((value,index)=>{
          const translated=String(value);
          staged.set(slice[index],translated);
          textCache.set(lang+"\u0000"+slice[index],translated);
        });
        done+=slice.length;
        t("Menyiapkan terjemahan "+labelFor(lang)+" — "+done+" dari "+missing.length+" teks…");
      }catch(error){
        failed=true;
        break;
      }
      await sleep(160);
    }
    if(token!==generation)return;

    if(failed||staged.size!==refs.size){
      // Never leave the website half Indonesian and half translated when a
      // public translation provider throttles or returns incomplete data.
      restore();
      document.documentElement.lang="id";
      document.documentElement.dir="ltr";
      selected="id";
      lselect.value="id";
      updateQuick("id");
      try{
        localStorage.setItem(STORAGE_KEY,"id");
      }catch{}
      precacheSerial++;
      retryVisible(false);
      t("Terjemahan belum lengkap. Seluruh halaman dikembalikan ke Bahasa Indonesia agar teks tidak tercampur. Silakan coba lagi saat layanan tersedia.");
      saveTranslationCache();
      return;
    }

    saveTranslationCache();
    let applied=0;
    for(const [original,rows] of refs){
      const translation=staged.get(original);
      if(!translation)continue;
      applied++;
      for(const ref of rows){
        const leading=ref.original.match(/^\s*/)?.[0]||"";
        const trailing=ref.original.match(/\s*$/)?.[0]||"";
        commit(ref,leading+String(translation).trim()+trailing,availableLanguages.find(x=>x.code===lang)?.dir==="rtl");
      }
    }
    document.documentElement.lang=lang;
    document.documentElement.dir="ltr"; // Keep the site layout LTR for Arabic and all languages.
    retryVisible(false);
    t("Terjemahan "+labelFor(lang)+" aktif pada seluruh "+applied+" kelompok teks yang terlihat. Menu lain ikut diterjemahkan saat dibuka.");
  }

  // Fill translations for unopened static tool pages gradually, without
  // switching the active menu or changing any hidden content.
  async function precacheSite(lang,serial){
    await sleep(800);
    if(lang==="id"||serial!==precacheSerial)return;
    const refs=collectNodes(true),missing=[];
    for(const original of refs.keys()){
      const key=lang+"\u0000"+original;
      const offline=OFFLINE_UI[lang]?.[original.trim()];
      if(offline&&!textCache.has(key))textCache.set(key,offline);
      if(!textCache.has(key))missing.push(original);
    }
    saveTranslationCache();
    for(let pos=0;pos<missing.length;pos+=12){
      if(serial!==precacheSerial||selected!==lang)return;
      while(running&&selected===lang&&serial===precacheSerial)await sleep(450);
      if(serial!==precacheSerial||selected!==lang)return;
      await sleep(350); // Use bounded requests while allowing the active panel to take priority.
      try{
        const batch=missing.slice(pos,pos+12);
        const values=await translateBatch(lang,batch);
        if(serial!==precacheSerial||selected!==lang)return;
        values.forEach((v,i)=>{if(String(v||"").trim())textCache.set(lang+"\u0000"+batch[i],v)});
        if(pos%48===0)saveTranslationCache();
      }catch{
        saveTranslationCache();
        return; // Existing translations remain usable during upstream outages.
      }
    }
    saveTranslationCache();
  }
  function labelFor(code){
    const row=availableLanguages.find(x=>x.code===code);
    return row?row.nativeName+(row.nativeName!==row.name?" ("+row.name+")":""):code;
  }
  function renderOptions(query=""){
    const q=clean(query).toLocaleLowerCase();
    const prior=lselect.value||selected;
    lselect.replaceChildren();
    for(const row of availableLanguages){
      const label=labelFor(row.code);
      if(q&&!label.toLocaleLowerCase().includes(q)&&!row.code.includes(q))continue;
      const opt=new Option(label,row.code);
      lselect.add(opt);
    }
    if([...lselect.options].some(o=>o.value===prior))lselect.value=prior;
    else if(lselect.options.length)lselect.selectedIndex=0;
  }
  async function setLanguage(lang,{save=true}={}){
    if(!availableLanguages.some(x=>x.code===lang)){
      t("Bahasa tersebut tidak ada dalam daftar terverifikasi. Pilih bahasa lain.");
      return;
    }
    if(running && lang===selected)return;
    if(lang!=="id"&&!serviceReady&&![...textCache.keys()].some(key=>key.startsWith(lang+"\u0000"))){
      t("Layanan terjemahan gratis sedang tidak tersedia. Coba kembali saat koneksi pulih.");
      return;
    }
    generation++;
    const token=generation;
    const backgroundId=++precacheSerial;
    selected=lang;
    updateQuick(lang);
    if(save){
      try{
        localStorage.setItem(STORAGE_KEY,lang);
        localStorage.setItem(previousKey,lang);
      }catch{}
    }
    apply.disabled=true;
    running=true;
    try{
      restore();
      document.documentElement.lang="id";
      document.documentElement.dir="ltr";
      if(lang==="id"){retryVisible(false);t("Bahasa Indonesia aktif di seluruh website.");}
      else{
        t("Memuat terjemahan untuk "+labelFor(lang)+"…");
        await translatePage(lang,token);
      }
    }catch(error){
      if(token===generation){
        t("Tidak bisa mengambil terjemahan baru: "+String(error?.message||error)+". Terjemahan tersimpan tetap digunakan.");
      }
    }finally{
      if(token===generation){
        running=false;apply.disabled=false;
        if(lang!=="id"&&serviceReady&&selected===lang)void precacheSite(lang,backgroundId);
        if(dirtyWhileRunning){dirtyWhileRunning=false;refreshDynamic();}
      }
    }
  }
  function refreshDynamic(){
    if(selected==="id")return;
    if(pendingTimer)clearTimeout(pendingTimer);
    pendingTimer=setTimeout(async()=>{
      pendingTimer=null;
      if(selected==="id")return;
      if(running){dirtyWhileRunning=true;return;}
      const token=++generation;running=true;
      try{await translatePage(selected,token);}
      catch{retryVisible(true);t("Sebagian teks belum diterjemahkan. Gunakan Lengkapi terjemahan untuk mencoba kembali.");}
      finally{if(token===generation){running=false;if(dirtyWhileRunning){dirtyWhileRunning=false;refreshDynamic()}}}
    },350);
  }
  function onExternalMutation(records){
    if(selected==="id")return;
    let changed=false;
    for(const record of records){
      if(record.type==="characterData"){
        if(!eligible(record.target.nodeValue)||excluded(record.target))continue;
        if(record.target.nodeValue===lastOutput.get(record.target))continue;
        originals.set(record.target,record.target.nodeValue);changed=true;
      }else if(record.type==="childList"&&record.addedNodes.length)changed=true;
      else if(record.type==="attributes"&&record.target instanceof Element){
        const map=attrOriginals.get(record.target)||{},name=record.attributeName;
        if(name==="hidden"||name==="aria-hidden")changed=true;
        else if(name&&name in map){map[name]=record.target.getAttribute(name)||"";attrOriginals.set(record.target,map);changed=true;}
      }
    }
    if(!changed)return;
    if(running){dirtyWhileRunning=true;return;}
    refreshDynamic();
  }
  async function initializeLanguages(){
    t("Memeriksa daftar bahasa resmi…");
    try{
      const response=await fetch("/api/i18n/languages",{cache:"no-store"});
      const data=await response.json();
      if(!response.ok||!data.ok||!Array.isArray(data.languages))throw Error(data.error||"Daftar bahasa tidak tersedia");
      // The provider decides language availability; no fake/unsupported
      // ISO code options such as nah, br, co or raw abbreviations.
      const all=data.languages.filter(x=>x&&typeof x.code==="string"&&x.name&&x.nativeName);
      try{localStorage.setItem(LANGUAGE_CACHE_KEY,JSON.stringify(all));}catch{}
      const priority=["id","en","ms","ar","ja","ko","zh","es","fr","de"];
      availableLanguages=all.sort((a,b)=>{
        const x=priority.indexOf(a.code),y=priority.indexOf(b.code);
        if(x!==-1||y!==-1)return (x===-1?999:x)-(y===-1?999:y);
        return a.name.localeCompare(b.name,"id");
      });
      serviceReady=!!data.translationReady;
      freeTier=!!data.freeTier;
      if(!availableLanguages.length)throw Error("Daftar bahasa kosong");
      renderOptions();
      lselect.size=1;
      const saved=localStorage.getItem(STORAGE_KEY)||"id";
      if(availableLanguages.some(x=>x.code===saved))lselect.value=saved;
      updateQuick(lselect.value);
      t(availableLanguages.length+" bahasa tersedia. Terjemahan gratis diproses bertahap untuk menu yang sedang terbuka dan disimpan di perangkat. Jika layanan sedang membatasi akses, terjemahan sebelumnya tetap tampil.");
       if(saved!=="id"&&serviceReady)await setLanguage(saved,{save:false});
      observer=new MutationObserver(onExternalMutation);
      observer.observe(document.body,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:["hidden","aria-hidden"]});
    }catch(error){
      // The remote language directory may be unavailable while cached UI
      // translations still work. Keep previously verified locale choices.
      let cached=[];
      try{cached=JSON.parse(localStorage.getItem(LANGUAGE_CACHE_KEY)||"[]");}catch{}
      availableLanguages=Array.isArray(cached)?cached.filter(x=>x&&typeof x.code==="string"&&x.name&&x.nativeName):[];
      if(!availableLanguages.some(x=>x.code==="id"))
        availableLanguages.unshift({code:"id",name:"Indonesian",nativeName:"Bahasa Indonesia",dir:"ltr"});
      renderOptions();
      lselect.size=1;
      const saved=localStorage.getItem(STORAGE_KEY)||"id";
      if(availableLanguages.some(x=>x.code===saved)){
        lselect.value=saved;updateQuick(saved);
        if(saved!=="id")await setLanguage(saved,{save:false});
      }
      observer=new MutationObserver(onExternalMutation);
      observer.observe(document.body,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:["hidden","aria-hidden"]});
      t("Daftar bahasa online belum tersedia. Pilihan bahasa dan terjemahan yang pernah tersimpan tetap dapat digunakan tanpa koneksi.");
    }
  }
  search.addEventListener("input",()=>renderOptions(search.value));
  lselect.addEventListener("change",()=>updateQuick(lselect.value));
  for(const button of quick)button.addEventListener("click",()=>{
    const code=button.dataset.languageCode;
    search.value="";renderOptions();lselect.value=code;void setLanguage(code);
  });
  apply.addEventListener("click",()=>setLanguage(lselect.value));
  retry?.addEventListener("click",()=>setLanguage(selected,{save:false}));
  document.addEventListener("aryanzz:panel-opened",refreshDynamic);
  reset.addEventListener("click",()=>{
    search.value="";renderOptions();lselect.value="id";setLanguage("id");
  });
  const languageCatalogReady=initializeLanguages();
  const normalizeLanguageName=s=>String(s||"").trim().toLocaleLowerCase("id")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ");
  const aliases=Object.freeze({
   english:"en",inggris:"en",indonesia:"id",indonesian:"id",normal:"id",
   bebas:"id",default:"id",asli:"id",jepang:"ja",japanese:"ja",
   china:"zh-cn",chinese:"zh-cn",mandarin:"zh-cn",korea:"ko",korean:"ko",
   arab:"ar",arabic:"ar",spanyol:"es",spanish:"es",prancis:"fr",
   french:"fr",jerman:"de",german:"de",italia:"it",italian:"it",
   portugal:"pt",portuguese:"pt",melayu:"ms",malay:"ms",
   thailand:"th",thai:"th",rusia:"ru",russian:"ru"
  });
  function commandLanguage(message){
   const input=normalizeLanguageName(message).replace(/[.!?]+$/,"");
   if(!input||input.length>110||input.includes("\n"))return null;
   // A short single language name is a direct command. A longer sentence
   // requires an explicit *website/UI language* instruction, not translation
   // of a paragraph, to avoid hijacking normal translation questions.
   let candidate=input;
   const explicit=input.match(/^(?:(?:tolong|coba|please)\s+)?(?:(?:ubah|ganti|set|switch|change|pakai|gunakan|jadikan|atur|balikkan|kembalikan)\s+)?(?:bahasa|language|website|situs|tampilan|semua halaman)(?:\s+(?:website|situs|tampilan|halaman))?(?:\s+(?:ke|to|jadi|menjadi))?\s+(.+)$/i);
   if(explicit)candidate=explicit[1];
   else if(input.split(" ").length>3)return null;
   const restore=/^(?:bebas|normal|default|asli|reset|balik normal|kembali normal|bahasa indonesia|indonesia)$/i.test(candidate);
   if(restore)return "id";
   const target=normalizeLanguageName(candidate);
   const alias=aliases[target]||target;
   const found=availableLanguages.find(item=>[item.code,item.name,item.nativeName].some(name=>normalizeLanguageName(name)===alias));
   return found?.code||null;
  }
  async function applyCommand(message){
   // The catalog must be confirmed before accepting an arbitrary language.
   const code=commandLanguage(message);
   if(!code)return null;
   await setLanguage(code);
   return {code,language:labelFor(code),current:selected,available:selected===code};
  }
  window.ARYANZZLanguageStudio=Object.freeze({
    getCurrent:()=>selected,isAvailable:()=>serviceReady,
    languageCount:()=>availableLanguages.length,
    matchCommand:commandLanguage,applyCommand,whenReady:()=>languageCatalogReady,
    setLanguage:code=>setLanguage(code),languages:()=>availableLanguages.map(v=>({code:v.code,name:v.name,nativeName:v.nativeName}))
  });
})();
