import {readFileSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const pkg=JSON.parse(readFileSync("package.json","utf8"));
const script=String(pkg.scripts?.["test:release"]||"");
const commands=script.split("&&").map(value=>value.trim()).filter(Boolean);
if(!commands.length)throw Error("package.json has no test:release command list");
const sanitize=value=>String(value||"")
 .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi,"Bearer [REDACTED]")
 .replace(/\b((?:API[_-]?KEY|TOKEN|PASSWORD|SECRET)(?:[_-][A-Z0-9]+)?)\s*[:=]\s*[^\s,;]+/gi,"$1=[REDACTED]")
 .replace(/\b(?:sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,})\b/g,"[REDACTED]");
const results=[];
for(let index=0;index<commands.length;index++){
 const command=commands[index],started=Date.now();
 const result=spawnSync("bash",["-lc",command],{encoding:"utf8",maxBuffer:8*1024*1024});
 const stdout=sanitize(result.stdout||""),stderr=sanitize(result.stderr||"");
 const ok=result.status===0;
 results.push({
  index:index+1,command,ok,status:result.status,signal:result.signal||null,
  durationMs:Date.now()-started,
  stdoutTail:stdout.slice(-1200),stderrTail:stderr.slice(-1200),
  spawnError:result.error?sanitize(result.error.message):null
 });
 process.stdout.write((ok?"PASS ":"FAIL ")+index+"/"+commands.length+" "+command+"\n");
}
const report={generatedAt:new Date().toISOString(),total:results.length,
 passed:results.filter(item=>item.ok).length,failed:results.filter(item=>!item.ok).length,results};
writeFileSync("release-suite-report.json",JSON.stringify(report,null,2));
const failed=results.filter(item=>!item.ok);
if(failed.length){
 process.stderr.write("FAILED RELEASE TESTS:\n"+failed.map(item=>item.index+". "+item.command).join("\n")+"\n");
 process.exitCode=1;
}else process.stdout.write("PASS all "+results.length+" release regression commands\n");
