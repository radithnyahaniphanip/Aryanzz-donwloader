(()=>{"use strict";
const KEY="aryanzz.theme-studio.v94",MOTION_KEY="aryanzz.motion.enabled.v3",DESIGN_KEY="aryanzz.design.studio.v1";
const $=id=>document.getElementById(id);
const presets={
 midnight:{accent:"#52dfa1",background:"#070c09",surface:"#111b15"},
 ocean:{label:"Biru malam",accent:"#86b9fd",background:"#080f1a",surface:"#121e30"},
 violet:{label:"Ungu lembut",accent:"#b59bff",background:"#100d18",surface:"#211a2b"},
 emerald:{label:"Zamrud",accent:"#8ce56c",background:"#08140c",surface:"#14261a"},
 slate:{label:"Abu netral",accent:"#c0c7d5",background:"#101217",surface:"#1d2027"},
 ember:{label:"Amber hangat",accent:"#ffc991",background:"#150e09",surface:"#281c14"},
 rose:{label:"Merah muda",accent:"#f9abc4",background:"#160d14",surface:"#2a1a26"}
};
const designDefaults={borderStyle:"solid",borderColor:"#355844",borderWidth:1,radius:18,bgStyle:"gradient",bgA:"#101b15",bgB:"#17281c",effect:"none",speed:1,intensity:42};
const borderStyles=new Set(["solid","dashed","double","dotted","groove","none"]);
const bgStyles=new Set(["solid","gradient","aurora","grid","dots","glass","animated"]);
const effects=new Set(["none","float","pulse","shimmer","scan"]);
const valid=v=>/^#[0-9a-f]{6}$/i.test(v||"");
const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));
const colorKeys=["accent","background","surface"];
const luminance=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const accessible=v=>v&&colorKeys.every(key=>valid(v[key]))&&[v.background,v.surface].every(color=>contrast(color,"#b9c0cb")>=4.5&&contrast(color,v.accent)>=4.5);
const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||"null");return accessible(v)?v:presets.midnight}catch{return presets.midnight}};
const paletteLabel=(key,palette)=>palette.label||"Hijau tenang";
const presetName=v=>Object.keys(presets).find(key=>colorKeys.every(field=>presets[key][field]===v[field]))||"";
const readDesign=()=>{try{const v=JSON.parse(localStorage.getItem(DESIGN_KEY)||"null");if(!v||!valid(v.borderColor)||!valid(v.bgA)||!valid(v.bgB))return {...designDefaults};return {...designDefaults,...v,borderStyle:borderStyles.has(v.borderStyle)?v.borderStyle:"solid",bgStyle:bgStyles.has(v.bgStyle)?v.bgStyle:"gradient",effect:effects.has(v.effect)?v.effect:"none",borderWidth:clamp(v.borderWidth,0,6),radius:clamp(v.radius,8,32),speed:clamp(v.speed,.5,2),intensity:clamp(v.intensity,0,100)}}catch{return {...designDefaults}}};
function applyMotion(enabled,save=true){
 const active=!!enabled,toggle=$("aryMotionToggle"),state=$("aryMotionState");
 document.body.classList.toggle("ary-motion-enabled",active);
 document.body.classList.toggle("ary-reduced-motion",!active);
 document.body.dataset.motion=active?"on":"off";
 if(toggle)toggle.checked=active;
 if(state)state.textContent=active?"Aktif":"Nonaktif";
 if(save)try{localStorage.setItem(MOTION_KEY,active?"1":"0")}catch{}
}
function apply(v,save=true){
 if(!accessible(v))return false;
 const root=document.documentElement;
 root.style.setProperty("--ary-accent",v.accent);
 root.style.setProperty("--ary-bg",v.background);
 root.style.setProperty("--ary-surface",v.surface);
 const name=presetName(v), quick=$("aryHomePalette");
 if(quick)quick.value=name;
 document.body.dataset.aryTheme="custom";
 ["aryThemeAccent","aryThemeBackground","aryThemeSurface"].forEach((id,i)=>{const el=$(id);if(el)el.value=[v.accent,v.background,v.surface][i]});
 document.querySelectorAll("[data-theme-preset]").forEach(b=>{
  const active=name===b.dataset.themePreset;
  b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
 });
 if(save)try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(colorKeys.map(key=>[key,v[key]]))))}catch{}
 preview(v);return true;
}
function preview(v){const p=$("aryThemePreview");if(!p)return;p.style.setProperty("--preview-accent",v.accent);p.style.setProperty("--preview-bg",v.background);p.style.setProperty("--preview-surface",v.surface)}
function current(){return {accent:$("aryThemeAccent")?.value||presets.midnight.accent,background:$("aryThemeBackground")?.value||presets.midnight.background,surface:$("aryThemeSurface")?.value||presets.midnight.surface}}
function currentDesign(){
 return {
  borderStyle:borderStyles.has($("aryDesignBorderStyle")?.value)?$("aryDesignBorderStyle").value:"solid",
  borderColor:valid($("aryDesignBorderColor")?.value)?$("aryDesignBorderColor").value:designDefaults.borderColor,
  borderWidth:clamp($("aryDesignBorderWidth")?.value??designDefaults.borderWidth,0,6),
  radius:clamp($("aryDesignRadius")?.value??designDefaults.radius,8,32),
  bgStyle:bgStyles.has($("aryDesignBackgroundStyle")?.value)?$("aryDesignBackgroundStyle").value:"gradient",
  bgA:valid($("aryDesignBgA")?.value)?$("aryDesignBgA").value:designDefaults.bgA,
  bgB:valid($("aryDesignBgB")?.value)?$("aryDesignBgB").value:designDefaults.bgB,
  effect:effects.has($("aryDesignEffect")?.value)?$("aryDesignEffect").value:"none",
  speed:clamp($("aryDesignSpeed")?.value??designDefaults.speed,.5,2),
  intensity:clamp($("aryDesignIntensity")?.value??designDefaults.intensity,0,100)
 };
}
function previewDesign(v){
 const p=$("aryDesignPreview");if(!p)return;
 p.style.setProperty("--ary-design-border-color",v.borderColor);
 p.style.setProperty("--ary-design-border-width",v.borderWidth+"px");
 p.style.setProperty("--ary-design-border-style",v.borderStyle);
 p.style.setProperty("--ary-design-radius",v.radius+"px");
 p.style.setProperty("--ary-design-bg-a",v.bgA);
 p.style.setProperty("--ary-design-bg-b",v.bgB);
 p.dataset.bgStyle=v.bgStyle;p.dataset.effect=v.effect;
 const speed=$("aryDesignSpeedValue"),width=$("aryDesignBorderWidthValue"),radius=$("aryDesignRadiusValue"),intensity=$("aryDesignIntensityValue");
 if(speed)speed.textContent=v.speed.toFixed(1)+"×";
 if(width)width.textContent=v.borderWidth+" px";
 if(radius)radius.textContent=v.radius+" px";
 if(intensity)intensity.textContent=v.intensity+"%";
}
function applyDesign(v,save=true){
 if(!valid(v.borderColor)||!valid(v.bgA)||!valid(v.bgB))return false;
 const root=document.documentElement,body=document.body;
 root.style.setProperty("--ary-design-border-color",v.borderColor);
 root.style.setProperty("--ary-design-border-width",v.borderWidth+"px");
 root.style.setProperty("--ary-design-border-style",v.borderStyle);
 root.style.setProperty("--ary-design-radius",v.radius+"px");
 root.style.setProperty("--ary-design-bg-a",v.bgA);
 root.style.setProperty("--ary-design-bg-b",v.bgB);
 root.style.setProperty("--ary-design-speed",String(v.speed));
 root.style.setProperty("--ary-design-intensity",String(v.intensity/100));
 body.dataset.aryDesign="on";
 body.dataset.aryDesignBg=v.bgStyle;
 body.dataset.aryDesignEffect=v.effect;
 const controls={aryDesignBorderStyle:v.borderStyle,aryDesignBorderColor:v.borderColor,aryDesignBorderWidth:v.borderWidth,aryDesignRadius:v.radius,aryDesignBackgroundStyle:v.bgStyle,aryDesignBgA:v.bgA,aryDesignBgB:v.bgB,aryDesignEffect:v.effect,aryDesignSpeed:v.speed,aryDesignIntensity:v.intensity};
 for(const [id,value] of Object.entries(controls)){const el=$(id);if(el)el.value=String(value)}
 previewDesign(v);
 if(save)try{localStorage.setItem(DESIGN_KEY,JSON.stringify(v))}catch{}
 return true;
}
function mountPalettes(){
 const group=document.querySelector(".ary-theme-presets");
 for(const [key,palette] of Object.entries(presets)){
  let button=group?.querySelector('[data-theme-preset="'+key+'"]');
  if(group&&!button){
   button=document.createElement("button");button.type="button";button.dataset.themePreset=key;
   button.append(document.createElement("i"),document.createElement("span"));group.append(button);
  }
  if(button){button.querySelector("span").textContent=paletteLabel(key,palette);button.querySelector("i").style.setProperty("--swatch","linear-gradient(135deg,"+palette.accent+","+palette.surface+")");}
 }
 const searchHeading=document.querySelector("#home .v736-platform-search-heading");
 if(!searchHeading||$("aryHomePalette"))return;
 const bar=document.createElement("div");bar.className="ary-home-palette";
 const label=document.createElement("label");label.htmlFor="aryHomePalette";label.textContent="Warna tampilan";
 const select=document.createElement("select");select.id="aryHomePalette";select.className="field";
 for(const [key,caption] of [["","Kustom"],...Object.entries(presets).map(([name,p])=>[name,paletteLabel(name,p)])]){
  const option=document.createElement("option");option.value=key;option.textContent=caption;option.disabled=!key;select.append(option);
 }
 select.addEventListener("change",()=>{if(presets[select.value])apply(presets[select.value])});
 const open=document.querySelector('[data-panel="colorStudio"]');
 const custom=document.createElement("button");custom.type="button";custom.className="tag";custom.textContent="Atur sendiri";
 custom.addEventListener("click",()=>open?.click());
 bar.append(label,select);if(open)bar.append(custom);
 searchHeading.before(bar);
}
function init(){
 if(!$("colorStudio"))return;
 mountPalettes();
 const status=$("aryThemeStatus"),designStatus=$("aryDesignStatus");
 const say=t=>{if(status)status.textContent=t};
 const sayDesign=t=>{if(designStatus)designStatus.textContent=t};
 const controls=["aryThemeAccent","aryThemeBackground","aryThemeSurface"].map($);
 controls.forEach(el=>el?.addEventListener("input",()=>preview(current())));
 document.querySelectorAll("[data-theme-preset]").forEach(btn=>btn.addEventListener("click",()=>{const p=presets[btn.dataset.themePreset];if(p){apply(p);say("Preset "+btn.dataset.themePreset+" diterapkan ke seluruh website.")}}));
 $("aryThemeApply")?.addEventListener("click",()=>{const v=current();if(apply(v))say("Warna baru berhasil diterapkan ke seluruh tampilan ARYANZZ.");else say("Kontras terlalu rendah. Pilih latar dan panel lebih gelap atau aksen lebih terang.")});
 $("aryThemeReset")?.addEventListener("click",()=>{apply(presets.midnight);say("Warna awal ARYANZZ dipulihkan.")});
 $("aryMotionToggle")?.addEventListener("change",event=>{applyMotion(event.target.checked);say(event.target.checked?"Animasi antarmuka diaktifkan.":"Animasi antarmuka dinonaktifkan.")});
 const designControls=["aryDesignBorderStyle","aryDesignBorderColor","aryDesignBorderWidth","aryDesignRadius","aryDesignBackgroundStyle","aryDesignBgA","aryDesignBgB","aryDesignEffect","aryDesignSpeed","aryDesignIntensity"].map($);
 designControls.forEach(el=>{el?.addEventListener("input",()=>previewDesign(currentDesign()));el?.addEventListener("change",()=>previewDesign(currentDesign()))});
 $("aryDesignApply")?.addEventListener("click",()=>{const v=currentDesign();if(applyDesign(v))sayDesign("Border, background, dan efek berhasil diterapkan ke seluruh kartu dan panel ARYANZZ.")});
 $("aryDesignReset")?.addEventListener("click",()=>{applyDesign({...designDefaults});sayDesign("Pengaturan border dan background dikembalikan ke gaya awal.")});
 const saved=read();apply(saved,false);
 const savedMotion=(()=>{try{return localStorage.getItem(MOTION_KEY)}catch{return null}})();
 applyMotion(savedMotion===null?true:savedMotion==="1",false);
 applyDesign(readDesign(),false);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
window.addEventListener("storage",e=>{if(e.key===KEY)apply(read(),false);if(e.key===MOTION_KEY)applyMotion(e.newValue==="1",false);if(e.key===DESIGN_KEY)applyDesign(readDesign(),false)});
})();