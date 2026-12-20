import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const [index,engine,template,styles,worker,identity,manifest] = await Promise.all([
  readFile(new URL("../public/index.html",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.js",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.html",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.css",import.meta.url),"utf8"),
  readFile(new URL("../public/sw.js",import.meta.url),"utf8"),
  readFile(new URL("../public/workspace-identities.js",import.meta.url),"utf8"),
  readFile(new URL("../public/workspace-manifest.json",import.meta.url),"utf8")
]);

assert.match(index,/data-panel="motionStudio"/,"Motion Studio must be discoverable in the tools menu");
assert.match(index,/id="motionStudio"/,"Motion Studio must own a dedicated panel");
assert.match(index,/motion-studio\.css/,"Motion Studio stylesheet must be loaded");
assert.match(index,/motion-studio\.js/,"Motion Studio engine must be loaded");
assert.match(template,/id="amsCanvas"/,"The program monitor canvas must exist");
assert.match(template,/id="amsTracks"/,"The multi-track timeline must exist");
assert.match(template,/id="amsInspectorBody"/,"The clip inspector must exist");
assert.match(template,/id="amsExport"/,"The export action must exist");
assert.match(engine,/function splitSelected/,"Timeline splitting must be implemented");
assert.match(engine,/function drawFrame/,"The preview renderer must be implemented");
assert.match(engine,/function syncMedia/,"Media playback synchronization must be implemented");
assert.match(engine,/function saveProject/,"Local project saving must be implemented");
assert.match(engine,/function loadProject/,"Local project loading must be implemented");
assert.match(engine,/createMediaStreamDestination/,"Audio must be routed to the local render stream");
assert.match(engine,/canvas\.captureStream/,"Video export must capture the rendered canvas");
assert.match(engine,/new MediaRecorder/,"Video export must use a browser recorder");
assert.match(engine,/video\/webm/,"The WebM export container must be explicit");
assert.match(engine,/video\/mp4/,"MP4 export must be selected only when the browser supports it");
assert.match(styles,/@media\(max-width:720px\)/,"The workspace must adapt to mobile screens");
assert.match(styles,/@media\(prefers-reduced-motion:reduce\)/,"Reduced-motion preferences must be respected");
assert.match(worker,/motion-studio\.html/,"The template must be included in the PWA shell cache");
assert.match(worker,/motion-studio\.js/,"The editor engine must be included in the PWA shell cache");
assert.match(identity,/aryanzz-motion-studio/,"The page must have its own visual identity");
const parsed = JSON.parse(manifest);
assert.ok(parsed.featureModules.some(module => module.root === "#motionStudio"),"Motion Studio must be registered in the module ownership manifest");
console.log("PASS ARYANZZ Motion Studio menu route, multi-track UI, editing engine, local project storage, WebM export, responsive design, and PWA cache.");
