#!/usr/bin/env python3
"""Android 13 acceptance of personal charts and native new-catalog audio."""
import io
import json
import os
import re
import struct
import subprocess
import time
import wave
import xml.etree.ElementTree as ET

APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora")
ACTIVITY = APP + "/app.aryanzz.music.MainActivity"
BROWSE_ONLINE = True
STREAM_ID = "local:qa-high"
def adb(*args, payload=None, timeout=25):
    return subprocess.check_output(["adb", *args], input=payload, timeout=timeout)

def dump():
    path = "/sdcard/velora-open-catalog-qa.xml"
    adb("shell", "rm", "-f", path)
    result = adb("shell", "uiautomator", "dump", path)
    if b"ERROR:" in result:
        raise AssertionError(result.decode(errors="replace"))
    return ET.fromstring(adb("exec-out", "cat", path))

def find(condition, label, timeout=28):
    deadline = time.monotonic() + timeout
    view = None
    while time.monotonic() < deadline:
        try:
            view = dump()
        except (subprocess.SubprocessError, ET.ParseError, AssertionError):
            time.sleep(.3)
            continue
        if BROWSE_ONLINE and any(n.get("package") == "android"
                and n.get("text") in ("System UI isn't responding", "Pixel Launcher isn't responding")
                for n in view.iter("node")):
            # The hosted emulator can raise an unrelated system UI startup ANR.
            # Wait for that exact OS dialog only; never dismiss or mask Velora errors.
            wait = next((n for n in view.iter("node") if n.get("package") == "android"
                         and n.get("text") == "Wait"), None)
            if wait is not None:
                tap(wait)
                time.sleep(1.2)
                continue
        entry = next((n for n in view.iter("node") if n.get("package") == APP and condition(n)), None)
        if entry is not None:
            return entry, view
        time.sleep(.3)
    if view is not None:
        print(ET.tostring(view, encoding="unicode")[-9000:])
    raise AssertionError("Waiting for Velora: " + label)

def by(field, value):
    return find(lambda node: node.get(field) == value, value)

def tap(node):
    bounds = [int(value) for value in re.findall(r"\d+", node.get("bounds", ""))]
    if len(bounds) != 4 or bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
        raise AssertionError("Non-visible control: " + str(node.attrib))
    adb("shell", "input", "tap", str((bounds[0] + bounds[2]) // 2),
        str((bounds[1] + bounds[3]) // 2))

def media_sample():
    output = adb("shell", "dumpsys", "media_session").decode(errors="replace")
    markers = list(re.finditer(r"package=" + re.escape(APP) + r"(?:\s|$)", output))
    for marker in reversed(markers):
        selected = output[marker.start():marker.start() + 6000]
        state = re.search(r"state=PlaybackState\s*\{state=\s*(\w+\(\d+\)|\d+)", selected)
        if not state:
            continue
        position = re.search(r"\bposition=\s*(\d+)", selected[state.end():])
        if position:
            return state.group(1), int(position.group(1))
    return "", -1

def check_playing(stream_id=STREAM_ID):
    deadline = time.monotonic() + 18
    log = ""
    while time.monotonic() < deadline:
        log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
        if re.search(r"Media3 playback state=3 mediaId=" + re.escape(stream_id) + r"\b", log):
            break
        time.sleep(.5)
    else:
        raise AssertionError("Exact open recording was not ready in Media3:\n" + log[-3500:])
    # Pause causes Android to publish an up-to-date position rather than the
    # last snapshot emitted at PLAYING. This is the actual Commons stream.
    time.sleep(2)
    adb("shell", "cmd", "media_session", "dispatch", "pause")
    deadline = time.monotonic() + 12
    sent_fallback = False
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PAUSED(2)", "2") and position >= 500:
            print("Verified exact open recording", stream_id, "played to", position, "ms in Velora", flush=True)
            return
        if not sent_fallback and time.monotonic() > deadline - 8:
            adb("shell", "input", "keyevent", "127")
            sent_fallback = True
        time.sleep(.5)
    raise AssertionError("Exact authorized recording had no advancing app MediaSession playback")


def restart():
    adb("shell", "am", "force-stop", APP)
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)

def open_panel(title):
    tap(by("content-desc", "Jelajahi")[0])
    tap(by("text", title)[0])

def row(title):
    return find(lambda node: node.get("content-desc", "").startswith("Lagu: " + title + " ·"),
                title, timeout=65)

adb("install", "-r", "-g", "velora-artifact/Velora-QA.apk", timeout=75)
adb("shell", "pm", "clear", APP)
adb("shell", "wm", "size", "720x1600")
adb("shell", "wm", "density", "320")
restart()
open_panel("Charts")
by("text", "Putar lagu dari perangkat untuk mengisi chart ini.")

adb("shell", "am", "force-stop", APP)
adb("shell", "run-as", APP, "mkdir", "-p", "files", "shared_prefs")
audio = io.BytesIO()
with wave.open(audio, "wb") as writer:
    writer.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
    writer.writeframes(struct.pack("<80h", *([900, -900] * 40)) * 1000)
adb("shell", "-T", f"run-as {APP} sh -c 'cat > files/chart.wav'", payload=audio.getvalue())
base = "file:///data/user/0/" + APP + "/files/"
library = [
    dict(id="qa-low", title="QA Chart B", artist="QA Instrument", source="local", streamUrl=base+"chart.wav"),
    dict(id="qa-high", title="QA Chart A", artist="QA Instrument", source="local", streamUrl=base+"chart.wav"),
    dict(id="qa-missing", title="QA Hidden File", artist="QA Instrument", source="local", streamUrl=base+"gone.wav"),
    dict(id="qa-meta", title="QA Hidden Reference", artist="QA Instrument", source="shazam_chart"),
]
stats = {track["source"] + ":" + track["id"]:
         dict(title=track["title"], artist=track["artist"], plays=plays, lastPlayedAt=200-p)
         for p, (track, plays) in enumerate(zip(library, [2, 7, 80, 100]))}
stats["local:unindexed"] = dict(title="QA Unindexed", plays=1000, lastPlayedAt=250)
prefs = ET.Element("map")
ET.SubElement(prefs, "string", name="store").text = json.dumps({"library": library})
ET.SubElement(prefs, "string", name="listening_stats_v1").text = json.dumps({"songs": stats})
adb("shell", "-T", f"run-as {APP} sh -c 'cat > shared_prefs/aryanzz_music_local_v1.xml'",
    payload=ET.tostring(prefs, encoding="utf-8"))
restart()
open_panel("Charts")
first, _ = row("QA Chart A")
_, tree = row("QA Chart B")
tree_text = " ".join((node.get("content-desc", "") + " " + node.get("text", ""))
                     for node in tree.iter("node"))
assert tree_text.index("QA Chart A") < tree_text.index("QA Chart B"), "Actual play count did not rank first"
assert not any(title in tree_text for title in ("QA Hidden File", "QA Hidden Reference", "QA Unindexed"))
adb("logcat", "-c")
tap(first)
check_playing("local:qa-high")
print("PASS Velora personal Charts ranks actual plays, excludes stale/metadata, and plays native audio", flush=True)

adb("shell", "input", "keyevent", "4")
open_panel("Baru di Velora")
by("text", "Baru di katalog Velora")
for title, media_id in (("Cublak-Cublak Suweng", "wikimedia_commons:commons-185455337"),
                        ("Gundhul-Gundhul Pacul", "wikimedia_commons:commons-181568036")):
    entry, tree = row(title)
    assert "Sumber: Wikimedia Commons" in entry.get("content-desc", "")
    assert "Lisensi: CC BY-SA 4.0" in entry.get("content-desc", "")
    adb("logcat", "-c")
    tap(entry)
    check_playing(media_id)
    adb("shell", "input", "keyevent", "4")
    open_panel("Baru di Velora")
print("PASS Velora Baru di katalog native audio and attribution for both exact catalog additions", flush=True)
