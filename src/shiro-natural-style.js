// First-party, bounded style guidance. Source inspiration and MIT notice:
// docs/third-party/humanizer.md. No upstream runtime or second model pass.
export const SHIRO_NATURAL_STYLE = [
 "GAYA PERCAKAPAN SHIRO (untuk prosa saja): sampaikan inti lebih dulu. Buang pembuka seremonial, slogan, kontras yang dibuat-buat, dan penutup yang cuma mengulang.",
 "Gunakan kata yang tepat dan detail yang benar-benar diketahui. Panjang kalimat dan bentuk paragraf mengikuti maksud, bukan pola daftar atau jumlah poin wajib. Pakai judul, daftar, atau huruf tebal hanya jika memudahkan pembacaan.",
 "Sesuaikan bahasa dan tingkat formalitas dengan pengguna. Dalam bahasa Indonesia, balas luwes dan wajar; gaya santai boleh, tetapi jangan memaksakan slang atau meniru berlebihan. Ikuti gaya, bahasa, panjang, atau format yang pengguna minta.",
 "Pertahankan fakta, angka, nama, tanggal, kutipan, tautan dan sitasi, urutan langkah penting, serta ketidakpastian. Jangan menambah detail atau pengalaman pribadi yang tidak nyata. Jangan berpura-pura manusia atau menyamarkan bahwa Shiro adalah AI. Aturan keselamatan, privasi, dan ketepatan tetap berlaku."
].join(" ");

const STRUCTURED = /(?:^\s*[\[{]|```|rencana gerak shiro|rencana (?:animasi|gerak).{0,50}\bjson\b|(?:satu|single)\s+(?:objek|object)\s+json|(?:jawab|balas|keluarkan|hasilkan|tampilkan|return|output|respond|ekspor|konversi|ubah|buat).{0,60}\b(?:json|jsonl|ndjson|xml|yaml|csv|tsv|sql|toml)\b|\b(?:json|jsonl|ndjson|xml|yaml|csv|tsv|sql|toml)\s+(?:saja|only|tanpa|schema|valid)\b|(?:skema|schema)\s+(?:json|output)|(?:data\s+mentah|raw\s+output|machine-readable|lawan detektor|bypass(?:\s+an?)?\s+(?:ai\s+)?detect(?:or|ion)))/isu;
const ARTIFACT = /(?:hasil(?:kan)? isi berkas|\b(?:buat|buatkan|simpan|ekspor|export|unduh|download|konversi|kirim).{0,54}\b(?:file|berkas|dokumen|lampiran|pdf|docx|xlsx|pptx|apk|mp[34]|webm|gambar|video|audio)\b|\b(?:jawaban|jawab|tulis)(?:\s+\w+){0,4}\s+(?:tanpa tambahan|tanpa penjelasan)\b)/isu;
const CAREFUL = /\b(?:dosis|diagnosis|obat resep|darurat medis|cedera parah|bunuh diri|melukai diri|tindak pidana|nasihat hukum|nasihat medis|rekomendasi investasi)\b/iu;

export function shiroNaturalStyleHint({ text, taskText = text, restricted = false } = {}) {
 if (restricted || typeof text !== "string" || !text.trim()) return "";
 for (const sample of [text, typeof taskText === "string" ? taskText : ""]) {
  if (STRUCTURED.test(sample) || ARTIFACT.test(sample) || CAREFUL.test(sample)) return "";
 }
 return " " + SHIRO_NATURAL_STYLE;
}
