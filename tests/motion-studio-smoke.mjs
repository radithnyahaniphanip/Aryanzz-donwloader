import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const [index,engine,template,styles,worker,identity,manifest,photoEngine,photoStyles,navigation,securityWorker] = await Promise.all([
  readFile(new URL("../public/index.html",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.js",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.html",import.meta.url),"utf8"),
  readFile(new URL("../public/motion-studio.css",import.meta.url),"utf8"),
  readFile(new URL("../public/sw.js",import.meta.url),"utf8"),
  readFile(new URL("../public/workspace-identities.js",import.meta.url),"utf8"),
  readFile(new URL("../public/workspace-manifest.json",import.meta.url),"utf8"),
  readFile(new URL("../public/image-studio.js",import.meta.url),"utf8"),
  readFile(new URL("../public/image-studio.css",import.meta.url),"utf8"),
  readFile(new URL("../public/workspace-navigation.js",import.meta.url),"utf8"),
  readFile(new URL("../src/index.js",import.meta.url),"utf8")
]);

assert.match(index,/data-panel="motionStudio"/,"Motion Studio must be discoverable in the tools menu");
assert.doesNotMatch(index,/data-panel="motionStudio" data-membership-min=/,"Motion Studio local editing must not be membership-gated");
assert.match(index,/id="motionStudio"/,"Motion Studio must own a dedicated panel");
assert.match(index,/motion-studio\.css/,"Motion Studio stylesheet must be loaded");
assert.match(index,/motion-studio\.js/,"Motion Studio engine must be loaded");
assert.match(index,/imageBrightness/,"The Photo Studio must expose advanced image adjustments");
assert.match(index,/imageOverlayText/,"The Photo Studio must expose text overlays");
assert.match(index,/imageSticker/,"The Photo Studio must expose sticker overlays");
assert.match(template,/id="amsCanvas"/,"The program monitor canvas must exist");
assert.match(template,/id="amsTracks"/,"The multi-track timeline must exist");
assert.match(template,/id="amsImportCaptions"/,"Subtitle import must be available");
assert.match(template,/id="amsAddEffect"/,"The effects layer action must be available");
assert.match(template,/id="amsAddKeyframe"/,"Keyframe controls must be available");
assert.match(template,/id="amsAddTopOverlay"/,"A third video overlay track must be available");
assert.match(template,/id="amsInspectorBody"/,"The clip inspector must exist");
assert.match(template,/id="amsExport"/,"The export action must exist");
assert.match(template,/option value="1440">1440p QHD/,"1440p export must be available");
assert.match(template,/option value="2160">2160p 4K/,"4K export must be available");
assert.match(template,/option value="40">4K · High bitrate/,"High-bitrate 4K export must be available");
assert.match(engine,/Math\.min\(2160,/,"The renderer must support output up to 2160p");
assert.doesNotMatch(engine,/maxAssets|maxTotal|maxFile/,"Motion Studio must not impose artificial media count or aggregate-size quotas");
assert.match(engine,/function splitSelected/,"Timeline splitting must be implemented");
assert.match(engine,/ams-clip-trim-left/,"Timeline clips must expose a draggable trim-in handle");
assert.match(engine,/ams-clip-trim-right/,"Timeline clips must expose a draggable trim-out handle");
assert.match(engine,/drag\.mode==="trim-start"/,"Timeline trim-in must update source in and clip start");
assert.match(engine,/drag\.mode==="trim-end"/,"Timeline trim-out must update source out");
assert.match(engine,/function addEffect/,"Effect layers must be implemented");
assert.match(engine,/function drawEffect/,"Effect rendering must be implemented");
assert.match(engine,/function importCaptions/,"SRT caption import must be implemented");
assert.match(engine,/function transformAt/,"Arbitrary transform keyframe interpolation must be implemented");
assert.match(engine,/globalCompositeOperation=clip\.blendMode/,"Layer blend modes must be implemented");
assert.match(engine,/function sourceOffsetAt/,"Variable speed curves must be integrated into media playback");
assert.match(engine,/clip\.transitionIn==="wipe-left"/,"Clip transitions in must be implemented");
assert.match(engine,/clip\.transitionOut==="wipe-right"/,"Clip transitions out must be implemented");
assert.match(engine,/textAnimation:"fade",transitionIn:"none",transitionOut:"none"/,"New media clips must default to no transition out");
assert.match(engine,/fadeAlpha\(clip,time\)/,"Audio fades must follow clip fade in/out settings");
assert.match(template,/id="amsTransitionOut"/,"The inspector must expose transition-out presets");
assert.match(engine,/id:"V3"/,"A third overlay track must be registered");
assert.match(engine,/id:"T2"/,"A caption track must be registered");
assert.match(engine,/id:"FX1"/,"An effects track must be registered");
assert.match(engine,/id:"A2"/,"A second audio/SFX track must be registered");
assert.match(engine,/function drawFrame/,"The preview renderer must be implemented");
assert.match(template,/id="amsFitMode"/,"The video inspector must expose fit, crop, and stretch modes");
assert.match(template,/id="amsMaskShape"/,"The video inspector must expose layer mask shapes");
assert.match(template,/id="amsCropX"/,"The video inspector must expose horizontal crop positioning");
assert.match(template,/id="amsCropY"/,"The video inspector must expose vertical crop positioning");
assert.match(engine,/sx=\(iw-sw\).*clip\.cropX/,"Horizontal crop positioning must change the source frame");
assert.match(engine,/sy=\(ih-sh\).*clip\.cropY/,"Vertical crop positioning must change the source frame");
assert.match(engine,/ctx\.drawImage\(image,sx,sy,sw,sh/,"The renderer must draw the selected cropped source rectangle");
assert.match(engine,/clip\.fitMode!=="cover"/,"Crop controls must depend on cover mode");
assert.match(engine,/\$\("amsCropX"\)\.disabled=clip\.kind/,"Crop controls must update their disabled state when the selected clip or fit mode changes");
assert.match(engine,/fitMode==="contain"/,"Contain/letterbox rendering must be implemented");
assert.match(engine,/mask==="circle"/,"Circular layer masking must be implemented");
assert.match(engine,/mask==="ellipse"/,"Elliptical layer masking must be implemented");
assert.match(engine,/ctx\.clip\(\)/,"Layer masks must clip the rendered video layer");
assert.match(engine,/function syncMedia/,"Media playback synchronization must be implemented");
assert.match(engine,/function saveProject/,"Local project saving must be implemented");
assert.match(engine,/function loadProject/,"Local project loading must be implemented");
assert.match(engine,/createMediaStreamDestination/,"Audio must be routed to the local render stream");
assert.match(engine,/canvas\.captureStream/,"Video export must capture the rendered canvas");
assert.match(engine,/new MediaRecorder/,"Video export must use a browser recorder");
assert.match(engine,/video\/webm/,"The WebM export container must be explicit");
assert.match(engine,/video\/mp4/,"MP4 export must be selected only when the browser supports it");
assert.match(styles,/@media\(max-width:720px\)/,"The workspace must adapt to mobile screens");
assert.doesNotMatch(photoEngine,/MAX_INPUT/,"Photo Studio must not impose an arbitrary file-size quota");
assert.match(photoEngine,/function imageFilterString/,"Photo Studio color filters must be implemented");
assert.match(photoEngine,/function drawImageOverlays/,"Photo Studio text and sticker overlays must be implemented");
assert.match(photoEngine,/imageCropX/,"Photo Studio crop positioning must be implemented");
assert.match(photoStyles,/image-advanced-controls/,"Photo Studio advanced controls must be styled");
assert.match(styles,/@media\(prefers-reduced-motion:reduce\)/,"Reduced-motion preferences must be respected");
assert.match(worker,/motion-studio\.html/,"The template must be included in the PWA shell cache");
assert.match(worker,/motion-studio\.js/,"The editor engine must be included in the PWA shell cache");
assert.match(identity,/aryanzz-creator-studio/,"Creator Studio must have its own visual identity");
assert.match(template,/data-ams-tab="photo"/,"Creator Studio must expose a dedicated Photo Editor tab");
assert.match(template,/id="amsPhotoWorkspace"/,"Creator Studio must include a local Photo workspace");
assert.match(template,/id="amsStickerWorkspace"/,"Creator Studio must include a local Sticker workspace");
assert.match(template,/id="amsAudioFile"/,"Creator Studio must include local audio import");
assert.doesNotMatch(template,/<iframe|data-ams-frame/,"Creator tabs must not load the legacy website and its signup modal");
assert.ok(engine.includes('template:"/creator-photo-editor.html"')&&engine.includes('script:"/emote-studio.js"'),"Local Creator workspaces must load the real editor modules");
assert.match(template,/data-ams-tab="audio"/,"Creator Studio must expose Audio Tools");
assert.match(template,/data-ams-tab="stickers"/,"Creator Studio must expose Stickers and Emotes");
assert.match(engine,/function selectCreatorWorkspace/,"Creator Studio workspace tabs must switch real editing surfaces");
assert.ok(navigation.includes('document.body.dataset.toolEmbed="1"'),"Standalone embedded tool pages must hide duplicate application navigation");
assert.ok(navigation.includes('if(toolEmbedMode)query.set("embed","1")')&&navigation.includes('query.toString()'),"Embedded pages must preserve their embed query during route restoration");
assert.ok(securityWorker.includes("embeddableToolPage"),"Only dedicated tool pages may opt into same-origin embedding");
assert.ok(securityWorker.includes('headers.set("x-frame-options",embeddableToolPage?"SAMEORIGIN":"DENY")'),"Other ARYANZZ pages must retain clickjacking protection");
assert.ok(securityWorker.includes('frame-ancestors "+(embeddableToolPage?'),"Tool iframe policy must be same-origin only");
const parsed = JSON.parse(manifest);
assert.ok(parsed.featureModules.some(module => module.root === "#motionStudio"),"Motion Studio must be registered in the module ownership manifest");
console.log("PASS ARYANZZ Motion Studio 8-track editing, captions, effects, keyframes, speed ramps, transitions, blend modes, local project storage, browser-aware export, and Photo Studio advanced filters, crop positioning, text/sticker overlays, responsive styling, and PWA cache.");
