/* ARYANZZ AI public site reader. No cookies, page scripts or private network targets. */
const MAX_BYTES=250000;
export function validatePublicUrl(raw){
 let u;
 try{u=new URL(String(raw||"").replace(/[),.;!?]+$/,""))}catch{return null;}
 if(!["https:","http:"].includes(u.protocol))return null;
 if(u.username||u.password||(u.port&&u.port!=="443"&&u.port!=="80"))return null;
 const host=u.hostname.toLowerCase().replace(/\.$/,"");
 if(host.length<4||host.includes("..")||!host.includes("."))return null;
 if(/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1|fc|fd)/.test(host))return null;
 if(/^\d+\.\d+\.\d+\.\d+$/.test(host)||host.startsWith("[")||/\.(local|internal|localhost|onion|test|invalid)$/.test(host))return null;
 u.hash="";return u;
}
function plainText(html){
 let text=String(html||"");
 const title=/<title[^>]*>([^<]{1,200})<\/title>/i.exec(text)?.[1]||"";
 const description=/<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']+)/i.exec(text)?.[1]||"";
 text=text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ")
 .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi," ").replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi," ")
 .replace(/<!--[\s\S]*?-->/g," ").replace(/<\/?(?:p|li|h[1-6]|div|section|article|header|footer|main|br|tr)\b[^>]*>/gi,"\n")
 .replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&")
 .replace(/&quot;/gi,'"').replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
 .replace(/[ \t]{2,}/g," ").replace(/\n\s*\n+/g,"\n").trim();
 return {title:title.trim(),description:description.trim(),text:text.slice(0,11000)};
}
async function limitedRead(response){
 const type=(response.headers.get("content-type")||"").toLowerCase();
 if(!type.includes("text/html")&&!type.includes("text/plain"))throw Error("SITE_UNSUPPORTED_CONTENT");
 const size=Number(response.headers.get("content-length")||0);
 if(size>MAX_BYTES)throw Error("SITE_TOO_LARGE");
 const reader=response.body?.getReader();
 if(!reader)return {body:(await response.text()).slice(0,MAX_BYTES),truncated:false};
 const chunks=[];let read=0;
 while(true){const {done,value}=await reader.read();if(done)break;read+=value.length;
  if(read>MAX_BYTES){await reader.cancel();break;}chunks.push(value);
 }
 const bytes=new Uint8Array(Math.min(read,MAX_BYTES));
 let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.length;}
 return {body:new TextDecoder("utf-8",{fatal:false}).decode(bytes),truncated:read>MAX_BYTES};
}
export async function readPublicWebsite(env,rawUrl){
 let url=validatePublicUrl(rawUrl);if(!url)throw Error("SITE_URL_INVALID");
 // Public YouTube videos expose basic oEmbed metadata without private account
 // cookies or a paid YouTube API key. This is NOT the transcript or video bytes.
 const host=url.hostname.toLowerCase();
 if(["youtube.com","www.youtube.com","m.youtube.com","youtu.be","www.youtu.be"].includes(host)){
  const videoId=(host.endsWith("youtu.be")?url.pathname.split("/")[1]:
   url.searchParams.get("v")||url.pathname.match(/^\\/(?:shorts|live|embed)\\/([A-Za-z0-9_-]{11})/)?.[1])||"";
  if(/^[A-Za-z0-9_-]{11}$/.test(videoId)){
   const canonical="https://www.youtube.com/watch?v="+videoId;
   const endpoint="https://www.youtube.com/oembed?format=json&url="+encodeURIComponent(canonical);
   const response=await fetch(endpoint,{headers:{accept:"application/json"},signal:AbortSignal.timeout(7000),cache:"no-store"});
   if(!response.ok||Number(response.headers.get("content-length")||0)>100000)throw Error("SITE_FETCH_FAILED");
   const data=await response.json().catch(()=>null);
   if(!data||typeof data.title!=="string")throw Error("SITE_NO_READABLE_TEXT");
   const title=data.title.slice(0,220),author=String(data.author_name||"").slice(0,150);
   return {url:canonical,title,description:"YouTube · "+author,
    text:"Metadata video YouTube publik. Judul: "+title+". Kanal: "+author+
     ". Video: "+canonical+". Transkrip, seluruh audio, dan isi video TIDAK diakses oleh oEmbed. Jangan mengarang isi atau durasi video.",
    truncated:false,kind:"youtube-metadata"};
  }
 }
 const own=validatePublicUrl(env.ARYANZZ_PUBLIC_ORIGIN||"");
 let response;
 for(let i=0;i<3;i++){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),7000);
  try{
   if(own&&url.origin===own.origin&&env.ASSETS?.fetch){
    response=await env.ASSETS.fetch(new Request(url.href,{method:"GET"}));
   }else{
    response=await fetch(url.href,{method:"GET",redirect:"manual",signal:controller.signal,
     headers:{accept:"text/html,text/plain;q=0.8","user-agent":"ARYANZZ-AI-Reader/1.0"}});
   }
  }finally{clearTimeout(timeout);}
  if(response.status>=300&&response.status<400){
   const location=response.headers.get("location");if(!location)throw Error("SITE_BAD_REDIRECT");
   url=validatePublicUrl(new URL(location,url).href);if(!url)throw Error("SITE_UNSAFE_REDIRECT");
   continue;
  }break;
 }
 if(!response||!response.ok)throw Error("SITE_FETCH_FAILED");
 const {body,truncated}=await limitedRead(response);
 const summary=plainText(body);if(!summary.text)throw Error("SITE_NO_READABLE_TEXT");
 return {url:url.href,title:summary.title||url.hostname,description:summary.description,
  text:summary.text.slice(0,8200),truncated};
}
export function firstWebsiteLink(text){
 for(const matched of String(text||"").match(/https?:\/\/[^\s<>"']+/gi)||[]){
  const url=validatePublicUrl(matched);if(url)return url.href;
 }return null;
}
