import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {Readable} from "node:stream";
import worker from "./worker.mjs";
const root=resolve(import.meta.dirname,"public");
const mime={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
const policy="default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https:; media-src 'self' blob:; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
const ASSETS={async fetch(request){
 const path=new URL(request.url).pathname, local=resolve(root,"."+ (path==="/"?"/index.html":path));
 if(!local.startsWith(root+sep)||!mime[extname(local)])return new Response("Not found",{status:404});
 try{return new Response(await readFile(local),{headers:{"content-type":mime[extname(local)],"content-security-policy":policy}});}
 catch{return new Response("Not found",{status:404});}
}};
export function start(port=8787){
 return createServer(async(req,res)=>{
  try{
   const out=await worker.fetch(new Request("http://127.0.0.1"+req.url,{headers:req.headers,method:req.method}),{ASSETS});
   res.writeHead(out.status,Object.fromEntries(out.headers));
   if(out.body)Readable.fromWeb(out.body).pipe(res);else res.end();
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
 }).listen(port,"127.0.0.1");
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename))start(process.env.PORT?Number(process.env.PORT):8787);
