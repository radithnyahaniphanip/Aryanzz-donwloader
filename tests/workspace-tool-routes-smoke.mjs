import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const html=read("../public/index.html");
const routeJs=read("../public/workspace-tool-routes.js");
const routeCss=read("../public/workspace-tool-routes.css");
const toolbox=read("../public/toolbox-100.js");
const manifest=JSON.parse(read("../public/workspace-manifest.json"));
const sw=read("../public/sw.js");

assert.ok(html.includes('href="/workspace-tool-routes.css?v=__ARYANZZ_VERSION__"'));
assert.ok(html.includes('src="/workspace-tool-routes.js?v=__ARYANZZ_VERSION__"'));
assert.ok(routeJs.includes('#toolGrid .tool[data-panel]'),"top-level tool cards must receive dedicated routes");
assert.ok(routeJs.includes('ary-guide-hub-card[data-guide-open]'),"the interactive guide hub must also have its own route");
assert.ok(routeJs.includes('data-v1lt-open'),"Stage 1 tool cards must receive individual routes");
assert.ok(routeJs.includes('ARYANZZToolbox100?.catalog'),"each of the 100 local tools must receive a dedicated route");
assert.ok(routeJs.includes('toolboxRoutes.get(toolboxCard.dataset.toolId)'),"a direct 100-tool route must select its exact utility");
assert.ok(routeJs.includes('history.pushState')&&routeJs.includes('popstate'),"tool URLs must support browser history and deep-link restoration");
assert.ok(routeJs.includes('document.readyState==="interactive"' )&&routeJs.includes('DOMContentLoaded',routeJs.indexOf("function bootAfterParsing")),"deep links must wait for dynamically mounted panels before opening a route");
assert.ok(routeJs.includes('setMeta(item)')&&routeJs.includes('canonical.href'),"each tool page must set its own title and canonical URL");
assert.ok(routeCss.includes('.ary-tool-routebar')&&routeCss.includes('body.ary-tool-route'),"tool pages must use the focused route shell");
assert.ok(routeCss.includes('body.ary-tool-route[data-tool-route-kind="toolbox"] #toolbox100 .t100-library'),"individual 100-tool pages must hide the catalogue rail and focus the selected tool");
assert.ok(routeCss.includes('#toolGrid .tool small'),"tool discovery cards must avoid long descriptions");
assert.ok(toolbox.includes('select(id){const item=tools.find'),"toolbox must expose direct selection for deep links");
assert.ok(manifest.workspaces.tools.js.includes('/workspace-tool-routes.js'));
assert.ok(manifest.workspaces.tools.css.includes('/workspace-tool-routes.css'));
assert.ok(sw.includes('/workspace-tool-routes.js?v=__ARYANZZ_VERSION__'));
assert.ok(sw.includes('/workspace-tool-routes.css?v=__ARYANZZ_VERSION__'));

const toolCards=[...html.matchAll(/<button\b[^>]*class="tool"[^>]*data-panel="([^"]+)"[^>]*>/g)];
const stageCards=[...html.matchAll(/<button\b[^>]*data-v1lt-open="([^"]+)"[^>]*>/g)];
assert.ok(toolCards.length>=25,"the main menu must expose its existing tool panels");
assert.equal(new Set(stageCards.map(match=>match[1])).size,14,"all 14 Stage 1 subtools must have distinct identities");
assert.ok(routeJs.includes('window.ARYANZZToolRoutes'),"the route registry must be inspectable for release QA");

let requestedPath="";
const response=await worker.fetch(new Request("https://aryanzz.example/tools/qr-generator"),{
 ASSETS:{fetch:async request=>{
  requestedPath=new URL(request.url).pathname;
  return new Response("<!doctype html><html><head><title>ARYANZZ</title></head><body>tool shell</body></html>",{
   status:200,headers:{"content-type":"text/html; charset=utf-8"}
  });
 }}
});
assert.equal(response.status,200,"direct tool routes must return the app shell on refresh");
assert.equal(requestedPath,"/","deep tool URLs must be rewritten to the root HTML asset");
assert.match(response.headers.get("cache-control")||"",/no-store/,"tool HTML routes must not cache stale page shells");
assert.match(await response.text(),/tool shell/);

console.log("ARYANZZ dedicated tool routes, direct 100-tool selection, focused UI and deep-link Worker rewrite PASS");
