(()=>{
"use strict";
const dlg=document.getElementById("code-preview"),frame=document.getElementById("code-frame");
if(!dlg||!frame)return;
const allowed=new Set("article aside b blockquote br button caption code dd details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i label li main mark nav ol p pre s section small span strong sub summary sup table tbody td th thead tr u ul".split(" "));
const drop=new Set("script iframe frame object embed img audio video svg math template link base meta form input textarea select canvas slot portal noscript title head".split(" "));
const attrs=new Set(["class","id","lang","title","dir","role","style","colspan","rowspan","aria-label","aria-hidden","aria-expanded"]);
const add=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
function rewrite(raw){
 const t=document.createElement("template");
 t.innerHTML=raw.slice(0,30000);
 const box=add("div"),styles=[];
 for(const el of t.content.querySelectorAll("style")){
  if(styles.length<8)styles.push(el.textContent.slice(0,12000));
 }
 let seen=0;
 function walk(input,parent,deep){
  if(deep>24)return;
  for(const n of input.childNodes){
   if(++seen>1200)return;
   if(n.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(n.textContent));continue;}
   if(n.nodeType!==Node.ELEMENT_NODE)continue;
   const name=n.localName;
   if(drop.has(name)||name==="style")continue;
   if(!allowed.has(name)){walk(n,parent,deep+1);continue;}
   const e=add(name);
   for(const a of n.attributes){
    if(!attrs.has(a.name)||a.value.length>3000)continue;
    if((a.name==="colspan"||a.name==="rowspan")&&!/^[1-9][0-9]?$/.test(a.value))continue;
    e.setAttribute(a.name,a.value);
   }
   if(name==="button")e.type="button";
   parent.append(e);walk(n,e,deep+1);
  }
 }
 walk(t.content,box,0);
 const css=styles.join("\n").replace(/<\/style/gi,"\\3c /style");
 return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html{color-scheme:light}body{font:16px system-ui,sans-serif;margin:12px;background:#fff;color:#151823}*{box-sizing:border-box}</style><style>'+css+'</style></head><body>'+box.innerHTML+'</body></html>';
}
function show(code){
 if(window.ShiroSettings?.previewEnabled()===false)return;
 if(typeof code!=="string"||!code.trim()||code.length>30000)return;
 frame.setAttribute("sandbox","");
 frame.srcdoc=rewrite(code);
 if(!dlg.open)dlg.showModal();
}
dlg.addEventListener("close",()=>{frame.removeAttribute("srcdoc");});
window.ShiroPreview={show};
})();
