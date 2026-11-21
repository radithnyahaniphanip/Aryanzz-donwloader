import React from 'react';
import {AbsoluteFill,Audio,Easing,interpolate,Sequence,spring,useCurrentFrame,useVideoConfig} from 'remotion';
export type GuideProps={title:string;intro:string;input:string;action:string;audioSrc?:string};
const container:React.CSSProperties={background:'linear-gradient(140deg,#0a0e20,#192c53 70%,#0d1229)',
 color:'#f4f6ff',fontFamily:'Arial,sans-serif',display:'flex',flexDirection:'column',padding:86};
const Scene:React.FC<{title:string;subtitle:string;index:number}>=({title,subtitle,index})=>{
 const frame=useCurrentFrame(),{fps}=useVideoConfig();
 const enter=spring({fps,frame,config:{damping:22,stiffness:110}});
 const glow=interpolate(frame,[0,25,100,150],[.3,1,.6,.3],{extrapolateRight:'clamp'});
 return <AbsoluteFill style={{...container,alignItems:'stretch',justifyContent:'center'}}>
  <div style={{fontSize:25,letterSpacing:5,color:'#92eafb',fontWeight:800,marginBottom:40}}>ARYANZZ · VIDEO PANDUAN</div>
  <div style={{fontSize:29,letterSpacing:2,color:'#bbadff',marginBottom:20}}>LANGKAH {index+1} / 3</div>
  <div style={{border:'3px solid #5ce7ee',borderRadius:32,padding:'58px 50px',
    boxShadow:'0 0 80px rgba(76,197,244,'+glow*.23+')',transform:'scale('+(.95+enter*.05)+')',
    opacity:enter}}>
   <div style={{fontSize:59,fontWeight:900,lineHeight:1.14,overflowWrap:'anywhere'}}>{title}</div>
   <div style={{fontSize:32,color:'#c4d2e6',marginTop:32,lineHeight:1.35}}>{subtitle}</div>
  </div>
  <div style={{fontSize:27,color:'#87d2df',marginTop:62}}>●  ●  ●</div>
 </AbsoluteFill>;
};
export const ToolTutorial:React.FC<GuideProps>=({title,intro,input,action,audioSrc})=>{
 return <AbsoluteFill style={{background:'#0b1021'}}>
  <Sequence from={0} durationInFrames={150}><Scene title={intro} subtitle={'Buka '+title} index={0}/></Sequence>
  <Sequence from={150} durationInFrames={150}><Scene title={input} subtitle="Isi data atau pilih file yang diperlukan" index={1}/></Sequence>
  <Sequence from={300} durationInFrames={150}><Scene title={action} subtitle="Periksa hasil, kemudian simpan" index={2}/></Sequence>
  {audioSrc?<Audio src={audioSrc}/>:null}
 </AbsoluteFill>
};
