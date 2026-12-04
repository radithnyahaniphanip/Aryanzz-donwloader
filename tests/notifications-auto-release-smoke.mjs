import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
const root=mkdtempSync(join(tmpdir(),"aryanzz-notif-"));
const original=process.cwd();
function git(...args){return execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]})}
try{
 mkdirSync(join(root,"public"));mkdirSync(join(root,"src"));mkdirSync(join(root,"tests"));
 writeFileSync(join(root,"public","release-notes.json"),JSON.stringify({
   release:"V2",date:"2026-11-22",notes:[{id:"v2-20261122-curated-test",type:"update",title:"Catatan resmi",body:"Ringkasan fitur"}]
 }));
 git("init","-q");git("config","user.name","ARYANZZ QA");git("config","user.email","qa@aryanzz.local");
 writeFileSync(join(root,"public","app.js"),"// new user-facing audio feature\n");
 git("add",".");git("commit","-qm","Add audio MP3 download controls");
 writeFileSync(join(root,"tests","not-a-release.mjs"),"// tests only\n");
 git("add",".");git("commit","-qm","Test download controls regression only");
 writeFileSync(join(root,"src","index.js"),"// fix mobile card overflow\n");
 git("add",".");git("commit","-qm","Fix audio result overflow on mobile");
 process.chdir(root);
 const {buildReleaseNotes}=await import("../scripts/build-release-notes.mjs");
 const result=buildReleaseNotes();
 assert.equal(result.notes[0].type,"fix");
 assert.equal(result.notes[1].type,"feature");
 assert.equal(result.notes[2].title,"Catatan resmi");
 assert.match(result.notes[0].details[0],/^(Ditambahkan|Diperbaiki|Diperbarui): /);
 assert.match(result.notes[1].details[0],/^(Ditambahkan|Diperbaiki|Diperbarui): /);
 assert.match(result.notes[0].details[1],/^Fitur terdampak: /);
 assert.ok(!/ · [a-f0-9]{6}$/.test(result.notes[0].title),"Notification titles must not leak git hashes");
 assert.notEqual(result.notes[0].details[0],result.notes[1].details[0],
   "Different changed modules must produce different release details");
 assert.match(result.notes[0].body,/^(Perbaikan|Pembaruan|Pencarian|Pemutar|Tautan)/);
 assert.equal(result.notes.filter(note=>note.automatic).length,2,
   "Only real changes to product files are included, not test-only commits");
 assert.match(result.notes[0].id,/^v2-auto-[0-9a-f]{16}$/);
 assert.match(result.notes[0].date,/^\d{4}-\d{2}-\d{2}$/);
 const last=result.notes.map(note=>note.id);
 const second=buildReleaseNotes();
 assert.deepEqual(second.notes.map(note=>note.id),last,"Rebuild must preserve IDs and avoid duplicate badges");
 assert.equal(new Set(last).size,last.length);
}finally{
 process.chdir(original);rmSync(root,{recursive:true,force:true});
}
const notifications=readFileSync(new URL("../public/notifications.js",import.meta.url),"utf8");
assert.ok(notifications.includes("data.generatedAt||data.date")&&notifications.includes("date:String(data.date||"),"Release digest uses actual deployed feed date");
assert.ok(notifications.includes("NOTIFICATION_TTL_MS=30*24*60*60*1000"),"Release history remains available for 30 days, not 20 minutes");
assert.ok(!notifications.includes('countdown.className="ary-notif-countdown"'),"No noisy auto-delete countdown in notifications");
assert.ok(notifications.includes("pruneExpired()"),"Expired local messages are deleted");
assert.ok(notifications.includes('window.addEventListener("focus"'),"Open browser tabs refresh release updates");
assert.ok(notifications.includes('10*60*1000'),"Long-lived tabs check for published changes");
assert.ok(notifications.includes('badge.hidden=!enabled()||!n'),"Unread count respects notification privacy toggle");
const updateManager=readFileSync(new URL("../public/update-manager.js",import.meta.url),"utf8");
assert.ok(updateManager.includes("async function releaseDetailsForVersion(version)"),"Available updates include a concise change summary");
assert.ok(updateManager.includes('window.addEventListener("aryanzz:update-install",event=>'),"Update installation starts only from the notification action");
assert.ok(updateManager.includes('window.addEventListener("load",checkVersion,{once:true})'),"Version checks run after the page loads");
assert.ok(!updateManager.includes("function showNotice(version)"),"No blocking update modal is created");
assert.ok(!updateManager.includes("announcePublishedRelease"),"No separate home-screen release announcement is shown");
assert.ok(!updateManager.includes("aryanzzReleaseAnnouncement"),"No release popup can cover the home screen");
assert.ok(notifications.includes('n.action?.type==="update-install"'),"Notification cards render the update action");
assert.ok(notifications.includes('["update","fix","feature","maintenance"].includes(note.type)'),"Maintenance events are accepted by the notification center");
assert.ok(updateManager.includes("function checkMaintenance(data)"),"Maintenance state is read from the server health endpoint");
assert.ok(updateManager.includes("maintenance-start-")&&updateManager.includes("maintenance-end-"),"Maintenance start and completion are announced once per state transition");
assert.ok(updateManager.includes("ARYANZZ_MAINTENANCE_MODE")===false,"The browser never reads server-only environment variables directly");
assert.ok(notifications.includes("Pasang pembaruan"),"Users can install an update directly from notifications");
assert.ok(notifications.includes('window.dispatchEvent(new CustomEvent("aryanzz:update-install"'),"Notification action triggers the update manager");
assert.ok(notifications.includes('items.some(item=>item.action?.type==="update-install")'),"An actionable update suppresses the duplicate release digest");
assert.ok(notifications.includes('startsWith("v2-update-")'),"The action card replaces an already-created action-less release digest");
assert.ok(notifications.includes('window.addEventListener("aryanzz:update-installed"'),"A successful update removes its stale install action");
assert.ok(notifications.includes('item.action.version===version'),"Only the installed version's action is removed");
const config=readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
assert.ok(config.includes("fetch-depth: 180"),"Deployment has sufficient code history for changelog");
const version=readFileSync(new URL("../scripts/build-version.mjs",import.meta.url),"utf8");
assert.ok(version.includes("buildReleaseNotes();"),"Production build generates release feed before Cloudflare upload");
console.log("ARYANZZ automatic release notifications: real commit feed, stable IDs, no test-only notes, mobile refresh, unread bell PASS");
