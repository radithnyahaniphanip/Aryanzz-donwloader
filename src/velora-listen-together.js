// Invite-only playback coordination. No audio, URLs, accounts, private metadata or user identifiers.
const ROOM=/^[a-f0-9]{32}$/;
const HOST=/^[a-f0-9]{64}$/;
const TRACK=/^[A-Za-z0-9]{3,24}$/;
const TTL=2*60*60*1000;
const createLimits=new Map();
const answer=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const token=()=>crypto.randomUUID().replaceAll("-","");
async function digest(value){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");}
export function playbackSnapshot(value) {
  if(!value||typeof value.trackId!=="string"||!TRACK.test(value.trackId)||!Number.isSafeInteger(value.positionMs)||value.positionMs<0||value.positionMs>86400000||
    typeof value.playing!=="boolean"||typeof value.speed!=="number"||!Number.isFinite(value.speed)||value.speed<0.5||value.speed>2)return null;
  return {trackId:value.trackId,positionMs:value.positionMs,playing:value.playing,speed:value.speed};
}
async function body(request){
  if(!request.body)return null;
  const reader=request.body.getReader();
  let chunks=[],size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return null;}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const parsed=JSON.parse(new TextDecoder().decode(bytes));return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:null;
  }catch{return null;}finally{reader.releaseLock();}
}
function createAllowed(request){
  const ip=(request.headers.get("cf-connecting-ip")||"global").slice(0,80),now=Date.now();
  for(const [key,times] of createLimits)if(!times.some(t=>now-t<3600000))createLimits.delete(key);
  if(createLimits.size>=1000&&!createLimits.has(ip))return false;
  const times=(createLimits.get(ip)||[]).filter(t=>now-t<3600000);
  if(times.length>=6)return false;
  createLimits.set(ip,[...times,now]);return true;
}
export async function handleVeloraListenTogether(request,env){
  if(env.VELORA_LISTEN_TOGETHER_ENABLED!=="true"||!env.VELORA_LISTEN_ROOMS)return answer({ok:false,error:"Listen Together not configured"},503);
  if(request.method!=="POST")return answer({ok:false,error:"Method not allowed"},405);
  const data=await body(request);if(!data)return answer({ok:false,error:"Invalid request"},400);
  if(data.action==="create"){
    const state=playbackSnapshot(data.state);if(!state)return answer({ok:false,error:"Invalid playback"},400);
    if(!createAllowed(request))return answer({ok:false,error:"Too many rooms"},429);
    const room=token(),host=token()+token(),id=env.VELORA_LISTEN_ROOMS.idFromName(room);
    const result=await env.VELORA_LISTEN_ROOMS.get(id).fetch("https://room.internal/",{method:"POST",body:JSON.stringify({action:"initialize",hostHash:await digest(host),state})});
    if(!result.ok)return answer({ok:false,error:"Could not create room"},502);
    return answer({ok:true,room,host,expiresInMs:TTL});
  }
  if(typeof data.room!=="string"||!ROOM.test(data.room)||!["read","update","close"].includes(data.action))return answer({ok:false,error:"Invalid room"},400);
  const forwarded={action:data.action};
  if(data.action!=="read"){
    if(typeof data.host!=="string"||!HOST.test(data.host))return answer({ok:false,error:"Host authorization required"},403);
    forwarded.hostHash=await digest(data.host);
    if(data.action==="update"){forwarded.state=playbackSnapshot(data.state);if(!forwarded.state)return answer({ok:false,error:"Invalid playback"},400);}
  }
  return env.VELORA_LISTEN_ROOMS.get(env.VELORA_LISTEN_ROOMS.idFromName(data.room)).fetch("https://room.internal/",{method:"POST",body:JSON.stringify(forwarded)});
}
export class VeloraListenRoom {
  constructor(ctx){this.ctx=ctx;this.windowStart=0;this.readCount=0;}
  async fetch(request){
    const data=await request.json(),now=Date.now();
    if(now-this.windowStart>=10000){this.windowStart=now;this.readCount=0;}
    if(++this.readCount>100)return answer({ok:false,error:"Room rate limit"},429);
    // Serialize read/modify/write so simultaneous host actions cannot overwrite a closed room.
    return this.ctx.blockConcurrencyWhile(async()=>{
      let room=await this.ctx.storage.get("room");
      if(data.action==="initialize"){
        if(room||!HOST.test(data.hostHash||"")||!playbackSnapshot(data.state))return answer({ok:false,error:"Invalid room"},409);
        room={hostHash:data.hostHash,expiresAt:now+TTL,updatedAt:now,seq:1,state:playbackSnapshot(data.state)};
        await this.ctx.storage.put("room",room);await this.ctx.storage.setAlarm(room.expiresAt);
        return answer({ok:true});
      }
      if(!room||room.expiresAt<=now)return answer({ok:false,error:"Room expired"},404);
      if(data.action==="read"){
        return answer({ok:true,state:room.state,ageMs:Math.max(0,now-room.updatedAt),seq:room.seq});
      }
      if(room.hostHash!==data.hostHash)return answer({ok:false,error:"Host authorization required"},403);
      if(data.action==="close"){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();return answer({ok:true});}
      if(data.action==="update"){
        const state=playbackSnapshot(data.state);if(!state)return answer({ok:false,error:"Invalid playback"},400);
        if(now-room.updatedAt<800)return answer({ok:false,error:"Update too frequent"},429);
        room={...room,state,updatedAt:now,seq:room.seq+1};
        await this.ctx.storage.put("room",room);return answer({ok:true,seq:room.seq});
      }
      return answer({ok:false,error:"Invalid action"},400);
    });
  }
  async alarm(){await this.ctx.storage.deleteAll();}
}
