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
