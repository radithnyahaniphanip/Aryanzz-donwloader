const fs=require("node:fs");
const s=p=>fs.readFileSync(p,"utf8");
const assets="const PAGE="+JSON.stringify(s("index.html"))+",CSS="+JSON.stringify(s("shiro.css"))+",JS="+JSON.stringify(s("shiro.js"))+",AVATAR="+JSON.stringify(s("avatar.js"))+",FORMAT="+JSON.stringify(s("reply-format.js"))+",ATTACHMENTS="+JSON.stringify(s("attachments.js"))+",PREVIEW="+JSON.stringify(s("code-preview.js"))+",ANIMATION="+JSON.stringify(s("animation-preset.js")+"\n"+s("animation.js"))+";\n";
fs.writeFileSync("worker.mjs",assets+s("checks.mjs").replace("export async function","async function")+"\n"+s("chat.mjs")+"\n"+s("tasks.mjs")+"\n"+s("oauth.mjs")+"\n"+s("github-oauth.mjs")+"\n"+s("mcp.mjs")+"\n"+s("animation-preset.js")+"\n"+s("animation-plan.mjs")+"\n"+s("runtime.mjs"));
