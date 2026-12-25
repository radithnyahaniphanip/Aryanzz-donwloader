/* Safe, structured ARYANZZ assistant text. Code fences are rendered separately
 * by ai-studio.js. Never interpolate model output as HTML. */
(()=>{
 "use strict";
 const superscript={0:"⁰",1:"¹",2:"²",3:"³",4:"⁴",5:"⁵",6:"⁶",7:"⁷",8:"⁸",9:"⁹","+":"⁺","-":"⁻",n:"ⁿ",x:"ˣ"};
 const subscript={0:"₀",1:"₁",2:"₂",3:"₃",4:"₄",5:"₅",6:"₆",7:"₇",8:"₈",9:"₉","+":"₊","-":"₋"};
 const symbols={times:"×",cdot:"·",div:"÷",pm:"±",mp:"∓",le:"≤",leq:"≤",ge:"≥",geq:"≥",neq:"≠",approx:"≈",infty:"∞",pi:"π",theta:"θ",alpha:"α",beta:"β",gamma:"γ",delta:"δ",sum:"∑",int:"∫",to:"→",rightarrow:"→",leftrightarrow:"↔",degree:"°",circ:"°",sin:"sin",cos:"cos",tan:"tan",log:"log",ln:"ln",left:"",right:""};
 function hideInternalTags(value){
  return String(value||"")
   .replace(/@cf\/[A-Za-z0-9_./-]+/g,"model AI")
   .replace(/@(deepseek|gpt-oss|qwen|gemma|llama|moondream)[\w.-]*/gi,"model AI");
 }
 // Parse balanced TeX groups without a remote CDN. Text stays escaped through
 // textContent; unfamiliar macros are kept rather than executed as markup.
 function mathGroup(source,index){
  if(source[index]!=="{")return null;
  let depth=0;
  for(let i=index;i<source.length;i++){
   if(source[i]==="{")depth++;
   if(source[i]==="}"&&--depth===0)return {value:source.slice(index+1,i),end:i+1};
  }
  return null;
 }
 function mathText(input,depth=0){
  let s=hideInternalTags(input);
  if(depth>5)return s;
  // Nested fractions (including fractions inside fractions) are normalized
  // in bounded passes, so \frac{\frac12}{3} never leaks as a raw tag.
  for(let n=0;n<15;n++){
   const tag=/\\(?:dfrac|tfrac|frac)\s*/g;
   let match;
   let updated=false;
   while((match=tag.exec(s))){
    const first=mathGroup(s,match.index+match[0].length);
    if(!first)continue;
    const secondStart=s.slice(first.end).match(/^\s*/)?.[0]?.length||0;
    const second=mathGroup(s,first.end+secondStart);
    if(!second)continue;
    const numerator=mathText(first.value,depth+1);
    const denominator=mathText(second.value,depth+1);
    const simple=x=>/^[+\-−]?\d+(?:[.,]\d+)?$/.test(x);
    const fraction=simple(numerator)&&simple(denominator)?
     numerator+"⁄"+denominator:"("+numerator+")⁄("+denominator+")";
    s=s.slice(0,match.index)+fraction+s.slice(second.end);
    updated=true;break;
   }
   if(!updated)break;
  }
  s=s.replace(/\\sqrt\s*\{([^{}]+)\}/g,(_,value)=>"√("+mathText(value,depth+1)+")");
  s=s.replace(/\\(?:text|textbf|mathrm|mathit|operatorname|boxed|underline|overline)\s*\{([^{}]+)\}/g,"$1");
  s=s.replace(/\\begin\s*\{cases\}([\s\S]*?)\\end\s*\{cases\}/g,(_,body)=>{
   const rows=body.trim().split(/\\\\(?:\s*\[[^\]]+\])?/).map(row=>row.trim()).filter(Boolean);
   return rows.map((row,index)=>(index===0?"⎧ ":index===rows.length-1?"⎩ ":"⎨ ")+row).join("\n");
  });
  s=s.replace(/\\(?:begin|end)\s*\{(?:aligned|align\*?|array|gathered|matrix|pmatrix|bmatrix)\}(?:\{[^{}]*\})?/g,"");
  s=s.replace(/\\\\(?:\s*\[[^\]]+\])?/g,"\n");
  s=s.replace(/\\left\s*|\\right\s*/g,"");
  s=s.replace(/\\\{/g,"{").replace(/\\\}/g,"}");
  s=s.replace(/\\([a-zA-Z]+)/g,(all,symbol)=>
   Object.prototype.hasOwnProperty.call(symbols,symbol)?symbols[symbol]:all);
  s=s.replace(/\^\{([0-9nx+-]{1,6})\}|\^([0-9nx+-]{1,6})/g,(all,a,b)=>{
   const value=a||b;return [...value].every(ch=>superscript[ch])?[...value].map(ch=>superscript[ch]).join(""):"^"+value;
  });
  s=s.replace(/_\{([0-9+-]{1,5})\}|_([0-9+-]{1,5})/g,(all,a,b)=>{
   const value=a||b;return [...value].every(ch=>subscript[ch])?[...value].map(ch=>subscript[ch]).join(""):"_"+value;
  });
  return s.replace(/\\[,;!]/g," ").replace(/&\s*/g," ").replace(/[ \t]+\n/g,"\n").trim();
 }
 function inlineMath(source){
  return String(source||"")
   .replace(/\\\(([\s\S]*?)\\\)/g,(_,x)=>mathText(x))
   .replace(/(?<!\$)\$([^$\n]{1,260})\$(?!\$)/g,(_,x)=>mathText(x));
 }
 function formatInlineToken(token){
  // The math normalizer trims strings, but natural Markdown needs the spaces
  // on either side of a bold or italic token.
  const parts=String(token||"").match(/^(\s*)([\s\S]*?)(\s*)$/);
  return parts?parts[1]+mathText(parts[2])+parts[3]:"";
 }
 function writeInline(node,line,appendLinks){
  const value=inlineMath(hideInternalTags(line));
  const ticks=String.fromCharCode(96);
  const pattern=new RegExp("(\\*\\*[^*\\n]+\\*\\*|\\*[^*\\n]+\\*|"+ticks+"[^"+ticks+"\\n]+"+ticks+")","g");
  for(const token of value.split(pattern)){
   if(!token)continue;
   if(token.startsWith("**")&&token.endsWith("**")){
    const strong=document.createElement("strong");strong.textContent=mathText(token.slice(2,-2));node.append(strong);
   }else if(token.startsWith(ticks)&&token.endsWith(ticks)){
    const code=document.createElement("code");code.textContent=token.slice(1,-1);node.append(code);
   }else if(token.startsWith("*")&&token.endsWith("*")){
    const emphasis=document.createElement("em");emphasis.textContent=mathText(token.slice(1,-1));node.append(emphasis);
   }else{
    const chunks=token.split(/(<br\s*\/?\s*>)/gi);
    for(const chunk of chunks){
     if(/^<br\s*\/?\s*>$/i.test(chunk))node.append(document.createElement("br"));
     else if(typeof appendLinks==="function")appendLinks(node,formatInlineToken(chunk));
     else node.append(document.createTextNode(formatInlineToken(chunk)));
    }
   }
  }
 }

 // Split at actual fenced-code lines. Unfinished code is explicitly marked,
 // not repaired by adding synthetic closing characters to the model answer.
 function splitReply(raw){
  const text=String(raw??""),parts=[];
  const fence=/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*([^\r\n]*)\r?$/gm;
  let start=0,open=null,m;
  while((m=fence.exec(text))){
   const end=m.index+m[0].length;
   if(!open){
    if(m.index>start)parts.push({kind:"prose",text:text.slice(start,m.index)});
    open={marker:m[1][0],length:m[1].length,language:m[2].trim(),start:end+(text[end]==="\n"?1:0)};
   }else if(m[1][0]===open.marker&&m[1].length>=open.length&&!m[2].trim()){
    parts.push({kind:"code",language:open.language,text:text.slice(open.start,m.index),complete:true});
    start=end;open=null;
   }
  }
  if(open)parts.push({kind:"code",language:open.language,text:text.slice(open.start),complete:false});
  else if(start<text.length)parts.push({kind:"prose",text:text.slice(start)});
  return parts;
 }
 // Download only complete, explicitly fenced source. Never execute it or
 // infer an APK from an arbitrary code language. A safe basename is optional.
 function downloadableCodePart(part,index=1){
  if(part?.kind!=="code"||part.complete!==true||typeof part.text!=="string"||!part.text.trim()||part.text.length>60000)return null;
  const lang=String(part.language||"").trim().split(/\s+/,1)[0].toLowerCase();
  const langs={html:"html",css:"css",js:"js",javascript:"js",ts:"ts",typescript:"ts",jsx:"jsx",tsx:"tsx",python:"py",py:"py",java:"java",kotlin:"kt",kt:"kt",swift:"swift",lua:"lua",luau:"luau",cs:"cs",csharp:"cs","c#":"cs",c:"c",cpp:"cpp","c++":"cpp",rust:"rs",rs:"rs",go:"go",golang:"go",gdscript:"gd",gd:"gd",dart:"dart",php:"php",sql:"sql",json:"json",yaml:"yaml",yml:"yml",xml:"xml",toml:"toml",glsl:"glsl",hlsl:"hlsl",vue:"vue",svelte:"svelte",bash:"sh",sh:"sh",powershell:"ps1",ps1:"ps1",gradle:"gradle"};
  if(!Object.hasOwn(langs,lang))return null;
  const ext=langs[lang],safeIndex=Math.max(1,Math.min(99,Number(index)||1));
  const candidate=String(part.language).trim().split(/\s+/)[1]||"";
  const name=/^[A-Za-z0-9_-]{1,48}\.[A-Za-z0-9]{1,12}$/.test(candidate)&&candidate.toLowerCase().endsWith("."+ext)?candidate:"shiro-source-"+safeIndex+"."+ext;
  return {name,ext,code:part.text,mime:"text/plain;charset=utf-8"};
 }
 function tidyMarkdownTypography(raw){
  // Only presentation of prose is normalized; never rewrite saved text,
  // math signs, indentation, code, inline literals, or incomplete fences.
  return String(raw??"").replace(/^[ \t]{0,3}(#{2,6})(?=[\p{L}])/gmu,"$1 ");
 }
 function render(target,value,appendLinks){
  const source=tidyMarkdownTypography(value);
  if(!source)return;
  const formulas=[];
  let raw=source.replace(/\$\$([\s\S]*?)\$\$/g,(_,expr)=>{
   const index=formulas.push(expr)-1;return "\n\n\u0001MATH"+index+"\u0001\n\n";
  });
  raw=raw.replace(/\\\[([\s\S]*?)\\\]/g,(_,expr)=>{
   const index=formulas.push(expr)-1;return "\n\n\u0001MATH"+index+"\u0001\n\n";
  });
  // Some AI providers emit an environment without $ delimiters. Capture the
  // full multiline expression before splitting it into individual chat lines,
  // otherwise \\begin{cases} and \\\\ leak into the visible conversation.
  raw=raw.replace(/\\begin\s*\{(cases|aligned|align\*?|gathered|matrix|pmatrix|bmatrix)\}[\s\S]{0,4000}?\\end\s*\{\1\}/g,expr=>{
   const index=formulas.push(expr)-1;return "\n\n\u0001MATH"+index+"\u0001\n\n";
  });
  // Only explicit pipe tables with a Markdown delimiter row. Use text
  // nodes and existing link handling rather than inserting generated HTML.
  const tables=[];
  const tableCells=line=>line.trim().replace(/^\|/,"").replace(/(?<!\\)\|$/,"").split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\\|/g,"|"));
  const tableLines=raw.split(/\r?\n/),prepared=[];
  for(let i=0;i<tableLines.length;i++){
   const header=tableLines[i].trim(),delimiter=(tableLines[i+1]||"").trim();
   if(header.startsWith("|")&&delimiter.startsWith("|")){
    const columns=tableCells(header),separator=tableCells(delimiter);
    if(columns.length>=2&&columns.length<=16&&separator.length===columns.length&&separator.every(c=>/^:?-{3,}:?$/.test(c))){
     const rows=[];
     while(i+2<tableLines.length&&tableLines[i+2].trim().startsWith("|")&&rows.length<200){
      const row=tableCells(tableLines[i+2]);
      // A streamed final row may not yet have every cell. Preserve the
      // visible cells without falling back to a raw pipe paragraph.
      if(row.length>columns.length){row.splice(columns.length-1,row.length-columns.length+1,row.slice(columns.length-1).join(" | "));}
      while(row.length<columns.length)row.push("");
      rows.push(row);tableLines.splice(i+2,1);
     }
     prepared.push("", "\u0001TABLE"+(tables.push({columns,rows})-1)+"\u0001","");i++;continue;
    }
   }
   prepared.push(tableLines[i]);
  }
  raw=prepared.join("\n");
  const fragment=document.createDocumentFragment();
  let needSpace=false;
  // Combine hard-wrapped model output into readable paragraphs. Preserve
  // headings, calculations, bullets, ordered steps and explicit blank lines.
  const joined=[];let paragraph=[];
  const flush=()=>{if(paragraph.length){joined.push(paragraph.join(" "));paragraph=[];}};
  for(const sourceLine of raw.split(/\r?\n/)){
   const trimmed=sourceLine.trim();
   const standalone=!trimmed||trimmed.startsWith("|")||/^(?:#{1,4}\s|[-•]\s|\d{1,2}[.)]\s|\u0001MATH|---+|___+|\*\*\*+|(?:Diketahui|Ditanya|Rumus|Langkah|Pembahasan|Penyelesaian|Jawaban akhir|Kesimpulan)\s*:)/i.test(trimmed)||
    /^(?:[a-zA-Z0-9()^+\- ×÷]+\s*=|\\frac|\\sqrt)/.test(trimmed);
   if(standalone){flush();joined.push(sourceLine);}
   else paragraph.push(trimmed);
  }
  flush();
  for(const sourceLine of joined){
   const line=sourceLine.trim();
   if(!line){needSpace=true;continue;}
   if(/^(?:---+|___+|\*\*\*+)$/.test(line)){
    const separator=document.createElement("hr");separator.className="ary-ai-rich-divider";
    fragment.append(separator);needSpace=false;continue;
   }
   const formula=line.match(/^\u0001MATH(\d+)\u0001$/);
   if(formula){
    const math=document.createElement("div");math.className="ary-ai-math-block";
    math.textContent=mathText(formulas[Number(formula[1])]||"");
    fragment.append(math);needSpace=false;continue;
   }
   const tableMatch=line.match(/^\u0001TABLE(\d+)\u0001$/);
   if(tableMatch){
    const data=tables[Number(tableMatch[1])];
    if(data){
     const wrap=document.createElement("div");wrap.className="ary-ai-rich-table-wrap";
     const table=document.createElement("table");table.className="ary-ai-rich-table";table.style.minWidth=Math.max(320,data.columns.length*155)+"px";wrap.tabIndex=0;wrap.setAttribute("aria-label","Tabel jawaban, geser untuk melihat kolom lainnya");
     const thead=document.createElement("thead"),tbody=document.createElement("tbody"),tr=document.createElement("tr");
     for(const column of data.columns){const cell=document.createElement("th");cell.setAttribute("scope","col");writeInline(cell,column,appendLinks);tr.append(cell);}
     thead.append(tr);
     for(const row of data.rows){const item=document.createElement("tr");for(const value of row){const cell=document.createElement("td");writeInline(cell,value,appendLinks);item.append(cell);}tbody.append(item);}
     table.append(thead,tbody);wrap.append(table);fragment.append(wrap);
    }
    needSpace=false;continue;
   }
   const markdownTitle=line.match(/^#{1,4}\s+(.+)$/);
   const strongTitle=line.match(/^(Diketahui|Ditanya|Rumus|Langkah(?: pengerjaan| penyelesaian)?|Pembahasan|Penyelesaian|Jawaban akhir|Kesimpulan)\s*:\s*(.*)$/i);
   const numbered=line.match(/^(\d{1,2})[.)]\s+(.+)$/);
   const bullet=line.match(/^[-•]\s+(.+)$/);
   const element=document.createElement(markdownTitle?"h4":strongTitle?"div":numbered||bullet?"div":"p");
   element.className=markdownTitle?"ary-ai-rich-heading":strongTitle?"ary-ai-rich-section":numbered?"ary-ai-rich-step":bullet?"ary-ai-rich-bullet":"ary-ai-rich-line";
   if(needSpace)element.classList.add("ary-ai-paragraph-gap");
   if(numbered){
    const number=document.createElement("span");number.className="ary-ai-step-number";
    number.textContent=numbered[1]+".";element.append(number);
    const body=document.createElement("span");writeInline(body,numbered[2],appendLinks);element.append(body);
   }else if(bullet){
    const mark=document.createElement("span");mark.className="ary-ai-bullet-mark";mark.textContent="•";element.append(mark);
    const body=document.createElement("span");writeInline(body,bullet[1],appendLinks);element.append(body);
   }else if(strongTitle){
    const title=document.createElement("strong");title.textContent=strongTitle[1]+(strongTitle[2]?": ":"");element.append(title);
    if(strongTitle[2])writeInline(element,strongTitle[2],appendLinks);
   }else writeInline(element,markdownTitle?markdownTitle[1]:line,appendLinks);
   fragment.append(element);needSpace=false;
  }
  target.append(fragment);
 }
 // Match only equations the server's verified solver accepts, so the
 // composer does not advertise a cheaper price for unsupported maths.
 function isElementaryEquation(question){
  const text=String(question||"").trim();
  if(!text||text.length>220||(text.match(/=/g)||[]).length!==1||
   /[<>^√²³]|\\(?:frac|sqrt|begin)/.test(text))return false;
  const match=text.match(/(^|[^\w])([+\-]?\s*\d{0,5}\s*[xX]\s*(?:[+\-]\s*\d{1,6})?\s*=\s*[+\-]?\s*\d{1,6})(?![\w])/);
  if(!match)return false;
  const linear=match[2].replace(/\s+/g,"").toLowerCase().match(/^([+\-]?\d*)x([+\-]\d+)?=([+\-]?\d+)$/);
  if(!linear)return false;
  const coefficient=linear[1]===""||linear[1]==="+"?1:linear[1]==="-"?-1:Number(linear[1]);
  const values=[coefficient,Number(linear[2]||0),Number(linear[3])];
  return coefficient!==0&&values.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000);
 }
function solveVerifiedArithmetic(question){
 let expression=String(question||"").trim();
 if(!expression||expression.length>180)return null;
 if(/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}$/.test(expression)||/^\+\d{7,}$/.test(expression))return null;
 expression=expression.replace(/^(?:(?:tolong|coba)\s+)?(?:hitung(?:kan)?|berapa(?:\s+hasil(?:nya)?)?|calculate|what is)\s*:?\s*/i,"")
  .replace(/\s*(?:=\s*\?|[?=])\s*$/,"").replace(/[×·]/g,"*").replace(/[÷]/g,"/").replace(/−/g,"-").replace(/\s+/g,"");
 if(!/^[\d.+*/()%-]+$/.test(expression)||!/[+*/%-]/.test(expression)||expression.length>120)return null;
 const tokens=expression.match(/\d+(?:\.\d+)?|[+*/()%\-]/g)||[];
 if(tokens.join("")!==expression||tokens.length>80)return null;
 let pos=0,depth=0;
 const abs=x=>x<0n?-x:x;
 const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b];}return a||1n;};
 const rational=(n,d=1n)=>{if(!d)throw Error("zero denominator");if(d<0n){n=-n;d=-d;}const g=gcd(n,d);n/=g;d/=g;if(abs(n).toString().length>80||d.toString().length>80)throw Error("bound");return [n,d];};
 const combine=(a,op,b)=>op==="+"?rational(a[0]*b[1]+b[0]*a[1],a[1]*b[1]):op==="-"?rational(a[0]*b[1]-b[0]*a[1],a[1]*b[1]):op==="*"?rational(a[0]*b[0],a[1]*b[1]):rational(a[0]*b[1],a[1]*b[0]);
 function primary(){
  if(++depth>24)throw Error("depth");
  try{
   const t=tokens[pos++];let v;
   if(t==="+"||t==="-"){v=primary();if(t==="-")v=rational(-v[0],v[1]);}
   else if(t==="("){v=sum();if(tokens[pos++]!==")")throw Error("paren");}
   else if(/^\d+(?:\.\d+)?$/.test(t||"")){const [whole,frac=""]=t.split(".");if(whole.length+frac.length>24)throw Error("digits");v=rational(BigInt(whole+frac),10n**BigInt(frac.length));}
   else throw Error("number");
   if(tokens[pos]==="%"){pos++;v=rational(v[0],v[1]*100n);}
   return v;
  }finally{depth--;}
 }
 function product(){let a=primary();while(tokens[pos]==="*"||tokens[pos]==="/"){const op=tokens[pos++];a=combine(a,op,primary());}return a;}
 function sum(){let a=product();while(tokens[pos]==="+"||tokens[pos]==="-"){const op=tokens[pos++];a=combine(a,op,product());}return a;}
 try{
  const [n,d]=sum();if(pos!==tokens.length)return null;
  const exact=d===1n?String(n):String(n)+"/"+String(d);
  let extra="";
  if(d!==1n){
   let rest=d;while(rest%2n===0n)rest/=2n;while(rest%5n===0n)rest/=5n;
   if(rest===1n){const sign=n<0n?"-":"",mag=abs(n);let rem=mag%d,decimal="";while(rem&&decimal.length<80){rem*=10n;decimal+=String(rem/d);rem%=d;}if(!rem)extra=" = "+sign+String(mag/d)+(decimal?"."+decimal:"");}
  }
  return "Hasil: "+expression+" = "+exact+extra+"\n\nDihitung dengan urutan operasi matematika dan aritmetika pecahan eksak (bukan tebakan model).";
 }catch{return null;}
}

 window.ARYANZZRichText=Object.freeze({render,mathText,inlineMath,hideInternalTags,isElementaryEquation,solveVerifiedArithmetic,formatInlineToken,splitReply,downloadableCodePart,tidyMarkdownTypography});
})();
