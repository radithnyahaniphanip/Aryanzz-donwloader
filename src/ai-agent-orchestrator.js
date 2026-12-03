/* Shiro's first-party task planner.
 * This module plans work and chooses existing ARYANZZ capabilities; it does not
 * pretend that a plan is an executed action. The caller verifies every artifact.
 */
const VIDEO_REFERENCE=/\b(?:referensi|reference|contoh|inspirasi|inspired by)\b/i;
const VIDEO_CREATE=/(?:buat(?:kan)?|bikin(?:kan)?|generate|hasilkan|ciptakan|render|create|make|ubah|jadikan|adaptasikan|transform|convert).{0,90}(?:video|klip|animasi|animation|3d)|(?:video|klip|animasi).{0,80}(?:seperti|mirip|berdasarkan|from|based on|jadi|menjadi|versi\\s*3d)/i;
const CODE_TASK=/\b(?:kode|coding|program|script|debug|bug|apk|website|aplikasi|game|repository|pull request|deploy|javascript|typescript|python|java|kotlin|sql)\b/i;
const RESEARCH_TASK=/\b(?:riset|research|cari sumber|telusuri|bandingkan|terbaru|hari ini|referensi|jurnal|berita)\b/i;
const CONNECTOR_TASK=/\b(?:gmail|google drive|calendar|github|canva|notion|slack|dropbox|onedrive|figma|railway|cloudflare|connector|plugin|integrasi)\b/i;
const IMAGE_TASK=/\b(?:gambar|foto|image|poster|logo|ilustrasi|render 3d|visual)\b/i;
const FILE_TASK=/\b(?:file|berkas|pdf|docx|xlsx|pptx|csv|lampiran|dokumen)\b/i;

export function classifyShiroTask(prompt,context={}){
 const text=String(prompt||"").trim();
 const hasVideo=context.hasVideo===true||context.hasVideoReference===true;
 const hasImage=context.hasImages===true||context.hasImage===true;
 const hasFile=context.hasFile===true;
 if(hasVideo&&VIDEO_CREATE.test(text)||hasVideo&&VIDEO_REFERENCE.test(text)&&VIDEO_CREATE.test(text))
  return "video_reference";
 if(hasVideo)return "video_analysis";
 if(hasImage&&IMAGE_TASK.test(text))return "image_reference";
 if(hasFile||FILE_TASK.test(text))return "file_work";
 if(CODE_TASK.test(text))return "code_work";
 if(CONNECTOR_TASK.test(text))return "connector_action";
 if(RESEARCH_TASK.test(text))return "research";
 if(IMAGE_TASK.test(text))return "image_creation";
 return "conversation";
}

const PLANS=Object.freeze({
 video_reference:{
  label:"Video reference → konsep orisinal → render → verifikasi",
  tools:["local-video-frame-sampler","shiro-core-vision","first-party-video-renderer","artifact-verifier"],
  steps:["sample_reference_frames","extract_style_and_motion","design_a_distinct_original_concept","render_video_if_available","verify_playable_mp4"],
  rule:"Pertahankan rasa umum seperti mood, tempo, bahasa kamera, pencahayaan, tekstur dan energi gerak; ubah tema, karakter, properti, latar dan urutan adegan. Jangan menyalin frame demi frame, karakter berhak cipta, logo atau musik pihak lain. Hasil MP4 hanya boleh dinyatakan selesai setelah file nyata lolos pemeriksaan."
 },
 video_analysis:{
  label:"Analisis video",
  tools:["local-video-frame-sampler","shiro-core-vision"],
  steps:["sample_reference_frames","describe_visible_content","state_sampling_limits"],
  rule:"Bedakan frame sampel dari keseluruhan video. Jangan mengaku mendengar audio jika audio tidak dianalisis."
 },
 image_reference:{
  label:"Analisis referensi gambar → variasi orisinal",
  tools:["shiro-core-vision","first-party-image-renderer","artifact-verifier"],
  steps:["inspect_reference","identify_style_and_constraints","create_original_variation","verify_image"],
  rule:"Gunakan gambar sebagai referensi visual, pertahankan hal yang diminta dan jangan mengubah identitas subjek tanpa instruksi."
 },
 file_work:{
  label:"Pekerjaan file",
  tools:["file-inspector","document-editor","artifact-exporter","artifact-verifier"],
  steps:["inspect_file_type_and_structure","plan_minimal_changes","edit_or_analyze","validate_output","deliver_file"],
  rule:"Jaga struktur dan isi sumber. Jangan mengaku menyunting file sebelum artefak hasil benar-benar dibuat dan diverifikasi."
 },
 code_work:{
  label:"Pekerjaan kode",
  tools:["repository-reader","code-editor","test-runner","release-verifier"],
  steps:["inspect_repository_state","plan_scoped_changes","implement_changes","run_relevant_tests","report_commit_and_release_state"],
  rule:"Jangan menimpa perubahan pengguna. Jalankan tes yang relevan dan laporkan kegagalan, bukan menyebut pekerjaan selesai tanpa bukti."
 },
 connector_action:{
  label:"Aksi konektor",
  tools:["connector-registry","permission-check","connector-executor","action-verifier"],
  steps:["check_connector_availability","check_user_authorization","request_confirmation_for_external_or_destructive_actions","execute_action","verify_result"],
  rule:"Gunakan hanya konektor yang benar-benar tersedia dan terotorisasi. Jangan mengarang status tersambung atau hasil aksi."
 },
 research:{
  label:"Riset berbasis sumber",
  tools:["web-search","public-page-reader","source-verifier"],
  steps:["identify_questions","search_relevant_sources","cross_check_claims","synthesize_with_citations"],
  rule:"Bedakan fakta, inferensi dan hal yang belum terverifikasi. Sertakan sumber untuk klaim eksternal."
 },
 image_creation:{
  label:"Pembuatan gambar",
  tools:["first-party-image-renderer","artifact-verifier"],
  steps:["resolve_visual_brief","generate_image","verify_image"],
  rule:"Gunakan renderer yang tersedia; jangan mengaku file gambar selesai jika tidak ada hasil."
 },
 conversation:{
  label:"Percakapan dan penalaran",
  tools:["shiro-core"],
  steps:["understand_request","reason","answer_and_check"],
  rule:"Jawab langsung dan kerjakan permintaan yang bisa diselesaikan. Jangan membuat klaim bahwa aksi eksternal telah dilakukan."
 }
});

export function shiroAttachmentContext({images=[],media=null}={}){
 const mime=String(media?.mimeType||"").toLowerCase();
 const imageCount=Array.isArray(images)?images.length:0;
 const hasVideo=mime.startsWith("video/");
 const hasAudio=mime.startsWith("audio/");
 return {hasImages:imageCount>0,hasVideo,hasVideoReference:hasVideo,hasFile:hasVideo||hasAudio};
}

export function buildShiroAgentPlan(prompt,context={}){
 const mode=classifyShiroTask(prompt,context);
 const plan=PLANS[mode]||PLANS.conversation;
 return {mode,label:plan.label,tools:[...plan.tools],steps:[...plan.steps],autonomous:true,
  externalConnectorRequired:mode==="connector_action",
  context:plan.rule};
}

export function shiroAgentInstructions(plan){
 const value=plan&&PLANS[plan.mode]?plan:buildShiroAgentPlan("");
 return [
  "SHIRO AGENT / INTERNAL EXECUTION CONTRACT.",
  "Shiro Core adalah mesin penalaran utama dan pemilih rencana kerja. Gunakan kemampuan first-party ARYANZZ terlebih dahulu; provider AI eksternal bukan fallback otomatis.",
  "Rencana tugas aktif: "+value.label+". Tahapan: "+value.steps.join(" → ")+".",
  "Kemampuan yang boleh dipertimbangkan: "+value.tools.join(", ")+".",
  value.context,
  "Jalankan hanya tindakan yang benar-benar tersedia di request ini. Untuk tindakan eksternal, periksa otorisasi dan minta konfirmasi sebelum mengirim, menghapus, membayar, menerbitkan, atau mengubah data akun. Setelah aksi, verifikasi hasil nyata.",
  "Jika alat atau kredensial tidak tersedia, jelaskan batasannya dan berikan artefak/prompt/alternatif yang benar-benar dapat diselesaikan. Jangan menyebut rencana sebagai hasil yang sudah selesai."
 ].join(" ");
}
