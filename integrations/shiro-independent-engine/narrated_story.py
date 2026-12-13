"""Trusted batch narration; no shell, network, or user-supplied executable paths."""
import argparse, json, pathlib, shutil, subprocess, tempfile, sys
import numpy as np
from render_story import RATE, validate, render, render_frame

def synthesize(text, seconds, engine, model, work):
    if not isinstance(text,str) or not text.strip() or len(text)>180: raise ValueError('Invalid narration')
    events=None;tempo=1
    if engine=='espeak-phoneme':
        helper=pathlib.Path(__file__).with_name('phoneme_track.py')
        result=json.loads(subprocess.check_output([sys.executable,str(helper),'--text='+text,'--wav',str(work)],timeout=60))
        events=result['events'];cmd=None
    elif engine=='espeak':
        exe=shutil.which('espeak-ng') or shutil.which('espeak')
        if not exe: raise RuntimeError('eSpeak unavailable')
        cmd=[exe,'-v','id','-s','165','-w',str(work),'--stdin']
    elif engine=='piper':
        if not model or not pathlib.Path(model).is_file(): raise ValueError('Owner must configure a licensed local Piper voice')
        cmd=['piper','-m',str(pathlib.Path(model).resolve()),'-f',str(work)]
    else: raise ValueError('Unsupported engine')
    if cmd:subprocess.run(cmd,input=text.encode(),check=True,timeout=60,capture_output=True)
    def decode(tempo=1):
        return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(work),'-af',f'atempo={tempo}','-ar',str(RATE),'-ac','1','-f','f32le','pipe:1'],timeout=30),dtype='<f4').copy()
    pcm=decode(); capacity=int((seconds-.20)*RATE)
    if len(pcm)>capacity:
        tempo=len(pcm)/capacity*1.01
        if tempo>1.35: raise ValueError('Narration too long: extend scene or shorten text')
        pcm=decode(tempo)
    if not len(pcm) or len(pcm)>capacity or not np.isfinite(pcm).all(): raise ValueError('Invalid speech audio')
    peak=float(np.max(np.abs(pcm)))
    if peak<.001: raise ValueError('Silent speech audio')
    out=np.zeros(seconds*RATE,dtype=np.float32); start=int(.1*RATE); out[start:start+len(pcm)]=pcm*(.72/peak)
    if events is not None:return out,[{'time':.1+e['time']/tempo,'viseme':e['viseme']} for e in events]
    return out,None

def narrated_render(plan,output,width,engine='espeak',model=None,frame_renderer=render_frame):
    validate(plan); tracks=[]
    with tempfile.TemporaryDirectory(prefix='shiro-voice-') as folder:
        for i,s in enumerate(plan['scenes']):
            text=s.get('narration',s['caption']); speaker=s.get('speaker','narrator')
            if speaker!='narrator' and speaker not in s['cast']: raise ValueError('Speaker must belong to cast')
            if text=='': tracks.append((speaker,np.zeros(s['seconds']*RATE,dtype=np.float32)));continue
            pcm,events=synthesize(text,s['seconds'],engine,model,pathlib.Path(folder)/f'{i}.wav')
            tracks.append((speaker,pcm,events))
    return render(plan,output,width,tracks,frame_renderer=frame_renderer)

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('storyboard');ap.add_argument('output');ap.add_argument('--width',type=int,default=360,choices=(360,540,720));ap.add_argument('--engine',default='espeak',choices=('espeak','espeak-phoneme','piper'));ap.add_argument('--model');a=ap.parse_args()
    raw=pathlib.Path(a.storyboard).read_bytes()
    if len(raw)>100000: raise ValueError('Storyboard too large')
    m=narrated_render(json.loads(raw),a.output,a.width,a.engine,a.model);print(json.dumps({'duration':m['format']['duration'],'streams':[s['codec_name'] for s in m['streams']]}))
