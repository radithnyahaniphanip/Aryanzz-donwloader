function localShiroRobloxGame(text){
 const prompt=text.normalize("NFKC").trim().replace(/\s+/g," ");
 const head=/^(?:(?:tolong|coba) )?(?:buat(?:kan)?|bikin(?:in)?|generate)(?: aku)?(?: kode(?: untuk)?| script(?: untuk)?)? (?:map |game )?/iu;
 if(!head.test(prompt))return null;
 const body=prompt.replace(head,"");
 const suffix="(?: (?:dengan|pakai) as(?:s)?et bawaan)?(?: (?:file )?(?:[A-Za-z0-9_-]+)?\\.luau)?[.!?]?$";
 const lava=new RegExp("^(?:roblox obby lava|obby lava roblox|obby lava(?: di roblox)?)"+suffix,"iu");
 const horror=new RegExp("^(?:roblox horror|horror roblox|horor roblox|roblox horor|horror di roblox|horor di roblox)"+suffix,"iu");
 const file=lava.test(body)?SHIRO_LAVA:horror.test(body)?SHIRO_HORROR:"";
 return file?"\x60\x60\x60luau\n"+file.trimEnd()+"\n\x60\x60\x60":null;
}
function localShiroObby(text){
 const normalized=text.normalize("NFKC").trim().replace(/\s+/g," ");
 const exact=/^(?:(?:tolong|coba) )?(?:(?:buat(?:kan)?|bikin(?:in)?)(?: aku)? )?map (?:roblox obby|obby roblox)(?: (?:dengan|pakai) as(?:s)?et bawaan)?(?: (?:file )?(?:MapObby)?\.luau)?[.!?]?$/iu;
 if(!exact.test(normalized))return null;
 return "\x60\x60\x60luau\n"+SHIRO_LAVA.trimEnd()+"\n\x60\x60\x60";
}
