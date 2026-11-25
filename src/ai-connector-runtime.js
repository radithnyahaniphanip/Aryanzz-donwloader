/* ARYANZZ connector runtime. */
const JSON_HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});
export function isConnectorIntent(text){
 return /\b(?:gmail|email|drive|calendar|sheets|github)\b/i.test(String(text||""));
}
