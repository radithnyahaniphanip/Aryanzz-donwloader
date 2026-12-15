import { createServer } from "node:http";
import { app } from "../../server/index.js";

const revision = String(process.env.ARYANZZ_QA_REVISION || "");
if (!/^[a-f0-9]{40}$/.test(revision) || String(process.env.PLATFORM_API_TOKEN || "").length < 32) {
  throw new Error("Staging requires an exact backend revision and a strong internal token.");
}
const methods = new Map([["/api/health","GET"],["/api/info","POST"],["/api/download","GET"]]);
createServer((req,res)=>{
  const route = (req.url || "").split("?")[0];
  res.setHeader("x-aryanzz-qa-revision",revision);
  res.setHeader("cache-control","no-store");
  if (methods.get(route) !== req.method) {
    res.writeHead(404,{"content-type":"application/json"}).end(JSON.stringify({ok:false,error:"QA backend endpoint unavailable"}));
    return;
  }
  app(req,res);
}).listen(Number(process.env.PORT || 3000),"0.0.0.0");
