import React from 'react';
import {Composition} from 'remotion';
import {ToolTutorial} from './tutorial';
export const Root:React.FC=()=>(
 <Composition id="ToolTutorial" component={ToolTutorial} width={1080} height={1080}
  fps={30} durationInFrames={450} defaultProps={{
   title:"Pusat Alat ARYANZZ",intro:"Buka Pusat Alat",input:"Pilih file atau isi data",
   action:"Klik Proses, lihat hasil, lalu simpan",audioSrc:""
  }}/>
);
