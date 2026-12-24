/** Local static audit for project outputs; no execution, compilation or malware assurance. */
function inspectProject(files){
 const names=new Set(files.map(f=>f.name)),issues=[],notes=[];let jsonCount=0,imports=0;
 const norm=(base,relative)=>{let r=relative.trim().split(/[?#]/)[0];if(!r||/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(relative))return null;try{r=decodeURIComponent(r);}catch{return null;}const p=r.startsWith('/')?[]:base.split('/').slice(0,-1);for(const x of r.split('/')){if(x==='.'||!x)continue;if(x==='..'){if(!p.length)return false;p.pop();}else p.push(x);}return p.join('/');};
 const exists=p=>typeof p==='string'&&[p,p+'.js',p+'.mjs',p+'.cjs',p+'.ts',p+'.tsx',p+'.jsx',p+'.json',p+'.css',p+'/index.js',p+'/index.ts',p+'/index.tsx',p+'/index.jsx',p+'/index.html',p+'/index.htm'].some(x=>names.has(x));
 const check=(f,ref,label,optionalRoute=false)=>{const p=norm(f.name,ref);if(p===null)return;if(optionalRoute&&p!==false&&!/\.[a-z0-9]{1,12}$/i.test(p)&&!names.has(p))return;imports++;if(!exists(p))issues.push(f.name+': '+label+' belum ditemukan: '+ref);};
 const lower=new Map();for(const f of files){const k=f.name.toLowerCase();if(lower.has(k)&&lower.get(k)!==f.name)issues.push(f.name+': nama file berbeda huruf besar/kecil dari '+lower.get(k)+'.');else lower.set(k,f.name);}
 let packageInfo=null;const packageFile=files.find(f=>f.name==='package.json');if(packageFile){try{const x=JSON.parse(packageFile.text);if(x&&typeof x==='object')packageInfo=x;}catch{}}
 const deps=new Set(Object.keys({...packageInfo?.dependencies,...packageInfo?.devDependencies,...packageInfo?.peerDependencies,...packageInfo?.optionalDependencies}));
 const builtin=/^(?:assert|buffer|child_process|cluster|console|constants|crypto|dgram|dns|domain|events|fs|http|https|module|net|os|path|perf_hooks|process|punycode|querystring|readline|repl|stream|string_decoder|timers|tls|tty|url|util|v8|vm|worker_threads|zlib)(?:\/|$)/;
 for(const f of files){
  if(/\.json$/i.test(f.name)){jsonCount++;try{JSON.parse(f.text);}catch{issues.push(f.name+': JSON tidak valid.');}}
  if(/\.(?:js|mjs|cjs|ts|jsx|tsx)$/i.test(f.name)){
   const re=/(?:^\s*(?:import|export)\s+(?:[^;\n]*?\s+from\s+)?|(?:\brequire|\bimport)\s*\(\s*)["']([^"'\n]+)["']/gm;
   for(const m of f.text.matchAll(re)){const ref=m[1];if(/^[./]/.test(ref))check(f,ref,'dependensi relatif');else if(packageInfo&&!/^(?:[a-z][a-z0-9+.-]*:|#|@\/|~\/)/i.test(ref)&&!builtin.test(ref)){const pkg=ref.startsWith('@')?ref.split('/').slice(0,2).join('/'):ref.split('/')[0];imports++;if(!deps.has(pkg)&&pkg!==packageInfo.name)issues.push(f.name+': paket "'+pkg+'" belum dideklarasikan di package.json.');}}
  }
  if(/\.html?$/i.test(f.name)){
   for(const tag of f.text.matchAll(/<(script|link|img|source|audio|video|track|iframe|a)\b([^>]*)>/gi))for(const m of tag[2].matchAll(/\b(src|href|poster)\s*=\s*["']([^"']+)["']/gi))check(f,m[2],'aset atau tautan lokal',tag[1].toLowerCase()==='a'&&m[1].toLowerCase()==='href');
  }
  if(/\.css$/i.test(f.name)){
   const clean=f.text.replace(/\/\*[\s\S]*?\*\//g,'');
   for(const m of clean.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^'")\s]+))\s*\)/gi))check(f,m[1]||m[2]||m[3],'aset CSS');
   for(const m of clean.matchAll(/@import\s+["']([^"']+)["']/gi))check(f,m[1],'impor CSS');
  }
  if(/(?:\bTODO\b|\bFIXME\b)/.test(f.text))notes.push(f.name+': memiliki penanda TODO/FIXME.');
 }
 return {count:files.length,jsonCount,imports,issues:[...new Set(issues)].slice(0,30),notes:[...new Set(notes)].slice(0,15)};
}
export {inspectProject};
if(typeof process!=='undefined'&&process.argv.includes('--self-test')){
 const cases=[
  {
    "files": [
      {
        "name": "index.html",
        "text": "<a href=\"detail.html\">Detail</a><img src=\"assets/logo.svg\"><script src=\"app.js\"></script>"
      },
      {
        "name": "detail.html",
        "text": "<main>detail</main>"
      },
      {
        "name": "assets/logo.svg",
        "text": "<svg/>"
      },
      {
        "name": "app.js",
        "text": "console.log('ok')"
      }
    ],
    "want": 0
  },
  {
    "files": [
      {
        "name": "index.html",
        "text": "<a href=\"missing.html\">Detail</a><img src=\"assets/no.svg\">"
      }
    ],
    "want": 2
  },
  {
    "files": [
      {
        "name": "css/style.css",
        "text": "@import \"theme.css\"; body{background:url(\"../assets/hero.png\")}"
      },
      {
        "name": "css/theme.css",
        "text": ""
      },
      {
        "name": "assets/hero.png",
        "text": "bytes"
      }
    ],
    "want": 0
  },
  {
    "files": [
      {
        "name": "css/style.css",
        "text": "/* url(missing.png) */ @import \"theme.css\"; body{background:url(\"../assets/no.png\")}"
      }
    ],
    "want": 2
  },
  {
    "files": [
      {
        "name": "package.json",
        "text": "{\"dependencies\":{\"react\":\"1\"}}"
      },
      {
        "name": "src/a.js",
        "text": "import React from 'react';\nimport x from 'not-declared';\nimport fs from 'node:fs';\nimport y from './missing.js';"
      }
    ],
    "want": 2
  },
  {
    "files": [
      {
        "name": "index.html",
        "text": "<a href=\"/dashboard\">x</a><a href=\"#section\">y</a><img src=\"https://example.org/image.png\"><img src=\"data:image/png;base64,abc\">"
      }
    ],
    "want": 0
  },
  {
    "files": [
      {
        "name": "index.html",
        "text": "<img src=\"/assets/hero.svg\">"
      },
      {
        "name": "assets/hero.svg",
        "text": "<svg/>"
      }
    ],
    "want": 0
  },
  {
    "files": [
      {
        "name": "src/Foo.js",
        "text": ""
      },
      {
        "name": "src/foo.js",
        "text": ""
      }
    ],
    "want": 1
  },
  {
    "files": [
      {
        "name": "src/index.js",
        "text": "import \"../..//outside.js\";"
      }
    ],
    "want": 1
  },
  {
    "files": [
      {
        "name": "package.json",
        "text": "invalid"
      }
    ],
    "want": 1
  },
  {
    "files": [
      {
        "name": "index.html",
        "text": "<video src=\"clip.mp4\" poster=\"poster.png\"></video>"
      }
    ],
    "want": 2
  }
];
 const failures=cases.map((c,i)=>({i,actual:inspectProject(c.files).issues.length,expected:c.want})).filter(c=>c.actual!==c.expected);
 if(failures.length)throw Error(JSON.stringify(failures));
 console.log("PASS: "+cases.length+" local project-audit fixtures");
}
