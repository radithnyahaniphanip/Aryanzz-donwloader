import assert from "node:assert/strict";
import {handleMusicAiLyrics} from "../src/music-ai-lyrics.js";
const samples=16000*6;
const wav=Buffer.alloc(44+samples*2);
wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
const phrase="morning lanterns guide our quiet journey home";
const record={trackName:"Synthetic Lantern",artistName:"Fixture Artist",duration:180,plainLyrics:phrase+"\nseparate distant mountains rise beyond the valley",syncedLyrics:""};
const fetcher=async url=>{
  assert.equal(new URL(url).hostname,"lrclib.net");
  return Response.json(new URL(url).pathname.endsWith("/get")?record:[record]);
};
const invoke=async (ip,transcript,body=wav)=>{
  const query=new URLSearchParams({title:record.trackName,artist:record.artistName,durationMs:"180000",positionMs:"20000",source:"local"});
  const req=new Request("https://test.invalid/api/music/lyrics-ai?"+query,{method:"POST",headers:{"content-type":"audio/wav","cf-connecting-ip":ip},body});
  return handleMusicAiLyrics(req,{AI:{run:async(model,input)=>{
    assert.match(model,/whisper/);assert.equal(input.task,"transcribe");assert.equal(input.audio.length,wav.length);
    return {text:transcript,segments:[{start:1,end:5,text:transcript}]};
  }}},{fetcher});
};
let response=await invoke("192.0.2.1",phrase);
assert.equal(response.status,200);
const aligned=await response.json();
assert.equal(aligned.verified,true);assert.equal(aligned.syncMode,"ai-snippet");
assert.match(aligned.syncedLyrics,/\[00:21\.\d{2}\]morning lanterns guide our quiet journey home/);
assert.doesNotMatch(aligned.syncedLyrics,/separate distant mountains/);
response=await invoke("192.0.2.2","unrelated sentence with entirely different words here");
assert.equal(response.status,422);
response=await invoke("192.0.2.3",phrase,Buffer.alloc(44));
assert.equal(response.status,415);
console.log("PASS vocal alignment contracts: WAV validation, reject wrong vocal, timestamp only matched line. Transcription response is mocked; not a real model test.");
