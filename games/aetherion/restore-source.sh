#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SOURCE_DIR="$ROOT/source"
SOURCE_ARCHIVE="$SOURCE_DIR/aetherion-source.tar.xz"
ARCHIVE="$ROOT/aetherion-source.tar.xz"
EXPECTED_SHA256="c556787b35a3c13363012e0faa5952ce394845f2c8f0fae31d308c034109cf3f"

if [ ! -f "$SOURCE_ARCHIVE" ]; then
  echo "Aetherion source archive is missing: $SOURCE_ARCHIVE" >&2
  echo "Upload the supplied aetherion-source.tar.xz file to this exact path." >&2
  exit 2
fi

cp "$SOURCE_ARCHIVE" "$ARCHIVE"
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
