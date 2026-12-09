import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {runInNewContext} from "node:vm";
import {searchYouTubePlaylists} from "../src/ai-playlist-search.js";
import {musicLookupIntent,mediaActionIntent} from "../src/ai-media-intent.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const client=read("public/ai-media-chat.js");
const server=read("src/ai-studio.js");
const index=read("public/index.html");
const css=read("public/ai-composer-plus.css");
const chat=read("public/ai-studio.js");
const worker=read("src/index.js");
const providerRouter=read("src/aryanzz-provider-router.js");

for(const path of ["public/ai-media-chat.js","public/ai-studio.js","public/ai-composer-plus.js",
 "src/ai-studio.js","src/ai-playlist-search.js","src/ai-media-intent.js","src/index.js","src/ai-enhancements.js"])
 execFileSync(process.execPath,["--check",new URL("../"+path,import.meta.url).pathname],{stdio:"pipe"});

assert.ok(index.includes('src="/ai-media-chat.js?v=__ARYANZZ_VERSION__"'),"media search script must load");
assert.ok(worker.includes('url.pathname==="/api/media/playlist-search"'),"real playlist search endpoint required");
assert.ok(css.includes("ary-ai-plus-breathe")&&css.includes("prefers-reduced-motion"),"idle and accessible motion");
assert.ok(css.includes(".ary-ai-media-finder"),"in-chat result styling required");
assert.ok(chat.includes("event.ctrlKey||event.metaKey"),"Enter must add a newline instead of sending");
assert.ok(chat.includes('window.ARYANZZMediaChat?.attach?.(response,text,data.mediaLookup||null)'),"server-grounded media intent must attach to actual assistant messages");
assert.ok(server.includes('AI_GEMINI_VISION_HTTP_')&&server.includes("inlineData"),"real Gemini image fallback required");
assert.ok(server.includes("await refundFailedAi(charged,reserved)"),"provider error must refund credits");

const context={document:{getElementById:id=>id==="aiStudio"?{}:null},window:{}};
runInNewContext(client,context);
const intent=context.window.ARYANZZMediaChat.intentOf;
assert.equal(intent("aku mau liat playlist windah basudara")?.kind,"playlist");
assert.equal(intent("aku mau liat playlist windah basudara")?.query.toLowerCase(),"windah basudara");
assert.equal(intent("mau setel music yg genre nya : amnesia bisa diplay disini")?.query.toLowerCase(),"amnesia");
assert.equal(intent("putar lagu Tabola Bale")?.query,"Tabola Bale");
assert.equal(intent("cari DJ Tabola Bale")?.kind,"media");
assert.equal(intent("buat musik original jazzy"),null,"song creation must not start media search");
assert.equal(intent("kenapa lagu muncul tiba-tiba saat refresh browser"),null,"Music bug report is not media search intent");
assert.equal(intent("bagaimana cara membuat video dan musik"),null,"Media discussion is not playback intent");
assert.equal(intent("jelaskan makna lagu ini"),null,"Song analysis must not auto-open media");
assert.equal(intent("hai"),null);
assert.equal(intent("cariin lagu dong")?.recommendations,true,"Generic music command must show real recommendations");
assert.equal(intent("setel music dong")?.recommendations,true,"Music request should not result in an unrelated tutorial");
assert.equal(musicLookupIntent("cariin lagu dong")?.recommendations,true);
assert.equal(musicLookupIntent("setel music dong")?.recommendations,true);
assert.equal(musicLookupIntent("Tulus","cariin lagu dong")?.query,"Tulus","Artist followup must resolve previous request");
assert.equal(musicLookupIntent("cariin lagu Tulus")?.query,"Tulus");
assert.equal(musicLookupIntent("kenapa lagu muncul sendiri saat refresh"),null);
assert.equal(musicLookupIntent("buat musik original jazz"),null,"Generation must not trigger music search");
assert.ok(server.includes("mediaLookup,credits:await visibleAiCredits")&&server.includes("spent:0"),"Public music discovery must not debit AI inference credits");
assert.equal(musicLookupIntent("aku mau lagu tulus")?.query.toLowerCase(),"tulus","Natural request should bypass 7-credit generic AI chat");
assert.equal(musicLookupIntent("mau musik Tulus")?.query,"Tulus");
assert.equal(mediaActionIntent("unduh mp3 https://youtu.be/ABCDEFGHIJK")?.format,"mp3");
assert.equal(mediaActionIntent("download mp4 https://www.youtube.com/watch?v=ABCDEFGHIJK")?.format,"mp4");
assert.equal(mediaActionIntent("bagaimana unduh mp3 https://youtu.be/ABCDEFGHIJK"),null,"Explanatory questions must not launch a download");
assert.equal(mediaActionIntent("unduh mp3 https://other.example/file"),null,"Only known public media hosts allowed");
assert.equal(mediaActionIntent("setel musik Tulus"),null,"Playing a song is not a download instruction");
assert.ok(chat.includes('if(data.mediaAction)void window.ARYANZZMediaChat?.execute?.(response,data.mediaAction)'),"Explicit user download prompt triggers real media action");
assert.ok(client.includes('if(button)button.click();'),"Direct prompt uses the exact same button and verification as in-card action");
assert.ok(server.includes('const mediaAction=!file?mediaActionIntent(text):null'),"Server routes explicit download before paid AI inference");

assert.equal(musicLookupIntent("cariin video kucing lucu")?.kind,"video","Video search should route directly from chat");
assert.equal(musicLookupIntent("cari playlist Tulus")?.kind,"playlist","Playlist requests should use the playlist search route");
assert.equal(musicLookupIntent("mau video lucu")?.kind,"video","Natural video requests must not become unrelated chat");
assert.equal(musicLookupIntent("kenapa video saya gagal diunduh"),null,"Error reports are questions, not video search");

assert.equal(musicLookupIntent("Tulus","aku mau lagu dong")?.query,"Tulus");
assert.ok(client.includes('downloadFromCard(item,desiredMode,download,feedback,progressBar,progressLabel,progressWrap)'),"Both download buttons must initiate same-card checks");
assert.ok(client.includes('["audio","↓ Unduh MP3"]')&&client.includes('["video","↓ Unduh MP4"]'),"MP3 and MP4 actions must be visible before a file is available");
assert.ok(client.includes("const direct=verifiedDirectFile(item,mode)")||client.includes("let direct=verifiedDirectFile(item,mode)"),"Direct files must be verified");
assert.ok(client.includes('probe.searchParams.set("probe","1")'),"File signature must be probed before download");
assert.ok(client.includes('document.body.append(link);link.click();link.remove();'),"Authorized downloads go to Chrome without a homepage hop");
assert.ok(!client.includes('window.aryanzzShowPanel("home")'),"Music download must never jump to the homepage");
assert.ok(client.includes('ary-ai-media-featured'),"Featured album-art music card required");
assert.ok(css.includes('ary-ai-music-bars')&&css.includes('aryAiWave'),"Active song card visual animation required");
assert.ok(client.includes('scoreMatch(b,intent.query)-scoreMatch(a,intent.query)'),"Artist results must rank official channels above covers");
assert.ok(client.includes("mp3.downloadSmart({url:item.url},button,feedback,192,report)"),"Song-card MP3 uses the verified direct-source downloader, not a server-side conversion job");
assert.ok(client.includes('progressWrap.hidden=false;progressBar.value=0;'),"MP3 card must show a real 0% progress bar");
assert.ok(client.includes('progressLabel.textContent=value+"%'),"MP3 percentage must come from the downloader progress callback");
assert.ok(css.includes('ary-ai-media-convert-progress')&&css.includes('aria-ai-does-not-exist')===false,"Progress UI styles must be provided");
const audioEngine=read("public/audio-direct-mp3.js");
assert.ok(audioEngine.includes('onProgress({percent:100,stage:"ready"})'),"100% requires an actual ready MP3 job");
assert.ok(audioEngine.includes('onProgress({percent:10,stage:"verifying"})')&&audioEngine.includes('onProgress({percent:100,stage:"ready"})'),"Progress must reflect direct-source verification and completed file readiness, not a third-party job");
assert.ok(!audioEngine.includes("/api/scrapr/")&&!audioEngine.includes("Railway"),"AI media chat MP3 must not depend on a third-party conversion backend");
const chatRoute=server.slice(server.indexOf('if(path==="/api/ai/chat"'),server.indexOf('if(path==="/api/ai/image"'));
assert.ok(chatRoute.includes("chatEntitlementFor(membership)")&&!chatRoute.includes("if(!membership.active&&!membership.testOnly)return reply(membershipRequired(),403)"),
 "Shiro chat must debit Credits without requiring an active membership.");
assert.ok(chatRoute.includes("allowedChatProviders(env,user,chatEntitlement,{creditOnlyChat:true})"),
 "Only Shiro chat opts into the internal provider for credit-only accounts; other surfaces keep the membership gate.");
assert.ok(providerRouter.includes('if(!canUseExternal(user,membership))return creditOnlyChat&&st.aryanzz?["aryanzz"]:[]'),
 "Only explicitly marked Shiro chat requests may use the internal provider without membership.");
assert.ok(chatRoute.includes("allowedChatProviders(env,user,chatEntitlement,{creditOnlyChat:true})"),
 "The chat route must opt into credit-only provider access explicitly.");
assert.ok(providerRouter.includes('const fallbackOrder=["groq","gemini","xai","openrouter","aryanzz","openai","anthropic"]')&&providerRouter.includes('typeof local==="function"?await local()'),
 "When an authorized external provider fails, the orchestrator can recover through the configured internal Workers AI route.");

const invalid=await searchYouTubePlaylists(new Request("https://aryanzz.test/api/media/playlist-search",{
 method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"test-invalid-2026"},
 body:JSON.stringify({query:"x"})
}),{});
assert.equal(invalid.status,400,"empty search rejected without outbound lookup");

const fetchOriginal=globalThis.fetch;
try{
 globalThis.fetch=async()=>new Response(JSON.stringify({items:[{
  id:{playlistId:"PLw1nd4hb4sud4r4"},snippet:{title:"Video Game Windah",
   channelTitle:"Channel Gaming",thumbnails:{medium:{url:"https://i.ytimg.com/vi/abc12345678/mqdefault.jpg"}}}
 }]}),{status:200,headers:{"content-type":"application/json"}});
 const official=await searchYouTubePlaylists(new Request("https://aryanzz.test/api/media/playlist-search",{
  method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"test-api-2026"},
  body:JSON.stringify({query:"Windah Basudara"})
 }),{YOUTUBE_DATA_API_KEY:"test-key"});
 const result=await official.json();
 assert.equal(official.status,200);
 assert.equal(result.verifiedType,"playlist");
 assert.equal(result.results[0].kind,"playlist");
 assert.ok(result.results[0].url.includes("playlist?list="));
 assert.ok(result.results[0].embed.startsWith("https://www.youtube-nocookie.com/embed/videoseries"));

 globalThis.fetch=async()=>new Response(JSON.stringify({contents:{
  playlistRenderer:{playlistId:"PLs1mulated1234",title:{runs:[{text:"Gaming series"}]},
   shortBylineText:{runs:[{text:"Creator"}]},thumbnails:[{thumbnails:[]}]}
 }}),{status:200,headers:{"content-type":"application/json"}});
 const fallback=await searchYouTubePlaylists(new Request("https://aryanzz.test/api/media/playlist-search",{
  method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"test-public-2026"},
  body:JSON.stringify({query:"gaming series"})
 }),{});
 const fallbackResult=await fallback.json();
 assert.equal(fallback.status,200);
 assert.equal(fallbackResult.results[0].title,"Gaming series");
 assert.equal(fallbackResult.provider,"YouTube public search");
}finally{globalThis.fetch=fetchOriginal;}
console.log("PASS: AI adaptive composer, in-chat music/playlist intent and safe official playlist APIs");
