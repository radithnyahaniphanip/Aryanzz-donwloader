import os
import re, subprocess, time
from xml.etree import ElementTree as ET
APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora")
def adb(*a): return subprocess.check_output(("adb", *a), timeout=20)
def check(word, mode="text", click=False):
    last = []
    for _ in range(18):
        try:
            name = "/sdcard/velora-layout.xml"
            adb("shell", "rm", "-f", name)
            adb("shell", "uiautomator", "dump", name)
            last = list(ET.fromstring(adb("exec-out", "cat", name)).iter("node"))
        except (subprocess.SubprocessError, ET.ParseError):
            time.sleep(.4)
            continue
        found = next((n for n in last if n.get("package") == APP and n.get(mode) == word), None)
        if found is None:
            time.sleep(.4)
            continue
        if click:
            x1,y1,x2,y2 = map(int,re.findall(r"\d+",found.get("bounds")))
            adb("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))
        return last
    raise AssertionError("Missing " + word + ": " + str([(n.get("text"),n.get("content-desc")) for n in last]))
adb("shell","am","start","-W","-n",APP+"/app.aryanzz.music.MainActivity")
home = check("Jelajahi","content-desc")
assert sum(n.get("text")=="Beranda" for n in home)==1
assert any(n.get("content-desc")=="Pengaturan" for n in home)
check("Pustaka","content-desc",True)
lib = check("Tambah URL")
assert sum(n.get("text")=="Pustaka" for n in lib)==2
for label in ("Lagu","Unduhan","Favorit","Album","Artis"):
    node = next(n for n in lib if n.get("text")==label)
    x1,y1,x2,y2=map(int,re.findall(r"\d+",node.get("bounds")))
    assert 0 <= x1 < x2 <= 720 and y2-y1 >= 90, label
check("Unduhan offline","content-desc",True)
check("Belum ada unduhan offline.")
check("Tambah streaming URL","content-desc",True)
check("Tambahkan streaming URL")
adb("shell","input","keyevent","4")
check("Playlist saya","content-desc",True)
check("‹  Kembali ke pustaka",click=True)
check("Favorit",click=True)
check("Belum ada lagu favorit.")
check("Cari lagu",click=True)
check("Jelajahi online","content-desc")
print("PASS compact Home and Pustaka Android 13 at 360dp")
