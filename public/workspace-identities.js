(()=>{"use strict";
const body=document.body,root=document.getElementById("toolsArea");
if(!body||!root)return;
const themeBySlug={
 "pusat-panduan-interaktif":"atlas",
 "avatar-studio":"avatar",
 "shiro-aryanzz":"shiro",
 "obrolan-dunia":"community",
 "privasi-notifikasi":"privacy",
 "internet-speed-test":"speed",
 "website-checker":"checker",
 "link-bypass":"bypass",
 "camera-lab":"camera",
 "anggota-pengunjung":"members",
 "membership-aryanzz":"membership",
 "media-studio-pro":"media",
 "smart-queue":"queue",
 "video-editor-studio":"video",
 "aryanzz-creator-studio":"motion",
 "music-finder":"music",
 "mp4-ke-mp3-converter":"audio",
 "library":"library",
 "wa-quote-generator":"chatmock",
 "100-tools-lab":"lab",
 "emote-studio":"emote",
 "photo-studio":"photo",
 "pdf-text-tools":"document",
 "code-to-apk":"developer",
 "qr-generator":"qr",
 "password-generator":"security",
 "gradient-studio":"gradient",
 "file-hash-checker":"hash",
 "tema-pengalaman":"theme",
 "my-profile":"profile",
 "owner-profile":"owner",
 "video-metadata-inspector":"videometa",
 "video-frame-extractor":"frame",
 "video-contact-sheet":"contactsheet",
 "exif-inspector":"exif",
 "color-palette-extractor":"palette",
 "privacy-blur":"blur",
 "sticker-maker":"sticker",
 "zip-creator-extractor":"zip",
 "batch-file-renamer":"rename",
 "duplicate-file-finder":"duplicates",
 "file-splitter-joiner":"splitter",
 "csv-viewer-filter":"spreadsheet",
 "jwt-decoder":"jwt",
 "regex-playground":"regex"
};
const categoryTheme={creative:"creative",personal:"personal",utility:"utility",media:"media",video:"video",image:"image",file:"file",guide:"atlas"};
const themeLabel={
 atlas:"GUIDE STUDIO",avatar:"AVATAR LAB",shiro:"AI WORKSPACE",community:"COMMUNITY",
 privacy:"PRIVACY CENTER",speed:"NETWORK LAB",checker:"WEB CHECK",bypass:"LINK ROUTER",
 camera:"CAMERA LAB",members:"COMMUNITY DATA",membership:"MEMBERSHIP",
 media:"MEDIA LIBRARY",queue:"TRANSFER QUEUE",video:"VIDEO WORKSHOP",motion:"CREATOR STUDIO",music:"MUSIC INTELLIGENCE",
 audio:"AUDIO WORKSHOP",library:"PERSONAL LIBRARY",chatmock:"CHAT DESIGN",
 lab:"UTILITY LAB",emote:"STICKER WORKSHOP",photo:"IMAGE WORKSHOP",document:"DOCUMENT DESK",
 developer:"DEVELOPER CONSOLE",qr:"QR WORKSHOP",security:"SECURITY TOOL",
 gradient:"COLOR PLAYGROUND",hash:"FILE INTEGRITY",theme:"APPEARANCE LAB",
 profile:"PERSONAL SPACE",owner:"CREATOR SPACE",videometa:"VIDEO INSPECTOR",
 frame:"FRAME EXTRACTION",contactsheet:"VISUAL INDEX",exif:"PHOTO INSPECTOR",
 palette:"COLOR ANALYSIS",blur:"PRIVACY IMAGE",sticker:"STICKER MAKER",
 zip:"ARCHIVE DESK",rename:"FILE ORGANIZER",duplicates:"FILE AUDIT",
 splitter:"FILE WORKBENCH",spreadsheet:"DATA VIEWER",jwt:"TOKEN INSPECTOR",
 regex:"PATTERN PLAYGROUND",creative:"CREATIVE WORKSPACE",personal:"PERSONAL WORKSPACE",
 utility:"UTILITY WORKSPACE",image:"IMAGE WORKSPACE",file:"FILE WORKSPACE"
};
// Composition follows the job, not the accent color. Creator has its own shell.
const layoutFamilies={
 focus:"privacy speed checker bypass qr security hash splitter",
 console:"shiro developer videometa exif jwt regex",
 gallery:"avatar camera emote photo frame contactsheet palette blur sticker gradient theme",
 desk:"atlas music audio document zip rename duplicates spreadsheet chatmock",
 dashboard:"community members membership media queue library profile owner lab video"
};
const layoutByTheme=Object.freeze(Object.fromEntries(Object.entries(layoutFamilies).flatMap(([layout,themes])=>themes.split(" ").map(theme=>[theme,layout]))));
let lastSlug="";
function apply(detail={}){
 const hasPanelContext=Object.prototype.hasOwnProperty.call(detail,"panelId");
 const slug=String(detail.toolSlug||(!hasPanelContext?body.dataset.aryToolSlug:"")||"").toLowerCase();
 if(!slug||body.dataset.view==="home"||(body.dataset.view==="tools"&&!body.dataset.aryGuideId)){
  delete body.dataset.aryToolTheme;
  delete body.dataset.aryToolIdentity;
  delete body.dataset.aryToolSlug;
  delete body.dataset.aryToolCategory;
  delete body.dataset.aryToolIcon;
  delete root.dataset.aryToolTheme;
  delete root.dataset.aryToolLayout;
  root.dataset.view=body.dataset.view||"home";
  const chromeTheme=document.querySelector('meta[name="theme-color"]');
  if(chromeTheme)chromeTheme.content="#090a10";
  lastSlug="";
  return;
 }
 const category=String(detail.category||body.dataset.aryToolCategory||"tools");
 const theme=themeBySlug[slug]||categoryTheme[category]||"utility";
 const title=String(detail.toolTitle||body.dataset.aryToolTitle||"ARYANZZ");
 const icon=String(detail.icon||body.dataset.aryToolIcon||"✦");
 body.dataset.aryToolTheme=theme;
 body.dataset.aryToolIdentity=themeLabel[theme]||"ARYANZZ WORKSPACE";
 body.dataset.aryToolSlug=slug;
 body.dataset.aryToolCategory=category;
 root.dataset.aryToolTheme=theme;
 if(theme==="motion")delete root.dataset.aryToolLayout;
 else root.dataset.aryToolLayout=layoutByTheme[theme]||"desk";
 root.dataset.view=body.dataset.view||"tool";
 const chromeTheme=document.querySelector('meta[name="theme-color"]');
 const chromeSurface=getComputedStyle(root).getPropertyValue("--ary-identity-surface").trim();
 if(chromeTheme&&chromeSurface)chromeTheme.content=chromeSurface;
 body.dataset.aryToolTitle=title;
 body.dataset.aryToolIcon=icon;
 window.ARYANZZToolsWorkspace?.syncBackbar();
 if(slug!==lastSlug){
  const panel=root.querySelector(":scope > .panel.active");
  if(panel&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){
   panel.classList.remove("ary-identity-enter");
   void panel.offsetWidth;
   const finishEnter=event=>{
    if(event.target!==panel)return;
    panel.classList.remove("ary-identity-enter");
    panel.removeEventListener("animationend",finishEnter);
   };
   panel.addEventListener("animationend",finishEnter);
   panel.classList.add("ary-identity-enter");
  }
  lastSlug=slug;
 }
}
document.addEventListener("aryanzz:panel-opened",event=>apply(event.detail||{}));
window.addEventListener("popstate",()=>requestAnimationFrame(()=>apply()));
apply();
window.ARYANZZToolIdentity=Object.freeze({apply,themeBySlug,layoutByTheme});
})();