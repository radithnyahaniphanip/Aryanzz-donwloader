/* Preserve the user's image request literally. Do not let another text model
 * silently rewrite the requested subjects, objects, people or scene.
 * Text-to-image cannot reproduce a specific real person's identity from words.
 */
export function needsImageReference(prompt){
 const text=String(prompt||"").toLowerCase();
 return /\b(?:foto|potret|selfie|wajah|muka|face|portrait|photo|picture)\s+(?:saya|aku|ku|diriku|milikku|my|mine)\b/i.test(text)||
  /\b(?:fotoku|wajahku|mukaku|selfieku|diriku|my\s+(?:face|portrait|photo|selfie))\b/i.test(text)||
  /(?:buat|bikin|gambar|render|generate|edit|ubah|ganti)[^.!?\n]{0,70}(?:wajah|muka|foto)\s*(?:ku|saya|aku)\b/i.test(text);
}
export function prepareImagePrompt(prompt){
 // Pass the exact user's words (after trimming whitespace), even for premium
 // model/effort. The image model never receives an unapproved LLM paraphrase.
 return String(prompt||"").trim();
}


// Classification is metadata, not a substitute for the original prompt.
// Explicit aspect ratios override subject/style keywords.
export const VISUAL_DOMAINS=Object.freeze([
 {id:"math_science",rx:/\b(?:mtk|matematika|rumus|persamaan|kuadrat|integral|turunan|trigonometri|geometri|fisika|kimia|biologi|sains)\b/i},
 {id:"tech_architecture",rx:/\b(?:flowchart|diagram alur|database|erd|topologi|jaringan|server|cloudflare|cloud|api|mikroservis|wireframe|ui\/ux|coding|algoritma|arsitektur sistem)\b/i},
 {id:"business_finance",rx:/\b(?:bisnis|keuangan|saham|crypto|marketing|funnel|strategi|statistik|grafik penjualan|pitch deck)\b/i},
 {id:"creative_illustration",rx:/\b(?:logo|poster|thumbnail|ilustrasi|anime|kartun|3d|render|cyberpunk|isometric|maskot|banner|cover)\b/i},
 {id:"photorealistic_scene",rx:/\b(?:foto|potret|pemandangan|alam|kota|mobil|motor|produk|makanan|kuliner|interior|manusia|realistis|nyata)\b/i}
]);
export const IMAGE_RATIOS=Object.freeze({"16:9":[1024,576],"9:16":[576,1024],"1:1":[1024,1024],"4:3":[1024,768],"3:4":[768,1024],"3:2":[1152,768],"2:3":[768,1152]});
export function detectAspectRatioFromPrompt(prompt){
 const t=String(prompt||"");
 const explicit=t.match(/(?:^|[^\d])(\d{1,2})\s*:\s*(\d{1,2})(?!\d)/);
 if(explicit){
  const ratio=explicit[1]+":"+explicit[2];
  if(Object.hasOwn(IMAGE_RATIOS,ratio))return ratio;
  if(/\b(?:rasio|aspect ratio|ukuran)\s*[:=]?\s*\d{1,2}\s*:/i.test(t))return "unsupported";
 }
 if(/\b(?:landscape|widescreen|horizontal|thumbnail youtube)\b/i.test(t))return "16:9";
 if(/\b(?:vertikal|vertical|story instagram|reels|portrait orientation)\b/i.test(t))return "9:16";
 if(/\b(?:square|rasio persegi|gambar persegi)\b/i.test(t))return "1:1";
 return null;
}
export function buildVisualRequest(prompt){
 const text=prepareImagePrompt(prompt);
 const domain=VISUAL_DOMAINS.find(item=>item.rx.test(text))?.id||"general_infographic";
 const aspectRatio=detectAspectRatioFromPrompt(text);
 const dimensions=Object.hasOwn(IMAGE_RATIOS,aspectRatio)?IMAGE_RATIOS[aspectRatio]:null;
 return {prompt:text,domain,aspectRatio,dimensions:dimensions?{width:dimensions[0],height:dimensions[1]}:null};
}
