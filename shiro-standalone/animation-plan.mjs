// Compatibility for older tabs; uses the same preset rules as the browser.
async function serveAnimation(request,env,url){
 if(request.method!=="POST")return json({ok:false,summary:"Metode tidak didukung."},405,{Allow:"POST"});
 if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site"||url.search)return json({ok:false,summary:"Buka Shiro untuk membuat animasi."},403);
 const input=await shortJson(request,5000),message=typeof input?.message==="string"?input.message.trim():"";
 if(!message||message.length>900)return json({ok:false,summary:"Tulis deskripsi animasi hingga 900 karakter."},400);
 if(privateRequest(message,env.SHIRO_MODEL_NAME))return json({ok:false,summary:privateReply},422);
 const result=parseShiroPreset(message);
 return json(result,result.ok?200:422);
}
