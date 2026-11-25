import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DEFENSIVE_SECURITY_TOOLS,runDefensiveSecurityTool,runDefensiveSecurityCommand} from "../src/ai-defensive-security.js";
const payment=runDefensiveSecurityTool("payment_fraud_audit",{transactions:[
 {id:"a",merchant:"shop",amount:6000000,timestamp:"2026-11-25T10:00:00Z"},
 {id:"a",merchant:"shop",amount:6000000,timestamp:"2026-11-25T10:01:00Z"}
]});
assert.equal(payment.facts.transactionsReviewed,2);
assert.ok(payment.findings.some(x=>/ID transaksi berulang/.test(x.message)));
const takeover=runDefensiveSecurityTool("account_takeover_audit",{events:[
 ...Array.from({length:5},()=>({account:"user1",type:"failed_login"})),
 {account:"user1",type:"login_success"}
]});
assert.ok(takeover.findings.some(x=>x.severity==="high"));
const sim=runDefensiveSecurityTool("sim_swap_risk_audit",{signals:{unexpectedOtp:true,suddenSignalLoss:true}});
assert.equal(sim.risk,"SEDANG");
const brute=runDefensiveSecurityTool("bruteforce_simulation",{attempts:12,threshold:5,windowSeconds:300});
assert.equal(brute.facts.blocked,true);
assert.equal(brute.facts.blockedAtAttempt,6);
const key=runDefensiveSecurityTool("keylogger_exposure_audit",{extensions:[{name:"unknown",permissions:["<all_urls>","clipboardRead"]}]});
assert.equal(key.facts.flagged,1);
const network=runDefensiveSecurityTool("network_posture_audit",{ports:[{port:3389,public:true},{port:443,public:true}]});
assert.equal(network.facts.knownSensitivePortsExposed,1);
const persistence=runDefensiveSecurityTool("persistence_indicator_audit",{startupEntries:["C:\\Users\\x\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Startup\\bad.exe"]});
assert.equal(persistence.facts.flagged,1);
const worm=runDefensiveSecurityTool("worm_spread_simulation",{population:100,initialCompromised:1,contactsPerRound:3,rounds:4});
assert.equal(worm.facts.realDevicesContacted,false);
const exfil=runDefensiveSecurityTool("exfiltration_risk_audit",{transfers:[{bytes:60000000,destinationTrusted:false,sensitiveData:true}]});
assert.equal(exfil.facts.dataSent,false);
const phishing=runDefensiveSecurityTool("phishing_url_audit",{url:"http://192.168.1.1/login"});
assert.ok(phishing.findings.length>=2);
assert.equal(runDefensiveSecurityCommand("halo"),null);
assert.match(runDefensiveSecurityCommand("/security help").answer,/Defensive Security Lab/);
assert.match(runDefensiveSecurityCommand('/security bruteforce_simulation {"attempts":9,"threshold":5}').answer,/memblokir/);
assert.match(runDefensiveSecurityCommand("/security unknown {}").answer,/Modul tidak dikenal/);
const source=readFileSync(new URL("../src/ai-defensive-security.js",import.meta.url),"utf8");
for(const forbidden of ["localStorage","addEventListener","fetch(","XMLHttpRequest","child_process","spawn(","eval(","new Function","process.env"])
 assert.equal(source.includes(forbidden),false,"Defensive module must not contain "+forbidden);
const studio=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
assert.ok(studio.includes("runDefensiveSecurityCommand"));
assert.ok(studio.includes("securityCommand?.answer"));
const brain=readFileSync(new URL("../src/ai-tool-brain.js",import.meta.url),"utf8");
assert.ok(brain.includes("Defensive Security Lab"));
assert.equal(DEFENSIVE_SECURITY_TOOLS.length,10);
console.log("ARYANZZ Defensive Security Lab: 10 bounded local audit/simulation tools and chat dispatcher passed.");
