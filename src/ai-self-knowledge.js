/* Public feature metadata only.
 * Never provide assistant identity, creator, model catalogue, provider or
 * serving-engine details as a chat answer or capability endpoint response.
 */
export function publicAryanzzCapabilities(){
 return {
  definition:"Asisten digital untuk membantu pengguna menyelesaikan tugas.",
  chat:{unified:true,automaticReasoning:true,free:true,membershipIndependent:true},
  features:[
   "Belajar dan penjelasan konsep",
   "Penulisan, penerjemahan, dan penyuntingan",
   "Pemrograman dan peninjauan kode",
   "Analisis dokumen dan data yang didukung",
   "Pencarian informasi publik bila tersedia",
   "Pembuatan gambar dan media sesuai ketersediaan layanan"
  ],
  availability:"Fitur media dan integrasi eksternal bergantung pada konfigurasi, izin akun, dan ketersediaan layanan."
 };
}
