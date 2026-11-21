/* ARYANZZ Avatar + Language Studio V2; no AI model or paid external endpoint. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const canvas = $("aryAvatarCanvas");
  const style = $("aryAvatarStyle"), tone = $("aryAvatarColor");
  const mood = $("aryAvatarMood"), accessory = $("aryAvatarAccessory");
  const status = $("aryAvatarStatus");
  if (!canvas || !style || !tone || !mood || !accessory) return;
  const ctx=canvas.getContext("2d");
  if (!ctx) return;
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
  paint();

  // The menu supports 120 *language choices*, while actual authored UI
  // translations are deliberately limited to reviewed dictionaries.
  const codes="id en ms es fr pt de it ja zh ko ar hi ru tr vi th nl sv da no fi is fo pl cs sk hu ro bg hr sr bs sl sq el ru uk be et lv lt ca eu gl ga cy gd mt lb af sw zu xh yo ig ha am om so ti rw ny mg mi sm to fj haw eo la he fa ur ps ku sd pa gu ta te kn ml mr ne si bn as or bo my km lo mn kk ky uz tk tg az hy ka tt ug yi fil jv su ceb ilo hmn ht qu gn ay nah br co sc oc kl iu ba cv os sa ks dv bho mai mni sat kok doi".split(" ");
  const supported={
    id:{tools:"Pusat Alat",profile:"Profil Saya",avatar:"Avatar Studio",languages:"Language Studio",random:"Acak variasi",download:"Unduh PNG",use:"Gunakan di Profil",apply:"Terapkan bahasa",reset:"Bahasa Indonesia",search:"Cari alat: video, gambar, PDF, QR, warna..."},
    en:{tools:"Tools Center",profile:"My Profile",avatar:"Avatar Studio",languages:"Language Studio",random:"Randomize",download:"Download PNG",use:"Use as profile picture",apply:"Apply language",reset:"Indonesian",search:"Search tools: video, image, PDF, QR, color..."},
    ms:{tools:"Pusat Alat",profile:"Profil Saya",avatar:"Studio Avatar",languages:"Studio Bahasa",random:"Rawakkan",download:"Muat turun PNG",use:"Gunakan pada profil",apply:"Gunakan bahasa",reset:"Bahasa Indonesia",search:"Cari alat: video, gambar, PDF, QR..."},
    es:{tools:"Centro de herramientas",profile:"Mi perfil",avatar:"Estudio de avatares",languages:"Estudio de idiomas",random:"Aleatorio",download:"Descargar PNG",use:"Usar en perfil",apply:"Aplicar idioma",reset:"Indonesio",search:"Buscar herramientas..."},
    fr:{tools:"Centre d'outils",profile:"Mon profil",avatar:"Studio d'avatars",languages:"Studio des langues",random:"Aléatoire",download:"Télécharger PNG",use:"Définir comme avatar",apply:"Appliquer",reset:"Indonésien",search:"Rechercher des outils..."},
    de:{tools:"Werkzeugzentrum",profile:"Mein Profil",avatar:"Avatar-Studio",languages:"Sprachstudio",random:"Zufällig",download:"PNG herunterladen",use:"Als Profilbild",apply:"Sprache anwenden",reset:"Indonesisch",search:"Werkzeuge suchen..."},
    ja:{tools:"ツールセンター",profile:"マイプロフィール",avatar:"アバタースタジオ",languages:"言語スタジオ",random:"ランダム",download:"PNGを保存",use:"プロフィールに設定",apply:"言語を適用",reset:"インドネシア語",search:"ツールを検索..."},
    zh:{tools:"工具中心",profile:"我的资料",avatar:"头像工作室",languages:"语言工作室",random:"随机生成",download:"下载 PNG",use:"设为头像",apply:"应用语言",reset:"印尼语",search:"搜索工具..."},
    ko:{tools:"도구 센터",profile:"내 프로필",avatar:"아바타 스튜디오",languages:"언어 스튜디오",random:"무작위",download:"PNG 다운로드",use:"프로필에 사용",apply:"언어 적용",reset:"인도네시아어",search:"도구 검색..."},
    ar:{tools:"مركز الأدوات",profile:"ملفي الشخصي",avatar:"استوديو الصور الرمزية",languages:"استوديو اللغات",random:"عشوائي",download:"تنزيل PNG",use:"استخدم كصورة شخصية",apply:"تطبيق اللغة",reset:"الإندونيسية",search:"البحث عن الأدوات..."},
    hi:{tools:"टूल केंद्र",profile:"मेरी प्रोफ़ाइल",avatar:"अवतार स्टूडियो",languages:"भाषा स्टूडियो",random:"रैंडम",download:"PNG डाउनलोड",use:"प्रोफ़ाइल में लगाएँ",apply:"भाषा लागू करें",reset:"इंडोनेशियाई",search:"टूल खोजें..."},
    it:{tools:"Centro strumenti",profile:"Il mio profilo",avatar:"Studio avatar",languages:"Studio lingue",random:"Casuale",download:"Scarica PNG",use:"Usa nel profilo",apply:"Applica lingua",reset:"Indonesiano",search:"Cerca strumenti..."},
    pt:{tools:"Central de ferramentas",profile:"Meu perfil",avatar:"Estúdio de avatar",languages:"Estúdio de idiomas",random:"Aleatório",download:"Baixar PNG",use:"Usar no perfil",apply:"Aplicar idioma",reset:"Indonésio",search:"Buscar ferramentas..."},
    ru:{tools:"Центр инструментов",profile:"Мой профиль",avatar:"Студия аватаров",languages:"Языковая студия",random:"Случайный",download:"Скачать PNG",use:"В профиль",apply:"Применить язык",reset:"Индонезийский",search:"Поиск инструментов..."},
    tr:{tools:"Araç merkezi",profile:"Profilim",avatar:"Avatar Stüdyosu",languages:"Dil Stüdyosu",random:"Rastgele",download:"PNG indir",use:"Profilde kullan",apply:"Dili uygula",reset:"Endonezce",search:"Araç ara..."},
    vi:{tools:"Trung tâm công cụ",profile:"Hồ sơ của tôi",avatar:"Studio Avatar",languages:"Studio ngôn ngữ",random:"Ngẫu nhiên",download:"Tải PNG",use:"Dùng làm ảnh hồ sơ",apply:"Áp dụng",reset:"Tiếng Indonesia",search:"Tìm công cụ..."},
    th:{tools:"ศูนย์เครื่องมือ",profile:"โปรไฟล์ของฉัน",avatar:"สตูดิโออวาตาร์",languages:"สตูดิโอภาษา",random:"สุ่ม",download:"ดาวน์โหลด PNG",use:"ใช้เป็นรูปโปรไฟล์",apply:"ใช้ภาษา",reset:"ภาษาอินโดนีเซีย",search:"ค้นหาเครื่องมือ..."}
  };
  // Extend translations from isolated headings to a coherent navigation and
  // homepage experience. Untranslated locales continue to have a truthful
  // Indonesian fallback rather than mixing the previously selected language.
  const extended = {
    id:{navHome:"Beranda",navTools:"Alat",navLibrary:"Pustaka",navOwner:"Pemilik",navProfile:"Profil",navMember:"Member",
      heroLine1:"Semua berawal",heroLine2:"dari satu tautan",heroIntro:"Satu tautan untuk menemukan, mengelola, dan mengolah media publik. Semua dimulai di sini.",
      workHeading:"Tempel tautan, mulai berkarya",linkMode:"↗ Tempel tautan",titleMode:"⌕ Cari judul",
      toolsIntro:"Temukan alat untuk mengelola media, membuat konten, dan menyelesaikan pekerjaan. Pilih kategori atau cari nama alat.",
      libraryTitle:"Pustaka",regTab:"Daftar akun",loginTab:"Masuk",forgot:"Lupa password?",
      searchLang:"Cari bahasa",selectLang:"Bahasa pilihan",
      searchLangHint:"Cari nama bahasa atau kode...",
      avatarIntro:"Rancang avatar orisinal di perangkatmu. Mode anime, voxel 3D-look ala game blok, pixel, komik, cyber, robot, dan abstrak. Ini generator ilustrasi lokal, bukan model AI cloud.",
      langIntro:"Pilih bahasa tampilan dan baca informasi dukungan. Bahasa yang telah diterjemahkan penuh untuk panel inti diberi tanda khusus; bahasa lain tersedia untuk pemilihan, namun belum semua konten memiliki terjemahan manual."},
    en:{navHome:"Home",navTools:"Tools",navLibrary:"Library",navOwner:"Creator",navProfile:"Profile",navMember:"Member",
      heroLine1:"Everything starts",heroLine2:"with one link",heroIntro:"Find, organize, and process public media from a single link. Start here.",
      workHeading:"Paste a link, start creating",linkMode:"↗ Paste link",titleMode:"⌕ Search by title",
      toolsIntro:"Discover tools for media, creativity, and everyday tasks. Filter by category or search for a tool.",
      libraryTitle:"Library",regTab:"Sign up",loginTab:"Sign in",forgot:"Forgot password?",
      searchLang:"Find a language",selectLang:"Selected language",searchLangHint:"Search by language name or code...",
      avatarIntro:"Create original avatars directly on your device. Local illustrated styles include anime, voxel, pixel art, comic and robot; no cloud AI provider is connected.",
      langIntro:"Choose a display language. A check mark indicates reviewed translations for core labels; other content may remain in Indonesian."},
    es:{navHome:"Inicio",navTools:"Herramientas",navLibrary:"Biblioteca",navOwner:"Creador",navProfile:"Perfil",navMember:"Miembro",
      heroLine1:"Todo empieza",heroLine2:"con un enlace",heroIntro:"Encuentra, organiza y procesa contenido multimedia público desde un solo enlace.",
      workHeading:"Pega un enlace y empieza a crear",linkMode:"↗ Pegar enlace",titleMode:"⌕ Buscar por título",
      toolsIntro:"Encuentra herramientas multimedia, creativas y útiles. Elige una categoría o busca una herramienta.",
      libraryTitle:"Biblioteca",regTab:"Crear cuenta",loginTab:"Iniciar sesión",forgot:"¿Olvidaste la contraseña?",
      searchLang:"Buscar idioma",selectLang:"Idioma seleccionado",searchLangHint:"Busca por idioma o código...",
      avatarIntro:"Crea avatares originales en tu dispositivo con estilos anime, voxel, píxel, cómic y robot. Es un generador local, no un servicio de IA en la nube.",
      langIntro:"Elige un idioma de visualización. La marca de verificación indica traducciones revisadas de las etiquetas principales; parte del sitio sigue en indonesio."},
    ms:{navHome:"Utama",navTools:"Alat",navLibrary:"Pustaka",navOwner:"Pencipta",navProfile:"Profil",navMember:"Ahli",
      heroLine1:"Semuanya bermula",heroLine2:"dengan satu pautan",heroIntro:"Cari, urus dan proses media awam melalui satu pautan.",
      workHeading:"Tampal pautan, mula berkarya",linkMode:"↗ Tampal pautan",titleMode:"⌕ Cari tajuk",
      toolsIntro:"Terokai alat media, kreativiti dan tugasan harian. Pilih kategori atau cari alat.",
      libraryTitle:"Pustaka",regTab:"Daftar akaun",loginTab:"Log masuk",forgot:"Lupa kata laluan?",
      searchLang:"Cari bahasa",selectLang:"Bahasa pilihan",searchLangHint:"Cari bahasa atau kod...",
      avatarIntro:"Cipta avatar ilustrasi tempatan seperti anime, voxel, seni piksel dan robot terus pada peranti. Bukan AI awan.",
      langIntro:"Pilih bahasa paparan. Tanda semak bermaksud label asas telah diterjemahkan; kandungan lain mungkin kekal dalam bahasa Indonesia."}
  };
  for(const [code,values] of Object.entries(extended)) Object.assign(supported[code],values);
  const lselect=$("aryLanguageSelect"),search=$("aryLanguageSearch"),info=$("aryLanguageStatus");
  if(!lselect||!search||!info)return;
  const distinct=[...new Set(codes)].slice(0,120);
  const labelOf=code=>{
    try{
      const inEnglish=new Intl.DisplayNames(["en"],{type:"language"}).of(code);
      const local=new Intl.DisplayNames([code],{type:"language"}).of(code);
      return (local&&local!==code?local+" · ":"")+(inEnglish||code);
    }catch{return code;}
  };
  const locales=distinct.map(code=>({code,name:labelOf(code)}));
  function drawLocales(q=""){
    const query=q.trim().toLocaleLowerCase();
    const selected=lselect.value||localStorage.getItem("aryanzz.ui.language.v2")||"id";
    lselect.replaceChildren();
    for(const item of locales){
      if(query && ![item.code,item.name].join(" ").toLocaleLowerCase().includes(query))continue;
      const option=new Option(item.name+(supported[item.code]?" ✓":""),item.code);
      lselect.add(option);
    }
    if([...lselect.options].some(o=>o.value===selected))lselect.value=selected;
  }
  const targets={
    tools:"#allTools .v674-tools-head h2",
    profile:"#profile .ary-profile2-header h1",
    avatar:"#avatarStudio .ary-studio-header h2",
    languages:"#languageStudio .ary-studio-header h2",
    random:"#aryAvatarRandom",download:"#aryAvatarDownload",use:"#aryAvatarApply",
    apply:"#aryLanguageApply",reset:"#aryLanguageReset",
    navHome:'.nav [data-nav="home"] span:last-child',
    navTools:'.nav [data-nav="allTools"] span:last-child',
    navLibrary:'.nav [data-nav="history"] span:last-child',
    navOwner:'.nav [data-nav="owner"] span:last-child',
    navProfile:'.nav [data-nav="profile"] span:last-child',
    navMember:'.nav [data-nav="membership"] span:last-child',
    heroLine1:"#home .v89-welcome .ary-v1-hero-line:first-child",
    heroLine2:"#home .v89-welcome .ary-v1-hero-line:last-child",
    heroIntro:"#home .v89-welcome-copy p",
    workHeading:"#aryWorkspaceHeadline",
    linkMode:"#downloadLinkMode",titleMode:"#downloadTitleMode",
    toolsIntro:"#allTools .v674-tools-head p",
    libraryTitle:"#history .ary-library-hero h2",
    regTab:'#aryAuthTabs [data-auth-mode="register"]',
    loginTab:'#aryAuthTabs [data-auth-mode="login"]',
    forgot:"#aryForgotPassword",
    avatarIntro:"#avatarStudio .ary-studio-header p",
    langIntro:"#languageStudio .ary-studio-header p"
  };
  function applyLanguage(code,save=true){
    const safeCode=locales.some(x=>x.code===code)?code:"id";
    if(save)try{localStorage.setItem("aryanzz.ui.language.v2",safeCode)}catch{}
    document.documentElement.lang=safeCode;
    const d=supported[safeCode];
    const baseline=supported.id;
    // Apply the baseline first for every label so switching a translated
    // language -> unsupported language never leaves stale foreign strings.
    const display={...baseline,...(d||{})};
    if(d){
      for(const [key,selector] of Object.entries(targets)){
        const node=document.querySelector(selector);
        if(node&&display[key])node.textContent=display[key];
      }
      const input=$("toolSearch");
      if(input)input.placeholder=display.search;
      if(search)search.placeholder=display.searchLangHint||baseline.searchLangHint;
      for(const [selector,key] of [
        ['#languageStudio label[for="aryLanguageSearch"]',"searchLang"],
        ['#languageStudio label[for="aryLanguageSelect"]',"selectLang"]
      ]){
        const label=document.querySelector(selector);
        if(label && label.firstChild?.nodeType===Node.TEXT_NODE)label.firstChild.nodeValue=display[key];
      }
      info.textContent="Bahasa "+labelOf(safeCode)+" aktif untuk label inti yang tersedia. Konten lain masih memakai bahasa aslinya.";
    }else{
      for(const [key,selector] of Object.entries(targets)){
        const node=document.querySelector(selector);
        if(node&&baseline[key])node.textContent=baseline[key];
      }
      const input=$("toolSearch");
      if(input)input.placeholder=baseline.search;
      if(search)search.placeholder=baseline.searchLangHint;
      for(const [selector,key] of [
        ['#languageStudio label[for="aryLanguageSearch"]',"searchLang"],
        ['#languageStudio label[for="aryLanguageSelect"]',"selectLang"]
      ]){
        const label=document.querySelector(selector);
        if(label && label.firstChild?.nodeType===Node.TEXT_NODE)label.firstChild.nodeValue=baseline[key];
      }
      info.textContent="Bahasa "+labelOf(safeCode)+" dipilih. Terjemahan antarmuka belum tersedia untuk bahasa ini, jadi teks tetap bahasa Indonesia. Tidak ada terjemahan otomatis yang diklaim.";
    }
    window.dispatchEvent(new CustomEvent("aryanzz:language-change",{detail:{language:safeCode,translated:!!d}}));
  }
  search.addEventListener("input",()=>drawLocales(search.value));
  $("aryLanguageApply")?.addEventListener("click",()=>applyLanguage(lselect.value));
  $("aryLanguageReset")?.addEventListener("click",()=>{search.value="";drawLocales();lselect.value="id";applyLanguage("id")});
  drawLocales();
  const saved=localStorage.getItem("aryanzz.ui.language.v2")||"id";
  applyLanguage(saved,false);
  if(status)status.textContent+=" · "+distinct.length+" pilihan bahasa tersedia di Language Studio.";
  window.ARYANZZLanguageStudio=Object.freeze({languages:distinct.length,translated:Object.keys(supported).length,getCurrent:()=>localStorage.getItem("aryanzz.ui.language.v2")||"id"});
})();
