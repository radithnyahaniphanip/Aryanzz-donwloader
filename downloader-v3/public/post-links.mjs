import {knownPlatforms} from "./known-platforms.mjs";
const domains=knownPlatforms.flatMap(([id, label, ...hosts])=>hosts.map(host=>[host.toLowerCase().replace(/^www\./,""),id,label])).sort((a,b)=>b[0].length-a[0].length);
export function platformFor(u){
 const host=u.hostname.toLowerCase().replace(/\.$/,"").replace(/^www\./,"");
 const entry=domains.find(([d])=>host===d||host.endsWith("."+d));
 return entry?{id:entry[1],label:entry[2]}:null;
}
export function permittedPostOriginal(u){
 const h=u.hostname.toLowerCase().replace(/^www\./,"");
 // Project trailer published by Blender; the downloadable byte source is
 // Blender's own open catalog. Deliberately do not match the full film.
 const id=h==="youtu.be"?u.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1]
  :["youtube.com","m.youtube.com","music.youtube.com"].includes(h)&&u.pathname==="/watch"&&u.searchParams.getAll("v").length===1?u.searchParams.get("v"):null;
 return id==="HOfdboHvshg"?{catalogId:"sintel",label:"Versi unduhan resmi dari Blender Foundation, bukan unduhan dari server YouTube."}:null;
}
