"""Exercise the verifier with non-installable synthetic ZIPs; do not use real signing keys."""
import hashlib
from pathlib import Path
import struct
import tempfile
import unittest
import zipfile
from velora_unsigned_candidate import verification_manifest


class CandidateTest(unittest.TestCase):
    def test_identity_and_unsigned_guards(self):
        with tempfile.TemporaryDirectory() as d:
            apk = Path(d) / "candidate.apk"
            with zipfile.ZipFile(apk, "w") as z:
                z.writestr("AndroidManifest.xml", "test fixture, not a real manifest")
                z.writestr("classes.dex", "test fixture, not executable")
            badging = "package: name='app.aryanzz.velora.music' versionCode='42' versionName='1.3.0'\napplication-label:'Velora'\n"
            def verify(apk_path=apk, text=badging, previous="41"):
                return verification_manifest(apk_path, text, "42", previous, "1.3.0", "a" * 40)
            self.assertEqual(verify()["unsignedApkSha256"], hashlib.sha256(apk.read_bytes()).hexdigest())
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
            v1 = Path(d) / "v1.apk"
            v1.write_bytes(apk.read_bytes())
            with zipfile.ZipFile(v1, "a") as z:
                z.writestr("META-INF/TEST.RSA", "test fixture")
            with self.assertRaisesRegex(ValueError, "v1 signature"):
                verify(apk_path=v1)
            v2 = Path(d) / "v2.apk"
            raw = apk.read_bytes()
            central = struct.unpack_from("<I", raw, len(raw) - 6)[0]
            sig = b"APK Sig Block 42"
            replaced = bytearray(raw[:central] + sig + raw[central:])
            struct.pack_into("<I", replaced, len(replaced) - 6, central + len(sig))
            v2.write_bytes(replaced)
            with self.assertRaisesRegex(ValueError, "APK signing block"):
                verify(apk_path=v2)


if __name__ == "__main__":
    unittest.main()
