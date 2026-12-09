"""Verify an intentionally unsigned, isolated Velora candidate and emit public metadata."""
import argparse
import hashlib
import json
import re
import struct
from pathlib import Path
import zipfile

PACKAGE = "app.aryanzz.velora.music"
MAX_CODE = 2_100_000_000


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def parse_version_codes(current, previous):
    require(bool(re.fullmatch(r"[1-9][0-9]{0,9}", current)), "Invalid candidate versionCode.")
    require(bool(re.fullmatch(r"0|[1-9][0-9]{0,9}", previous)), "Invalid previous versionCode.")
    current, previous = int(current), int(previous)
    require(previous < current <= MAX_CODE, "Candidate versionCode must exceed the verified previous code.")
    return current


def check_unsigned_archive(apk):
    with apk.open("rb") as archive, zipfile.ZipFile(archive) as z:
        names = z.namelist()
        require(len(names) == len(set(names)), "APK contains duplicate ZIP entries.")
        require("AndroidManifest.xml" in names and "classes.dex" in names, "APK manifest or executable missing.")
        require(not any(re.fullmatch(r"META-INF/[^/]+\.(SF|RSA|DSA|EC)", name, re.I) for name in names),
                "JAR/v1 signature found in unsigned candidate.")
        comment = z.comment
    require(not comment, "Unexpected APK ZIP comment.")
    with apk.open("rb") as stream:
        stream.seek(-22, 2)
        footer = stream.read(22)
        require(footer.startswith(b"PK\x05\x06"), "APK ZIP footer missing.")
        central_offset = struct.unpack_from("<I", footer, 16)[0]
        require(central_offset >= 16 and central_offset != 0xFFFFFFFF, "Unsupported ZIP central offset.")
        stream.seek(central_offset - 16)
        require(stream.read(16) != b"APK Sig Block 42", "APK signing block found in unsigned candidate.")


def verification_manifest(apk, badging, current, previous, version_name, commit):
    code = parse_version_codes(current, previous)
    require(bool(re.fullmatch(r"[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,6}", version_name)), "Invalid versionName.")
    require(bool(re.fullmatch(r"[0-9a-f]{40}", commit)), "Invalid source commit.")
    package = re.search(r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", badging, re.M)
    require(package is not None and package.groups() == (PACKAGE, str(code), version_name),
            "APK identity or version differs from candidate request.")
    require("application-label:'Velora'" in badging.splitlines(), "Unexpected APK label.")
    require(not any(line.startswith("application-debuggable") for line in badging.splitlines()), "APK is debuggable.")
    require("android.permission.REQUEST_INSTALL_PACKAGES" not in badging, "Legacy installer permission found.")
    check_unsigned_archive(apk)
    with apk.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"schemaVersion": 1, "applicationId": PACKAGE, "label": "Velora", "versionCode": code,
            "versionName": version_name, "sourceCommit": commit, "unsignedApkSha256": sha,
            "apkSizeBytes": apk.stat().st_size, "debuggable": False, "signed": False, "installable": False,
            "published": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--badging", type=Path, required=True)
    parser.add_argument("--version-code", required=True)
    parser.add_argument("--previous-version-code", required=True)
    parser.add_argument("--version-name", required=True)
    parser.add_argument("--commit", required=True)
    args = parser.parse_args()
    result = verification_manifest(args.apk, args.badging.read_text(encoding="utf-8"),
                                   args.version_code, args.previous_version_code,
                                   args.version_name, args.commit)
    print(json.dumps(result, sort_keys=True, indent=2))


if __name__ == "__main__":
    main()
