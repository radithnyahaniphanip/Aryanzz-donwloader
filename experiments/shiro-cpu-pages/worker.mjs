import { MODEL, REVISION, RUNTIME, makeMessages, getReply, progressText } from './contract.mjs';
let generate=null, pending=false, lastProgress=0;
const post=(id,kind,text='')=>self.postMessage({id,kind,text});
self.addEventListener('message',async ({data:d})=>{
 if(!d||typeof d.id!=='string'||d.id.length>40||!['load','chat'].includes(d.kind)||pending)return;
 pending=true;
 const id=d.id;try{
  if(d.kind==='load'){
   if(!generate){
    const {pipeline,env}=await import(RUNTIME);env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
    generate=await pipeline('text-generation',MODEL,{dtype:'q8',device:'wasm',revision:REVISION,progress_callback:x=>{const t=progressText(x),now=Date.now();if(t&&now-lastProgress>=350){lastProgress=now;post(id,'progress',t);}}});
   }
   post(id,'ready');return;
  }
  if(!generate)throw Error('Model belum diaktifkan.');
  const out=await generate(makeMessages(d.history,d.prompt),{max_new_tokens:128,do_sample:false,return_full_text:false});
  const text=getReply(out);if(!text)throw Error('Tidak ada jawaban teks dari model.');
  post(id,'reply',text);
 }catch(e){if(d.kind==='load')generate=null;post(id,'error',d.kind==='load'?'Model tidak berhasil dimuat. Periksa Wi-Fi, ruang penyimpanan, dan memori browser.':'Model gagal menjawab. Pesan tidak hilang; coba pertanyaan yang lebih pendek.');}
 finally{pending=false;}
});
