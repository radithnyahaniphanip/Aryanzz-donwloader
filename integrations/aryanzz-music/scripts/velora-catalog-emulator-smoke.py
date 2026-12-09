#!/usr/bin/env python3
"""Actual Velora search/playback using app-private synthetic recordings, never live copyrighted songs."""

import io
import json
import math
import os
import re
import struct
import subprocess
import time
import wave
import xml.etree.ElementTree as ET

APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora.preview")
ACTIVITY = APP + "/app.aryanzz.music.MainActivity"
ARTIST = "Velora QA fixture"
REMIX = "Tabola Bale Remix · Synthetic QA tone"
ORIGINAL = "Tabola Bale · Synthetic QA tone"
INDO = "Indonesian Pop · Synthetic QA tone"
WRONG = "De-Pop-Jeuwre · Synthetic QA tone"

def adb(*args, payload=None, timeout=25):
    return subprocess.check_output(["adb", *args], input=payload, timeout=timeout)

def dump():
    path = "/sdcard/velora-catalog-qa.xml"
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
        entry = next((n for n in view.iter("node") if n.get("package") == APP and condition(n)), None)
        if entry is not None:
            return entry, view
        time.sleep(.3)
    if view is not None:
        for entry in view.iter("node"):
            if entry.get("package") == APP and (entry.get("class") == "android.widget.EditText"
                    or entry.get("focused") == "true"
                    or entry.get("text", "").startswith("Pencarian:")):
                print("Search snapshot:", {k: entry.get(k) for k in ("class", "text", "focused", "bounds")})
        print(ET.tostring(view, encoding="unicode")[-9000:])
    raise AssertionError("Waiting for Velora: " + label)

def by(field, value):
    return find(lambda node: node.get(field) == value, value)

def scroll_to_text(value, section, attempts=12):
    """Scroll only the carousel immediately below its own heading."""
    for _ in range(attempts):
        view = dump()
        entry = next((node for node in view.iter("node")
                      if node.get("package") == APP and node.get("text") == value), None)
        if entry is not None:
            return entry, view
        heading = next((node for node in view.iter("node")
                        if node.get("package") == APP and node.get("text") == section), None)
        if heading is None:
            break
        parents = {child: parent for parent in view.iter("node") for child in parent}
        parent = parents.get(heading)
        if parent is None:
            break
        siblings = list(parent)
        try:
            heading_index = siblings.index(heading)
        except ValueError:
            break
        scroller = next((node for node in siblings[heading_index + 1:]
                         if node.get("class") == "android.widget.HorizontalScrollView"
                         and node.get("scrollable") == "true"), None)
        if scroller is None:
            break
        bounds = [int(part) for part in re.findall(r"\\d+", scroller.get("bounds", ""))]
        if len(bounds) != 4 or bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
            break
        center_y = (bounds[1] + bounds[3]) // 2
        adb("shell", "input", "swipe", str(bounds[2] - 35), str(center_y),
            str(bounds[0] + 35), str(center_y), "300")
        time.sleep(.25)
    return by("text", value)
def tap(node):
    bounds = [int(value) for value in re.findall(r"\d+", node.get("bounds", ""))]
    if len(bounds) != 4 or bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
        raise AssertionError("Non-visible control: " + str(node.attrib))
    adb("shell", "input", "tap", str((bounds[0] + bounds[2]) // 2),
        str((bounds[1] + bounds[3]) // 2))

def put(relative, data):
    adb("shell", "run-as", APP, "mkdir", "-p", relative.split("/")[0])
    adb("shell", f"run-as {APP} sh -c 'cat > {relative}'", payload=data)

def seed():
    storage = f"file:///data/user/0/{APP}/files/catalog-tone.wav"
    tracks = [dict(id=str(i), title=title, artist=artist, album="Local QA fixtures",
                   streamUrl=storage, source="local", durationMs=36000)
              for i, (title, artist) in enumerate(
                  [(REMIX, ARTIST), (ORIGINAL, "DJ " + ARTIST), (INDO, ARTIST), (WRONG, "Indonesia")])]
    prefs = ET.Element("map")
    ET.SubElement(prefs, "string", name="store").text = json.dumps(dict(library=tracks))
    ET.SubElement(prefs, "boolean", name="lyrics_auto_open", value="false")
    put("shared_prefs/aryanzz_music_local_v1.xml", ET.tostring(prefs, encoding="utf-8", xml_declaration=True))
    tone = io.BytesIO()
    with wave.open(tone, "wb") as wav:
        rate = 8000
        wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        sample = b"".join(struct.pack("<h", int(2400 * math.sin(2 * math.pi * 440 * i / rate)))
                          for i in range(rate))
        wav.writeframes(sample * 36)
    put("files/catalog-tone.wav", tone.getvalue())

def assert_no_title(view, title):
    assert all(node.get("text") != title and not node.get("content-desc", "").startswith("Lagu: " + title + " ·")
               for node in view.iter("node")), "Unexpected result: " + title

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

def check_playing():
    deadline = time.monotonic() + 18
    log = ""
    while time.monotonic() < deadline:
        log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
        if re.search(r"Media3 playback state=3 mediaId=local:0\b", log):
            break
        time.sleep(.5)
    else:
        raise AssertionError("Exact remix fixture was not ready in Media3:\n" + log[-3500:])
    # Pause causes Android to publish an up-to-date position rather than the
    # last snapshot emitted at PLAYING. This is the actual played WAV.
    time.sleep(2)
    adb("shell", "cmd", "media_session", "dispatch", "pause")
    deadline = time.monotonic() + 12
    sent_fallback = False
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PAUSED(2)", "2") and position >= 500:
            print("Verified exact local remix WAV played to", position, "ms in Velora", flush=True)
            return
        if not sent_fallback and time.monotonic() > deadline - 8:
            adb("shell", "input", "keyevent", "127")
            sent_fallback = True
        time.sleep(.5)
    raise AssertionError("Remix had no advancing app MediaSession playback")

adb("install", "-r", "-g", "velora-artifact/Velora-QA.apk", timeout=75)
adb("shell", "am", "force-stop", APP)
adb("shell", "run-as", APP, "rm", "-f", "shared_prefs/aryanzz_music_local_v1.xml.bak")
seed()
adb("shell", "am", "start", "-W", "-n", ACTIVITY)
tap(by("content-desc", "Cari")[0])
# Check the first Indonesian genre before scrolling any carousel.
tap(scroll_to_text("Pop Indonesia", "Mood & Genre")[0])
# Reveal each global preset only in its own horizontal carousel.
scroll_to_text("K-Pop", "Musik Internasional")
scroll_to_text("Afrobeats", "Musik Internasional")
scroll_to_text("Bollywood / Hindi", "Musik Internasional")
scroll_to_text("Global DJ Set", "DJ & Remix Internasional")
tap(by("content-desc", "Cakupan pencarian: Di perangkat")[0])
_, list_view = by("text", INDO)
assert_no_title(list_view, WRONG)
print("Verified Pop Indonesia local scope keeps relevant fixture and rejects unrelated title", flush=True)

# Restart the app between queries. Preview provider callbacks from the first
# genre request can rebuild the Search view while an IME is editing its field.
# Test the intended ordinary typed Search path on a fresh view instead.
adb("shell", "am", "force-stop", APP)
adb("shell", "am", "start", "-W", "-n", ACTIVITY)
tap(by("content-desc", "Cari")[0])
query, _ = find(lambda n: n.get("class") == "android.widget.EditText", "fresh search text box")
assert query.get("text", "") in ("", "Cari lagu atau artis…"), "Search did not start empty"
tap(query)
find(lambda n: n.get("class") == "android.widget.EditText" and n.get("focused") == "true", "focused search box")
adb("shell", "input", "text", "DJ%sTabola%sBale")
find(lambda n: n.get("class") == "android.widget.EditText" and n.get("text") == "DJ Tabola Bale",
     "typed DJ Tabola Bale")
tap(by("content-desc", "Jalankan pencarian musik")[0])
by("text", "Pencarian: DJ Tabola Bale")
tap(by("content-desc", "Cakupan pencarian: Di perangkat")[0])
result, list_view = by("content-desc", "Lagu: " + REMIX + " · Artis: " + ARTIST)
assert_no_title(list_view, ORIGINAL)
adb("logcat", "-c")
tap(result)
check_playing()
