#!/usr/bin/env bash
set -euo pipefail

: "${VELORA_QA_PACKAGE:?Expected exact consolidated test package}"
test "$VELORA_QA_PACKAGE" = app.aryanzz.velora.preview.katalog3
adb install -g prior-next/Velora-QA.apk
adb install -g prior-audius/Velora-QA.apk

for recording in japin-sigam english-vocals reviewed-audius; do
  VELORA_OPEN_QA_CASE="$recording" python3 integrations/aryanzz-music/scripts/velora-open-catalog-android-smoke.py
  adb shell pm path app.aryanzz.velora.preview.next | grep '^package:'
  adb shell pm path app.aryanzz.velora.preview.audius | grep '^package:'
  adb shell pm path "$VELORA_QA_PACKAGE" | grep '^package:'
  printf 'Verified all three preview packages separately installed for %s\n' "$recording"
  if [ "$recording" != reviewed-audius ]; then
    adb uninstall "$VELORA_QA_PACKAGE" | grep -x Success
  fi
done
