"""Match output video duration to an uploaded local video track."""
import argparse,json,math,pathlib,subprocess,tempfile
from fractions import Fraction
from render_story import FPS,render,render_frame
from narrated_story import narrated_render

def probe(path):
    path=pathlib.Path(path).resolve(strict=True)
    if not path.is_file() or path.suffix.lower() not in {'.mp4','.mov','.webm','.mkv'}: raise ValueError('Local video file required')
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm','-show_streams','-of','json',str(path)],timeout=30))
    video=next((s for s in data['streams'] if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic')),None)
    if not video: raise ValueError('Missing video track')
    try: duration=Fraction(video['duration_ts'])*Fraction(video['time_base'])
    except (KeyError,ValueError,ZeroDivisionError):
        try: duration=Fraction(video['duration'])
        except (KeyError,ValueError): raise ValueError('Video track duration unavailable; do not guess from container duration')
    if duration<=0: raise ValueError('Invalid duration')
    return duration

def timeline(duration,scenes,max_seconds=1800):
    if type(max_seconds) is not int or not 1<=max_seconds<=7200: raise ValueError('Invalid owner duration limit')
    if duration<=0 or duration>max_seconds: raise ValueError('Reference exceeds configured render capacity; no silent shortening')
    frames=max(1,round(duration*FPS)); seconds=math.ceil(Fraction(frames,FPS)); n=len(scenes)
    if not 1<=n<=seconds or seconds>15*n: raise ValueError(f'Need {math.ceil(seconds/15)}–{seconds} planned scenes')
    weights=[s.get('seconds',0) for s in scenes]
    if any(type(x) is not int or not 1<=x<=15 for x in weights): raise ValueError('Invalid storyboard weights')
    assigned=[1]*n; weight_sum=sum(weights)
    for _ in range(seconds-n):
        i=max((i for i in range(n) if assigned[i]<15),key=lambda i:(Fraction(seconds*weights[i],weight_sum)-assigned[i],-i));assigned[i]+=1
    return frames,[dict(s,seconds=k) for s,k in zip(scenes,assigned)]

def batches(scenes):
    batch=[];total=0
    for s in scenes:
        if batch and (len(batch)>=20 or total+s['seconds']>180): yield batch;batch=[];total=0
        batch.append(s);total+=s['seconds']
    if batch: yield batch

def match(reference,plan,output,width=360,voice=None,model=None,max_seconds=1800,style='2d'):
    if style=='3d':
        from render_scene3d import render_frame3d
        frame_renderer=render_frame3d
    elif style=='2d': frame_renderer=render_frame
    else: raise ValueError('Unknown render style')
    duration=probe(reference);frames,scenes=timeline(duration,plan['scenes'],max_seconds)
    output=pathlib.Path(output).resolve()
    if output.suffix.lower()!='.mp4' or output==pathlib.Path(reference).resolve(): raise ValueError('Choose a separate MP4 output')
    with tempfile.TemporaryDirectory(prefix='shiro-match-') as td:
        work=pathlib.Path(td);lines=[]
        for i,segment in enumerate(batches(scenes)):
            file=work/f'{i:04}.mp4';part=dict(plan,scenes=segment)
            if voice: narrated_render(part,file,width,voice,model,frame_renderer=frame_renderer)
            else: render(part,file,width,frame_renderer=frame_renderer)
            lines.append(f"file '{file.name}'\n")
        listing=work/'segments.txt';listing.write_text(''.join(lines));result=work/'final.mp4'
        subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','1','-i',str(listing),'-t',f'{frames/FPS:.9f}','-r',str(FPS),'-c:v','libx264','-preset','ultrafast','-crf','24','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','-threads','2',str(result)],check=True,timeout=max(120,math.ceil(float(duration))*5))
        actual=probe(result)
        if abs(actual-Fraction(frames,FPS))>Fraction(1,FPS): raise RuntimeError('Output duration verification failed')
        output.write_bytes(result.read_bytes())
    return {'reference_seconds':float(duration),'output_seconds':float(actual),'target_frames':frames,'fps':FPS,'scenes':len(scenes),'segments':sum(1 for _ in batches(scenes))}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('reference');p.add_argument('storyboard');p.add_argument('output');p.add_argument('--width',type=int,default=360,choices=(360,540,720));p.add_argument('--voice',choices=('espeak','espeak-phoneme','piper'));p.add_argument('--model');p.add_argument('--max-seconds',type=int,default=1800);p.add_argument('--style',choices=('2d','3d'),default='2d');a=p.parse_args()
    raw=pathlib.Path(a.storyboard).read_bytes()
    if len(raw)>2_000_000: raise ValueError('Storyboard too large')
    print(json.dumps(match(a.reference,json.loads(raw),a.output,a.width,a.voice,a.model,a.max_seconds,a.style)))
