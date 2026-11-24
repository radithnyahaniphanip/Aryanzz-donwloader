/* ARYANZZ AI local document output: actual PDF, DOCX and XLSX bytes.
 * Files are prepared from the generated answer in the user's browser;
 * no file bytes are uploaded to a third-party converter.
 */
(function(root){
 "use strict";
 const encoder=new TextEncoder();
 const xml=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;").replace(/'/g,"&apos;");
 const safeName=s=>String(s||"aryanzz-file").normalize("NFKD").replace(/[^\w .-]+/g,"")
  .trim().replace(/[ .]+/g,"-").slice(0,70)||"aryanzz-file";
 function intent(prompt){
  const text=String(prompt||"").trim().slice(0,600);
  if(/^(?:(?:tolong|coba|please)\s+)?(?:bagaimana|gimana|kenapa|apa itu|why|how|cara|jelaskan|analisis)\b/i.test(text))return null;
  const command=text.replace(/^(?:(?:aku|saya|gue|gua|gw|kami)\s+(?:mau|ingin|pengen|pengin|pingin|minta|butuh)\s+|(?:tolong|coba|please|mohon|bantu\s+(?:aku|saya))\s+){0,4}/i,"");
  if(!/^(?:buat(?:kan)?|buatin|bikin(?:in)?|susun|tulis(?:kan)?|hasilkan|generate|export|ekspor|jadikan|ubah|konversi|simpan)\b/i.test(command))return null;
  // Do not turn an audio/video creation request into a document simply
  // because the subject mentions a file format.
  if(/^(?:buat(?:kan)?|buatin|bikin(?:in)?|hasilkan|generate)\s+(?:(?:sebuah|satu|a|an)\s+)?(?:video|musik|lagu|voice[\s-]*over|audio|animasi)\b/i.test(command))return null;
  const match=text.match(/\b(?:file|format|berkas|dokumen|laporan|tabel|spreadsheet|ke|dalam)\s+(?:\w+\s+){0,3}?(pdf|docx|word|xlsx|excel|txt|text|md|markdown|csv|html|htm|json|svg|js|javascript|css|py|python|java|sql|xml|yaml|yml)\b|\b(pdf|docx|word|xlsx|excel|txt|text|md|markdown|csv|html|htm|json|svg|js|javascript|css|py|python|java|sql|xml|yaml|yml)\b/i);
  const kind=String(match?.[1]||match?.[2]||"").toLowerCase();
  return ["pdf","docx","word","xlsx","excel","txt","text","md","markdown","csv","html","htm","json","svg","js","javascript","css","py","python","java","sql","xml","yaml","yml"].includes(kind)?
   ({word:"docx",excel:"xlsx",text:"txt",markdown:"md",htm:"html",javascript:"js",python:"py"}[kind]||kind):null;
 }
 function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
 }
 function zip(entries,mime){
  const local=[],central=[];let offset=0,centralSize=0;
  const u16=(arr,i,n)=>new DataView(arr.buffer).setUint16(i,n,true);
  const u32=(arr,i,n)=>new DataView(arr.buffer).setUint32(i,n>>>0,true);
  for(const [name,body] of entries){
   const nameBytes=encoder.encode(name),data=encoder.encode(body);
   if(data.length>6*1024*1024||nameBytes.length>256)throw Error("File dokumen terlalu besar.");
   const crc=crc32(data),h=new Uint8Array(30);
   u32(h,0,0x04034b50);u16(h,4,20);u16(h,6,0x0800);u16(h,8,0);
   u32(h,14,crc);u32(h,18,data.length);u32(h,22,data.length);u16(h,26,nameBytes.length);
   local.push(h,nameBytes,data);
   const c=new Uint8Array(46);
   u32(c,0,0x02014b50);u16(c,4,20);u16(c,6,20);u16(c,8,0x0800);u16(c,10,0);
   u32(c,16,crc);u32(c,20,data.length);u32(c,24,data.length);u16(c,28,nameBytes.length);
   u32(c,42,offset);central.push(c,nameBytes);centralSize+=c.length+nameBytes.length;
   offset+=h.length+nameBytes.length+data.length;
  }
  const end=new Uint8Array(22);
  u32(end,0,0x06054b50);u16(end,8,entries.length);u16(end,10,entries.length);
  u32(end,12,centralSize);u32(end,16,offset);
  return new Blob([...local,...central,end],{type:mime});
 }
 function docx(answer){
  const content=String(answer||"").slice(0,100000).split(/\r?\n/);
  const paragraphs=content.map(line=>{
   const heading=/^\s{0,3}#{1,3}\s+/.test(line);
   const text=line.replace(/^\s{0,3}#{1,3}\s+/,"").replace(/^\s*[-*]\s+/,"• ");
   return '<w:p><w:pPr><w:spacing w:after="90"/></w:pPr><w:r>'+
    (heading?'<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>':'')+
    '<w:t xml:space="preserve">'+xml(text)+'</w:t></w:r></w:p>';
  }).join("");
  const doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
   '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
   '<w:body>'+paragraphs+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'+
   '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>';
  return zip([
   ["[Content_Types].xml",'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
   ["_rels/.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
   ["word/document.xml",doc]
  ],"application/vnd.openxmlformats-officedocument.wordprocessingml.document");
 }
 function csvRows(input,delimiter){
  const out=[];let row=[],cell="",quoted=false;
  for(const ch of input){
   if(ch==='"'){quoted=!quoted;continue;}
   if(ch===delimiter&&!quoted){row.push(cell);cell="";continue;}
   if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r")continue;
    row.push(cell);out.push(row);row=[];cell="";continue;}
   cell+=ch;
  }
  row.push(cell);out.push(row);return out;
 }
 function tableRows(input){
  const text=String(input||"").slice(0,65000);
  const lines=text.split(/\r?\n/).filter(x=>x.trim()).slice(0,700);
  const markdown=lines.filter(x=>x.includes("|"));
  if(markdown.length>=2){
   const rows=markdown.map(line=>line.replace(/^\s*\||\|\s*$/g,"").split("|").map(x=>x.trim()))
    .filter(row=>!row.every(cell=>/^:?-{2,}:?$/.test(cell)));
   if(rows.length)return rows;
  }
  if(lines.filter(x=>x.includes("\t")).length>=2)return csvRows(text,"\t");
  if(lines.filter(x=>x.includes(",")).length>=2)return csvRows(text,",");
  if(lines.filter(x=>x.includes(";")).length>=2)return csvRows(text,";");
  return lines.map(x=>[x]);
 }
 function column(index){let s="";for(let n=index;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
 function xlsx(answer){
  const rows=tableRows(answer).slice(0,650);
  const sheet=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.slice(0,24).map((raw,j)=>{
   const ref=column(j+1)+(i+1),trim=String(raw||"").trim();
   const numeric=/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trim)&&trim.length<18;
   if(numeric)return '<c r="'+ref+'"><v>'+trim+'</v></c>';
   // Inline strings prevent spreadsheet-formula execution when importing AI text.
   const value=/^[=+@]/.test(trim)? "'"+trim:trim;
   return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
  }).join("")+'</row>').join("");
  const types='<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>';
  return zip([
   ["[Content_Types].xml",types],
   ["_rels/.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
   ["xl/workbook.xml",'<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Hasil ARYANZZ" sheetId="1" r:id="rId1"/></sheets></workbook>'],
   ["xl/_rels/workbook.xml.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
   ["xl/worksheets/sheet1.xml",'<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>']
  ],"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
 }
 function pdf(answer){
  const raw=String(answer||"").slice(0,50000).normalize("NFKD")
   .replace(/[^\x20-\x7e\n\r\t]/g,"?");
  const wrapped=[];for(const line of raw.split(/\r?\n/)){
   const plain=line.replace(/\t/g,"    ").trim();
   if(!plain){wrapped.push("");continue;}
   const tokens=plain.match(/.{1,85}(?:\s|$)|.{1,85}/g)||[""];
   wrapped.push(...tokens);
  }
  const pages=[];for(let i=0;i<wrapped.length;i+=47)pages.push(wrapped.slice(i,i+47));
  if(!pages.length)pages.push([""]);
  const objects=['<< /Type /Catalog /Pages 2 0 R >>',
   '<< /Type /Pages /Kids ['+pages.map((_,i)=>(4+i*2)+' 0 R').join(" ")+'] /Count '+pages.length+' >>',
   '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const literal=str=>'('+str.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)") +')';
  for(let i=0;i<pages.length;i++){
   const content='BT /F1 11 Tf 44 796 Td 15 TL\n'+
    ['ARYANZZ AI',...pages[i]].map(line=>literal(line)+' Tj T*\n').join("")+'ET';
   objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>');
   objects.push('<< /Length '+encoder.encode(content).length+' >>\nstream\n'+content+'\nendstream');
  }
  let output='%PDF-1.4\n',offsets=[0];
  for(let i=0;i<objects.length;i++){offsets.push(encoder.encode(output).length);output+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
  const xref=encoder.encode(output).length;
  output+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.slice(1)
   .map(o=>String(o).padStart(10,"0")+' 00000 n \n').join("")+
   'trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+xref+'\n%%EOF';
  return new Blob([output],{type:"application/pdf"});
 }
 function sourceBody(answer,format){
  const raw=String(answer||"").trim();
  const alias={js:"javascript",py:"python",html:"html",json:"json",svg:"svg",css:"css",java:"java",sql:"sql",xml:"xml",yaml:"yaml",yml:"yaml"};
  const languages=[format,alias[format]].filter(Boolean);
  const blocks=[...raw.matchAll(/```([a-zA-Z0-9_-]*)\s*\r?\n([\s\S]*?)```/g)];
  const matched=blocks.find(m=>languages.includes(String(m[1]||"").toLowerCase()));
  const candidate=matched?matched[2].trim():blocks.length===1?blocks[0][2].trim():raw;
  if(format==="json"){
   let parsed;try{parsed=JSON.parse(candidate);}catch{throw Error("Jawaban AI belum berupa JSON valid. Minta AI menulis JSON valid terlebih dahulu.");}
   return JSON.stringify(parsed,null,2);
  }
  if(format==="svg"&&!/^<svg\b[\s\S]*<\/svg>\s*$/i.test(candidate))
   throw Error("Jawaban belum memuat SVG lengkap yang valid secara struktur.");
  if(format==="html"&&!/<!doctype\s+html|<html\b/i.test(candidate))
   return '<!doctype html><html lang="id"><meta charset="utf-8"><title>ARYANZZ AI</title><body><pre style="white-space:pre-wrap;font:16px system-ui">'+xml(candidate)+'</pre></body></html>';
  return candidate;
 }
 function create(answer,format){
  if(!String(answer||"").trim())throw Error("Jawaban AI masih kosong; file tidak dibuat.");
  if(String(answer).length>100000)throw Error("Jawaban terlalu panjang untuk diekspor sekaligus.");
  if(format==="docx")return docx(answer);
  if(format==="xlsx")return xlsx(answer);
  if(format==="pdf")return pdf(answer);
  if(format==="txt")return new Blob([String(answer)],{type:"text/plain;charset=utf-8"});
  if(format==="md")return new Blob([String(answer)],{type:"text/markdown;charset=utf-8"});
  const sourceMimes={
    html:"text/html",json:"application/json",svg:"image/svg+xml",
    js:"text/javascript",css:"text/css",py:"text/x-python",java:"text/x-java-source",
    sql:"application/sql",xml:"application/xml",yaml:"text/yaml",yml:"text/yaml"
  };
  if(sourceMimes[format])return new Blob([sourceBody(answer,format)],{type:sourceMimes[format]+";charset=utf-8"});
  if(format==="csv"){
   const lines=tableRows(answer).map(row=>row.map(value=>{
    const text=String(value??"");
    // RFC4180 escaping; prefix formula sigils to prevent spreadsheet execution.
    const safe=/^[=+@-]/.test(text.trim())?"'"+text:text;
    return '"'+safe.replace(/"/g,'""')+'"';
   }).join(",")).join("\r\n");
   return new Blob(["\uFEFF",lines],{type:"text/csv;charset=utf-8"});
  }
  throw Error("Format file tidak didukung.");
 }
 function render(card,answer,format,prompt,auto=false){
  if(!card||!["pdf","docx","xlsx","txt","md","csv","html","json","svg","js","css","py","java","sql","xml","yaml","yml"].includes(format))return false;
  const blob=create(answer,format),name=safeName(prompt||"hasil-aryanzz")+"."+format;
  const url=URL.createObjectURL(blob);
  const target=card.querySelector(".ary-ai-bubble")||card;
  const box=document.createElement("section");box.className="ary-ai-generated-file";
  const label=document.createElement("strong");label.textContent="✓ File "+format.toUpperCase()+" siap · "+name;
  const save=document.createElement("a");save.href=url;save.download=name;
  save.className="ary-ai-download-link";save.textContent="↓ Simpan "+format.toUpperCase();
  const info=document.createElement("small");
  info.textContent="Berkas asli "+format.toUpperCase()+" dibuat di browser dari jawaban AI. Periksa isi dan tata letak sebelum digunakan.";
  box.append(label,save,info);target.append(box);
  if(auto){try{save.click();}catch{}}
  window.setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
  return true;
 }
 const api=Object.freeze({intent,create,render,tableRows});
 if(root)root.ARYANZZAutoArtifacts=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
