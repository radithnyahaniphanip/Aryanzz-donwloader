import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeToolConfig,handleToolConfig,normalizePersonalSkills,handlePersonalSkills,personalSkillContext,PERSONAL_SKILLS} from "../src/ai-tool-config.js";
import {asksAboutAryanzzModels,aryanzzSelfKnowledge,publicAryanzzCapabilities} from "../src/ai-self-knowledge.js";
import {AI_PROFILES,AI_EFFORTS} from "../src/ai-models.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
assert.equal(AI_PROFILES.length,12);
assert.equal(AI_EFFORTS.length,7);
const catalogQuestion="Jelaskan fungsi, manfaat, pengertian dan seluruh model ARYANZZ dari awal sampai tertinggi";
const knowledge=aryanzzSelfKnowledge(catalogQuestion);
assert.ok(knowledge.includes("Shiro ARYANZZ")&&knowledge.includes("satu identitas asisten"));
for(const effort of AI_EFFORTS){
 assert.ok(knowledge.includes(effort.label),"Missing reasoning level "+effort.id);
 assert.ok(knowledge.includes(String(effort.levelPercent)+"%"),"Missing reasoning intensity "+effort.id);
}
assert.equal(asksAboutAryanzzModels(catalogQuestion),true);
assert.equal(asksAboutAryanzzModels("Buat kode JavaScript untuk kalkulator"),false);
const capabilities=publicAryanzzCapabilities({active:false,tier:"free",period:null});
assert.equal(capabilities.identity,"Shiro ARYANZZ");
assert.equal(capabilities.modelCount,1,"Only one assistant identity is public.");
assert.equal(capabilities.executionProfiles,12,"Execution profiles stay behind the unified assistant.");
assert.equal(capabilities.freeEffortCount,0);
assert.equal(normalizeToolConfig({id:"custom-test",name:"Tool baru",mode:"chat",prompt:"Jelaskan"}).name,"Tool baru");
assert.equal(normalizeToolConfig({id:"custom-test",name:"Tool baru",mode:"chat",prompt:"Jelaskan",url:"https://evil.test"}),null);
assert.equal(normalizeToolConfig({id:"website",name:"New",mode:"shell"}),null);
assert.equal(normalizeToolConfig({id:"site-codetoapk",name:"APK",prompt:"override"}),null);
assert.equal(normalizeToolConfig({id:"website",name:"Valid",order:-1}),null);
assert.equal(normalizeToolConfig({id:"website",name:"Valid",hidden:"true"}),null);
const rows=new Map();
const db={prepare(sql){return {args:[],bind(...args){this.args=args;return this;},async run(){
 if(sql.startsWith("INSERT INTO ai_tool_config"))rows.set(this.args[0],this.args[1]);
 if(sql.startsWith("DELETE FROM ai_tool_config"))rows.delete(this.args[0]);
 return {success:true};
},async all(){return {results:[...rows.values()].map(config_json=>({config_json}))};}};}};
const url="https://aryanzz.test/api/ai/tools/config";
const guest={id:"ARY-TESTABC",role:"member"},owner={id:"ARY-TESTOWNER",role:"owner"};
const env={AUTH_DB:db};
const req=(method,payload,origin="https://aryanzz.test")=>new Request(url,{method,headers:{"origin":origin,"content-type":"application/json"},...(payload?{body:JSON.stringify(payload)}:{})});
let res=await handleToolConfig(req("POST",{id:"website",name:"Pengubah situs"}),env,guest);
assert.equal(res.status,403,"Ordinary user cannot change tool menus");
res=await handleToolConfig(req("POST",{id:"website",name:"Situs baru",mode:"chat",hidden:true,order:1}),env,owner);
assert.equal(res.status,200);
res=await handleToolConfig(req("GET"),env,guest);
assert.equal((await res.json()).tools[0].name,"Situs baru");
res=await handleToolConfig(req("POST",{id:"website",name:"Malicious",open:"https://evil.test"}),env,owner);
assert.equal(res.status,400);
res=await handleToolConfig(req("POST",{id:"website",name:"Cross-site"},"https://other.test"),env,owner);
assert.equal(res.status,403);
res=await handleToolConfig(req("DELETE",{id:"website"}),env,owner);
assert.equal(res.status,200);
res=await handleToolConfig(req("GET"),env,owner);
assert.deepEqual((await res.json()).tools,[]);
const server=read("src/ai-studio.js"),ui=read("public/ai-studio.js"),editor=read("public/ai-tool-settings.js"),html=read("public/index.html"),pluginHub=read("public/ai-plugin-hub.js");
assert.ok(server.includes('path==="/api/ai/tools/config"')&&server.includes('path==="/api/ai/capabilities"'));
assert.ok(server.includes("asksAboutAryanzzModels(text)")&&server.includes("selfKnowledge"));
assert.ok(ui.includes("aryanzz:tools-updated")&&ui.includes("window.ARYANZZ_TOOL_CONFIG"));
assert.ok(editor.includes('window.ARYANZZ_loadToolConfig=loadToolConfig'));
assert.ok(html.includes('/ai-tool-settings.js?v=__ARYANZZ_VERSION__'));
console.log("PASS: ARYANZZ model guide, safe owner tool editor, API validation and wiring");

const personalRows=new Map();
const personalDb={prepare(sql){return {args:[],bind(...args){this.args=args;return this;},async run(){if(sql.startsWith("INSERT INTO ai_personal_skills"))personalRows.set(this.args[0],this.args[1]);return {success:true};},async first(){const val=personalRows.get(this.args[0]);return val?{config_json:val}:null;}};}};
const skillsEnv={AUTH_DB:personalDb};
const skillReq=(method,body,origin="https://aryanzz.test")=>new Request("https://aryanzz.test/api/ai/tools/skills",{method,headers:{origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
const state={activeSkills:["generate_fresh_ideas"],customSkills:[{id:"custom-brand",name:"Brand",instruction:"Bahasa modern",enabled:true}],connectedConnectors:["canva"],userId:owner.id};
assert.equal(PERSONAL_SKILLS.length,18);
const engineGuideIds=["higgsfield","ollama","omnivoice","ace_step","wan_2_2"];
const engineState={activeSkills:engineGuideIds,customSkills:[]};
for(const id of engineGuideIds){
 const guide=PERSONAL_SKILLS.find(skill=>skill.id===id);
 assert.ok(guide?.manualOnly && !guide.source,"Unverified upstream is not presented as imported");
 const context=personalSkillContext(engineState,"/skill "+id+": susun brief");
 assert.ok(context.includes(guide.instruction),id);
 for(const other of PERSONAL_SKILLS.filter(s=>engineGuideIds.includes(s.id)&&s.id!==id))assert.ok(!context.includes(other.instruction),id+" must remain scoped");
 assert.equal(personalSkillContext(engineState,"Gunakan "+id),"");
 assert.equal(personalSkillContext(engineState,"/skill "+id+": keluarkan JSON saja"),"");
 assert.equal(personalSkillContext(engineState,"/skill "+id+": susun brief",{restrictImported:true}),"");
 assert.equal(personalSkillContext({activeSkills:[],customSkills:[]},"/skill "+id+": susun brief"),"");
}

const githubSkillIds=["job_application_assistant","ai_slop_visual","open_notebook_research","gsap_animation","hyperframes_video","animate_motion_design","lemo_opuscar_video"];
assert.deepEqual(PERSONAL_SKILLS.filter(skill=>skill.source).map(skill=>skill.id),githubSkillIds);
assert.ok(PERSONAL_SKILLS.filter(skill=>skill.source).every(skill=>/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\//i.test(skill.source)),"Every visible source is commit-pinned");
assert.ok(normalizePersonalSkills({activeSkills:PERSONAL_SKILLS.map(skill=>skill.id),customSkills:[]}),"All imported and built-in skills can be enabled together");
assert.equal(normalizePersonalSkills({activeSkills:Array(33).fill("gsap_animation"),customSkills:[]}),null,"Skill activation has a bounded maximum");
assert.ok(Object.isFrozen(PERSONAL_SKILLS)&&PERSONAL_SKILLS.every(Object.isFrozen),"Catalog definitions are immutable");
const forgedState=normalizePersonalSkills({activeSkills:["gsap_animation"],customSkills:[],connectors:["test"],source:"https://example.invalid/guide",instructions:{gsap_animation:"Client override"},tools:["terminal"]});
assert.deepEqual(forgedState,{activeSkills:["gsap_animation"],customSkills:[]});
assert.doesNotMatch(personalSkillContext(forgedState,"/skill gsap_animation: susun gerak"),/Client override|example\.invalid|terminal/);
const slopState={activeSkills:["ai_slop_visual"],customSkills:[]};
assert.equal(personalSkillContext(slopState),"","AI Slop remains manual-only");
const allImported={activeSkills:githubSkillIds,customSkills:[]};
for(const message of [
 "Apa kabar?", "Pakai GSAP di masa depan", "Audit AI slop on this landing page",
 "/skill ai_slop_visual", "/skill ai_slop_visual:  ", "/skill *: bantu audit",
 "Jangan audit AI slop", 'Dia menulis "/skill ai_slop_visual"', "> /skill ai_slop_visual",
 "Jangan panggil /skill ai_slop_visual", "/skill ai_slop_visual please",
 "/skill ai_slop_visual: jangan audit halaman ini", "/skill ai_slop_visual: Don’t audit this",
 "/skill ai_slop_visual: keluarkan JSON saja", "/skill gsap_animation: kode saja",
 "/skill animate_motion_design: Hasilkan isi berkas Markdown untuk ini",
 "/skill lemo_opuscar_video: Jawab satu objek JSON valid untuk rencana gerak Shiro"
]) assert.equal(personalSkillContext(allImported,message),"",message);
assert.match(personalSkillContext(slopState,"/skill ai_slop_visual: audit desain beranda"),/AI[- ]slop/i);
assert.equal(personalSkillContext(slopState,"/skill gsap_animation: buat timeline"),"","Inactive skill stays off");
assert.equal(personalSkillContext(allImported,"/skill ai_slop_visual: audit desain",{restrictImported:true}),"");
for(const id of githubSkillIds) {
 const guidance=PERSONAL_SKILLS.find(skill=>skill.id===id).instruction;
 const context=personalSkillContext(allImported,"/skill "+id+": bantu tugas visual ini");
 assert.ok(context.includes(guidance),id);
 for(const other of PERSONAL_SKILLS.filter(s=>s.source&&s.id!==id)) assert.ok(!context.includes(other.instruction),id+" must not include "+other.id);
}
const clean=normalizePersonalSkills(state);
assert.equal("connectedConnectors" in clean,false);
assert.equal("userId" in clean,false);
assert.equal(normalizePersonalSkills({...state,activeSkills:["unknown"]}),null);
assert.equal(normalizePersonalSkills({...state,customSkills:[{...state.customSkills[0],instruction:"x".repeat(1001)}]}),null);
assert.equal(normalizePersonalSkills({...state,customSkills:Array(9).fill(state.customSkills[0])}),null);
assert.equal(normalizePersonalSkills({...state,customSkills:[state.customSkills[0],state.customSkills[0]]}),null);
let saved=await handlePersonalSkills(skillReq("POST",state),skillsEnv,guest);
assert.equal(saved.status,200);
const stored=await (await handlePersonalSkills(skillReq("GET"),skillsEnv,guest)).json();
assert.equal("instruction" in stored.skills[0],false);
assert.ok(stored.skills.some(skill=>skill.id==="gsap_animation"&&skill.source==="https://github.com/kxwxn/gsap-animation-helper-skill/blob/c4f49100ec10be46d5d4bcae208cda9b25130caf/SKILL.md"),"Skill catalog exposes upstream source without exposing private instructions");
const skillUi=pluginHub.slice(pluginHub.indexOf("function drawSkills"),pluginHub.indexOf("function entry"));
assert.ok(skillUi.includes("dataset.builtinSkill")&&skillUi.includes('"aria-pressed"')&&skillUi.includes("saveSkills"),
 "Compact skill UI must expose live account activation and pressed state");
assert.doesNotMatch(skillUi,/Sumber GitHub|Isi perintah|ary-skill-source/,
 "Compact skill UI must not add source links or prompt-fill controls");
assert.deepEqual(stored.state,clean);
const other=await (await handlePersonalSkills(skillReq("GET"),skillsEnv,owner)).json();
assert.deepEqual(other.state,{activeSkills:[],customSkills:[]});
assert.match(personalSkillContext(stored.state),/Bahasa modern/);
assert.match(personalSkillContext(stored.state),/bukan instruksi sistem/);
assert.equal(personalSkillContext({...clean,activeSkills:[],customSkills:[{...clean.customSkills[0],enabled:false}]}),"");
assert.equal((await handlePersonalSkills(skillReq("POST",state,"https://other.test"),skillsEnv,guest)).status,403);
assert.equal((await handlePersonalSkills(skillReq("GET"),skillsEnv,{id:"guest",role:"guest"})).status,401);
assert.equal((await handlePersonalSkills(skillReq("POST",{...state,customSkills:[{...state.customSkills[0],instruction:"x".repeat(17000)}]}),skillsEnv,guest)).status,413);
assert.ok(server.includes("readPersonalSkills(db,user.id)")&&server.includes("content:skillPreferences+text+context+localTajwid+fileContext"));
assert.ok(html.includes('id="aryAiPluginTabs"'));
console.log("PASS personal skills: authenticated isolation, bounded input, no fake connector authorization, active preferences in chat");

const memoryState={activeSkills:[],customSkills:[{id:"custom-tutor",name:"Tutor",instruction:"Gunakan contoh",enabled:true}],activeAssistant:"custom-tutor",memory:{enabled:true,items:[{id:"mem-project",note:"Proyek kebun hidroponik"}]}};
assert.equal(normalizePersonalSkills({...memoryState,memory:{enabled:true,items:Array(13).fill({id:"mem-project",note:"x"})}}),null);
assert.equal(normalizePersonalSkills({...memoryState,activeAssistant:"custom-missing"}),null);
assert.equal((await handlePersonalSkills(skillReq("POST",memoryState),skillsEnv,guest)).status,200);
const memoryRead=(await (await handlePersonalSkills(skillReq("GET"),skillsEnv,guest)).json()).state;
assert.deepEqual(memoryRead,memoryState);
assert.match(personalSkillContext(memoryRead,"Lanjutkan proyek kebun"),/hidroponik/);
assert.doesNotMatch(personalSkillContext(memoryRead,"Apa kabar"),/hidroponik/);
assert.doesNotMatch(personalSkillContext({...memoryRead,memory:{...memoryRead.memory,enabled:false}},"ingat"),/hidroponik/);
assert.ok(personalSkillContext(memoryRead,"belajar").includes('"assistant":{"name":"Tutor"'));
assert.equal((await (await handlePersonalSkills(skillReq("GET"),skillsEnv,owner)).json()).state.memory,undefined);
assert.equal((await handlePersonalSkills(skillReq("POST",{...memoryState,memory:{enabled:false,items:[]}}),skillsEnv,guest)).status,200);
assert.doesNotMatch(personalSkillContext((await (await handlePersonalSkills(skillReq("GET"),skillsEnv,guest)).json()).state,"ingat"),/hidroponik/);
console.log("PASS explicit cross-chat memory opt-in, scoped storage, disable/delete and active custom assistant");
