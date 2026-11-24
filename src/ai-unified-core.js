/* Orchestrate the existing authorized chat request, never authorize or debit.
 * The caller owns provider selection, quota, verification and persistence.
 * No model-supplied markup is interpreted as an executable tool command.
 */
export function describeVerifiedArtifact(prompt,{codeTask=false,partial=false}={}){
 if(partial)return null;
 const text=String(prompt||"").trim();
 const explicit=/^(?:(?:tolong|coba|please|aku mau|saya ingin)\s+){0,2}(?:buat(?:kan)?|buatin|bikin(?:in)?|susun|tulis(?:kan)?|hasilkan|create|make|edit|ubah|revisi)\b/i.test(text);
 if(!explicit)return null;
 const format=text.match(/\b(pdf|docx|word|xlsx|excel|pptx|powerpoint|csv|markdown|txt)\b/i)?.[1]?.toLowerCase();
 const alias={word:"docx",excel:"xlsx",powerpoint:"pptx",markdown:"md"};
 if(format)return {kind:"document",format:alias[format]||format,ready:false};
 if(codeTask)return {kind:"code",format:null,ready:false};
 if(/\b(?:canvas|kanvas|dokumen|artikel|laporan|proposal)\b/i.test(text))return {kind:"text",format:"md",ready:false};
 return null;
}
export async function runAryanzzUnifiedPipeline({prompt,codeTask=false,generate,complete,emit=()=>{},liveEligible=false}){
 emit({type:"status",stage:"perceive"});
 emit({type:"status",stage:"plan"});
 emit({type:"status",stage:"generate",streaming:!!liveEligible});
 const model=await generate();
 emit({type:"status",stage:"verify"});
 const response=await complete(model);
 // Only after the existing persistence and verification callbacks succeed.
 const data=await response.json();
 if(!data?.ok)throw Error("AI_UNIFIED_FINAL_INVALID");
 const artifact=describeVerifiedArtifact(prompt,{codeTask,partial:data.partial===true});
 if(artifact)emit({type:"artifact",data:artifact});
 emit({type:"status",stage:"finalize"});
 emit({type:"done",data});
 return data;
}
