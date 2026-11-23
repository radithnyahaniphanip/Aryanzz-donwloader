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
 function mathText(input){
  let s=hideInternalTags(input);
  s=s.replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g,(_,a,b)=>"("+a+")⁄("+b+")");
  s=s.replace(/\(([-\d.]+)\)⁄\(([-\d.]+)\)/g,"$1⁄$2");
  s=s.replace(/\\sqrt\s*\{([^{}]+)\}/g,(_,x)=>"√("+x+")");
  s=s.replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]+)\}/g,"$1");
  s=s.replace(/\\([a-zA-Z]+)/g,(all,symbol)=>Object.prototype.hasOwnProperty.call(symbols,symbol)?symbols[symbol]:all);
  s=s.replace(/\^\{([0-9nx+-]{1,6})\}|\^([0-9nx+-]{1,6})/g,(all,a,b)=>{
   const value=a||b;return [...value].every(ch=>superscript[ch])?[...value].map(ch=>superscript[ch]).join(""):"^"+value;
  });
  s=s.replace(/_\{([0-9+-]{1,5})\}|_([0-9+-]{1,5})/g,(all,a,b)=>{
   const value=a||b;return [...value].every(ch=>subscript[ch])?[...value].map(ch=>subscript[ch]).join(""):"_"+value;
  });
  s=s.replace(/\\(?:boxed|underline|overline)\s*\{([^{}]+)\}/g,"$1");
  s=s.replace(/\\(?:begin|end)\{(?:aligned|align|array|gathered)\}/g,"");
  return s.replace(/\\[,;!]/g," ").replace(/\\left|\\right/g,"");
 }
 function inlineMath(source){
  return String(source||"")
   .replace(/\\\(([\s\S]*?)\\\)/g,(_,x)=>mathText(x))
   .replace(/(?<!\$)\$([^$\n]{1,260})\$(?!\$)/g,(_,x)=>mathText(x));
 }
 function writeInline(node,line,appendLinks){
  const value=inlineMath(hideInternalTags(line));
  const ticks=String.fromCharCode(96);
  const pattern=new RegExp("(\\*\\*[^*\\n]+\\*\\*|"+ticks+"[^"+ticks+"\\n]+"+ticks+")","g");
  for(const token of value.split(pattern)){
   if(!token)continue;
   if(token.startsWith("**")&&token.endsWith("**")){
    const strong=document.createElement("strong");strong.textContent=mathText(token.slice(2,-2));node.append(strong);
   }else if(token.startsWith(ticks)&&token.endsWith(ticks)){
    const code=document.createElement("code");code.textContent=token.slice(1,-1);node.append(code);
   }else if(typeof appendLinks==="function")appendLinks(node,mathText(token));
   else node.append(document.createTextNode(mathText(token)));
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
  const fragment=document.createDocumentFragment();
  let needSpace=false;
  for(const sourceLine of raw.split(/\r?\n/)){
   const line=sourceLine.trim();
   if(!line){needSpace=true;continue;}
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
 window.ARYANZZRichText=Object.freeze({render,mathText,inlineMath,hideInternalTags,isElementaryEquation});
})();
