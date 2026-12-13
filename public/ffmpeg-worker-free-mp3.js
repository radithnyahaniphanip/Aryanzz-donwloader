// Buffer FFmpeg's first LOAD while its module imports asynchronously.
const queued = [];
function buffer(event) {
  event.stopImmediatePropagation();
  queued.push(event.data);
}
self.addEventListener("message", buffer);
(async () => {
  let failure;
  for (const url of [
    "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js",
    "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js"
  ]) {
    try {
      await import(url);
      if (typeof self.onmessage !== "function") throw new Error("Missing FFmpeg message handler");
      failure = undefined;
      break;
    } catch (error) { failure = error; }
  }
  if (failure) self.onmessage = ({data}) => {
    self.postMessage({id:data?.id,type:"ERROR",data:"Mesin FFmpeg belum bisa dimuat."});
  };
  self.removeEventListener("message", buffer);
  for (const data of queued.splice(0)) self.dispatchEvent(new MessageEvent("message",{data}));
})();
