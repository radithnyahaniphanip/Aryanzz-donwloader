import {mkdir,copyFile} from "node:fs/promises";
const here=new URL("./",import.meta.url);
const url=p=>new URL(p,here);
await mkdir(url("public/vendor/"),{recursive:true});
await copyFile(url("node_modules/@breezystack/lamejs/dist/lamejs.js"),url("public/vendor/lamejs.mjs"));
await copyFile(url("node_modules/@breezystack/lamejs/LICENSE"),url("public/vendor/LAME-NOTICE.txt"));
