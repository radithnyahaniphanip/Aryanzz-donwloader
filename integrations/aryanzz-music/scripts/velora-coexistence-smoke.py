"""Install the known prior and new isolated previews on the synthetic CI emulator."""
import hashlib
import os
from pathlib import Path
import subprocess

OLD = "app.aryanzz.velora.preview"
NEW = "app.aryanzz.velora.preview.next"
PRIOR = Path("velora-prior/Velora-QA.apk")
EXPECTED_PRIOR = "b6ea331893fb90a4753540238e60b6e1ca00635c572787a5671ed3ae3f5efd87"


def adb(*args):
    return subprocess.run(["adb", *args], check=True, capture_output=True,
                          text=True, timeout=60).stdout.strip()


assert os.environ.get("VELORA_QA_PACKAGE") == NEW, "Must test the new side-by-side package"
assert hashlib.sha256(PRIOR.read_bytes()).hexdigest() == EXPECTED_PRIOR, "Wrong earlier Preview"
# New is already installed and exercised by the preceding entry-point tests.
assert adb("shell", "pm", "path", NEW).startswith("package:")
assert adb("install", "-g", str(PRIOR)).endswith("Success")
assert adb("shell", "pm", "path", OLD).startswith("package:")
assert adb("shell", "pm", "path", NEW).startswith("package:")
old_uid = adb("shell", "run-as", OLD, "id", "-u")
new_uid = adb("shell", "run-as", NEW, "id", "-u")
assert old_uid.isdecimal() and new_uid.isdecimal() and old_uid != new_uid, "Expected independent Android UIDs"
# Sentinels are written only to the disposable emulator app sandboxes.
assert adb("shell", f"run-as {OLD} touch velora-coexistence-qa-marker") == ""
assert adb("shell", f"run-as {NEW} ls velora-coexistence-qa-marker 2>/dev/null; true") == ""
assert adb("shell", f"run-as {OLD} ls velora-coexistence-qa-marker") == "velora-coexistence-qa-marker"
print("PASS Velora Preview Baru coexists with the known older APK in independent app sandboxes")
