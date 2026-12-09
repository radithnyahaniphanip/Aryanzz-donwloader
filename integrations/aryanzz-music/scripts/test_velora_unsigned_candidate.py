"""Exercise the verifier with non-installable synthetic ZIPs; do not use real signing keys."""
import hashlib
import io
import struct
import unittest
from types import SimpleNamespace
import zipfile
from velora_unsigned_candidate import verification_manifest


class MemoryApk:
    def __init__(self, raw):
        self.raw = raw

    def open(self, mode):
        assert mode == "rb"
        return io.BytesIO(self.raw)

    def stat(self):
        return SimpleNamespace(st_size=len(self.raw))


class CandidateTest(unittest.TestCase):
    def test_identity_and_unsigned_guards(self):
        initial = io.BytesIO()
        with zipfile.ZipFile(initial, "w") as z:
            z.writestr("AndroidManifest.xml", "test fixture, not a real manifest")
            z.writestr("classes.dex", "test fixture, not executable")
        apk = MemoryApk(initial.getvalue())
        badging = "package: name='app.aryanzz.velora.music' versionCode='42' versionName='1.3.0'\napplication-label:'Velora'\n"
        def verify(apk_path=apk, text=badging, previous="41"):
            return verification_manifest(apk_path, text, "42", previous, "1.3.0", "a" * 40)
        self.assertEqual(verify()["unsignedApkSha256"], hashlib.sha256(apk.raw).hexdigest())
        self.assertFalse(verify()["installable"])
        for prefix, replacement in [
            ("app.aryanzz.velora.music", "app.aryanzz.velora.preview.next"),
            ("versionCode='42'", "versionCode='43'"),
            ("application-label:'Velora'", "application-label:'Auralys'"),
        ]:
            with self.assertRaises(ValueError):
                verify(text=badging.replace(prefix, replacement))
        for injected in ["application-debuggable", "uses-permission: name='android.permission.REQUEST_INSTALL_PACKAGES'"]:
            with self.assertRaises(ValueError):
                verify(text=badging + injected + "\n")
        with self.assertRaises(ValueError):
            verify(previous="42")
        v1 = io.BytesIO(apk.raw)
        with zipfile.ZipFile(v1, "a") as z:
            z.writestr("META-INF/TEST.RSA", "test fixture")
        with self.assertRaisesRegex(ValueError, "v1 signature"):
            verify(apk_path=MemoryApk(v1.getvalue()))
        raw = apk.read_bytes()
        central = struct.unpack_from("<I", raw, len(raw) - 6)[0]
        sig = b"APK Sig Block 42"
        replaced = bytearray(raw[:central] + sig + raw[central:])
        struct.pack_into("<I", replaced, len(replaced) - 6, central + len(sig))
        with self.assertRaisesRegex(ValueError, "APK signing block"):
            verify(apk_path=MemoryApk(bytes(replaced)))


if __name__ == "__main__":
    unittest.main()
