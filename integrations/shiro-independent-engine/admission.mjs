// Bounded FIFO admission control. Single gateway process only.
export function createAdmission({concurrency=1,maxQueue=20,waitMs=30000}={}){
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>128||!Number.isInteger(maxQueue)||maxQueue<0||maxQueue>1000||!Number.isFinite(waitMs)||waitMs<1||waitMs>300000)throw new RangeError("Invalid admission configuration");
 let active=0;const pending=[];
 const failure=(code)=>Object.assign(new Error(code),{code});
 function drain(){
  while(active<concurrency&&pending.length){
   const item=pending.shift();
   item.cleanup();
   if(item.signal?.aborted){item.reject(failure("ABORTED"));continue;}
   active++;let released=false;
   item.resolve(()=>{if(released)return;released=true;active--;drain();});
  }
 }
 function acquire(signal){
  if(signal?.aborted)return Promise.reject(failure("ABORTED"));
  if(active>=concurrency&&pending.length>=maxQueue)return Promise.reject(failure("QUEUE_FULL"));
  return new Promise((resolve,reject)=>{
   let timer;
   const remove=code=>{const i=pending.indexOf(item);if(i<0)return;pending.splice(i,1);item.cleanup();reject(failure(code));};
   const abort=()=>remove("ABORTED");
   const item={resolve,reject,signal,cleanup(){clearTimeout(timer);signal?.removeEventListener("abort",abort);}};
   pending.push(item);
   timer=setTimeout(()=>remove("QUEUE_TIMEOUT"),waitMs);
   signal?.addEventListener("abort",abort,{once:true});
   drain();
  });
 }
 return {acquire,stats:()=>({active,queued:pending.length,concurrency,maxQueue})};
}
