export const MODEL='onnx-community/Qwen2.5-0.5B-Instruct';
export const REVISION='22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
export const RUNTIME='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
export const MAX_INPUT=1800, MAX_REPLY=7000;
export function boundedHistory(rows){
 if(!Array.isArray(rows))return [];
 const kept=rows.slice(-8).filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string'&&x.content.trim()).map(x=>({role:x.role,content:x.content.slice(0,MAX_INPUT)}));
 while(kept.length&&kept[0].role!=='user')kept.shift();
 if(kept.length%2||kept.some((x,i)=>x.role!==(i%2?'assistant':'user')))return [];
 while(kept.reduce((sum,x)=>sum+x.content.length,0)>5200)kept.splice(0,2);
 return kept;
}
export function makeMessages(history,prompt){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.trim().length>MAX_INPUT)throw Error('Pesan tidak valid.');
 return [{role:'system',content:'Kamu Shiro versi lokal. Jawab ringkas dalam bahasa pengguna. Jangan mengaku dapat menelusuri web atau memakai alat eksternal.'},...boundedHistory(history),{role:'user',content:prompt.trim()}];
}
export function getReply(result){
 const value=result?.[0]?.generated_text;
 const content=typeof value==='string'?value:Array.isArray(value)&&value.at(-1)?.role==='assistant'?value.at(-1).content:'';
 return typeof content==='string'?content.trim().slice(0,MAX_REPLY):'';
}
export function progressText(x){
 if(x?.status!=='progress'||!Number.isFinite(x.loaded)||!Number.isFinite(x.total)||x.total<1||x.loaded<0||x.loaded>x.total)return null;
 const mib=n=>(n/1048576).toFixed(1);
 return 'Mengunduh satu berkas: '+mib(x.loaded)+' dari '+mib(x.total)+' MiB.';
}
