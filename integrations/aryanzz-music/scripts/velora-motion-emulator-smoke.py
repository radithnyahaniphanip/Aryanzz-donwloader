#!/usr/bin/env python3
"""Compact Velora motion QA after the native lyrics playback fixture."""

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

def adb(*args, payload=None, timeout=20):
    return subprocess.check_output(["adb", *args], input=payload, timeout=timeout)

def node_value(node, attribute):
    return node.get(attribute, "")

def dump():
    path = "/sdcard/velora-motion-qa.xml"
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

def route_was(route, enabled):
    label = f"route={route} motion={'true' if enabled else 'false'}"
    output = adb("logcat", "-d", "-s", "VeloraMotion:D").decode(errors="replace")
    assert label in output, f"{label!r} not shown in runtime logs:\n{output[-3500:]}"

def settings_and_runtime_mode(enabled):
    for key in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"):
        adb("shell", "settings", "put", "global", key, "1" if enabled else "0")
    adb("logcat", "-c")
    tap(wait_node("Pengaturan", "content-desc"))
    wait_node("Pengaturan Velora")
    route_was("settings", enabled)
    tap(wait_node("Tampilan. Beranda, tema, font, dan pemutar mini", "content-desc"))
    wait_node("Tampilan")
    route_was("settings", enabled)
    adb("shell", "input", "keyevent", "4")
    wait_node("Pengaturan Velora")
    adb("shell", "input", "keyevent", "4")
    wait_node("Selamat datang kembali")

# A 360dp-class handset, not only the runner's default modern phone.
prior_size = adb("shell", "wm", "size").decode()
prior_density = adb("shell", "wm", "density").decode()
def restore(display, previous):
    override = re.search(r"Override (?:size|density):\s*(\S+)", previous)
    adb("shell", "wm", display, override.group(1) if override else "reset")

prior_scales = {key: adb("shell", "settings", "get", "global", key).decode().strip()
                for key in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale")}
try:
    adb("shell", "wm", "size", "720x1280")
    adb("shell", "wm", "density", "320")
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    tap(wait_node("Beranda", "content-desc"))
    wait_node("Selamat datang kembali")
    assert wait_node("Beranda", "content-desc").get("selected") == "true"
    wait_node("Atur Beranda")
    settings_and_runtime_mode(True)
    settings_and_runtime_mode(False)
    # Native playback has already advanced and paused through the adjacent lyric smoke.
    tap(wait_node("Buka layar sedang diputar", "content-desc"))
    wait_node(TITLE)
    wait_node("Kembali ke beranda", "content-desc")
    route_was("now", False)
    print("PASS compact 360 x 640 dp: Home selection, settings Back, normal and disabled motion, mini to Now Playing", flush=True)
finally:
    restore("size", prior_size)
    restore("density", prior_density)
    for key, value in prior_scales.items():
        if value == "null":
            adb("shell", "settings", "delete", "global", key)
        else:
            adb("shell", "settings", "put", "global", key, value)
