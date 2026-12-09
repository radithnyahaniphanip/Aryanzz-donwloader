"""Android UI contract for Velora's isolated home preferences (no account/media dependency)."""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as E

APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora")
DUMP = "/data/local/tmp/velora-home-smoke.xml"


def adb(*args, timeout=23):
    return subprocess.run(["adb", *args], check=True, capture_output=True, text=True, timeout=timeout).stdout


def read_ui():
    adb("shell", "rm", "-f", DUMP)
    output = adb("shell", "uiautomator", "dump", DUMP)
    if "dumped to" not in output:
        raise RuntimeError(output.strip())
    return E.fromstring(adb("shell", "cat", DUMP))


def find(label, checked=None):
    failure = "no layout"
    for _ in range(6):
        try:
            tree = read_ui()
            visible = [n for n in tree.iter("node") if n.get("text") == label or n.get("content-desc") == label]
            for node in visible:
                if checked is None or node.get("checked") == checked:
                    return node
            failure = "visible labels: " + str([n.get("text") for n in tree.iter("node") if n.get("text")][:30])
        except (RuntimeError, subprocess.SubprocessError, E.ParseError) as exc:
            failure = str(exc)
        time.sleep(0.5)
    raise AssertionError(f"Missing {label!r}, expected checked={checked!r}; {failure}")


def tap(label, checked=None):
    node = find(label, checked)
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def launch():
    adb("shell", "am", "force-stop", APP)
    adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
    find("Atur Beranda")


launch()
tap("Atur Beranda")
tap("Baru diputar", "true")
tap("BATAL")
tap("Atur Beranda")
tap("Baru diputar", "true")
tap("SIMPAN")
tap("Atur Beranda")
find("Baru diputar", "false")
tap("BATAL")
launch()
tap("Atur Beranda")
find("Baru diputar", "false")
tap("BATAL")
print("PASS Velora Home: cancel discards draft and save persists after restart")
