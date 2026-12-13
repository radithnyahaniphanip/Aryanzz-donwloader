// Revision-safe repair proposal for generated projects, without executing code.
import { createHash } from "node:crypto";
import { auditProject } from "./website-preflight.mjs";
function sha(text){return createHash("sha256").update(text,"utf8").digest("hex")}
export function revision(files){
 auditProject(files);
 return sha(JSON.stringify(files.map(f=>[f.name,sha(f.text)]).sort((a,b)=>a[0].localeCompare(b[0],"en"))));
}
export function repairRequest(files,options={}){
 const report=auditProject(files,options);
 return {revision:revision(files),issues:report.issues,notes:report.notes,files:files.map(f=>({name:f.name,sha:sha(f.text)})),instruction:"Return only necessary changed files. Never delete unrelated files. Preserve functionality and use current revision. A repair is not a runtime test."};
}
export function applyRepair(files,proposal,options={}){
 const before=auditProject(files,options);
 if(!proposal||proposal.revision!==revision(files))throw Error("STALE_REVISION");
 if(!Array.isArray(proposal.changes)||proposal.changes.length<1||proposal.changes.length>12)throw Error("INVALID_CHANGE_COUNT");
 const map=new Map(files.map(f=>[f.name,{...f}]));
 const seen=new Set();
 for(const change of proposal.changes){
  if(!change||typeof change.name!=="string"||typeof change.text!=="string"||seen.has(change.name))throw Error("INVALID_CHANGE");
  seen.add(change.name);
  const existing=map.get(change.name);
  if(existing?change.baseSha!==sha(existing.text):change.baseSha!==null)throw Error("STALE_FILE");
  map.set(change.name,{name:change.name,text:change.text});
 }
 const next=[...map.values()];
 const after=auditProject(next,options);
 const signature=i=>JSON.stringify([i.file,i.code,i.detail]);
 const prior=new Set(before.issues.map(signature));
 const introduced=after.issues.filter(i=>!prior.has(signature(i)));
 if(introduced.length||after.issues.length>=before.issues.length)throw Object.assign(Error("REPAIR_NOT_IMPROVED"),{introduced,report:after});
 return {files:next,revision:revision(next),report:after,changed:[...seen],runtimeVerified:false};
}
