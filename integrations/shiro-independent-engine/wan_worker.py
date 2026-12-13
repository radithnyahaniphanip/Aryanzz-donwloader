"""Owner-configured Wan 2.2 TI2V-5B worker. No paid API or automatic downloads."""
import argparse,json,os,pathlib,subprocess,sys,tempfile
from fractions import Fraction

def command(repo,checkpoint,prompt,output,frames=121,seed=42,portrait=True,image=None):
    repo=pathlib.Path(repo).resolve(); checkpoint=pathlib.Path(checkpoint).resolve();output=pathlib.Path(output).resolve()
    if not isinstance(prompt,str) or not prompt.strip() or len(prompt)>4000 or '\0' in prompt:raise ValueError('Invalid prompt')
    if type(frames) is not int or not 5<=frames<=121 or (frames-1)%4:raise ValueError('Frames must be 4n+1, between 5 and 121')
    if type(seed) is not int or not 0<=seed<=2**31-1:raise ValueError('Invalid seed')
    if output.suffix.lower()!='.mp4':raise ValueError('MP4 required')
    args=[sys.executable,str(repo/'generate.py'),'--task','ti2v-5B','--size','704*1280' if portrait else '1280*704','--ckpt_dir',str(checkpoint),'--offload_model','True','--convert_model_dtype','--t5_cpu','--frame_num',str(frames),'--base_seed',str(seed),'--save_file',str(output),'--prompt='+prompt]
    if image is not None:
        image=pathlib.Path(image).resolve(strict=True)
        if not image.is_file() or image.suffix.lower() not in ('.png','.jpg','.jpeg'):raise ValueError('Local PNG/JPEG required')
        args+=['--image',str(image)]
    return args

def readiness(repo,checkpoint):
    import importlib.util
    result={'source_present':(pathlib.Path(repo)/'generate.py').is_file(),'checkpoint_present':pathlib.Path(checkpoint).is_dir() and any(pathlib.Path(checkpoint).glob('*.safetensors')),'cuda':False,'vram_gib':0}
    if importlib.util.find_spec('torch'):
        import torch
        result['cuda']=torch.cuda.is_available()
        if result['cuda']:result['vram_gib']=round(torch.cuda.get_device_properties(0).total_memory/2**30,2)
    result['ready']=result['source_present'] and result['checkpoint_present'] and result['cuda'] and result['vram_gib']>=23.5
    return result

def generate(repo,checkpoint,prompt,output,frames=121,seed=42,portrait=True,image=None,timeout=3600):
    status=readiness(repo,checkpoint)
    if not status['ready']:raise RuntimeError('WAN_NOT_READY '+json.dumps(status))
    if type(timeout) is not int or not 60<=timeout<=7200:raise ValueError('Invalid timeout')
    output=pathlib.Path(output).resolve()
    if output.suffix.lower()!='.mp4' or output.exists():raise ValueError('Use a new MP4 output')
    with tempfile.TemporaryDirectory(prefix='wan-shiro-') as tmp:
        artifact=pathlib.Path(tmp)/'scene.mp4';args=command(repo,checkpoint,prompt,artifact,frames,seed,portrait,image)
        # No shell expansion, no prompt extension API, no secrets inherited except
        # owner-approved runtime environment. Run only a reviewed upstream checkout.
        env={k:v for k,v in os.environ.items() if k in ('PATH','HOME','LANG','LC_ALL','LD_LIBRARY_PATH','CUDA_VISIBLE_DEVICES','VIRTUAL_ENV','TMPDIR')}
        env.update({'HF_HUB_OFFLINE':'1','TRANSFORMERS_OFFLINE':'1'})
        subprocess.run(args,cwd=str(pathlib.Path(repo).resolve()),env=env,check=True,timeout=timeout)
        meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(artifact)],timeout=30))
        video=next((s for s in meta['streams'] if s['codec_type']=='video'),None)
        if not video or not video.get('width') or not video.get('height'):raise RuntimeError('No verified video stream')
        duration=Fraction(video.get('duration','0'))
        if duration<=0 or abs(duration-Fraction(frames,24))>Fraction(2,24):raise RuntimeError('Unexpected generated duration')
        with output.open('xb') as dst,artifact.open('rb') as src:
            import shutil
            shutil.copyfileobj(src,dst)
    return {'status':'complete','engine':'wan2.2-ti2v-5b','seconds':float(duration),'width':video['width'],'height':video['height']}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--repo',required=True);p.add_argument('--checkpoint',required=True);p.add_argument('--check',action='store_true');p.add_argument('--prompt');p.add_argument('--output');p.add_argument('--frames',type=int,default=121);p.add_argument('--image');a=p.parse_args()
    if a.check:print(json.dumps(readiness(a.repo,a.checkpoint)))
    elif a.prompt and a.output:print(json.dumps(generate(a.repo,a.checkpoint,a.prompt,a.output,a.frames,image=a.image)))
    else:p.error('Provide --check or --prompt and --output')
