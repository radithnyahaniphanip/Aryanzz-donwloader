"""Deterministic 2D storyboard renderer. No external URLs or generated code execution."""
import argparse, json, math, pathlib, re, subprocess, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FPS, RATE = 24, 24000
COLORS = re.compile(r'^#[0-9a-fA-F]{6}$')
SFX = {'rain','wind','thunder','steps','water','whoosh','impact','chime','birds','fire'}

def validate(p):
    assert isinstance(p, dict) and isinstance(p.get('title'),str) and 0<len(p['title'])<=100
    chars=p['characters']; scenes=p['scenes']
    assert isinstance(chars,list) and 1<=len(chars)<=4 and isinstance(scenes,list) and 1<=len(scenes)<=20
    names=set()
    for c in chars:
        assert isinstance(c['name'],str) and 0<len(c['name'])<=30 and c['name'] not in names
        names.add(c['name'])
        for k in ('skin','shirt','hair'): assert COLORS.fullmatch(c[k])
    total=0
    for s in scenes:
        assert type(s['seconds']) is int and 1<=s['seconds']<=15
        total+=s['seconds']
        assert s['place'] in ('forest','city','coast','mountain','room','space')
        assert s['camera'] in ('wide','medium','close','pan','push') and s['action'] in ('walk','run','talk','look','rest')
        assert s['mood'] in ('day','night','sunset','rain') and s['effect'] in ('none','rain','snow','glow','lightning','dust')
        assert isinstance(s['caption'],str) and len(s['caption'])<=180
        assert isinstance(s['cast'],list) and 1<=len(s['cast'])<=4 and len(set(s['cast']))==len(s['cast']) and all(n in names for n in s['cast'])
        assert isinstance(s.get('sfx',[]),list) and len(s.get('sfx',[]))<=4
        for q in s.get('sfx',[]):
            assert q['kind'] in SFX and type(q['at']) in (int,float) and 0<=q['at']<=1 and type(q['gain']) in (int,float) and 0<=q['gain']<=1
    assert total<=180
    return p

VISEMES={'rest':(.65,0),'closed':(.75,0),'teeth':(1.1,.18),'round':(.55,.75),'wide':(1.25,.35),'open':(.95,1),'neutral':(.85,.2)}
def mouth_shape(value):
    return value if isinstance(value,tuple) else (1,value)

def render_frame(p,s,t,w,h,mouth=None):
    im=Image.new('RGB',(360,640)); d=ImageDraw.Draw(im)
    top,bot={'day':('#4f9fc9','#d8e8b4'),'night':('#111936','#536687'),'sunset':('#a8455c','#ffcf8e'),'rain':('#465775','#a5b5c4')}[s['mood']]
    a,b=tuple(bytes.fromhex(top[1:])),tuple(bytes.fromhex(bot[1:]))
    for y in range(640):
        u=y/639; d.line((0,y,360,y),fill=tuple(int(x+(z-x)*u) for x,z in zip(a,b)))
    place=s['place']; rng=np.random.default_rng(sum(map(ord,place)))
    d.ellipse((255,65,305,115),fill='#fff2bc' if s['mood']!='night' else '#cdd9f6')
    if place in ('forest','mountain','coast'):
        for i in range(7):
            x=i*75-45; peak=int(rng.integers(135,290)); d.polygon([(x-110,430),(x,peak),(x+135,430)],fill=['#496b79','#6b8e8a','#375965'][i%3])
    if place=='forest':
        for i in range(11):
            x=i*37-7; y=int(rng.integers(220,350)); d.rectangle((x-5,y,x+5,475),fill='#5d4737'); d.polygon([(x-29,y+95),(x,y-45),(x+29,y+95)],fill=['#244e42','#37664a','#597f52'][i%3])
    if place=='city':
        for i in range(9):
            x=i*43; y=int(rng.integers(150,340)); d.rectangle((x,y,x+36,470),fill=['#47566d','#687b92','#35455c'][i%3]);
            for yy in range(y+12,450,28):
                for xx in (x+8,x+22): d.rectangle((xx,yy,xx+5,yy+9),fill='#e3c98d')
    if place=='room':
        d.rectangle((0,120,360,450),fill='#c9a891'); d.rectangle((220,160,330,300),fill='#455c80',outline='#efe2c9',width=7); d.rectangle((25,340,125,450),fill='#8c5d4d')
    if place=='space':
        for i in range(85):
            x=int(rng.integers(0,360)); y=int(rng.integers(0,440)); d.ellipse((x,y,x+2,y+2),fill='#e2efff')
        d.ellipse((30,180,180,330),fill='#b28d8b'); d.ellipse((15,235,200,270),outline='#e5c6b0',width=5)
    ground={'forest':'#789668','mountain':'#78777a','coast':'#e8cc96','city':'#667080','room':'#826d62','space':'#555875'}[place]
    d.rectangle((0,448,360,640),fill=ground)
    if place=='coast':
        d.rectangle((0,365,360,448),fill='#3d99ae');
        for i in range(7):
            x=(i*61+int(t*19))%400-20; d.line((x,400+i%3*12,x+30,400+i%3*12),fill='#e0f7ed',width=2)
    d.polygon([(0,640),(135,450),(210,450),(360,640)],fill='#c1af98' if place!='space' else '#70718c')
    lookup={c['name']:c for c in p['characters']}; moving=s['action'] in ('walk','run'); speed=2.8 if s['action']=='run' else 1.6
    for i,name in enumerate(s['cast']):
        c=lookup[name]; x=180+(i-(len(s['cast'])-1)/2)*62+(t/s['seconds']-.5)*42*int(moving); y=455+math.sin(t*speed*math.tau)*3*int(moving)
        leg=math.sin(t*speed*math.tau)*13*int(moving)
        d.ellipse((x-24,y+62,x+24,y+71),fill='#5c6261');d.line((x-8,y+28,x-11-leg,y+65),fill='#29364c',width=11);d.line((x+8,y+28,x+11+leg,y+65),fill='#29364c',width=11)
        d.rounded_rectangle((x-20,y-20,x+20,y+35),radius=9,fill=c['shirt']);d.line((x-15,y-12,x-25+leg/2,y+22),fill=c['skin'],width=9);d.line((x+15,y-12,x+25-leg/2,y+22),fill=c['skin'],width=9)
        d.ellipse((x-23,y-66,x+23,y-19),fill=c['skin']);d.pieslice((x-24,y-70,x+24,y-22),180,360,fill=c['hair']);
        for ex in (-8,8): d.ellipse((x+ex-2,y-45,x+ex+2,y-41),fill='#17202e')
        if mouth is not None and name in mouth:
            mw,mh=mouth_shape(mouth[name]);d.ellipse((x-4*mw,y-33,x+4*mw,y-32+8*mh),fill='#723c3d')
        elif s['action']=='talk' and mouth is None: d.ellipse((x-4,y-33,x+4,y-29+2*abs(math.sin(t*9))),fill='#723c3d')
        else: d.arc((x-6,y-36,x+6,y-27),0,180,fill='#723c3d',width=2)
    zoom={'wide':1,'medium':1.15,'close':1.45,'pan':1.16,'push':1+.22*t/s['seconds']}[s['camera']]
    if zoom>1:
        cw,ch=360/zoom,640/zoom; cx=180+(t/s['seconds']-.5)*40 if s['camera']=='pan' else 180; cy=min(640-ch/2,385); im=im.crop((int(cx-cw/2),int(cy-ch/2),int(cx+cw/2),int(cy+ch/2))).resize((360,640),Image.Resampling.BICUBIC); d=ImageDraw.Draw(im)
    fx=s['effect']
    if fx in ('rain','snow','glow','dust') or s['mood']=='rain':
        for i in range(75):
            x=(i*73+t*31)%360; y=(i*97+t*(150 if fx=='rain' or s['mood']=='rain' else 28))%640
            if fx=='rain' or s['mood']=='rain': d.line((x,y,x-4,y+13),fill='#b8d8e8',width=1)
            else: d.ellipse((x,y,x+2+i%3,y+2+i%3),fill='#fff0c0' if fx in ('glow','dust') else '#ffffff')
    if fx=='lightning' and abs(t-s['seconds']*.6)<.10: d.line([(280,0),(245,80),(271,65),(210,155)],fill='#ffffff',width=3)
    if t<.16 or s['seconds']-t<.16:
        im=Image.blend(Image.new('RGB',im.size,'#121a27'),im,min(1,t/.16,(s['seconds']-t)/.16));d=ImageDraw.Draw(im)
    words=s['caption'].split(); groups=[words[i:i+6] for i in range(0,len(words),6)]; phrase=' '.join(groups[min(len(groups)-1,int(t/s['seconds']*len(groups)))]) if groups else ''
    if phrase:
        font=ImageFont.truetype('DejaVuSans-Bold.ttf',15); d.rounded_rectangle((12,561,348,620),radius=10,fill='#172333');
        lines=[''];
        for word in phrase.split():
            if d.textlength((lines[-1]+' '+word).strip(),font=font)>310 and lines[-1]: lines.append(word)
            else: lines[-1]=(lines[-1]+' '+word).strip()
        for i,line in enumerate(lines[:3]): d.text((180,570+i*17),line,anchor='mt',font=font,fill='white')
    return im.resize((w,h),Image.Resampling.BILINEAR)

def audio(p,path,tracks=None):
    total=sum(s['seconds'] for s in p['scenes']); out=np.zeros(total*RATE,dtype=np.float32); offset=0
    rng=np.random.default_rng(91)
    for i,s in enumerate(p['scenes']):
        n=s['seconds']*RATE; t=np.arange(n)/RATE; root=[130.81,146.83,164.81,110][i%4]; tau=2*np.pi; edge=np.minimum(1,np.minimum(t*6,(s['seconds']-t)*6)); tone=(np.sin(tau*root*t)+.45*np.sin(tau*root*1.5*t))*.035*(.7+.3*np.sin(tau*.5*t)); mix=tone.copy()
        for q in s.get('sfx',[]):
            start=min(n-1,int(q['at']*n)); length=min(n-start,int(2.5*RATE)); u=np.arange(length)/RATE; noise=rng.uniform(-1,1,length); k=q['kind']; env=np.exp(-u*3)
            if k in ('rain','wind','water','fire'): a=noise*.16*(.7+.3*np.sin(tau*(6 if k=='water' else 2)*u))
            elif k=='steps': a=noise*.25*np.exp(-((u*2)%1)*24)
            elif k in ('impact','thunder'): a=(noise*.24+np.sin(tau*40*u)*.18)*env
            elif k=='whoosh': a=noise*.28*np.sin(np.pi*np.minimum(1,u/.8))
            else: a=np.sin(tau*(root*4*u+80*u*u*(k=='birds')))*.15*env
            mix[start:start+length]+=a*q['gain']
        if tracks is not None:
            speech=tracks[i][1]; assert speech.shape==(n,) and np.isfinite(speech).all()
            mix=mix*.42+speech
        out[offset:offset+n]=mix*edge;offset+=n
    with wave.open(str(path),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(RATE);f.writeframes((np.clip(out,-.95,.95)*32767).astype('<i2').tobytes())

def render(p,output,width,tracks=None,frame_renderer=render_frame):
    validate(p); assert width in (360,540,720); height=width*16//9; output=pathlib.Path(output).resolve()
    assert output.suffix.lower()=='.mp4'
    with tempfile.TemporaryDirectory(prefix='shiro-render-') as td:
        wav=pathlib.Path(td)/'mix.wav'; audio(p,wav,tracks); temp=pathlib.Path(td)/'result.mp4'
        cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{width}x{height}','-r',str(FPS),'-i','pipe:0','-i',str(wav),'-c:v','libx264','-preset','ultrafast','-crf','24','-pix_fmt','yuv420p','-threads','2','-c:a','aac','-b:a','96k','-movflags','+faststart','-shortest',str(temp)]
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for i,s in enumerate(p['scenes']):
                for frame in range(s['seconds']*FPS):
                    mouth=None
                    if tracks is not None:
                        speaker,speech=tracks[i][:2]; start=frame*RATE//FPS; window=speech[start:start+RATE//FPS]; rms=float(np.sqrt(np.mean(window*window)))
                        mouth={speaker:min(1,max(0,(rms-.012)*9))} if speaker!='narrator' else {}
                        if speaker!='narrator' and len(tracks[i])>2 and tracks[i][2] is not None:
                            event=next((e for e in reversed(tracks[i][2]) if e['time']<=frame/FPS),None)
                            mouth={speaker:VISEMES.get(event['viseme'] if event else 'rest',VISEMES['rest'])}
                    proc.stdin.write(frame_renderer(p,s,frame/FPS,width,height,mouth).tobytes())
            proc.stdin.close(); assert proc.wait(timeout=120)==0
        finally:
            if proc.poll() is None: proc.kill();proc.wait()
        meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(temp)],timeout=30)); assert {s['codec_name'] for s in meta['streams']} >= {'h264','aac'}
        assert abs(float(meta['format']['duration'])-sum(s['seconds'] for s in p['scenes']))<.2
        output.write_bytes(temp.read_bytes())
    return meta

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('storyboard');ap.add_argument('output');ap.add_argument('--width',type=int,default=360,choices=(360,540,720));a=ap.parse_args()
    raw=pathlib.Path(a.storyboard).read_bytes(); assert len(raw)<=100000
    m=render(json.loads(raw),a.output,a.width);print(json.dumps({'duration':m['format']['duration'],'streams':[s['codec_name'] for s in m['streams']]}))
