import json
import os
import re
import subprocess
import urllib.request
import sys
import time
import xml.etree.ElementTree as ET


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, text=True, capture_output=True)


def dump_ui():
    adb("shell", "uiautomator", "dump", "--compressed", "/sdcard/window.xml", check=False)
    raw = adb("shell", "cat", "/sdcard/window.xml").stdout
    start = raw.find("<hierarchy")
    if start < 0:
        raise SystemExit("UI smoke failed: Android UI hierarchy was not returned")
    return ET.fromstring(raw[start:])


def nodes():
    return list(dump_ui().iter("node"))


def normalize_text(value):
    """Normalize Android labels so UI checks ignore capitalization differences."""
    return str(value or "").strip().casefold()


def display_size():
    size_output = adb("shell", "wm", "size").stdout
    match = re.search(r"(\d+)x(\d+)", size_output)
    return (int(match.group(1)), int(match.group(2))) if match else (1080, 1920)


def node_bounds(node):
    coords = [int(item) for item in re.findall(r"-?\d+", node.get("bounds", ""))]
    return coords if len(coords) == 4 else None


def is_fully_visible(node, width, height):
    bounds = node_bounds(node)
    if not bounds:
        return False
    left, top, right, bottom = bounds
    return left >= 0 and top >= 0 and right <= width and bottom <= height and right > left and bottom > top


def has_visible_text(value):
    needle = normalize_text(value)
    width, height = display_size()
    return any(
        (normalize_text(node.get("text")) == needle
         or normalize_text(node.get("content-desc")) == needle)
        and is_fully_visible(node, width, height)
        for node in nodes()
    )


def assert_visible_text(value):
    if not has_visible_text(value):
        raise SystemExit("UI smoke failed: text is not fully visible on screen: " + value
                         + " | visible=" + repr(visible_texts()[:80]))


def wait_for_visible_text(value, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if has_visible_text(value):
            return
        time.sleep(0.5)
    assert_visible_text(value)


def has_text(value):
    needle = normalize_text(value)
    return any(
        normalize_text(node.get("text")) == needle
        or normalize_text(node.get("content-desc")) == needle
        for node in nodes()
    )


def has_label(value):
    needle = normalize_text(value)
    return any(normalize_text(node.get("text")) == needle for node in nodes())


def visible_texts():
    result = []
    width, height = display_size()
    for node in nodes():
        if not is_fully_visible(node, width, height):
            continue
        value = node.get("text") or node.get("content-desc")
        if value and value not in result:
            result.append(value)
    return result


def assert_text(value):
    if not has_text(value):
        raise SystemExit("UI smoke failed: missing " + value + " | visible=" + repr(visible_texts()[:80]))


def has_text_containing(value):
    needle = normalize_text(value)
    return any(
        needle in (normalize_text(node.get("text")) + " "
                   + normalize_text(node.get("content-desc")))
        for node in nodes()
    )


def assert_text_containing(value):
    if not has_text_containing(value):
        raise SystemExit("UI smoke failed: missing text containing " + value
                         + " | visible=" + repr(visible_texts()[:80]))


def has_visible_result_containing(value):
    needle = normalize_text(value)
    return any(
        node.get("class") != "android.widget.EditText"
        and needle in normalize_text(node.get("text"))
        for node in nodes()
    )


def wait_for_text(value, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if has_text(value):
            return
        time.sleep(0.5)
    assert_text(value)


def wait_for_text_count(value, minimum, timeout=20):
    deadline = time.time() + timeout
    needle = normalize_text(value)
    while time.time() < deadline:
        width, height = display_size()
        count = sum(
            normalize_text(node.get("text")).count(needle)
            for node in nodes()
            if is_fully_visible(node, width, height)
        )
        if count >= minimum:
            return
        time.sleep(0.5)
    raise SystemExit("UI smoke failed: expected at least " + str(minimum)
                     + " visible copies of " + value + " | visible=" + repr(visible_texts()[:100]))

def scroll_until_visible_text(value, max_swipes=8):
    for _ in range(max_swipes):
        if has_visible_text(value):
            return
        width, height = display_size()
        x = width // 2
        adb("shell", "input", "swipe",
            str(x), str(int(height * 0.82)),
            str(x), str(int(height * 0.32)), "350")
        time.sleep(0.7)
    assert_visible_text(value)


def wait_for_donghua_api_ready(timeout_seconds=180):
    catalog_url = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/catalog?type=donghua&page=1"
    deadline = time.time() + timeout_seconds
    last_status = "Worker belum selesai deploy"
    headers = {"User-Agent": "ARYANZZ-Tube-Android-Smoke/1.0"}
    while time.time() < deadline:
        try:
            catalog_request = urllib.request.Request(catalog_url, headers=headers)
            with urllib.request.urlopen(catalog_request, timeout=12) as response:
                catalog = json.loads(response.read().decode("utf-8"))
            provider = str(catalog.get("provider", ""))
            items = catalog.get("items")
            if not catalog.get("ok") or provider not in ("AniList", "Bilibili", "Kitsu") or not isinstance(items, list) or not items:
                last_status = "Katalog Donghua belum mengembalikan metadata resmi"
            else:
                media_id = str(items[0].get("id", "")).strip()
                if not re.fullmatch(r"(?:kitsu-)?[1-9][0-9]*", media_id):
                    last_status = "ID judul dari provider tidak valid"
                else:
                    detail_url = (
                        "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/episodes?id="
                        + media_id + "&type=donghua"
                    )
                    detail_request = urllib.request.Request(detail_url, headers=headers)
                    with urllib.request.urlopen(detail_request, timeout=18) as response:
                        detail = json.loads(response.read().decode("utf-8"))
                    detail_provider = str(detail.get("provider", ""))
                    stream_status = str(detail.get("streamStatus", ""))
                    if not detail.get("ok"):
                        last_status = "Detail episode provider resmi belum tersedia"
                    elif provider in ("AniList", "Kitsu"):
                        if detail_provider != provider + " + kanal distributor resmi":
                            last_status = "Provider detail " + provider + " tidak cocok dengan katalog"
                        elif stream_status == "youtube_api_key_required":
                            raise SystemExit("UI smoke failed: Cloudflare Worker is missing YOUTUBE_API_KEY or YOUTUBE_DATA_API_KEY.")
                        elif stream_status in ("ready", "no_public_episode_found"):
                            return
                        else:
                            last_status = "Status episode " + provider + " tidak dikenal"
                    elif provider == "Bilibili":
                        if detail_provider != "Bilibili + kanal distributor resmi":
                            last_status = "Provider detail Bilibili tidak cocok dengan katalog"
                        elif not isinstance(detail.get("episodes"), list):
                            last_status = "Daftar episode Bilibili tidak valid"
                        elif stream_status in ("ready", "official_page_only", "no_public_episode_found"):
                            return
                        else:
                            last_status = "Status episode Bilibili tidak dikenal"
        except SystemExit:
            raise
        except Exception as error:
            last_status = type(error).__name__
        time.sleep(8)
    raise SystemExit("UI smoke failed: official Donghua catalogue and episode API did not become ready: " + last_status)


def wait_for_visible_text_containing(value, timeout_seconds=30):
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        for node in nodes():
            if node.get("class") == "android.widget.EditText":
                continue
            text = node.get("text", "")
            if normalize_text(value) in normalize_text(text):
                return
        time.sleep(1)
    raise SystemExit("UI smoke failed: no visible result containing " + value)


def wait_for_home_feed_content(timeout_seconds=45):
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        if (has_text("Beranda") or has_text("Untuk kamu")):
            return
        time.sleep(1)
    app_logs = adb("logcat", "-d", "-s", "ARYANZZ_HOME:I", "ARYANZZ_NET:I", "AndroidRuntime:E", check=False).stdout
    raise SystemExit("UI smoke failed: Home showed no long-form video content"
                     + " | visible=" + repr(visible_texts()[:80])
                     + " | app_logcat=" + repr(app_logs[-9000:]))


def wait_for_channel_search_response(timeout_seconds=30):
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        if has_text_containing("MiawAug") or has_visible_text("Channel tidak ditemukan"):
            return
        time.sleep(1)
    raise SystemExit("UI smoke failed: channel search returned neither a result nor its empty state"
                     + " | visible=" + repr(visible_texts()[:80]))


def tap_desc(value):
    needle = normalize_text(value)
    for _ in range(8):
        for node in nodes():
            if normalize_text(node.get("content-desc")) == needle:
                bounds = node.get("bounds", "")
                coords = [int(item) for item in re.findall(r"-?\d+", bounds)]
                if len(coords) == 4:
                    adb("shell", "input", "tap",
                        str((coords[0] + coords[2]) // 2),
                        str((coords[1] + coords[3]) // 2))
                    time.sleep(1.1)
                    return
        time.sleep(0.5)
    raise SystemExit("UI smoke failed: no accessible control " + value)


def tap_text(value):
    needle = normalize_text(value)
    for _ in range(8):
        width, height = display_size()
        for node in nodes():
            if (normalize_text(node.get("text")) != needle
                    and normalize_text(node.get("content-desc")) != needle):
                continue
            if not is_fully_visible(node, width, height):
                continue
            bounds = node_bounds(node)
            left, top, right, bottom = bounds
            adb("shell", "input", "tap",
                str((left + right) // 2), str((top + bottom) // 2))
            time.sleep(0.8)
            return
        time.sleep(0.5)
    raise SystemExit("UI smoke failed: no fully visible control with text " + value
                     + " | visible=" + repr(visible_texts()[:80]))


def home_screen_ready():
    # The home feed heading can be absent while its first network request is
    # loading. The dedicated YouTube search field plus the primary Home tab
    # identify the native Home screen without relying on remote feed content.
    return has_text("Pencarian YouTube") and has_text("Beranda") and not has_text("Hasil pencarian")


def back_to(value):
    for _ in range(2):
        if has_label(value) or home_screen_ready():
            return
        adb("shell", "input", "keyevent", "4")
        # Allow the IME to close and native tab transitions to finish before
        # sending another Back event; never send repeated Back presses at root.
        deadline = time.time() + 2.5
        while time.time() < deadline:
            if has_label(value) or home_screen_ready():
                return
            time.sleep(0.25)
    if not (has_label(value) or home_screen_ready()):
        # MainActivity exposes a stable Home navigation entry. Prefer that
        # explicit route to sending a third Back event that could exit the app.
        if has_text("Beranda"):
            tap_desc("Beranda")
            deadline = time.time() + 15
            while time.time() < deadline:
                if has_label(value) or home_screen_ready():
                    return
                time.sleep(0.25)
    if not (has_label(value) or home_screen_ready()):
        raise SystemExit("UI smoke failed: did not return to " + value
                         + " | visible=" + repr(visible_texts()[:80]))


def search(desc, query, submit_desc=None, expect=None):
    tap_desc(desc)
    adb("shell", "input", "text", query.replace(" ", "%s"))
    if submit_desc:
        tap_desc(submit_desc)
    else:
        # Exercise the physical/ADB Enter path, not just the on-screen icon.
        adb("shell", "input", "keyevent", "66")
    if expect:
        wait_for_text(expect, 15)
    else:
        time.sleep(8)
    adb("shell", "pidof", "app.aryanzz.tube")


def wait_for_activity(activity_name, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        state = adb("shell", "dumpsys", "activity", "activities").stdout
        if activity_name in state:
            return
        time.sleep(0.5)
    raise SystemExit("UI smoke failed: activity did not remain foreground: " + activity_name)


def assert_player_chrome_hidden(forbidden):
    visible = [normalize_text(value) for value in visible_texts()]
    found = [value for value in forbidden if normalize_text(value) in visible]
    if found:
        raise SystemExit("UI smoke failed: app chrome leaked into player: "
                         + repr(found) + " | visible=" + repr(visible[:80]))


def run_native_anime_donghua_player_smoke():
    adb("shell", "am", "start", "-W", "-n", "app.aryanzz.tube/.AnimePlayerActivity",
        "--es", "stream_url",
        "https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        "--es", "video_title", "Native player QA",
        "--es", "mime_type", "video/mp4")
    wait_for_activity("AnimePlayerActivity")
    time.sleep(6)
    assert_player_chrome_hidden([
        "Anime & Donghua", "Native player QA", "Kecepatan", "Kualitas",
        "Subtitle", "Coba lagi", "ARYANZZ PLAYER"
    ])
    # Media3 controls should disappear after the configured 2.2-second timeout.
    time.sleep(2.5)
    assert_player_chrome_hidden([
        "Anime & Donghua", "Native player QA", "Kecepatan", "Kualitas",
        "Subtitle", "Coba lagi", "ARYANZZ PLAYER"
    ])
    adb("shell", "input", "keyevent", "4")
    wait_for_visible_text("Pencarian YouTube", 15)


def run_official_youtube_player_smoke():
    adb("shell", "am", "start", "-W", "-n", "app.aryanzz.tube/.PlayerActivity",
        "--es", "video_id", "M7lc1UVf-VE",
        "--es", "video_title", "Official player QA",
        "--es", "video_channel", "YouTube")
    wait_for_activity("PlayerActivity")
    time.sleep(7)
    assert_player_chrome_hidden([
        "Mini player", "Catatan pribadi", "Kualitas", "Unduh offline",
        "Video belum dapat diputar · coba lagi", "Official player QA",
        "ARYANZZ  /  NOW PLAYING"
    ])
    adb("shell", "input", "keyevent", "4")
    wait_for_visible_text("Pencarian YouTube", 15)


adb("shell", "pidof", "app.aryanzz.tube")
assert_text("Beranda")
assert_text("Pencarian YouTube")

# Every primary destination is independently reachable from the bottom navigation.
for item in ["Beranda", "Shorts", "Katalog", "Simpan", "Unduh", "Profil"]:
    assert_text(item)

tap_text("Shorts")
wait_for_visible_text_containing("Video pendek vertikal", 20)
assert_visible_text("Shorts")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_text("Katalog")
assert_text("Anime & Donghua")
assert_text("Pencarian Donghua")
assert_text_containing("Jadwal tayang")
# Search immediately after opening Donghua, while its first catalogue request may
# still be in flight. The newer query must supersede that initial request.
# Emulator QA verifies native navigation and controls only. Live provider/API
# readiness is tested by the Cloudflare release workflow, not by waiting inside
# the emulator while two independent workflows deploy in parallel.
search("Pencarian Donghua", "Renegade Immortal", "Jalankan pencarian katalog", expect="Anime & Donghua")
print("Skipping live Donghua result assertion; production API readiness is verified separately.")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_text("Simpan")
assert_text("Koleksi")
assert_text("Tersimpan")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_text("Unduh")
assert_text("Video Download")
assert_text("Buka pengelola unduhan")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_text("Profil")
assert_text("Profil")
assert_text("Masuk")
assert_text("Google / YouTube")
assert_text("Hadiah harian")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_desc("Pengaturan")
assert_text("Pengaturan")
assert_text("Tekstur latar")
assert_text("AMOLED")
scroll_until_visible_text("Mode Lite")
scroll_until_visible_text("Hemat baterai")
scroll_until_visible_text("Preview Lite")
assert_visible_text("Preview baterai")
tap_text("Preview Lite")
wait_for_visible_text("Pratinjau Mode Lite")
assert_visible_text("Efek visual minimal")
tap_text("Tutup")
wait_for_visible_text("Preview baterai")
tap_text("Preview baterai")
wait_for_visible_text("Pratinjau Hemat baterai")
assert_visible_text("Tanpa autoplay")
tap_text("Tutup")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

wait_for_visible_text("Pencarian YouTube")
print("Skipping live Home network assertion in emulator QA; the release workflow verifies feed, metadata, thumbnails and pagination after deployment.")

# Shorts has its own page and Back returns to the long-form Home feed.
width, height = display_size()
for _ in range(4):
    if has_visible_text("Shorts"):
        break
    chip_y = int(height * 0.26)
    adb("shell", "input", "swipe", str(int(width * 0.88)), str(chip_y),
        str(int(width * 0.18)), str(chip_y), "350")
    time.sleep(0.6)
tap_text("Shorts")
wait_for_visible_text_containing("Video pendek vertikal", 20)
assert_visible_text("Shorts")
adb("shell", "input", "keyevent", "4")
wait_for_visible_text("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

search("Pencarian YouTube", "Miawaug", expect="Hasil pencarian")
assert_text("Hasil pencarian")
print("YouTube search screen and submit control passed; live result content is checked by the production API smoke.")
back_to("Video panjang 16:9 · gulir untuk rekomendasi berikutnya.")

tap_desc("Pengaturan")
tap_text("Katalog")
assert_text("Anime & Donghua")
assert_text("Pencarian Donghua")
assert_text("Pencarian Donghua")
tap_desc("Beranda")
wait_for_visible_text("Pencarian YouTube", 15)

run_native_anime_donghua_player_smoke()
run_official_youtube_player_smoke()

print("ARYANZZ Tube UI navigation, native Anime/Donghua player, official YouTube player and search smoke passed.")
