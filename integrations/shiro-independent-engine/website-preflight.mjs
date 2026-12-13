// Static preflight for generated websites. Does not execute generated code.
const MAX_FILES=40,MAX_TEXT=2_000_000;
const SOURCE=/\.(?:html?|css|mjs|cjs|js|jsx|ts|tsx|vue|svelte|svg|json|md|py|php|go|rs|sql|yaml|yml|toml|txt)$/i;
const CONFIG=/^(?:Dockerfile|Makefile|LICENSE|Procfile|\.gitignore)$/;
function pathOK(name){
 return typeof name==="string"&&name.length<=220&&name.split("/").every(p=>/^[a-zA-Z0-9_.@+-]+$/.test(p)&&p!=="."&&p!==".."&&!/^(?:\.env(?:\.|$)|\.git$|node_modules$|id_rsa$|id_ed25519$)/i.test(p))&&(SOURCE.test(name)||CONFIG.test(name.split("/").at(-1)));
}
function resolve(from,ref){
 if(typeof ref!=="string"||!ref||/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref))return null;
 const parts=ref.startsWith("/")?[]:from.split("/").slice(0,-1);
 for(const p of ref.split(/[?#]/)[0].split("/")){
  if(!p||p===".")continue;
  if(p===".."){if(!parts.length)return null;parts.pop();}else parts.push(p);
 }
 return parts.join("/");
}
function sourceRefs(name,text){
 const found=[];
 const push=(kind,ref)=>found.push({kind,ref});
 if(/\.html?$/i.test(name)){
  for(const tag of text.matchAll(/<(script|link|img|source|a)\b[^>]*>/gi)){
   const attr=/\b(?:src|href)\s*=\s*["']([^"']+)["']/i.exec(tag[0]);
   if(attr&&!(tag[1].toLowerCase()==="link"&&!/\brel\s*=\s*["'](?:stylesheet|icon|preload|modulepreload)["']/i.test(tag[0])))push(tag[1].toLowerCase()==="a"?"navigation":"asset",attr[1]);
  }
 }
 if(/\.css$/i.test(name))for(const m of text.matchAll(/(?:url\(\s*["']?([^"')\s]+)["']?\s*\)|@import\s+["']([^"']+)["'])/gi))push("asset",m[1]||m[2]);
 if(/\.(?:mjs|cjs|js|jsx|ts|tsx|vue|svelte)$/i.test(name)){
  for(const m of text.matchAll(/(?:\b(?:import|export)\s+(?:[^;\n]*?\sfrom\s*)?|\b(?:import|require)\s*\(\s*)["']([^"'\n]+)["']/g))push("module",m[1]);
 }
 return found;
}
const builtin=new Set(["fs","path","url","crypto","http","https","stream","util","events","buffer","os","assert","process","child_process","net","tls","zlib","worker_threads","test","module"]);
const packageName=ref=>ref.startsWith("@")?ref.split("/").slice(0,2).join("/"):ref.split("/")[0];
export function auditProject(files,{stack="",entry=""}={}){
 if(!Array.isArray(files)||files.length<1||files.length>MAX_FILES)throw Error("FILE_COUNT");
 const map=new Map(),folded=new Set();let size=0;
 for(const f of files){
  if(!f||!pathOK(f.name)||typeof f.text!=="string"||folded.has(f.name.toLowerCase()))throw Error("INVALID_PATH_OR_DUPLICATE");
  size+=f.text.length;if(size>MAX_TEXT)throw Error("PROJECT_TOO_LARGE");
  folded.add(f.name.toLowerCase());map.set(f.name,f.text);
 }
 const issues=[],notes=[],emit=(file,code,detail)=>issues.push({file,code,detail});
 let pkg=null;
 for(const [name,text] of map){
  if(/\.json$/i.test(name)){try{const parsed=JSON.parse(text);if(name==="package.json"){if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error("object");pkg=parsed;}}catch{emit(name,"INVALID_JSON","JSON tidak valid");}}
 }
 const deps=new Set(Object.keys({...pkg?.dependencies,...pkg?.devDependencies,...pkg?.peerDependencies}));
 const localExists=(base,kind)=>[base,base+"/index.html",...(kind==="module"?[".js",".mjs",".cjs",".jsx",".ts",".tsx",".vue",".svelte",".json"].flatMap(ext=>[base+ext,base+"/index"+ext]):[])].some(n=>map.has(n));
 const knownFramework=/\b(?:react|vue|svelte|angular|next(?:\.js)?|nuxt|astro|vite)\b/i.test(stack);
 if(knownFramework&&!pkg)emit("package.json","MISSING_MANIFEST","Framework membutuhkan package.json");
 for(const [name,text] of map){
  for(const {kind,ref} of sourceRefs(name,text)){
   if(/^(?:data:|blob:|#|mailto:|tel:)/i.test(ref))continue;
   if(/^(?:https?:|\/\/)/i.test(ref)){notes.push({file:name,code:"EXTERNAL_ASSET_UNVERIFIED",detail:ref.slice(0,200)});continue;}
   if(kind==="module"&&!/^(?:\.{1,2}\/|\/)/.test(ref)){
    if(ref.startsWith("node:")||builtin.has(ref))continue;
    if(ref.startsWith("@/")||ref.startsWith("#")){notes.push({file:name,code:"ALIAS_UNVERIFIED",detail:ref});continue;}
    if(!deps.has(packageName(ref)))emit(name,"UNDECLARED_DEPENDENCY",ref);
    continue;
   }
   const target=resolve(name,ref);
   if(kind==="navigation"&&ref.startsWith("/")&&!localExists(target||"",kind)){notes.push({file:name,code:"ROUTE_UNVERIFIED",detail:ref});continue;}
   if(!target||!localExists(target,kind))emit(name,kind==="module"?"MISSING_MODULE":"MISSING_ASSET",ref);
  }
  if(/\.(?:js|jsx|ts|tsx|vue|svelte|py|php|go|rs)$/i.test(name)&&/\b(?:TODO|FIXME)\b/.test(text))notes.push({file:name,code:"PLACEHOLDER_REVIEW",detail:"Periksa TODO/FIXME"});
 }
 const pages=[...map.keys()].filter(n=>/\.html?$/i.test(n));
 if(entry&&!map.has(entry))emit(entry,"MISSING_ENTRY","Entry tidak tersedia");
 if(pages.length){
  const css=[...map].filter(([n])=>/\.css$/i.test(n)).map(([,t])=>t).join("\n");
  const html=pages.map(n=>map.get(n)).join("\n");
  if(!/name\s*=\s*["']viewport["']/i.test(html))notes.push({code:"MOBILE_VIEWPORT_REVIEW",detail:"Periksa meta viewport"});
  if(/animation\s*:|@keyframes|transition\s*:/.test(css+html)&&!(/prefers-reduced-motion/.test(css+html)))notes.push({code:"MOTION_ACCESSIBILITY_REVIEW",detail:"Tambahkan prefers-reduced-motion"});
 }
 const selected=entry&&map.has(entry)?entry:pages.find(n=>n==="index.html")||pages[0]||null;
 const unique=new Map(issues.map(x=>[JSON.stringify(x),x]));
 return {fileCount:map.size,entry:selected,pages,issues:[...unique.values()],notes:notes.slice(0,80),runtimeVerified:false,staticPassed:unique.size===0};
}
// Compact, explicit AI design requirements. Not a preset layout or model call.
export function projectBrief(userPrompt){
 const prompt=String(userPrompt??"").trim();if(!prompt||prompt.length>10000)throw Error("INVALID_BRIEF");
 return {prompt,designRequirements:[
 "Infer audience, purpose and key workflow; derive an original visual language from content instead of repeating a fixed template.",
 "Select the requested stack; otherwise justify the smallest viable architecture, including routes, states, data contracts and component boundaries.",
 "Plan original SVG, CSS, Canvas or 3D assets only when useful. Declare actual dependencies; do not invent files or remote assets.",
 "Specify distinct hierarchy, typography, palette, spacing, responsive navigation, interaction and motion with reduced-motion support.",
 "Deliver complete files, entry point, install/build/test commands, and distinguish real integrations from mocked data.",
 "Use static preflight issues to repair only affected files. Do not label a project runtime-tested until a real isolated build/test succeeds."
 ],fileLimit:MAX_FILES};
}
