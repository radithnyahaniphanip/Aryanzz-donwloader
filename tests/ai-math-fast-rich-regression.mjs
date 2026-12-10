import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {solveVerifiedElementaryMath,solveVerifiedArithmetic,isQuickChatQuestion,isCodeMergeRequest,isSeparateCodeRequest} from "../src/ai-math-verified.js";
import {conversationContext} from "../src/ai-enhancements.js";
import {classifyReasoningProfile,responseFormattingGuidance,AI_PROFILES,AI_EFFORTS,priceForAI,profileOf,effortOf} from "../src/ai-models.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const answer=solveVerifiedElementaryMath("Tentukan nilai x dari 2x + 7 = 15");
assert.match(answer,/x = 4/);
assert.match(answer,/2 × \(4\) \+ 7 = 15 ✓/);
assert.equal(solveVerifiedElementaryMath("x + 2 = 6")?.includes("x = 4"),true);
assert.equal(solveVerifiedElementaryMath("-3x + 6 = 0")?.includes("x = 2"),true);
assert.equal(solveVerifiedElementaryMath("2x + 1 = 4")?.includes("x = 3/2"),true);
assert.equal(solveVerifiedElementaryMath("2x + 1 = 4, y = 3"),null,"Do not guess when several equations appear");
assert.equal(solveVerifiedElementaryMath("x² + 2 = 4"),null,"Quadratics require the full solver");
assert.equal(solveVerifiedElementaryMath("2x + 3 = 1, then 2x = 0"),null);
assert.equal(isQuickChatQuestion("Halo, apa kabar?"),true);
assert.equal(isQuickChatQuestion("Berapakah nilai x dari persamaan 2x+7=15?"),true);
assert.equal(isQuickChatQuestion("Buat game horror lengkap dengan berbagai mekanisme"),false);
assert.equal(isQuickChatQuestion("Buatkan 20 soal matematika"),false);
assert.equal(isQuickChatQuestion("Buatin soal MTK lengkap dengan rumus, pengerjaan dan jawaban"),true);
assert.equal(isCodeMergeRequest("Gabungkan kode game yang tadi jadi satu"),true);
assert.equal(isSeparateCodeRequest("Pisahkan kode HTML CSS dan JavaScript per file"),true);
assert.equal(isCodeMergeRequest("Halo"),false);
const longCode=String.fromCharCode(96).repeat(3)+"html\n"+("<div>Game Horror</div>\n".repeat(300))+
 "\n"+String.fromCharCode(96).repeat(3);
const previous=[{role:"assistant",content:longCode},{role:"user",content:"buatkan game horror"}];
const normal=conversationContext(previous,30000);
const coding=conversationContext(previous,34000,{codeTask:true});
assert.ok(coding[1].content.length>normal[1].content.length,"Code merge must retain more actual previous code");
const ctx={window:{}};
runInNewContext(read("public/ai-rich-text.js"),ctx);
const rich=ctx.window.ARYANZZRichText;
const slash=String.fromCharCode(92);
assert.ok(rich);
assert.equal(rich.isElementaryEquation("Tentukan nilai x dari 2x + 7 = 15"),true);
assert.equal(rich.isElementaryEquation("x² + 2 = 4"),false);
assert.equal(rich.mathText(slash+"frac{8}{2}"),"8⁄2");
assert.equal(rich.inlineMath("$x="+slash+"frac{8}{2}$"),"x=8⁄2");
assert.equal(rich.formatInlineToken(" soal ")," soal ","Whitespace around Markdown tokens must remain");
assert.equal(rich.formatInlineToken("  Model ARYANZZ  "),"  Model ARYANZZ  ","Bold boundary spaces are preserved");
assert.equal(rich.mathText("x^{2}+"+slash+"sqrt{9}+"+slash+"pi"),"x²+√(9)+π");
assert.equal(rich.hideInternalTags("@cf/deepseek-ai/deepseek-v4.1-flash-1017").includes("@cf"),false);
assert.equal(rich.hideInternalTags("@deepseek").includes("@deepseek"),false);
assert.ok(rich.hideInternalTags("@teman halo").includes("@teman"),"Never remove normal public mentions");
const server=read("src/ai-studio.js"),browser=read("public/ai-studio.js"),html=read("public/index.html");
assert.ok(server.includes("const verifiedMath=!scenePlan&&!codeTask&&!file?(solveVerifiedArithmetic(text)||solveVerifiedElementaryMath(text)):null"),"Keep exact math for ordinary chat, never reinterpret a structured animation brief as a calculation");
assert.ok(server.includes('const quickTask=!verifiedMath&&adaptive.id!=="deep"&&taskText===text&&!requiresCarefulReview(taskText)&&isQuickChatQuestion(text'),"Fast path must not bypass careful or contextual tasks");
assert.ok(server.includes("if(verifiedMath||capabilityAnswer||greeting){")&&server.includes("const localAnswer=verifiedMath||capabilityAnswer||greeting"),"Math must bypass extra model turns and persist result");
assert.ok(server.includes('if(!faster&&!mergeCode&&'),"Merging old code cannot waste time on a new plan");
assert.ok(server.includes("conversationContext(prior,codeTask?34000"),"Preserve project code history");
assert.ok(browser.includes("ARYANZZRichText.render(target,value,appendPublicLinks)"),"Prose must use safe rich rendering");
assert.ok(!browser.includes("window.ARYANZZMediaChat?.restore?.(lastAssistant,threadId)"),"No automatic audio restore after refresh");
assert.ok(!browser.includes("const official=sources.map(s=>officialMediaPlayer"),"No automatic embeds from source links");
assert.ok(!browser.includes("if(content&&!media){const player=firstOfficialMediaFromText"),"Plain answers must never autoplay videos");
assert.ok(browser.includes("const exactMath=!image&&!video"),"Composer cost must detect verified equations");
assert.ok(browser.includes("image?(listed?.image??COST.image):exactMath?1:chatCost"),"UI must show the real 1-credit math price");
assert.ok(html.indexOf("/ai-rich-text.js")<html.indexOf("/ai-studio.js"),"Load renderer before chat app");
assert.ok(!browser.includes('data.engine+" karena mesin pilihan gagal'),"Never display internal model path in status");
console.log("PASS: instant exact linear math, quick chat, previous-code merge, safe math rendering and private provider labels");

for(const [q,expected] of [["Hitung (2+3)*4","20"],["0.1+0.2","3/10 = 0.3"],["1/3+1/6","1/2 = 0.5"],["25%*800","200"],["-5+2","-3"]]){const answer=solveVerifiedArithmetic(q);assert.ok(answer?.split("\n")[0].endsWith(" = "+expected),q+": "+answer);assert.equal(rich.solveVerifiedArithmetic(q),answer,"UI pricing detector must match actual solver");}
for(const q of ["1/0","2+alert(1)","2**3","24-11-2026","Apa itu 2+2?","(2+3"]){assert.equal(solveVerifiedArithmetic(q),null,q);assert.equal(rich.solveVerifiedArithmetic(q),null);}
console.log("PASS exact rational arithmetic with browser/server parity");

assert.equal(classifyReasoningProfile("halo").id,"fast");
assert.equal(classifyReasoningProfile("Audit arsitektur backend dan buat patch diff lengkap").id,"deep");
assert.equal(classifyReasoningProfile("Jelaskan cara kerja Cloudflare Workers").id,"balanced");
assert.equal(classifyReasoningProfile("Periksa ini",{hasFile:true}).id,"deep");
assert.equal(classifyReasoningProfile("Periksa dosis obat",{careful:true}).id,"deep");
assert.equal(classifyReasoningProfile("Perbaiki kode",{codeTask:true}).id,"deep");
assert.equal(AI_PROFILES.length,12);assert.equal(AI_EFFORTS.length,7);
assert.deepEqual(AI_EFFORTS.map(e=>e.levelPercent),[80,100,150,200,250,300,400]);
assert.equal(profileOf("ary22"),null);
assert.equal(profileOf("rollz17"),null);assert.equal(profileOf("early20"),null);
assert.equal(priceForAI(profileOf("topux"),effortOf("low"),"chat"),1);
assert.ok(server.includes("adaptive.directive")&&server.includes('const liveEligible=adaptive.id!=="deep"'));
console.log("PASS adaptive planning, existing credit pricing and audited complex-task path");

for(const q of ["Tolong buatkan aplikasi","hitung detail luas","\x60\x60\x60js\nlet x=1;\n\x60\x60\x60"])assert.equal(classifyReasoningProfile(q).id,"deep",q);
assert.match(responseFormattingGuidance({id:"deep"},"matematika"),/tabel Markdown/);
assert.match(responseFormattingGuidance({id:"fast"},"halo"),/paragraf alami/);
assert.match(responseFormattingGuidance({id:"deep"},"video"),/benar-benar mengonfirmasi hasil/);
console.log("PASS adaptive formatting and verified artifact claims");

const ticks=String.fromCharCode(96).repeat(3);
const py="if True:\n    print('a  b')\n-1\n";
const unfinished=rich.splitReply("##Judul\n\n"+ticks+"python\n"+py);
assert.equal(unfinished[1].complete,false);
assert.equal(unfinished[1].text,py);
assert.equal(unfinished[1].language,"python");
const finished=rich.splitReply("##Judul\n\n"+ticks+"python\n"+py+ticks+"\nSelesai");
assert.equal(finished[1].complete,true);
assert.equal(finished[1].text,py);
assert.equal(finished[2].text,"\nSelesai");
assert.equal(rich.tidyMarkdownTypography("##Judul\n-12\n  x  y"),"## Judul\n-12\n  x  y");
assert.equal(rich.splitReply("Nilai inline "+ticks+" bukan fence").length,1);
assert.equal(rich.splitReply("~~~js\nlet x = 1;\n~~~")[0].complete,true);
assert.ok(browser.includes("renderAssistantReply(fragment,liveText,{live:true})"));
assert.ok(browser.includes("clearTimeout(liveTimer)")&&browser.includes("Jawaban sementara: aliran terputus"));
console.log("PASS streaming-safe Markdown headings and exact code whitespace, partial fences and interruption indication");

assert.ok(server.includes("model=await bufferedModel(true)")&&server.includes('type:"recovering"'));
assert.ok(browser.includes('event.type==="recovering"'));
const selfHelpStart=server.indexOf("const selfCapability=");
const routedProviders=server.indexOf("const allowed=allowedChatProviders",selfHelpStart);
assert.ok(selfHelpStart>=0&&routedProviders>selfHelpStart,"Bounded capability help must precede ordinary provider selection.");
const selfHelp=server.slice(selfHelpStart,server.indexOf("const securityCommand=",selfHelpStart));
assert.match(selfHelp,/directCapabilityAnswer\(text,env,\{/);
assert.match(selfHelp,/localReply:true,usingFallback:false,partial:false,spent:0,requestedCost:0/);
assert.doesNotMatch(selfHelp,/await charge\(|reserveAiRequest\(/);
console.log("PASS capability reply bypass and bounded stream recovery wiring");

import {schoolSubject,educationalGuidance,requiresCarefulReview} from "../src/ai-study-verification.js";
import {scanTajwidText,tajwidContext} from "../src/ai-tajwid-text.js";
import {shouldAutoSearch,autoLookup} from "../src/ai-auto-web.js";
for(const [prompt,subject] of [["Periksa tajdwid","tajwid"],["PAI fikih","pai"],["Pendidikan agama Kristen","kristen"],["Agama Katolik","katolik"],["Agama Hindu","hindu"],["Agama Buddha","buddha"],["Khonghucu","khonghucu"],["Agama Yahudi","agama"],["PJOK","pjok"],["Informatika","informatika"],["Seni rupa","seni"]]){
 assert.equal(schoolSubject(prompt),subject);assert.ok(educationalGuidance(prompt).length>100);
}
assert.equal(requiresCarefulReview("Periksa tajwid"),true);
for(const [fragment,rule] of [["مِنْهُمْ","Izhar halqi"],["مِنْ بَعْدِ","Iqlab"],["مَنْ يَقُولُ","Idgham bighunnah"],["مِنْ رَبِّ","Idgham bilaghunnah"],["أَنْزَلَ","Ikhfa haqiqi"],["الدُّنْيَا","Izhar mutlak"],["هُمْ بِهِ","Ikhfa syafawi"],["هُمْ مَرَضٌ","Idgham mimi"],["هُمْ فِيهَا","Izhar syafawi"],["إِنَّ","Ghunnah musyaddadah"],["يَقْطَعُ","Qalqalah sughra (indikasi)"],["سَمِيعٌ بَصِيرٌ","Iqlab"]]){
 assert.ok(scanTajwidText(fragment).findings.some(x=>x.rule===rule),fragment+" -> "+rule);
}
assert.equal(scanTajwidText("من بعد").findings.length,0);
assert.equal(scanTajwidText("مِنْ ۞ بَعْدِ").findings.length,0);
assert.equal(tajwidContext("Periksa tajwid مِنْ بَعْدِ").includes("Iqlab"),true);
assert.equal(tajwidContext("Terjemahkan مِنْ بَعْدِ"),"");
assert.equal(shouldAutoSearch("Sebutkan dalil zakat"),true);
assert.equal(shouldAutoSearch("Jelaskan ayat Alkitab"),true);
assert.equal(shouldAutoSearch("Jelaskan kurikulum terbaru"),true);
assert.equal(shouldAutoSearch("Sebutkan dalil tanpa internet"),false);
assert.equal(shouldAutoSearch("Cek dalil nomor hp 08123456789"),false);
assert.equal((await autoLookup(()=>{throw Error("must not run")},{},"Sebutkan dalil zakat")).reason,"WEB_UNAVAILABLE");
assert.ok(server.includes("tajwidContext(text)")&&server.includes("educationalGuidance(question)"));
console.log("PASS: multilingual religious education routing, conservative tajwid patterns, source lookup and honest text/audio limits");
