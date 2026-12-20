import { copyFile, mkdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const target = new URL("integrations/scrapr-bridge/platform-backend/", root);
await mkdir(target, { recursive: true });
await Promise.all([
  copyFile(new URL("server/index.js", root), new URL("index.mjs", target)),
  copyFile(new URL("server/shazam_recognize.py", root), new URL("shazam_recognize.py", target)),
]);
