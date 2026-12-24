function shiroWorkerParams398(model,params){
 const out={...params};
 if(['@cf/openai/gpt-oss-20b','@cf/openai/gpt-oss-120b','@cf/qwen/qwen2.5-coder-32b-instruct','@cf/meta/llama-3.3-70b-instruct-fp8-fast'].includes(model))delete out.reasoning_effort;
 if(model==='@cf/qwen/qwen3.8-27b'&&out.reasoning_effort==='high')out.reasoning_effort='xhigh';
 return out;
}
function patchActiveV355(s){
 const exact=(a,b)=>{if(s.split(a).length!==2)throw Error('398 anchor '+a.slice(0,140));s=s.replace(a,()=>b);};
 exact("const shiroActualRoute=new WeakMap();","const shiroActualRoute=new WeakMap();\n"+shiroWorkerParams398.toString());
 exact('try{return check(await shiroTrackedAI(env,request,chosen.model,budget),"workers-ai");}', 'const workerBudget=shiroWorkerParams398(chosen.model,budget);\n try{return check(await shiroTrackedAI(env,request,chosen.model,workerBudget),"workers-ai");}');
 exact('Object.hasOwn(budget,"reasoning_effort")','Object.hasOwn(workerBudget,"reasoning_effort")');
 exact('profiles:{automatic:true,super:true,analyst:true}','profiles:{automatic:true,super:true,analyst:true,coding:true,dot:true}');
 exact('release:"shiro-397",naturalTaskRouting:true','release:"shiro-398",naturalTaskRouting:true,profileParameterCompatibility:true');
 exact('/shiro.js?v=research-context-397','/shiro.js?v=profile-route-398');
 return s;
}

export {patchActiveV355,shiroWorkerParams398};
