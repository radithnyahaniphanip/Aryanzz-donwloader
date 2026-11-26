import re
import subprocess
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


def has_text(value):
    return any(node.get("text") == value or node.get("content-desc") == value for node in nodes())


def has_label(value):
    return any(node.get("text") == value for node in nodes())


def visible_texts():
    result = []
    for node in nodes():
        value = node.get("text") or node.get("content-desc")
        if value and value not in result:
            result.append(value)
    return result


def assert_text(value):
    if not has_text(value):
        raise SystemExit("UI smoke failed: missing " + value + " | visible=" + repr(visible_texts()[:80]))


def has_text_containing(value):
    needle = value.casefold()
    return any(
        needle in (node.get("text", "") + " " + node.get("content-desc", "")).casefold()
        for node in nodes()
    )


def assert_text_containing(value):
    if not has_text_containing(value):
        raise SystemExit("UI smoke failed: missing text containing " + value
                         + " | visible=" + repr(visible_texts()[:80]))


def wait_for_text(value, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if has_text(value):
            return
        time.sleep(0.5)
    assert_text(value)


def wait_for_text_count(value, minimum, timeout=20):
    deadline = time.time() + timeout
    while time.time() < deadline:
        count = sum(1 for node in nodes() if node.get("text") == value)
        if count >= minimum:
            return
        time.sleep(0.5)
    raise SystemExit("UI smoke failed: expected at least " + str(minimum)
                     + " visible copies of " + value + " | visible=" + repr(visible_texts()[:100]))

def scroll_until_text(value, max_swipes=5):
    for _ in range(max_swipes):
        if has_text(value):
            return
        size_output = adb("shell", "wm", "size").stdout
        match = re.search(r"(\\d+)x(\\d+)", size_output)
        width, height = (int(match.group(1)), int(match.group(2))) if match else (1080, 1920)
        x = width // 2
        adb("shell", "input", "swipe",
            str(x), str(int(height * 0.82)),
            str(x), str(int(height * 0.34)), "350")
        time.sleep(0.7)
    assert_text(value)




def wait_for_visible_text_containing(value, timeout_seconds=30):
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        for node in nodes():
            if node.get("class") == "android.widget.EditText":
                continue
            text = node.get("text", "")
            if value.casefold() in text.casefold():
                return
        time.sleep(1)
    raise SystemExit("UI smoke failed: no visible result containing " + value)


def tap_desc(value):
    for _ in range(8):
        for node in nodes():
            if node.get("content-desc") == value:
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


def back_to(value):
    for _ in range(3):
        if has_label(value):
            return
        adb("shell", "input", "keyevent", "4")
        time.sleep(0.7)
    if not has_label(value):
        raise SystemExit("UI smoke failed: did not return to " + value)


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


adb("shell", "pidof", "app.aryanzz.tube")
assert_text("Beranda")
assert_text("Pencarian YouTube")

# Home is the only bottom-navigation destination; settings opens the hub.
tap_desc("Pusat Pengaturan")
assert_text("Pusat Pengaturan")
for item in ["Donghua", "Channel", "Profil", "Koleksi", "Pengaturan", "Nobar"]:
    assert_text(item)

tap_desc("Donghua")
assert_text("Anime & Donghua")
assert_text("Pencarian Anime dan Donghua")
assert_text_containing("Jadwal tayang")
# Search immediately after opening Donghua, while its first catalogue request may
# still be in flight. The newer query must supersede that initial request.
search("Pencarian Anime dan Donghua", "Renegade Immortal", "Jalankan pencarian Donghua")
wait_for_text_count("Renegade Immortal", 2, 20)
back_to("Pusat Pengaturan")

tap_desc("Channel")
assert_text("Pencarian channel")
search("Pencarian channel", "Miawaug", "Jalankan pencarian channel")
wait_for_visible_text_containing("MiawAug", 25)
back_to("Pusat Pengaturan")

tap_desc("Profil")
assert_text("Profil")
assert_text("Masuk")
assert_text("Daftar")
assert_text("Hadiah harian")
back_to("Pusat Pengaturan")

tap_desc("Pengaturan")
assert_text("Pengaturan")
assert_text("Mode Lite")
assert_text("Hemat baterai")
assert_text("Tekstur latar")
scroll_until_text("Preview Lite")
assert_text("Preview baterai")
assert_text("AMOLED")
back_to("Pusat Pengaturan")

adb("shell", "input", "keyevent", "4")
time.sleep(1)
assert_text("Tarik ke bawah untuk memperbarui · gulir untuk video berikutnya.")
wait_for_visible_text_containing("PILIHAN ARYANZZ", 30)
search("Pencarian YouTube", "Miawaug", expect="Hasil pencarian")
assert_text("Hasil pencarian")
wait_for_visible_text_containing("MiawAug", 25)
back_to("Tarik ke bawah untuk memperbarui · gulir untuk video berikutnya.")

tap_desc("Pusat Pengaturan")
tap_desc("Donghua")
assert_text("Anime & Donghua")
assert_text("Pencarian Anime dan Donghua")
wait_for_visible_text_containing("Renegade Immortal", 30)
adb("shell", "pidof", "app.aryanzz.tube")

print("ARYANZZ Tube UI navigation and search smoke passed.")
