self.onmessage=async({data})=>{
 try{
  const {Mp3Encoder}=await import("./vendor/lamejs.mjs");
  const {left,right,rate,bitrate}=data;
  if(!(left instanceof Float32Array)||!(right instanceof Float32Array)||left.length!==right.length||left.length===0||
     ![44100,48000].includes(rate)||![128,192,256,320].includes(bitrate))throw Error("Audio atau bitrate tidak valid.");
  const encoder=new Mp3Encoder(2,rate,bitrate),parts=[];
  const quantize=(channel,offset,n)=>{
   const out=new Int16Array(n);
   for(let i=0;i<n;i++){const v=Math.max(-1,Math.min(1,channel[offset+i]));out[i]=v<0?v*32768:v*32767;}
   return out;
  };
  for(let i=0;i<left.length;i+=1152){
   const n=Math.min(1152,left.length-i),out=encoder.encodeBuffer(quantize(left,i,n),quantize(right,i,n));
   if(out.length)parts.push(out);
   if(i%(1152*32)===0)postMessage({progress:i/left.length});
  }
  const tail=encoder.flush();if(tail.length)parts.push(tail);
  const blob=new Blob(parts,{type:"audio/mpeg"});if(blob.size<128)throw Error("Hasil MP3 kosong.");
  postMessage({blob});
 }catch(e){postMessage({error:e.message||"MP3 belum berhasil dibuat."});}
};
