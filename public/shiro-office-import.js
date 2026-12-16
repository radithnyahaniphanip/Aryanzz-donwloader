/* ARYANZZ local Office/PDF intake. File bytes remain in the browser until the
 * user sends the attachment. Progress events describe real parser stages.
 */
(function(root){
 "use strict";
 const MAX_BYTES=6*1024*1024,MAX_TEXT=18000,MAX_LOCAL_TEXT=1000000;
 const extOf=name=>(String(name||"").match(/\.([a-z0-9]+)$/i)?.[1]||"").toLowerCase();
 const txt=new TextDecoder("utf-8");
 const read16=(view,i)=>view.getUint16(i,true),read32=(view,i)=>view.getUint32(i,true);
 async function inflate(bytes,method){
  if(method===0)return bytes;
  if(method!==8||typeof DecompressionStream==="undefined")
   throw Error("Berkas terkompresi memerlukan browser Chrome/Edge baru.");
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
 }
 async function zipEntries(array,filter,onProgress){
  const view=new DataView(array),bytes=new Uint8Array(array);
  let end=-1;
  for(let i=array.byteLength-22;i>=Math.max(0,array.byteLength-66000);i--){
   if(read32(view,i)===0x06054b50){end=i;break;}
  }
  if(end<0)throw Error("Arsip dokumen Office tidak valid atau terenkripsi.");
  const count=read16(view,end+10),start=read32(view,end+16),selected=[];
  let cursor=start,outputBytes=0;
  for(let n=0;n<count&&n<1000;n++){
   if(cursor+46>array.byteLength||read32(view,cursor)!==0x02014b50)break;
   const method=read16(view,cursor+10),compressed=read32(view,cursor+20),uncompressed=read32(view,cursor+24);
   const nameLen=read16(view,cursor+28),extraLen=read16(view,cursor+30),commentLen=read16(view,cursor+32);
   const localOffset=read32(view,cursor+42);
   const name=txt.decode(bytes.subarray(cursor+46,cursor+46+nameLen));
   cursor+=46+nameLen+extraLen+commentLen;
   const value=20+Math.round((n+1)/Math.max(1,count)*60);
   if(!filter(name)){
    onProgress?.({stage:"extract",message:"Memeriksa "+name.split("/").pop(),value});
    continue;
   }
   outputBytes+=uncompressed;
   if(outputBytes>3*1024*1024)throw Error("Isi dokumen terlalu besar untuk dianalisis sekaligus.");
   if(localOffset+30>array.byteLength||read32(view,localOffset)!==0x04034b50)
    throw Error("Dokumen Office rusak.");
   const dataOffset=localOffset+30+read16(view,localOffset+26)+read16(view,localOffset+28);
   if(dataOffset+compressed>array.byteLength)throw Error("Berkas ZIP tidak lengkap.");
   const body=await inflate(bytes.subarray(dataOffset,dataOffset+compressed),method);
   if(body.length>3*1024*1024)throw Error("Dokumen terlalu besar setelah dibaca.");
   selected.push({name,text:txt.decode(body)});
   onProgress?.({stage:"extract",message:"Mengekstrak "+name.split("/").pop(),value});
  }
  return selected;
 }
 const entities=s=>s.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,x=>{
  const codes={amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
  const key=x.slice(1,-1).toLowerCase();
  if(codes[key])return codes[key];
  const v=key.startsWith("#x")?parseInt(key.slice(2),16):key.startsWith("#")?Number(key.slice(1)):0;
  return v>0&&v<=0x10ffff?String.fromCodePoint(v):x;
 });
 function xmlText(source){
  return entities(String(source||"")
   .replace(/<\/(?:w:tc|a:tc|table:table-cell)>/g,"\t")
   .replace(/<\/(?:w:p|a:p|text:p|row|table:table-row)>/g,"\n")
   .replace(/<w:tab\b[^>]*\/>/g,"\t").replace(/<w:br\b[^>]*\/>/g,"\n")
   .replace(/<[^>]+>/g," ").replace(/[ \t]+/g," ").replace(/\n\s+/g,"\n")
   .replace(/\n{3,}/g,"\n\n")).trim();
 }
 function readableResult(file,content,meta={}){
  const text=String(content||"").trim();
  if(!text)throw Error("Berkas ini tidak memiliki teks yang dapat dibaca. PDF hasil scan memerlukan OCR.");
  const analysisContent=text.slice(0,MAX_LOCAL_TEXT);
  const analysisTruncated=meta.analysisTruncated===true||text.length>MAX_LOCAL_TEXT;
  return {name:file.name,content:text.slice(0,MAX_TEXT),analysisContent,analysisTruncated,analysisChars:analysisContent.length,fullChars:text.length,mimeType:file.type||"text/plain"};
 }
 function parseXlsxItems(items){
  const files=new Map(items.map(item=>[item.name,item.text]));
  const parseXml=value=>{const doc=new DOMParser().parseFromString(String(value||""),"application/xml");if(doc.getElementsByTagName("parsererror").length)throw Error("Struktur XML XLSX rusak.");return doc;};
  const elements=(doc,name)=>Array.from(doc.getElementsByTagNameNS("*",name));
  const workbook=files.get("xl/workbook.xml"),relText=files.get("xl/_rels/workbook.xml.rels");
  if(!workbook)throw Error("Workbook Excel tidak memiliki workbook.xml.");
  const wb=parseXml(workbook),rels=relText?parseXml(relText):null,relMap=new Map();
  if(rels)for(const rel of elements(rels,"Relationship"))relMap.set(rel.getAttribute("Id"),rel.getAttribute("Target"));
  const sharedDoc=files.get("xl/sharedStrings.xml")?parseXml(files.get("xl/sharedStrings.xml")):null;
  const shared=sharedDoc?elements(sharedDoc,"si").map(si=>elements(si,"t").map(t=>t.textContent||"").join("")):[];
  const sheets=elements(wb,"sheet"),colIndex=ref=>{const letters=(String(ref||"").match(/^[A-Z]+/i)||["A"])[0].toUpperCase();let value=0;for(const ch of letters)value=value*26+ch.charCodeAt(0)-64;return value-1;};
  const safeCell=value=>String(value??"").replace(/\t/g," ").replace(/\r?\n/g," ").slice(0,400),output=[];
  const definitions=sheets.length?sheets.map((sheet,index)=>({name:sheet.getAttribute("name")||("Sheet "+(index+1)),target:relMap.get(sheet.getAttribute("r:id"))||("worksheets/sheet"+(index+1)+".xml")})):[...files.keys()].filter(name=>/^xl\/worksheets\/sheet\d+\.xml$/.test(name)).map((target,index)=>({name:"Sheet "+(index+1),target}));
  let truncated=definitions.length>12;
  for(const def of definitions.slice(0,12)){
   let path=String(def.target||"").replace(/^\/+|^\.\//g,"");
   path=path.replace(/^\.\.\//g,"");
   if(!path.startsWith("xl/"))path="xl/"+path;
   const sheetText=files.get(path);if(!sheetText)continue;
   const doc=parseXml(sheetText),allRows=elements(doc,"row");
   if(allRows.length>500)truncated=true;
   const rowEls=allRows.slice(0,500),rows=[],formulas=[];let maxCols=0;
   for(const rowEl of rowEls){
    const cells=elements(rowEl,"c"),row=[];
    for(const cell of cells){
     const ref=cell.getAttribute("r")||"",col=colIndex(ref);
     if(col<0)continue;
     if(col>=50){truncated=true;continue;}
     const type=cell.getAttribute("t")||"",v=elements(cell,"v")[0]?.textContent||"",f=elements(cell,"f")[0]?.textContent||"";
     let value=v;if(type==="s")value=shared[Number(v)]??"";else if(type==="inlineStr")value=elements(cell,"t").map(t=>t.textContent||"").join("");else if(type==="b")value=v==="1"?"TRUE":"FALSE";else if(type==="e")value="#ERROR "+v;
     row[col]=value;if(f)formulas.push(ref+" = "+f+" (cached: "+(v||"not calculated")+")");
    }
    maxCols=Math.max(maxCols,row.length);rows.push(Array.from({length:Math.min(50,maxCols)},(_,i)=>row[i]??""));
   }
   const header="[Sheet: "+safeCell(def.name)+"] Rows: "+rows.length+" Columns: "+maxCols;
   const table=rows.map(row=>Array.from({length:maxCols},(_,i)=>safeCell(row[i]??"")).join("\t")).join("\n");
   const formulaText=formulas.length?"\n[Formulas: "+safeCell(def.name)+"]\n"+formulas.slice(0,120).join("\n"):"";
   output.push(header+"\n"+table+formulaText);
  }
  if(!output.length)throw Error("Tidak ada worksheet Excel yang dapat dibaca.");
  return {text:output.join("\n\n"),truncated,limits:{sheets:12,rowsPerSheet:500,columnsPerSheet:50}};
 }
 async function parseOffice(file,onProgress){
  onProgress?.({stage:"read",message:"Membaca struktur dokumen Office",value:12});
  const kind=extOf(file.name),array=await file.arrayBuffer();
  const allowed=name=>kind==="docx"?/^word\/(?:document|header\d+|footer\d+)\.xml$/.test(name):
   kind==="xlsx"?/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(name):
   kind==="pptx"?/^ppt\/slides\/slide\d+\.xml$/.test(name):
   name==="content.xml";
  const items=await zipEntries(array,allowed,onProgress);
  if(!items.length)throw Error("Isi dokumen tidak terbaca atau format Office tidak didukung.");
  onProgress?.({stage:"prepare",message:"Menyusun teks dokumen untuk AI",value:90});
  const extracted=kind==="xlsx"?parseXlsxItems(items):{text:items.map(item=>"["+item.name+"]\n"+xmlText(item.text)).join("\n\n"),truncated:false};
  const parsed=readableResult(file,extracted.text,{analysisTruncated:extracted.truncated});
  onProgress?.({stage:"ready",message:"File siap dianalisis AI",value:100});
  return parsed;
 }
 async function parse(file,options={}){
  const onProgress=typeof options?.onProgress==="function"?options.onProgress:()=>{};
  const report=event=>{try{onProgress(event)}catch{}};
  if(!file||!file.name)throw Error("Pilih berkas terlebih dahulu.");
  report({stage:"check",message:"Memeriksa format dan ukuran file",value:4});
  if(file.size>MAX_BYTES)throw Error("Berkas terlalu besar untuk analisis langsung. Batas unggah saat ini 6 MB (PDF 2 MB). Untuk dokumen besar, gunakan bagian yang lebih kecil.");
  const kind=extOf(file.name);
  if(["docx","xlsx","pptx","odt","ods","odp"].includes(kind))return parseOffice(file,report);
  if(kind==="pdf"){
   if(file.size>2*1024*1024)throw Error("PDF maksimal 2 MB untuk analisis Gemini langsung.");
   report({stage:"read",message:"Memeriksa struktur PDF",value:14});
   const signature=new Uint8Array(await file.slice(0,5).arrayBuffer());
   if(txt.decode(signature)!=="%PDF-")throw Error("Berkas yang dipilih bukan PDF yang valid.");
   const dataUrl=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onprogress=event=>{
     if(event.lengthComputable)report({stage:"read",message:"Membaca PDF ("+Math.round(event.loaded/event.total*100)+"%)",value:15+Math.round(event.loaded/event.total*68)});
    };
    reader.onload=()=>resolve(String(reader.result||""));
    reader.onerror=()=>reject(Error("Gagal membaca PDF."));
    reader.readAsDataURL(file);
   });
   report({stage:"prepare",message:"PDF siap dikirim untuk OCR dan analisis",value:92});
   const parsed={name:file.name,content:"[PDF akan dibaca dan diperiksa oleh Gemini]",mimeType:"application/pdf",base64:dataUrl.split(",")[1]};
   report({stage:"ready",message:"PDF siap dianalisis AI",value:100});
   return parsed;
  }
  if(["txt","md","csv","json","js","ts","py","java","html","css","xml","sql","log","yaml","yml"].includes(kind)){
   if(file.size>256000)throw Error("File teks/kode maksimal 250 KB untuk proses langsung.");
   report({stage:"read",message:"Membaca isi teks berkas",value:null});
   const content=await file.text();
   report({stage:"prepare",message:"Menyiapkan konteks dokumen untuk AI",value:90});
   const parsed=readableResult(file,content);
   report({stage:"ready",message:"File siap dianalisis AI",value:100});
   return parsed;
  }
  throw Error("Format belum didukung. Gunakan PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, atau file teks/kode. Untuk format WPS lama (.wps), ekspor ke DOCX dahulu.");
 }
 async function parseMany(files,options={}){
  const list=Array.from(files||[]);
  if(!list.length)throw Error("Pilih minimal satu dokumen.");
  if(list.length>5)throw Error("Maksimal 5 dokumen dalam satu pesan.");
  const totalBytes=list.reduce((sum,file)=>sum+Math.max(0,Number(file?.size)||0),0);
  if(totalBytes>12*1024*1024)throw Error("Total ukuran beberapa dokumen maksimal 12 MB.");
  if(list.length===1)return parse(list[0],options);
  if(list.some(file=>extOf(file?.name)==="pdf"))
   throw Error("PDF dilampirkan satu per permintaan. Kirim PDF secara terpisah; beberapa dokumen Office/teks bisa dianalisis bersama.");
  const parsed=[];
  const onProgress=typeof options?.onProgress==="function"?options.onProgress:()=>{};
  for(let index=0;index<list.length;index++){
   const file=list[index];
   const item=await parse(file,{onProgress:event=>{
    const value=typeof event?.value==="number"&&Number.isFinite(event.value)
     ?Math.round((index+event.value/100)/list.length*100):null;
    try{onProgress({...event,message:"Dokumen "+(index+1)+"/"+list.length+" · "+file.name+": "+String(event?.message||"Memproses"),value})}catch{}
   }});
   if(item.base64)throw Error("PDF dilampirkan satu per permintaan.");
   parsed.push(item);
  }
  const content=parsed.map(item=>"[FILE: "+item.name+"]\n"+item.content).join("\n\n").slice(0,MAX_TEXT);
  const full=parsed.map(item=>"[FILE: "+item.name+"]\n"+(item.analysisContent||item.content)).join("\n\n");
  const analysisContent=full.slice(0,MAX_LOCAL_TEXT);
  const result={name:parsed.length+" dokumen",content,analysisContent,analysisTruncated:parsed.some(item=>item.analysisTruncated===true)||full.length>MAX_LOCAL_TEXT,analysisChars:analysisContent.length,fullChars:full.length,mimeType:"text/plain",
   sourceFiles:parsed.map(item=>({name:item.name,mimeType:item.mimeType}))};
  try{onProgress({stage:"ready",message:parsed.length+" dokumen siap dianalisis AI",value:100})}catch{}
  return result;
 }
 const api=Object.freeze({parse,parseMany,xmlText});
 if(root)root.ARYANZZDocumentImport=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
