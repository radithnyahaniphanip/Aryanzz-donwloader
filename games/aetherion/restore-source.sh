#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SOURCE_DIR="$ROOT/source"
ARCHIVE="$ROOT/aetherion-source.tar.xz"
EXPECTED_SHA256="c556787b35a3c13363012e0faa5952ce394845f2c8f0fae31d308c034109cf3f"
PARTS=( "$SOURCE_DIR"/aetherion-source.tar.xz.part* )

if [ ! -f "${PARTS[0]}" ]; then
  echo "Aetherion source archive parts are missing from $SOURCE_DIR." >&2
  exit 2
fi

cat "${PARTS[@]}" > "$ARCHIVE"
ACTUAL_SHA256="$(sha256sum "$ARCHIVE" | awk '{print $1}')"
if [ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]; then
  echo "Aetherion source archive checksum mismatch." >&2
  echo "Expected: $EXPECTED_SHA256" >&2
  echo "Actual:   $ACTUAL_SHA256" >&2
  exit 3
fi

xz -t "$ARCHIVE"
tar -tf "$ARCHIVE" | grep -Fx 'Aetherion_Android_MOBA/project.godot' > /dev/null
tar --no-same-owner -xJf "$ARCHIVE" -C "$ROOT"
echo "Restored and verified Aetherion source at $ROOT/Aetherion_Android_MOBA"
