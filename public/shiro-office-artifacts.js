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
  if(/^(?:buat(?:kan)?|buatin|bikin(?:in)?|susun|hasilkan|generate)\s+(?:sebuah\s+)?(?:presentasi|slide|powerpoint)\b/i.test(command))return "pptx";
  const match=text.match(/\b(?:file|format|berkas|dokumen|laporan|tabel|spreadsheet|ke|dalam)\s+(?:\w+\s+){0,3}?(pdf|docx|word|xlsx|excel|pptx|powerpoint|txt|text|md|markdown|csv|html|htm|json|svg|js|javascript|css|py|python|java|sql|xml|yaml|yml)\b|\b(pdf|docx|word|xlsx|excel|pptx|powerpoint|txt|text|md|markdown|csv|html|htm|json|svg|js|javascript|css|py|python|java|sql|xml|yaml|yml)\b/i);
  const kind=String(match?.[1]||match?.[2]||"").toLowerCase();
  return ["pdf","docx","word","xlsx","excel","pptx","powerpoint","txt","text","md","markdown","csv","html","htm","json","svg","js","javascript","css","py","python","java","sql","xml","yaml","yml"].includes(kind)?
   ({word:"docx",excel:"xlsx",powerpoint:"pptx",text:"txt",markdown:"md",htm:"html",javascript:"js",python:"py"}[kind]||kind):null;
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
 const lines=String(answer||"").split(/\r?\n/),body=[];
 let table=[],inCode=false,codeLines=[];
 const run=value=>'<w:r><w:t xml:space="preserve">'+xml(value)+'</w:t></w:r>';
 const paragraph=(value,style)=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/><w:spacing w:after="100"/></w:pPr>'+run(value)+'</w:p>';
 const tableRow=line=>String(line||"").replace(/^\s*\|/,"").replace(/\|\s*$/,"").split("|").map(x=>x.trim());
 const flush=()=>{
  if(!table.length)return;
  const rows=table.slice(0,120),cols=Math.min(16,Math.max(1,...rows.map(r=>r.length)));
  let out='<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr><w:tblGrid>'+Array.from({length:cols},()=>'<w:gridCol w:w="1800"/>').join("")+'</w:tblGrid>';
  rows.forEach((row,i)=>{
   out+='<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':'');
   for(let c=0;c<cols;c++)out+='<w:tc><w:tcPr><w:tcW w:w="1800" w:type="dxa"/>'+(i===0?'<w:shd w:fill="176B87"/>':'')+'</w:tcPr><w:p>'+run(String(row[c]??"").slice(0,1000))+'</w:p></w:tc>';
   out+='</w:tr>';
  });
  body.push(out+'</w:tbl>');table=[];
 };
 for(const line of lines){
  const t=line.trim();
  if(t.charCodeAt(0)===96&&t.charCodeAt(1)===96&&t.charCodeAt(2)===96){flush();if(!inCode){inCode=true;codeLines=[];}else{body.push(paragraph(codeLines.join("\n"),"Code"));inCode=false;}continue;}
  if(inCode){codeLines.push(line);continue;}
  if(t.startsWith("|")){const row=tableRow(t);if(row.every(x=>/^:?-{3,}:?$/.test(x)))continue;table.push(row);continue;}
  flush();if(!t)continue;
  const h=t.match(/^(#{1,3})\s+(.+)$/);
  if(h){body.push(paragraph(h[2],"Heading"+h[1].length));continue;}
  if(/^[-*]\s+/.test(t)){body.push(paragraph("• "+t.replace(/^[-*]\s+/,""),"ListParagraph"));continue;}
  const n=t.match(/^(\d+)[.)]\s+(.+)$/);if(n){body.push(paragraph(n[1]+". "+n[2],"ListParagraph"));continue;}
  if(/^>\s?/.test(t)){body.push(paragraph(t.replace(/^>\s?/,""),"Quote"));continue;}
  body.push(paragraph(t,"Normal"));
 }
 flush();if(inCode&&codeLines.length)body.push(paragraph(codeLines.join("\n"),"Code"));
 if(!body.length)body.push(paragraph(String(answer||"Dokumen kosong."),"Normal"));
 const doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body.join("")+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>';
 const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="260" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="176B87"/><w:sz w:val="30"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:color w:val="245B70"/><w:sz w:val="26"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="23"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:pPr><w:ind w:left="360"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="360" w:right="360"/></w:pPr><w:rPr><w:i/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:pPr><w:shd w:fill="F1F5F9"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/></w:rPr></w:style></w:styles>';
 const types='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
 const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
 return zip([["[Content_Types].xml",types],["_rels/.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],["word/document.xml",doc],["word/styles.xml",styles],["word/_rels/document.xml.rels",rels]],"application/vnd.openxmlformats-officedocument.wordprocessingml.document");
}function csvRows(input,delimiter){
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
 function xlsx(answer,sourceText=""){
 const collect=(input,defaultName)=>{
  const sections=[];let current={name:defaultName,lines:[]};
  const flush=()=>{if(current.lines.some(line=>String(line).trim()&&!/^#{1,6}\s/.test(String(line).trim())))sections.push(current);};
  for(const line of String(input||"").split(/\r?\n/)){
   const heading=line.trim().match(/^#{1,3}\s*(?:Sheet|Lembar)\s*[:\-]\s*(.+)$/i);
   const sourceSheet=line.trim().match(/^\[Sheet:\s*([^\]]+)\]/i);
   const sourceFile=line.trim().match(/^\[FILE:\s*([^\]]+)\]/i);
   if(heading||sourceSheet||sourceFile){
    flush();current={name:(heading?.[1]||sourceSheet?.[1]||sourceFile?.[1]||defaultName).trim(),lines:[]};
    continue;
   }
   current.lines.push(line);
  }
  flush();
  return sections;
 };
 const parseRows=lines=>{
  const clean=lines.filter(line=>String(line).trim());
  const pipe=clean.filter(line=>String(line).trim().startsWith("|"));
  if(pipe.length>=2){
   return pipe.map(line=>String(line).trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(x=>x.trim()))
    .filter(row=>!row.every(cell=>/^:?-{2,}:?$/.test(cell))).slice(0,650);
  }
  const tab=clean.filter(line=>String(line).includes("\t"));
  if(tab.length>=2)return csvRows(clean.join("\n"),"\t").slice(0,650);
  const comma=clean.filter(line=>String(line).includes(","));
  if(comma.length>=2)return csvRows(clean.join("\n"),",").slice(0,650);
  const semicolon=clean.filter(line=>String(line).includes(";"));
  if(semicolon.length>=2)return csvRows(clean.join("\n"),";").slice(0,650);
  return clean.slice(0,650).map(line=>[String(line).trim()]);
 };
 const groups=[
  ...collect(answer,"Hasil").map(section=>({name:section.name,rows:parseRows(section.lines)})),
  ...collect(sourceText,"Data Sumber").map(section=>({name:"Sumber - "+section.name,rows:parseRows(section.lines)}))
 ].filter(group=>group.rows.length);
 if(!groups.length)groups.push({name:"Hasil",rows:tableRows(answer).slice(0,650)});
 const used=new Set();
 for(const group of groups.slice(0,16)){
  const base=String(group.name||"Sheet").replace(/[\[\]:*?\/\\]/g," ").trim().slice(0,31)||"Sheet";
  let name=base,n=2;
  while(used.has(name.toLowerCase())){
   const suffix=" "+n++;name=base.slice(0,31-suffix.length)+suffix;
  }
  group.name=name;used.add(name.toLowerCase());
 }
 const sheetParts=[],sheetRels=[],overrides=[],sheetNames=[];
 const count=Math.min(groups.length,16);
 for(let index=0;index<count;index++){
  const group=groups[index],rows=(group.rows.length?group.rows:[["Output"],[""]]).slice(0,650);
  const maxCols=Math.max(1,...rows.map(row=>Math.min(50,row.length))),lastCol=column(maxCols),lastRow=rows.length;
  const sheet=rows.map((row,i)=>'<row r="'+(i+1)+'">'+Array.from({length:maxCols},(_,j)=>{
   const ref=column(j+1)+(i+1),trim=String(row[j]??"").trim(),style=i===0?' s="1"':"";
   const formula=/^=(?:SUM|AVERAGE|COUNT|COUNTA|MIN|MAX|MEDIAN|STDEV\.S|VAR\.S|IF|IFERROR|SUMIF|COUNTIF|ROUND|ABS|CORREL|SLOPE|INTERCEPT|RSQ|QUARTILE\.INC|FORECAST\.LINEAR)\([A-Z0-9$,:._,"' +\-*\/<>=]+\)$/i.test(trim)&&!/\[[^\]]+\]|https?:|WEBSERVICE|HYPERLINK|DDE/i.test(trim);
   if(i>0&&formula)return '<c r="'+ref+'"'+style+'><f>'+xml(trim.slice(1))+'</f><v></v></c>';
   const numeric=/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trim)&&trim.length<18;
   if(numeric)return '<c r="'+ref+'"'+style+'><v>'+trim+'</v></c>';
   const value=/^[=+@]/.test(trim)?"'"+trim:trim;
   return '<c r="'+ref+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
  }).join("")+'</row>').join("");
  const sheetXml='<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><sheetData>'+sheet+'</sheetData>'+(lastRow>1?'<autoFilter ref="A1:'+lastCol+lastRow+'"/>':"")+'</worksheet>';
  sheetParts.push(["xl/worksheets/sheet"+(index+1)+".xml",sheetXml]);
  sheetRels.push('<Relationship Id="rId'+(index+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(index+1)+'.xml"/>');
  overrides.push('<Override PartName="/xl/worksheets/sheet'+(index+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
  sheetNames.push('<sheet name="'+xml(group.name)+'" sheetId="'+(index+1)+'" r:id="rId'+(index+1)+'"/>');
 }
 const workbook='<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheetNames.join("")+'</sheets><calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>';
 const rels='<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheetRels.join("")+'<Relationship Id="rId'+(count+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
 const styles='<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF176B87"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 const types='<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+overrides.join("")+'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
 return zip([
  ["[Content_Types].xml",types],
  ["_rels/.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ["xl/workbook.xml",workbook],
  ["xl/_rels/workbook.xml.rels",rels],
  ["xl/styles.xml",styles],
  ...sheetParts
 ],"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
function pptx(answer){
  const raw=String(answer||"").replace(/\r/g,"").trim();
  const slides=[];let title="Presentasi ARYANZZ",lines=[];
  const flush=()=>{
   if(!lines.length&&slides.length)return;
   const chunks=[];let page=[],used=0;
   for(const line of lines){
    const cost=Math.max(1,Math.ceil(line.length/70));
    if(page.length&&used+cost>10){chunks.push(page);page=[];used=0;}
    page.push(line);used+=cost;
   }
   if(page.length||!chunks.length)chunks.push(page);
   chunks.forEach((body,i)=>slides.push({title:title+(i?" — lanjutan":""),body}));
   lines=[];
  };
  for(const line of raw.split("\n")){
   const trimmed=line.trim(),heading=trimmed.match(/^#{1,3}\s+(.+)$|^slide\s+\d+\s*[:.:-]\s*(.+)$/i);
   if(heading){if(lines.length||title!=="Presentasi ARYANZZ")flush();title=(heading[1]||heading[2]).replace(/\*\*/g,"");continue;}
   if(!trimmed||trimmed==="---")continue;
   const clean=trimmed.replace(/^[-*]\s+/,"").replace(/\*\*/g,"");
   // Split oversized paragraphs rather than hiding them outside the slide.
   lines.push(...(clean.match(/.{1,210}(?:\s|$)|.{1,210}/g)||[clean]).map(x=>x.trim()));
  }
  if(lines.length||title!=="Presentasi ARYANZZ"||!slides.length)flush();
  if(slides.length>60)throw Error("Presentasi melebihi 60 slide. Bagi materi menjadi beberapa presentasi.");
  const nsP="http://schemas.openxmlformats.org/presentationml/2006/main",nsA="http://schemas.openxmlformats.org/drawingml/2006/main",nsR="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ns=' xmlns:p="'+nsP+'" xmlns:a="'+nsA+'" xmlns:r="'+nsR+'"';
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rels=items=>decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+nsR+'/'+type+'" Target="'+target+'"/>').join("")+'</Relationships>';
  const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const colorMap=' accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"';
  const shape=(id,name,x,y,w,h,paragraphs,size,color,bold=false)=>'<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+paragraphs.map(text=>'<a:p><a:pPr><a:spcAft><a:spcPts val="900"/></a:spcAft></a:pPr><a:r><a:rPr lang="id-ID" sz="'+size+'" b="'+(bold?1:0)+'"><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:latin typeface="Aptos"/></a:rPr><a:t>'+xml(text).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"")+'</a:t></a:r><a:endParaRPr lang="id-ID"/></a:p>').join("")+'</p:txBody></p:sp>';
  const override=(name,type)=>'<Override PartName="/'+name+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>';
  const types=decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+override("ppt/presentation.xml","presentationml.presentation.main")+override("ppt/slideMasters/slideMaster1.xml","presentationml.slideMaster")+override("ppt/slideLayouts/slideLayout1.xml","presentationml.slideLayout")+override("ppt/theme/theme1.xml","theme")+slides.map((_,i)=>override("ppt/slides/slide"+(i+1)+".xml","presentationml.slide")).join("")+'</Types>';
  const master=decl+'<p:sldMaster'+ns+'><p:cSld><p:spTree>'+group+'</p:spTree></p:cSld><p:clrMap'+colorMap+'/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>';
  const layout=decl+'<p:sldLayout'+ns+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+group+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  const palette={dk1:"172033",lt1:"FFFFFF",dk2:"314158",lt2:"E7EFF6",accent1:"176B87",accent2:"D97706",accent3:"448C77",accent4:"7567AA",accent5:"9B5365",accent6:"5886AD",hlink:"0563C1",folHlink:"954F72"};
  const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const theme=decl+'<a:theme xmlns:a="'+nsA+'" name="ARYANZZ"><a:themeElements><a:clrScheme name="ARYANZZ">'+Object.entries(palette).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join("")+'</a:clrScheme><a:fontScheme name="Aptos"><a:majorFont><a:latin typeface="Aptos Display"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Simple"><a:fillStyleLst>'+solid.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+('<a:ln w="9525">'+solid+'</a:ln>').repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+('<a:effectStyle><a:effectLst/></a:effectStyle>').repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+solid.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  const entries=[
   ["[Content_Types].xml",types],
   ["_rels/.rels",rels([["rId1","officeDocument","ppt/presentation.xml"]])],
   ["ppt/presentation.xml",decl+'<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join("")+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
   ["ppt/_rels/presentation.xml.rels",rels([["rId1","slideMaster","slideMasters/slideMaster1.xml"],...slides.map((_,i)=>["rId"+(i+2),"slide","slides/slide"+(i+1)+".xml"])])],
   ["ppt/slideMasters/slideMaster1.xml",master],
   ["ppt/slideMasters/_rels/slideMaster1.xml.rels",rels([["rId1","slideLayout","../slideLayouts/slideLayout1.xml"],["rId2","theme","../theme/theme1.xml"]])],
   ["ppt/slideLayouts/slideLayout1.xml",layout],
   ["ppt/slideLayouts/_rels/slideLayout1.xml.rels",rels([["rId1","slideMaster","../slideMasters/slideMaster1.xml"]])],
   ["ppt/theme/theme1.xml",theme]
  ];
  slides.forEach((slide,i)=>{
   const body=slide.body.length?slide.body.map(x=>"• "+x):[""];
   const content=shape(2,"Title",720000,520000,10700000,1250000,[slide.title],3200,"176B87",true)+shape(3,"Body",780000,2000000,10500000,3850000,body,2200,"172033")+shape(4,"Page",780000,6220000,10500000,350000,["ARYANZZ AI  /  "+(i+1)+" of "+slides.length],1100,"65758B");
   entries.push(["ppt/slides/slide"+(i+1)+".xml",decl+'<p:sld'+ns+'><p:cSld><p:spTree>'+group+content+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>']);
   entries.push(["ppt/slides/_rels/slide"+(i+1)+".xml.rels",rels([["rId1","slideLayout","../slideLayouts/slideLayout1.xml"]])]);
  });
  return zip(entries,"application/vnd.openxmlformats-officedocument.presentationml.presentation");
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
 
function portfolio(answer){
 const lines=String(answer||"").split(/\r?\n/),sections=[];
 let current={title:"Profil",lines:[]},title="Portfolio Profesional";
 const flush=()=>{if(current.lines.length||current.title!=="Profil")sections.push(current);};
 for(const line of lines){const h=line.trim().match(/^#{1,3}\s+(.+)$/);if(h){if(current.lines.length||current.title!=="Profil")flush();current={title:h[1].trim(),lines:[]};if(title==="Portfolio Profesional")title=h[1].trim();}else current.lines.push(line);}
 flush();
 const esc=s=>xml(String(s||""));
 const inline=s=>{let out=esc(s);out=out.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g,(_,alt,url)=>'<img src="'+url+'" alt="'+alt+'" loading="lazy" referrerpolicy="no-referrer">');out=out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,(_,label,url)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+'</a>');out=out.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\*([^*]+)\*/g,"<em>$1</em>");return out;};
 const blocks=items=>{let out="",list=[];const flushList=()=>{if(list.length){out+="<ul>"+list.map(x=>"<li>"+inline(x)+"</li>").join("")+"</ul>";list=[];}};for(const raw of items){const t=raw.trim();if(!t){flushList();continue;}if(/^[-*]\s+/.test(t)){list.push(t.replace(/^[-*]\s+/,""));continue;}const n=t.match(/^\d+[.)]\s+(.+)$/);if(n){list.push(n[1]);continue;}flushList();if(/^>\s?/.test(t)){out+="<blockquote>"+inline(t.replace(/^>\s?/,""))+"</blockquote>";continue;}out+="<p>"+inline(t)+"</p>";}flushList();return out;};
 const nav=sections.map((s,i)=>'<a href="#section-'+i+'">'+esc(s.title)+'</a>').join("");
 const content=sections.map((s,i)=>'<section id="section-'+i+'"><div class="eyebrow">0'+(i+1)+'</div><h2>'+esc(s.title)+'</h2>'+blocks(s.lines)+'</section>').join("");
 const html='<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Professional portfolio"><title>'+esc(title)+'</title><style>:root{color-scheme:dark;--bg:#0c1118;--line:#2c3b4d;--text:#edf4fb;--muted:#a9bacb;--accent:#75d5c3}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(circle at 80% 0,#1d3c4c 0,transparent 36%),var(--bg);color:var(--text);font:16px/1.7 system-ui,sans-serif}.wrap{max-width:1080px;margin:auto;padding:32px 24px 80px}header{padding:42px 0 30px;border-bottom:1px solid var(--line)}.tag,.eyebrow{color:var(--accent);text-transform:uppercase;letter-spacing:.15em;font-size:.8rem;font-weight:700}h1{font-size:clamp(2.4rem,7vw,5rem);line-height:1.04;letter-spacing:-.05em;max-width:850px;margin:14px 0 24px}nav{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0 36px}nav a{border:1px solid var(--line);border-radius:999px;padding:7px 13px;color:var(--text);text-decoration:none}section{padding:30px;margin:18px 0;background:linear-gradient(145deg,#172431,#111a24);border:1px solid var(--line);border-radius:24px}section h2{font-size:clamp(1.5rem,4vw,2.2rem);line-height:1.2;margin:6px 0 18px}main a{color:var(--accent);text-decoration:underline;text-underline-offset:3px}img{max-width:100%;height:auto;max-height:420px;object-fit:cover;border-radius:16px;border:1px solid var(--line);display:block;margin:16px 0}p,li{color:#d9e3ec}li{margin:8px 0}blockquote{border-left:3px solid var(--accent);padding:10px 18px;color:var(--muted)}footer{border-top:1px solid var(--line);margin-top:44px;padding-top:20px;color:var(--muted);font-size:.85rem}@media(max-width:600px){.wrap{padding:20px 16px 56px}section{padding:22px}}</style></head><body><div class="wrap"><header><div class="tag">Portfolio</div><h1>'+esc(title)+'</h1><p>Selected work, capabilities, and professional profile.</p></header><nav>'+nav+'</nav><main>'+content+'</main><footer>Portfolio generated with Shiro Office Studio. Review personal details and contact information before publishing.</footer></div></body></html>';
 return new Blob([html],{type:"text/html;charset=utf-8"});
}

function create(answer,format,options={}){
  if(!String(answer||"").trim())throw Error("Jawaban AI masih kosong; file tidak dibuat.");
  if(String(answer).length>100000)throw Error("Jawaban terlalu panjang untuk diekspor sekaligus.");
  if(format==="docx")return docx(answer);
  if(format==="xlsx")return xlsx(answer,options?.source||"");
  if(format==="pdf")return pdf(answer);
  if(format==="pptx")return pptx(answer);if(format==="portfolio")return portfolio(answer);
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
  if(!card||!["pdf","docx","xlsx","pptx","portfolio","txt","md","csv","html","json","svg","js","css","py","java","sql","xml","yaml","yml"].includes(format))return false;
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
