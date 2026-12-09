#!/usr/bin/env python3
"""CI only. Observe the documented YouTube IFrame API after a real Play tap."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PROOF = "app.aryanzz.velora.youtubeproof"
ACTIVITY = PROOF + "/.ForegroundProofActivity"
CONTROL = "M7lc1UVf-VE"
TABOLA = "F0d8JJUNkqo"
TAG = "VeloraYTProof"

def adb(*args, timeout=24):
    return subprocess.check_output(["adb", *args], text=True, timeout=timeout)

def logs():
    return adb("logcat", "-d", "-s", TAG + ":I")

def await_line(pattern, max_seconds):
    deadline = time.monotonic() + max_seconds
    while time.monotonic() < deadline:
        match = re.search(pattern, logs())
        if match:
            return match
        time.sleep(.5)
    return None

def node(label):
    for _ in range(5):
        path = "/sdcard/velora-youtube-proof.xml"
        adb("shell", "rm", "-f", path)
        try:
            if "dumped to:" not in adb("shell", "uiautomator", "dump", path).lower():
                continue
            root = ET.fromstring(adb("exec-out", "cat", path))
            for view in root.iter("node"):
                if view.get("text") == label and view.get("package") == PROOF:
                    return view
            # Synthetic emulator only: a known Launcher ANR can cover the app
            # before it is visible. Close only this Android system dialog.
            warning = any(view.get("text", "").startswith("Pixel Launcher isn't responding")
                          and view.get("package") == "android" for view in root.iter("node"))
            if warning:
                close = next((v for v in root.iter("node")
                              if v.get("package") == "android" and v.get("text") == "Close app"), None)
                if close is not None:
                    tap(close)
                    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
        except (ET.ParseError, subprocess.SubprocessError):
            pass
    raise AssertionError("Missing proof UI control: " + label)

def tap(view):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", view.get("bounds", "")))
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))

def samples(video):
    result = []
    p = re.compile(r"sample requested=" + re.escape(video) +
          r" video=(\S*) ready=(true|false) error=(-?\d+) state=(-?\d+) ms=(\d+) durationMs=(\d+) width=(\d+) height=(\d+)")
    for m in p.finditer(logs()):
        actual, ready, *nums = m.groups()
        result.append((actual, ready == "true", *map(int, nums)))
    return result

def check_video(video, button, leave):
    adb("logcat", "-c")
    chooser = node(button)
    assert not re.search("load id=", logs()), "No YouTube request before explicit native consent"
    tap(chooser)
    assert await_line(r"load id=" + re.escape(video) + r" origin=https://" + re.escape(PROOF), 8), "Wrong package identity"
    native = await_line(r"bounds id=" + re.escape(video) + r" x=(\d+) y=(\d+) w=([1-9]\d*) h=([1-9]\d*)", 8)
    assert native, "Embedded viewport not visible"
    start = time.monotonic()
    ready = False
    while time.monotonic() - start < 24:
        snap = samples(video)
        if any(s[2] for s in snap):
            break
        if any(s[1] and s[6] >= 200 and s[7] >= 200 for s in snap):
            ready = True
            break
        time.sleep(.6)
    before_click = samples(video)
    assert not any(s[3] == 1 or s[4] > 0 for s in before_click), "Unexpected autoplay"
    if ready:
        x, y, w, h = map(int, native.groups())
        # Native tap to the visibly mounted official player's own Play button.
        # Do not click any cookie consent, sign-in or challenge surface.
        adb("shell", "input", "tap", str(x+w//2), str(y+h//2))
    advanced = 0
    reason = "player API did not become ready"
    until = time.monotonic() + (26 if ready else 0)
    while time.monotonic() < until:
        seen = samples(video)
        errors = [s[2] for s in seen if s[2]]
        if errors:
            reason = "YouTube IFrame player error " + str(errors[-1])
            break
        content = [s[4] for s in seen if s[0] == video and s[1] and s[3] == 1
                   and s[5] >= 10000 and s[6] >= 200 and s[7] >= 200]
        if len(content) > 1 and (advanced := content[-1] - content[0]) >= 1000:
            reason = "exact YouTube content playhead advanced"
            break
        reason = "ready, but no verified advancement after manual Play"
        time.sleep(.6)
    final = samples(video)
    if any(s[2] for s in final):
        reason = "YouTube IFrame player error " + str([s[2] for s in final if s[2]][-1])
    print(f"RESULT {video}: {reason}; advancement={advanced} ms; observed={final[-4:]}", flush=True)

    if leave == "background":
        adb("shell", "input", "keyevent", "KEYCODE_HOME")
        expected = "screen not foreground"
    else:
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        expected = "back"
    assert await_line(r"destroyed id=" + re.escape(video) + r" reason=" + expected, 8), "Foreground exit did not destroy player"
    count = len(samples(video))
    time.sleep(1.2)
    assert len(samples(video)) == count, "Player sampled after it was destroyed"
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    print(f"Verified lifecycle for {video}: {leave} destroys WebView and does not resume it", flush=True)
    return advanced >= 1000

adb("shell", "am", "start", "-W", "-n", ACTIVITY)
control_works = check_video(CONTROL, "Muat pemutar YouTube: contoh resmi", "back")
tabola_works = check_video(TABOLA, "Muat pemutar YouTube: Tabola Bale", "background")
assert control_works and tabola_works, f"Remote playback not proven: official control={control_works}; Tabola Bale={tabola_works}"
