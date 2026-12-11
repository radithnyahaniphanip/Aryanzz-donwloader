(()=>{
"use strict";
const add=(tag,parent,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
function inline(target,s){
 const pat=/`([^`\n]{1,280})`|\*\*([^*\n]{1,600})\*\*|\*([^*\n]{1,400})\*|\[([^\]\n]{1,140})\]\((https:\/\/[^\s)]+)\)/g;
 let offset=0;
 for(const m of s.matchAll(pat)){
  target.append(document.createTextNode(s.slice(offset,m.index)));
  if(m[1]!==undefined)add("code",target,m[1]);
  else if(m[2]!==undefined)add("strong",target,m[2]);
  else if(m[3]!==undefined)add("em",target,m[3]);
  else{
   let url=null;try{url=new URL(m[5]);}catch{}
   if(url&&url.protocol==="https:"&&!url.username&&!url.password){const a=add("a",target,m[4]);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";a.title=url.hostname;}
   else target.append(document.createTextNode(m[0]));
  }
  offset=m.index+m[0].length;
 }
 target.append(document.createTextNode(s.slice(offset)));
}
function renderReply(target,content){
 const out=document.createDocumentFragment(),lines=String(content||"").replace(/\r\n?/g,"\n").split("\n");
 let i=0;
 const isBlock=s=>/^\s*(?:```|#{1,4}\s|[-*+]\s|\d{1,3}[.)]\s|>\s)/.test(s);
 while(i<lines.length){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const fence=line.match(/^\s*```\s*([a-z0-9+#._-]{0,25})\s*$/i);
  if(fence){
   i++;const code=[];
   while(i<lines.length&&!/^\s*```\s*$/.test(lines[i]))code.push(lines[i++]);
   if(i<lines.length)i++;
   const box=add("section",out);box.className="reply-code";
   const h=add("div",box);h.className="reply-code-header";add("span",h,fence[1]||"Kode");
   if(navigator.clipboard){const copy=add("button",h,"Salin kode");copy.type="button";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(code.join("\n"));copy.textContent="Disalin";}catch{copy.textContent="Belum tersalin";}});}
   if(/^(?:html|htm)$/i.test(fence[1])||(fence[1]===""&&/^\s*<(?:(?:!doctype|html|head|body|section|div)\b)/i.test(code[0]||""))){
    const preview=add("button",h,"Pratinjau HTML");preview.type="button";preview.classList.add("shiro-preview-action");preview.addEventListener("click",()=>window.ShiroPreview?.show(code.join("\n")));
   }
   add("code",add("pre",box),code.join("\n"));continue;
  }
  const heading=line.match(/^\s*(#{1,4})\s+(.+)$/);
  if(heading){inline(add(heading[1].length<=2?"h3":"h4",out),heading[2]);i++;continue;}
  const number=line.match(/^\s*(\d{1,3})[.)]\s+(.+)$/),bullet=line.match(/^\s*[-*+]\s+(.+)$/);
  if(number||bullet){
   const list=add(number?"ol":"ul",out);if(number&&Number(number[1])!==1)list.start=Number(number[1]);
   while(i<lines.length){
    const m=number?lines[i].match(/^\s*\d{1,3}[.)]\s+(.+)$/):lines[i].match(/^\s*[-*+]\s+(.+)$/);
    if(!m)break;inline(add("li",list),m[1]);i++;
   }
   continue;
  }
  if(/^\s*>\s/.test(line)){inline(add("blockquote",out),line.replace(/^\s*>\s/,""));i++;continue;}
  const p=add("p",out);inline(p,line.trim());i++;
  while(i<lines.length&&lines[i].trim()&&!isBlock(lines[i])){p.append(document.createTextNode("\n"));inline(p,lines[i++].trim());}
 }
 target.replaceChildren(out);
}
window.ShiroFormat={renderReply};
})();
