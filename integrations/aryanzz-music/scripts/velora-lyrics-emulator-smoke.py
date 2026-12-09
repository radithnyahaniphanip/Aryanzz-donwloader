#!/usr/bin/env python3
"""Velora lyrics UI smoke test, using only app-owned data on an isolated CI emulator."""

import json
import math
import re
import struct
import subprocess
import tempfile
import time
import wave
import xml.etree.ElementTree as ET

APP = "app.aryanzz.velora"
ACTIVITY = APP + "/app.aryanzz.music.MainActivity"
TITLE = "Velora Fixture 440"
ARTIST = "QA Fixture Artist"

def adb(*args, payload=None, timeout=20):
    return subprocess.check_output(["adb", *args], input=payload, timeout=timeout)

def node_value(node, attribute):
    return node.get(attribute, "")

def dump():
    path = "/sdcard/velora-lyrics-qa.xml"
    adb("shell", "rm", "-f", path)
    report = adb("shell", "uiautomator", "dump", path).decode(errors="replace")
    if "dumped to:" not in report.lower():
        raise ET.ParseError("The latest window did not reach accessibility idle")
    return ET.fromstring(adb("exec-out", "cat", path))

def tap(node):
    coordinates = [int(value) for value in re.findall(r"\d+", node_value(node, "bounds"))]
    if len(coordinates) != 4 or coordinates[2] <= coordinates[0] or coordinates[3] <= coordinates[1]:
        raise AssertionError("Control has no visible bounds: " + str(node.attrib))
    x = (coordinates[0] + coordinates[2]) // 2
    y = (coordinates[1] + coordinates[3]) // 2
    adb("shell", "input", "tap", str(x), str(y))

def wait_node(value, field="text"):
    end = time.monotonic() + 38
    screen = None
    while time.monotonic() < end:
        try:
            screen = dump()
        except (subprocess.SubprocessError, ET.ParseError):
            time.sleep(.3)
            continue
        # The fresh emulator can occasionally show a launcher-only ANR.
        for node in screen.iter("node"):
            if node_value(node, "package") == APP and node_value(node, field) == value:
                return node
        time.sleep(.3)
    print(ET.tostring(screen, encoding="unicode")[-6500:] if screen is not None else "No UI tree")
    raise AssertionError("Missing " + field + ": " + value)

def config(manual):
    prefs = ET.Element("map")
    # Disable live providers for a deterministic check; keep one case with no
    # manual lyrics to exercise the dedicated screen's separate empty state.
    for provider in ("betterlyrics", "lrclib", "kugou", "lyricsplus", "paxsenix",
                     "zemer", "youtube_music", "youtube_subtitle"):
        ET.SubElement(prefs, "boolean", name="lyrics_provider_" + provider, value="false")
    ET.SubElement(prefs, "boolean", name="lyrics_auto_open", value="false")
    track = dict(id="fixture", title=TITLE, artist=ARTIST, album="QA recordings",
                 source="local", streamUrl=f"file:///data/user/0/{APP}/files/lyrics-tone.wav",
                 durationMs=72000)
    store = dict(library=[track], manualLyrics={"local:fixture": manual} if manual else {})
    ET.SubElement(prefs, "string", name="store").text = json.dumps(store)
    return ET.tostring(prefs, encoding="utf-8", xml_declaration=True)

def put_app_file(relative, data):
    adb("shell", "run-as", APP, "mkdir", "-p", relative.split("/")[0])
    adb("shell", f"run-as {APP} sh -c 'cat > {relative}'", payload=data)

def media_sample():
    output = adb("shell", "dumpsys", "media_session").decode(errors="replace")
    at = output.rfind("package=" + APP)
    if at < 0:
        return "", -1
    selected = output[at:at + 6000]
    field = re.search(r"state=PlaybackState\s*\{state=(\w+\(\d+\)|\d+)[^}]*\bposition=(\d+)", selected)
    if field is None or TITLE not in selected:
        return "", -1
    return field.group(1), int(field.group(2))

def wait_playing(timeout=20):
    deadline = time.monotonic() + timeout
    current = 0
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PLAYING(3)", "3") and position > 0:
            if 0 < current < position:
                return True
            current = position
        time.sleep(.6)
    return False

def pause_fixture():
    adb("shell", "input", "keyevent", "127")
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PAUSED(2)", "2") and position > 0:
            return
        time.sleep(.4)
    raise AssertionError("The generated file must be paused in Velora before UI assertions")

def verify_case(manual, expected, line=None):
    adb("shell", "am", "force-stop", APP)
    adb("shell", "run-as", APP, "rm", "-f", "shared_prefs/aryanzz_music_local_v1.xml.bak")
    put_app_file("shared_prefs/aryanzz_music_local_v1.xml", config(manual))
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    tap(wait_node("Pustaka", "content-desc"))
    row_label = f"Lagu: {TITLE} · Artis: {ARTIST}"
    tap(wait_node(row_label, "content-desc"))
    if not wait_playing(timeout=12):
        # Retry only if the actual clickable library row is still visible.
        tap(wait_node(row_label, "content-desc"))
        if not wait_playing():
            log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
            print(log[-4000:])
            raise AssertionError("The local WAV must play in Velora with an advancing position")
    # Live player animations/progress can keep uiautomator from reaching idle.
    # Verify native playback first; pause and use the real Android Back action.
    pause_fixture()
    adb("shell", "input", "keyevent", "4")
    tap(wait_node("Buka lirik lagu yang sedang diputar", "content-desc"))
    wait_node("Lirik · Velora")
    wait_node(expected)
    if line:
        wait_node(line)
    tap(wait_node("Tutup lirik", "content-desc"))
    print("Verified:", expected, flush=True)

adb("install", "-g", "velora-artifact/Velora-QA.apk", timeout=60)
with tempfile.TemporaryFile() as tone:
    with wave.open(tone, "wb") as wav:
        rate = 8000
        wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        sample = b"".join(struct.pack("<h", int(2400 * math.sin(2 * math.pi * 440 * i / rate)))
                          for i in range(rate))
        wav.writeframes(sample * 72)
    tone.seek(0)
    put_app_file("files/lyrics-tone.wav", tone.read())

verify_case("[offset:+250]\n[00:00.00]Fixture timing line", "Lirik asli · tersinkron", "Fixture timing line")
verify_case("Fixture plain line", "Lirik asli · tanpa sinkron", "Fixture plain line")
verify_case("", "Sumber lirik nonaktif")
