import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const normal = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const report = {query:'Tabola Bale', catalogue:'unverified', audius:'unverified', fullTrack:'unverified'};
const get = async url => { const r=await fetch(url,{signal:AbortSignal.timeout(20000)}); if(!r.ok) throw Error('HTTP '+r.status); return r.json(); };
const eligible = x => x && (x.is_streamable ?? x.isStreamable)===true && !(x.is_stream_gated ?? x.isStreamGated) && !(x.is_unlisted ?? x.isUnlisted) && !x.is_private && !x.is_delete && !x.is_cover && !x.allowed_api_keys?.length && !Object.keys(x.stream_conditions || {}).length;
try {
  const apple=await get('https://itunes.apple.com/search?term=Tabola%20Bale&entity=song&country=id&limit=25');
  const ref=apple.results?.find(x=>normal(x.trackName)==='tabola bale' && x.artistName && x.trackTimeMillis>0);
  report.catalogue=ref ? {title:ref.trackName,artist:ref.artistName,durationMs:ref.trackTimeMillis} : 'no exact match';
  const q=ref ? ref.trackName+' '+ref.artistName : report.query;
  const audio=await get('https://api.audius.co/v1/tracks/search?limit=100&sort_method=relevant&app_name=Velora&query='+encodeURIComponent(q));
  const matches=(audio.data || []).filter(x=>eligible(x)&&normal(x.title)==='tabola bale'&&(!ref||normal(x.user?.name)===normal(ref.artistName)&&Math.abs(x.duration*1000-ref.trackTimeMillis)<=12000));
  report.audius={returned:audio.data?.length||0,matchingPublicStreams:matches.length};
  for(const x of matches.slice(0,3)){
    const res=await fetch('https://api.audius.co/v1/tracks/'+encodeURIComponent(x.id)+'/stream?app_name=Velora',{headers:{Range:'bytes=0-63'},signal:AbortSignal.timeout(15000)});
    const mime=res.headers.get('content-type')||'';
    if(res.body)await res.body.cancel();
    if(res.ok&&mime.startsWith('audio/')) {report.fullTrack='provider audio response verified; full device playback not tested';break;}
  }
  if(!matches.length)report.fullTrack='no matching public Audius recording';
} catch(e){report.error=String(e.message).slice(0,200);}
mkdirSync('velora-live-report',{recursive:true});
writeFileSync('velora-live-report/tabola-bale.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
assert.ok(!report.error,'Live provider request failed; see diagnostic report');
