#!/usr/bin/env python3
"""Velora lyrics UI smoke test, using only app-owned data on an isolated CI emulator."""

import json
import os
import math
import re
import struct
import subprocess
import tempfile
import time
import wave
import xml.etree.ElementTree as ET

APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora")
ACTIVITY = APP + "/app.aryanzz.music.MainActivity"
TITLE = "Velora Fixture 440"
ARTIST = "QA Fixture Artist"
SECOND_TITLE = "Velora Fixture Next"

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
    next_track = dict(track, id="next-fixture", title=SECOND_TITLE)
    lyrics = {"local:next-fixture": "[00:00.00]This belongs to the next recording"}
    if manual:
        lyrics["local:fixture"] = manual
    store = dict(library=[track, next_track], manualLyrics=lyrics)
    ET.SubElement(prefs, "string", name="store").text = json.dumps(store)
    return ET.tostring(prefs, encoding="utf-8", xml_declaration=True)

def put_app_file(relative, data):
    adb("shell", "run-as", APP, "mkdir", "-p", relative.split("/")[0])
    adb("shell", f"run-as {APP} sh -c 'cat > {relative}'", payload=data)

def media_debug():
    session = adb("shell", "dumpsys", "media_session").decode(errors="replace")
    logs = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
    print("Media session:\n" + session[-4400:] + "\nVelora player:\n" + logs[-3200:], flush=True)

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

def wait_ready(timeout=16):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        # Match the production Media3 state callback for the exact fixture.
        # Android's dumpsys publishes snapshot positions, not a live clock.
        log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
        if "Media3 playback state=3 mediaId=local:fixture" in log:
            return True
        time.sleep(.5)
    return False

def pause_after_playing():
    # Pausing forces the Android media session to publish its true position.
    # This proves time advanced on the actual fixture instead of relying on
    # two dumps of a playing session's last published position.
    time.sleep(2)
    adb("shell", "cmd", "media_session", "dispatch", "pause")
    deadline = time.monotonic() + 12
    sent_fallback = False
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PAUSED(2)", "2") and position >= 500:
            print("Verified Velora played the WAV and reached paused position", position, flush=True)
            return
        if not sent_fallback and time.monotonic() > deadline - 8:
            adb("shell", "input", "keyevent", "127")
            sent_fallback = True
        time.sleep(.5)
    media_debug()
    raise AssertionError("Velora's paused sample must prove at least 500 ms of real playback")

def verify_case(manual, expected, line=None, switch_track=False):
    adb("shell", "am", "force-stop", APP)
    adb("shell", "run-as", APP, "rm", "-f", "shared_prefs/aryanzz_music_local_v1.xml.bak")
    put_app_file("shared_prefs/aryanzz_music_local_v1.xml", config(manual))
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    tap(wait_node("Pustaka", "content-desc"))
    row_label = f"Lagu: {TITLE} · Artis: {ARTIST}"
    row = wait_node(row_label, "content-desc")
    adb("logcat", "-c")
    tap(row)
    if not wait_ready():
        media_debug()
        raise AssertionError("The exact WAV fixture must become ready in Velora's native Media3 player")
    # Live player animations/progress can keep uiautomator from reaching idle.
    # Verify native playback first; pause and use the real Android Back action.
    pause_after_playing()
    adb("shell", "input", "keyevent", "4")
    tap(wait_node("Buka lirik lagu yang sedang diputar", "content-desc"))
    wait_node("Lirik · Velora")
    wait_node(expected)
    if line:
        wait_node(line)
    if switch_track:
        # Keep the dialog open and move the real Media3 queue as an external transport can.
        adb("shell", "cmd", "media_session", "dispatch", "next")
        wait_node("Buka lirik lagu yang sedang diputar", "content-desc")
        if any(n.get("text") == line for n in dump().iter("node")):
            raise AssertionError("Old recording lyrics remained visible after a track change")
        tap(wait_node("Buka lirik lagu yang sedang diputar", "content-desc"))
        wait_node("Lirik · Velora")
        wait_node(SECOND_TITLE)
        wait_node("This belongs to the next recording")
        if any(n.get("text") == line for n in dump().iter("node")):
            raise AssertionError("New recording opened the previous recording's lyrics")
        print("PASS native Media3 transition closes old lyrics and reopens exact new recording", flush=True)
    tap(wait_node("Tutup lirik", "content-desc"))
    print("Verified:", expected, flush=True)

def verify_same_recording_retry(tone_bytes):
    adb("shell", "am", "force-stop", APP)
    adb("shell", "run-as", APP, "rm", "-f", "shared_prefs/aryanzz_music_local_v1.xml.bak")
    put_app_file("shared_prefs/aryanzz_music_local_v1.xml", config("[00:00]retry fixture"))
    put_app_file("files/lyrics-tone.wav", b"not a playable wave")
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    tap(wait_node("Pustaka", "content-desc"))
    row = wait_node(f"Lagu: {TITLE} · Artis: {ARTIST}", "content-desc")
    adb("logcat", "-c")
    tap(row)
    retry = wait_node("Coba putar lagi", "content-desc")
    log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
    if "mediaId=local:fixture" not in log or "Media3 playback failed" not in log:
        raise AssertionError("The chosen recording must actually fail in Media3")
    put_app_file("files/lyrics-tone.wav", tone_bytes)
    tap(retry)
    if not wait_ready():
        media_debug()
        raise AssertionError("Retry must prepare and play the same item after repair")
    pause_after_playing()
    print("PASS reused native item after playback failure; no replacement recording", flush=True)

adb("install", "-g", "velora-artifact/Velora-QA.apk", timeout=60)
with tempfile.TemporaryFile() as tone:
    with wave.open(tone, "wb") as wav:
        rate = 8000
        wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        sample = b"".join(struct.pack("<h", int(2400 * math.sin(2 * math.pi * 440 * i / rate)))
                          for i in range(rate))
        wav.writeframes(sample * 72)
    tone.seek(0)
    tone_bytes = tone.read()
    put_app_file("files/lyrics-tone.wav", tone_bytes)

verify_case("[offset:+250]\n[00:00.00]Fixture timing line", "LRC manual · mengikuti timestamp", "Fixture timing line", switch_track=True)
verify_case("Fixture plain line", "Lirik manual · tanpa sinkron", "Fixture plain line")
verify_case("", "Lirik belum tersedia")

verify_same_recording_retry(tone_bytes)
