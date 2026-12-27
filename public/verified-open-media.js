/* Source-specific, independently checked open files. This is a small curated
   collection, not a substitute for unrelated social results or an extractor. */
(()=>{
"use strict";
const entries=Object.freeze([
{id:"usgs-kilauea-2025",title:"Kīlauea summit eruption remains paused (2025)",kind:"video",format:"MP4",credit:"USGS · M. Patrick · Public domain",aliases:["kilauea volcano","gunung berapi kilauea","kilauea usgs","kilauea summit eruption"],source:"https://www.usgs.gov/media/videos/january-5-2025-kilauea-summit-eruption-remains-paused-video",url:"https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/IMG_0845.mp4"},
{id:"usgs-petrel",title:"Ashy Storm-Petrel Call",kind:"audio",format:"MP3",credit:"USGS Western Ecological Research Center · Public domain",aliases:["suara burung petrel","petrel usgs","ashy storm petrel call"],source:"https://www.usgs.gov/media/audio/ashy-storm-petrel-call",url:"https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/atoms/audio/BLM02_a_BLM02_20170714_014100_0_startsec_39_label_ASSP.mp3"},
{id:"usgs-walrus",title:"Large walrus herd resting on Alaskan shore",kind:"audio",format:"MP3",credit:"USGS Alaska Science Center · Public domain",aliases:["suara walrus","walrus usgs","large walrus herd resting on alaskan shore"],source:"https://www.usgs.gov/media/audio/large-walrus-herd-resting-alaskan-shore",url:"https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/audio/Large%20walrus%20herd%20resting%20on%20Alaskan%20shore-20240913_0740_Guassian.mp3"},
{id:"met-wheat",title:"Wheat Field with Cypresses — Vincent van Gogh",kind:"image",format:"JPG",credit:"The Metropolitan Museum of Art · Open Access (public domain)",aliases:["wheat field with cypresses","ladang gandum van gogh","wheat field van gogh"],source:"https://www.metmuseum.org/art/collection/search/436535",url:"https://images2.metmuseum.org/CRDImages/ep/web-large/DP-42549-001.jpg"}
].map(e=>Object.freeze({...e,aliases:Object.freeze(e.aliases)})));
const normalize=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const find=(query,kind)=>{const q=normalize(query);return q?entries.filter(e=>e.kind===kind&&[e.title,...e.aliases].some(a=>normalize(a)===q)):[]};
const collection=query=>["suara alam usgs","usgs nature sounds","koleksi suara hewan usgs"].includes(normalize(query))?entries.filter(e=>e.kind==="audio"&&e.id.startsWith("usgs-")):[];
let selectedOpen=null;
const markSelection=row=>{if(row?.discovery&&/^https:\/\//i.test(row.url||""))selectedOpen=Object.freeze({url:row.url,title:row.title,kind:row.kind,source:row.source,credit:row.credit});};
const selectedDirect=url=>selectedOpen?.url===url?selectedOpen:null;
async function discover(query,kind,signal){
 try{
  const response=await fetch("/api/open-media/discover",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",cache:"no-store",signal,body:JSON.stringify({query,kind})});
  if(!response.ok)return [];
  const data=await response.json();
  return data.ok&&Array.isArray(data.results)?data.results:[];
 }catch{return []}
}
const make=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text||"";if(cls)el.className=cls;return el;};
function mount(parent,before,rows,onOpen,{playlist=false,heading="",discovery=false}={}){
 if(!parent||!rows?.length)return null;
 const section=make("section","","v674-image-results");section.setAttribute("aria-label",heading|| (playlist?"Koleksi suara alam USGS":"Media asli dari sumber terbuka"));
 section.append(make("h3",heading||(playlist?"Koleksi Aryanzz · Suara alam USGS":discovery?"Hasil dari sumber terbuka · periksa file":"File asli dari sumber terbuka")));
 for(const row of rows){
  const card=make("article","","ary-playlist-item");
  const body=make("div","","ary-playlist-body");
  body.append(make("b",row.title),make("small",row.credit,"muted"));
  const action=make("button",row.kind==="image"?"Lihat & unduh JPG":"Putar & unduh "+row.format,"primary");
  action.type="button";action.addEventListener("click",()=>{markSelection(row);onOpen(row)});
  const credit=make("a","Sumber & atribusi","tag");credit.href=row.source;credit.rel="noopener noreferrer";credit.target="_blank";
  body.append(action,credit);card.append(body);section.append(card);
 }
 parent.insertBefore(section,before||null);return section;
}
window.ARYANZZVerifiedOpenMedia=Object.freeze({find,collection,mount,discover,selectedDirect});
})();
