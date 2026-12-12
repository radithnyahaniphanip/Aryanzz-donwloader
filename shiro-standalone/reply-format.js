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
const extFor=Object.freeze({
 html:"html",htm:"html",css:"css",scss:"scss",sass:"sass",less:"less",js:"js",javascript:"js",mjs:"mjs",cjs:"cjs",jsx:"jsx",ts:"ts",typescript:"ts",tsx:"tsx",
 py:"py",python:"py",python3:"py",py3:"py",java:"java",cs:"cs","c#":"cs",csharp:"cs",cpp:"cpp","c++":"cpp",cc:"cpp",cxx:"cxx",h:"h",hpp:"hpp",c:"c",
 kt:"kt",kotlin:"kt",swift:"swift",go:"go",golang:"go",rs:"rs",rust:"rs",lua:"lua",luau:"luau",gdscript:"gd",gd:"gd",shader:"shader",hlsl:"hlsl",glsl:"glsl",dart:"dart",
 bash:"sh",sh:"sh",shell:"sh",powershell:"ps1",ps1:"ps1",php:"php",rb:"rb",ruby:"rb",ino:"ino",arduino:"ino",
 gradle:"gradle",csproj:"csproj",uproject:"uproject",uplugin:"uplugin",asmdef:"asmdef",json:"json",yaml:"yaml",yml:"yml",xml:"xml",toml:"toml",sql:"sql",csv:"csv",svg:"svg",md:"md",markdown:"md",text:"txt",txt:"txt"
});
const allowedExt=new Set(Object.values(extFor));
const genericFileLang=new Set(["","text","txt","plaintext"]);
const classes={java:/\bpublic\s+(?:(?:final|abstract)\s+)?(?:class|interface|enum|record)\s+([A-Za-z_$][A-Za-z0-9_$]*)/,cs:/\b(?:class|struct)\s+([A-Za-z_][A-Za-z0-9_]*)/};
function sourceName(input){
 const name=input?.split("/").at(-1);
 const match=name?.match(/^([A-Za-z0-9_$][A-Za-z0-9_$.-]{0,78})\.([A-Za-z0-9]{1,9})$/);
 return match&&allowedExt.has(match[2].toLowerCase())&&!/^(?:con|nul|prn|aux|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)?name:"";
}
function makeSource(lang,code,suggestion=""){
 lang=lang.toLowerCase();
 const marker=lang==="luau"&&/^-- Simpan sebagai ([A-Za-z0-9_-]+\.luau)\./.exec(code)?.[1];
 const requested=sourceName(suggestion||marker||"");
 const want=requested.split(".").at(-1)?.toLowerCase();
 const actual=Object.hasOwn(extFor,lang)?extFor[lang]:"";
 const family=[["js","mjs","cjs","jsx"],["ts","tsx"],["cpp","cxx","h","hpp","ino"],["c","h"],["json","uproject","uplugin","asmdef"],["xml","csproj"],["yaml","yml"]];
 const accepts=!!requested&&(genericFileLang.has(lang)||want===actual||family.some(group=>group.includes(want)&&group.includes(actual)));
 const ext=accepts?want:(actual||"txt");
 const typeName=Object.hasOwn(classes,ext)?classes[ext].exec(code)?.[1]:"";
 const name=accepts?requested:(sourceName((typeName||"shiro-kode")+"."+ext)||"shiro-kode.txt");
 return {name,text:code+"\n"};
}
function fileHeading(line){
 return /^\s*(?:#{1,4}\s+)?(?:\*{2})?(?:berkas|file)\s*:\s*[\x60 ]*([A-Za-z0-9_$./-]{2,180})[\x60 *]*$/i.exec(line||"")?.[1]||"";
}
function singleSource(request,answer){
 const m=/^\s*\x60{3}([a-z0-9+#._-]{0,25})[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}\s*$/i.exec(answer);
 if(!m||/^\s*\x60{3}/m.test(m[2]))return null;
 const options=String(request||"").match(/\b[A-Za-z0-9_$][A-Za-z0-9_$.-]{0,78}\.[A-Za-z0-9]{1,9}\b/g)||[];
 return makeSource(m[1],m[2],options.find(s=>sourceName(s))||"");
}
function saveSource(file){
 const url=URL.createObjectURL(new Blob([file.text],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function continuationPath(path){
 return typeof path==="string"&&path.length<=130&&path.split("/").every(x=>/^[A-Za-z0-9_$-][A-Za-z0-9_$.-]*$/.test(x))&&sourceName(path)?path:"";
}
function codeProgress(content,truncated=false){
 const lines=String(content).replace(/\r\n?/g,"\n").split("\n"), done=new Set();
 let open=false,current="",incomplete="",hasCode=false;
 for(let i=0;i<lines.length;i++){
  if(!open){
   if(!/^\s*\x60{3}\s*[a-z0-9+#._-]{0,25}\s*$/i.test(lines[i]))continue;
   open=hasCode=true;
   current=continuationPath(fileHeading(lines.slice(Math.max(0,i-4),i).reverse().find(x=>x.trim())));
  }else if(/^\s*\x60{3}\s*$/.test(lines[i])){
   if(current){
    if(truncated&&!lines.slice(i+1).some(x=>x.trim()))incomplete=current;
    else done.add(current);
   }
   current="";open=false;
  }
 }
 if(open)incomplete=current;
 if(incomplete)done.delete(incomplete);
 return {hasCode,open,incomplete,done:[...done].slice(0,8)};
}
function continuationDraft(request,answer){
 const result=codeProgress(answer,true);
 if(!result.hasCode)return "";
 const original=String(request||"").trim();
 const previous=original.startsWith("Lanjut kode proyek yang terpotong.")?original.split("\n\nPermintaan awal: ",2):[];
 const scope=(previous[1]??original).slice(0,800);
 const fromPrevious=previous[0]?.match(/Jangan ulangi file lengkap ini: ([^\n]+?)\. Pertahankan bahasa/)?.[1]?.split(", ")||[];
 const completed=[...new Set([...fromPrevious,...result.done].map(continuationPath).filter(p=>p&&p!==result.incomplete))].slice(-8);
 const keep=completed.length?" Jangan ulangi file lengkap ini: "+completed.join(", ").slice(0,340)+".":"";

 const next=result.incomplete?" Tulis ulang "+result.incomplete+" sebagai satu file utuh.":" Mulai dari file pertama yang belum selesai dan tulis secara utuh.";
 return ("Lanjut kode proyek yang terpotong."+next+keep+" Pertahankan bahasa dan struktur proyek.\n\nPermintaan awal: "+scope).slice(0,1500);
}
function renderReply(target,content,{truncated=false}={}){
 const out=document.createDocumentFragment(),lines=String(content||"").replace(/\r\n?/g,"\n").split("\n");
 let i=0;
 const isBlock=s=>/^\s*(?:```|#{1,4}\s|[-*+]\s|\d{1,3}[.)]\s|>\s)/.test(s);
 while(i<lines.length){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const fence=line.match(/^\s*```\s*([a-z0-9+#._-]{0,25})\s*$/i);
  if(fence){
   const hint=lines.slice(Math.max(0,i-4),i).reverse().find(s=>s.trim())||"";
   const suggested=fileHeading(hint);
   i++;const code=[];
   while(i<lines.length&&!/^\s*```\s*$/.test(lines[i]))code.push(lines[i++]);
   const closed=i<lines.length;if(closed)i++;
   const box=add("section",out);box.className="reply-code";
   const h=add("div",box);h.className="reply-code-header";add("span",h,fence[1]||"Kode");
   if(navigator.clipboard){const copy=add("button",h,"Salin kode");copy.type="button";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(code.join("\n"));copy.textContent="Disalin";}catch{copy.textContent="Belum tersalin";}});}
   const complete=closed&&(!truncated||lines.slice(i).some(s=>s.trim()));
   if(complete){
    const file=makeSource(fence[1],code.join("\n"),suggested);
    const save=add("button",h,"Unduh "+file.name);save.type="button";save.addEventListener("click",()=>saveSource(file));
   }else add("span",h,"Kode belum lengkap");
   if(complete&&(/^(?:html|htm)$/i.test(fence[1])||(fence[1]===""&&/^\s*<(?:(?:!doctype|html|head|body|section|div)\b)/i.test(code[0]||"")))){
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
window.ShiroFormat={renderReply,singleSource,saveSource,codeProgress,continuationDraft};
})();
