/* Owner-managed ARYANZZ AI menu metadata. Never execute code or arbitrary URLs
 * from database values; the actual tool dispatcher stays in the frontend allowlist.
 */
import {isGatewayOwner} from "./aryanzz-provider-router.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const STANDARD_IDS=new Set(["website","code","game","java","python","security","api","image","video-gen","voice-over","social","music-create","music","downloads","mp3-download","video","data","writing","translate","learn","ui","review"]);
const MODE_IDS=new Set(["chat","image","video","voice","music"]);
const ID_PATTERN=/^[a-z][a-z0-9-]{1,63}$/;
async function ensureTable(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_tool_config(id TEXT PRIMARY KEY,config_json TEXT NOT NULL,updated_at INTEGER NOT NULL,updated_by TEXT NOT NULL)").run();
}
function cleanText(value,max){
 if(typeof value!=="string"||value.length>max||/[\u0000-\u0008\u000B-\u001F\u007F]/.test(value))return null;
 return value.trim();
}
export function normalizeToolConfig(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const id=String(input.id||"");
 if(!ID_PATTERN.test(id)||!(STANDARD_IDS.has(id)||id.startsWith("custom-")||id.startsWith("site-")))return null;
 const result={id};
 for(const [key,max] of [["name",80],["description",220],["icon",12],["prompt",2500]]){
  if(Object.hasOwn(input,key)){
   const value=cleanText(input[key],max);
   if(value===null||(key==="name"&&!value))return null;
   result[key]=value;
  }
 }
 if(Object.hasOwn(input,"mode")){
  if(!MODE_IDS.has(input.mode))return null;
  result.mode=input.mode;
 }
 if(Object.hasOwn(input,"order")){
  if(!Number.isInteger(input.order)||input.order<0||input.order>9999)return null;
  result.order=input.order;
 }
 if(Object.hasOwn(input,"hidden")){
  if(typeof input.hidden!=="boolean")return null;
  result.hidden=input.hidden;
 }
 // URL destinations, HTML, scripts and arbitrary APIs are deliberately
 // excluded: changing a label must never grant an executable capability.
 if(["open","url","endpoint","javascript","script","code"].some(k=>Object.hasOwn(input,k)))return null;
 if(id.startsWith("custom-")&&(!result.name||!result.mode||!result.prompt))return null;
 if(id.startsWith("site-")&&(Object.hasOwn(result,"mode")||Object.hasOwn(result,"prompt")))return null;
 return result;
}
export async function listToolConfig(db){
 await ensureTable(db);
 const result=await db.prepare("SELECT config_json FROM ai_tool_config ORDER BY updated_at DESC LIMIT 120").all();
 return (result.results||[]).flatMap(x=>{try{return [JSON.parse(x.config_json)];}catch{return [];}});
}
export async function handleToolConfig(request,env,user){
 const db=env.AUTH_DB,url=new URL(request.url);
 if(request.method==="GET"){
  return json({ok:true,owner:isGatewayOwner(user),tools:await listToolConfig(db)});
 }
 if(!isGatewayOwner(user))return json({ok:false,code:"OWNER_ONLY",error:"Hanya Owner yang boleh mengatur menu bersama."},403);
 const origin=request.headers.get("origin");
 if(origin&&origin!==url.origin)return json({ok:false,error:"Origin ditolak."},403);
 if(!["POST","DELETE"].includes(request.method))return json({ok:false,error:"Metode tidak diizinkan."},405);
 let body;
 try{
  const limit=Number(request.headers.get("content-length")||0);
  if(limit>6000)return json({ok:false,error:"Ukuran pengaturan terlalu besar."},413);
  body=await request.json();
 }catch{return json({ok:false,error:"JSON tidak valid."},400);}
 const id=String(body?.id||"");
 if(!ID_PATTERN.test(id)||!(STANDARD_IDS.has(id)||id.startsWith("custom-")||id.startsWith("site-")))
  return json({ok:false,error:"ID alat tidak dikenal."},400);
 await ensureTable(db);
 if(request.method==="DELETE"){
  await db.prepare("DELETE FROM ai_tool_config WHERE id=?1").bind(id).run();
  return json({ok:true,id,reset:true});
 }
 const normalized=normalizeToolConfig(body);
 if(!normalized)return json({ok:false,error:"Pengaturan tidak valid. Mode hanya chat/image/video/voice/music; endpoint dan kode tidak dapat ditambahkan."},400);
 await db.prepare("INSERT INTO ai_tool_config(id,config_json,updated_at,updated_by) VALUES(?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET config_json=excluded.config_json,updated_at=excluded.updated_at,updated_by=excluded.updated_by")
  .bind(id,JSON.stringify(normalized),Date.now(),user.id).run();
 return json({ok:true,tool:normalized});
}
