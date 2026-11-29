/* Live opt-in provider probe: one short authenticated-service connectivity check per external provider.
 * This script is run by a restricted GitHub workflow, never inside a browser.
 * Never log provider secrets, upstream payloads, or prompts containing PII.
 */
import {callExternalChat,providerStatus} from "../src/aryanzz-provider-router.js";

const env={
 ARYANZZ_EXTERNAL_AI_ENABLED:"true",
 GROQ_API_KEY:process.env.GROQ_API_KEY||"",
 GEMINI_API_KEY:process.env.GEMINI_API_KEY||"",
 OPENROUTER_API_KEY:process.env.OPENROUTER_API_KEY||"",
 XAI_API_KEY:process.env.XAI_API_KEY||"",
 XAI_CHAT_MODEL:process.env.XAI_CHAT_MODEL||"grok-4.7"
};
const providers=["groq","gemini","openrouter",...(env.XAI_API_KEY?["xai"]:[])];
const status=providerStatus(env),results=[];
for(const provider of providers){
 if(!status[provider]){
  results.push({provider,status:"MISSING_SECRET"});
  console.error("FAIL "+provider+": GitHub Actions secret missing");
  continue;
 }
 try{
  const result=await callExternalChat(env,provider,[
   {role:"user",content:"Untuk pemeriksaan koneksi ARYANZZ, jawab satu kata: SIAP"}
  ],{
   system:"Tes konektivitas API yang aman. Jawab singkat tanpa informasi pribadi.",
   maxTokens:300,freeOnly:false
  });
  if(!result.text.trim())throw Object.assign(Error("Empty answer"),{category:"INFERENCE"});
  if(provider==="gemini"&&result.model!=="gemini-3.1-flash-lite")
   throw Object.assign(Error("Unexpected Gemini model selection"),{category:"MODEL"});
  results.push({provider,status:"OK",model:result.model});
  console.log("PASS "+provider+": real non-empty model response");
 }catch(error){
  const category=["AUTH","QUOTA","MODEL","CAPACITY","INFERENCE"].includes(error?.category)?error.category:"INFERENCE";
  results.push({provider,status:"FAILED",category});
  console.error("FAIL "+provider+": "+category+" (secret contents suppressed)");
 }
}
console.log("Provider outcome summary: "+JSON.stringify(results));
if(results.some(row=>row.status!=="OK"))process.exitCode=1;
