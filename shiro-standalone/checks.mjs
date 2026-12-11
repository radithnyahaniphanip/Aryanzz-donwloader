const REPO="radithnyahaniphanip/Aryanzz-donwloader";
const GH="https://api.github.com/repos/"+REPO+"/actions/runs?branch=main&per_page=3";
const ACTIONS="https://github.com/"+REPO+"/actions?query=branch%3Amain";
const ATOM="https://github.com/"+REPO+"/commits/main.atom";
const CF="https://aryanzz-donwloader.aryanz.workers.dev/api/health";
const safeLabel=(str,cap=100)=>typeof str==="string"?str.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,cap):"";
export async function checkShiroTask(kind,fetcher=fetch){
 const git=kind==="github";if(!git&&kind!=="cloudflare")throw Error("Tugas tidak didukung.");
 const ctl=new AbortController();
 let tm;
 const deadline=new Promise((_,reject)=>{tm=setTimeout(()=>{ctl.abort();reject(Error("Sumber melewati batas waktu."));},8000);});
 async function read(target,accept,cap){
  const r=await fetcher(target,{method:"GET",redirect:"manual",signal:ctl.signal,headers:{Accept:accept,"User-Agent":"Shiro-Aryanzz-Progress",...(target===GH?{"X-GitHub-Api-Version":"2022-11-28"}:{})}});
  if(!r.ok){if(r.body)void r.body.cancel().catch(()=>{});const error=Error("Sumber mengembalikan HTTP "+r.status+".");error.status=r.status;throw error;}
  if(Number(r.headers.get("content-length"))>cap||!r.body){if(r.body)void r.body.cancel().catch(()=>{});throw Error("Respons sumber tidak valid.");}
  const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,raw="";
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>cap)throw Error("Respons terlalu besar.");raw+=decoder.decode(value,{stream:true});}}finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
  return {text:raw+decoder.decode(),status:r.status};
 }
 function parse(text){try{return JSON.parse(text);}catch{throw Error("Respons sumber tidak valid.");}}
 try{return await Promise.race([deadline,(async()=>{
  let d,httpStatus;
  if(git){
   try{d=parse((await read(GH,"application/vnd.github+json",200000)).text);}
   catch(error){
    if(![403,429].includes(error.status))throw error;
    try{
     const web=(await read(ACTIONS,"text/html",600000)).text;
     const embedded=web.match(/<script\b(?=[^>]*\bdata-target="react-app\.embeddedData")[^>]*>([\s\S]*?)<\/script>/i)?.[1];
     const list=embedded&&parse(embedded)?.payload?.allWorkflowRunsRoute?.workflowRuns;
     if(!Array.isArray(list))throw Error("Hasil GitHub tidak valid.");
     d={workflow_runs:list.filter(x=>x?.branch?.name==="refs/heads/main").slice(0,3).map(x=>({
      id:typeof x.id==="string"&&/^[0-9]{1,16}$/.test(x.id)?Number(x.id):null,head_branch:"main",name:x.name,
      status:safeLabel(x.state?.status).replace(/^WORKFLOW_RUN_STATUS_/,"").toLowerCase(),
      conclusion:safeLabel(x.state?.conclusion).replace(/^WORKFLOW_RUN_CONCLUSION_/,"").toLowerCase()
     }))};
    }catch{
     const {text}=await read(ATOM,"application/atom+xml",200000);
     const sha=text.match(/<id>tag:github\.com,2008:Grit::Commit\/([a-f0-9]{40})<\/id>/)?.[1];
     if(!sha)throw Error("Hasil GitHub tidak valid.");
     return {ok:true,summary:"GitHub dapat membaca commit "+sha.slice(0,8)+" pada branch main. Status workflow belum tersedia.",evidenceUrl:"https://github.com/"+REPO+"/commit/"+sha,observedAt:new Date().toISOString()};
    }
   }
  }else{
   const r=await read(CF,"application/json",12000);d=parse(r.text);httpStatus=r.status;
  }
  const observedAt=new Date().toISOString();
  if(!git){
   if(d?.ok!==true||d.service!=="ARYANZZ"||typeof d.buildId!=="string"||!/^[a-z0-9._-]{1,80}$/i.test(d.buildId))throw Error("Identitas build tidak valid.");
   return {ok:true,summary:"Website Aryanzz Downloader merespons HTTP "+httpStatus+". Build: "+d.buildId+(d.maintenance?.active===true?". Mode pemeliharaan aktif.":". Pemeriksaan ini hanya menguji endpoint kesehatan, bukan semua fitur."),evidenceUrl:CF,observedAt};
  }
  if(!Array.isArray(d?.workflow_runs))throw Error("Hasil GitHub tidak valid.");
  const runs=d.workflow_runs.slice(0,3);
  if(!runs.length)return {ok:true,summary:"GitHub merespons, tetapi tidak menemukan workflow di branch main.",evidenceUrl:"https://github.com/"+REPO+"/actions?query=branch%3Amain",observedAt};
  const status=new Map(Object.entries({success:"lulus",failure:"gagal",cancelled:"dibatalkan",skipped:"dilewati",timed_out:"melewati batas waktu",action_required:"perlu tindakan",neutral:"netral",in_progress:"sedang berjalan",queued:"mengantre",completed:"selesai (kesimpulan belum diketahui)"}));
  const descriptions=runs.map(run=>{
   if(!Number.isSafeInteger(run?.id)||run.id<1||run.head_branch!=="main")throw Error("Hasil GitHub tidak valid.");
   const state=status.get(safeLabel(run.conclusion||run.status,30))||"tidak diketahui";
   return (safeLabel(run.name)||"Workflow")+" ("+state+")";
  });
  const evidence=runs.find(run=>run.conclusion==="failure")||runs[0];
  return {ok:true,summary:"Workflow terbaru di main: "+descriptions.join("; ")+". Shiro tidak mengubah repo.",evidenceUrl:"https://github.com/"+REPO+"/actions/runs/"+evidence.id,observedAt};
 })()]);}finally{clearTimeout(tm);}
}
