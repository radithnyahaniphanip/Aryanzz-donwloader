// Server-owned portable workflow for explicit public GitHub targets.
// No private-repository tokens, model-generated URLs, or external write actions.
// Persisting public results still requires explicit capture opt-in on enqueue.
import {createAgentToolRegistry} from "./ai-agent-core.js";
import {parsePublicGitHubTarget,readPublicGitHubRepository} from "./ai-github-reader.js";
import {runShiroJobSweep} from "./shiro-persistent-runner.js";

const TOOL="github.inspect_public_repository";
function error(code){return Object.assign(Error(code),{code});}
export function createPublicRepositoryWorkflow({reader=readPublicGitHubRepository}={}){
 const registry=createAgentToolRegistry([{
  id:TOOL,risk:"read",timeoutMs:25000,description:"Read a bounded public GitHub repository or text file",
  execute:async(input,{signal}={})=>{
   if(signal?.aborted)throw error("AGENT_CANCELLED");
   const target=parsePublicGitHubTarget(input?.url);
   if(!target)throw error("GITHUB_URL_INVALID");
   const result=await reader({},target.url);
   if(signal?.aborted)throw error("AGENT_CANCELLED");
   if(result?.kind!=="github-repository"||result.url!==target.url)throw error("GITHUB_RESULT_INVALID");
   return result;
  }
 }]);
 function plan(urls){
  if(!Array.isArray(urls)||!urls.length||urls.length>4)throw error("GITHUB_TARGET_COUNT");
  const targets=urls.map(parsePublicGitHubTarget);
  if(targets.some(t=>!t))throw error("GITHUB_URL_INVALID");
  if(new Set(targets.map(t=>t.url)).size!==targets.length)throw error("GITHUB_TARGET_DUPLICATE");
  return {id:"public-repository-report",goal:"Inspect selected public GitHub targets",steps:targets.map((target,i)=>({id:"inspect-"+(i+1),tool:TOOL,input:{url:target.url}}))};
 }
 function projectResult(tool,result){
  if(tool!==TOOL||!parsePublicGitHubTarget(result?.url))throw error("GITHUB_RESULT_INVALID");
  // Bound the output before storing. Only metadata and a small public excerpt.
  const limit=(x,n)=>String(x??"").slice(0,n);
  return {kind:"public-repository-evidence",source:result.url,title:limit(result.title,180),
   description:limit(result.description,400),branch:limit(result.defaultBranch,120),
   stars:Number.isSafeInteger(result.stars)&&result.stars>=0?result.stars:null,
   updatedAt:limit(result.updatedAt,50),excerpt:limit(result.text,2500),
   excerptTruncated:String(result.text??"").length>2500,
   note:"Bounded public excerpt, not a full repository audit or an executed code test."};
 }
 return {
  enqueue(store,owner,key,urls,{captureResults=false}={}){
   return store.enqueue(owner,key,plan(urls),registry,{captureResults});
  },
  sweep(store,owner,options={}){
   return runShiroJobSweep(store,owner,registry,{...options,projectResult});
  },
  // Authentication and owner selection belong to the trusted server caller.
  report(store,owner,id){
   const job=store.get(owner,id);
   if(!job)return null;
   return {job,evidence:store.results(owner,id).map(row=>({stepIndex:row.stepIndex,...row.value}))};
  }
 };
}
