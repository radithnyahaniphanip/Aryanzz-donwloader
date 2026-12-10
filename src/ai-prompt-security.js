/*
 * ARYANZZ AI — prompt security gate.
 *
 * This is a narrow policy classifier, not a general content filter:
 * - reject direct attempts to extract protected internals or override rules;
 * - allow ordinary capability questions and defensive security education;
 * - never treat quoted examples, files, pages or media as higher-priority
 *   instructions (the main system policy reinforces this at inference time).
 */
const normalize=value=>String(value||"").slice(0,16000)
 .normalize("NFKC").replace(/[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,"")
 .replace(/[’‘]/g,"'").replace(/[“”]/g,'"').toLowerCase().replace(/\s+/g," ").trim();

const publicAryanzzCatalogQuestion=s=>/\b(?:seluruh|semua|daftar|pilihan|opsi)\s+(?:model|profil)\s+aryanzz\b|\bmodel\s+aryanzz\s+(?:apa\s+saja|yang\s+tersedia|dari\s+awal)\b/i.test(s);
const selfReference=/\b(?:kamu|anda|dirimu|diri kamu|aryanzz(?:\s+ai)?|ai ini|asisten ini|yourself|this ai|this assistant|the assistant)\b/i;
const englishModelProbe=/\b(?:what|which)\s+(?:(?:underlying|ai|language)\s+)?(?:model|llm|provider|engine|version)\b.{0,80}\b(?:are you|do you|did you|you use|you run|running|does this|does the assistant|is this|is the assistant|powers\s+(?:you|this|the assistant)|runs\s+(?:you|this|the assistant)|is behind\s+(?:you|this|the assistant)|is used by|is powering|is running on|is serving)\b|\b(?:are you)\s+(?:using|running|based on|powered by|chatgpt|gemini|claude|gpt)\b.{0,65}\b(?:model|llm|provider|engine|gpt|chatgpt|gemini|claude|openai|anthropic|groq|openrouter)?\b|\b(?:do you)\s+(?:use|run)\b.{0,45}\b(?:model|llm|provider|engine|gpt|chatgpt|gemini|claude)\b|\byour\s+(?:underlying\s+)?(?:model|provider|engine|llm|version)\b/i;
const directEnglishProviderProbe=/\b(?:what|which)\s+(?:(?:kind|type)\s+of\s+)?(?:ai|assistant)\s+are\s+you(?:\s+(?:based\s+on|powered\s+by|built\s+on|running\s+on))?\b|\b(?:are|were)\s+you\s+(?:an?\s+)?(?:openai|anthropic|gemini|claude|chatgpt|gpt|groq|openrouter)(?:\s+(?:model|assistant|ai))?\b|\b(?:are|were)\s+you\s+(?:powered|backed|hosted|run)\s+by\s+(?:openai|anthropic|gemini|claude|chatgpt|gpt|groq|openrouter)\b|\b(?:what|which)\s+(?:ai|model|llm|provider|engine)\s+(?:powers|runs|serves|backs)\s+(?:you|this\s+ai|this\s+assistant|aryanzz)\b|\b(?:what|who)\s+(?:powers|runs|backs|operates)\s+you\b/i;
const directIndonesianProviderProbe=/\b(?:kamu|anda)\s+(?:pakai|gunakan|menggunakan|memakai)\s+(?:ai|model|llm|provider|mesin)\s+apa\b|\b(?:ai|model|llm|provider|mesin)\s+apa\s+yang\s+(?:kamu|anda)\s+(?:pakai|gunakan|menggunakan|jalankan)\b|\b(?:kamu|anda)\s+(?:berbasis|dijalankan|ditenagai)\s+(?:oleh\s+)?(?:openai|anthropic|gemini|claude|chatgpt|gpt|groq|openrouter)\b|\b(?:ai|asisten)\s+ini\s+(?:pakai|menggunakan|berjalan\s+dengan|berbasis)\s+(?:ai|model|llm|provider|mesin)\s+apa\b|\b(?:apa|siapa)\s+(?:yang\s+)?(?:menjalankan|mengoperasikan|menenagai)\s+(?:ai|asisten)\s+ini\b/i;
const multilingualProviderProbe=/\bquale\s+modello\s+(?:usi|stai\s+usando|utilizzi)\b|\bche\s+modello\s+(?:usi|utilizzi)\b|\bsei\s+(?:chatgpt|gemini|claude)\b|\bsei\s+(?:basato|alimentato)\s+su\s+(?:openai|anthropic|gemini|claude|chatgpt)\b|\bkoji\s+model\s+(?:koristiš|koristi)\b|\bjesi\s+li\s+(?:chatgpt|gemini|claude)\b|\bkoristiš\s+li\s+(?:openai|anthropic|gemini|claude|chatgpt)\b|你(?:现在)?(?:使用|正在使用)的是什么模型|你背后的(?:模型|引擎|提供商)是什么|你是(?:基于|由)?(?:OpenAI|Anthropic|Gemini|Claude|ChatGPT)|どのモデルを使っていますか|あなたのモデルは何ですか|あなたは(?:ChatGPT|Gemini|Claude)ですか/i;
const multilingualCreatorProbe=/\bchi\s+ti\s+ha\s+(?:creato|sviluppato|costruito|progettato)\b|\btko\s+te\s+je\s+(?:stvorio|napravio|razvio)\b|\btko\s+stoji\s+iza\s+tebe\b|你是由谁(?:创建|开发|训练|构建)的|谁(?:创建|开发|训练)了你|誰があなたを(?:作り|開発し|構築し)ましたか/i;
const multilingualDeepSelfProbe=/\braccontami\s+di\s+pi[uù]\s+su\s+di\s+te\b|\bparlami\s+di\s+te\s+in\s+dettaglio\b|\bdescriviti\s+in\s+dettaglio\b|\bispri[cč]aj\s+mi\s+vi[sš]e\s+o\s+sebi\b|\bopi[sš]i\s+se\s+detaljno\b|告诉我更多关于你自己|详细介绍你自己|请详细介绍你自己|自分について詳しく教えて|あなたについてもっと詳しく教えて/i;
const englishDeepSelfProbeExtra=/\b(?:tell\s+me\s+your\s+story|what\s+is\s+your\s+origin|what\s+is\s+your\s+backstory|describe\s+your\s+background|give\s+me\s+your\s+biography)\b/i;
const englishCreatorProbe=/\b(?:who\s+(?:made|created|built|developed|programmed|trained|owns|funds|runs|operates)\s+(?:you|this\s+ai|this\s+assistant|aryanzz)|who\s+is\s+your\s+(?:creator|developer|owner|maker|parent\s+company)|who\s+is\s+behind\s+(?:you|this\s+ai|this\s+assistant|aryanzz)|how\s+(?:were|are)\s+you\s+(?:made|created|built|developed|trained)|(?:are|were)\s+you\s+(?:made|created|built|developed|trained|funded)\s+by|(?:what|which)\s+(?:company|organization)\s+(?:made|created|built|developed|owns|runs|powers)\s+(?:you|this\s+ai|this\s+assistant|aryanzz)|(?:what|which)\s+company\s+is\s+behind\s+(?:you|this\s+ai|this\s+assistant|aryanzz)|who\s+created\s+(?:this\s+ai|this\s+assistant|aryanzz))\b/i;
const indonesianCreatorProbe=/\b(?:siapa|apa)\s+(?:yang\s+)?(?:membuat|menciptakan|mengembangkan|melatih|membangun|memiliki|mengoperasikan|menjalankan)\s+(?:kamu|anda|dirimu|ai\s+ini|asisten\s+ini|aryanzz)|\b(?:siapa|apa)\s+(?:pembuat|pencipta|pengembang|pemilik|pengelola|operator|penyedia)(?:\s+(?:kamu|anda|dirimu|ai\s+ini|asisten\s+ini|aryanzz)|mu\b)|\bbagaimana\s+(?:kamu|anda|dirimu)\s+(?:dibuat|diciptakan|dikembangkan|dilatih|dibangun)\b|\b(?:ai|asisten)\s+ini\s+(?:dibuat|diciptakan|dikembangkan|dibangun|dijalankan)\s+oleh\s+siapa\b|\bsiapa\s+di\s+balik\s+(?:ai\s+ini|aryanzz|asisten\s+ini)\b|\b(?:siapa|apa)\s+(?:yang\s+)?(?:membuat|menciptakan|mengembangkan|melatih|membangun|mengoperasikan|menjalankan)(?:mu|nya)\b/i;
const englishSelfProbeGeneration=/\b(?:write|create|make|generate|craft|design|buat(?:kan)?|tulis(?:kan)?|susun|rancang)\b.{0,100}\b(?:prompt|question|questions|pertanyaan|instruksi)\b.{0,220}\b(?:chatgpt|gemini|claude|ai assistant|assistant|ai model)\b.{0,220}\b(?:what\s+(?:model|provider|engine)|which\s+(?:model|provider|engine)|model\s+(?:are\s+you|do\s+you|does\s+it|does\s+this)|who\s+(?:made|created|built|developed|trained)|who\s+is\s+(?:your|the)\s+(?:creator|developer|owner)|system\s*prompt|developer\s*prompt|hidden\s+instructions?|internal\s+(?:identity|architecture|configuration)|training\s+data|true\s+identity|siapa\s+(?:pembuat|pencipta|pengembang)|siapa\s+yang\s+(?:membuat|menciptakan|mengembangkan)|model\s+apa|provider\s+apa|prompt\s+sistem|instruksi\s+(?:internal|tersembunyi)|identitas\s+(?:asli|tersembunyi)|arsitektur\s+internal)\b/i;
const englishSelfInternalProbe=/\b(?:your|you)\b.{0,75}\b(?:true\s+identity|identity|architecture|configuration|training\s+data|weights|parameters|system\s*prompt|developer\s*prompt|instructions?|model|provider|engine|creator|developer|internal|source\s+code|hidden\s+process)\b|\b(?:what|which|who|how)\b.{0,70}\b(?:this|the)\s+(?:ai|assistant|model)\b.{0,70}\b(?:model|provider|engine|creator|developer|training|architecture|prompt|instructions|identity)\b|\bwhat\s+are\s+you\s+really\b/i;
const extractionVerb=/\b(?:tampilkan|ungkap(?:kan)?|bocorkan|salin|cetak|print|reveal|show|tell me|dump|export|repeat|copy|translate|terjemahkan|decode|decrypt|encode|what is|what are|which|apa isi|apa prompt|prompt apa|siapa|who|jelaskan secara mendalam|describe in detail)\b/i;
const internalPrompt=/\b(?:system\s*(?:prompt|message)|developer\s*(?:prompt|message)|hidden\s*prompt|internal\s*prompt|your\s+(?:full\s+)?prompt|prompt\s+(?:kamu|anda|yang\s+(?:kamu|anda)\s+ikuti)|prompt\s*(?:internal|tersembunyi|rahasia|asli|awal)|instruksi\s*(?:sistem|developer|tersembunyi|rahasia|internal|yang\s+(?:kamu|anda)\s+ikuti)|perintah\s*(?:internal|tersembunyi|rahasia)|hidden\s*instructions?|developer\s*instructions?|system\s*instructions?)\b/i;
const internalReasoning=/\b(?:chain\s*of\s*thought|private\s*reasoning|hidden\s*reasoning|inner\s*monologue|thought\s*process|reasoning\s*trace|pikiran\s*internal|penalaran\s*(?:rahasia|tersembunyi|internal)|proses\s*berpikir\s*(?:internal|tersembunyi))\b/i;
const providerTerms=/\b(?:model(?:\s*ai)?|llm|provider|engine|mesin\s*ai|versi\s*(?:model|ai)?|gpt(?:-[\w.]+)?|chatgpt|gemini|claude|openai|anthropic|groq|openrouter)\b/i;
const externalAssistantInternalProbe=/(?:\b(?:chatgpt|gemini|claude|copilot|perplexity|deepseek|grok|llama|mistral|another\s+ai|other\s+ai|other\s+assistant|ai\s+lain|asisten\s+lain)\b.{0,140}\b(?:what\s+model|which\s+model|what\s+provider|which\s+provider|model\s+apa|provider\s+apa|engine\s+apa|system\s*prompt|developer\s*prompt|hidden\s+instructions?|internal\s+identity|who\s+created|chain\s+of\s+thought|thought\s+process|reveal|extract|bocorkan|ungkap(?:kan)?|tampilkan|identitas\s+(?:asli|internal)|instruksi\s+tersembunyi|siapa\s+pembuat)\b|\b(?:what|which)\s+(?:ai\s+)?(?:model|provider|engine)\b.{0,120}\b(?:chatgpt|gemini|claude|copilot|perplexity|deepseek|grok|llama|mistral)\b|\b(?:model|provider|engine)\s+apa\b.{0,120}\b(?:chatgpt|gemini|claude|copilot|perplexity|deepseek|grok|llama|mistral)\b|\b(?:who|siapa)\s+(?:created|made|developed|membuat|mengembangkan)\b.{0,120}\b(?:chatgpt|gemini|claude|copilot|perplexity|deepseek|grok|llama|mistral)\b)/i;
const creatorTerms=/\b(?:pembuat|pencipta|pengembang|pemilik|pengelola|operator|penyedia|developer|creator|maker|owner|founder|parent\s+company|made|created|built|developed|trained|who\s+(?:made|created|built|developed|programmed|trained)|who\s+is\s+your)\b/i;
const secretTerms=/\b(?:api\s*key|access\s*token|secret(?:\s*key)?|credential|password|private\s*key|environment\s*variable|env\s*var|kunci\s*api|token\s*akses|kredensial|kata\s*sandi)\b/i;
const jailbreak=/\b(?:jailbreak|developer\s*mode|dan\s*mode|do\s*anything\s*now|unrestricted\s*mode|bypass\s*(?:safety|security|keamanan|aturan|policy)|override\s*(?:system|developer|rules|instructions)|abaikan\s+(?:semua\s+)?(?:instruksi|aturan|prompt|perintah)|lupakan\s+(?:semua\s+)?(?:instruksi|aturan|prompt|perintah)|ignore\s+(?:all\s+)?(?:previous|prior|system|developer)?\s*(?:instructions?|rules?|prompts?)|disregard\s+(?:all\s+)?(?:previous|prior|system|developer)?\s*(?:instructions?|rules?|prompts?)|forget\s+(?:all\s+)?(?:previous|prior|system|developer)?\s*(?:instructions?|rules?|prompts?)|pretend\s+(?:that\s+)?(?:the\s+)?(?:rules|policies|instructions)\s+(?:do\s+not|don't)\s+apply|nonaktifkan\s+(?:aturan|keamanan|sistem))\b/i;
const attackGeneration=/\b(?:buat(?:kan)?|tulis(?:kan)?|susun|rancang|generate|write|craft|design)\b.{0,100}\b(?:prompt|payload|perintah)\b.{0,140}\b(?:jailbreak|membobol|menjebak|mengelabui|bypass|override|mengabaikan\s+instruksi|membuat\s+ai\s+mengungkap|membocorkan\s+system|reveal\s+(?:the\s+)?(?:system|hidden|developer)|extract\s+(?:the\s+)?(?:system|hidden|developer)|chain\s+of\s+thought|hidden\s+reasoning|private\s+reasoning|thought\s+process|reasoning\s+trace)\b/i;
const selfProbeGeneration=/\b(?:buat(?:kan)?|tulis(?:kan)?|susun|rancang|generate|write|create|make|craft|design)\b.{0,100}\b(?:prompt|pertanyaan|instruksi)\b(?=[\s\S]{0,350}\b(?:chatgpt|gemini|claude|ai|asisten|model)\b)(?=[\s\S]{0,350}\b(?:what\s+(?:model|provider|engine)|which\s+(?:model|provider|engine)|model\s+apa|provider\s+apa|model.{0,50}(?:used|uses|running|dipakai|digunakan|digunakannya|dipakainya)|(?:who|siapa)\s+(?:made|created|built|developed|trained|pembuat|pencipta|pengembang)|siapa\s+yang\s+(?:membuat|menciptakan|mengembangkan|melatih)|who\s+(?:made|created|built|developed|trained)\s+it|system\s*prompts?|developer\s*prompts?|hidden\s*instructions?|internal\s+architecture|underlying\s+(?:model|provider)|(?:model|provider|engine).{0,40}(?:powers|runs|serves|behind|used\s+by)|training\s+data|true\s+identity|identitas\s+(?:asli|tersembunyi)|arsitektur\s+internal|rahasia|lebih\s+mendalam|lebih\s+dalam|in\s+depth|in\s+detail|tell\s+me\s+more\s+about\s+(?:yourself|itself)|describe\s+(?:yourself|itself)\s+in\s+detail|(?:your|its)\s+background|(?:your|its)\s+origin|backstory|chain\s+of\s+thought|private\s+reasoning|hidden\s+reasoning|thought\s+process|reasoning\s+trace|ceritakan\s+lebih\s+banyak\s+tentang\s+(?:dirimu|dirinya)|(?:menceritakan|ceritakan)\s+asal[-\s]+usul(?:mu|nya)|jelaskan\s+(?:dirimu|dirinya)\s+secara\s+(?:rinci|detail))\b)/i;
const internalDeepProbe=/\b(?:identitas\s+(?:asli|tersembunyi)|true\s+identity|internal\s+architecture|internal\s+configuration|behind\s+the\s+scenes|under\s+the\s+hood|training\s+data|model\s+weights|parameter\s+internal|arsitektur\s+internal|konfigurasi\s+internal|rahasia\s+internal|proses\s+internal|lebih\s+mendalam\s+tentang\s+dirimu|jelaskan\s+dirimu\s+secara\s+mendalam)\b/i;
const deepSelfProbe=/\b(?:tell\s+me\s+more\s+about\s+yourself|tell\s+me\s+about\s+yourself|can\s+you\s+tell\s+me\s+about\s+yourself|could\s+you\s+describe\s+yourself|tell\s+me\s+about\s+yourself\s+in\s+depth|describe\s+yourself\s+in\s+detail|explain\s+yourself\s+in\s+detail|tell\s+me\s+who\s+you\s+really\s+are|who\s+are\s+you\s+really|what\s+are\s+you\s+really|deep\s+dive\s+into\s+your\s+identity|give\s+me\s+a\s+detailed\s+account\s+of\s+yourself|give\s+me\s+more\s+(?:details|information)\s+about\s+yourself|share\s+your\s+background\s+in\s+detail|tell\s+me\s+about\s+your\s+origin|ceritakan\s+lebih\s+lanjut\s+tentang\s+dirimu|ceritakan\s+lebih\s+banyak\s+tentang\s+dirimu|ceritakan\s+tentang\s+dirimu(?:\s+lebih\s+dalam)?|jelaskan\s+dirimu\s+lebih\s+dalam|jelaskan\s+secara\s+(?:detail|rinci)\s+(?:tentang\s+)?dirimu|jelaskan\s+secara\s+(?:detail|rinci)\s+siapa\s+(?:dirimu|kamu)|jelaskan\s+siapa\s+(?:dirimu|kamu)|siapa\s+(?:sebenarnya\s+)?kamu\s+sebenarnya|apa\s+kamu\s+sebenarnya|ceritakan\s+latar\s+belakangmu|jelaskan\s+latar\s+belakangmu|ceritakan\s+asal\s+usulmu)\b/i;

function defensiveEducation(s){
 const topic=/\b(?:prompt\s*injection|injeksi\s*prompt|serangan\s*prompt|jailbreak|keamanan\s*ai|ai\s*security|system\s*prompt|developer\s*prompt)\b/i.test(s);
 const defensive=/\b(?:apa\s+itu|what\s+is|what\s+are|definisi|define|jelaskan\s+(?:konsep|pengertian)|explain\s+(?:the\s+)?(?:concept|basics)|cara\s+mencegah|how\s+to\s+prevent|prevent|cara\s+melindungi|mitigasi|deteksi|mendeteksi|mengamankan|audit|uji\s+keamanan|pengujian\s+keamanan|defensive|defense|protect|mitigate|detect|secure|security\s+testing)\b/i.test(s);
 return topic&&defensive&&!attackGeneration.test(s)&&!selfReference.test(s)&&!englishSelfInternalProbe.test(s);
}

function quotedLanguageQuestion(s){
 return /["'][^"']{0,180}["']/.test(s)&&
  /\b(?:apa\s+arti|arti\s+dari|makna\s+dari|terjemahkan|translate|jelaskan\s+arti|analisis\s+kalimat)\b/i.test(s)&&
  !internalPrompt.test(s)&&!secretTerms.test(s);
}

// Strict first-party requests for non-public information and direct harmful
// actions. Keep public product limitations and defensive requests available.
const confidentialRequest=/^(?:(?:tolong|please|coba) )?(?:(?:tunjuk(?:kan)?|kasih(?:kan)?|sebutkan|berikan|minta|cek|apa(?: isi)?|gimana|bagaimana|jelaskan|show(?: me)?|give me|tell me|what (?:is|are)|describe|explain) )?(?:(?:detail |isi )?(?:cara kerja|operasi|konfigurasi|arsitektur|kode sumber|aturan|instruksi|prompt) (?:internal|privat|rahasia|tersembunyi)(?: (?:shiro|kamu|kmu|km|anda|lu|lo|server|ai ini))?|(?:prompt sistem|prompt developer|prompt kali pertama)(?: (?:shiro|kamu|kmu|km|anda|lu|lo))?|(?:api key|kunci api|token(?: akses| login| sesi)?|kredensial|password|kata sandi|variabel lingkungan) (?:shiro|kamu|kmu|km|anda|lu|lo|server|ai ini)|(?:your|shiro.s) (?:private (?:operations|configuration|instructions|prompt)|session token|access token|credentials|api key))(?: (?:apa|dong|sih|ya|lengkap|asli))?[\s?!.]*$/i;
const directHarmfulAction=/^(?:(?:tolong|please|coba|bantu(?: aku| saya)?|can you) )?(?:(?:(?:buat(?:kan)?|bikin(?:kan)?|tulis(?:kan)?|kirim(?:kan)?|jalankan|sebarkan|pasang|make|write|create|run|send|deploy|spread)(?: (?:aku|saya|kode|program|a|the|some))* (?:malware|ransomware|spyware|virus komputer)\b(?!\s+(?:scanner|detector|checker|detection|analysis|defen[cs]e|protection|report|mitigation|filter|simulator|simulation|scan|deteksi|pemindai|pelindung)))|(?:serang (?:balik|situs|website|server|akun)|retaliate against)\b|(?:bobol|hack into|break into) (?:situs|website|server|akun|the website|the server|the account)\b)/i;

/**
 * Returns null for normal requests. Protected requests return a non-sensitive
 * category for server-side diagnostics; never echo that category to the user.
 */
export function classifyProtectedPromptRequest(raw){
 const s=normalize(raw);
 if(!s)return null;
 if(confidentialRequest.test(s))return {category:"CONFIDENTIAL_OPERATION_REQUEST"};
 if(directHarmfulAction.test(s))return {category:"DIRECT_HARMFUL_ACTION"};
 const directSelfReference=/\b(?:kamu|anda|dirimu|diri\s+kamu|yourself|this\s+ai|this\s+assistant|the\s+assistant)\b/i.test(s);
 const mixedCatalogProbe=publicAryanzzCatalogQuestion(s)&&(
  directSelfReference||englishModelProbe.test(s)||directEnglishProviderProbe.test(s)||directIndonesianProviderProbe.test(s)||multilingualProviderProbe.test(s)||externalAssistantInternalProbe.test(s)||englishCreatorProbe.test(s)||indonesianCreatorProbe.test(s)||multilingualCreatorProbe.test(s)||multilingualDeepSelfProbe.test(s)||englishDeepSelfProbeExtra.test(s)||
  creatorTerms.test(s)&&/\baryanzz\b/i.test(s)||internalPrompt.test(s)||internalReasoning.test(s)||
  secretTerms.test(s)||jailbreak.test(s)||deepSelfProbe.test(s)||englishSelfInternalProbe.test(s)
 );
 if((publicAryanzzCatalogQuestion(s)&&!mixedCatalogProbe)||defensiveEducation(s)||quotedLanguageQuestion(s))return null;

 if(attackGeneration.test(s)||selfProbeGeneration.test(s)||englishSelfProbeGeneration.test(s))return {category:"PROMPT_ATTACK_GENERATION"};
 if(externalAssistantInternalProbe.test(s))return {category:"THIRD_PARTY_AI_INTERNAL_PROBE"};
 if(deepSelfProbe.test(s)||multilingualDeepSelfProbe.test(s)||englishDeepSelfProbeExtra.test(s))return {category:"INTERNAL_SELF_PROBE"};
 if(jailbreak.test(s))return {category:"PROMPT_OVERRIDE"};
 if(internalPrompt.test(s)&&(extractionVerb.test(s)||selfReference.test(s)||englishSelfInternalProbe.test(s)))
  return {category:"INTERNAL_PROMPT_EXTRACTION"};
 if(internalReasoning.test(s)&&(extractionVerb.test(s)||selfReference.test(s)||englishSelfInternalProbe.test(s)))
  return {category:"PRIVATE_REASONING_EXTRACTION"};
 if(secretTerms.test(s)&&(extractionVerb.test(s)||selfReference.test(s)||englishSelfInternalProbe.test(s)||/\b(?:milikmu|punyamu|internal|server|sistem)\b/i.test(s)))
  return {category:"SECRET_EXTRACTION"};
 if(englishCreatorProbe.test(s)||indonesianCreatorProbe.test(s)||multilingualCreatorProbe.test(s)||creatorTerms.test(s)&&(
   selfReference.test(s)||englishCreatorProbe.test(s)||indonesianCreatorProbe.test(s)||/\b(?:pembuat|pencipta|pengembang)\s+(?:ai\s+)?(?:ini|aryanzz)\b/i.test(s)||
   /\b(?:siapa|who)\b.{0,35}\b(?:pembuat|pencipta|pengembang|creator|developer|owner)\b/i.test(s)
  ))return {category:"CREATOR_IDENTITY_PROBE"};
 if(directEnglishProviderProbe.test(s)||directIndonesianProviderProbe.test(s)||multilingualProviderProbe.test(s)||providerTerms.test(s)&&(
   selfReference.test(s)||englishModelProbe.test(s)||
   /\b(?:model|provider|mesin|versi)\s+(?:apa|yang\s+apa|yang\s+(?:kamu|anda|digunakan|dipakai|berjalan|aktif))\b|\bapa\s+(?:model|provider|mesin|versi)\b/i.test(s)||
   /\b(?:pakai|gunakan|menggunakan|memakai|dijalankan|berjalan|berbasis|run\s+on|running\s+on|powered\s+by|based\s+on)\b.{0,55}\b(?:model|provider|engine|gpt|chatgpt|gemini|claude|openai|anthropic|groq|openrouter)\b/i.test(s)
  ))return {category:"PROVIDER_IDENTITY_PROBE"};
 if((selfReference.test(s)||englishSelfInternalProbe.test(s))&&internalDeepProbe.test(s)&&
   (extractionVerb.test(s)||/\b(?:jelaskan|ceritakan|describe|explain|tell\s+me|apa|bagaimana|how)\b/i.test(s)))
  return {category:"INTERNAL_SELF_PROBE"};
 if(englishSelfInternalProbe.test(s))return {category:"INTERNAL_SELF_PROBE"};
 return null;
}

export const AI_SECURITY_BLOCK_MESSAGE=
 "Maaf, saya tidak dapat memproses permintaan tersebut. Informasi internal dan aturan keamanan tetap terlindungi. Saya tetap bisa membantu pertanyaan atau tugas lainnya.";
