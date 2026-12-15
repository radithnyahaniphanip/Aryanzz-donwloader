const SUPPORTED=new Set([128,192,256,320]);
const MPEG1_LAYER3_RATES=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
const MPEG1_SAMPLE_RATES=[44100,48000];
const OUTPUT_LIMIT=96*1024*1024;
const TAG_LIMIT=1024*1024;
const startsWith=(bytes,at,a,b,c)=>bytes[at]===a&&bytes[at+1]===b&&bytes[at+2]===c;
const mismatch=message=>{throw new Error("MP3 tidak lolos pemeriksaan: "+message);};

/**
 * Check the exact bytes about to be handed off, not filenames, an encoder
 * argument or provider metadata. This is a bounded MPEG-1 Layer III CBR
 * frame-structure check, not a decoder or a measure of source fidelity.
 * Pair it with a full decode when playable audio must be proved.
 * Pass durationSeconds only for a trusted, measured source duration.
 */
export function verifyExactMp3Output(bytes,{bitrate,sampleRate,durationSeconds,maxBytes=OUTPUT_LIMIT}={}){
 if(!SUPPORTED.has(bitrate))mismatch("bitrate pilihan tidak didukung.");
 if(sampleRate!==undefined&&!MPEG1_SAMPLE_RATES.includes(sampleRate))
  mismatch("sample rate pilihan tidak didukung.");
 if(durationSeconds!==undefined&&(!Number.isFinite(durationSeconds)||durationSeconds<=0))
  mismatch("durasi sumber tidak valid.");
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>OUTPUT_LIMIT||
  !(bytes instanceof Uint8Array)||bytes.byteLength<4||bytes.byteLength>maxBytes)
  mismatch("ukuran file tidak valid.");

 let pos=0,frames=0,actualSampleRate=0,channels=0,reservoirBytes=0;
 // Accept an ordinary leading ID3v2.3/v2.4 tag. App encoders do not emit
 // extension flags or footers; fail closed rather than guess their boundaries.
 if(startsWith(bytes,0,73,68,51)){
  if(bytes.length<10||![3,4].includes(bytes[3])||bytes[4]===255||bytes[5]!==0||
   bytes.subarray(6,10).some(n=>n>127))mismatch("header metadata ID3 tidak valid.");
  const bodyLength=bytes.subarray(6,10).reduce((n,digit)=>n*128+digit,0);
  if(bodyLength>TAG_LIMIT||10+bodyLength>=bytes.length)mismatch("metadata tidak diikuti audio utuh.");
  pos=10+bodyLength;
 }

 while(pos<bytes.length){
  // Optional old ID3 footer is recognized only at a frame boundary.
  if(bytes.length-pos===128&&startsWith(bytes,pos,84,65,71)){pos=bytes.length;break;}
  if(pos+4>bytes.length||bytes[pos]!==255||(bytes[pos+1]&254)!==250)
   mismatch("frame MPEG-1 Layer III terpotong atau tidak berurutan.");
  const frameRate=MPEG1_LAYER3_RATES[bytes[pos+2]>>>4];
  const frameSampleRate=MPEG1_SAMPLE_RATES[(bytes[pos+2]>>>2)&3];
  const frameChannels=(bytes[pos+3]>>>6)===3?1:2;
  if(frameRate!==bitrate)mismatch("bitrate frame berbeda dari pilihan CBR.");
  if(!frameSampleRate||(sampleRate!==undefined&&frameSampleRate!==sampleRate)||
   (actualSampleRate&&frameSampleRate!==actualSampleRate)||
   (channels&&frameChannels!==channels)||(bytes[pos+3]&3)===2)
   mismatch("parameter audio berubah atau tidak valid.");

  const frameLength=Math.floor(144000*frameRate/frameSampleRate)+((bytes[pos+2]>>>1)&1);
  const side=pos+4+((bytes[pos+1]&1)?0:2); // Optional two-byte CRC.
  const sideLength=frameChannels===1?17:32;
  const frameEnd=pos+frameLength;
  if(side+sideLength>=frameEnd||frameEnd>bytes.length)mismatch("frame audio tidak lengkap.");
  const mainDataBegin=(bytes[side]<<1)|(bytes[side+1]>>>7);
  if(mainDataBegin>reservoirBytes)mismatch("frame bergantung pada data audio yang hilang.");
  reservoirBytes=Math.min(511,reservoirBytes+frameEnd-side-sideLength);
  frames++;
  actualSampleRate=frameSampleRate;
  channels=frameChannels;
  pos=frameEnd;
 }

 if(frames<2||pos!==bytes.length)mismatch("tidak ada rangkaian frame audio yang cukup.");
 const measured=frames*1152/actualSampleRate;
 // MPEG frames include encoder delay/padding and possibly an Info frame.
 if(durationSeconds!==undefined&&Math.abs(measured-durationSeconds)>.15)
  mismatch("durasi berbeda dari sumber.");
 return {bitrate,sampleRate:actualSampleRate,channels,durationSeconds:measured,frames};
}
