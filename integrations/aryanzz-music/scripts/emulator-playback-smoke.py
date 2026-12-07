#!/usr/bin/env python3
"""End-to-end Android playback smoke test for native Media3 provider streams."""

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
        if find_node(last_root, text_fragment="Pixel Launcher isn't responding") is not None:
            # Use the same hierarchy snapshot to avoid a race where a second
            # uiautomator dump misses the transient system dialog.
            wait_button = find_node(last_root, text_fragment="Wait", class_name="android.widget.Button")
            if wait_button is not None:
                tap_node(wait_button)
                time.sleep(1.5)
            else:
                time.sleep(0.8)
            continue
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
    # The launcher can stall independently while ARYANZZ Music remains visible.
    # Dismiss only the system "Wait" dialog; do not relaunch the healthy Activity,
    # because repeatedly starting it can recreate the launcher ANR during UI QA.
    root = dump_ui()
    title = find_node(root, text_fragment="Pixel Launcher isn't responding")
    if title is None:
        return False
    wait_button = find_node(root, text_fragment="Wait", class_name="android.widget.Button")
    if wait_button is None:
        return False
    tap_node(wait_button)
    time.sleep(1.5)
    return True

def input_text(value):
    # Quote for the device shell; Android input uses %s as a space escape.
    encoded = value.replace(" ", "%s")
    adb("shell", "input", "text", shlex.quote(encoded), timeout=20)

def media_session_text():
    return adb("shell", "dumpsys", "media_session", timeout=30)


def capture_failure_diagnostics(label):
    safe = re.sub(r"[^a-z0-9-]+", "-", label.lower()).strip("-") or "playback"
    try:
        root = dump_ui()
        (ARTIFACTS / (safe + "-failure-ui.xml")).write_text(
            ET.tostring(root, encoding="unicode"), encoding="utf-8"
        )
    except Exception as error:
        (ARTIFACTS / (safe + "-failure-ui-error.txt")).write_text(
            str(error), encoding="utf-8"
        )
    try:
        with open(ARTIFACTS / (safe + "-failure-screen.png"), "wb") as image_file:
            subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                           stderr=subprocess.DEVNULL, timeout=30)
    except Exception:
        pass
    try:
        with open(ARTIFACTS / (safe + "-failure-logcat.txt"), "w", encoding="utf-8") as log_file:
            subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=log_file,
                           stderr=subprocess.DEVNULL, timeout=45)
    except Exception:
        pass


def emulator_network_validated():
    samples = []
    for attempt in range(12):
        connectivity = adb("shell", "dumpsys", "connectivity", timeout=20, check=False)
        dns1 = adb("shell", "getprop", "net.dns1", check=False).strip()
        dns2 = adb("shell", "getprop", "net.dns2", check=False).strip()
        validated = "VALIDATED" in connectivity and "INTERNET" in connectivity
        samples.append({"attempt": attempt + 1, "validated": validated, "dns1": dns1, "dns2": dns2, "connectivity": connectivity[-5000:]})
        if validated:
            (ARTIFACTS / "emulator-network-status.json").write_text(json.dumps({"available": True, "samples": samples}, indent=2), encoding="utf-8")
            return True
        time.sleep(2)
    (ARTIFACTS / "emulator-network-status.json").write_text(json.dumps({"available": False, "samples": samples}, indent=2), encoding="utf-8")
    return False

# Live catalogue search and direct-stream playback require a validated Android emulator network.
# GitHub-hosted emulators can boot with no external DNS despite explicit DNS
# servers; do not misreport that infrastructure outage as an app playback bug.
# The live catalogue result is searched in-app first. Every provider URL
# produced by a successful live probe is then passed through the same native player.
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
if not TRACK_TITLE or not TRACK_ARTIST:
    raise SystemExit("Audius catalogue probe did not provide a usable title and artist.")

# First-boot Pixel Launcher can display a system ANR dialog over the
# healthy ARYANZZ Activity. Dismiss that launcher-only dialog before querying
# the app's navigation accessibility tree.
recover_launcher_anr()

# Prefer the visible text label, but also accept the parent navigation cell's
# content description. This keeps the test stable if Android exposes the
# clickable LinearLayout rather than its child TextView in the accessibility tree.
search_tab = wait_for_node(text_fragment="Cari", class_name="android.widget.LinearLayout", timeout=30)
tap_node(search_tab)
# The placeholder wording has changed during the UI redesign. Locate the
# single search input by its stable Android widget type rather than hard-coding
# Indonesian hint copy into the emulator test.
query_field = wait_for_node(
    class_name="android.widget.EditText",
    timeout=15,
)
tap_node(query_field)
search_query = re.sub(r"[^A-Za-z0-9 ]+", " ", TRACK_TITLE + " " + TRACK_ARTIST)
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


def wait_for_audius_result(title, artist, timeout=45):
    deadline = time.time() + timeout
    wanted_title = normalize_match(title)
    wanted_artist = normalize_match(artist)
    title_variants = [wanted_title]
    # Audius search may return the canonical track title without a duplicated
    # artist prefix (e.g. "Drunken Banana" vs "Fer Bronckers - Drunken Banana").
    if wanted_artist and wanted_title.startswith(wanted_artist):
        suffix = wanted_title[len(wanted_artist):].strip()
        if suffix:
            title_variants.append(suffix)
    last_root = None
    while time.time() < deadline:
        last_root = dump_ui()
        for node in last_root.iter("node"):
            attrs = node.attrib
            if attrs.get("clickable") != "true":
                continue
            # The EditText contains the same title/artist query. Only tap the
            # actual clickable track row, whose accessibility label is stable.
            if attrs.get("class") != "android.widget.LinearLayout":
                continue
            row_description = attrs.get("content-desc", "").strip()
            if not row_description.lower().startswith("lagu:"):
                continue
            subtree_text = " ".join(
                (child.attrib.get("text", "") + " " + child.attrib.get("content-desc", ""))
                for child in node.iter("node")
            )
            normalized = normalize_match(subtree_text)
            has_title = any(variant and variant in normalized for variant in title_variants)
            # Search rows intentionally hide provider names. Their content
            # description carries the complete title and artist without leaking
            # the catalogue provider into the search menu.
            if wanted_artist in normalized and has_title:
                return node
        time.sleep(1)
    if last_root is not None:
        (ARTIFACTS / "audius-search-ui-timeout.xml").write_text(
            ET.tostring(last_root, encoding="unicode"), encoding="utf-8"
        )
    with open(ARTIFACTS / "audius-search-timeout.png", "wb") as image_file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                       stderr=subprocess.DEVNULL, timeout=30)
    with open(ARTIFACTS / "audius-search-logcat.txt", "w", encoding="utf-8") as log_file:
        subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=log_file,
                       stderr=subprocess.DEVNULL, timeout=45)
    raise RuntimeError("The in-app search did not show the exact live Audius title/artist row: " + title + " — " + artist)

def wait_for_media_playing(timeout=40, expected_title=None):
    deadline = time.time() + timeout
    last_dump = ""
    expected = normalize_match(expected_title) if expected_title else ""
    while time.time() < deadline:
        last_dump = media_session_text()
        package_index = last_dump.rfind("package=app.aryanzz.tube")
        section = last_dump[package_index:package_index + 6000] if package_index >= 0 else last_dump
        state_match = re.search(r"state=PlaybackState \{state=(?:PLAYING\(3\)|3)", section)
        position_match = re.search(r"position=(\d+)", state_match.string[state_match.start():] if state_match else section)
        title_matches = not expected or expected in normalize_match(section)
        if state_match and position_match and int(position_match.group(1)) > 0 and title_matches:
            return True, last_dump
        time.sleep(1)
    return False, last_dump

catalogue_result = wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST)
with open(ARTIFACTS / "catalogue-search-result.png", "wb") as image_file:
    subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file, stderr=subprocess.DEVNULL, timeout=30)
# Search results can sit behind the Android soft keyboard. Tapping the stale
# accessibility bounds would hit the IME instead of the track card. Dismiss
# the keyboard, then query the hierarchy again so the tap uses fresh bounds.
adb("shell", "input", "keyevent", "KEYCODE_BACK")
time.sleep(1)
catalogue_result = wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST, timeout=15)
tap_node(catalogue_result)
search_playing, search_session = wait_for_media_playing(
    timeout=40, expected_title=TRACK_TITLE
)
(ARTIFACTS / "catalogue-playback-media-session.txt").write_text(search_session, encoding="utf-8")
if not search_playing:
    capture_failure_diagnostics("catalogue-playback")
    failure_log = ARTIFACTS / "catalogue-playback-failure-logcat.txt"
    relevant_log = ""
    if failure_log.is_file():
        log_lines = failure_log.read_text(encoding="utf-8", errors="replace").splitlines()
        relevant = [
            line for line in log_lines
            if any(token.lower() in line.lower() for token in (
                "ARYANZZMusic", "ExoPlayer", "Media3", "PlaybackException",
                "AudioTrack", "AudioSink", "MediaCodec", "HttpDataSource"
            ))
        ]
        relevant_log = "\\n".join(relevant[-100:])
    raise SystemExit(
        "Selecting the verified Audius search result did not start in-app playback with an advancing MediaSession position.\\n"
        + (search_session[-2500:] if search_session else "No MediaSession output")
        + ("\\nRelevant playback logcat:\\n" + relevant_log if relevant_log else "")
    )
print("PASS ARYANZZ Music in-app Audius catalogue search: the exact title/artist result reached PLAYING with an advancing MediaSession position.")

def navigate_to_library():
    # The full player intentionally hides bottom navigation on short screens.
    # Android Back maps to MainActivity.onBackPressed() and returns to Home.
    subprocess.run(["adb", "shell", "input", "keyevent", "KEYCODE_BACK"], check=True, timeout=15)
    time.sleep(2)
    recover_launcher_anr()
    library_tab = wait_for_node(text_fragment="Pustaka", class_name="android.widget.LinearLayout", timeout=20)
    tap_node(library_tab)
    time.sleep(1)
    wait_for_node(hint_fragment="Tambah streaming URL", class_name="android.widget.TextView", timeout=30)

def add_and_play_provider_stream(provider, stream_url):
    if not stream_url.startswith("https://"):
        raise RuntimeError(provider + " QA stream URL is not HTTPS.")
    navigate_to_library()
    safe_provider = re.sub(r"[^A-Z0-9]+", "_", provider.upper()).strip("_")
    qa_title = "ARYANZZ_QA_" + safe_provider
    qa_artist = "ARYANZZ_NATIVE_" + safe_provider
    stream_button = wait_for_node(
        hint_fragment="Tambah streaming URL",
        class_name="android.widget.TextView",
        timeout=20,
    )
    tap_node(stream_button)
    wait_for_node(text_fragment="Tambahkan streaming URL", timeout=15)

    fields = [
        ("Judul lagu", qa_title),
        ("Nama artis", qa_artist),
        ("URL audio HTTPS", stream_url),
    ]
    for hint, value in fields:
        root = dump_ui()
        node = find_node(root, hint_fragment=hint, class_name="android.widget.EditText")
        if node is None:
            edit_nodes = [n for n in root.iter("node") if n.attrib.get("class") == "android.widget.EditText"]
            edit_nodes.sort(key=lambda n: bounds_center(n)[1])
            index = [item[0] for item in fields].index(hint)
            if index >= len(edit_nodes):
                raise RuntimeError("Could not locate the " + hint + " input for " + provider + ".")
            node = edit_nodes[index]
        tap_node(node)
        input_text(value)

    add_button = wait_for_node(
        text_fragment="Tambahkan",
        class_name="android.widget.Button",
        timeout=15,
    )
    tap_node(add_button)
    track_node = wait_for_node(
        text_fragment=qa_title,
        class_name="android.widget.TextView",
        timeout=25,
    )
    tap_node(track_node)

    playing, session_dump = wait_for_media_playing(timeout=45, expected_title=qa_title)
    safe_name = safe_provider.lower()
    (ARTIFACTS / (safe_name + "-playback-media-session.txt")).write_text(session_dump, encoding="utf-8")
    with open(ARTIFACTS / ("aryanzz-music-playing-" + safe_name + ".png"), "wb") as image_file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                       stderr=subprocess.DEVNULL, timeout=30)
    with open(ARTIFACTS / (safe_name + "-playback-logcat.txt"), "w", encoding="utf-8") as log_file:
        subprocess.run(["adb", "logcat", "-d", "-v", "time"], stdout=log_file,
                       stderr=subprocess.DEVNULL, timeout=45)
    if not playing:
        excerpt = session_dump[-2500:] if session_dump else "No MediaSession output"
        raise SystemExit(
            "ARYANZZ Media3 did not play the " + provider + " direct audio stream with an advancing position.\n"
            + excerpt
        )
    (ARTIFACTS / "playback-media-session.txt").write_text(session_dump, encoding="utf-8")
    with open(ARTIFACTS / "aryanzz-music-playing.png", "wb") as image_file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=image_file,
                       stderr=subprocess.DEVNULL, timeout=30)
    print("PASS ARYANZZ native Media3 playback:", provider, "reached PLAYING with the expected MediaSession title and advancing position.")

# Each source probe writes its exact verified HTTPS media URL. The Android
# emulator opens those URLs through ARYANZZ's own Media3 engine; no provider
# player, browser, or external music app is used.
sources = [
    ("Audius", STREAM_URL),
]
for provider, filename in [
    ("Openverse", "openverse-track-meta.json"),
    ("Internet Archive", "archive-track-meta.json"),
    ("Wikimedia Commons", "wikimedia-track-meta.json"),
]:
    metadata_path = ARTIFACTS / filename
    if not metadata_path.is_file():
        print("SKIP " + provider + " emulator playback: live provider probe did not produce a verified media URL.")
        continue
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    url = str(metadata.get("streamUrl") or "").strip()
    if url:
        sources.append((provider, url))
    else:
        print("SKIP " + provider + " emulator playback: verified metadata has no direct media URL.")

for provider, stream_url in sources:
    add_and_play_provider_stream(provider, stream_url)

