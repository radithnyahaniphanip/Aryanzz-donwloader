function shiroComplexWebBrief395(brief){
 const s=String(brief||'').normalize('NFKC').toLowerCase().replace(/\b(?:tanpa|without)\s+(?:(?:menggunakan|memakai|pakai|a|an|any)\s+)?(?:server|backend|database|basis data|login|registrasi)\b/gi,' ');
 const count=/(?:^|\b)(?:[2-9]|[1-9]\d+|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|belasan|puluhan|beberapa|banyak|multiple|several|two|three|four|five|six|seven|eight|nine|ten)\s*(?:file|files|berkas|halaman|pages?)\b/i;
 return count.test(s)||/\b(?:multi[ -]?file|multi[ -]?page|banyak halaman|berkas terpisah|file terpisah|separate files|source code|3d|webgl|webgpu|three\.js|gsap|animasi kompleks|full[ -]?stack|backend|database|basis data|login|registrasi|sign[ -]?(?:in|up)|checkout|keranjang|cart|pembelian|pembayaran|payment gateway|akun pengguna|akun pelanggan|akun|pesanan|order management|admin panel|panel admin)\b/i.test(s);
}
function patchActiveV350(s){
 const exact=(a,b)=>{if(s.split(a).length!==2)throw Error('395 anchor '+a.slice(0,110));s=s.replace(a,()=>b);};
 const needle='function shiroComplexWebBrief(brief){',first=s.indexOf(needle),end=s.indexOf('\n}',first);
 if(first<0||end<0)throw Error('395 server classifier missing');
 const original=s.slice(first,end+2),replacement=shiroComplexWebBrief395.toString().replace('shiroComplexWebBrief395','shiroComplexWebBrief');
 exact(original,replacement);
 exact(JSON.stringify(original).slice(1,-1),JSON.stringify(replacement).slice(1,-1));
 exact('release:"shiro-394",naturalTaskRouting:true','release:"shiro-395",naturalTaskRouting:true,multiFileLanguageRouting:true');
 exact('/shiro.js?v=project-flow-394','/shiro.js?v=project-flow-395');
 return s;
}

export {patchActiveV350,shiroComplexWebBrief395};
