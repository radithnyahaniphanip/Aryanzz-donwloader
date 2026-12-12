import {handleVeloraListenTogether,VeloraListenRoom} from "./velora-listen-together.js";
export {VeloraListenRoom};
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==="/health"&&request.method==="GET"){
      const ready=env.VELORA_LISTEN_TOGETHER_ENABLED==="true"&&Boolean(env.VELORA_LISTEN_ROOMS);
      return Response.json({ok:ready,service:"velora-listen-preview"},{status:ready?200:503,headers:{"cache-control":"no-store"}});
    }
    if(path==="/api/velora/listen-together")return handleVeloraListenTogether(request,env);
    return Response.json({ok:false,error:"Not found"},{status:404,headers:{"cache-control":"no-store"}});
  }
};
