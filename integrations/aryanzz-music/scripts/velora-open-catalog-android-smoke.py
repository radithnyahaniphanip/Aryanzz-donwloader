#!/usr/bin/env python3
"""Velora open-catalog Android acceptance with actual authorized audio."""

import os
import re
import shlex
import subprocess
import time
import xml.etree.ElementTree as ET

APP = os.environ.get("VELORA_QA_PACKAGE", "app.aryanzz.velora")
ACTIVITY = APP + "/app.aryanzz.music.MainActivity"
TITLE = "Gamelan angka 1 Kraton Ngayogyakarta"
ARTIST = "RTB45"
LICENSE = "CC BY 4.0"
PROVIDER = "Wikimedia Commons"
STREAM_ID = "wikimedia_commons:commons-121870274"
QUERY = TITLE
CASE = os.environ.get("VELORA_OPEN_QA_CASE", "")
if CASE == "gamelan":
    # Alias cannot be trusted as a fallback title search; check the exact immutable ID.
    QUERY = "Gamelan Yogyakarta"
elif CASE == "samba":
    TITLE = QUERY = "Samba par ici"
    ARTIST = "Rebonnat Mostha"
    LICENSE = "CC BY-SA 3.0"
    PROVIDER = "jamendo"
    STREAM_ID = "openverse:87bcf176-a2d4-457e-aba6-a667a113bf29"
elif CASE == "baksa-kembang":
    QUERY = "Tari Baksa Kembang"
    TITLE = "Musik Pengiring Tari Baksa Kembang"
    ARTIST = "Ardzun"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-132304866"
elif CASE == "japin-sigam":
    TITLE = QUERY = "Musik Pengiring Tari Japin Sigam"
    ARTIST = "Ardzun"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-132304865"
elif CASE == "link-dj-striden":
    QUERY = "https://commons.wikimedia.org/?curid=190911121"
    TITLE = "Level Three"
    ARTIST = "DJ Striden"
    LICENSE = "CC BY 4.0"
    STREAM_ID = "wikimedia_commons:commons-190911121"
elif CASE == "don-dapdape":
    QUERY = "Don Dapdape"
    TITLE = "Don Dapdape (Balinese Folksong)"
    ARTIST = "Anggabuana"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-123394791"
elif CASE == "english-vocals":
    # Paul Dreifus's own CC BY-SA recording contains actual English vocals.
    TITLE = QUERY = "Wikipedia Pop Anthem"
    ARTIST = "Paul Dreifus"
    LICENSE = "CC BY-SA 3.0"
    STREAM_ID = "wikimedia_commons:commons-18420496"
elif CASE == "lir-ilir":
    QUERY = "Gending Lir Ilir"
    TITLE = "Gending Lir-Ilir"
    ARTIST = "Dewinta Sanggar Seni Laras Siwi"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-133449243"
elif CASE == "acoustic-shuffle":
    QUERY = "Acoustic Shuffle RiverCO"
    TITLE = "AcousticShuffle"
    ARTIST = "RiverCO"
    LICENSE = "CC BY-SA 3.0"
    STREAM_ID = "wikimedia_commons:commons-7733334"
elif CASE == "gundhul":
    QUERY = "Gundul Gundul Pacul"
    TITLE = "Gundhul-Gundhul Pacul"
    ARTIST = "Putri Sari Wahyuningsih Sekar Kinanthi Kidung Wening"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-181568036"
elif CASE == "disco-con-tutti":
    TITLE = QUERY = "Disco con Tutti"
    ARTIST = "Kevin MacLeod"
    LICENSE = "CC BY 4.0"
    PROVIDER = "Incompetech"
    STREAM_ID = "incompetech:USUAN1200091"
elif CASE == "roman-song-ccmixter":
    TITLE = QUERY = "Roman Song"
    STREAM_ID = "ccmixter:70943"
elif CASE == "gregaras-funkwhale":
    TITLE = QUERY = "Dubstep track 02"
    STREAM_ID = "funkwhale:open-audio-468454"
elif CASE == "funkwhale-page2":
    QUERY = "remix"
    TITLE = "Airship song (orchestral remix)"
    STREAM_ID = "funkwhale:open-audio-522706"
elif CASE == "reviewed-audius":
    TITLE = QUERY = "Our Feet Will Have Wings"
    STREAM_ID = "audius:4gd4y"
elif CASE == "official-audius":
    QUERY = "Arcadia 2020"
    TITLE = "Arcadia 2020"
    ARTIST = "deadmau5"
    STREAM_ID = "audius:2lkqG"
elif CASE == "elemusic":
    QUERY = TITLE = "Midnight on the Coastline"
    ARTIST = "eleMusic"
    STREAM_ID = "elemusic:01-midnight-on-the-coastline"
elif CASE == "dogmazic":
    QUERY = "Freak hop"
    TITLE = "Freak hop (Pakupaku)"
    ARTIST = "Hiphop domain"
    STREAM_ID = "dogmazic:771"
elif CASE == "dj-jakarta":
    QUERY = "Keep On Dancing We Are Neurotic"
    TITLE = "Keep On Dancing"
    ARTIST = "We Are NEUROTIC"
    STREAM_ID = "audius:6NzMl"
elif CASE == "dj-world-cup":
    QUERY = "Alva Gracia"
    TITLE = "Producers World Cup 2022 - Indonesia"
    ARTIST = "Alva Gracia"
    STREAM_ID = "audius:xyO2X"
elif CASE == "dj-international-remix":
    QUERY = "DJ Kerfuffle"
    TITLE = "Kerfuffle (Gabriel G Remix)"
    ARTIST = "AFM"
    STREAM_ID = "internet_archive:MNF033_AFM--Sometimes_EP-05_AFM_-_Kerfuffle_Gabriel_G_Remix.mp3"
elif CASE == "archive-netlabel":
    QUERY = "Kota Hujan Lepas Landas"
    TITLE = "Kota Hujan (Feat.All_Musicians)"
    ARTIST = "Lepas Landas"
    STREAM_ID = "internet_archive:hujan027-04_-_Lepas_Landas_-_Kota_Hujan_Feat.All_Musicians.mp3"
    LICENSE = "CC BY 3.0"
    PROVIDER = "Internet Archive"
elif CASE == "empty-search":
    QUERY = "zzqxmwpb velora zzqvlnomatch"
elif CASE == "live-input":
    QUERY = "Euphoryn Gila"
    TITLE = "Gila"
    ARTIST = "Euphoryn"
    STREAM_ID = "audius:V5ZymOa"
elif CASE == "latest-release":
    QUERY = "rilisan terbaru"
elif CASE == "commercial-indo":
    QUERY = "Pop Indonesia"
    TITLE = "Gila"
    ARTIST = "Euphoryn"
    STREAM_ID = "audius:V5ZymOa"
elif CASE == "indonesia-audius":
    QUERY = "Reikko"
    TITLE = "notice me"
    ARTIST = "Reikko"
    STREAM_ID = "audius:QN7pJd9"
elif CASE == "indexed-jamendo":
    TITLE = "Hujan"
    QUERY = "Hujan Kurnia Destrianto"
    ARTIST = "Kurnia Destrianto"
    LICENSE = "CC BY-SA 3.0"
    PROVIDER = "jamendo"
    STREAM_ID = "openverse:c1e32858-9d3b-4c6c-bf62-c9a70177891d"
elif CASE == "cublak":
    QUERY = "Cublak Cublak Suweng"
    TITLE = "Cublak-Cublak Suweng"
    ARTIST = "Kinanthi Nugroho Fandy Aprianto Rohman"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-185455337"
elif CASE == "link-commons":
    QUERY = "https://commons.wikimedia.org/?curid=133449243"
    TITLE = "Gending Lir-Ilir"
    ARTIST = "Dewinta Sanggar Seni Laras Siwi"
    LICENSE = "CC BY-SA 4.0"
    STREAM_ID = "wikimedia_commons:commons-133449243"
elif CASE == "link-apple":
    QUERY = "https://music.apple.com/id/song/fixture/456"
elif CASE == "link-invalid":
    QUERY = "https://youtube.com.example.test/watch?v=jV1vkHv4zq8"
elif CASE == "link-jamendo-manual":
    QUERY = "https://www.jamendo.com/track/1109748"
elif CASE == "link-samba-openverse":
    QUERY = "https://www.jamendo.com/track/1109748"
    TITLE = "Samba par ici"
    ARTIST = "Rebonnat Mostha"
    LICENSE = "CC BY-SA 3.0"
    PROVIDER = "jamendo"
    STREAM_ID = "openverse:87bcf176-a2d4-457e-aba6-a667a113bf29"
elif CASE == "link-commons-openverse":
    QUERY = "https://commons.wikimedia.org/?curid=133449243"
EXACT_COMMONS = CASE in ("japin-sigam", "english-vocals", "link-dj-striden", "don-dapdape")
SCOPE = "Cakupan pencarian: Musik berlisensi terbuka"
MANUAL_WIKIMEDIA = os.environ.get("VELORA_QA_MANUAL_WIKIMEDIA") == "true" or CASE == "link-jamendo-manual"
MANUAL_LABEL = ("Openverse" if CASE in ("link-samba-openverse", "link-commons-openverse")
                else "Wikimedia Commons" if MANUAL_WIKIMEDIA else "")
QUIET = os.environ.get("VELORA_QA_QUIET_UI") == "true"
ORDINARY = os.environ.get("VELORA_QA_ORDINARY_EXACT") == "true"
FIRST_RUN = os.environ.get("VELORA_QA_FIRST_RUN_SEARCH") == "true"
BROWSE_ONLINE = os.environ.get("VELORA_QA_BROWSE_ONLINE") == "true"
INLINE_FILTER = FIRST_RUN or os.environ.get("VELORA_QA_INLINE_FILTER") == "true"

def adb(*args, payload=None, timeout=25):
    return subprocess.check_output(["adb", *args], input=payload, timeout=timeout)

def dump():
    path = "/sdcard/velora-open-catalog-qa.xml"
    adb("shell", "rm", "-f", path)
    result = adb("shell", "uiautomator", "dump", path)
    if b"ERROR:" in result:
        raise AssertionError(result.decode(errors="replace"))
    return ET.fromstring(adb("exec-out", "cat", path))

def find(condition, label, timeout=28):
    deadline = time.monotonic() + timeout
    view = None
    while time.monotonic() < deadline:
        try:
            view = dump()
        except (subprocess.SubprocessError, ET.ParseError, AssertionError):
            time.sleep(.3)
            continue
        if BROWSE_ONLINE and any(n.get("package") == "android"
                and n.get("text") in ("System UI isn't responding", "Pixel Launcher isn't responding")
                for n in view.iter("node")):
            # The hosted emulator can raise an unrelated system UI startup ANR.
            # Wait for that exact OS dialog only; never dismiss or mask Velora errors.
            wait = next((n for n in view.iter("node") if n.get("package") == "android"
                         and n.get("text") == "Wait"), None)
            if wait is not None:
                tap(wait)
                time.sleep(1.2)
                continue
        entry = next((n for n in view.iter("node") if n.get("package") == APP and condition(n)), None)
        if entry is not None:
            return entry, view
        time.sleep(.3)
    if view is not None:
        print(ET.tostring(view, encoding="unicode")[-9000:])
    raise AssertionError("Waiting for Velora: " + label)

def by(field, value):
    return find(lambda node: node.get(field) == value, value)

def tap(node):
    bounds = [int(value) for value in re.findall(r"\d+", node.get("bounds", ""))]
    if len(bounds) != 4 or bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
        raise AssertionError("Non-visible control: " + str(node.attrib))
    adb("shell", "input", "tap", str((bounds[0] + bounds[2]) // 2),
        str((bounds[1] + bounds[3]) // 2))

def media_sample():
    output = adb("shell", "dumpsys", "media_session").decode(errors="replace")
    markers = list(re.finditer(r"package=" + re.escape(APP) + r"(?:\s|$)", output))
    for marker in reversed(markers):
        selected = output[marker.start():marker.start() + 6000]
        state = re.search(r"state=PlaybackState\s*\{state=\s*(\w+\(\d+\)|\d+)", selected)
        if not state:
            continue
        position = re.search(r"\bposition=\s*(\d+)", selected[state.end():])
        if position:
            return state.group(1), int(position.group(1))
    return "", -1

def check_playing(stream_id=STREAM_ID):
    deadline = time.monotonic() + 18
    log = ""
    while time.monotonic() < deadline:
        log = adb("logcat", "-d", "-s", "Auralys:I").decode(errors="replace")
        if re.search(r"Media3 playback state=3 mediaId=" + re.escape(stream_id) + r"\b", log):
            break
        time.sleep(.5)
    else:
        raise AssertionError("Exact open recording was not ready in Media3:\n" + log[-3500:])
    # Pause causes Android to publish an up-to-date position rather than the
    # last snapshot emitted at PLAYING. This is the actual Commons stream.
    time.sleep(2)
    adb("shell", "cmd", "media_session", "dispatch", "pause")
    deadline = time.monotonic() + 12
    sent_fallback = False
    while time.monotonic() < deadline:
        state, position = media_sample()
        if state in ("PAUSED(2)", "2") and position >= 500:
            print("Verified exact open recording", stream_id, "played to", position, "ms in Velora", flush=True)
            if CASE == "commercial-indo":
                # Ask the actual Android notification shade to show its media card.
                # The MediaSession BitmapLoader, not a fake in-app preview, must resolve the recording.
                adb("shell","cmd","statusbar","expand-notifications")
                cover_deadline=time.monotonic()+12
                try:
                    while time.monotonic()<cover_deadline:
                        rendered=adb("logcat","-d","-s","VeloraMediaCard:I").decode(errors="replace")
                        if "Rendered original cover mediaId="+stream_id+" size=384" in rendered:
                            print("PASS MediaSession notification loads the exact original recording cover",flush=True)
                            break
                        time.sleep(.5)
                    else: raise AssertionError("Android media card did not generate song-specific artwork")
                    try:
                        from pathlib import Path
                        out=Path("velora-editorial-results");out.mkdir(exist_ok=True)
                        (out/"media-notification.png").write_bytes(adb("exec-out","screencap","-p"))
                    except OSError: pass
                finally:
                    adb("shell","cmd","statusbar","collapse")
            return
        if not sent_fallback and time.monotonic() > deadline - 8:
            adb("shell", "input", "keyevent", "127")
            sent_fallback = True
        time.sleep(.5)
    raise AssertionError("Exact authorized recording had no advancing app MediaSession playback")

adb("install", "-g", "velora-artifact/Velora-QA.apk", timeout=75)
if FIRST_RUN or BROWSE_ONLINE:
    assert b"Success" in adb("shell", "pm", "clear", APP), "Clean-install state not reset"
if BROWSE_ONLINE:
    adb("shell", "wm", "size", "720x1600")
    adb("shell", "wm", "density", "320")
    assert b"720x1600" in adb("shell", "wm", "size") and b"320" in adb("shell", "wm", "density")
if CASE == "funkwhale-page2":
    adb("shell", "wm", "size", "1080x2160")
adb("shell", "am", "force-stop", APP)
adb("shell", "am", "start", "-W", "-n", ACTIVITY)
if FIRST_RUN:
    starter, home = by("content-desc", f"Cari rekaman: {TITLE}")
    visible_text = [n.get("text") for n in home.iter("node")]
    assert "Mulai dengarkan" in visible_text
    assert not any(s in visible_text for s in ("Liked Music", "Playlist kamu",
                                                "Putar atau tambahkan lagu untuk mengisi Speed dial.",
                                                "Memuat lagu populer…", "Memuat chart Indonesia…")
                  )
    assert any(n.get("content-desc") == "Cari genre Santai" for n in home.iter("node"))
    tap(by("content-desc", "Cari")[0])
    by("content-desc", "Cari genre Santai")
    by("content-desc", "Cari genre Semangat")
    tap(by("content-desc", "Beranda")[0])
    tap(by("content-desc", f"Cari rekaman: {TITLE}")[0])
else:
    if CASE.startswith("link-") or EXACT_COMMONS or CASE in ("roman-song-ccmixter", "gregaras-funkwhale", "reviewed-audius", "indexed-jamendo", "official-audius", "indonesia-audius", "dogmazic", "elemusic", "commercial-indo", "latest-release", "live-input", "empty-search", "archive-netlabel", "dj-jakarta", "dj-world-cup", "dj-international-remix"):
        # A slow clean boot can leave the Android launcher ANR dialog over
        # the activity. Dismiss only that exact system dialog, never app errors.
        for attempt in range(2):
            try:
                by("content-desc", "Cari")
                break
            except AssertionError:
                tree = dump()
                if not any(n.get("package") == "android"
                           and n.get("text") == "Pixel Launcher isn't responding"
                           for n in tree.iter("node")):
                    raise
                close = next((n for n in tree.iter("node") if n.get("package") == "android"
                              and n.get("text") == "Close app"), None)
                if close is None:
                    raise
                tap(close)
                adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    tap(by("content-desc", "Cari")[0])
query, search_tree = find(lambda n: n.get("class") == "android.widget.EditText", "empty Search field")
if BROWSE_ONLINE:
    assert not any(n.get("content-desc", "").startswith("Lagu:") for n in search_tree.iter("node"))
    browse, _ = by("content-desc", "Jelajahi online")
    try:
        adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
        adb("shell", "svc", "wifi", "disable")
        adb("shell", "svc", "data", "disable")
        time.sleep(2)
        tap(browse)
        _, offline = find(lambda n: n.get("text") ==
                          "Belum ada rekaman yang bisa diputar. Periksa koneksi lalu coba lagi.",
                          "honest offline browse without playable rows", timeout=55)
        assert not any(n.get("content-desc", "").startswith("Lagu:") for n in offline.iter("node"))
    finally:
        adb("shell", "cmd", "connectivity", "airplane-mode", "disable")
        adb("shell", "svc", "wifi", "enable")
        adb("shell", "svc", "data", "enable")
    time.sleep(5)
    tap(by("content-desc", "Coba lagi jelajah online")[0])
    by("text", "Gratis · tanpa akun")
    def browse_result(label, description=None):
        def matching(node):
            label_value = node.get("content-desc", "")
            return (description == label_value if description else
                    label_value.startswith(f"Lagu: {label} ·") and " · Lisensi: CC " in label_value)
        try:
            return find(matching, label + " licensed playback", timeout=15)
        except AssertionError:
            adb("shell", "input", "swipe", "360", "1180", "360", "640", "460")
            return find(matching, label + " licensed playback on scrolled list", timeout=35)
    for label in ("AcousticShuffle", "Club Diver", "Cut and Run", "EDM Detection Mode",
                  "Gending Lir-Ilir"):
        browse_result(label)
        print("Verified available browse row:", label, flush=True)
    # Baksa is a third-party live candidate; omission on outages is expected.
    # It is never advertised as playable unless the exact file passes verification.
    visible = dump()
    print("Optional live Baksa row present:",
          any(n.get("content-desc", "").startswith("Lagu: Musik Pengiring Tari Baksa Kembang ·")
              for n in visible.iter("node")), flush=True)
    item, online = browse_result(TITLE,
        f"Lagu: {TITLE} · Artis: {ARTIST} · Lisensi: {LICENSE} · Sumber: {PROVIDER}")
    in_app = [n for n in online.iter("node") if n.get("package") == APP]
    assert not any(n.get("text") in ("Masuk", "Login", "Daftar")
                   or "Samba par ici" in n.get("content-desc", "")
                   or "Gamelan angka 1 Kraton Ngayogyakarta" in n.get("content-desc", "")
                   for n in in_app)
    adb("logcat", "-c")
    tap(item)
    check_playing()
    adb("shell", "input", "keyevent", "4")
    tap(by("content-desc", "Cari")[0])
    edm_row, _ = browse_result("EDM Detection Mode",
            "Lagu: EDM Detection Mode · Artis: Kevin MacLeod · Lisensi: CC BY 4.0 · Sumber: Incompetech")
    adb("logcat", "-c")
    tap(edm_row)
    check_playing("incompetech:USUAN1500026")
    adb("shell", "input", "keyevent", "4")
    tap(by("content-desc", "Cari")[0])
    search_field, _ = find(lambda n: n.get("class") == "android.widget.EditText", "Cari exact EDM title")
    tap(search_field)
    adb("shell", "input", "text", "EDM%sDetection%sMode")
    tap(by("content-desc", "Jalankan pencarian musik")[0])
    browse_result("EDM Detection Mode",
            "Lagu: EDM Detection Mode · Artis: Kevin MacLeod · Lisensi: CC BY 4.0 · Sumber: Incompetech")
    print("PASS Velora creator EDM: exact title attribution and full first-party native playback", flush=True)
    print("PASS Velora online browse: offline honest; verified full recording played without account at 360dp", flush=True)
    raise SystemExit(0)
if QUIET:
    mic, tree = by("content-desc", "Kenali lagu menggunakan mikrofon")
    assert mic.get("class") == "android.widget.ImageButton", "The microphone must be an icon button"
    assert not any(n.get("text") in ("Kenali lagu", "Musik berlisensi terbuka",
                                    "Audio yang bisa diputar di Velora")
                   for n in tree.iter("node")), "Search has redundant visible heading or pill"
    coords = lambda node: [int(n) for n in re.findall(r"\d+", node.get("bounds", ""))]
    qx, qy, qr, qb = coords(query)
    mx, my, mr, mb = coords(mic)
    nav = next(n for n in tree.iter("node") if n.get("content-desc") == "Cari")
    nx, ny, nr, nb = coords(nav)
    assert my >= qb and mb <= ny and mx > qr / 2, "Microphone must be docked below the field and above nav"
    assert len([n for n in tree.iter("node") if n.get("content-desc") ==
                "Kenali lagu menggunakan mikrofon"]) == 1, "Only one Search mic button allowed"
    tap(mic)
    by("text", "Kenali lagu dari suara sekitar")
    adb("shell", "input", "keyevent", "4")
    query, _ = find(lambda n: n.get("class") == "android.widget.EditText", "return from recognition consent")
    print("PASS quiet Search mic is a single icon above navigation and opens original consent; no audio captured", flush=True)
if MANUAL_LABEL:
    label = "Sumber pencarian: " + MANUAL_LABEL
    _, closed = by("content-desc", "Buka filter genre dan remix")
    assert not any(n.get("content-desc") == label for n in closed.iter("node"))
    tap(by("content-desc", "Buka filter genre dan remix")[0])
    option, _ = by("content-desc", label)
    assert option.get("selected") != "true"
    tap(option)
    tap(by("content-desc", "Buka filter genre dan remix")[0])
    find(lambda n: n.get("content-desc") == label and n.get("selected") == "true",
         MANUAL_LABEL + "-only scope selected")
    tap(by("content-desc", "Tutup filter genre dan remix")[0])
    query, _ = find(lambda n: n.get("class") == "android.widget.EditText", "search after source selection")
if FIRST_RUN:
    assert query.get("text") == TITLE, "Starter must prefill native Cari"
    filter_button, tree = by("content-desc", "Buka filter genre dan remix")
    coords = lambda n: list(map(int, re.findall(r"\d+", n.get("bounds", ""))))
    qx, qy, qr, qb = coords(query)
    fx, fy, fr, fb = coords(filter_button)
    assert filter_button.get("class") == "android.widget.ImageButton" and fx >= qr and qy <= fy < qb
    assert not any(n.get("content-desc", "").startswith("Cakupan pencarian: ") for n in tree.iter("node"))
    assert not any((n.get("text") or "").startswith("Memeriksa sumber audio") for n in tree.iter("node"))
    print("PASS clean-install Home routes to native Cari with one inline Filter and no placeholder stack", flush=True)
else:
    def type_query():
        tap(query)
        find(lambda n: n.get("class") == "android.widget.EditText" and n.get("focused") == "true", "focused Search field")
        typed = QUERY.replace(" ", "%s")
        adb("shell", "input", "text", shlex.quote(typed) if CASE.startswith("link-") else typed)
        find(lambda n: n.get("class") == "android.widget.EditText" and n.get("text") == QUERY,
             "exact typed recording title or curated alias")

    if EXACT_COMMONS:
        # Go offline before typing because editing can trigger debounced search.
        try:
            adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
            adb("shell", "svc", "wifi", "disable")
            adb("shell", "svc", "data", "disable")
            type_query()
            tap(by("content-desc", "Jalankan pencarian musik")[0])
            _, offline = find(lambda n: n.get("text") in (
                "Belum ada lagu yang bisa diputar. Sebagian sumber tidak merespons.",
                "Belum ada lagu yang cocok dan bisa diputar di Velora."),
                "honest offline Cari without playable rows", timeout=80)
            assert not any((n.get("content-desc") or "").startswith(("Lagu:", "Rujukan:"))
                           for n in offline.iter("node"))
        finally:
            adb("shell", "cmd", "connectivity", "airplane-mode", "disable")
            adb("shell", "svc", "wifi", "enable")
            adb("shell", "svc", "data", "enable")
        time.sleep(5)
        print("PASS offline exact Cari has neither an audio row nor a reference", flush=True)
    else:
        type_query()
    if CASE != "live-input":
        tap(by("content-desc", "Jalankan pencarian musik")[0])
if MANUAL_LABEL:
    print("Verified explicit " + MANUAL_LABEL + " choice in native Cari", flush=True)
elif ORDINARY and not INLINE_FILTER:
    all_tab, tree = by("content-desc", "Cakupan pencarian: Semua")
    assert all_tab.get("selected") == "true", "Exact matches must use default Search"
    assert not any(n.get("content-desc") == SCOPE for n in tree.iter("node")), "No open filter click allowed"
elif not ORDINARY:
    if QUIET:
        _, tree = by("content-desc", "Buka filter genre dan remix")
        assert not any(n.get("content-desc") == SCOPE or n.get("text") ==
                       "Audio yang bisa diputar di Velora" for n in tree.iter("node"))
        tap(by("content-desc", "Buka filter genre dan remix")[0])
    toggle, _ = by("content-desc", SCOPE)
    assert toggle.get("selected") != "true", "Open-license scope must default to off"
    tap(toggle)
    if QUIET:
        tap(by("content-desc", "Buka filter genre dan remix")[0])
    find(lambda n: n.get("content-desc") == SCOPE and n.get("selected") == "true", "opted-in open-license scope")
    if QUIET:
        tap(by("content-desc", "Tutup filter genre dan remix")[0])
    if os.environ.get("VELORA_QA_QUIET_ONLY") == "true":
        print("PASS quiet Search has an explicit open scope within Filter, selected only on opt-in", flush=True)
        raise SystemExit(0)

if CASE == "empty-search":
    started=time.monotonic()
    # Search may settle instantly on a fast connection, otherwise the actual
    # determinate indicator must disappear no later than the bounded deadline.
    _,empty=find(lambda n:(n.get("text") or "").startswith(("Belum ada lagu","Belum menemukan audio")),"bounded no-result state",timeout=27)
    assert time.monotonic()-started<=28
    def loading(tree):
        return any(n.get("content-desc") in ("Progres pencarian","Memuat hasil tambahan","Batalkan pencarian") for n in tree.iter("node"))
    assert not loading(empty), "Search spinner/progress still present after empty result"
    assert not any((n.get("content-desc") or "").startswith("Lagu:") for n in empty.iter("node"))
    tap(by("content-desc","Jalankan pencarian musik")[0])
    time.sleep(2)
    assert not loading(dump()),"Same already-settled query restarted automatically"
    print("PASS bounded no-match search and same-query submit without looping",flush=True)
    raise SystemExit(0)

if CASE == "live-input":
    result, current=find(lambda n:(n.get("content-desc") or "").startswith("Lagu: Gila") and "Artis: Euphoryn" in (n.get("content-desc") or ""), "automatic exact search while keyboard remains open",timeout=35)
    assert any(n.get("class")=="android.widget.EditText" and n.get("text")==QUERY and n.get("focused")=="true" for n in current.iter("node")), "Live search detached the focused input"
    adb("shell","input","keyevent","4")
    by("content-desc","Jalankan pencarian musik")
    result,_=find(lambda n:(n.get("content-desc") or "").startswith("Lagu: Gila") and "Artis: Euphoryn" in (n.get("content-desc") or ""), "exact live result remains visible")
    adb("logcat","-c")
    tap(result)
    check_playing()
    print("PASS automatic exact-title query preserved keyboard and played actual commercial audio",flush=True)
    raise SystemExit(0)

if CASE == "latest-release":
    first,_=find(lambda n:(n.get("content-desc") or "").startswith("Lagu:"),"first real recent recording",timeout=85)
    # Wait for the bounded multi-source batch to settle. Previously-rendered
    # rows must remain attached; tapping a moving or occluded row proves nothing.
    deadline=time.monotonic()+32
    while time.monotonic()<deadline:
        stage=dump()
        if not any((n.get("content-desc") or "")=="Memuat hasil tambahan" for n in stage.iter("node")):break
        time.sleep(.4)
    else:raise AssertionError("Latest search did not settle within its deadline")
    first,_=find(lambda n:(n.get("content-desc") or "").startswith("Lagu:") and n.get("clickable")=="true","stable first recent recording")
    selected=first.get("content-desc")
    adb("logcat","-c")
    tap(first)
    found=None
    for attempt in range(2):
        deadline=time.monotonic()+12
        while time.monotonic()<deadline:
            log=adb("logcat","-d","-s","Auralys:I").decode(errors="replace")
            found=re.search(r"Starting native track source=audius mediaId=(audius:[A-Za-z0-9]+).*?durationMs=(\d+)",log)
            if found:break
            time.sleep(.4)
        if found:break
        if attempt==0:
            # Retry only if still on the search screen with this same recording.
            current=dump()
            same=next((n for n in current.iter("node") if n.get("content-desc")==selected and n.get("clickable")=="true"),None)
            if same is None:break
            tap(same)
    if not found:
        print(adb("logcat","-d","-s","Auralys:V","ARYANZZMusic:V").decode(errors="replace")[-12000:],flush=True)
        print(ET.tostring(dump(),encoding="unicode")[-6000:],flush=True)
        raise AssertionError("Latest recording did not enter native Audius player")
    assert int(found.group(2))>=40000,"Provider returned an excerpt rather than a full recording"
    check_playing(found.group(1))
    adb("shell","input","keyevent","4")
    tap(by("content-desc","Beranda")[0])
    tile=None
    for attempt in range(5):
        try:
            tile,_=find(lambda n:n.get("content-desc")=="Rilisan baru" and n.get("clickable")=="true","Home latest-release entry",timeout=6)
            break
        except AssertionError:
            adb("shell","input","swipe","350","1100","350","500","350")
    if tile is None:
        print(ET.tostring(dump(),encoding="unicode")[-9000:],flush=True)
        raise AssertionError("Home latest-release entry missing")
    tap(tile)
    find(lambda n:"Rilisan 30 hari terakhir" in (n.get("text") or ""),"dated latest release shelf")
    find(lambda n:(n.get("content-desc") or "").startswith("Lagu:"),"playable release shelf row",timeout=90)
    print("PASS latest release search and Home shelf through native playable public audio, without account",flush=True)
    raise SystemExit(0)

if CASE in ("link-apple", "link-invalid", "link-jamendo-manual", "link-commons-openverse"):
    message = {
        "link-apple": "Apple Music · ID 456 · Referensi saja, tanpa pemutaran di Velora.",
        "link-invalid": "Tautan ini tidak didukung. Tidak ada tautan yang dibuka.",
        "link-jamendo-manual": "Tautan ini bukan rekaman dari sumber Wikimedia Commons yang dipilih.",
        "link-commons-openverse": "Tautan ini bukan rekaman dari sumber Openverse yang dipilih.",
    }[CASE]
    _, page = by("text", message)
    assert not any(n.get("content-desc", "").startswith("Lagu:") for n in page.iter("node"))
    assert not any(n.get("text") == "Cek katalog Apple Music" for n in page.iter("node"))
    assert not any(n.get("content-desc") == "Buka layar sedang diputar" for n in page.iter("node"))
    tap(by("content-desc", "Buka filter genre dan remix")[0])
    tap(by("content-desc", "Cakupan pencarian: Di perangkat")[0])
    by("text", "Tidak ada lagu tersimpan yang cocok.")
    print("Verified service reference/rejection stays in Cari without audio or external navigation", flush=True)
    raise SystemExit(0)

if EXACT_COMMONS:
    prefix = f"Lagu: {TITLE} · Artis: {ARTIST}"
    def matching_recording(n):
        return (n.get("content-desc") or "").split(" · Lisensi:", 1)[0] == prefix
    try:
        result, page = find(matching_recording, "exact Commons recording: " + TITLE, timeout=85)
    except AssertionError:
        print(adb("logcat", "-d", "-s", "Auralys:V", "ARYANZZMusic:V", "VeloraOpenPin:D")
              .decode(errors="replace")[-20000:], flush=True)
        raise
    assert sum(matching_recording(n) for n in page.iter("node")) == 1
    assert not any((n.get("content-desc") or "").startswith("Rujukan:")
                   or n.get("text") in ("Masuk", "Login", "Daftar")
                   for n in page.iter("node"))
    actions = next(n for n in result.iter("node") if n.get("text") == "⋮")
    tap(actions)
    tap(by("text", "Info lisensi & atribusi")[0])
    _, credit = find(lambda n: all(value in (n.get("text") or "") for value in
                     (ARTIST, PROVIDER, LICENSE, ("creativecommons.org/licenses/by-sa/" if "BY-SA" in LICENSE else "creativecommons.org/licenses/by/") + LICENSE.rsplit(" ", 1)[-1])),
                     "visible exact license, creator and source in app")
    assert any(n.get("package") == APP for n in credit.iter("node"))
    adb("shell", "input", "keyevent", "4")
    result, _ = find(matching_recording, "restored exact Cari row")
    adb("logcat", "-c")
    tap(result)
    check_playing()
    print("PASS live Commons recording through ordinary Velora Cari with creator attribution, no account or reference:", CASE, flush=True)
    raise SystemExit(0)

if CASE == "funkwhale-page2":
    target = lambda n: (n.get("content-desc") or "").split(" ·", 1)[0] == "Lagu: " + TITLE
    deadline = time.monotonic() + 120
    scans = 0
    while time.monotonic() < deadline:
        nodes=list(dump().iter("node"))
        assert not any(n.get("content-desc")=="Muat lebih banyak" or
                       (n.get("content-desc") or "").startswith("Rujukan:") for n in nodes)
        matching=[n for n in nodes if target(n)]
        assert len(matching)<=1
        if matching:
            adb("logcat","-c")
            tap(matching[0])
            check_playing()
            print("PASS Android automatic continuation revealed distinct playable remix",flush=True)
            raise SystemExit(0)
        if scans%12==11:
            for _ in range(8): adb("shell","input","swipe","500","650","500","1880","160")
        else: adb("shell","input","swipe","500","1650","500","800","400")
        scans+=1
    raise AssertionError("Exact additional recording absent from automatic paging")

if CASE in ("roman-song-ccmixter", "gregaras-funkwhale", "reviewed-audius", "indexed-jamendo", "official-audius", "indonesia-audius", "dogmazic", "elemusic", "commercial-indo", "archive-netlabel", "dj-jakarta", "dj-world-cup", "dj-international-remix"):
    # Cari remains uncluttered. Source identity is asserted by the exact Media3 ID, not the title alone.
    try:
        result, _ = find(lambda n: (n.get("content-desc", "") == f"Lagu: {TITLE}"
                                    or n.get("content-desc", "").startswith(f"Lagu: {TITLE} · "))
                         and (CASE not in ("indexed-jamendo", "official-audius", "indonesia-audius", "dogmazic", "elemusic", "commercial-indo", "archive-netlabel", "dj-jakarta", "dj-world-cup", "dj-international-remix") or f"Artis: {ARTIST}" in n.get("content-desc", "")),
                         "live result " + TITLE, timeout=75)
    except AssertionError:
        print(adb("logcat", "-d", "-s", "Auralys:V", "ARYANZZMusic:V").decode(errors="replace")[-18000:],
              flush=True)
        raise
    if CASE.startswith("dj-"):
        deadline=time.monotonic()+28
        while time.monotonic()<deadline:
            try:
                stage=dump()
            except (subprocess.SubprocessError, ET.ParseError, AssertionError):
                time.sleep(.35)
                continue
            if not any(n.get("content-desc") in ("Progres pencarian","Memuat hasil tambahan","Batalkan pencarian") for n in stage.iter("node")):break
            time.sleep(.35)
        result,_=find(lambda n:(n.get("content-desc","")==f"Lagu: {TITLE}" or n.get("content-desc","").startswith(f"Lagu: {TITLE} · ")) and f"Artis: {ARTIST}" in n.get("content-desc",""),"stable exact DJ recording")
    adb("logcat", "-c")
    tap(result)
    check_playing()
    if CASE in ("commercial-indo","archive-netlabel", "dj-jakarta", "dj-world-cup", "dj-international-remix"):
        seek,_=by("content-desc","Posisi putar")
        x,y,x2,y2=[int(value) for value in re.findall(r"\d+",seek.get("bounds",""))]
        assert x2>x and y2>y
        adb("shell","input","tap",str(int(x+(x2-x)*(.85 if CASE.startswith("dj-") else .70))),str((y+y2)//2))
        adb("shell","cmd","media_session","dispatch","play")
        time.sleep(3)
        adb("shell","cmd","media_session","dispatch","pause")
        deadline=time.monotonic()+12
        while time.monotonic()<deadline:
            state,position=media_sample()
            if position>60000:break
            time.sleep(.5)
        else:raise AssertionError("Commercial full audio failed to seek beyond 30s")
        print("PASS exact full-length track continued beyond 60 seconds at",position,"ms",flush=True)
    if CASE == "elemusic":
        _, credit = find(lambda n: "Music streamed via eleMusic.fm" in (n.get("text") or ""), "visible FM attribution")
        assert any("Info" in (n.get("text") or "") for n in credit.iter("node"))
        print("PASS FM explicit real-time playback and visible attribution",flush=True)
    if CASE == "indexed-jamendo":
        session=adb("shell","dumpsys","media_session").decode(errors="replace")
        assert TITLE in session and ARTIST in session, "MediaSession lost exact song/artist metadata"
        print("PASS Android media session contains the exact native title and artist",flush=True)
        # Exercise the real queue and navigation from the freshly played search result.
        # Scrolling is needed on short phone displays.
        def visible_control(value):
            for _ in range(5):
                try:
                    return find(lambda n: (n.get("text") or "").casefold() == value.casefold() or (n.get("content-desc") or "").casefold() == value.casefold(),
                                value, timeout=5)[0]
                except AssertionError:
                    root = dump()
                    top = next(n for n in root.iter("node") if n.get("package") == APP)
                    x,y,x2,y2 = map(int,re.findall(r"\d+",top.get("bounds","")))
                    adb("shell","input","swipe",str((x+x2)//2),str(y+(y2-y)*4//5),
                        str((x+x2)//2),str(y+(y2-y)//3),"350")
            raise AssertionError("Control not reachable: "+value)
        tap(visible_control("≡  Antrean"))
        find(lambda n: TITLE in (n.get("text") or "") and (n.get("text") or "").startswith("▶ "),
             "current track in queue")
        tap(visible_control("Kosongkan"))
        by("text","Kosongkan antrean?")
        tap(visible_control("Batal"))
        find(lambda n: TITLE in (n.get("text") or "") and (n.get("text") or "").startswith("▶ "),
             "queue preserved after cancellation")
        tap(visible_control("Tutup"))
        tap(visible_control("Kontrol pemutar lainnya"))
        _,sheet=find(lambda n: "Favorit" in (n.get("text") or ""), "compact player menu")
        assert not any((n.get("text") or "").strip().endswith("Detail") for n in sheet.iter("node")), "Redundant Detail tile leaked into player"
        tap(visible_control("Tutup"))
        tap(visible_control("Kembali ke halaman sebelumnya"))
        by("content-desc","Cari")
        find(lambda n: (n.get("content-desc") or "").startswith("Lagu: "+TITLE),
             "return to original search results")
        print("PASS queue clear confirmation preserves playback and Back returns to Cari",flush=True)
    print("PASS authorized audio through ordinary Velora search and native player:", CASE, flush=True)
    raise SystemExit(0)

def exact_licensed_row(node):
    description = node.get("content-desc", "")
    return description == (f"Lagu: {TITLE} · Artis: {ARTIST} · Lisensi: {LICENSE} · Sumber: {PROVIDER}")

try:
    result, view = find(exact_licensed_row, "exact curated title + artist + license + source", timeout=60)
except AssertionError:
    print(adb("logcat", "-d", "-s", "Auralys:V", "ARYANZZMusic:V", "VeloraOpenPin:D").decode(errors="replace")[-18000:], flush=True)
    raise
assert any(PROVIDER + " · " + LICENSE in node.get("text", "")
           and node.get("bounds", "") not in ("", "[0,0][0,0]") for node in view.iter("node")), \
       "Verified attribution must be visible, not merely in accessibility metadata"
if ORDINARY:
    assert sum(exact_licensed_row(n) for n in view.iter("node")) == 1, "Duplicate exact track"
    print("Verified ordinary Semua presents exactly one licensed recording without opening Filter", flush=True)
    if CASE in ("cublak", "gundhul", "disco-con-tutti") and os.environ.get("VELORA_QA_EXACT_PLAYBACK_ONLY") == "true":
        # Current Cari has no legacy filter drawer. Play the verified row in-place.
        print(adb("logcat", "-d", "-s", "VeloraOpenPin:D").decode(errors="replace")[-1500:], flush=True)
        adb("logcat", "-c")
        tap(result)
        check_playing()
        raise SystemExit(0)
    if INLINE_FILTER:
        tap(by("content-desc", "Buka filter genre dan remix")[0])
        default_scope, _ = by("content-desc", "Cakupan pencarian: Semua")
        assert default_scope.get("selected") == "true", "Ordinary native result must come from the default scope"
    tap(by("content-desc", "Cakupan pencarian: Di perangkat")[0])
    _, local_view = by("text", "Tidak ada lagu tersimpan yang cocok.")
    assert not any(exact_licensed_row(n) for n in local_view.iter("node")), "Remote result leaked into offline scope"
    if INLINE_FILTER:
        tap(by("content-desc", "Buka filter genre dan remix")[0])
    tap(by("content-desc", "Cakupan pencarian: Online")[0])
    result, view = find(exact_licensed_row, "exact licensed track reloaded via ordinary Online", timeout=60)
    assert sum(exact_licensed_row(n) for n in view.iter("node")) == 1, "Duplicate online track"
    print("Verified Di perangkat stays local and ordinary Online loads one exact matching recording", flush=True)
else:
    print("Verified Velora opt-in scope and visible source/license for the exact recording", flush=True)
adb("logcat", "-c")
tap(result)
check_playing()
