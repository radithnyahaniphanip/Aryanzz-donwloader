"""Low-poly procedural 3D CPU renderer. No neural video generation or external assets."""
import argparse,json,math,pathlib
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from render_story import render,FPS,mouth_shape
from materials import draw_material

VERT=np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],dtype=float)
FACES=((0,3,2,1),(4,5,6,7),(0,1,5,4),(3,7,6,2),(0,4,7,3),(1,2,6,5))

def render_frame3d(plan,s,t,w,h,mouth=None):
    canvas=Image.new('RGB',(360,640),'#9bb4c3');d=ImageDraw.Draw(canvas)
    sky={'day':('#356eab','#bfdbe1'),'night':('#14203e','#596f9b'),'sunset':('#934c6a','#f7c194'),'rain':('#4d596b','#a6b6c3')}[s['mood']]
    a,b=[np.array(list(bytes.fromhex(c[1:]))) for c in sky]
    for y in range(640): d.line((0,y,360,y),fill=tuple(int(x) for x in a+(b-a)*y/639))
    angle={'wide':.45,'medium':.4,'close':.32,'pan':.15+t/s['seconds']*.6,'push':.42}[s['camera']]
    dist={'wide':12,'medium':9,'close':6.5,'pan':10,'push':11-3*t/s['seconds']}[s['camera']]
    eye=np.array([math.sin(angle)*dist,4.4,math.cos(angle)*dist]);target=np.array([0,1.3,0]);forward=target-eye;forward/=np.linalg.norm(forward)
    right=np.cross(forward,[0.,1.,0.]);right/=np.linalg.norm(right);up=np.cross(right,forward);basis=np.stack([right,up,forward],axis=1)
    light=np.array([-.5,.85,.65]);light/=np.linalg.norm(light);polys=[]
    def box(center,size,color,rotation=0,material="smooth"):
        v=VERT*np.array(size)/2; c,sn=math.cos(rotation),math.sin(rotation);v=v@np.array([[c,0,-sn],[0,1,0],[sn,0,c]])+np.array(center)
        q=(v-eye)@basis
        if np.any(q[:,2]<.15):return
        xy=np.stack([180+q[:,0]/q[:,2]*440,320-q[:,1]/q[:,2]*440],axis=1)
        base=np.array(list(bytes.fromhex(color[1:])))
        for face in FACES:
            ids=list(face); pts=v[ids];normal=np.cross(pts[1]-pts[0],pts[2]-pts[0]);norm=np.linalg.norm(normal)
            if norm==0:continue
            normal/=norm
            if np.dot(normal,eye-pts[0])<=0:continue
            shade=.42+.58*max(0,float(np.dot(normal,light)));rgb=tuple(np.clip(base*shade,0,255).astype(int));polys.append((float(q[ids,2].mean()),[tuple(x) for x in xy[ids]],rgb,material,int(sum((i+3)*round(float(x)*100) for i,x in enumerate(center)))))
    terrain={'forest':'#658b57','mountain':'#898a94','coast':'#d4b882','city':'#6e7582','room':'#ae8d70','space':'#676b88'}[s['place']]
    # Small tiles avoid near-plane clipping of one enormous ground mesh.
    for gx in range(-4,5):
        for gz in range(-7,3):
            box((gx*2,-.24,gz*2),(2,.4,2),terrain,material="stone")
    for gz in range(-6,3):box((0,-.018,gz*2),(2.1,.04,2),'#bda68c',material='stone')
    rng=np.random.default_rng(6)
    for i in range(8):
        x=(-1 if i%2 else 1)*(2.8+float(rng.random())*2.1);z=-1.0-i*.85
        if s['place']=='forest':
            box((x,.7,z),(.35,1.4,.35),'#77533e',material='wood');box((x,2.0,z),(1.3,1.8,1.3),'#3f7950',.35,material='leaf')
        elif s['place']=='city':
            height=2+float(rng.random())*3;box((x,height/2,z),(1.55,height,1.35),'#8296ad',material='brick')
            for yy in range(1,int(height)):box((x,yy,z+.69),(.7,.26,.03),'#f8da87')
        elif s['place']=='coast':box((x,.35,z),(1.3,.7,1.1),'#ac9f88',i*.4)
        else:box((x,1.1,z),(1.7,2.2,1.7),'#7a828f',i*.35)
    lookup={c['name']:c for c in plan['characters']};moving=s['action'] in ('walk','run');phase=t*(9 if s['action']=='run' else 5)
    for i,name in enumerate(s['cast']):
        ch=lookup[name];x=(i-(len(s['cast'])-1)/2)*1.2;z=(t/s['seconds']-.5)*1.3 if moving else 0; bob=.07*abs(math.sin(phase)) if moving else 0
        box((x,1.05+bob,z),(.55,.7,.33),ch['shirt'],material='fabric');box((x,1.64+bob,z),(.48,.48,.43),ch['skin']);box((x,1.91+bob,z),(.51,.15,.45),ch['hair'])
        for sign in (-1,1):
            swing=sign*.13*math.sin(phase) if moving else 0
            box((x+sign*.14,.34+bob,z+swing),(.19,.65,.21),'#35435c');box((x+sign*.14,.08,z+swing+.08),(.23,.16,.35),'#263245');box((x+sign*.37,1.03+bob,z-swing),(.15,.61,.16),ch['skin']);box((x+sign*.105,1.67+bob,z+.218),(.055,.07,.018),'#202834')
        mw,opening=mouth_shape((mouth or {}).get(name,0));box((x,1.51+bob,z+.218),(.11*mw,.025+.065*opening,.017),'#763c42')
    for _,points,rgb,material,seed in sorted(polys,key=lambda p:p[0],reverse=True):draw_material(d,points,rgb,material,seed)
    if s['effect']=='rain' or s['mood']=='rain':
        for i in range(90):
            x=(i*71+t*32)%360;y=(i*43+t*190)%640;d.line((x,y,x-4,y+13),fill='#c1dbe4')
    words=s['caption'].split();groups=[words[i:i+6] for i in range(0,len(words),6)]
    if groups:
        phrase=' '.join(groups[min(len(groups)-1,int(t/s['seconds']*len(groups)))]);font=ImageFont.truetype('DejaVuSans-Bold.ttf',14);d.rounded_rectangle((9,558,351,621),radius=8,fill='#182434');lines=['']
        for word in phrase.split():
            if d.textlength((lines[-1]+' '+word).strip(),font=font)>320 and lines[-1]:lines.append(word)
            else:lines[-1]=(lines[-1]+' '+word).strip()
        for i,line in enumerate(lines[:3]):d.text((180,566+i*17),line,font=font,anchor='mt',fill='white')
    return canvas.resize((w,h),Image.Resampling.BILINEAR)

if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('storyboard');a.add_argument('output');a.add_argument('--width',type=int,default=360,choices=(360,540,720));args=a.parse_args()
    raw=pathlib.Path(args.storyboard).read_bytes()
    if len(raw)>100000:raise ValueError('Storyboard too large')
    meta=render(json.loads(raw),args.output,args.width,frame_renderer=render_frame3d);print(meta['format']['duration'])
