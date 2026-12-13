"""eSpeak timed phonemes and basic viseme mapping; process-local, sequential only."""
import ctypes as C
import ctypes.util
import re
import wave

class Id(C.Union):
    _fields_=[('number',C.c_int),('name',C.c_char_p),('string',C.c_char*8)]
class Event(C.Structure):
    _fields_=[('type',C.c_int),('unique_identifier',C.c_uint),('text_position',C.c_int),('length',C.c_int),('audio_position',C.c_int),('sample',C.c_int),('user_data',C.c_void_p),('id',Id)]

def viseme(symbol):
    s=re.sub(r'[ˈˌːˑ]','',symbol).strip()
    if not s or s.startswith('_'):return 'rest'
    if s[0] in 'pbm':return 'closed'
    if s[0] in 'fv':return 'teeth'
    if s[0] in 'uowɔʊ':return 'round'
    if s[0] in 'ieɛɪj':return 'wide'
    if s[0] in 'aɑæɐʌə':return 'open'
    return 'neutral'

def phonemes(text,wav_path=None):
    if not isinstance(text,str) or not text.strip() or len(text)>180:raise ValueError('Invalid text')
    name=ctypes.util.find_library('espeak')
    if not name:raise RuntimeError('libespeak unavailable')
    lib=C.CDLL(name);cbtype=C.CFUNCTYPE(C.c_int,C.POINTER(C.c_short),C.c_int,C.POINTER(Event));events=[];samples=0;chunks=[]
    @cbtype
    def callback(wav,count,ptr):
        nonlocal samples
        samples+=count
        if wav and count>0 and wav_path is not None:chunks.append(C.string_at(wav,count*2))
        if ptr:
            i=0
            while i<10000 and ptr[i].type:
                e=ptr[i]
                if e.type==7:
                    sym=bytes(e.id.string).decode('utf-8','replace');events.append({'time':e.audio_position/1000,'phoneme':sym,'viseme':viseme(sym)})
                i+=1
        return 0
    lib.espeak_Initialize.argtypes=[C.c_int,C.c_int,C.c_char_p,C.c_int];lib.espeak_Initialize.restype=C.c_int
    lib.espeak_SetSynthCallback.argtypes=[cbtype];lib.espeak_SetVoiceByName.argtypes=[C.c_char_p]
    lib.espeak_SetParameter.argtypes=[C.c_int,C.c_int,C.c_int]
    lib.espeak_Synth.argtypes=[C.c_void_p,C.c_size_t,C.c_uint,C.c_int,C.c_uint,C.c_uint,C.POINTER(C.c_uint),C.c_void_p]
    rate=lib.espeak_Initialize(2,0,None,3)
    if rate<=0:raise RuntimeError('eSpeak init failed')
    try:
        lib.espeak_SetSynthCallback(callback)
        if lib.espeak_SetVoiceByName(b'id')!=0 or lib.espeak_SetParameter(1,165,0)!=0:raise RuntimeError('Indonesian voice unavailable')
        raw=text.encode('utf-8')+b'\0';uid=C.c_uint(0)
        if lib.espeak_Synth(raw,len(raw),0,1,0,1,C.byref(uid),None)!=0:raise RuntimeError('Synthesis failed')
        lib.espeak_Synchronize()
    finally:lib.espeak_Terminate()
    if not events or samples<=0:raise RuntimeError('No phoneme events')
    if wav_path is not None:
        with wave.open(str(wav_path),'wb') as f:
            f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(b''.join(chunks))
    return {'duration':samples/rate,'events':events}

if __name__=='__main__':
    import argparse,json
    p=argparse.ArgumentParser();p.add_argument('--text',required=True);p.add_argument('--wav');a=p.parse_args()
    print(json.dumps(phonemes(a.text,a.wav),ensure_ascii=False))
