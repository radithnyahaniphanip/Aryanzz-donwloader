/* Stateless Streamable HTTP compatibility for MCP 2025-11-25 and 2025-03-26.
   Public read-only responses, no provider credentials, writes, network or execution. */
const MCP_VERSIONS=new Set(["2025-11-25","2025-03-26"]);
const MCP_PARAMS={type:"object",properties:{},additionalProperties:false};
const MCP_TOOLS=[
 {name:"shiro_capabilities",description:"List what the public Shiro preview can and cannot do. No account or repository information.",inputSchema:MCP_PARAMS,hints:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
 {name:"inspect_markup",description:"Count common structural elements in supplied short HTML. Never loads, validates security of, renders, or runs the code.",inputSchema:{type:"object",properties:{html:{type:"string",maxLength:8000}},required:["html"],additionalProperties:false},hints:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}
];
function mcpRPC(id,result){return json({jsonrpc:"2.0",id,result});}
function mcpError(id,code,message,status=200){return json({jsonrpc:"2.0",id:id??null,error:{code,message}},status);}
function mcpText(obj){return {content:[{type:"text",text:JSON.stringify(obj)}]};}
async function mcpHandler(req,env,url){
 const origin=req.headers.get("Origin");
 if(origin!==null&&origin!==url.origin)return mcpError(null,-32000,"Origin not allowed",403);
 if(url.search)return mcpError(null,-32600,"Unexpected query",400);
 if(req.method!=="POST")return json({error:"POST only"},405,{Allow:"POST"});
 const accept=req.headers.get("Accept")||"";
 if(!accept.includes("application/json")||!accept.includes("text/event-stream"))return mcpError(null,-32000,"Accept application/json and text/event-stream",406);
 const protocol=req.headers.get("MCP-Protocol-Version");
 if(protocol&&!MCP_VERSIONS.has(protocol))return mcpError(null,-32600,"MCP version not supported",400);
 if(env.SHIRO_CHECK_LIMITER&&!(await env.SHIRO_CHECK_LIMITER.limit({key:"mcp:"+(req.headers.get("CF-Connecting-IP")||"unknown")})).success)return mcpError(null,-32000,"Too many requests",429);
 const a=await shortJson(req,12000);
 if(!a||a.jsonrpc!=="2.0"||typeof a.method!=="string"||Array.isArray(a))return mcpError(null,-32600,"Invalid request",400);
 if(a.id===undefined&&a.method.startsWith("notifications/"))return new Response(null,{status:202,headers:shared});
 const id=a.id;
 if(!(typeof id==="string"&&id.length<=100)&&!(typeof id==="number"&&Number.isSafeInteger(id)))return mcpError(null,-32600,"Invalid request ID",400);
 switch(a.method){
  case "initialize":{
   const v=a.params?.protocolVersion;
   return mcpRPC(id,{protocolVersion:MCP_VERSIONS.has(v)?v:"2025-11-25",capabilities:{tools:{}},serverInfo:{name:"Shiro Aryanzz",version:"0.1.0"}});
  }
  case "ping":return mcpRPC(id,{});
  case "tools/list":return mcpRPC(id,{tools:MCP_TOOLS});
  case "tools/call":{
   const name=a.params?.name,args=a.params?.arguments??{};
   if(!args||typeof args!=="object"||Array.isArray(args))return mcpError(id,-32602,"Invalid arguments");
   if(name==="shiro_capabilities"&&Object.keys(args).length===0)
    return mcpRPC(id,mcpText({chat:chatReady(env),staticHtmlCssPreview:true,publicChecks:["github","cloudflare"],shell:false,robloxStudioConnected:false,termuxConnected:false,espDeviceConnected:false}));
   if(name==="inspect_markup"&&Object.keys(args).length===1&&typeof args.html==="string"&&args.html.length<=8000){
    const h=args.html;
    return mcpRPC(id,mcpText({headings:(h.match(/<h[1-6](?=\s|>)/gi)||[]).length,links:(h.match(/<a(?=\s|>)/gi)||[]).length,scripts:(h.match(/<script(?=\s|>)/gi)||[]).length,execution:false}));
   }
   if(!MCP_TOOLS.some(t=>t.name===name))return mcpError(id,-32602,"Unknown tool");
   return mcpError(id,-32602,"Invalid arguments");
  }
  default:return mcpError(id,-32601,"Method not found");
 }
}
