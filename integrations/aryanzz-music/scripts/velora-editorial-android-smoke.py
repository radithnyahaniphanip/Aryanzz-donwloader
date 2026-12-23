#!/usr/bin/env python3
"""Verify the redesigned Velora navigation and native network dashboard."""
import os, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
APP=os.environ.get('VELORA_QA_PACKAGE','app.aryanzz.velora.preview.lirava')
ACTIVITY=APP+'/app.aryanzz.music.MainActivity'
OUTPUT=Path('velora-editorial-results');OUTPUT.mkdir(exist_ok=True)
def adb(*args):
    return subprocess.check_output(['adb',*args],timeout=35)
def tree():
    adb('shell','uiautomator','dump','/sdcard/velora-editorial.xml')
    return ET.fromstring(adb('exec-out','cat','/sdcard/velora-editorial.xml'))
def find(label,timeout=35):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        root=tree()
        for n in root.iter('node'):
            if label in (n.get('text'),n.get('content-desc')) or (n.get('content-desc') or '').startswith(label+'. '):
                return n,root
        time.sleep(.5)
    raise AssertionError('Missing '+label)
def tap(label):
    node,_=find(label)
    x,y,x2,y2=map(int,re.findall(r'\d+',node.get('bounds','')))
    adb('shell','input','tap',str((x+x2)//2),str((y+y2)//2))
def find_scroll(label):
    for _ in range(7):
        try: return find(label,timeout=5)
        except AssertionError: adb('shell','input','swipe','350','1100','350','500','350')
    raise AssertionError('Could not scroll to '+label)
def snap(name):
    (OUTPUT/(name+'.png')).write_bytes(adb('exec-out','screencap','-p'))
def absent(root,labels):
    values={n.get('text') for n in root.iter('node')}
    assert not values.intersection(labels), values.intersection(labels)
adb('shell','am','force-stop',APP)
adb('shell','am','start','-W','-n',ACTIVITY)
tap('Beranda')
_,r=find_scroll('Untuk kamu')
absent(r,{'Tambah musik','＋ Tambah musik','URL stream','Katalog lagu'})
snap('beranda')
adb('logcat','-c')
for _ in range(3):
    adb('shell','input','swipe','510','1550','510','650','340')
    time.sleep(.3)
time.sleep(2)
first_count=adb('logcat','-d','-s','Auralys:I').decode(errors='replace').count('VeloraHomePage user swipe consumed')
assert first_count<=3, 'More Home reloads than user swipes'
time.sleep(3)
after_count=adb('logcat','-d','-s','Auralys:I').decode(errors='replace').count('VeloraHomePage user swipe consumed')
assert after_count<=3, 'Home restoration looped without new gesture'
print('PASS Home scroll requests remain bounded to user swipes',flush=True)
tap('Pustaka')
_,r=find('KOLEKSI PRIBADI')
absent(r,{'Tambah musik','＋ Tambah musik','Tambah URL','URL stream'})
snap('pustaka')
tap('Pengaturan')
# Scroll through settings until network is visible.
for _ in range(6):
    try:
        n,_=find('Wi-Fi & data',timeout=4)
        break
    except AssertionError:
        adb('shell','input','swipe','340','1100','340','500','350')
else: raise AssertionError('Network setting unreachable')
tap('Wi-Fi & data')
find_scroll('Pengukur kecepatan')
snap('jaringan')
find_scroll('Mulai uji jaringan')
print('PASS editorial Home, compact Library and Wi-Fi/data dashboard reachable',flush=True)

# Verify that the Lirik entry opens real preferences directly, not an extra menu.
adb('shell','input','keyevent','4')
tap('Lirik')
find_scroll('Cari lirik online')
find_scroll('Sorot kata')
find_scroll('Sumber lirik')
tap('Sumber lirik')
before,_=find_scroll('LRCLIB')
original=before.get('checked')
assert original in ('true','false')
tap('LRCLIB')
after,_=find('LRCLIB')
assert original!=after.get('checked'), 'Individual source toggle did not change'
adb('shell','input','keyevent','4')
find('Pengaturan lirik')
find_scroll('Sumber lirik')
tap('Sumber lirik')
restored,_=find_scroll('LRCLIB')
assert restored.get('checked')==after.get('checked'), 'Lyrics preference not preserved'
tap('LRCLIB')
adb('shell','input','keyevent','4')
adb('shell','input','keyevent','4')
find('Pengaturan Velora')
print('PASS direct lyrics preferences and settings Back',flush=True)

# Exercise the real update checker while the new build is not yet published.
find_scroll("Pembaruan aplikasi")
tap("Pembaruan aplikasi")
_,r=find("Periksa pembaruan")
absent(r,{"Unduh otomatis","Halaman rilis","Cadangkan data","Pulihkan data"})
snap("pembaruan")
tap("Periksa pembaruan")
_,dialog=find("Versi ini sudah terbaru.",timeout=60)
assert b"Verified direct release manifest version=" in adb("logcat","-d","-s","VeloraUpdate:I"), "Direct manifest channel was not used"
# Dismiss the actual dialog and wait for its parent screen before pressing Back.
# Two immediately consecutive back key events race Android's dialog transition.
close=next((n for n in dialog.iter('node') if (n.get('text') or '').casefold()=='tutup' and n.get('clickable')=='true'), None)
assert close is not None, "Latest-version dialog missing TUTUP button"
x,y,x2,y2=map(int,re.findall(r'\d+',close.get('bounds','')))
adb('shell','input','tap',str((x+x2)//2),str((y+y2)//2))
find("Periksa pembaruan")
print("PASS manual direct manifest update check returns latest-version status without automatic download",flush=True)

# DSP: real settings, a functional preset, two columns and no obsolete long explanatory text.
adb("shell","input","keyevent","4")
find("Pengaturan Velora")
find_scroll("Pemutaran")
tap("Pemutaran")
tap("Audio")
find("Equalizer")
find("Normalisasi volume")
tap("Bass")
find("31 Hz +6.0 dB")
snap("equalizer")
tap("Reset")
find("31 Hz +0.0 dB")
tap("Selesai")
find("Audio")
find_scroll("Tempo & nada")
tap("Tempo & nada")
find("0,25×  —  2,00×")
adb("shell","input","keyevent","4")
print("PASS compact equalizer preset, reset, tempo and individual lyrics source settings",flush=True)

# Check the actual in-app legal pages and their return path.
adb('shell','am','force-stop',APP)
adb('shell','am','start','-W','-n',ACTIVITY)
tap('Pengaturan')
find_scroll('Privasi dan keamanan')
tap('Privasi dan keamanan')
_,privacy_menu=find_scroll('Syarat & Ketentuan')
absent(privacy_menu,{'Ketentuan streaming'})
tap('Syarat & Ketentuan')
find_scroll('Tentang layanan')
find_scroll('Musik dan hak cipta')
adb('shell','input','keyevent','4')
find_scroll('Kebijakan Privasi')
tap('Kebijakan Privasi')
find_scroll('Informasi yang disimpan')
find_scroll('Mikrofon dan file perangkat')
contact,pr=find_scroll('Bantuan & kontak')
absent(pr,{'Layanan pihak ketiga','Kanal dukungan proyek'})
assert 'Hubungi WhatsApp' in (contact.get('content-desc') or ''), 'Contact action does not announce WhatsApp'
adb('shell','input','keyevent','4')
find_scroll('Syarat & Ketentuan')
print('PASS in-app Terms and Privacy pages, accurate navigation and legacy menu removed',flush=True)
