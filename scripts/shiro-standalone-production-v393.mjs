/**
 * Apply only to the exact actively deployed standalone Worker v345 source.
 * No API calls, secrets or automatic deployment. This function recreates
 * the targeted v393 candidate using the reviewed helpers.
 */
import {projectBuildIntent,craftNormalize,shiroDomainIntent,shiroUsageLimit} from "./shiro-standalone-routing-v392.mjs";
import {inspectProject} from "./shiro-standalone-project-audit.mjs";
function selectSpecialistModel(env,{coding=false,hasImage=false,effort='auto',domain='general'}={}){
 const base=env.SHIRO_MODEL_NAME||'';
 if(hasImage)return {model:'@cf/qwen/qwen3.8-27b',role:'vision'};
 if(env.SHIRO_SPECIALIST_MODELS_ENABLED!=='true')return {model:base,role:'default'};
 if(coding||['coding','cloud'].includes(domain))return {model:'@cf/qwen/qwen2.5-coder-32b-instruct',role:'coding'};
 if(effort==='high'||effort==='medium'||['research','law','finance','data','business','science','health','public_policy','hr','product','security','ai_agents','education'].includes(domain))return {model:'@cf/openai/gpt-oss-120b',role:'reasoning'};
 return {model:'@cf/openai/gpt-oss-20b',role:'super'};
}
function patchProduction(src,intent,norm,domain,limit,audit,select){
 function once(a,b){if(src.split(a).length!==2)throw Error("missing or ambiguous anchor: "+a.slice(0,100));src=src.replace(a,()=>b);}
 function replaceFunction(name,body){const needle="\nfunction "+name+"(",i=src.indexOf(needle),end=src.indexOf("\n}",i+needle.length);if(i<0||end<0||src.indexOf(needle,i+needle.length)>=0)throw Error("server anchor "+name);src=src.slice(0,i+1)+body+src.slice(end+2);}
 replaceFunction("projectBuildIntent",intent);
 replaceFunction("selectSpecialistModel",domain+"\n"+select);
 once("  const chosen=selectSpecialistModel(env,{coding:pref.profile==='coding'||(pref.profile!=='super'&&pref.profile!=='analyst'&&coding),hasImage:turn.hasImage,effort:pref.profile==='analyst'?'high':pref.profile==='super'?'low':budget.effort});","  const chosen=selectSpecialistModel(env,{coding:pref.profile==='coding'||(pref.profile!=='super'&&pref.profile!=='analyst'&&coding),hasImage:turn.hasImage,effort:pref.profile==='analyst'||pref.profile==='dot'?'high':pref.profile==='super'?'low':budget.effort,domain:pref.profile==='auto'?shiroDomainIntent(taskText):'general'});");
 once('function shiroUsageLimit(env){const n=Number(env.SHIRO_DAILY_TOKEN_LIMIT);return Number.isSafeInteger(n)&&n>=1000&&n<=30000000?n:50000;}',limit);
 once('if(env.SHIRO_PREMIUM_ENABLED!=="true"||!/^supabase_[a-f0-9-]{36}$/.test(owner||""))return base;','if(standard===0||env.SHIRO_PREMIUM_ENABLED!=="true"||!/^supabase_[a-f0-9-]{36}$/.test(owner||""))return base;');
 once('const now=Date.now(),access=await shiroAccessPolicy(env,owner),limit=access.limit,initial=Date.parse(shiroUsageDay()+"T00:00:00+07:00");','const now=Date.now(),access=await shiroAccessPolicy(env,owner),limit=access.limit,initial=Date.parse(shiroUsageDay()+"T00:00:00+07:00");\n if(limit===0)return {owner,started:initial,lockedUntil:0,used:0,reserved:0,limit,now,access};');
 once('async function shiroReserveUsageForOwner(env,base,params,freeChat=false){\n const db=env.SHIRO_TASK_DB;','async function shiroReserveUsageForOwner(env,base,params,freeChat=false){\n if(shiroUsageLimit(env)===0)throw Error("usage_limit");\n const db=env.SHIRO_TASK_DB;');
 once('release:"shiro-345",promptGuard:','release:"shiro-393",naturalTaskRouting:true,projectAssetAudit:true,promptGuard:');
 once('creditPolicy:{limit:100000,cooldownHours:5,sharedProviders:true}','creditPolicy:{limit:shiroUsageLimit(env),cooldownHours:5,sharedProviders:true}');
 const replacement=' let file=served.get(path);\n if(file&&path==="/shiro.js"){const apply=(value,name,param,replacement)=>{const needle="function "+name+"("+param+"){",a=value.indexOf(needle),b=value.indexOf("\\n}",a+needle.length);if(a<0||b<0||value.indexOf(needle,a+needle.length)>=0)return value;return value.slice(0,a)+replacement+value.slice(b+2);};file=[apply(apply(apply(file[0],"projectBuildIntent","text",'+JSON.stringify(intent)+'),"craftNormalize","text",'+JSON.stringify(norm)+'),"inspectProject","files",'+JSON.stringify(audit)+'),file[1]];}\n if(file&&path==="/"){file=[file[0].replace(/\\/shiro\\.js\\?v=[^"\\x27\\s>]+/, "/shiro.js?v=natural-route-393"),file[1]];}';
 once(' const file=served.get(path);',replacement);return src;
}
export function patchActiveV345(source){
 if(!source.includes('release:"shiro-345"')||source.includes('account-otp-348'))throw Error("Not the expected stable standalone base source");
 return patchProduction(source,projectBuildIntent.toString(),craftNormalize.toString(),shiroDomainIntent.toString(),shiroUsageLimit.toString(),inspectProject.toString(),selectSpecialistModel.toString());
}
export {selectSpecialistModel};
if(typeof process!=='undefined'&&process.argv.includes('--self-test')){
 const env={SHIRO_SPECIALIST_MODELS_ENABLED:'true',SHIRO_MODEL_NAME:'base'};
 const cases=[
 [{domain:'coding'},'coding'],[{domain:'cloud'},'coding'],[{domain:'health'},'reasoning'],
 [{domain:'hr'},'reasoning'],[{domain:'translation'},'super'],[{domain:'general',effort:'high'},'reasoning'],
 [{domain:'coding',hasImage:true},'vision'],[{domain:'general'},'super']
 ];
 const failures=cases.filter(([p,w])=>selectSpecialistModel(env,p).role!==w);
 if(failures.length)throw Error(JSON.stringify(failures));
 console.log("PASS "+cases.length+" specialist role fixtures; provider calls not made.");
}
