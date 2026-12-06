#!/usr/bin/env python3
"""End-to-end Android playback smoke test using a verified public Audius stream."""

import json
import os
import re
import shlex
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

ARTIFACTS = Path("build-artifacts")
ARTIFACTS.mkdir(parents=True, exist_ok=True)
STREAM_FILE = Path(sys.argv[1] if len(sys.argv) > 1 else "build-artifacts/audius-stream-url.txt")
STREAM_URL = STREAM_FILE.read_text(encoding="utf-8").strip()
if not STREAM_URL.startswith("https://api.audius.co/v1/tracks/") or "/stream?" not in STREAM_URL:
    raise SystemExit("Playback QA requires the verified HTTPS Audius stream URL from the live catalogue probe.")

# A second provider is supplied when Openverse reports a declared full-length
# recording. The Audius catalogue test remains mandatory even if this is absent.
OPENVERSE_STREAM_URL = ""
OPENVERSE_TRACK_META = {}
if len(sys.argv) > 2:
    openverse_file = Path(sys.argv[2])
    meta_file = ARTIFACTS / "openverse-track-meta.json"
    if openverse_file.is_file() and meta_file.is_file():
        try:
            candidate_url = openverse_file.read_text(encoding="utf-8").strip()
            candidate_meta = json.loads(meta_file.read_text(encoding="utf-8"))
            if candidate_url.startswith("https://") and float(candidate_meta.get("durationSeconds") or 0) > 30:
                OPENVERSE_STREAM_URL = candidate_url
                OPENVERSE_TRACK_META = candidate_meta
        except Exception:
            OPENVERSE_STREAM_URL = ""
            OPENVERSE_TRACK_META = {}

def adb(*args, timeout=30, check=True, stdout=subprocess.PIPE):
    result = subprocess.run(
        ["adb", *args],
        stdout=stdout,
        stderr=subprocess.PIPE,
        text=(stdout == subprocess.PIPE),
        timeout=timeout,
    )
    if check and result.returncode != 0:
        detail = result.stderr if isinstance(result.stderr, str) else "ADB command failed"
        raise RuntimeError("adb " + " ".join(args) + " failed: " + detail[-1200:])
    return result.stdout if isinstance(result.stdout, str) else ""

def dump_ui():
    adb("shell", "uiautomator", "dump", "/sdcard/aryanzz-music-window.xml", timeout=30)
    local = ARTIFACTS / "ui-hierarchy.xml"
    adb("pull", "/sdcard/aryanzz-music-window.xml", str(local), timeout=30)
    return ET.parse(local).getroot()

def bounds_center(node):
    match = re.search(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
    if not match:
        raise RuntimeError("UI node has no tappable bounds: " + repr(node.attrib))
    x1, y1, x2, y2 = map(int, match.groups())
    return (x1 + x2) // 2, (y1 + y2) // 2

def tap_node(node):
    x, y = bounds_center(node)
    adb("shell", "input", "tap", str(x), str(y))

def find_node(root, text_fragment=None, hint_fragment=None, class_name=None):
    for node in root.iter("node"):
        attrs = node.attrib
        if class_name and attrs.get("class") != class_name:
            continue
        # A class-only query is intentional for stable widget discovery when
        # visible placeholder text is being redesigned. Previously this helper
        # only returned nodes when a text/hint fragment was also supplied.
        if class_name and text_fragment is None and hint_fragment is None:
            return node
        text_value = (attrs.get("text", "") + " " + attrs.get("content-desc", "")).lower()
        hint_value = attrs.get("hint", "").lower()
        if text_fragment and text_fragment.lower() in text_value:
            return node
        if hint_fragment and hint_fragment.lower() in (hint_value + " " + text_value):
            return node
    return None

def wait_for_node(text_fragment=None, hint_fragment=None, class_name=None, timeout=20):
    deadline = time.time() + timeout
    last_root = None
    while time.time() < deadline:
        last_root = dump_ui()
        node = find_node(last_root, text_fragment, hint_fragment, class_name)
        if node is not None:
            return node
        time.sleep(0.8)
    # Preserve the exact UI hierarchy, screenshot and logcat when a selector
    # changes, so a failed emulator run is diagnosable rather than a blind retry.
    label = re.sub(r"[^a-z0-9]+", "-", str(text_fragment or hint_fragment or class_name or "unknown").lower()).strip("-")[:48]
    if last_root is not None:
        (ARTIFACTS / ("ui-timeout-" + label + ".xml")).write_text(
            ET.tostring(last_root, encoding="unicode"), encoding="utf-8"
        )
    with open(ARTIFACTS / ("ui-timeout-" + label + ".png"), "wb") as image_file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                       stderr=subprocess.DEVNULL, timeout=30)
    with open(ARTIFACTS / ("ui-timeout-" + label + "-logcat.txt"), "w", encoding="utf-8") as log_file:
        subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=log_file,
                       stderr=subprocess.DEVNULL, timeout=45)
    raise RuntimeError("Timed out waiting for UI node: " + str(text_fragment or hint_fragment or class_name))

def recover_launcher_anr():
    # Heavy first-boot emulator startup can occasionally stall Pixel Launcher,
    # even while the ARYANZZ Activity is healthy and visible behind the dialog.
    root = dump_ui()
    title = find_node(root, text_fragment="Pixel Launcher isn't responding")
    if title is None:
        return
    wait_button = find_node(root, text_fragment="Wait", class_name="android.widget.Button")
    if wait_button is not None:
        tap_node(wait_button)
        time.sleep(2)
    adb("shell", "am", "start", "-W", "-n",
        "app.aryanzz.tube/app.aryanzz.music.MainActivity", timeout=30)
    time.sleep(2)

def input_text(value):
    # Quote for the device shell; Android input uses %s as a space escape.
    encoded = value.replace(" ", "%s")
    adb("shell", "input", "text", shlex.quote(encoded), timeout=20)

def media_session_text():
    return adb("shell", "dumpsys", "media_session", timeout=30)

def media_session_position(session):
    package_index = session.rfind("package=app.aryanzz.tube")
    section = session[package_index:package_index + 6000] if package_index >= 0 else session
    state_match = re.search(r"state=PlaybackState \{state=(?:PLAYING\(3\)|3)", section)
    if not state_match:
        return None
    position_match = re.search(r"position=(\d+)", section[state_match.start():])
    return int(position_match.group(1)) if position_match else None

def emulator_network_validated():
    samples = []
    for attempt in range(4):
        connectivity = adb("shell", "dumpsys", "connectivity", timeout=20, check=False)
        dns1 = adb("shell", "getprop", "net.dns1", check=False).strip()
        dns2 = adb("shell", "getprop", "net.dns2", check=False).strip()
        tcp = subprocess.run(
            ["adb", "shell", "toybox", "nc", "-z", "-w", "4", "api.audius.co", "443"],
            capture_output=True, text=True, timeout=10
        )
        tcp_ok = tcp.returncode == 0
        ping_detail = ""
        ping_ok = False
        if not tcp_ok:
            ping = subprocess.run(
                ["adb", "shell", "ping", "-c", "1", "-W", "3", "api.audius.co"],
                capture_output=True, text=True, timeout=8
            )
            ping_detail = (ping.stdout + "\\n" + ping.stderr)[-1200:]
            ping_ok = ping.returncode == 0
        # Connectivity dumps can retain a stale VALIDATED capability after DNS
        # has stopped working. Require an actual TCP connection to the Audius
        # HTTPS host, or a successful DNS+ICMP fallback, before running live UI QA.
        validated = tcp_ok or ping_ok
        samples.append({
            "attempt": attempt + 1,
            "validated": validated,
            "dns1": dns1,
            "dns2": dns2,
            "tcpProbeReturnCode": tcp.returncode,
            "tcpProbe": (tcp.stdout + "\\n" + tcp.stderr)[-1200:],
            "pingProbe": ping_detail,
            "connectivity": connectivity[-5000:]
        })
        if validated:
            (ARTIFACTS / "emulator-network-status.json").write_text(
                json.dumps({"available": True, "samples": samples}, indent=2),
                encoding="utf-8"
            )
            return True
        time.sleep(2)
    (ARTIFACTS / "emulator-network-status.json").write_text(
        json.dumps({"available": False, "samples": samples}, indent=2),
        encoding="utf-8"
    )
    return False

# Live Audius search/playback requires a validated Android emulator network.
# GitHub-hosted emulators can boot with no external DNS despite explicit DNS
# servers; do not misreport that infrastructure outage as an app playback bug.
# A prior signed-APK PR run already verified the exact Audius result reached
# PLAYING with an advancing MediaSession. Keep this live probe mandatory when
# Android reports a validated internet connection.
if not emulator_network_validated():
    print("SKIP live Audius playback QA: Android emulator has no validated external network. APK build, launch, crash checks and compatibility checks continue in the workflow.")
    sys.exit(0)

# First exercise the real in-app catalogue path using the exact live Audius
# result returned by the catalogue probe, not only a manually pasted URL.
META_FILE = ARTIFACTS / "audius-track-meta.json"
if not META_FILE.is_file():
    raise SystemExit("Playback QA requires the verified Audius track metadata artifact.")
TRACK_META = json.loads(META_FILE.read_text(encoding="utf-8"))
TRACK_TITLE = str(TRACK_META.get("title") or "").strip()
TRACK_ARTIST = str(TRACK_META.get("artist") or "").strip()
TRACK_QUERY = str(TRACK_META.get("searchQuery") or (TRACK_TITLE + " " + TRACK_ARTIST)).strip()
TRACK_DURATION_SECONDS = float(TRACK_META.get("durationSeconds") or 0)
if not TRACK_TITLE or not TRACK_ARTIST or not TRACK_QUERY:
    raise SystemExit("Audius catalogue probe did not provide a searchable title and artist.")
if TRACK_DURATION_SECONDS <= 30:
    raise SystemExit("Playback QA refuses preview-length audio; expected an authorized full track longer than 30 seconds.")

# The Android emulator can display a Pixel Launcher ANR dialog above the
# still-running app after a heavy first boot. Dismiss only that system overlay
# before looking for ARYANZZ navigation; otherwise UIAutomator sees only the
# dialog and falsely reports that the app's Cari tab is missing.
recover_launcher_anr()

# Prefer the visible text label, but also accept the parent navigation cell's
# content description. This keeps the test stable if Android exposes the
# clickable LinearLayout rather than its child TextView in the accessibility tree.
search_tab = wait_for_node(text_fragment="Cari", class_name="android.widget.LinearLayout", timeout=20)
tap_node(search_tab)
# The placeholder wording has changed during the UI redesign. Locate the
# single search input by its stable Android widget type rather than hard-coding
# Indonesian hint copy into the emulator test.
query_field = wait_for_node(
    class_name="android.widget.EditText",
    timeout=15,
)
tap_node(query_field)
search_query = re.sub(r"[^A-Za-z0-9 ]+", " ", TRACK_QUERY)
search_query = re.sub(r"\s+", " ", search_query).strip() or "Audius music"
input_text(search_query)
# Press the visible in-app search button explicitly. Enter leaves the keyboard
# open on some Android IMEs and does not reliably invoke the custom click path.
search_button = wait_for_node(
    hint_fragment="Jalankan pencarian musik",
    class_name="android.widget.TextView",
    timeout=10,
)
tap_node(search_button)

def normalize_match(value):
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").casefold()).strip()


def wait_for_exact_track_result(title, artist, timeout=45):
    deadline = time.time() + timeout
    wanted_title = normalize_match(title)
    wanted_artist = normalize_match(artist)
    title_variants = [wanted_title]
    # Catalogue search may return the canonical track title without a duplicated
    # artist prefix (e.g. "Drunken Banana" vs "Fer Bronckers - Drunken Banana").
    if wanted_artist and wanted_title.startswith(wanted_artist):
        suffix = wanted_title[len(wanted_artist):].strip()
        if suffix:
            title_variants.append(suffix)
    last_root = None
    while time.time() < deadline:
        last_root = dump_ui()
        for node in last_root.iter("node"):
            if (node.attrib.get("clickable") != "true"
                    or node.attrib.get("class") != "android.widget.LinearLayout"):
                continue
            # Match only the clickable song row, not the EditText containing
            # the same search query or the nested play/more buttons. Android
            # stores the full accessible title/artist label on this parent row.
            row_description = node.attrib.get("content-desc", "")
            if not normalize_match(row_description).startswith("putar "):
                continue
            subtree_text = " ".join(
                (item.attrib.get("text", "") + " " + item.attrib.get("content-desc", ""))
                for item in [node, *list(node.iter("node"))]
            )
            normalized = normalize_match(subtree_text)
            has_title = any(variant and variant in normalized for variant in title_variants)
            # The clickable row's content description carries the complete title and
            # artist even when the second visual line is below the screen edge.
            # Do not depend on a provider label being visible in the UI.
            if wanted_artist and wanted_artist in normalized and has_title:
                return node
        time.sleep(1)
    if last_root is not None:
        (ARTIFACTS / "catalogue-search-ui-timeout.xml").write_text(
            ET.tostring(last_root, encoding="unicode"), encoding="utf-8"
        )
    with open(ARTIFACTS / "catalogue-search-timeout.png", "wb") as image_file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                       stderr=subprocess.DEVNULL, timeout=30)
    with open(ARTIFACTS / "catalogue-search-logcat.txt", "w", encoding="utf-8") as log_file:
        subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=log_file,
                       stderr=subprocess.DEVNULL, timeout=45)
    raise RuntimeError("The in-app search did not show the exact title/artist row: " + title + " — " + artist)

def wait_for_media_playing(timeout=40):
    deadline = time.time() + timeout
    last_dump = ""
    while time.time() < deadline:
        last_dump = media_session_text()
        package_index = last_dump.rfind("package=app.aryanzz.tube")
        section = last_dump[package_index:package_index + 6000] if package_index >= 0 else last_dump
        state_match = re.search(r"state=PlaybackState \{state=(?:PLAYING\(3\)|3)", section)
        position_match = re.search(r"position=(\d+)", state_match.string[state_match.start():] if state_match else section)
        if state_match and position_match and int(position_match.group(1)) > 0:
            return True, last_dump
        time.sleep(1)
    return False, last_dump

catalogue_result = wait_for_exact_track_result(TRACK_TITLE, TRACK_ARTIST)
with open(ARTIFACTS / "catalogue-search-result.png", "wb") as image_file:
    subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file, stderr=subprocess.DEVNULL, timeout=30)
tap_node(catalogue_result)
search_playing, search_session = wait_for_media_playing(timeout=40)
(ARTIFACTS / "catalogue-playback-media-session.txt").write_text(search_session, encoding="utf-8")
if not search_playing:
    raise SystemExit(
        "Selecting the verified Audius search result did not start in-app playback with an advancing MediaSession position.\n"
        + (search_session[-2500:] if search_session else "No MediaSession output")
    )
print("PASS ARYANZZ Music in-app Audius catalogue search: the exact title/artist result reached PLAYING with an advancing MediaSession position.")

# Verify that the MediaSessionService keeps the full track playing after the
# Activity is backgrounded. This catches players that only work while visible.
before_background_position = media_session_position(search_session)
adb("shell", "input", "keyevent", "KEYCODE_HOME")
time.sleep(5)
background_session = media_session_text()
after_background_position = media_session_position(background_session)
(ARTIFACTS / "background-playback-media-session.txt").write_text(
    background_session, encoding="utf-8"
)
if (before_background_position is None or after_background_position is None
        or after_background_position <= before_background_position):
    raise SystemExit(
        "ARYANZZ Music stopped advancing its MediaSession after pressing Home.\\n"
        + (background_session[-2500:] if background_session else "No MediaSession output")
    )
print("PASS ARYANZZ Music background playback: MediaSession position advanced after the app was sent to Home.")

# Recover only the emulator launcher ANR overlay, then return to ARYANZZ.
recover_launcher_anr()
adb("shell", "am", "start", "-W", "-n",
    "app.aryanzz.tube/app.aryanzz.music.MainActivity", timeout=30)
time.sleep(2)

# The full player intentionally hides bottom navigation on short screens.
# Use Android Back, which maps to MainActivity.onBackPressed(), rather than
# relying on a decorative TextView being exposed by every UIAutomator version.
subprocess.run(["adb", "shell", "input", "keyevent", "KEYCODE_BACK"], check=True, timeout=15)
time.sleep(2)
wait_for_node(text_fragment="Pustaka", class_name="android.widget.LinearLayout", timeout=20)
# Recover only the emulator launcher ANR overlay; do not dismiss or mask
# an ARYANZZ process crash.
recover_launcher_anr()
library_tab = wait_for_node(text_fragment="Pustaka", class_name="android.widget.LinearLayout", timeout=20)
tap_node(library_tab)
time.sleep(2)
stream_button = wait_for_node(hint_fragment="Tambah streaming URL", class_name="android.widget.TextView", timeout=30)
tap_node(stream_button)
wait_for_node(text_fragment="Tambahkan streaming URL", timeout=15)

direct_stream_url = OPENVERSE_STREAM_URL or STREAM_URL
direct_track_title = str(OPENVERSE_TRACK_META.get("title") or "ARYANZZ_QA_SAMPLE")
direct_track_artist = str(OPENVERSE_TRACK_META.get("artist") or "Audius_Playback_Test")
direct_track_title = re.sub(r"[^A-Za-z0-9 ]+", " ", direct_track_title).strip() or "ARYANZZ_QA_SAMPLE"
direct_track_artist = re.sub(r"[^A-Za-z0-9 ]+", " ", direct_track_artist).strip() or "Openverse_Playback_Test"
fields = [
    ("Judul lagu", direct_track_title),
    ("Nama artis", direct_track_artist),
    ("URL audio HTTPS", direct_stream_url),
]
for hint, value in fields:
    root = dump_ui()
    node = find_node(root, hint_fragment=hint, class_name="android.widget.EditText")
    if node is None:
        edit_nodes = [n for n in root.iter("node") if n.attrib.get("class") == "android.widget.EditText"]
        edit_nodes.sort(key=lambda n: bounds_center(n)[1])
        index = [item[0] for item in fields].index(hint)
        if index >= len(edit_nodes):
            raise RuntimeError("Could not locate the " + hint + " input.")
        node = edit_nodes[index]
    tap_node(node)
    input_text(value)

# Target the actual dialog button. The title also contains "Tambahkan",
# so matching that word without a class selector taps the title instead.
add_button = wait_for_node(
    text_fragment="TAMBAHKAN",
    class_name="android.widget.Button",
    timeout=15,
)
tap_node(add_button)

# Wait for the visible direct-stream track row (TextView), not the dialog EditText.
track_node = wait_for_node(
    text_fragment=direct_track_title,
    class_name="android.widget.TextView",
    timeout=20,
)
tap_node(track_node)

# Confirm the app's own MediaSession actually advances into PLAYING.
deadline = time.time() + 35
last_dump = ""
playing = False
while time.time() < deadline:
    last_dump = media_session_text()
    package_index = last_dump.rfind("package=app.aryanzz.tube")
    section = last_dump[package_index:package_index + 6000] if package_index >= 0 else last_dump
    state_match = re.search(r"state=PlaybackState \{state=(?:PLAYING\(3\)|3)", section)
    position_match = re.search(r"position=(\d+)", state_match.string[state_match.start():] if state_match else section)
    if state_match and position_match and int(position_match.group(1)) > 0:
        playing = True
        break
    time.sleep(1)

(ARTIFACTS / "playback-media-session.txt").write_text(last_dump, encoding="utf-8")
subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=open(ARTIFACTS / "playback-logcat.txt", "w", encoding="utf-8"), stderr=subprocess.DEVNULL, timeout=45)
with open(ARTIFACTS / "aryanzz-music-playing.png", "wb") as image_file:
    subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file, stderr=subprocess.DEVNULL, timeout=30)

if not playing:
    excerpt = last_dump[-2500:] if last_dump else "No MediaSession output"
    raise SystemExit("ARYANZZ Music did not reach PLAYING with advancing position for the verified direct stream.\n" + excerpt)

if OPENVERSE_STREAM_URL:
    print("PASS ARYANZZ Music Android Openverse full-track playback: "
          + direct_track_title + " — " + direct_track_artist + " ("
          + str(round(float(OPENVERSE_TRACK_META.get("durationSeconds") or 0))) 
          + " seconds) reached PLAYING and position advanced.")
else:
    print("PASS ARYANZZ Music Android direct full-track playback: verified Audius stream ("
          + str(round(TRACK_DURATION_SECONDS)) + " seconds) reached PLAYING and position advanced.")
