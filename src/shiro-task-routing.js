// Natural-language routing for the original, embedded Shiro. Keep explicit
// technology choices authoritative; only infer a web demo for an unspecified game.
const build = /\b(?:buat(?:kan)?|bikin(?:in)?|buatin|bangun|build|create|generate|implement(?:asikan)?|kembangkan|debug|perbaiki|revisi|refactor|tulis(?:kan)?|coding|kode|script|program)\b/i;
const explicitCode = /\b(?:kode|coding|source[ -]?code|javascript|typescript|python(?:\s*3)?|java|html|css|webview|apk|program|script|codingan|rust|golang|kotlin|swift|cpp|shader|glsl|webgl|three\.js|blender|unity|unreal|godot|luau|lua|roblox studio|react|next\.js|vue|svelte|flutter|dart|sql|node\.js|express|fastapi|django|flask|php)\b|\b(?:C\+\+|C#)(?=\s|$|[.,;!?])/i;
const app = /\b(?:web(?:site|app)?|situs|halaman web|game|aplikasi|android|ios|server|backend|frontend|map roblox|modelling|modeling|tekstur)\b/i;
export function isShiroCodingTask(text) {
 const q=String(text||"");
 // preserve coding education and explicit technical terms; generic products
 // only route into generation when a creation/revision verb is present.
 return explicitCode.test(q)||(build.test(q)&&app.test(q));
}
const stacks=[
 ["roblox",/\b(?:roblox(?:\s+studio)?|luau|lua)\b/i,"Roblox Studio/Luau: tulis Script, LocalScript atau ModuleScript sesuai kebutuhan; sebutkan lokasi Explorer, pisahkan client/server, validasi RemoteEvent di server, gunakan API Roblox yang nyata. Jangan menghasilkan HTML sebagai pengganti."],
 ["unreal",/\b(?:unreal(?:\s+engine)?|ue[45]|blueprint)\b/i,"Unreal Engine: gunakan C++ dan/atau Blueprint sesuai permintaan, jelaskan kelas, komponen, input, dependensi dan konfigurasi proyek. Jangan mengklaim compile atau packaging berhasil."],
 ["unity",/\b(?:unity|c#)(?=\b|\s|$|[.,;!?])/i,"Unity/C#: gunakan MonoBehaviour atau API Unity yang sesuai, berikan file .cs, pengaturan GameObject/Inspector dan input; jangan mengganti proyek dengan HTML."],
 ["godot",/\b(?:godot|gdscript)\b/i,"Godot/GDScript atau C# sesuai permintaan: sertakan node, scene, script, input actions, dan konfigurasi versi. Jangan mengklaim ekspor APK telah dilakukan."],
 ["blender",/\b(?:blender|bpy)\b/i,"Blender: gunakan Python bpy bila meminta scene/model/animasi, berikan kode, material, pencahayaan dan kamera; jangan mengklaim file .blend sudah dirender jika hanya kode."],
 ["react-native",/\b(?:react native|expo)\b/i,"React Native/Expo: sertakan package.json, komponen JS/TSX, navigasi, izin native dan langkah build; jangan mengganti aplikasi native dengan HTML."],
 ["flutter",/\b(?:flutter|dart)\b/i,"Flutter/Dart: sertakan pubspec.yaml, file Dart, state/navigation dan dependensi; jangan menggantinya dengan HTML."],
 ["android",/\b(?:android|kotlin|gradle|jetpack compose|apk)\b/i,"Android: ikuti Kotlin/Java/Compose atau stack Android yang disebut, sertakan manifest, Gradle, file sumber, izin minimum dan langkah build. APK hanya disebut selesai bila benar-benar dikompilasi."],
 ["ios",/\b(?:ios|swiftui|swift|xcode)\b/i,"iOS/Swift: berikan file Swift/SwiftUI, state dan konfigurasi Xcode; jangan mengklaim IPA sudah dibuat."],
 ["web-framework",/\b(?:react|next\.js|vue|nuxt|svelte|angular|vite|three\.js|webgl|typescript)\b/i,"Web framework: ikuti framework dan versi yang diminta; sertakan file, package manifest, komponen, CSS, import dan perintah build. Jangan paksa HTML satu berkas jika framework disebut."],
 ["backend",/\b(?:backend|node\.js|express(?:\.js)?|fastapi|django|flask|rest api|graphql|server)\b/i,"Backend: gunakan stack server yang diminta, rute, validasi input, konfigurasi lingkungan tanpa secrets, penanganan error, dan uji endpoint."],
 ["python",/\b(?:python(?:\s*3)?|py)\b/i,"Python 3: berikan berkas .py lengkap, dependensi minimal, penanganan error dan contoh input/output atau uji; jangan beralih ke HTML."],
 ["native",/\b(?:java|rust|golang|cpp|sql|php)\b|\b(?:C\+\+|C#)(?=\s|$|[.,;!?])/i,"Bahasa eksplisit: pertahankan bahasa yang disebut; berikan nama file, entry point, dependensi dan cara compile/jalankan tanpa mengklaim sudah dieksekusi."],
 ["web",/\b(?:web(?:site|app)?|situs|html|css|javascript|browser|game)\b/i,"Web/browser: bila tanpa framework spesifik, berikan HTML lengkap dengan CSS/JS yang berfungsi, layout responsif, dan kontrol sentuh jika game."]
];
export function shiroCodingStack(text) {
 const q=String(text||"");
 const fileExt=q.match(/(?:^|\n)File: [^\n]+\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
 const byExtension={lua:"roblox",luau:"roblox",gd:"godot",cs:"unity",kt:"android",swift:"ios",dart:"flutter",tsx:"web-framework",jsx:"web-framework",vue:"web-framework",svelte:"web-framework",ts:"web-framework",py:"python",html:"web",css:"web",js:"web",java:"native",cpp:"native",c:"native",hpp:"native",h:"native",rs:"native",go:"native",sql:"native",php:"native"};
 return stacks.find(([,pattern])=>pattern.test(q))?.[0]||byExtension[fileExt]||"general";
}
export function shiroCodingGuidance(text,{separateCode=false,mergeCode=false}={}) {
 const stack=shiroCodingStack(text);
 const guidance=stacks.find(([id])=>id===stack)?.[2]||"Pilih bahasa dan jenis proyek sesuai permintaan; bila tidak jelas, gunakan solusi kecil yang dapat dijalankan dan nyatakan asumsi.";
 const format=stack==="web"?(separateCode?"File terpisah: index.html, style.css, script.js dengan referensi yang benar.":"Satu blok HTML lengkap hanya bila cocok dengan proyek browser."):"Tulis blok kode bernama file yang diperlukan; jangan paksa format web.";
 return " TUGAS KODING ["+stack+"]: "+guidance+" "+format+
 (mergeCode?" Gabungkan sumber yang benar-benar ada dalam riwayat, jaga mekanisme yang berfungsi dan jangan mengarang bagian yang hilang.":"")+
 " Berikan kode lengkap tanpa placeholder, elipsis atau TODO, jelaskan lokasi file, dependensi, langkah verifikasi dan keterbatasan. Bedakan kode yang dihasilkan dari build, tes atau deploy yang benar-benar dilakukan. Untuk proyek besar, hasilkan bagian yang utuh dan dapat dijalankan, jelaskan dengan jujur bagian yang belum selesai.";
}
