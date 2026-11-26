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


def assert_text(value):
    if not has_text(value):
        raise SystemExit("UI smoke failed: missing " + value)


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


def search(desc, query, action_desc):
    tap_desc(desc)
    adb("shell", "input", "text", query.replace(" ", "%s"))
    time.sleep(0.5)
    tap_desc(action_desc)
    time.sleep(8)
    adb("shell", "pidof", "app.aryanzz.tube")


adb("shell", "pidof", "app.aryanzz.tube")
assert_text("Beranda")
assert_text("Pencarian YouTube")

# Home is the only bottom-navigation destination; settings opens the hub.
tap_desc("Pusat Pengaturan")
assert_text("Pusat Pengaturan")
for item in ["Donghua", "Channel", "Profil", "Koleksi", "Studio", "Pengaturan", "Jadwal", "Nobar"]:
    assert_text(item)

tap_desc("Donghua")
assert_text("Anime & Donghua")
assert_text("Pencarian Anime dan Donghua")
back_to("Pusat Pengaturan")

tap_desc("Channel")
assert_text("Pencarian channel")
search("Pencarian channel", "Miawaug", "Jalankan pencarian channel")
wait_for_visible_text_containing("MiawAug", 25)
back_to("Pusat Pengaturan")

tap_desc("Profil")
assert_text("Profil")
assert_text("Hadiah harian")
back_to("Pusat Pengaturan")

tap_desc("Pengaturan")
assert_text("Pengaturan")
assert_text("Mode Lite")
assert_text("Hemat baterai")
assert_text("AMOLED")
back_to("Pusat Pengaturan")

adb("shell", "input", "keyevent", "4")
time.sleep(1)
assert_text("Rekomendasi video YouTube dan Shorts.")
wait_for_visible_text_containing("PILIHAN ARYANZZ", 30)
search("Pencarian YouTube", "Miawaug", "Jalankan pencarian YouTube")
assert_text("Hasil pencarian")
wait_for_visible_text_containing("MiawAug", 25)
back_to("Rekomendasi video YouTube dan Shorts.")

tap_desc("Pusat Pengaturan")
tap_desc("Donghua")
search("Pencarian Anime dan Donghua", "Battle Through the Heavens", "Jalankan pencarian Donghua")
assert_text("Anime & Donghua")
wait_for_visible_text_containing("Battle Through the Heavens", 30)
adb("shell", "pidof", "app.aryanzz.tube")

print("ARYANZZ Tube UI navigation and search smoke passed.")
