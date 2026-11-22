/* ARYANZZ: inspect one pasted source field, without silently discarding languages. */
(function (global) {
  "use strict";
  const typeMap = Object.freeze({
    html: "html", htm: "html", css: "css",
    js: "javascript", javascript: "javascript", mjs: "javascript",
    java: "java", py: "python", python: "python"
  });
  const display = {html:"HTML",css:"CSS",javascript:"JavaScript",java:"Java",python:"Python"};
  function fromHint(hint) {
    const word=String(hint||"").trim().toLowerCase().split(/\s+/)[0].replace(/^[.*]+/,"");
    if(typeMap[word])return typeMap[word];
    const suffix=word.match(/\.([a-z0-9]+)$/);
    return suffix ? (typeMap[suffix[1]]||null) : null;
  }
  function guess(code) {
    const text=String(code||"").trim();
    if(!text)return null;
    if(/^\s*(?:<!doctype\s+html|<\?xml|<(?:html|head|body|main|div|canvas|section|button|h[1-6]|p|style|script)\b)/i.test(text))return "html";
    if(/^\s*(?:package\s+[\w.]+\s*;|import\s+android\.|public\s+class\s+MainActivity\b)/m.test(text))return "java";
    if(/^\s*(?:def\s+\w+\s*\(|from\s+\w+\s+import\s|import\s+[\w.]+\s*$|if\s+__name__\s*==|print\s*\(|#\s*!\s*\/usr\/bin\/env\s+python)/m.test(text))return "python";
    if(/^\s*(?:const|let|var|function|async\s+function|import\s+\w+\s+from|document\.|window\.|\/\/\s*javascript)\b|=>|\bconsole\.(?:log|error)\s*\(/m.test(text))return "javascript";
    if(/^\s*(?:@media|@keyframes|:root|body\s*\{|html\s*\{|[.#][a-z_-][\w-]*(?:\s|[.:#>{\[]))/m.test(text))return "css";
    if(/<!doctype\s+html|<\/(?:html|body|div|script|style)>/i.test(text))return "html";
    return null;
  }
  function inject(base, css, javascript) {
    let html=base||'<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="app"></main></body></html>';
    if(css){
      const style="<style>\n"+css.replace(/<\/style/gi,"<\\/style")+"\n</style>\n";
      if(/<\/head\s*>/i.test(html))html=html.replace(/<\/head\s*>/i,style+"</head>");
      else if(/<body\b/i.test(html))html=html.replace(/<body\b/i,style+"<body");
      else html=style+html;
    }
    if(javascript){
      const script="<script>\n"+javascript.replace(/<\/script/gi,"<\\/script")+"\n</script>\n";
      if(/<\/body\s*>/i.test(html))html=html.replace(/<\/body\s*>/i,script+"</body>");
      else html+=script;
    }
    return html;
  }
  function parse(input) {
    const raw=String(input||"");
    const parts=[],issues=[];
    const fence=/^[ \t]*(\x60{3}|~{3})[ \t]*([^\r\n]*)\r?\n([\s\S]*?)^[ \t]*\1[ \t]*(?=\r?$)/gm;
    let match,hasFences=false;
    while((match=fence.exec(raw))!==null){
      hasFences=true;
      const preceding=raw.slice(0,match.index).trimEnd().split(/\r?\n/).slice(-2).join(" ");
      const filename=preceding.match(/([\w./-]+\.(?:html?|css|m?js|java|py))\b/i);
      const language=fromHint(match[2])||(!match[2].trim()&&filename?fromHint(filename[1]):null)||(!match[2].trim()?guess(match[3]):null);
      if(!language){issues.push("Ada blok kode tanpa bahasa yang dikenali. Gunakan penanda html, css, javascript, java, atau python.");continue;}
      if(!match[3].trim()){issues.push("Blok "+display[language]+" kosong.");continue;}
      parts.push({language,code:match[3].trim()});
      if(parts.length>20){issues.push("Maksimal 20 blok kode dalam satu sumber.");break;}
    }
    if(!hasFences && raw.trim()){
      const language=guess(raw);
      if(language)parts.push({language,code:raw.trim()});
      else issues.push("Jenis kode belum dikenali. Tempel dokumen HTML lengkap atau blok kode berlabel bahasa.");
    }
    const found=[...new Set(parts.map(p=>p.language))];
    if(!parts.length&&!issues.length)issues.push("Tempel kode aplikasi terlebih dahulu.");
    const hasJava=found.includes("java"),hasPython=found.includes("python");
    if((hasJava||hasPython)&&found.length>1){
      issues.push("Campuran Java/Python dengan bahasa lain memerlukan proyek Android terstruktur; tidak bisa otomatis disatukan dalam satu Activity. Pisahkan runtime atau gunakan HTML + CSS + JavaScript.");
    }
    if((hasJava||hasPython)&&parts.length>1)
      issues.push("Saat ini hanya satu file MainActivity.java atau satu program Python yang bisa dikompilasi langsung.");
    if(parts.filter(p=>p.language==="html").length>1)
      issues.push("Lebih dari satu halaman HTML ditemukan; gunakan satu index.html agar halaman awal tidak ambigu.");
    const language=hasJava?"java":hasPython?"python":found.length?"html":null;
    const htmlPart=parts.find(p=>p.language==="html")?.code||"";
    if(language==="html"&&htmlPart){
      if(/<html\b/i.test(htmlPart)&&!/<\/html\s*>/i.test(htmlPart))
        issues.push("Kode HTML belum lengkap: tag penutup </html> hilang. Minta AI melanjutkan kode sebelum preview.");
      for(const tag of ["script","style"]){
        const openings=(htmlPart.match(new RegExp("<"+tag+"\\b[^>]*>","gi"))||[]).length;
        const closings=(htmlPart.match(new RegExp("</"+tag+"\\s*>","gi"))||[]).length;
        if(openings!==closings)issues.push("Tag "+tag+" tidak seimbang ("+openings+" dibuka, "+closings+" ditutup).");
      }
    }
    let source="";
    if(!issues.length&&language){
      source=(language==="html")
        ?inject(parts.find(p=>p.language==="html")?.code||"",parts.filter(p=>p.language==="css").map(p=>p.code).join("\n\n"),parts.filter(p=>p.language==="javascript").map(p=>p.code).join("\n\n"))
        :parts[0].code;
    }
    return {language,source,detected:found,errors:issues,hasFences};
  }
  const api=Object.freeze({parse,guess});
  global.ARYANZZParseApkSource=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
