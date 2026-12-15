import assert from "node:assert/strict";
import {parsePublicGitHubTarget,readPublicGitHubRepository} from "../src/ai-github-reader.js";

const root=parsePublicGitHubTarget("https://github.com/octocat/Hello-World");
assert.deepEqual(
 {owner:root.owner,repo:root.repo,kind:root.kind,branch:root.branch,path:root.path},
 {owner:"octocat",repo:"Hello-World",kind:"repository",branch:null,path:""}
);
const fileTarget=parsePublicGitHubTarget("https://github.com/octocat/Hello-World/blob/main/src/index.js");
assert.deepEqual(
 {kind:fileTarget.kind,branch:fileTarget.branch,path:fileTarget.path},
 {kind:"file",branch:"main",path:"src/index.js"}
);
const treeTarget=parsePublicGitHubTarget("https://github.com/octocat/Hello-World/tree/main/src");
assert.deepEqual({kind:treeTarget.kind,path:treeTarget.path},{kind:"directory",path:"src"});
for(const url of [
 "http://github.com/octocat/Hello-World",
 "https://github.com.evil.test/octocat/Hello-World",
 "https://user:pass@github.com/octocat/Hello-World",
 "https://github.com/octocat/Hello-World?tab=readme",
 "https://github.com/octocat/Hello-World/issues/1",
 "https://github.com/octocat/Hello-World/blob/main/%2e%2e/secrets",
 "https://github.com/octocat/Hello-World/blob/main/../secrets",
 "https://github.com/octocat/Hello-World/blob/main/src%2Fprivate.js"
])assert.equal(parsePublicGitHubTarget(url),null,"Reject unsupported or unsafe GitHub target: "+url);
console.log("PASS strict GitHub URL allowlist and path validation");

const metadata={
 full_name:"octocat/Hello-World",private:false,visibility:"public",
 description:"Public example repository",default_branch:"main",
 stargazers_count:123,updated_at:"2026-12-01T00:00:00Z",
 html_url:"https://github.com/octocat/Hello-World"
};
const source="export const answer = 42;\n";
const fileBase64=btoa(source);
const calls=[];
const fetchImpl=async(url,init)=>{
 calls.push({url:String(url),init});
 assert.equal(init.method,"GET");
 assert.equal(init.redirect,"error");
 assert.equal(init.headers.authorization,undefined,"No user token or Authorization header may be sent.");
 if(String(url)==="https://api.github.com/repos/octocat/Hello-World")
  return new Response(JSON.stringify(metadata),{status:200});
 if(String(url)==="https://api.github.com/repos/octocat/Hello-World/contents/src/index.js?ref=main")
  return new Response(JSON.stringify({type:"file",encoding:"base64",size:source.length,name:"index.js",content:fileBase64}),{status:200});
 return new Response(JSON.stringify({message:"Not Found"}),{status:404});
};
const inspected=await readPublicGitHubRepository({},
 "https://github.com/octocat/Hello-World/blob/main/src/index.js",{fetchImpl});
assert.equal(inspected.kind,"github-repository");
assert.equal(inspected.title,"octocat/Hello-World");
assert.equal(inspected.url,"https://github.com/octocat/Hello-World/blob/main/src/index.js");
assert.match(inspected.text,/export const answer = 42/);
assert.equal(inspected.defaultBranch,"main");
assert.equal(inspected.stars,123);
assert.equal(calls.length,2);
console.log("PASS public repository metadata and bounded text-file reading use GitHub's read-only API");

const rootCalls=[];
const rootFetch=async(url)=>{
 rootCalls.push(String(url));
 if(String(url)==="https://api.github.com/repos/octocat/Hello-World")
  return new Response(JSON.stringify(metadata),{status:200});
 if(String(url)==="https://api.github.com/repos/octocat/Hello-World/contents?ref=main")
  return new Response(JSON.stringify([
   {name:"README.md",type:"file"},{name:"src",type:"dir"},{name:"package.json",type:"file"}
  ]),{status:200});
 if(String(url)==="https://api.github.com/repos/octocat/Hello-World/readme?ref=main")
  return new Response(JSON.stringify({type:"file",encoding:"base64",size:20,name:"README.md",content:btoa("# Hello World")}),{status:200});
 return new Response("{}",{status:404});
};
const rootRead=await readPublicGitHubRepository({},"https://github.com/octocat/Hello-World",{fetchImpl:rootFetch});
assert.match(rootRead.text,/README \(untrusted repository content\)/);
assert.match(rootRead.text,/- src \(directory\)/);
assert.equal(rootCalls.length,3);
console.log("PASS repository root listing and README retrieval are bounded");

const privateFetch=async()=>new Response(JSON.stringify({...metadata,private:true,visibility:"private"}),{status:200});
await assert.rejects(
 readPublicGitHubRepository({},"https://github.com/octocat/Hello-World",{fetchImpl:privateFetch}),
 error=>error.code==="GITHUB_NOT_PUBLIC"
);
const rateFetch=async()=>new Response("{}",{status:403});
await assert.rejects(
 readPublicGitHubRepository({},"https://github.com/octocat/Hello-World",{fetchImpl:rateFetch}),
 error=>error.code==="GITHUB_RATE_LIMITED"
);
console.log("PASS private repositories and rate-limited GitHub API calls fail closed");


let cancelled=false,reads=0;
const oversized=async()=>new Response(new ReadableStream({
 pull(controller){reads++;controller.enqueue(new Uint8Array(130000));},
 cancel(){cancelled=true;}
}),{status:200});
await assert.rejects(
 readPublicGitHubRepository({},"https://github.com/octocat/Hello-World",{fetchImpl:oversized}),
 error=>error.code==="GITHUB_RESPONSE_TOO_LARGE"
);
assert.equal(cancelled,true,"Oversized streams must be cancelled rather than fully buffered.");
assert.ok(reads<=4,"Reader must stop when the byte budget is exceeded.");
console.log("PASS GitHub response byte limit is enforced while reading the stream");
