/* Pinned lamejs 1.2.1, same-origin; see next-lame-license.txt. */
importScripts("./next-lame-1.2.1.min.js");
const RATES=[128,192,256,320],HZ=48000;
function quantize(channel,from,len){
 const samples=new Int16Array(len);
 for(let i=0;i<len;i++){
  const v=Math.max(-1,Math.min(1,channel[from+i]));
  samples[i]=v<0?v*32768:v*32767;
 }
 return samples;
}
self.onmessage=({data})=>{
 try{
  const {rate,left,right}=data;
  if(!RATES.includes(rate)||!(left instanceof Float32Array)||!(right instanceof Float32Array)||left.length!==right.length||!left.length||left.length>HZ*180)throw Error("PCM tidak valid.");
  const encoder=new lamejs.Mp3Encoder(2,HZ,rate),parts=[];
  let bytes=0;
  for(let index=0;index<left.length;index+=1152){
   const n=Math.min(1152,left.length-index);
   const part=new Uint8Array(encoder.encodeBuffer(quantize(left,index,n),quantize(right,index,n)));
   if(part.length){parts.push(part);bytes+=part.length;}
   if(index%(1152*64)===0)self.postMessage({progress:index/left.length});
  }
  const tail=new Uint8Array(encoder.flush());
  parts.push(tail);bytes+=tail.length;
  const out=new Uint8Array(bytes);
  let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}
  self.postMessage({bytes:out.buffer},[out.buffer]);
 }catch(error){self.postMessage({error:error?.message||"Encoder gagal."});}
};
