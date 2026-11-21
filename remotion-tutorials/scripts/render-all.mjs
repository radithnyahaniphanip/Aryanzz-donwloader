import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'../..');
const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const dir=path.join(root,'public/tutorials');
fs.mkdirSync(dir,{recursive:true});
const cards=[...html.matchAll(/<button\b(?=[^>]*class="tool\b)[^>]*data-panel="([A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/button>/g)];
const unique=new Set();
for(const [,id,body] of cards){
 if(unique.has(id)||id==='membership')continue;
 unique.add(id);
 const title=(body.match(/<b>([^<]+)<\/b>/)||[])[1]||id;
 const description=(body.match(/<small>([^<]+)<\/small>/)||[])[1]||'Gunakan alat ARYANZZ';
 const props={title,intro:'Buka '+title,input:description,action:'Tekan proses, periksa, lalu simpan hasil',audioSrc:''};
 const out=path.join(dir,id+'.mp4');
 try{
  execFileSync('npx',['remotion','render','src/index.ts','ToolTutorial',out,'--props='+JSON.stringify(props),
   '--log=error'],{cwd:path.resolve(root,'remotion-tutorials'),stdio:'inherit',timeout:150000});
  console.log('Rendered',id);
 }catch(error){console.error('Render gagal untuk',id,':',error.message);process.exitCode=1;}
}
console.log('Total template panel:',unique.size,'| Gunakan audioSrc untuk voiceover tiap video.');
