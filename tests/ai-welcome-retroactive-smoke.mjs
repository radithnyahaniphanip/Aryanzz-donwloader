import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {creditBalance} from "../src/ai-enhancements.js";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users (id TEXT PRIMARY KEY,role TEXT,created_at INTEGER)");
const d1={
 prepare(sql){let values=[];const ids=[...sql.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
  const statement=sql.replace(/\?\d+/g,"?");
  const args=()=>ids.length?ids.map(i=>values[i]):values;
  return {bind(...v){values=v;return this;},
   async first(){return db.prepare(statement).get(...args())||null;},
   async all(){return {results:db.prepare(statement).all(...args())};},
   async run(){const r=db.prepare(statement).run(...args());return {meta:{changes:r.changes}};}};
 },
 async batch(statements){
  // Simulate D1 transactional batch while preserving each bound statement.
  db.exec("BEGIN");
  try{const out=[];for(const statement of statements)out.push(await statement.run());db.exec("COMMIT");return out;}
  catch(error){db.exec("ROLLBACK");throw error;}
 }
};
try{
 const early=Date.parse("2023-01-01T00:00:00.000Z");
 for(const [id,role] of [["ARY-OLDUSER01","member"],["ARY-NEWUSER01","member"],["ARY-OLDGUEST1","guest"],["ARY-OWNERQA00","owner"]])
  db.prepare("INSERT INTO auth_users (id,role,created_at) VALUES(?,?,?)").run(id,role,early);
 for(const id of ["ARY-OLDUSER01","ARY-NEWUSER01","ARY-OWNERQA00"]){
  assert.equal(await creditBalance(d1,id),1000,"Activated account must receive the one-time bonus");
  assert.equal(await creditBalance(d1,id),1000,"Refreshing must not duplicate welcome credits");
  assert.equal(db.prepare("SELECT count(*) n FROM ai_credit_ledger WHERE user_id=? AND reason='welcome_once'").get(id).n,1);
 }
 assert.equal(await creditBalance(d1,"ARY-OLDGUEST1"),1000,"Existing visitor IDs receive the one-time prelaunch bonus");
 assert.equal(await creditBalance(d1,"ARY-OLDGUEST1"),1000,"Returning legacy guest never earns duplicate credits");
 db.prepare("UPDATE auth_users SET role='member' WHERE id=?").run("ARY-OLDGUEST1");
 assert.equal(await creditBalance(d1,"ARY-OLDGUEST1"),1000,"Activating a credited legacy guest does not double-grant");
 db.prepare("INSERT INTO auth_users (id,role,created_at) VALUES(?,?,?)").run("ARY-NEWGUEST1","guest",Date.now());
 assert.equal(await creditBalance(d1,"ARY-NEWGUEST1"),0,"Fresh anonymous guest IDs cannot farm bonus credits");
 db.prepare("UPDATE auth_users SET role='member' WHERE id=?").run("ARY-NEWGUEST1");
 assert.equal(await creditBalance(d1,"ARY-NEWGUEST1"),1000,"New visitor receives 1000 upon registration");
 assert.equal(await creditBalance(d1,"ARY-NEWGUEST1"),1000,"Member refresh does not duplicate the grant");
 console.log("PASS: 1,000 welcome credits once for old/new activated accounts and activated legacy guests; anonymous guests receive none");
}finally{db.close();}
