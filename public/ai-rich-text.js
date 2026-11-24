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
   }else if(typeof appendLinks==="function")appendLinks(node,formatInlineToken(token));
   else node.append(document.createTextNode(formatInlineToken(token)));
  }
 }
 function render(target,value,appendLinks){
  const source=String(value||"");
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
  const fragment=document.createDocumentFragment();
  let needSpace=false;
  // Combine hard-wrapped model output into readable paragraphs. Preserve
  // headings, calculations, bullets, ordered steps and explicit blank lines.
  const joined=[];let paragraph=[];
  const flush=()=>{if(paragraph.length){joined.push(paragraph.join(" "));paragraph=[];}};
  for(const sourceLine of raw.split(/\r?\n/)){
   const trimmed=sourceLine.trim();
   const standalone=!trimmed||/^(?:#{1,4}\\s|[-•]\\s|\\d{1,2}[.)]\\s|\\u0001MATH|---+|___+|\\*\\*\\*+|(?:Diketahui|Ditanya|Rumus|Langkah|Pembahasan|Penyelesaian|Jawaban akhir|Kesimpulan)\\s*:)/i.test(trimmed)||
    /^(?:[a-zA-Z0-9()^+\\- ×÷]+\\s*=|\\\\frac|\\\\sqrt)/.test(trimmed);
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
 window.ARYANZZRichText=Object.freeze({render,mathText,inlineMath,hideInternalTags,isElementaryEquation,formatInlineToken});
})();
