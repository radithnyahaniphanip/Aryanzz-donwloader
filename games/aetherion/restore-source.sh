#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SOURCE_DIR="$ROOT/source"
ARCHIVE="$ROOT/aetherion-source.tar.xz"
PARTS=( "$SOURCE_DIR"/aetherion-source.tar.xz.part* )
if [ ! -f "${PARTS[0]}" ]; then
  echo "Aetherion source archive parts are missing." >&2
  exit 2
fi
cat "${PARTS[@]}" > "$ARCHIVE"
xz -t "$ARCHIVE"
tar -xJf "$ARCHIVE" -C "$ROOT"
echo "Restored source to $ROOT/Aetherion_Android_MOBA"
